import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FakeClock } from "@openresus/kernel";
import { InstructorTokenSchema } from "@openresus/protocol";
import type { InstructorToken } from "@openresus/protocol";

import { App } from "../../App.js";
import HOST from "../../device-host/DeviceHost.module.css?raw";
import { AutoConnectSocket, createTestServices } from "../../device-host/services.test-support.js";
import { deviceRegistry } from "../../devices/registry.js";
import { FullCatalogues } from "../../i18n/catalogues.test-support.js";
import { removeInsertedScripts } from "../../services/analytics/analytics.test-support.js";
import {
  TEST_DEVICE_INSTANCE_ID,
  TEST_SESSION_CODE,
  TEST_SESSION_ID,
  sessionStateWire,
  snapshotWire,
  testSessionInfo,
} from "../../session/fixtures.test-support.js";
import { declarationsOf } from "../../styles/css-rules.test-support.js";
import { qrMatrix } from "../../ui/qr-matrix.js";
import { progressOf } from "../scenario/scenario.test-support.js";
import { NoticePage } from "./NoticePage.js";
import NOTICE from "./NoticePage.module.css?raw";
import { controlTokenKey } from "./token-store.js";
import { UNITS_STORAGE_KEY } from "./units-store.js";

import type { AppServices, HttpGet, MediaQuery } from "../../services/app-services.js";

/** Session time of the join acknowledgement. The local clock starts at 1 000 ms. */
const JOIN_MS = 10_000;

/** 43 characters, the instructor token length. */
const TOKEN: InstructorToken = InstructorTokenSchema.parse("A".repeat(43));

const DEVICE: Record<string, unknown> = {
  deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
  deviceId: "monitor-l15",
  connected: true,
  label: null,
  setupProfileId: null,
};

const RHYTHMS = {
  rhythms: [
    {
      id: "sinus",
      labelKey: "physiology.rhythm.sinus",
      category: "perfusing",
      defaultRateBpm: 80,
      rateRange: { minBpm: 60, maxBpm: 100 },
    },
    {
      id: "asystole",
      labelKey: "physiology.rhythm.asystole",
      category: "nonPerfusing",
      defaultRateBpm: null,
      rateRange: null,
    },
  ],
};

interface PanelHarness {
  readonly services: AppServices;
  readonly clock: FakeClock;
  readonly sockets: AutoConnectSocket[];
  readonly requests: string[];
  readonly authorizations: string[];
  holdCommands: boolean;
  commandAck: Record<string, unknown>;
}

function visit(path: string): void {
  window.history.pushState({}, "", path);
}

function objectOf(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("expected an object");
  }
  return Object.fromEntries(Object.entries(value));
}

function instructorAck(): Record<string, unknown> {
  return {
    ok: true,
    role: "instructor",
    session: testSessionInfo(),
    sessionTimeMs: JOIN_MS,
    snapshot: snapshotWire(1),
  };
}

function runState(
  startedAtMs: number,
  devices: readonly Record<string, unknown>[] = [DEVICE],
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return sessionStateWire({
    run: { phase: "running", startedAtMs, endedAtMs: null, cycleStartedAtMs: startedAtMs },
    devices: [...devices],
    ...overrides,
  });
}

/** `session:state.scenario` of a running scenario. */
const SCENARIO_SUMMARY = {
  scenarioId: "als-adult",
  phaseId: "vf-first-cycle",
  phaseIndex: 0,
  phaseCount: 8,
  mode: "auto",
  ended: false,
  overridden: false,
};

function mediaFor(width: number): (query: string) => MediaQuery {
  return (query: string): MediaQuery => {
    const match = /min-width:\s*(\d+)px/u.exec(query);
    const limit = match?.[1] === undefined ? Number.NaN : Number(match[1]);
    return {
      matches: Number.isFinite(limit) && width >= limit,
      addEventListener(): void {
        // The width stays fixed for the test.
      },
      removeEventListener(): void {
        // Nothing was subscribed that can change.
      },
    };
  };
}

function httpGetFor(requests: string[], authorizations: string[]): HttpGet {
  return (path, options) => {
    requests.push(path);
    const authorization = options?.headers["Authorization"];
    if (authorization !== undefined) {
      authorizations.push(authorization);
    }
    let body: unknown = { entries: [], nextAfterSeq: null };
    if (path.includes("/rhythms")) {
      body = RHYTHMS;
    } else if (path.includes("/presets")) {
      body = { presets: [] };
    }
    return Promise.resolve({ status: 200, json: () => Promise.resolve(body) });
  };
}

function createPanel(width: number, joinAck: unknown = instructorAck()): PanelHarness {
  const base = createTestServices({ devices: deviceRegistry });
  base.services.localStore.setItem("openresus.locale", "en");
  const sockets: AutoConnectSocket[] = [];
  const requests: string[] = [];
  const authorizations: string[] = [];
  const harness: PanelHarness = {
    services: {
      ...base.services,
      matchMedia: mediaFor(width),
      httpGet: httpGetFor(requests, authorizations),
      createSocket: () => {
        const socket = new AutoConnectSocket();
        socket.respondTo("session:join", () => joinAck);
        socket.respondTo("instructor:command", () =>
          harness.holdCommands ? undefined : harness.commandAck,
        );
        sockets.push(socket);
        return socket;
      },
    },
    clock: base.clock,
    sockets,
    requests,
    authorizations,
    holdCommands: false,
    commandAck: { ok: true },
  };
  return harness;
}

async function flush(): Promise<void> {
  for (let step = 0; step < 20; step += 1) {
    await Promise.resolve();
  }
}

const SHELL_LOAD_MS = 10_000;

async function openControl(harness: PanelHarness, path: string): Promise<AutoConnectSocket> {
  visit(path);
  render(() => <App services={harness.services} />);
  await vi.waitFor(
    () => {
      expect(harness.sockets[0]).toBeDefined();
    },
    { timeout: SHELL_LOAD_MS },
  );
  const socket = harness.sockets[0];
  if (socket === undefined) {
    throw new Error("The panel did not open a socket");
  }
  await vi.waitFor(
    () => {
      expect(socket.sentOf("session:join").length).toBeGreaterThan(0);
    },
    { timeout: SHELL_LOAD_MS },
  );
  return socket;
}

/** Waits for the run screen: its content, the region "Patient". */
async function findScreen(): Promise<HTMLElement> {
  return screen.findByRole("region", { name: "Patient" }, { timeout: SHELL_LOAD_MS });
}

/** The key of the removed navigation storage (MX-90). */
const OLD_TAB_KEY = "openresus.controlPanel.tab.v1";

/** The frame over the area between the header and the dock (MX-94), or `null` while the screen shows. */
function frameRegion(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-region="frame"]');
}

