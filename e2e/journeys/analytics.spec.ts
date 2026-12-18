import { chromium } from "@playwright/test";
import { z } from "zod";

import { hostMappingArgument } from "../../tools/e2e-config/src/index.js";
import { expect, test } from "../fixtures/test.js";
import { startWorkerServers } from "../fixtures/worker-environment.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { LandingPage } from "../pages/landing.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PREVIEW_ORIGIN } from "../support/e2e-addresses.js";
import {
  FIXED_INSTRUCTOR_TOKEN,
  FIXED_SESSION_CODE,
  FIXED_SESSION_ID,
} from "../support/fixed-secure-random.js";
import { RATE_LIMIT_WINDOW_STEP_MS, ServerControl } from "../support/server-control.js";

import type { Locator, Page, Request } from "@playwright/test";

/** A placeholder instance on a reserved domain: nothing here is a real address or website id. */
const ANALYTICS_ORIGIN = "https://analytics.example.test";
const SCRIPT_URL = `${ANALYTICS_ORIGIN}/script.js`;
const RECORDER_URL = `${ANALYTICS_ORIGIN}/recorder.js`;
const WEBSITE_ID = "9b2a7a40-2f3e-4e7b-8a52-6f1c0c0d9e11";

const CONSENT_KEY = "openresus.analytics.replayConsent.v1";

const PHONE = { width: 390, height: 844 } as const;
const NARROW = { width: 360, height: 740 } as const;
const COMPACT = { width: 1180, height: 820 } as const;

/**
 * What the tracker of an Umami instance does, reduced to what the app depends on (ADR 0034). It reads
 * the attributes of its own script tag, as an instance older than 3.5 does: the hook named by
 * `data-before-send`, the host `data-host-url`, and the exclusions of the fragment and the query. It
 * reports the address of the page when it starts and again on every history change (`pushState`,
 * `replaceState`, `popstate`), as the real tracker does, runs the hook and sends what comes back. It
 * also defines `window.umami.track(name, data)`, which sends a named event the same way.
 */
const TRACKER_STUB = `(() => {
  const script = document.currentScript;
  const hook = window[script.getAttribute("data-before-send")];
  const host = script.getAttribute("data-host-url");
  const send = (extra) => {
    const address = new URL(location.href);
    if (script.getAttribute("data-exclude-hash") === "true") { address.hash = ""; }
    if (script.getAttribute("data-exclude-search") === "true") { address.search = ""; }
    const payload = {
      website: script.getAttribute("data-website-id"),
      url: address.href,
      referrer: document.referrer,
      title: document.title,
      ...extra,
    };
    const masked = hook("event", payload);
    if (!masked) { return; }
    void fetch(host + "/api/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "event", payload: masked }),
    });
  };
  const report = () => send({});
  report();
  window.umami = { track: (name, data) => send({ name, data }) };
  for (const name of ["pushState", "replaceState"]) {
    const original = history[name];
    history[name] = function (...args) {
      const result = original.apply(this, args);
      report();
      return result;
    };
  }
  addEventListener("popstate", report);
})();`;

/**
 * The recorder reduced the same way: it has no hook and records the whole address of the page, with
 * the fragment, when it starts and on every history change.
 */
const RECORDER_STUB = `(() => {
  const report = () => {
    void fetch(${JSON.stringify(ANALYTICS_ORIGIN)} + "/api/record", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: location.href, title: document.title }),
    });
  };
  report();
  for (const name of ["pushState", "replaceState"]) {
    const original = history[name];
    history[name] = function (...args) {
      const result = original.apply(this, args);
      report();
      return result;
    };
  }
  addEventListener("popstate", report);
})();`;

/** The body the stub tracker sends to `/api/send`. */
const SendBodySchema = z.object({
  payload: z.object({
    url: z.string(),
    name: z.string().optional(),
    data: z.record(z.string(), z.unknown()).optional(),
  }),
});

/** A named event the app sent through `window.umami.track`, after the hook of the tracker. */
interface SentEvent {
  readonly name: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** One request that reached the analytics origin, with everything a leak could be in. */
interface SeenRequest {
  readonly url: string;
  readonly path: string;
  readonly method: string;
  readonly headers: string;
  readonly body: string;
  /** The address of the page at the moment the request was made. */
  readonly pageUrl: string;
}

/** The place of a request in the order of arrival; `request` is set once its headers are read. */
interface Arrival {
  request: SeenRequest | undefined;
}

/** Answers every request to the placeholder analytics origin and records it. */
class AnalyticsTap {
  /** One place per request, taken when it arrives; filled when its headers are read. */
  private readonly arrivals: Arrival[] = [];

