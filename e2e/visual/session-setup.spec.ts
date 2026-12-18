import { join } from "node:path";

import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { MonitorB8Page } from "../pages/monitor-b8.page.js";
import { MonitorG1Page, PORTRAIT_VIEWPORT } from "../pages/monitor-g1.page.js";
import { MonitorL15Page, PAGE_START_MS } from "../pages/monitor-l15.page.js";
import { pauseClockAtStart } from "../pages/page-clock.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { ThemePage } from "../pages/theme.page.js";
import { startSession } from "../support/monitor-b8-steps.js";
import { joinD3 } from "../support/monitor-d3-steps.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { AppScreenshotSize } from "./visual-support.js";
import type { Page } from "@playwright/test";

/** The phone capture of the setup page, one per theme (SX-01). */
const PHONE_SCREENSHOT_SIZE: AppScreenshotSize = { width: 390, height: 844 };

/** The list on a phone, high enough for the whole page (SX-62). */
const LIST_PHONE_SIZE: AppScreenshotSize = { width: 390, height: 1680 };

/** The connected page with the chosen scenario on a phone (SX-65). */
const CHOSEN_PHONE_SIZE: AppScreenshotSize = { width: 390, height: 1400 };

/** The locked group of a MonitorD3 on a phone (SX-64). */
const LOCKED_PHONE_SIZE: AppScreenshotSize = { width: 390, height: 1540 };

/** The notebook desktop: the list and the connected page, each high enough for the whole page. */
const DESK_LIST_SIZE: AppScreenshotSize = { width: 1280, height: 1640 };
const DESK_CHOSEN_SIZE: AppScreenshotSize = { width: 1280, height: 1340 };

/** A phone window as high as the content of the smaller states (a picked scenario, an error line, a banner). */
const PHONE_TALL_SIZE: AppScreenshotSize = { width: 390, height: 1100 };

/** The notebook window of the open preview, scrolled to "Phases and transitions" (SI-40..SI-43). */
const DESK_PHASES_SIZE: AppScreenshotSize = { width: 1280, height: 1100 };

/** The narrowest phone (SX-71) and a tablet between 700 and 1100 px. */
const NARROW_SIZE: AppScreenshotSize = { width: 360, height: 1500 };
const NARROW_UK_SIZE: AppScreenshotSize = { width: 360, height: 1700 };

/** The notebook width with room for the whole unfolded device section, the mode choice, its line and the button. */
const DESK_QR_SIZE: AppScreenshotSize = { width: 1280, height: 920 };
const TABLET_SIZE: AppScreenshotSize = { width: 900, height: 1300 };

/**
 * The page More (SX-76): 390 x 1170 on a phone; on a desktop the frame is 1040 px high, so it ends
 * after the link "About" and cuts no control.
 */
const MORE_PHONE_SIZE: AppScreenshotSize = { width: 390, height: 1170 };
const MORE_DESK_SIZE: AppScreenshotSize = { width: 1280, height: 1040 };

/** The page More with the open Advanced, a profile choice of a connected model and its lines (SX-79). */
const MORE_PENDING_SIZE: AppScreenshotSize = { width: 390, height: 1500 };

/** The client id of the second monitor of a capture; the first one is pinned by `pinDeviceClient`. */
const SECOND_CLIENT_ID = "223e4567-e89b-42d3-a456-426614174099";

test.beforeEach(() => {
  requireVisualContainer();
});

/** Scrolls the page of the setup back to its top, so that a capture shows the header. */
async function showTopOfSetup(page: Page): Promise<void> {
  await page.locator("[data-region='setup']").evaluate((element): void => {
    element.scrollTop = 0;
  });
}

/** Scrolls the page of the setup to its end, so that a capture shows the last group of the list and the button. */
async function showEndOfSetup(page: Page): Promise<void> {
  await page.locator("[data-region='setup']").evaluate((element): void => {
    element.scrollTop = element.scrollHeight;
  });
}

/**
 * The three captures of the setup screen: the compact and the large desktop and the phone. The name
 * is the name of the scene with the theme; the size is added to the file name.
 */
async function captureThreeSizes(page: Page, name: string): Promise<void> {
  for (const size of [
    APP_SCREENSHOT_SIZES.compact,
    APP_SCREENSHOT_SIZES.large,
    PHONE_SCREENSHOT_SIZE,
  ]) {
    await page.setViewportSize(size);
    await showTopOfSetup(page);
    await expectAppScreenshot(page, name, size);
  }
}

/** Sets the default profile of MonitorL15, as the setup does for a new training. */
async function alsProfile(session: TestSession): Promise<void> {
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setDefaultSetupProfile",
      deviceId: "monitor-l15",
      profileId: "als-training",
    }),
  );
}

async function chooseAlsAdult(session: TestSession): Promise<void> {
  await session.instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
  );
}

/** Opens a MonitorL15 on the code of the session in a new tab of the context and waits for its join. */
async function joinL15(page: Page, session: TestSession): Promise<Page> {
  const device = await page.context().newPage();
  await pinDeviceClient(device);
  await new MonitorL15Page(device).open(session.sessionCode);
  await expect.poll(() => session.instructor.joinedDevices().length).toBe(1);
  return device;
}

