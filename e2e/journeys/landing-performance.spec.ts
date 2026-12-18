import { readdirSync } from "node:fs";
import { basename, extname, join } from "node:path";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { LandingPage, PictureDownloads } from "../pages/landing.page.js";
import { LoadRecorder, gzipTotal, ofKind, rawTotal } from "../pages/load-recorder.js";
import { ThemePage } from "../pages/theme.page.js";

import type { RecordedRequest } from "../pages/load-recorder.js";
import type { Page } from "@playwright/test";

const LARGE = { width: 1920, height: 1080 } as const;
const PHONE = { width: 390, height: 844 } as const;

/** Limits of LB-06 for the first render of `/`, in bytes of gzip (1 kB = 1000 bytes). */
const LB06_SCRIPT_LIMIT_BYTES = 120_000;
const LB06_STYLE_LIMIT_BYTES = 14_000;

/**
 * The most the pictures of one fully scrolled visit may weigh, in bytes (LN-27). The visit is the
 * page as it opens: each step scrolled into view once, the first tab of steps 2 and 3 each, four
 * pictures. It is measured at density 1 and at density 3 (a phone of 390 px at density 3 draws the
 * column at about 810 device pixels and takes the 1280 px files; density 2 stays at 640 px). The
 * worst visit, with every tab chosen, is measured at density 1 only: ten pictures of 640 px. At
 * density 3 it would take ten files of 1280 px, which together pass 450 kB (452,192 bytes), and
 * LN-27 does not ask for it.
 */
const PICTURE_BUDGET_BYTES = 450_000;

/**
 * The guards of the entry (`/` at 1920 x 1080 and at 390 x 844, same numbers), in bytes of gzip: a
 * measured size plus 10 %, rounded up to whole hundreds (LB-06). The script guard comes from 75,203
 * bytes, the style guard from 7,226. A change that needs more than this measures again and says so
 * in a commit of its own, and never goes above the limits of LB-06.
 */
const SCRIPT_BUDGET_BYTES = 82_800;
const STYLE_BUDGET_BYTES = 8_000;

/**
 * A text that only the code of one area contains, so a script that holds it holds that code. Each
 * one is a string of the source that survives minification. The journey for the setup route proves
 * that every marker exists in the build, so a marker that stops matching cannot let the check pass
 * without looking (LB-07).
 */
const CODE_MARKERS: Readonly<Record<string, string>> = {
  "socket.io client": "socket.io",
  audio: "AudioContext",
  device: "derivedSetupValues",
  waveform: "INVALID_GENERATOR_PARAMS",
  scenario: "scenarioId",
  "control panel": "controlPanel.shell.connecting",
};

/**
 * Exactly the chunks `/` may request, by the name the build gives them (the hash is cut off). A new
 * chunk on `/` makes the first test fail until someone looks at it and lists it here, so a route
 * chunk that holds none of the markers above cannot slip in under the budget. The route journeys
 * prove that the names of the route chunks are not in this list. The bundler names a shared chunk
 * after one of its modules, so a name can change with the order of the imports although the content is
 * the same: `index` holds the dialogs, the button and the segmented control with the style sheet of the
 * overlays; `translator` the translation function; `landing` the catalogues of `common` and `landing`
 * in every language, which the routes share; `paper-icons` the link button and the icons that the
 * header and the dialogs draw, which the device picker shares; `analytics-context` the context of the
 * optional analytics. The analytics chunk itself is not requested on `/` while analytics is off.
 */
const ENTRY_SCRIPT_CHUNKS = [
  "analytics-context",
  "class-names",
  "index",
  "landing",
  "paper-icons",
  "translator",
  "translator-context",
];
const ENTRY_STYLE_CHUNKS = ["index", "paper-icons"];

/** The name of a built chunk without its hash: `/assets/index-a1B2c3D4.js` gives `index`. */
function chunkName(path: string): string {
  return /^\/assets\/(.+)-[A-Za-z0-9_-]{8}\.(?:js|css)$/u.exec(path)?.[1] ?? path;
}

function chunkNames(requests: readonly RecordedRequest[]): readonly string[] {
  return requests.map((request) => chunkName(request.path)).sort();
}