  private constructor() {
    // Created by `attach`.
  }

  public static async attach(page: Page): Promise<AnalyticsTap> {
    const tap = new AnalyticsTap();
    await page.route(`${ANALYTICS_ORIGIN}/**`, async (route) => {
      const request = route.request();
      // Reading the headers takes a moment, so two requests in flight could finish in the other order.
      const arrival: Arrival = { request: undefined };
      tap.arrivals.push(arrival);
      arrival.request = await AnalyticsTap.describe(request);
      const { pathname } = new URL(request.url());
      if (pathname === "/script.js") {
        await route.fulfill({ contentType: "text/javascript", body: TRACKER_STUB });
      } else if (pathname === "/recorder.js") {
        await route.fulfill({ contentType: "text/javascript", body: RECORDER_STUB });
      } else {
        await route.fulfill({ contentType: "application/json", body: "{}" });
      }
    });
    return tap;
  }

  private static async describe(request: Request): Promise<SeenRequest> {
    return {
      url: request.url(),
      path: new URL(request.url()).pathname,
      method: request.method(),
      headers: JSON.stringify(await request.allHeaders()),
      body: request.postData() ?? "",
      pageUrl: request.frame().url(),
    };
  }

  /** The requests so far, in the order they were made. */
  public get seen(): readonly SeenRequest[] {
    return this.arrivals.flatMap(({ request }) => (request === undefined ? [] : [request]));
  }

  /** The paths requested so far, in order. */
  public paths(): readonly string[] {
    return this.seen.map((request) => request.path);
  }

  /** The `url` of every page view the tracker sent so far. */
  public sentAddresses(): readonly string[] {
    return this.seen
      .filter((request) => request.path === "/api/send")
      .map((request) => SendBodySchema.parse(JSON.parse(request.body)).payload.url);
  }

  /** The named events sent so far, in order; the page views have no name and are left out. */
  public sentEvents(): readonly SentEvent[] {
    return this.seen
      .filter((request) => request.path === "/api/send")
      .flatMap((request) => {
        const { name, data } = SendBodySchema.parse(JSON.parse(request.body)).payload;
        return name === undefined ? [] : [{ name, data: data ?? {} }];
      });
  }

  /** The names of the events sent so far, in order. */
  public eventNames(): readonly string[] {
    return this.sentEvents().map((event) => event.name);
  }
}

/** What identifies a training: the token, the code and the id. */
interface SessionIdentity {
  readonly instructorToken: string;
  readonly sessionCode: string;
  readonly sessionId: string;
}

/** The identity of the training the session server of the journeys creates (`fixed-secure-random.ts`). */
const FIXED_IDENTITY: SessionIdentity = {
  instructorToken: FIXED_INSTRUCTOR_TOKEN,
  sessionCode: FIXED_SESSION_CODE,
  sessionId: FIXED_SESSION_ID,
};

/** The body the stub recorder sends to `/api/record`. */
const RecordBodySchema = z.looseObject({ url: z.string() });

/**
 * The text of a request that can hold a secret. The recorder records the real address of a page, and
 * the address of a device page holds the session code (`docs/deployment.md`). Only the path of
 * that one reported address is left out; the rest of the request, the title and the other parts of the
 * address included, is checked like any other request.
 */
function inspectedText(request: SeenRequest): string {
  const deviceRecording =
    request.path === "/api/record" && new URL(request.pageUrl).pathname.startsWith("/d/");
  if (!deviceRecording) {
    return `${request.url}\n${request.headers}\n${request.body}`;
  }
  const body = RecordBodySchema.parse(JSON.parse(request.body));
  const address = new URL(body.url);
  const withoutPath = JSON.stringify({
    ...body,
    url: `${address.origin}${address.search}${address.hash}`,
  });
  return `${request.url}\n${request.headers}\n${withoutPath}`;
}

/**
 * What a request leaks: the instructor token or the session code anywhere in its address, headers or
 * body (AN-07), and the session id in anything but the recorder's report. The recorder records the page
 * address itself, and the address of the control page holds the session id, which no hook can mask;
 * the id alone gives no access. On a device page the recorded address holds the code, which is the
 * address of that page; only its path is exempt (see {@link inspectedText}).
 */
function leaks(tap: AnalyticsTap, session: SessionIdentity): readonly string[] {
  return tap.seen.flatMap((request) => {
    // A fragment of the instructor link is a leak whatever follows it.
    const secrets: string[] = [session.instructorToken, "#t=", session.sessionCode];
    if (request.path !== "/api/record") {
      secrets.push(session.sessionId);
    }
    const text = inspectedText(request).toLowerCase();
    return secrets
      .filter((secret) => text.includes(secret.toLowerCase()))
      .map((secret) => `${request.path} holds ${secret.slice(0, 4)}…`);
  });
}

/** Stores the refusal of the recording before the page starts, as the About switch would. */
async function storeRefusal(page: Page): Promise<void> {
  await page.addInitScript(
    ({ key }) => {
      // Only the first load stores it: a choice made on the page must survive a reload.
      if (localStorage.getItem(key) === null) {
        localStorage.setItem(key, JSON.stringify({ choice: "denied", atMs: Date.now() }));
      }
    },
    { key: CONSENT_KEY },
  );
}

/** Every address the page requested from another origin than the app's. */
function foreignRequests(page: Page): string[] {
  const foreign: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).origin !== PREVIEW_ORIGIN && !request.url().startsWith("data:")) {
      foreign.push(request.url());
    }
  });
  return foreign;
}