/** Opens a MonitorB8 with a client id of its own, so that it is a second device with a fixed id. */
async function joinB8(page: Page, session: TestSession): Promise<Page> {
  const device = await page.context().newPage();
  await device.addInitScript((clientId: string) => {
    sessionStorage.setItem("openresus.clientId", clientId);
  }, SECOND_CLIENT_ID);
  await new MonitorB8Page(device).open(session.sessionCode);
  await expect.poll(() => session.instructor.joinedDevices().length).toBe(2);
  return device;
}

async function openSetup(
  page: Page,
  session: TestSession,
  language: "en" | "cs" | "uk",
  theme: "light" | "dark",
): Promise<PreparationPage> {
  const panel = new ControlPanelPage(page);
  if (language === "cs") {
    await panel.useCzech();
  } else if (language === "uk") {
    await panel.useUkrainian();
  }
  await new ThemePage(page).useStored(theme);
  await panel.openSetup(session.sessionId, session.instructorToken);
  const preparation = new PreparationPage(page);
  await expect(preparation.heading()).toBeVisible();
  return preparation;
}

/** Opens the first MonitorB8 of a session, with the client id that `pinDeviceClient` fixes, and waits for its join. */
async function joinFirstB8(page: Page, session: TestSession): Promise<Page> {
  const device = await page.context().newPage();
  await pinDeviceClient(device);
  await new MonitorB8Page(device).open(session.sessionCode);
  await expect.poll(() => session.instructor.joinedDevices().length).toBe(1);
  return device;
}

/** Opens a MonitorG1 as the second device of the session, with a client id of its own, and waits for its join. */
async function joinSecondG1(page: Page, session: TestSession): Promise<Page> {
  const device = await page.context().newPage();
  await device.addInitScript((clientId: string) => {
    sessionStorage.setItem("openresus.clientId", clientId);
  }, SECOND_CLIENT_ID);
  await new MonitorG1Page(device).open(session.sessionCode, PORTRAIT_VIEWPORT);
  await expect.poll(() => session.instructor.joinedDevices().length).toBe(2);
  return device;
}

/** A session that allows every monitor model, with the instructor connected and the ALS training profile set. */
async function allModelsSession(page: Page, serverControl: ServerControl): Promise<TestSession> {
  const started = await startSession(page, serverControl, false);
  const session: TestSession = { ...started.created, instructor: started.instructor };
  await alsProfile(session);
  return session;
}

/**
 * Stands between the page and the session server for the commands that choose a scenario: `hold`
 * keeps the command from the server, so the answer never comes and the pick stays in flight;
 * `refuse` answers it at once with the refusal of a model that cannot run the scenario (SX-63).
 * Everything else goes through. The commands travel over the WebSocket only once the connection has
 * upgraded from long polling, so the returned function gives a promise that ends then, and a test
 * waits for it before it taps a row.
 */
async function interceptPick(page: Page, mode: "hold" | "refuse"): Promise<() => Promise<void>> {
  let upgrade: () => void = () => undefined;
  const upgraded = new Promise<void>((resolve) => {
    upgrade = resolve;
  });
  await page.routeWebSocket("**/socket.io/**", (route) => {
    upgrade();
    const server = route.connectToServer();
    route.onMessage((message) => {
      const pick =
        typeof message === "string" &&
        message.includes("instructor:command") &&
        message.includes('"selectScenario"') &&
        !message.includes('"scenarioId":null');
      if (!pick) {
        server.send(message);
      } else if (mode === "refuse") {
        // The packet is `42/session,<id>[...]`: the namespace of the session, the id of the request, the event.
        const body = message.slice(2);
        const namespace = body.startsWith("/") ? body.slice(0, body.indexOf(",") + 1) : "";
        const id = body.slice(namespace.length, body.indexOf("["));
        route.send(
          `43${namespace}${id}[{"ok":false,"error":"conflict","message":"unsupportedMonitor"}]`,
        );
      }
    });
    server.onMessage((message) => {
      route.send(message);
    });
  });
  return () => upgraded;
}

for (const theme of ["dark", "light"] as const) {
  test(`SX-57 SX-61 session-setup waiting for a device in the manual mode (${theme}) matches the baselines`, async ({
    page,
    session,
  }) => {
    await alsProfile(session);
    const preparation = await openSetup(page, session, "cs", theme);
    await expect(preparation.manualMode()).toBeVisible();
    await expect(preparation.connectHeading()).toBeVisible();
    await expect(preparation.waitingStatus()).toBeVisible();
    await captureThreeSizes(page, `session-setup-manual-${theme}`);
  });

  test(`SX-60 SX-65 session-setup with a scenario and a connected device (${theme}) matches the baselines`, async ({
    page,
    session,
  }) => {
    await alsProfile(session);
    await chooseAlsAdult(session);
    const device = await joinL15(page, session);
    const preparation = await openSetup(page, session, "cs", theme);
    await expect(preparation.chosenScenario("ALS dospělý")).toBeVisible();
    await expect(preparation.participantsHeading()).toBeVisible();
    await expect(preparation.statusBlocks()).toHaveCount(1);
    await expect(preparation.chosenSection()).toContainText("Zařízení ukazuje výchozí stav:");
    await expect(preparation.showQr()).toHaveAttribute("aria-expanded", "false");
    await captureThreeSizes(page, `session-setup-scenario-${theme}`);
    await device.close();
  });
}