/** "← Back to the run" of the frame. */
function backButton(): HTMLElement {
  return screen.getByRole("button", { name: "← Back to the run" });
}

/** Opens "More › Debriefing" and waits for the debriefing in the frame. */
async function openDebriefingFrame(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "More" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Debriefing" }));
  await screen.findByRole("region", { name: "Debriefing" }, { timeout: SHELL_LOAD_MS });
}

function controlPath(): string {
  return `/control/${TEST_SESSION_ID}#t=${TOKEN}`;
}

function density(): string | null {
  return frameRegion()?.querySelector("[data-density]")?.getAttribute("data-density") ?? null;
}

function cprButton(): HTMLElement {
  return screen.getByRole("button", { name: /^CPR/u });
}

function eventButton(): HTMLElement | null {
  return screen.queryByRole("button", { name: /^\+ (Event|Record an event)/u });
}

beforeEach(() => {
  visit("/");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("control panel shell", { timeout: 20_000 }, () => {
  it("CP-01 stores the fragment token only in tab storage and drops the hash", async () => {
    const harness = createPanel(800);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    expect(await findScreen()).toBeTruthy();
    expect(window.location.hash).toBe("");
    expect(harness.services.sessionStore.getItem(controlTokenKey(TEST_SESSION_ID))).toBe(TOKEN);
    expect(harness.services.localStore.getItem(controlTokenKey(TEST_SESSION_ID))).toBeNull();
    await vi.waitFor(() => {
      expect(harness.authorizations).toContain(`Bearer ${TOKEN}`);
    });
    expect(harness.requests.some((path) => path.includes(TOKEN))).toBe(false);
    cleanup();
    visit(`/control/${TEST_SESSION_ID}`);
    render(() => <App services={harness.services} />);
    await vi.waitFor(() => {
      expect(harness.sockets).toHaveLength(2);
    });
    harness.sockets[1]?.receive("session:state", runState(JOIN_MS));
    expect(await findScreen()).toBeTruthy();
  });

  it("CP-01 stores nothing for an invalid session id and shows the missing link", async () => {
    const harness = createPanel(800);
    visit(`/control/not-an-id#t=${TOKEN}`);
    render(() => <App services={harness.services} />);
    expect(await screen.findByText("This page needs the control link.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to the start" })).toBeTruthy();
    expect(window.location.hash).toBe("");
    expect(harness.services.sessionStore.getItem(controlTokenKey(TEST_SESSION_ID))).toBeNull();
    expect(harness.sockets).toHaveLength(0);
  });

  it("CP-01 shows the missing link when the address has no token", async () => {
    const harness = createPanel(800);
    visit(`/control/${TEST_SESSION_ID}`);
    render(() => <App services={harness.services} />);
    expect(await screen.findByText("This page needs the control link.")).toBeTruthy();
    expect(harness.sockets).toHaveLength(0);
  });

  it("shows the run screen in preparation with Start run, then refused and ended", async () => {
    const connecting = createPanel(800);
    const socket = await openControl(connecting, controlPath());
    expect(await screen.findByText("Connecting…")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Back to the start" })).toBeNull();
    socket.receive("session:state", sessionStateWire());
    expect(await screen.findByRole("button", { name: "Start run" })).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(eventButton()).toBeTruthy();
    expect(screen.getByRole("button", { name: "More" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start run" }));
    await vi.waitFor(() => {
      expect(socket.sentOf("instructor:command").at(-1)?.payload).toEqual({ type: "startRun" });
    });
    cleanup();

    const refused = createPanel(800, { ok: false, error: "unauthorized" });
    await openControl(refused, controlPath());
    expect(await screen.findByText("The control link was refused.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to the start" })).toBeTruthy();
    cleanup();

    const ended = createPanel(800);
    const endedSocket = await openControl(ended, controlPath());
    endedSocket.receive("session:state", sessionStateWire({ status: "ended" }));
    expect(await screen.findByText("The training has ended")).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});

describe("MX-87 the notice page of a closed training", { timeout: 20_000 }, () => {
  it("MX-87 keeps the notice page 'The training has ended' for a closed training, with no run screen, bar or dock", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", sessionStateWire({ status: "ended" }));
    expect(await screen.findByText("The training has ended")).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByRole("button", { name: "Open debriefing" })).toBeNull();
    expect(document.querySelector('[data-region="dock"]')).toBeNull();
  });
});

/** Expands the card of a category of the debriefing. */
async function openCategory(categoryId: string): Promise<void> {
  await vi.waitFor(() => {
    expect(document.getElementById(`debrief-head-${categoryId}`)).not.toBeNull();
  });
  fireEvent.click(document.getElementById(`debrief-head-${categoryId}`) ?? document.body);
}

describe("MX-90 no navigation", { timeout: 20_000 }, () => {
  it("MX-90 draws no navigation, no rail and no attention dot at any width, with and without a scenario", async () => {
    for (const [width, state] of [
      [800, runState(JOIN_MS, [DEVICE], { scenario: SCENARIO_SUMMARY })],
      [1180, runState(JOIN_MS, [{ ...DEVICE, connected: false }])],
      [1920, runState(JOIN_MS)],
    ] as const) {
      const harness = createPanel(width);
      const socket = await openControl(harness, controlPath());
      socket.receive("session:state", state);
      await findScreen();
      expect(screen.queryByRole("navigation")).toBeNull();
      expect(document.querySelector('[data-region="nav"]')).toBeNull();
      expect(screen.queryByTestId("nav-attention")).toBeNull();
      for (const name of ["Patient", "Devices", "Scenario", "Debriefing"]) {
        expect(
          screen
            .queryAllByRole("button")
            .filter((button) =>
              (button.getAttribute("aria-label") ?? button.textContent).startsWith(name),
            ),
        ).toEqual([]);
      }
      cleanup();
    }
  });

  it("MX-90 shows the run screen with the mixing desk and no other view", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    expect(screen.getByRole("region", { name: "Vital signs" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Devices" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Scenario" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Debriefing" })).toBeNull();
  });

  it("MX-90 neither reads nor writes openresus.controlPanel.tab.v1 and starts on the screen whatever it holds", async () => {
    const harness = createPanel(1180);
    harness.services.localStore.setItem(OLD_TAB_KEY, "debriefing");
    const read = vi.spyOn(harness.services.localStore, "getItem");
    const written = vi.spyOn(harness.services.localStore, "setItem");
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    expect(frameRegion()).toBeNull();
    await openDebriefingFrame();
    fireEvent.click(backButton());
    expect(frameRegion()).toBeNull();
    expect(read.mock.calls.map((call) => call[0])).not.toContain(OLD_TAB_KEY);
    expect(written.mock.calls.map((call) => call[0])).not.toContain(OLD_TAB_KEY);
    expect(harness.services.localStore.getItem(OLD_TAB_KEY)).toBe("debriefing");
  });

  it("MX-90 ignores the removed layout storage", async () => {
    const harness = createPanel(800);
    harness.services.localStore.setItem(
      "openresus.controlPanel.layout.v1",
      JSON.stringify({ split: true, left: { kind: "evaluation" }, right: { kind: "patient" } }),
    );
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    expect(frameRegion()).toBeNull();
  });
});

describe("MX-94 the frame over the content area", { timeout: 20_000 }, () => {
  it("MX-94 opens the debriefing from More with 'Back to the run', the title and the hint, over the strip and the content, and the dock stays", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS, [DEVICE], { scenario: SCENARIO_SUMMARY }));
    socket.receive("scenario:progress", progressOf());
    await findScreen();
    await openDebriefingFrame();
    const frame = frameRegion();
    expect(frame).not.toBeNull();
    if (frame === null) {
      throw new Error("The frame is missing");
    }
    expect(within(frame).getByRole("heading", { level: 2, name: "Debriefing" })).toBeTruthy();
    expect(within(frame).getByText("run continues · bottom bar stays active")).toBeTruthy();
    expect(within(frame).getByRole("button", { name: "← Back to the run" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Patient" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Scenario progress" })).toBeNull();
    expect(document.querySelector('[data-region="content"]')?.closest("[hidden]")).not.toBeNull();
    expect(screen.getByRole("button", { name: /^CPR/u }).hasAttribute("disabled")).toBe(false);
    expect(document.querySelector('[data-region="header"]')).not.toBeNull();
    expect(screen.queryByRole("heading", { level: 2, name: "Scenario · ALS dospělý" })).toBeNull();
  });

  it("MX-94 shows the screen again, with what was set up on it, after 'Back to the run'", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    const toggle = screen.getAllByRole("button", { name: "Advanced" })[0];
    if (toggle === undefined) {
      throw new Error("The rhythm column has no Advanced toggle");
    }
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    await openDebriefingFrame();
    fireEvent.click(backButton());
    expect(frameRegion()).toBeNull();
    expect(await screen.findByRole("region", { name: "Patient" })).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: "Advanced" })[0]?.getAttribute("aria-expanded"),
    ).toBe("true");
  });

  it("MX-94 uses the compact density below --wide and the full one from it, as the views did", async () => {
    for (const [width, expected] of [
      [800, "compact"],
      [1180, "compact"],
      [1360, "full"],
    ] as const) {
      const harness = createPanel(width);
      const socket = await openControl(harness, controlPath());
      socket.receive("session:state", runState(JOIN_MS));
      await findScreen();
      await openDebriefingFrame();
      expect(density()).toBe(expected);
      cleanup();
    }
  });

  it("MX-94 moves the focus to the title of the frame when it opens and back to the control that opened it when it closes", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    const more = screen.getByRole("button", { name: "More" });
    more.focus();
    await openDebriefingFrame();
    await vi.waitFor(() => {
      expect(document.activeElement?.id).toBe("frame-title");
    });
    fireEvent.click(backButton());
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(more);
    });
  });

  it("MX-94 leaves out the hint 'run continues' after the run ended, gives the focus back to 'Open debriefing' of the ended bar, which the frame covered, and to the content when the opener is gone", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", endedState());
    const open = await screen.findByRole("button", { name: "Open debriefing" });
    open.focus();
    fireEvent.click(open);
    await screen.findByRole("region", { name: "Debriefing" }, { timeout: SHELL_LOAD_MS });
    expect(document.activeElement?.id).toBe("frame-title");
    // The run has ended and the dock is gone: the hint that says otherwise is not shown.
    expect(screen.queryByText("run continues · bottom bar stays active")).toBeNull();
    fireEvent.click(backButton());
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Open debriefing" }));
    });
    // Opened with nothing focused: the content of the screen takes the focus.
    const again = screen.getByRole("button", { name: "Open debriefing" });
    again.blur();
    fireEvent.click(again);
    await screen.findByRole("region", { name: "Debriefing" }, { timeout: SHELL_LOAD_MS });
    fireEvent.click(backButton());
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(document.querySelector('[data-region="content"]'));
    });
  });

  it("MX-94 makes the screen hidden and the frame inert under a dialog, and keeps the header and the dock usable without one", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    await openDebriefingFrame();
    expect(frameRegion()?.hasAttribute("inert")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "About" }));
    for (const region of ["header", "frame", "dock"]) {
      expect(document.querySelector(`[data-region="${region}"]`)?.hasAttribute("inert")).toBe(true);
    }
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(frameRegion()?.hasAttribute("inert")).toBe(false);
  });

  it("MX-94 asks before it leaves a note of the debriefing with unsaved text and goes on after 'Discard'", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive(
      "session:state",
      runState(JOIN_MS, [DEVICE], {
        scenario: SCENARIO_SUMMARY,
        checklistId: "scenario:als-adult:v2",
      }),
    );
    socket.receive("scenario:progress", progressOf());
    await findScreen();
    await openDebriefingFrame();
    await openCategory("vf-first-cycle");
    fireEvent.click(await screen.findByRole("button", { name: "Note… VF – cycle 1" }));
    fireEvent.input(screen.getByLabelText("Note: VF – cycle 1"), {
      target: { value: "Unsaved" },
    });
    fireEvent.click(backButton());
    const question = screen.getByRole("dialog", { name: "Discard changes?" });
    expect(frameRegion()).not.toBeNull();
    fireEvent.click(within(question).getByRole("button", { name: "Keep editing" }));
    expect(frameRegion()).not.toBeNull();
    fireEvent.click(backButton());
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Discard changes?" })).getByRole("button", {
        name: "Discard",
      }),
    );
    expect(frameRegion()).toBeNull();
  });

  it("MX-95 opens the panel 'Tasks' from 'Edit in Scenario' of the debriefing, over the frame", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive(
      "session:state",
      runState(JOIN_MS, [DEVICE], {
        scenario: SCENARIO_SUMMARY,
        checklistId: "scenario:als-adult:v2",
      }),
    );
    socket.receive("scenario:progress", progressOf());
    await findScreen();
    await openDebriefingFrame();
    await openCategory("vf-first-cycle");
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit in the scenario VF – cycle 1" }),
    );
    expect(await screen.findByRole("dialog", { name: /^Scenario · / })).toBeTruthy();
    expect(frameRegion()).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await vi.waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(screen.getByRole("region", { name: "Debriefing" })).toBeTruthy();
  });
});