/** A consent bar, which no page shows (AR-01). */
function bar(page: Page): Locator {
  return page.getByRole("region", { name: "Screen recording consent" });
}

async function bottomOf(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return (box?.y ?? 0) + (box?.height ?? 0);
}

test.use({
  analyticsEnvironment: { scriptUrl: SCRIPT_URL, websiteId: WEBSITE_ID, recorderUrl: RECORDER_URL },
});

test("AN-04 a server without the variables makes the app ask for the client config and nothing else leaves it", async ({
  request,
}) => {
  // A second pair of servers without the analytics variables, and a browser that sees only them.
  const off = await startWorkerServers("analytics off");
  const browser = await chromium.launch({
    args: [hostMappingArgument(PREVIEW_ORIGIN, off.previewOrigin)],
  });
  try {
    const created = await new ServerControl(request, off).createSession();
    const page = await browser.newPage();
    const foreign = foreignRequests(page);
    const configs: string[] = [];
    page.on("response", async (response) => {
      if (new URL(response.url()).pathname === "/api/client-config") {
        configs.push(await response.text());
      }
    });
    await new LandingPage(page).open();
    await page.goto(`/d/${created.sessionCode}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const panel = new ControlPanelPage(page);
    await panel.open(created.sessionId, created.instructorToken);
    await expect(panel.dock()).toBeVisible();
    expect(configs.length).toBeGreaterThan(0);
    for (const body of configs) {
      expect(JSON.parse(body)).toEqual({ analytics: null });
    }
    expect(foreign).toEqual([]);
    expect(await page.locator("script[data-openresus-analytics]").count()).toBe(0);
    expect(await bar(page).count()).toBe(0);
    const stored = await page.evaluate(() => Object.keys(localStorage));
    expect(stored.filter((key) => key.includes("analytics"))).toEqual([]);
    expect(await page.evaluate(() => typeof Reflect.get(window, "umamiConfig"))).toBe("undefined");
    // Nothing touches or defines the tracker's global either.
    expect(await page.evaluate(() => typeof Reflect.get(window, "umami"))).toBe("undefined");
  } finally {
    await browser.close();
    await off.stop();
  }
});

test("AN-05 AN-06 every page loads one tracker and its page views carry masked addresses", async ({
  page,
  session,
}) => {
  const tap = await AnalyticsTap.attach(page);
  await storeRefusal(page);
  const visits: readonly (readonly [string, string])[] = [
    ["/", "/"],
    [`/d/${session.sessionCode}`, "/d/:code"],
    [`/d/${session.sessionCode}/monitor-l15`, "/d/:code/:deviceId"],
    [
      `/control/${session.sessionId}/setup#t=${session.instructorToken}`,
      "/control/:sessionId/setup",
    ],
    [`/control/${session.sessionId}#t=${session.instructorToken}`, "/control/:sessionId"],
  ];
  for (const [address, masked] of visits) {
    const before = tap.sentAddresses().length;
    await page.goto(address);
    // A late page view of the page that was left may still arrive; the new page's own is the one to find.
    const pathsSince = (): readonly string[] =>
      tap
        .sentAddresses()
        .slice(before)
        .map((sent) => new URL(sent, PREVIEW_ORIGIN).pathname);
    await expect.poll(pathsSince).toContain(masked);
    for (const sent of tap.sentAddresses().slice(before)) {
      expect(sent).not.toContain("#");
      expect(sent).not.toContain("?");
    }
    expect(await page.locator("script[data-openresus-analytics='tracker']").count()).toBe(1);
  }
  expect(tap.paths().filter((path) => path === "/script.js")).toHaveLength(visits.length);
  expect(leaks(tap, session)).toEqual([]);
});