test("SX-60 session-setup with two devices, one lost, matches the baselines (dark, 1180 x 820 and 390 x 1100)", async ({
  page,
  serverControl,
}) => {
  const started = await startSession(page, serverControl, false);
  const session: TestSession = { ...started.created, instructor: started.instructor };
  await alsProfile(session);
  // A scenario that a MonitorB8 can run too: the server refuses the join of a model that cannot (MP-05).
  await session.instructor.command(
    InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "post-rosc-adult" }),
  );
  const first = await joinL15(page, session);
  const second = await joinB8(page, session);
  const preparation = await openSetup(page, session, "cs", "dark");
  await expect(preparation.statusBlocks()).toHaveCount(2);
  await expect(preparation.showQr()).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-two-monitors", APP_SCREENSHOT_SIZES.compact);
  await expectAppScreenshot(page, "session-setup-two-monitors", PHONE_TALL_SIZE);
  await second.close();
  await expect(preparation.statusBlocks().nth(1)).toContainText("odpojeno");
  await expect(preparation.qr()).toBeVisible();
  await expectAppScreenshot(page, "session-setup-monitor-lost", APP_SCREENSHOT_SIZES.compact);
  await first.close();
});

test("SX-62 SX-61 the list of Scenario on a phone and a desktop matches the baselines (light 390 x 1680, dark 1280 x 1640)", async ({
  page,
  session,
}) => {
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(LIST_PHONE_SIZE);
  await preparation.openScenario();
  await expect(preparation.scenarioChoice()).toHaveAttribute("aria-checked", "true");
  await expect(preparation.categoryToggle("Zástava oběhu")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(preparation.scenarioRow("ALS dospělý")).toBeVisible();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-list-light", LIST_PHONE_SIZE);
  await new ThemePage(page).toggle().click();
  await page.setViewportSize(DESK_LIST_SIZE);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-list-dark", DESK_LIST_SIZE);
});

test("SX-62 SX-21 the search with no match matches the baseline (light, 390 x 1100)", async ({
  page,
  session,
}) => {
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(PHONE_TALL_SIZE);
  await preparation.openScenario();
  await preparation.scenarioSearch().fill("zzzz");
  await expect(page.getByText("Žádný scénář nevyhovuje.")).toBeVisible();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-nomatch-light", PHONE_TALL_SIZE);
});

test("SX-62 the list while it loads and when it could not be read matches the baselines (light, 390 x 1100)", async ({
  page,
  session,
}) => {
  let answer: (() => Promise<void>) | undefined;
  await page.route("**/api/scenarios?*", async (route) => {
    await new Promise<void>((resolve) => {
      answer = async (): Promise<void> => {
        resolve();
        return Promise.resolve();
      };
    });
    await route.fulfill({ status: 500, body: "{}" });
  });
  const preparation = await openSetup(page, session, "cs", "light");
  await preparation.openScenario();
  await expect(page.getByText("Seznam se načítá…")).toBeVisible();
  await expectAppScreenshot(page, "session-setup-list-loading-light", PHONE_TALL_SIZE);
  await answer?.();
  await expect(page.getByText("Scénáře se nepodařilo načíst.")).toBeVisible();
  await expectAppScreenshot(page, "session-setup-list-failed-light", PHONE_TALL_SIZE);
});

test("SX-63 a pick in flight matches the baseline (light, 390 x 1100): the row is busy, the other rows and the mode options are greyed", async ({
  page,
  session,
}) => {
  const upgraded = await interceptPick(page, "hold");
  await pauseClockAtStart(page, PAGE_START_MS);
  const preparation = await openSetup(page, session, "cs", "light");
  await upgraded();
  await page.setViewportSize(PHONE_TALL_SIZE);
  await preparation.openScenario();
  await preparation.scenarioRow("ALS dospělý").click();
  await expect(page.locator("button[aria-busy='true']")).toHaveCount(1);
  await expect(page.locator("button[aria-busy='true']")).toContainText("ALS dospělý");
  await expect(preparation.manualChoice()).toBeDisabled();
  await expect(preparation.scenarioRow("Zástava v těhotenství")).toBeDisabled();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-pick-busy-light", PHONE_TALL_SIZE);
});

test("SX-63 a refused pick matches the baseline (light, 390 x 1100): the alert stands under the search field and the list stays", async ({
  page,
  session,
}) => {
  const upgraded = await interceptPick(page, "refuse");
  const preparation = await openSetup(page, session, "cs", "light");
  await upgraded();
  await page.setViewportSize(PHONE_TALL_SIZE);
  await preparation.openScenario();
  await preparation.scenarioRow("ALS dospělý").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(preparation.scenarioRow("ALS dospělý")).toBeEnabled();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-pick-refused-light", PHONE_TALL_SIZE);
});

test("SX-65 SX-67 a scenario that was just picked matches the baseline (light, 390 x 1400): the card has the focus and the preview is open", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(CHOSEN_PHONE_SIZE);
  await preparation.openScenario();
  await preparation.scenarioRow("ALS dospělý").click();
  await expect(preparation.chosenSection()).toBeFocused();
  await expect(preparation.chosenSection()).toContainText("Fáze a přechody · 9");
  await expect(preparation.chosenSection()).toContainText(
    "Po připojení zařízení ukáže výchozí stav:",
  );
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-picked-light", CHOSEN_PHONE_SIZE);
});