const REPOSITORY_ROOT = join(import.meta.dirname, "..", "..");
const ART_EXTENSIONS: readonly string[] = [".webp", ".png", ".jpg", ".jpeg", ".svg"];

/** The file names (without extension) of the pictures in `devices/<id>/assets`: the art of the devices. */
function deviceArtNames(): readonly string[] {
  const devices = join(REPOSITORY_ROOT, "devices");
  const names = readdirSync(devices, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.parentPath.includes("/assets"))
    .filter((entry) => ART_EXTENSIONS.includes(extname(entry.name)))
    .map((entry) => basename(entry.name, extname(entry.name)));
  return [...new Set(names)];
}

/** Requests for a built file of the art of a device: `/assets/device-front-a1B2c3D4.svg`. */
function deviceArtRequests(requests: readonly RecordedRequest[]): readonly string[] {
  const names = deviceArtNames();
  return requests
    .map((request) => request.path)
    .filter((path) => {
      const match = /^\/assets\/(.+)-[A-Za-z0-9_-]{8}\.(?:webp|png|jpe?g|svg)$/u.exec(path);
      return match !== null && names.includes(match[1] ?? "");
    });
}

/** Idle time the page gets in the idle test: long enough for any timer a page would set to wait for a download. */
const IDLE_MS = 10 * 60_000;

const VIEWPORTS = [
  { name: "1920 x 1080", size: LARGE },
  { name: "390 x 844", size: PHONE },
] as const;

/** The windows of the layout-shift journey: the two of the other journeys and the widths where the model options are tightest (LL-26). */
const SHIFT_VIEWPORTS = [
  ...VIEWPORTS,
  { name: "1280 x 800", size: { width: 1280, height: 800 } },
  { name: "1180 x 820", size: { width: 1180, height: 820 } },
] as const;

function scriptTexts(responses: readonly RecordedRequest[]): string {
  return ofKind(responses, "script")
    .map((script) => script.text)
    .join("\n");
}

/** What the first load of a route requested, as a table for the failure message and the notes. */
function describeLoad(responses: readonly RecordedRequest[]): string {
  const rows = [...ofKind(responses, "script"), ...ofKind(responses, "style")]
    .map((item) => `${item.path} raw ${String(item.bytes)} gzip ${String(item.gzipBytes)}`)
    .sort();
  return rows.join("\n");
}

/** The files the page's images have chosen; an image without a source (a picture that is not near yet) has none (LL-44). */
async function imageSources(page: Page): Promise<readonly string[]> {
  return page.evaluate((): string[] =>
    Array.from(document.images)
      .filter((image) => image.currentSrc !== "")
      .map((image) => new URL(image.currentSrc, document.baseURI).href),
  );
}

/** What one picture of the page is doing: in the window, asked for, and the width of the file it chose and needs. */
interface PictureState {
  readonly inView: boolean;
  readonly requested: boolean;
  readonly chosenWidth: number;
  readonly neededWidth: number;
}

/** The state of every picture of "How it works", from the browser. */
async function pictureStates(page: Page): Promise<readonly PictureState[]> {
  return page.evaluate((): PictureState[] =>
    Array.from(document.querySelectorAll<HTMLImageElement>("main ol img")).map((image) => {
      const box = image.getBoundingClientRect();
      const inView = box.bottom > 0 && box.top < window.innerHeight;
      const chosen = Number(/-(\d+)-[A-Za-z0-9_-]{8}\.webp$/u.exec(image.currentSrc)?.[1] ?? 0);
      // The picture is as wide as its box, or as the height of the box allows (a device front).
      const ratio = image.naturalWidth / Math.max(1, image.naturalHeight);
      const drawn = Math.min(box.width, box.height * ratio);
      return {
        inView,
        requested: image.currentSrc !== "",
        chosenWidth: chosen,
        neededWidth: drawn * window.devicePixelRatio <= 640 ? 640 : 1280,
      };
    }),
  );
}