test("AN-05 AN-07 with no stored choice the tracker and the recorder are requested only after the token left the address, and nothing they send holds the token or a code", async ({
  page,
  session,
}) => {
  const tap = await AnalyticsTap.attach(page);
  for (const address of [
    `/control/${session.sessionId}/setup#t=${session.instructorToken}`,
    `/control/${session.sessionId}#t=${session.instructorToken}`,
  ]) {
    const before = tap.seen.length;
    await page.goto(address);
    await expect.poll(() => tap.paths().slice(before).includes("/api/record")).toBe(true);
    await expect.poll(() => tap.paths().slice(before).includes("/api/send")).toBe(true);
    for (const request of tap.seen.slice(before)) {
      expect(
        request.pageUrl,
        `${request.path} was requested with the token in the address`,
      ).not.toContain("#t=");
      expect(request.pageUrl).not.toContain(session.instructorToken);
    }
    expect(tap.paths().slice(before)).toEqual(
      expect.arrayContaining(["/script.js", "/recorder.js", "/api/send", "/api/record"]),
    );
  }
  expect(leaks(tap, session)).toEqual([]);
  const recorded = tap.seen.filter((request) => request.path === "/api/record");
  expect(recorded.length).toBeGreaterThan(0);
  for (const request of recorded) {
    expect(request.body).not.toContain("#t=");
  }
});

test("AR-01 AR-02 the landing page, a device page and the control panel record without any choice and show no bar", async ({
  page,
  session,
}) => {
  const tap = await AnalyticsTap.attach(page);
  const landing = new LandingPage(page);
  await landing.open();
  await expect(landing.createButton()).toBeVisible();
  await expect.poll(() => tap.paths().includes("/recorder.js")).toBe(true);
  await expect(bar(page)).toHaveCount(0);
  expect(tap.paths().indexOf("/script.js")).toBeLessThan(tap.paths().indexOf("/recorder.js"));
  expect(await page.evaluate((key) => localStorage.getItem(key), CONSENT_KEY)).toBeNull();
  for (const address of [
    `/d/${session.sessionCode}/monitor-l15`,
    `/control/${session.sessionId}#t=${session.instructorToken}`,
  ]) {
    const before = tap.paths().length;
    await page.goto(address);
    await expect.poll(() => tap.paths().slice(before).includes("/recorder.js")).toBe(true);
    await expect(bar(page)).toHaveCount(0);
    expect(await page.evaluate((key) => localStorage.getItem(key), CONSENT_KEY)).toBeNull();
  }
  expect(leaks(tap, session)).toEqual([]);
});

test("AR-01 the landing page and the control panel lay out as without analytics: no bar, no reserved space", async ({
  page,
  session,
}) => {
  await AnalyticsTap.attach(page);
  const landing = new LandingPage(page);
  const panel = new ControlPanelPage(page);
  for (const size of [NARROW, COMPACT]) {
    await page.setViewportSize(size);
    await landing.open();
    await expect(landing.createButton()).toBeVisible();
    await expect(bar(page)).toHaveCount(0);
    expect(
      await page.evaluate(() =>
        document.documentElement.style.getPropertyValue("--consent-bar-height"),
      ),
    ).toBe("");
  }
  for (const size of [PHONE, COMPACT]) {
    await page.setViewportSize(size);
    await panel.open(session.sessionId, session.instructorToken);
    await expect(panel.dock()).toBeVisible();
    await expect(bar(page)).toHaveCount(0);
    // The dock stands at the very bottom of the window.
    expect(await bottomOf(panel.dock())).toBeGreaterThanOrEqual(size.height - 1);
  }
});