test("SX-65 SX-60 SI-40 the connected page with the chosen scenario matches the baselines (light, 390 x 1400 and 1280 x 1240)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  await chooseAlsAdult(session);
  const device = await joinL15(page, session);
  const preparation = await openSetup(page, session, "cs", "light");
  await expect(preparation.statusBlocks()).toHaveCount(1);
  await expect(preparation.chosenSection()).toContainText("Zařízení ukazuje výchozí stav:");
  await page.setViewportSize(CHOSEN_PHONE_SIZE);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-chosen-light", CHOSEN_PHONE_SIZE);
  await page.setViewportSize(DESK_CHOSEN_SIZE);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-chosen-light", DESK_CHOSEN_SIZE);
  await device.close();
});

test("SX-66 the list after Change matches the baseline (light, 390 x 1680): the chosen row says Chosen and the search has the focus", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  await chooseAlsAdult(session);
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(LIST_PHONE_SIZE);
  await preparation.changeButton().click();
  await expect(preparation.scenarioSearch()).toBeFocused();
  await expect(preparation.scenarioRow("ALS dospělý")).toContainText("Zvoleno");
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-change-light", LIST_PHONE_SIZE);
});

test("SX-67 SI-40 the preview while the detail loads and when it could not be read match the baselines (light, 390 x 1100)", async ({
  page,
  session,
}) => {
  await chooseAlsAdult(session);
  let answer: (() => void) | undefined;
  await page.route("**/api/scenarios/als-adult?*", async (route) => {
    await new Promise<void>((resolve) => {
      answer = resolve;
    });
    await route.fulfill({ status: 500, body: "{}" });
  });
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(PHONE_TALL_SIZE);
  await expect(page.getByText("Načítám náhled…")).toHaveCount(2);
  // The story comes with the list and makes the page longer, so it is there before the page is scrolled.
  await expect(preparation.chosenSection()).toContainText("Muž (62) se zhroutil při námaze.");
  await expect(preparation.chosenSection()).not.toContainText("výchozí stav");
  // The toggle is scrolled as far up as the page allows, so the lines under "Key tasks" and "Phases
  // and transitions" are in the frame.
  await preparation.previewToggle().evaluate((toggle: HTMLElement): void => {
    toggle.scrollIntoView({ block: "start" });
  });
  await expectAppScreenshot(page, "session-setup-preview-loading-light", PHONE_TALL_SIZE);
  const failed = page.waitForResponse(
    (response) => response.url().includes("/api/scenarios/als-adult") && response.status() === 500,
  );
  answer?.();
  await failed;
  await expect(page.getByText("Náhled se nepodařilo načíst.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Zkusit znovu" })).toBeVisible();
  await expect(page.getByText("Načítám náhled…")).toHaveCount(0);
  await expectAppScreenshot(page, "session-setup-preview-failed-light", PHONE_TALL_SIZE);
});

for (const theme of ["light", "dark"] as const) {
  test(`SI-40 SI-41 SI-42 SI-43 the phases and transitions of the open preview match the baselines (${theme}, 390 x 1100 and 1280 x 1100): rows with rhythm and tasks, transitions, the danger word, the ends and what the monitor must do`, async ({
    page,
    session,
  }) => {
    await chooseAlsAdult(session);
    const preparation = await openSetup(page, session, "cs", theme);
    await expect(preparation.chosenSection()).toContainText("Fáze a přechody · 9");
    await expect(preparation.chosenSection()).toContainText("Konec větve (zhoršení)");
    await expect(preparation.chosenSection()).toContainText(
      "Monitor musí umět: defibrilaci, analýzu rytmu AED a\u00a012svodové EKG.",
    );
    for (const size of [PHONE_TALL_SIZE, DESK_PHASES_SIZE]) {
      await page.setViewportSize(size);
      // The heading is scrolled as far up as the page allows, so the whole list and the line under it are in the frame.
      await page
        .getByRole("heading", { level: 4, name: "Fáze a přechody · 9" })
        .evaluate((heading: HTMLElement): void => {
          heading.scrollIntoView({ block: "start" });
        });
      await expectAppScreenshot(page, `session-setup-phases-${theme}`, size);
    }
  });
}

test("SX-68 the manual mode with a device matches the baseline (light, 390 x 844): the line says what the device shows", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  const device = await joinL15(page, session);
  const preparation = await openSetup(page, session, "cs", "light");
  await expect(preparation.statusBlocks()).toHaveCount(1);
  await expect(page.getByText(/^Zařízení ukazuje výchozí stav: .+\.$/u)).toBeVisible();
  await page.setViewportSize(PHONE_SCREENSHOT_SIZE);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-manual-device-light", PHONE_SCREENSHOT_SIZE);
  await device.close();
});