test.describe("landing page performance", () => {
  for (const viewport of VIEWPORTS) {
    test(`LB-05 LB-06 LB-07 LL-18 loads only the entry at ${viewport.name}: no heavy code, no font, no audio, no socket, no API call, no picture, within the budget`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize(viewport.size);
      const recorder = new LoadRecorder(page);
      const landing = new LandingPage(page);
      await landing.open();
      const loaded = await recorder.settle();
      await testInfo.attach("landing-load", {
        body: describeLoad(loaded),
        contentType: "text/plain",
      });
      const scripts = ofKind(loaded, "script");
      const styles = ofKind(loaded, "style");

      expect(chunkNames(scripts)).toEqual(ENTRY_SCRIPT_CHUNKS);
      expect(chunkNames(styles)).toEqual(ENTRY_STYLE_CHUNKS);
      expect(deviceArtRequests(loaded)).toEqual([]);
      for (const [area, marker] of Object.entries(CODE_MARKERS)) {
        expect(scriptTexts(loaded).includes(marker), `a script on / holds ${area} code`).toBe(
          false,
        );
      }
      expect(ofKind(loaded, "font").map((item) => item.path)).toEqual([]);
      expect(ofKind(loaded, "audio").map((item) => item.path)).toEqual([]);
      // The one request a page makes about analytics, to its own server (AN-04).
      expect(ofKind(loaded, "api").map((item) => item.path)).toEqual(["/api/client-config"]);
      expect(ofKind(loaded, "socket").map((item) => item.path)).toEqual([]);
      expect(recorder.webSocketCount()).toBe(0);
      // The section "How it works" mounts after the first screen, but its pictures have no source until they come near (LL-44, LL-18).
      expect(await imageSources(page)).toEqual([]);
      expect(ofKind(loaded, "image").map((item) => item.url)).toEqual([]);
      // The only pictures are the ones the landing page shows.
      const shown = await imageSources(page);
      expect(
        ofKind(loaded, "image")
          .map((item) => item.url)
          .filter((url) => !shown.includes(url)),
      ).toEqual([]);

      expect(LB06_SCRIPT_LIMIT_BYTES).toBeGreaterThanOrEqual(SCRIPT_BUDGET_BYTES);
      expect(LB06_STYLE_LIMIT_BYTES).toBeGreaterThanOrEqual(STYLE_BUDGET_BYTES);
      expect(
        gzipTotal(scripts),
        `script gzip bytes of ${String(rawTotal(scripts))} raw`,
      ).toBeLessThanOrEqual(SCRIPT_BUDGET_BYTES);
      expect(
        gzipTotal(styles),
        `style gzip bytes of ${String(rawTotal(styles))} raw`,
      ).toBeLessThanOrEqual(STYLE_BUDGET_BYTES);
    });
  }

  test("LB-05 hover and idle time start no download", async ({ page }) => {
    // A fake clock drives timers and idle callbacks, so ten minutes of idle time pass at once.
    await page.clock.install();
    await page.setViewportSize(LARGE);
    const recorder = new LoadRecorder(page);
    await new LandingPage(page).open();
    const before = (await recorder.settle()).map((request) => request.url);
    await page.getByRole("button", { name: "New training" }).hover();
    await page.getByRole("button", { name: "Connect" }).hover();
    await page.getByRole("button", { name: "About" }).hover();
    await page.getByLabel("Language").hover();
    await page.clock.runFor(IDLE_MS);
    await recorder.letPageAsk();
    const after = (await recorder.settle()).map((request) => request.url);
    expect(after).toEqual(before);
    expect(recorder.webSocketCount()).toBe(0);
  });

  test("LB-07 LB-01 the first visit to the setup route loads the code of that route, and a direct link and a reload work", async ({
    page,
    session,
  }, testInfo) => {
    await page.setViewportSize(LARGE);
    const recorder = new LoadRecorder(page);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    await expect(page.getByRole("heading", { level: 1, name: "Training setup" })).toBeVisible();
    const loaded = await recorder.settle();
    await testInfo.attach("setup-load", { body: describeLoad(loaded), contentType: "text/plain" });
    const code = scriptTexts(loaded);
    const names = chunkNames(ofKind(loaded, "script"));
    expect(names).toEqual(expect.arrayContaining(ENTRY_SCRIPT_CHUNKS));
    expect(names.filter((name) => !ENTRY_SCRIPT_CHUNKS.includes(name))).toEqual(
      expect.arrayContaining(["ControlPanelPage", "browser-services"]),
    );
    for (const [area, marker] of Object.entries(CODE_MARKERS)) {
      expect(code.includes(marker), `the setup route loads ${area} code`).toBe(true);
    }
    expect(recorder.webSocketCount()).toBeGreaterThan(0);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Training setup" })).toBeVisible();
  });

  test("LB-02 a route whose code cannot be fetched shows a message with Try again, which loads it", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(LARGE);
    // The chunk of the control panel route; its file name carries a hash, the prefix is the module name.
    const routeChunk = /\/assets\/ControlPanelPage-[^/]+\.js$/u;
    await page.route(routeChunk, (route) => route.abort());
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    await expect(page.getByRole("alert")).toContainText("The page could not be loaded.");
    await page.unroute(routeChunk);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Training setup" })).toBeVisible();
  });

  test("an English or a Czech visitor loads no Ukrainian picture file, a Ukrainian one only the pictures on show", async ({
    page,
  }) => {
    await page.setViewportSize(LARGE);
    const landing = new LandingPage(page);
    const requested: string[] = [];
    page.on("request", (request) => {
      if (/-uk-\d+/u.test(request.url())) {
        requested.push(request.url());
      }
    });
    await landing.open();
    await landing.scrollToSteps();
    await landing.waitForVisiblePictures();
    expect(requested).toEqual([]);
    await page.getByLabel("Language").selectOption("cs");
    await landing.waitForVisiblePictures();
    expect(requested).toEqual([]);
    await page.getByLabel("Jazyk").selectOption("uk");
    await landing.waitForVisiblePictures();
    expect(requested.length).toBeGreaterThan(0);
    expect(requested.length).toBeLessThanOrEqual(4);
  });

  test("LB-08 a stored language and theme apply to a route that loads its code, with no key left untranslated", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(LARGE);
    await new LandingPage(page).useCzech();
    const theme = new ThemePage(page);
    await theme.useStored("dark");
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    await expect(page.getByRole("heading", { level: 1, name: "Příprava tréninku" })).toBeVisible();
    await expect(theme.root()).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveAttribute("lang", "cs");
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/\b(?:controlPanel|common|landing|device|physiology)\.[a-z]/u);
  });

  test("LB-07 LB-05 the device page requests the art of the device, which shows that the art check matches", async ({
    page,
    session,
  }) => {
    await page.setViewportSize(LARGE);
    const recorder = new LoadRecorder(page);
    await page.goto(`/d/${session.sessionCode}/monitor-l15`);
    await expect(page.getByTestId("fixed-stage")).toBeVisible();
    const loaded = await recorder.settle();
    expect(deviceArtRequests(loaded).length).toBeGreaterThan(0);
    expect(chunkNames(ofKind(loaded, "script"))).toContain("DevicePage");
  });

  for (const viewport of VIEWPORTS) {
    test(`LL-29 LL-44 LN-22 a fresh load at ${viewport.name} requests no picture, the mounted section asks for no picture that is below the fold, and scrolling to a picture asks for one file for each picture that comes into view, at the width its size needs`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport.size);
      const landing = new LandingPage(page);
      await landing.useLook("light", "en");
      const downloads = new PictureDownloads(page);
      await landing.open();
      await page.waitForLoadState("networkidle");
      // A fresh load: no picture is asked for, and a picture that has been built has no source yet.
      expect(await downloads.names()).toEqual([]);
      await landing.openHowItWorks();
      await page.waitForLoadState("networkidle");
      await expect(landing.pictures()).toHaveCount(4);
      // Mounted: a picture was asked for if and only if it is in the window.
      let state = await pictureStates(page);
      expect(state.map((picture) => picture.requested)).toEqual(
        state.map((picture) => picture.inView),
      );
      expect((await downloads.names()).length).toBe(
        state.filter((picture) => picture.requested).length,
      );

      for (const index of [0, 1, 2, 3]) {
        const previous = state;
        await landing
          .pictures()
          .nth(index)
          .evaluate((image) => {
            image.scrollIntoView({ block: "center" });
          });
        await landing.waitForVisiblePictures();
        await page.waitForLoadState("networkidle");
        state = await pictureStates(page);
        const step = `step ${String(index + 1)}`;
        const inView = state.filter((picture) => picture.inView);
        // Every picture in the window is there, and the new files are the ones that came into the window.
        expect(
          inView.every((picture) => picture.requested),
          `${step}: a picture in view was not asked for`,
        ).toBe(true);
        const fresh = state.filter(
          (picture, at) => picture.requested && previous.at(at)?.requested !== true,
        );
        expect(
          fresh.every((picture) => picture.inView),
          `${step}: a picture that is not in view was asked for`,
        ).toBe(true);
        if (viewport.size === PHONE) {
          // On a phone a scroll to a step asks for at most one new file.
          expect(fresh.length, step).toBeLessThanOrEqual(1);
        }
        for (const picture of inView) {
          expect(picture.chosenWidth, `${step}: the width of the file`).toBe(picture.neededWidth);
        }
      }
      // One request per picture asked for, never two for the same file.
      const names = await downloads.names();
      expect(names.length).toBe(new Set(names).size);
      expect(names.length).toBe(state.filter((picture) => picture.requested).length);
    });
  }

  test("LL-28 LN-22 the pictures of the other options are asked for when the visitor hovers, focuses or chooses the option, one picture at that moment", async ({
    page,
  }) => {
    await page.setViewportSize(LARGE);
    const landing = new LandingPage(page);
    await landing.useLook("light", "en");
    const downloads = new PictureDownloads(page);
    await landing.open();
    await landing.scrollToStep(2);
    await landing.waitForVisiblePictures();
    await page.waitForLoadState("networkidle");
    const hidden = (names: readonly string[]): readonly string[] =>
      names.filter(
        (name) =>
          name.startsWith("monitor-l15") ||
          name.startsWith("monitor-b8") ||
          name.startsWith("monitor-d3") ||
          name.startsWith("monitor-g1") ||
          name.startsWith("panel-devices") ||
          name.startsWith("panel-scenario"),
      );
    expect(hidden(await downloads.names())).toEqual([]);
    await landing.scrollToStep(3);
    await landing.waitForVisiblePictures();
    await page.waitForLoadState("networkidle");
    await landing.scrollToStep(4);
    await landing.waitForVisiblePictures();
    await page.waitForLoadState("networkidle");
    expect(hidden(await downloads.names())).toEqual([]);

    // Hover: the picture of MonitorL15 comes, once, however often the pointer goes over the option.
    await landing.modelSelector().scrollIntoViewIfNeeded();
    const l15 = landing.modelOption("MonitorL15");
    await l15.hover();
    await expect.poll(async () => hidden(await downloads.names())).toHaveLength(1);
    await landing.modelOption("MonitorC3").hover();
    await l15.hover();
    await page.waitForLoadState("networkidle");
    expect(hidden(await downloads.names())).toEqual([
      expect.stringMatching(/^monitor-l15-device-640$/u),
    ]);
    // Choosing it asks for nothing more.
    await l15.click();
    await expect(landing.deviceImage()).toHaveAttribute("src", /monitor-l15-device-640/u);
    await page.waitForLoadState("networkidle");
    expect(hidden(await downloads.names())).toHaveLength(1);

    // The third option asks for its own picture the same way.
    const b8 = landing.modelOption("MonitorB8");
    await b8.hover();
    await expect.poll(async () => hidden(await downloads.names())).toHaveLength(2);
    await page.waitForLoadState("networkidle");
    await b8.click();
    await expect(landing.deviceImage()).toHaveAttribute("src", /monitor-b8-device-640/u);
    await page.waitForLoadState("networkidle");
    expect(hidden(await downloads.names())).toEqual([
      expect.stringMatching(/^monitor-l15-device-640$/u),
      expect.stringMatching(/^monitor-b8-device-640$/u),
    ]);

    // The fourth option the same way (FD-01).
    const d3 = landing.modelOption("MonitorD3");
    await d3.hover();
    await expect.poll(async () => hidden(await downloads.names())).toHaveLength(3);
    await page.waitForLoadState("networkidle");
    await d3.click();
    await expect(landing.deviceImage()).toHaveAttribute("src", /monitor-d3-device-640/u);
    await page.waitForLoadState("networkidle");
    expect(hidden(await downloads.names())).toHaveLength(3);

    // The fifth option the same way.
    const g1 = landing.modelOption("MonitorG1");
    await g1.hover();
    await expect.poll(async () => hidden(await downloads.names())).toHaveLength(4);
    await page.waitForLoadState("networkidle");
    await g1.click();
    await expect(landing.deviceImage()).toHaveAttribute("src", /monitor-g1-device-640/u);
    await page.waitForLoadState("networkidle");
    expect(hidden(await downloads.names())).toHaveLength(4);

    // Focus: the picture of the Monitor option comes when the option gets the focus, once.
    await landing.viewSelector().scrollIntoViewIfNeeded();
    // The pointer rests in a corner, so no option is hovered by the scrolling.
    await page.mouse.move(1, 1);
    await landing.viewOption("Patient").focus();
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => hidden(await downloads.names())).toHaveLength(5);
    await page.waitForLoadState("networkidle");
    const names = hidden(await downloads.names());
    expect(names).toEqual([
      expect.stringMatching(/^monitor-l15-device-640$/u),
      expect.stringMatching(/^monitor-b8-device-640$/u),
      expect.stringMatching(/^monitor-d3-device-640$/u),
      expect.stringMatching(/^monitor-g1-device-640$/u),
      expect.stringMatching(/^panel-devices-light-en-640$/u),
    ]);
    await expect(landing.panelImage()).toHaveAttribute("src", /panel-devices-light-en-640/u);
  });

  for (const viewport of SHIFT_VIEWPORTS) {
    test(`LL-44 LL-32 the section mounts under the first screen with a layout shift of 0 and no picture request, with the page left alone, at ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport.size);
      await page.addInitScript((): void => {
        Reflect.set(window, "layoutShiftTotal", 0);
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const value: unknown = Reflect.get(entry, "value");
            if (typeof value === "number") {
              const total: unknown = Reflect.get(window, "layoutShiftTotal");
              Reflect.set(
                window,
                "layoutShiftTotal",
                (typeof total === "number" ? total : 0) + value,
              );
            }
          }
        }).observe({ type: "layout-shift", buffered: true });
      });
      const downloads = new PictureDownloads(page);
      const landing = new LandingPage(page);
      await landing.useLook("light", "en");
      await landing.open();
      await expect(landing.steps()).toHaveCount(4);
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate((): unknown => Reflect.get(window, "layoutShiftTotal"))).toBe(0);
      expect(await downloads.names()).toEqual([]);
      expect(await landing.scrollTop()).toBe(0);
    });
  }

  for (const viewport of SHIFT_VIEWPORTS) {
    test(`LL-32 LN-21 the page does not shift while the section opens, is scrolled, its pictures load and its options are chosen, at ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport.size);
      await page.addInitScript((): void => {
        Reflect.set(window, "layoutShiftTotal", 0);
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const value: unknown = Reflect.get(entry, "value");
            // A shift within 500 ms of a click counts too: opening the section and choosing an option
            // are clicks, and neither may move anything (LL-32). The one exception is by design: the
            // label inside a chosen option moves sideways by the width of its check icon. So a source
            // inside a `[role="radio"]` option counts only when it moves up or down or changes its
            // height (an option that grows is a defect); every other source counts
            // whatever its direction.
            const sources: unknown = Reflect.get(entry, "sources");
            const moved =
              Array.isArray(sources) &&
              sources.some((source: unknown) => {
                const node: unknown = Reflect.get(Object(source), "node");
                const owner = node instanceof Node ? (node.parentElement ?? node) : null;
                const inOption =
                  owner instanceof Element && owner.closest("[role='radio']") !== null;
                const before: unknown = Reflect.get(Object(source), "previousRect");
                const after: unknown = Reflect.get(Object(source), "currentRect");
                const vertical =
                  Reflect.get(Object(before), "y") !== Reflect.get(Object(after), "y") ||
                  Reflect.get(Object(before), "height") !== Reflect.get(Object(after), "height");
                return !inOption || vertical;
              });
            if (typeof value === "number" && moved) {
              const total: unknown = Reflect.get(window, "layoutShiftTotal");
              Reflect.set(
                window,
                "layoutShiftTotal",
                (typeof total === "number" ? total : 0) + value,
              );
            }
          }
        }).observe({ type: "layout-shift", buffered: true });
      });
      const landing = new LandingPage(page);
      await landing.openWithSteps();
      for (const index of [0, 1, 2, 3]) {
        await landing
          .pictures()
          .nth(index)
          .evaluate((image) => {
            image.scrollIntoView({ block: "center" });
          });
        await landing.waitForVisiblePictures();
      }
      // The selector is at the top of the window, so the rest of its step is in view while it changes.
      await landing.modelSelector().evaluate((element) => {
        element.scrollIntoView({ block: "start" });
      });
      for (const name of ["MonitorL15", "MonitorB8", "MonitorD3", "MonitorG1", "MonitorC3"]) {
        await landing.modelOption(name).click();
      }
      await landing.viewSelector().evaluate((element) => {
        element.scrollIntoView({ block: "start" });
      });
      for (const name of ["Monitor", "Scenario", "Patient"]) {
        await landing.viewOption(name).click();
      }
      await landing.waitForVisiblePictures();
      await page
        .getByRole("main")
        .getByText("OpenResus is open source under GPL-3.0-only.")
        .scrollIntoViewIfNeeded();
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate((): unknown => Reflect.get(window, "layoutShiftTotal"))).toBe(0);
    });
  }

  for (const viewport of VIEWPORTS) {
    for (const density of [1, 3]) {
      test.describe(`at density ${String(density)}`, () => {
        test.use({ deviceScaleFactor: density });

        test(`LL-32 LN-27 a fully scrolled visit at ${viewport.name} downloads at most 450 kB of pictures: every step once, the first option of steps 2 and 3`, async ({
          page,
        }, testInfo) => {
          await page.setViewportSize(viewport.size);
          const landing = new LandingPage(page);
          await landing.useLook("light", "en");
          const downloads = new PictureDownloads(page);
          await landing.openWithSteps();
          for (const index of [0, 1, 2, 3]) {
            await landing
              .pictures()
              .nth(index)
              .evaluate((image) => {
                image.scrollIntoView({ block: "center" });
              });
            await landing.waitForVisiblePictures();
          }
          await page.waitForLoadState("networkidle");
          const all = await downloads.all();
          const total = all.reduce((sum, download) => sum + download.bytes, 0);
          await testInfo.attach("picture-downloads", {
            body: all.map((download) => `${download.name} ${String(download.bytes)}`).join("\n"),
            contentType: "text/plain",
          });
          // Four pictures: the setup page, the first device, the first panel view and the debriefing.
          expect(all.length, "the pictures of the page").toBe(4);
          expect(total, "bytes of pictures").toBeLessThanOrEqual(PICTURE_BUDGET_BYTES);
        });
      });
    }

    test(`LL-32 LN-27 the worst visit at ${viewport.name}, with every option of steps 2 and 3 chosen, downloads the ten pictures in at most 450 kB`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize(viewport.size);
      const landing = new LandingPage(page);
      await landing.useLook("dark", "en");
      const downloads = new PictureDownloads(page);
      await landing.openWithSteps();
      for (const index of [0, 1, 2, 3]) {
        await landing
          .pictures()
          .nth(index)
          .evaluate((image) => {
            image.scrollIntoView({ block: "center" });
          });
        await landing.waitForVisiblePictures();
      }
      for (const name of ["MonitorL15", "MonitorB8", "MonitorD3", "MonitorG1"]) {
        await landing.modelOption(name).click();
      }
      for (const name of ["Monitor", "Scenario"]) {
        await landing.viewOption(name).click();
      }
      await page.waitForLoadState("networkidle");
      const all = await downloads.all();
      const total = all.reduce((sum, download) => sum + download.bytes, 0);
      await testInfo.attach("picture-downloads", {
        body: all.map((download) => `${download.name} ${String(download.bytes)}`).join("\n"),
        contentType: "text/plain",
      });
      // Ten pictures: the setup page, the debriefing, five devices and three panel views.
      expect(all.length, "every picture of the page was downloaded").toBe(10);
      expect(new Set(all.map((download) => download.name)).size).toBe(10);
      expect(total, "bytes of pictures").toBeLessThanOrEqual(PICTURE_BUDGET_BYTES);
    });
  }
});