describe("header, grid and log", { timeout: 20_000 }, () => {
  it("MX-71 shows the scenario and no logo tile, no app name, no theme toggle and no patient state button", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    const header = screen.getByRole("banner");
    expect(within(header).queryByText("OpenResus")).toBeNull();
    expect(header.querySelector("svg[data-icon='logo']")).toBeNull();
    expect(within(header).queryByRole("button", { name: /theme|mode/iu })).toBeNull();
    expect(within(header).queryByText("Sinus rhythm")).toBeNull();
    expect(within(header).getByRole("heading", { level: 1 }).textContent).toBe("Free run");
    expect(within(header).getByText("no scenario · you control the patient")).toBeTruthy();
    expect(
      within(header)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual([
      "Monitor: MonitorL15 · connected",
      `Training code ${TEST_SESSION_CODE}, show connection QR`,
      "More",
    ]);
  });

  it("MX-34 PS-03 a tap on the pacing chip opens the Pacing dialog over the screen and the frame, and nothing opens it by itself", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    socket.receive("device:status", {
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
      deviceId: "monitor-l15",
      status: {
        powered: true,
        setupProfileId: "factory",
        pacer: { on: true, rateBpm: 70, currentMa: 80, mode: "demand", paused: false },
      },
    });

    const chip = await screen.findByRole("button", {
      name: /^Pacing · no capture, 70\/min · 80 mA/u,
    });
    expect(chip.textContent).toBe("Pacing · no capture · 70/min · 80 mA");
    expect(screen.queryByRole("dialog")).toBeNull();
    await openDebriefingFrame();
    fireEvent.click(chip);

    const dialog = await screen.findByRole("dialog", { name: "Pacing" });
    expect(within(dialog).getByText("MonitorL15 · Demand · 70/min · 80 mA")).toBeTruthy();
    expect(within(dialog).getByRole("group", { name: "Capture threshold" })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(frameRegion()).not.toBeNull();
  });

  it("MX-83 hides the dock after the run ends and shows its length without paused time in the bar, not in the header", async () => {
    const harness = createPanel(800);
    const socket = await openControl(harness, controlPath());
    socket.receive(
      "session:state",
      sessionStateWire({
        run: {
          phase: "ended",
          startedAtMs: 0,
          endedAtMs: 20_000,
          cycleStartedAtMs: 0,
          paused: false,
          pausedTotalMs: 10_000,
          pauseStartedAtMs: null,
        },
      }),
    );
    expect(await screen.findByText("Run ended · 0:10 · the training stays open")).toBeTruthy();
    expect(eventButton()).toBeNull();
    expect(screen.queryByRole("button", { name: /^CPR/u })).toBeNull();
    expect(screen.getByRole("banner").textContent).not.toContain("Run ended");
  });

  it("MX-24 has no run log and no right column at any width", async () => {
    for (const width of [800, 1180, 1400, 1920]) {
      const harness = createPanel(width);
      const socket = await openControl(harness, controlPath());
      socket.receive("session:state", runState(0));
      await findScreen();
      socket.receive("event:logged", {
        seq: 4,
        sessionTimeMs: 5_000,
        source: "instructor",
        type: "recordEvent",
        payload: { catalogueItemId: "adrenaline" },
      });
      expect(screen.queryByRole("complementary")).toBeNull();
      expect(document.querySelector("[data-region='log']")).toBeNull();
      expect(screen.queryByText("Nothing recorded yet.")).toBeNull();
      cleanup();
    }
  });
});