test("SX-60 QR and link unfolded in place matches the baselines (light, 390 x 1100 and 1280 x 800)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  const device = await joinL15(page, session);
  const preparation = await openSetup(page, session, "cs", "light");
  await expect(preparation.statusBlocks()).toHaveCount(1);
  await preparation.showQr().click();
  await expect(preparation.qr()).toBeVisible();
  await page.setViewportSize(PHONE_TALL_SIZE);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-qr-open-light", PHONE_TALL_SIZE);
  await expectAppScreenshot(page, "session-setup-qr-open-light", DESK_QR_SIZE);
  await device.close();
});

test("SX-58 Copied matches the baseline (light, 390 x 844): the label for two seconds and the button keeps its box", async ({
  page,
  session,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await pauseClockAtStart(page, PAGE_START_MS);
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(PHONE_SCREENSHOT_SIZE);
  await preparation.copyButton().click();
  await expect(page.getByRole("button", { name: "Zkopírováno" })).toBeVisible();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-copied-light", PHONE_SCREENSHOT_SIZE);
});

test("SX-73 the connection lost matches the baseline (light, 390 x 1100): the banner under the header and the sending controls greyed", async ({
  page,
  session,
}) => {
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(PHONE_TALL_SIZE);
  await preparation.openScenario();
  await expect(preparation.scenarioRow("ALS dospělý")).toBeVisible();
  await page.context().setOffline(true);
  await expect(preparation.banner()).toBeVisible();
  await expect(preparation.scenarioRow("ALS dospělý")).toBeDisabled();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-offline-light", PHONE_TALL_SIZE);
  await page.context().setOffline(false);
});

test("SX-72 the page after the run started matches the baseline (light, 390 x 1100): the mode choice is greyed and the card has no Change", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  await chooseAlsAdult(session);
  await session.instructor.command({ type: "startRun" });
  const preparation = await openSetup(page, session, "cs", "light");
  await expect(preparation.chosenScenario("ALS dospělý")).toBeVisible();
  await expect(preparation.changeButton()).toHaveCount(0);
  await expect(preparation.scenarioChoice()).toBeDisabled();
  await page.setViewportSize(PHONE_TALL_SIZE);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-started-light", PHONE_TALL_SIZE);
});

test("SX-71 the narrow phone matches the baseline (light, 360 x 1500): a device connected and a card with Change, nothing scrolls sideways", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  await chooseAlsAdult(session);
  const device = await joinL15(page, session);
  const preparation = await openSetup(page, session, "cs", "light");
  await expect(preparation.statusBlocks()).toHaveCount(1);
  await page.setViewportSize(NARROW_SIZE);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-narrow-light", NARROW_SIZE);
  await device.close();
});

test("SX-70 the tablet keeps the phone column of at most 440 px, centred, and matches the baseline (light, 900 x 1300)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  const preparation = await openSetup(page, session, "cs", "light");
  await expect(preparation.waitingStatus()).toBeVisible();
  await page.setViewportSize(TABLET_SIZE);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-tablet-light", TABLET_SIZE);
});

test("SX-74 the page in English with a scenario and a device matches the baseline (light, 390 x 1400)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  await chooseAlsAdult(session);
  const device = await joinL15(page, session);
  const preparation = await openSetup(page, session, "en", "light");
  await expect(preparation.statusBlocks()).toHaveCount(1);
  await page.setViewportSize(CHOSEN_PHONE_SIZE);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-en-light", CHOSEN_PHONE_SIZE);
  await device.close();
});

test("SX-64 the locked group of a MonitorD3 folded and open matches the baselines (light, 390 x 1100 and 390 x 1540)", async ({
  page,
  serverControl,
}) => {
  const started = await startSession(page, serverControl, false);
  await joinD3(page, started);
  const session: TestSession = { ...started.created, instructor: started.instructor };
  await alsProfile(session);
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(PHONE_TALL_SIZE);
  await preparation.openScenario();
  await expect(preparation.lockedGroup()).toContainText("Nelze s připojeným MonitorD3 · 16");
  await expect(preparation.lockedGroup()).toContainText("Vyžadují 12svodové EKG.");
  await showEndOfSetup(page);
  await expectAppScreenshot(page, "session-setup-locked-d3-folded-light", PHONE_TALL_SIZE);
  await preparation.lockedGroup().click();
  await expect(preparation.lockedRow("ALS dospělý")).toBeVisible();
  await page.setViewportSize(LOCKED_PHONE_SIZE);
  await showEndOfSetup(page);
  await expectAppScreenshot(page, "session-setup-locked-d3-light", LOCKED_PHONE_SIZE);
});

test("SX-64 the locked group with two connected models matches the baseline (light, 390 x 1100)", async ({
  page,
  serverControl,
}) => {
  const session = await allModelsSession(page, serverControl);
  const first = await joinFirstB8(page, session);
  const second = await joinSecondG1(page, session);
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(PHONE_TALL_SIZE);
  await preparation.openScenario();
  await expect(preparation.lockedGroup()).toContainText("MonitorB8 a MonitorG1");
  await showEndOfSetup(page);
  await expectAppScreenshot(page, "session-setup-locked-two-light", PHONE_TALL_SIZE);
  await second.close();
  await first.close();
});