test("AR-03 AR-04 the About dialog says that the screen is recorded and switches the recording off, which takes effect after a reload, and on again", async ({
  page,
}) => {
  const tap = await AnalyticsTap.attach(page);
  const landing = new LandingPage(page);
  await landing.open();
  await expect.poll(() => tap.paths().includes("/recorder.js")).toBe(true);
  await landing.aboutButton().click();
  await expect(
    page.getByText(
      "This instance measures visits and the use of the app and records the screen (no cookies; the content of the fields you type in is hidden). The switch below turns off the recording only, not the measurement.",
    ),
  ).toBeVisible();
  const toggle = page.getByRole("switch", { name: "Screen recording" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(page.getByText("Takes effect after the page reloads.")).toBeVisible();
  const stored = await page.evaluate((key) => localStorage.getItem(key), CONSENT_KEY);
  expect(JSON.parse(stored ?? "{}")).toMatchObject({ choice: "denied" });
  await page.keyboard.press("Escape");
  const before = tap.paths().filter((path) => path === "/recorder.js").length;
  await page.reload();
  await expect.poll(() => tap.paths().filter((path) => path === "/script.js").length).toBe(2);
  await expect(landing.createButton()).toBeVisible();
  expect(tap.paths().filter((path) => path === "/recorder.js")).toHaveLength(before);
  await expect(bar(page)).toHaveCount(0);
  // The switch shows the refusal, and switching on again removes it and records at once.
  await landing.aboutButton().click();
  const again = page.getByRole("switch", { name: "Screen recording" });
  await expect(again).toHaveAttribute("aria-checked", "false");
  await again.click();
  await expect
    .poll(() => tap.paths().filter((path) => path === "/recorder.js").length)
    .toBe(before + 1);
  expect(await page.evaluate((key) => localStorage.getItem(key), CONSENT_KEY)).toBeNull();
});

test("AR-03 a device page of a browser that refused requests the tracker and no recorder", async ({
  page,
  session,
}) => {
  const tap = await AnalyticsTap.attach(page);
  await storeRefusal(page);
  await page.goto(`/d/${session.sessionCode}`);
  await expect.poll(() => tap.paths().includes("/script.js")).toBe(true);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  expect(tap.paths()).not.toContain("/recorder.js");
});

test("AN-07 AN-05 New training with no stored choice puts no token, code or #t= into any request to the analytics origin, and the setup survives a reload and a new tab with the full link", async ({
  page,
  context,
  serverControl,
}) => {
  const tap = await AnalyticsTap.attach(page);
  await serverControl.advanceClock(RATE_LIMIT_WINDOW_STEP_MS);
  await serverControl.releaseFixedSession();
  const landing = new LandingPage(page);
  await landing.open();
  await expect.poll(() => tap.paths().includes("/recorder.js")).toBe(true);
  const reportsBefore = tap.paths().filter((path) => path === "/api/record").length;
  await landing.createButton().click();
  const heading = page.getByRole("heading", { level: 1, name: "Training setup" });
  await expect(heading).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`/control/${FIXED_SESSION_ID}/setup`);
  expect(new URL(page.url()).hash).toBe("");
  // Both scripts saw the history change to the setup, and neither saw a token.
  await expect
    .poll(() =>
      tap.sentAddresses().some((address) => address.endsWith("/control/:sessionId/setup")),
    )
    .toBe(true);
  await expect
    .poll(() => tap.paths().filter((path) => path === "/api/record").length)
    .toBeGreaterThan(reportsBefore);
  expect(leaks(tap, FIXED_IDENTITY)).toEqual([]);

  // A reload keeps the setup: the token is in the tab storage.
  await page.reload();
  await expect(heading).toBeVisible();
  expect(leaks(tap, FIXED_IDENTITY)).toEqual([]);

  // The full instructor link in a new tab works as before; the scripts wait for the fragment to go.
  const tab = await context.newPage();
  const tabTap = await AnalyticsTap.attach(tab);
  await tab.goto(`/control/${FIXED_SESSION_ID}/setup#t=${FIXED_INSTRUCTOR_TOKEN}`);
  await expect(tab.getByRole("heading", { level: 1, name: "Training setup" })).toBeVisible();
  await expect.poll(() => tabTap.paths().includes("/api/record")).toBe(true);
  expect(leaks(tabTap, FIXED_IDENTITY)).toEqual([]);
});

/** The length of a training reference: 16 lower-case hex characters. */
const TRAINING_REF = /^[0-9a-f]{16}$/u;

/** The `role` and `trainingRef` of the events of a tap, which every event of a page must agree on. */
function contextOf(tap: AnalyticsTap, role: string): readonly string[] {
  const events = tap.sentEvents();
  expect(events.length).toBeGreaterThan(0);
  for (const event of events) {
    expect(event.data["role"], `${event.name} has the role ${role}`).toBe(role);
  }
  return [...new Set(events.map((event) => String(event.data["trainingRef"])))];
}

// The session server of the journeys gives every session the same id (`fixed-secure-random.ts`), so two trainings
// cannot be told apart here; that two sessions have two references is tested with the sink (`umami-sink.test.ts`).
test("AE-02 AE-04 AE-05 the instructor and two devices of one training send named events with their role and one training reference, and nothing that identifies the training", async ({
  page,
  context,
  session,
}) => {
  const instructorTap = await AnalyticsTap.attach(page);
  const first = await context.newPage();
  const second = await context.newPage();
  const firstTap = await AnalyticsTap.attach(first);
  const secondTap = await AnalyticsTap.attach(second);
  await storeRefusal(page);

  const panel = new ControlPanelPage(page);
  await panel.open(session.sessionId, session.instructorToken);
  await expect(panel.dock()).toBeVisible();
  const deviceOne = new MonitorL15Page(first);
  await deviceOne.open(session.sessionCode);
  const deviceTwo = new MonitorL15Page(second);
  await deviceTwo.open(session.sessionCode);

  // The instructor starts the run, the devices are switched on.
  await panel.timerButton(/^Start run$/u).click();
  await deviceOne.press("ON");
  await deviceTwo.press("ON");
  await deviceOne.advance(1_500);
  await deviceTwo.advance(1_500);
  await expect.poll(() => instructorTap.eventNames()).toContain("instructor:startRun");
  await expect.poll(() => firstTap.eventNames()).toContain("device:powerChanged");
  await expect.poll(() => secondTap.eventNames()).toContain("device:powerChanged");

  expect(instructorTap.eventNames().slice(0, 2)).toEqual([
    "instructor-joined",
    "instructor:startRun",
  ]);
  for (const tap of [firstTap, secondTap]) {
    expect(tap.eventNames()[0]).toBe("device-joined");
    expect(tap.sentEvents()[0]?.data["deviceId"]).toBe("monitor-l15");
  }

  // One training reference on all three, the role of each page on each of its events.
  const [instructorRef] = contextOf(instructorTap, "instructor");
  expect(contextOf(instructorTap, "instructor")).toHaveLength(1);
  expect(contextOf(firstTap, "participant")).toEqual([instructorRef]);
  expect(contextOf(secondTap, "participant")).toEqual([instructorRef]);
  expect(instructorRef).toMatch(TRAINING_REF);
  expect(instructorTap.sentEvents()[1]).toEqual({
    name: "instructor:startRun",
    data: { role: "instructor", trainingRef: instructorRef },
  });
  expect(firstTap.sentEvents().find((event) => event.name === "device:powerChanged")).toEqual({
    name: "device:powerChanged",
    data: { on: true, role: "participant", trainingRef: instructorRef },
  });

  // A device leaves through the menu.
  await second.getByTestId("device-menu-button").click();
  await second
    .getByRole("dialog")
    .getByRole("button", { name: "Change device", exact: true })
    .click();
  await deviceTwo.advance(1_500);
  await expect.poll(() => secondTap.eventNames()).toContain("device-left");

  // No code, no session id, no token and no fragment in anything any page sent (AE-03).
  for (const tap of [instructorTap, firstTap, secondTap]) {
    expect(leaks(tap, session)).toEqual([]);
  }
  for (const event of [...instructorTap.sentEvents(), ...firstTap.sentEvents()]) {
    expect(Object.keys(event.data).filter((key) => key.toLowerCase().includes("token"))).toEqual(
      [],
    );
  }
});

test("AE-04 AE-05 creating a training sends training-created, and the instructor of that training joins it with the same reference", async ({
  page,
  serverControl,
}) => {
  const tap = await AnalyticsTap.attach(page);
  await storeRefusal(page);
  await serverControl.advanceClock(RATE_LIMIT_WINDOW_STEP_MS);
  await serverControl.releaseFixedSession();
  const landing = new LandingPage(page);
  await landing.open();
  await landing.createButton().click();
  await expect(page.getByRole("heading", { level: 1, name: "Training setup" })).toBeVisible();
  await expect.poll(() => tap.eventNames()).toEqual(["training-created", "instructor-joined"]);
  expect(contextOf(tap, "instructor")).toHaveLength(1);
  expect(tap.sentEvents().map((event) => event.data["trainingRef"])).toEqual([
    expect.stringMatching(TRAINING_REF),
    expect.stringMatching(TRAINING_REF),
  ]);
  expect(leaks(tap, FIXED_IDENTITY)).toEqual([]);
});