describe("CR-05 modals and the menu", { timeout: 20_000 }, () => {
  it("PV-10 shares a device link without the token and stores the units", async () => {
    const harness = createPanel(800);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Connection QR" }));
    const link = screen.getByLabelText("Device link");
    if (!(link instanceof HTMLInputElement)) {
      throw new Error("The device link is not a field");
    }
    expect(link.value).toBe(`${window.location.origin}/d/${TEST_SESSION_CODE}`);
    expect(link.value.includes(TOKEN)).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Units" }));
    const dialog = screen.getByRole("dialog", { name: "Units" });
    const [etco2] = within(dialog).getAllByRole("radio", { name: "kPa" });
    if (etco2 === undefined) {
      throw new Error("The units dialog has no kPa choice");
    }
    fireEvent.click(etco2);
    expect(harness.services.localStore.getItem(UNITS_STORAGE_KEY)).toContain('"etco2":"kPa"');
  });

  it("MX-73 opens the dialog 'Connection QR' with the code, the QR code and the link from the code chip, the same as the menu does, and closes it with ×", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", {
        name: `Training code ${TEST_SESSION_CODE}, show connection QR`,
      }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Connection QR" });
    expect(within(dialog).getByText(TEST_SESSION_CODE)).toBeTruthy();
    const link = within(dialog).getByLabelText("Device link");
    if (!(link instanceof HTMLInputElement)) {
      throw new Error("The device link is not a field");
    }
    expect(link.value).toBe(`${window.location.origin}/d/${TEST_SESSION_CODE}`);
    const symbol = within(dialog).getByRole("img", { name: "QR code: link to join the training" });
    expect(symbol.querySelectorAll("rect").length).toBe(qrMatrix(link.value).cells.length);
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("MX-73 MX-78 opens the QR dialog and the panel from the chips while the connection is down", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    socket.simulateDisconnect("transport close");
    expect(await screen.findByText("Connection lost – reconnecting…")).toBeTruthy();
    const code = screen.getByRole("button", {
      name: `Training code ${TEST_SESSION_CODE}, show connection QR`,
    });
    expect(code.hasAttribute("disabled")).toBe(false);
    fireEvent.click(code);
    expect(await screen.findByRole("dialog", { name: "Connection QR" })).toBeTruthy();
  });

  it("joins with the language of the app and sends instructor:locale when it changes", async () => {
    const harness = createPanel(800);
    const socket = await openControl(harness, controlPath());
    socket.respondTo("instructor:locale", () => ({ ok: true }));
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    expect(socket.sentOf("session:join").map((message) => message.payload)).toMatchObject([
      { role: "instructor", locale: "en" },
    ]);
    expect(socket.sentOf("instructor:locale")).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Language" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Language" }), {
      target: { value: "cs" },
    });

    await vi.waitFor(() => {
      expect(socket.sentOf("instructor:locale").map((message) => message.payload)).toEqual([
        { locale: "cs" },
      ]);
    });
  });

  it("a panel opened in Czech joins in Czech", async () => {
    const harness = createPanel(800);
    harness.services.localStore.setItem("openresus.locale", "cs");
    const socket = await openControl(harness, controlPath());

    expect(socket.sentOf("session:join").map((message) => message.payload)).toMatchObject([
      { role: "instructor", locale: "cs" },
    ]);
  });

  it("CR-05 closes every menu dialog on a click outside, on Escape and on ×", async () => {
    const harness = createPanel(800);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    for (const item of ["Connection QR", "Language", "Units", "About", "End run", "End training"]) {
      fireEvent.click(screen.getByRole("button", { name: "More" }));
      fireEvent.click(screen.getByRole("menuitem", { name: item }));
      const scrim = screen.getByRole("dialog").parentElement;
      expect(scrim).not.toBeNull();
      if (scrim !== null) {
        fireEvent.pointerDown(scrim);
        fireEvent.click(scrim);
      }
      expect(screen.queryByRole("dialog")).toBeNull();
    }
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Language" }));
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("CR-05 makes the header, the content and the dock inert under a dialog", async () => {
    const harness = createPanel(800);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "About" }));
    for (const region of ["header", "content", "dock"]) {
      const element = document.querySelector(`[data-region="${region}"]`);
      expect(element?.hasAttribute("inert")).toBe(true);
    }
    fireEvent.keyDown(document.body, { key: "Escape" });
    for (const region of ["header", "content", "dock"]) {
      expect(document.querySelector(`[data-region="${region}"]`)?.hasAttribute("inert")).toBe(
        false,
      );
    }
  });

  it("CR-28 MX-71 offers the theme switch in the menu at every width, as the header has no toggle", async () => {
    for (const width of [360, 600, 699, 700, 800, 1180, 1920]) {
      const harness = createPanel(width);
      const socket = await openControl(harness, controlPath());
      socket.receive("session:state", runState(JOIN_MS));
      await findScreen();
      fireEvent.click(screen.getByRole("button", { name: "More" }));
      expect(screen.getByRole("menuitem", { name: /theme$/u })).toBeTruthy();
      expect(screen.getByRole("menuitem", { name: "Language" })).toBeTruthy();
      cleanup();
    }
  });

  it("shows the reconnecting banner and disables commands", async () => {
    const harness = createPanel(800);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    const before = socket.sentOf("instructor:command").length;
    socket.simulateDisconnect("transport close");
    expect(await screen.findByText("Connection lost – reconnecting…")).toBeTruthy();
    expect(cprButton().hasAttribute("disabled")).toBe(true);
    fireEvent.click(cprButton());
    expect(socket.sentOf("instructor:command")).toHaveLength(before);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(screen.getByRole("menuitem", { name: "End training" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(screen.getByRole("menuitem", { name: "Language" }).hasAttribute("disabled")).toBe(false);
    socket.simulateConnect();
    await flush();
    await vi.waitFor(() => {
      expect(screen.queryByText("Connection lost – reconnecting…")).toBeNull();
    });
    expect(cprButton().hasAttribute("disabled")).toBe(false);
  });

  it("shows the CPR wanted state at once, confirms with the snapshot and reverts on refusal", async () => {
    const harness = createPanel(800);
    harness.holdCommands = true;
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    const cpr = cprButton();
    fireEvent.click(cpr);
    expect(cpr.getAttribute("aria-busy")).toBe("true");
    expect(cpr.getAttribute("aria-pressed")).toBe("true");
    expect(cpr.textContent).toContain("sending…");
    const sent = socket.sentOf("instructor:command").at(-1);
    if (sent === undefined) {
      throw new Error("The CPR command was not sent");
    }
    expect(sent.payload).toEqual({ type: "setFlags", flags: { cprInProgress: true } });
    sent.acknowledge({ ok: true });
    await flush();
    const base = snapshotWire(2);
    socket.receive("patient:snapshot", {
      ...base,
      flags: { ...objectOf(base["flags"]), cprInProgress: true },
    });
    await vi.waitFor(() => {
      expect(cprButton().getAttribute("aria-busy")).toBe("false");
    });
    expect(cprButton().getAttribute("aria-pressed")).toBe("true");
    expect(cprButton().textContent).toContain("running · tap to stop");
    cleanup();

    const refused = createPanel(800);
    refused.commandAck = { ok: false, error: "conflict" };
    const refusedSocket = await openControl(refused, controlPath());
    refusedSocket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    fireEvent.click(cprButton());
    await vi.waitFor(() => {
      expect(screen.getAllByText("The training refused the change.").length).toBeGreaterThan(0);
    });
    expect(cprButton().getAttribute("aria-pressed")).toBe("false");
    expect(cprButton().textContent).toContain("not running · start");
  });

  it("sends pauseRun from the timer and opens the event sheet without disabling the dock", async () => {
    const harness = createPanel(800);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Pause run" }));
    expect(socket.sentOf("instructor:command").at(-1)?.payload).toEqual({ type: "pauseRun" });
    const addEvent = eventButton();
    if (addEvent === null) {
      throw new Error("The event button is missing");
    }
    fireEvent.click(addEvent);
    expect(await screen.findByRole("dialog", { name: "Record an event" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Adrenaline 1 mg" })).toBeTruthy();
  });
});

describe("MX-10 the scenario on the run screen", { timeout: 20_000 }, () => {
  const SCENARIO_STATE = { scenario: SCENARIO_SUMMARY, checklistId: "scenario:als-adult:v2" };

  async function openWithScenario(width: number, view = progressOf()): Promise<AutoConnectSocket> {
    const harness = createPanel(width);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS, [DEVICE], SCENARIO_STATE));
    socket.receive("scenario:progress", view);
    await findScreen();
    return socket;
  }

  it("MX-10 puts the phase strip under the header, before the content, at every width", async () => {
    for (const width of [800, 1400]) {
      cleanup();
      await openWithScenario(width);
      const phases = await screen.findByRole("list", { name: "Scenario progress" });
      const header = screen.getByRole("banner");
      const content = document.querySelector("main[data-region='content']");
      if (content === null) {
        throw new Error("The content region is missing");
      }
      expect(
        header.compareDocumentPosition(phases) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        phases.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(within(phases).getAllByRole("button")).toHaveLength(4);
      expect(screen.queryByRole("button", { name: /2\/4 · VF/u })).toBeNull();
    }
  });

  it("MX-12 derives the lines of a card from the scenario of the session", async () => {
    await openWithScenario(1400);
    const phases = await screen.findByRole("list", { name: "Scenario progress" });
    expect(
      within(phases).getByRole("button", { name: /^3\. .*Sinus rhythm · HR 100/u }),
    ).toBeTruthy();
  });

  it("MX-15 shows the pending transition in the bar under the strip and in no other place", async () => {
    await openWithScenario(
      800,
      progressOf({
        pending: {
          transitionIndex: 0,
          toTitle: "VF – 3. cyklus",
          reason: "Výboj 200 J",
          remainingMs: 5_000,
        },
      }),
    );
    expect(await screen.findByRole("group", { name: /AUTOMATIC IN/u })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Now" })).toHaveLength(1);
  });

  it("MX-10 shows neither the strip nor the bar in the manual mode and no empty row", async () => {
    for (const width of [800, 1400]) {
      cleanup();
      const harness = createPanel(width);
      const socket = await openControl(harness, controlPath());
      socket.receive("session:state", runState(JOIN_MS));
      await findScreen();
      expect(screen.queryByRole("list", { name: "Scenario progress" })).toBeNull();
      expect(document.querySelector("[data-region='phases']")).toBeNull();
    }
  });

  it("MX-10 forgets the strip and the panel when the session drops the scenario", async () => {
    const socket = await openWithScenario(1400);
    expect(await screen.findByRole("list", { name: "Scenario progress" })).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: /^Tasks / }));
    expect(await screen.findByRole("dialog", { name: /^Scenario · / })).toBeTruthy();
    socket.receive("session:state", runState(JOIN_MS));
    await vi.waitFor(() => {
      expect(screen.queryByRole("list", { name: "Scenario progress" })).toBeNull();
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("MX-24 shows no scenario card at any width: the tasks are in the panel from the strip", async () => {
    for (const width of [800, 1400]) {
      cleanup();
      await openWithScenario(width);
      await screen.findByRole("list", { name: "Scenario progress" });
      expect(screen.queryByRole("region", { name: /^SCENARIO · / })).toBeNull();
      expect(screen.queryByRole("complementary")).toBeNull();
      expect(screen.getByRole("button", { name: /^Tasks \d+\/\d+$/u })).toBeTruthy();
    }
  });
});

const NOTICE_LINES = [
  [
    "en",
    "connecting",
    "Connecting…",
    "Connecting the control panel to the training server.",
    false,
  ],
  ["cs", "connecting", "Připojuji…", "Spojuji ovládací panel se serverem tréninků.", false],
  [
    "en",
    "refused",
    "The control link was refused.",
    "The link is invalid or belongs to another training.",
    true,
  ],
  [
    "cs",
    "refused",
    "Odkaz na ovládání byl odmítnut.",
    "Odkaz je neplatný nebo patří k jinému tréninku.",
    true,
  ],
  [
    "en",
    "missing",
    "This page needs the control link.",
    "Open it through the link you received when the training was created.",
    true,
  ],
  [
    "cs",
    "missing",
    "Tato stránka potřebuje odkaz na ovládání.",
    "Otevřete ji přes odkaz, který jste dostali při založení tréninku.",
    true,
  ],
  [
    "en",
    "ended",
    "The training has ended",
    "The debriefing of this training can no longer be opened.",
    true,
  ],
  ["cs", "ended", "Trénink skončil", "Debriefing tohoto tréninku už nejde otevřít.", true],
] as const;

describe("RS-03 the notice pages", () => {
  it.each(NOTICE_LINES)(
    "RS-03 says in %s for %s: the title, one explanatory line, and the link home only when it is not connecting",
    (locale, kind, title, hint, hasLink) => {
      render(() => (
        <FullCatalogues locale={locale}>
          <NoticePage kind={kind} />
        </FullCatalogues>
      ));
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
      expect(screen.getByText(hint)).toBeTruthy();
      expect(screen.queryAllByRole("link")).toHaveLength(hasLink ? 1 : 0);
      expect(document.querySelectorAll("p")).toHaveLength(1);
      cleanup();
    },
  );

  it("RS-03 MX-85 says that the training already has the most control panels instead of a refused link", () => {
    render(() => (
      <FullCatalogues>
        <NoticePage kind="refused" full />
      </FullCatalogues>
    ));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "The training already has the most control panels.",
    );
    expect(
      screen.getByText(
        "Close a control panel of this training that is not needed, then open the link again.",
      ),
    ).toBeTruthy();
    expect(document.querySelector("[data-kind='refused'][class*='badge']")).not.toBeNull();
  });

  it.each([
    ["refused", "badge"],
    ["missing", "badge"],
    ["ended", "badge"],
    ["connecting", "spinner"],
  ] as const)("RS-03 draws %s with a %s and never both", (kind, mark) => {
    render(() => (
      <FullCatalogues>
        <NoticePage kind={kind} />
      </FullCatalogues>
    ));
    const badge = document.querySelector("[data-kind][class*='badge']");
    const spinner = document.querySelector("[class*='spinner']");
    expect(badge !== null).toBe(mark === "badge");
    expect(spinner !== null).toBe(mark === "spinner");
    expect(document.querySelectorAll("svg")).toHaveLength(mark === "badge" ? 1 : 0);
    cleanup();
  });

  it("RS-03 centres the page, limits the text to 22 rem and spaces the parts by --app-space-4", () => {
    const page = declarationsOf(NOTICE, ".notice");
    expect(page.get("align-items")).toBe("center");
    expect(page.get("justify-content")).toBe("center");
    const content = declarationsOf(NOTICE, ".content");
    expect(content.get("max-width")).toBe("22rem");
    expect(content.get("text-align")).toBe("center");
    expect(content.get("gap")).toBe("var(--app-space-4)");
    expect(content.get("align-items")).toBe("center");
  });

  it("RS-03 draws a 48 px round badge with a 22 px icon in the tint and colour of its kind", () => {
    const badge = declarationsOf(NOTICE, ".badge");
    expect(badge.get("width")).toBe("3rem");
    expect(badge.get("height")).toBe("3rem");
    expect(badge.get("border-radius")).toBe("var(--radius-pill)");
    expect(declarationsOf(NOTICE, ".icon").get("width")).toBe("1.375rem");
    for (const [kind, tone] of [
      ["refused", "danger"],
      ["missing", "warn"],
      ["ended", "ok"],
    ] as const) {
      const rule = declarationsOf(NOTICE, `.badge[data-kind="${kind}"]`);
      expect(rule.get("color")).toBe(`var(--color-${tone})`);
      expect(rule.get("background-color")).toBe(`var(--color-${tone}-tint)`);
    }
  });

  it("RS-03 draws the link home as a 44 px secondary button and stops the spinner for reduced motion", () => {
    const home = declarationsOf(NOTICE, ".home");
    expect(home.get("min-height")).toBe("var(--target-min)");
    expect(home.get("background-color")).toBe("var(--color-surface)");
    expect(declarationsOf(NOTICE, ".hint").get("font-size")).toBe("var(--font-size-small)");
    expect(NOTICE).toMatch(
      /prefers-reduced-motion: reduce\)\s*\{\s*\.spinner\s*\{\s*animation: none/u,
    );
  });
});

describe("RS-03 the start failure of the device page", () => {
  it("RS-03 centres the failure text horizontally and vertically in the host", () => {
    const failure = declarationsOf(HOST, ".failure");
    expect(failure.get("display")).toBe("flex");
    expect(failure.get("align-items")).toBe("center");
    expect(failure.get("justify-content")).toBe("center");
    expect(failure.get("text-align")).toBe("center");
    expect(failure.get("inset")).toBe("0");
  });
});

/** `session:state` of a run that ended after 20 s, 10 s of them paused. */
function endedState(): Record<string, unknown> {
  return sessionStateWire({
    run: {
      phase: "ended",
      startedAtMs: 0,
      endedAtMs: 20_000,
      cycleStartedAtMs: 0,
      paused: false,
      pausedTotalMs: 10_000,
      pauseStartedAtMs: null,
    },
    devices: [DEVICE],
  });
}

/** The bar of the shell under the strip: the lost connection, the unread record or the ended run. */
function shellBar(): HTMLElement | null {
  return document.querySelector("[data-kind='ended'], [data-kind='offline'], [data-kind='unread']");
}

describe("MX-130 a training whose record cannot be read", { timeout: 20_000 }, () => {
  it("MX-130 says so under the header of a run without a scenario, and the run screen stays usable", async () => {
    const harness = createPanel(1180);
    const { httpGet } = harness.services;
    const refusing: PanelHarness = {
      ...harness,
      services: {
        ...harness.services,
        httpGet: (path, options) =>
          path.includes("/events")
            ? Promise.resolve({ status: 500, json: () => Promise.resolve({ error: "internal" }) })
            : httpGet(path, options),
      },
    };
    const socket = await openControl(refusing, controlPath());
    socket.receive("session:state", runState(0));
    await vi.waitFor(() => {
      expect(shellBar()?.getAttribute("data-kind")).toBe("unread");
    });
    expect(shellBar()?.textContent).toBe(
      "The run record could not be loaded, so the evaluation cannot be changed.",
    );
    expect(shellBar()?.getAttribute("role")).toBe("status");
    expect(screen.getByRole("region", { name: "Vital signs" })).toBeTruthy();
    expect(eventButton()).not.toBeNull();
  });

  it("MX-130 shows no bar while the record was read", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(0));
    await findScreen();
    await flush();
    expect(shellBar()).toBeNull();
  });
});

describe("MX-83 the ended run on the run screen", { timeout: 20_000 }, () => {
  it("MX-83 shows the bar with Open debriefing, no dock and no label in the header for a panel opened after the end, and shows the screen, not the debriefing", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", endedState());
    await vi.waitFor(() => {
      expect(shellBar()?.getAttribute("data-kind")).toBe("ended");
    });
    const bar = shellBar();
    if (bar === null) {
      throw new Error("The bar is missing");
    }
    expect(bar.textContent).toContain("Run ended · 0:10 · the training stays open");
    expect(within(bar).getByRole("button", { name: "Open debriefing" })).toBeTruthy();
    expect(document.querySelector('[data-region="dock"]')).toBeNull();
    expect(screen.getByRole("banner").textContent).not.toContain("Run ended");
    expect(frameRegion()).toBeNull();
    expect(screen.getByRole("region", { name: "Patient" })).toBeTruthy();
  });

  it("MX-83 MX-94 Open debriefing shows the debriefing in the frame, which covers the bar, and 'Back to the run' brings the bar back", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", endedState());
    fireEvent.click(await screen.findByRole("button", { name: "Open debriefing" }));
    expect(
      await screen.findByRole("region", { name: "Debriefing" }, { timeout: SHELL_LOAD_MS }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open debriefing" })).toBeNull();
    fireEvent.click(backButton());
    expect(frameRegion()).toBeNull();
    expect(screen.getByRole("button", { name: "Open debriefing" })).toBeTruthy();
    expect(shellBar()?.getAttribute("data-kind")).toBe("ended");
  });

  it("MX-83 MX-94 opens the debriefing in the frame by itself after this panel ended the run, stores nothing, and shows the ended screen with its bar after 'Back to the run'", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "End run" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "End the run?" })).getByRole("button", {
        name: "End",
      }),
    );
    await vi.waitFor(() => {
      expect(frameRegion()).not.toBeNull();
    });
    expect(socket.sentOf("instructor:command").at(-1)?.payload).toEqual({ type: "endRun" });
    expect(harness.services.localStore.getItem(OLD_TAB_KEY)).toBeNull();
    socket.receive("session:state", endedState());
    await vi.waitFor(() => {
      expect(shellBar()?.getAttribute("data-kind")).toBe("ended");
    });
    expect(frameRegion()).not.toBeNull();
    fireEvent.click(backButton());
    expect(frameRegion()).toBeNull();
    expect(screen.getByRole("region", { name: "Patient" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open debriefing" })).toBeTruthy();
    expect(document.querySelector('[data-region="dock"]')).toBeNull();
  });

  it("MX-83 does not open the frame when the server refuses End run, and says so in a toast", async () => {
    const harness = createPanel(1180);
    harness.commandAck = { ok: false, error: "conflict" };
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "End run" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "End the run?" })).getByRole("button", {
        name: "End",
      }),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "The training refused the change.",
    );
    expect(frameRegion()).toBeNull();
  });

  it("MX-83 MX-94 does not open the frame when the run was ended elsewhere, also after a reconnect", async () => {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    socket.receive("session:state", endedState());
    await vi.waitFor(() => {
      expect(shellBar()?.getAttribute("data-kind")).toBe("ended");
    });
    expect(frameRegion()).toBeNull();
    socket.simulateDisconnect("transport close");
    await vi.waitFor(() => {
      expect(shellBar()?.getAttribute("data-kind")).toBe("offline");
    });
    socket.simulateConnect();
    socket.receive("session:state", endedState());
    await vi.waitFor(() => {
      expect(shellBar()?.getAttribute("data-kind")).toBe("ended");
    });
    expect(frameRegion()).toBeNull();
  });
});