/** The language and the theme of a capture of the page More. */
interface MoreLook {
  readonly language: "en" | "cs" | "uk";
  readonly theme: "light" | "dark";
}

/** Opens the page More of the setup in a language and theme, with the control link on the screen (SX-76). */
async function openMore(
  page: Page,
  session: TestSession,
  look: MoreLook,
  size: AppScreenshotSize,
): Promise<PreparationPage> {
  const preparation = await openSetup(page, session, look.language, look.theme);
  await page.setViewportSize(size);
  await preparation.openMore();
  await expect(preparation.controlLink()).toBeVisible();
  await expect(preparation.closeMore()).toHaveAttribute("aria-current", "page");
  return preparation;
}

for (const theme of ["dark", "light"] as const) {
  test(`SX-76 SX-55 the page More on a phone with Advanced folded matches the baseline (${theme}, 390 x 1170)`, async ({
    page,
    session,
  }) => {
    await alsProfile(session);
    const preparation = await openMore(page, session, { language: "cs", theme }, MORE_PHONE_SIZE);
    await expect(preparation.advanced()).toHaveAttribute("aria-expanded", "false");
    await showTopOfSetup(page);
    await expectAppScreenshot(page, `session-setup-more-${theme}`, MORE_PHONE_SIZE);
  });
}

test("SX-79 the page More with Advanced open matches the baseline (light, 390 x 1170)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  const preparation = await openMore(
    page,
    session,
    { language: "cs", theme: "light" },
    MORE_PHONE_SIZE,
  );
  await preparation.openAdvanced();
  await expect(preparation.profileOption("Výcvik ALS")).toHaveAttribute("aria-checked", "true");
  await expect(
    page.getByText("Další profily podle modelu se nabídnou, až se zařízení připojí."),
  ).toBeVisible();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-more-open-light", MORE_PHONE_SIZE);
});

test("SX-76 SX-77 SX-78 SX-79 the page More in the 720 px column of a desktop matches the baseline (light, 1280 x 1040)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  const preparation = await openMore(
    page,
    session,
    { language: "cs", theme: "light" },
    MORE_DESK_SIZE,
  );
  await preparation.openAdvanced();
  await expect(preparation.profileOption("Výcvik ALS")).toHaveAttribute("aria-checked", "true");
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-more-light", MORE_DESK_SIZE);
});

test("SX-79 SX-44 the page More with Advanced open and a MonitorL15 connected matches the baseline (light, 1180 x 820)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  const device = await joinL15(page, session);
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await expect(preparation.statusBlocks()).toHaveCount(1);
  await preparation.openMore();
  await preparation.openAdvanced();
  await expect(preparation.modelProfiles("MonitorL15")).toBeVisible();
  await expect(preparation.profileOption("Výcvik ALS")).toHaveAttribute("aria-checked", "true");
  await showEndOfSetup(page);
  await expectAppScreenshot(
    page,
    "session-setup-more-advanced-light",
    APP_SCREENSHOT_SIZES.compact,
  );
  await device.close();
});

test("SX-79 SX-44 a profile that waits for the next power-on and defaults that differ match the baseline (light, 390 x 1500)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  const device = await joinL15(page, session);
  await new MonitorL15Page(device).boot();
  const preparation = await openMore(
    page,
    session,
    { language: "cs", theme: "light" },
    MORE_PENDING_SIZE,
  );
  await preparation.openAdvanced();
  const group = preparation.modelProfiles("MonitorL15");
  await expect(group.getByRole("radio", { name: "Výcvik AED" })).toBeVisible();
  await group.getByRole("radio", { name: "Výcvik AED" }).click();
  await expect(page.getByText("Profily se u modelů liší.")).toBeVisible();
  await expect(page.getByText(/po zapnutí Výcvik AED$/u)).toBeVisible();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-more-pending-light", MORE_PENDING_SIZE);
  await device.close();
});

test("SX-76 SX-77 SX-78 the page More in one column of a desktop matches the baseline (dark, 1920 x 1080)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  await openMore(page, session, { language: "cs", theme: "dark" }, APP_SCREENSHOT_SIZES.large);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-more-dark", APP_SCREENSHOT_SIZES.large);
});

test("SX-76 the page More in Ukrainian matches the baseline (light, 1180 x 820)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  await openMore(page, session, { language: "uk", theme: "light" }, APP_SCREENSHOT_SIZES.compact);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-more-uk-light", APP_SCREENSHOT_SIZES.compact);
});

test("SX-78 SX-71 the page More in Ukrainian at 360 px with Advanced open matches the baseline (light, 360 x 1500): the unit labels wrap beside their 160 px choices", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  const preparation = await openMore(
    page,
    session,
    { language: "uk", theme: "light" },
    NARROW_SIZE,
  );
  await preparation.openAdvanced();
  await expect(preparation.profileChoice()).toBeVisible();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-more-uk-narrow-light", NARROW_SIZE);
});