describe("MX-85 the lost connection on the run screen", { timeout: 20_000 }, () => {
  async function lost(): Promise<AutoConnectSocket> {
    const harness = createPanel(1180);
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    socket.simulateDisconnect("transport close");
    await vi.waitFor(() => {
      expect(shellBar()?.getAttribute("data-kind")).toBe("offline");
    });
    return socket;
  }

  it("MX-85 stands the bar under the strip, before the content, and dims the content and the dock", async () => {
    await lost();
    const bar = shellBar();
    expect(bar?.textContent).toBe("Connection lost – reconnecting…");
    expect(bar?.getAttribute("role")).toBe("status");
    const content = document.querySelector("main[data-region='content']");
    expect(content?.getAttribute("data-enabled")).toBe("false");
    expect(document.querySelector('[data-region="dock"]')?.getAttribute("data-enabled")).toBe(
      "false",
    );
    if (bar === null || content === null) {
      throw new Error("The bar or the content is missing");
    }
    expect(bar.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelectorAll("[data-kind='offline']")).toHaveLength(1);
  });

  it("MX-85 names the bar as the description of every disabled command control, in the content and in the dock", async () => {
    await lost();
    const bar = shellBar();
    const increase = await screen.findByRole("button", { name: "Increase HR" });
    for (const control of [
      cprButton(),
      screen.getByRole("button", { name: "Pause run" }),
      screen.getByRole("button", { name: /^Record a rhythm analysis/u }),
      increase,
    ]) {
      expect(control.hasAttribute("disabled")).toBe(true);
      expect(control.getAttribute("aria-describedby")).toBe(bar?.id);
    }
    expect(bar?.id).toBe("run-connection-banner");
  });

  it("MX-85 MX-94 opens More, its dialogs and the debriefing in the frame while the connection is down, read-only and dimmed", async () => {
    await lost();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(screen.getByRole("menuitem", { name: "Language" }).hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("menuitem", { name: "End training" }).hasAttribute("disabled")).toBe(
      true,
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Debriefing" }));
    expect(await screen.findByRole("region", { name: "Debriefing" })).toBeTruthy();
    expect(frameRegion()?.getAttribute("data-enabled")).toBe("false");
    expect(shellBar()?.getAttribute("data-kind")).toBe("offline");
  });

  it("MX-85 takes the bar, the dimming and the descriptions away when the connection is back", async () => {
    const socket = await lost();
    socket.simulateConnect();
    await flush();
    await vi.waitFor(() => {
      expect(shellBar()).toBeNull();
    });
    expect(
      document.querySelector("main[data-region='content']")?.getAttribute("data-enabled"),
    ).toBe("true");
    expect(cprButton().hasAttribute("disabled")).toBe(false);
    expect(cprButton().hasAttribute("aria-describedby")).toBe(false);
  });
});

describe("MX-84 MX-88 the refusal toast on the run screen", { timeout: 20_000 }, () => {
  it("MX-84 shows the danger toast 'The training refused the change.' for a refused command and closes it after 5 s of the injected clock", async () => {
    const harness = createPanel(1180);
    harness.commandAck = { ok: false, error: "conflict" };
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Pause run" }));
    const toast = await screen.findByRole("alert");
    expect(toast.textContent).toContain("The training refused the change.");
    expect(toast.getAttribute("data-tone")).toBe("danger");
    harness.clock.advanceBy(4_999);
    expect(screen.queryByRole("alert")).not.toBeNull();
    harness.clock.advanceBy(1);
    await vi.waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
  });

  it("MX-84 closes the toast with its × button", async () => {
    const harness = createPanel(1180);
    harness.commandAck = { ok: false, error: "conflict" };
    const socket = await openControl(harness, controlPath());
    socket.receive("session:state", runState(JOIN_MS));
    await findScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Pause run" }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Close message" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

/** An analytics client config with a recorder, answered by the page's own server. */
const ANALYTICS_ON = {
  analytics: {
    provider: "umami",
    scriptUrl: "https://analytics.example.org/script.js",
    websiteId: "9b2a7a40-2f3e-4e7b-8a52-6f1c0c0d9e11",
    recorderUrl: "https://analytics.example.org/recorder.js",
  },
};

function renderWithAnalytics(harness: PanelHarness, body: unknown): void {
  render(() => (
    <App
      services={harness.services}
      analytics={{
        httpGet: () => Promise.resolve({ status: 200, json: () => Promise.resolve(body) }),
      }}
    />
  ));
}

describe("control panel shell with analytics", { timeout: 20_000 }, () => {
  afterEach(() => {
    removeInsertedScripts();
    Reflect.deleteProperty(window, "umamiConfig");
  });

  it("AR-01 AR-02 shows no bar on the setup screen and the run screen and records without any choice when a recorder is configured", async () => {
    for (const [path, screenName] of [
      [`/control/${TEST_SESSION_ID}/setup`, "Open control panel"],
      [`/control/${TEST_SESSION_ID}`, undefined],
    ] as const) {
      const harness = createPanel(800);
      harness.services.sessionStore.setItem(controlTokenKey(TEST_SESSION_ID), TOKEN);
      visit(path);
      renderWithAnalytics(harness, ANALYTICS_ON);
      await vi.waitFor(
        () => {
          expect(harness.sockets[0]).toBeDefined();
        },
        { timeout: SHELL_LOAD_MS },
      );
      harness.sockets[0]?.receive("session:state", runState(JOIN_MS));
      expect(
        screenName === undefined
          ? await findScreen()
          : await screen.findByRole("button", { name: screenName }, { timeout: SHELL_LOAD_MS }),
      ).toBeTruthy();
      await vi.waitFor(
        () => {
          expect(
            document.head.querySelector("script[data-openresus-analytics='recorder']"),
          ).not.toBeNull();
        },
        { timeout: SHELL_LOAD_MS },
      );
      expect(screen.queryByRole("region", { name: "Screen recording consent" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Allow recording" })).toBeNull();
      expect(
        harness.services.localStore.getItem("openresus.analytics.replayConsent.v1"),
      ).toBeNull();
      cleanup();
      removeInsertedScripts();
    }
  });

  it("AN-05 AN-07 inserts the tracker only after the control route removed the token from the address", async () => {
    const harness = createPanel(800);
    visit(controlPath());
    renderWithAnalytics(harness, ANALYTICS_ON);
    await vi.waitFor(
      () => {
        expect(
          document.head.querySelector("script[data-openresus-analytics='tracker']"),
        ).not.toBeNull();
      },
      { timeout: SHELL_LOAD_MS },
    );
    expect(window.location.hash).toBe("");
    const tracker = document.head.querySelector("script[data-openresus-analytics='tracker']");
    expect(tracker?.getAttribute("src")).toBe("https://analytics.example.org/script.js");
    expect(JSON.stringify(Reflect.get(window, "umamiConfig"))).not.toContain(TOKEN);
  });

  it("AN-04 loads nothing when the server says analytics is off", async () => {
    const harness = createPanel(800);
    harness.services.sessionStore.setItem(controlTokenKey(TEST_SESSION_ID), TOKEN);
    visit(`/control/${TEST_SESSION_ID}`);
    renderWithAnalytics(harness, { analytics: null });
    await vi.waitFor(
      () => {
        expect(harness.sockets[0]).toBeDefined();
      },
      { timeout: SHELL_LOAD_MS },
    );
    harness.sockets[0]?.receive("session:state", runState(JOIN_MS));
    expect(await findScreen()).toBeTruthy();
    expect(document.head.querySelector("script[data-openresus-analytics]")).toBeNull();
  });
});