test("SX-76 the page More in English matches the baseline (light, 390 x 1170)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  await openMore(page, session, { language: "en", theme: "light" }, MORE_PHONE_SIZE);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-more-en-light", MORE_PHONE_SIZE);
});

test("SX-70 the page More keeps the phone column of at most 440 px between 700 and 1100 px and matches the baseline (light, 900 x 1300)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  await openMore(page, session, { language: "cs", theme: "light" }, TABLET_SIZE);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-more-tablet-light", TABLET_SIZE);
});

test("SX-77 SX-06 Copied on the page More matches the baseline (light, 390 x 844): the label for two seconds and the button keeps its box", async ({
  page,
  session,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await pauseClockAtStart(page, PAGE_START_MS);
  const preparation = await openMore(
    page,
    session,
    { language: "cs", theme: "light" },
    PHONE_SCREENSHOT_SIZE,
  );
  await preparation.copyControlLinkButton().click();
  await expect(page.getByRole("button", { name: "Zkopírováno" })).toBeVisible();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-more-copied-light", PHONE_SCREENSHOT_SIZE);
});

test("SX-77 SX-06 a copy that the browser refused matches the baseline (light, 390 x 844): the label stays and the failure is said under the row", async ({
  page,
  session,
}) => {
  await page.addInitScript((): void => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: (): Promise<void> => Promise.reject(new Error("denied")) },
    });
  });
  await pauseClockAtStart(page, PAGE_START_MS);
  const preparation = await openMore(
    page,
    session,
    { language: "cs", theme: "light" },
    PHONE_SCREENSHOT_SIZE,
  );
  await preparation.copyControlLinkButton().click();
  await expect(page.getByText("Kopírování se nezdařilo")).toBeVisible();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-more-copy-failed-light", PHONE_SCREENSHOT_SIZE);
});

test("SX-80 the confirmation of the end of the training and the About sheet match the baselines (light, 390 x 844)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  const preparation = await openMore(
    page,
    session,
    { language: "cs", theme: "light" },
    PHONE_SCREENSHOT_SIZE,
  );
  await preparation.endTraining().click();
  await expect(page.getByRole("dialog", { name: "Ukončit trénink?" })).toBeVisible();
  await expectAppScreenshot(page, "session-setup-more-end-light", PHONE_SCREENSHOT_SIZE);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await preparation.aboutLink().click();
  await expect(page.getByRole("dialog", { name: "O aplikaci" })).toBeVisible();
  await expectAppScreenshot(page, "session-setup-more-about-light", PHONE_SCREENSHOT_SIZE);
});

test("SX-80 the page More after the run started matches the baseline (light, 390 x 1170): End run stands above End training", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  await session.instructor.command({ type: "startRun" });
  await openMore(page, session, { language: "cs", theme: "light" }, MORE_PHONE_SIZE);
  await expect(page.getByRole("button", { name: "Ukončit běh", exact: true })).toBeVisible();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-more-started-light", MORE_PHONE_SIZE);
});

test("SX-73 the page More with the connection lost matches the baseline (light, 390 x 1500): the banner, the end buttons and the profile choices greyed, the units and copy usable", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  const preparation = await openMore(
    page,
    session,
    { language: "cs", theme: "light" },
    MORE_PENDING_SIZE,
  );
  await preparation.openAdvanced();
  await expect(preparation.profileOption("Výcvik ALS")).toHaveAttribute("aria-checked", "true");
  await page.context().setOffline(true);
  await expect(preparation.banner()).toBeVisible();
  await expect(preparation.endTraining()).toBeDisabled();
  await expect(preparation.profileOption("Tovární")).toBeDisabled();
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-more-offline-light", MORE_PENDING_SIZE);
  await page.context().setOffline(false);
});

test("the setup page with a scenario and a device in Ukrainian matches the baselines (light, 1180 x 820 and 360 x 1500)", async ({
  page,
  session,
}) => {
  await alsProfile(session);
  await chooseAlsAdult(session);
  const device = await joinL15(page, session);
  const preparation = await openSetup(page, session, "uk", "light");
  await expect(preparation.manualMode()).toHaveCount(0);
  await expect(preparation.chosenSection()).toBeVisible();
  await expect(preparation.statusBlocks()).toHaveCount(1);
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-uk-light", APP_SCREENSHOT_SIZES.compact);
  await page.setViewportSize(NARROW_UK_SIZE);
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-uk-light", NARROW_UK_SIZE);
  await device.close();
});

/** How far the setup is scrolled to show the card of an import from its top on the compact desktop (the card stands 680 px down). */
const CARD_TOP_SCROLL_PX = 560;

/** The sample files of the import (SI-60..SI-65): a valid one with a warning, an invalid one. */
const IMPORT_FIXTURES = join(import.meta.dirname, "..", "fixtures", "scenario-import");
const WITH_WARNING = join(IMPORT_FIXTURES, "with-warning.yaml");
const INVALID_PHASES = join(IMPORT_FIXTURES, "invalid-phases.yaml");

/**
 * Waits until the block of the import has the layout of the window: the drop area from `--split` (the width
 * the panel switches at is 1100 px), the button alone below it. The switch follows the resize one frame later,
 * and the page must not be scrolled to its end before it has the height it will have.
 */
async function settleImportBlock(page: Page, size: AppScreenshotSize): Promise<void> {
  await expect(page.getByTestId("scenario-import-drop")).toHaveCount(size.width >= 1100 ? 1 : 0);
}

/**
 * Captures a scene of the import (SI-60..SI-65) at the phone, the compact and the large desktop in the theme the page is in:
 * the block and the error block stand at the end of the page (`end`), where the layout of the block is awaited
 * (`block`); the card has no block and is captured at the end or at the top.
 */
async function captureImportScene(
  page: Page,
  name: string,
  where: "top" | "end",
  phone: AppScreenshotSize,
  block: boolean,
): Promise<void> {
  for (const size of [phone, APP_SCREENSHOT_SIZES.compact, APP_SCREENSHOT_SIZES.large]) {
    await page.setViewportSize(size);
    if (block) {
      await settleImportBlock(page, size);
    }
    await (where === "end" ? showEndOfSetup(page) : showTopOfSetup(page));
    await expectAppScreenshot(page, name, size);
  }
}

/** The scene in the light theme, then in the dark one (the toggle of the header). */
async function captureImportBothThemes(
  page: Page,
  name: string,
  where: "top" | "end",
  phone: AppScreenshotSize,
  block: boolean,
): Promise<void> {
  await captureImportScene(page, `${name}-light`, where, phone, block);
  await new ThemePage(page).toggle().click();
  await captureImportScene(page, `${name}-dark`, where, phone, block);
}

test("SI-60 SI-61 the block Custom scenario at the end of the list and its drop area match the baselines (light and dark, 390 x 1100, 1180 x 820 and 1920 x 1080)", async ({
  page,
  session,
}) => {
  const preparation = await openSetup(page, session, "cs", "light");
  await preparation.openScenario();
  await expect(preparation.importBlock()).toBeVisible();
  await captureImportBothThemes(page, "session-setup-import-block", "end", PHONE_TALL_SIZE, true);
});

test("SI-61 a file dragged over the drop area matches the baseline (light, 1180 x 820): the border is solid ink and nothing moves", async ({
  page,
  session,
}) => {
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await preparation.openScenario();
  await expect(preparation.dropArea()).toBeVisible();
  await preparation.dropArea().dispatchEvent("dragenter");
  await expect(preparation.dropArea()).toHaveAttribute("data-over", "");
  await showEndOfSetup(page);
  await expectAppScreenshot(page, "session-setup-import-drag-light", APP_SCREENSHOT_SIZES.compact);
});

test("SI-65 the error block of a file with problems matches the baselines (light and dark, 390 x 1100, 1180 x 820 and 1920 x 1080)", async ({
  page,
  session,
}) => {
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(PHONE_TALL_SIZE);
  await preparation.openScenario();
  await preparation.importFile(INVALID_PHASES);
  await expect(preparation.importAlert()).toContainText("invalid-phases.yaml má 2 chyby");
  await captureImportBothThemes(page, "session-setup-import-errors", "end", PHONE_TALL_SIZE, true);
});

test("SI-63 SI-64 the card of an imported scenario with the file row, the preview and the note matches the baselines (light and dark, 390 x 1400, 1180 x 820 and 1920 x 1080)", async ({
  page,
  session,
}) => {
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(CHOSEN_PHONE_SIZE);
  await preparation.openScenario();
  await preparation.importFile(WITH_WARNING);
  await expect(preparation.importedCard()).toBeFocused();
  await expect(preparation.importedCard()).toContainText("with-warning.yaml");
  await expect(preparation.importedCard().getByRole("note")).toContainText("Upozornění");
  // The end of the page shows the preview with the languages, the note and the format line; the file row
  // stands at the top, so the compact desktop is captured there too, in the dark theme the loop ends in.
  await captureImportBothThemes(page, "session-setup-import-card", "end", CHOSEN_PHONE_SIZE, false);
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await page.locator("[data-region='setup']").evaluate((element, offset): void => {
    element.scrollTop = offset;
  }, CARD_TOP_SCROLL_PX);
  await expectAppScreenshot(
    page,
    "session-setup-import-cardtop-dark",
    APP_SCREENSHOT_SIZES.compact,
  );
});

test("SI-67 the list after Change with the group Uploaded from a file matches the baseline (light, 390 x 1680): the group is first and open, the import says Chosen", async ({
  page,
  session,
}) => {
  const preparation = await openSetup(page, session, "cs", "light");
  await page.setViewportSize(LIST_PHONE_SIZE);
  await preparation.openScenario();
  await preparation.importFile(WITH_WARNING);
  await expect(preparation.importedCard()).toBeVisible();
  await preparation.changeButton().click();
  await expect(preparation.importedGroup()).toHaveAttribute("aria-expanded", "true");
  await expect(preparation.scenarioRow("Scénář s upozorněním")).toContainText("Zvoleno");
  await showTopOfSetup(page);
  await expectAppScreenshot(page, "session-setup-import-group-light", LIST_PHONE_SIZE);
});
