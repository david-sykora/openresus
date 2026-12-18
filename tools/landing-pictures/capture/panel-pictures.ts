import { resolveLocalizedText } from "@openresus/protocol";
import { findBuiltinScenario } from "@openresus/scenario-engine";

import { expect } from "../../../e2e/fixtures/test.js";
import { ControlPanelPage } from "../../../e2e/pages/control-panel.page.js";
import { DebriefingPage } from "../../../e2e/pages/debriefing.page.js";
import { DeviceTabPage } from "../../../e2e/pages/device-tab.page.js";
import { PatientTabPage } from "../../../e2e/pages/patient-tab.page.js";
import { PreparationPage } from "../../../e2e/pages/preparation.page.js";
import { ScenarioViewPage } from "../../../e2e/pages/scenario-view.page.js";
import { CAPTURE_VIEWPORT, PICTURE_LOCALES, THEMES } from "../src/picture-set.js";
import { SETUP_SCENARIO_ID } from "../src/scenes.js";
import { verifyDebriefing } from "./verify-run.js";

import type { PictureLocale, PictureTheme } from "../src/picture-set.js";
import type { LandingScene } from "./landing-scene.js";
import type { PictureCodec } from "./picture-codec.js";
import type { BrowserContext, Page } from "@playwright/test";

/** A corner that no control covers; the pointer rests there so that no hover state is drawn. */
const REST_POINT = { x: CAPTURE_VIEWPORT.width - 2, y: CAPTURE_VIEWPORT.height - 2 } as const;

/** One look of the app: a theme and a language, as a visitor stores them. */
interface Look {
  readonly theme: PictureTheme;
  readonly locale: PictureLocale;
}

/**
 * The languages rendered: all of them, or the ones named in `LANDING_PICTURES_LOCALES` (comma
 * separated), so the set of one language is rendered into a folder that holds the others.
 */
const RENDERED_LOCALES: readonly PictureLocale[] = PICTURE_LOCALES.filter(
  (locale) =>
    process.env["LANDING_PICTURES_LOCALES"] === undefined ||
    process.env["LANDING_PICTURES_LOCALES"].split(",").includes(locale),
);

/** The looks, theme by theme. */
const LOOKS: readonly Look[] = THEMES.flatMap((theme) =>
  RENDERED_LOCALES.map((locale): Look => ({ theme, locale })),
);

/** Stores the theme and the language before the page loads, as a visitor's own choice. */
async function storeLook(page: Page, look: Look): Promise<void> {
  await page.addInitScript((stored: Look) => {
    localStorage.setItem("openresus.theme", stored.theme);
    localStorage.setItem("openresus.locale", stored.locale);
  }, look);
}

/** A new page at the capture size with the look stored. */
async function newPanelPage(context: BrowserContext, look: Look): Promise<Page> {
  const page = await context.newPage();
  await page.setViewportSize(CAPTURE_VIEWPORT);
  await storeLook(page, look);
  return page;
}

/** Takes the viewport of a page, with the pointer at rest. */
async function viewport(page: Page): Promise<Buffer> {
  await page.mouse.move(REST_POINT.x, REST_POINT.y);
  return page.screenshot();
}

/** The title of the scenario `SETUP_SCENARIO_ID` in the language of a look, as the list "Scenario" shows it. */
function setupScenarioTitle(locale: PictureLocale): string {
  const scenario = findBuiltinScenario(SETUP_SCENARIO_ID);
  if (scenario === undefined) {
    throw new Error(`The scenario ${SETUP_SCENARIO_ID} is not built in.`);
  }
  return resolveLocalizedText(scenario.title, locale);
}

/**
 * The setup page of the session before the run, in every theme and language (SX-83): the
 * page "Training setup" in its one 720 px column, scrolled to the top, in the 1440 x 900 capture, with the
 * scenario `SETUP_SCENARIO_ID` chosen through the inline list of the section "Scenario" (one tap on its row), so
 * the card "Chosen scenario" stands there with its "Scenario preview" open, and no device connected, so the
 * device section holds the code and the QR code of the participants. The scenario is chosen once, in the
 * first look; the session keeps it for the others.
 */
export async function captureSetupViews(
  context: BrowserContext,
  scene: LandingScene,
  codec: PictureCodec,
): Promise<void> {
  const [first] = LOOKS;
  if (first === undefined) {
    return;
  }
  await chooseSetupScenario(context, scene, first);
  for (const look of LOOKS) {
    // The looks are taken one after another from the same session.
    await captureSetup(context, scene, codec, look);
  }
}

/** Chooses the scenario of the setup picture the way an instructor does: "Scenario", search, one tap on the row. */
async function chooseSetupScenario(
  context: BrowserContext,
  scene: LandingScene,
  look: Look,
): Promise<void> {
  const page = await newPanelPage(context, look);
  await new ControlPanelPage(page).openSetup(
    scene.session.sessionId,
    scene.session.instructorToken,
  );
  const preparation = new PreparationPage(page);
  await expect(preparation.manualMode()).toBeVisible();
  await preparation.chooseScenario(setupScenarioTitle(look.locale));
  await expect(preparation.manualMode()).toHaveCount(0);
  await page.close();
}

async function captureSetup(
  context: BrowserContext,
  scene: LandingScene,
  codec: PictureCodec,
  look: Look,
): Promise<void> {
  const page = await newPanelPage(context, look);
  await new ControlPanelPage(page).openSetup(
    scene.session.sessionId,
    scene.session.instructorToken,
  );
  const preparation = new PreparationPage(page);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /^(Training setup|Příprava tréninku|Налаштування тренування)$/u,
    }),
  ).toBeVisible();
  await expect(preparation.chosenSection()).toBeVisible();
  await expect(preparation.manualMode()).toHaveCount(0);
  // A pick opens the preview of the card (SX-67): the picture shows the page as it is after the pick.
  await expect(preparation.previewToggle()).toHaveAttribute("aria-expanded", "true");
  // No device has joined: the page shows the code, the QR code and the link (SX-57).
  await expect(preparation.connectHeading()).toBeVisible();
  await expect(preparation.qr()).toBeVisible();
  await hideLoopbackWarning(page);
  await codec.saveView("session-setup", look.theme, look.locale, await viewport(page));
  await page.close();
}

/**
 * The capture runs on the loopback address, so the page shows the warning that a tablet cannot open
 * it (SX-07). A visitor who opens the setup from a network address never sees it, so the picture
 * leaves it out: the line is hidden before the capture.
 */
async function hideLoopbackWarning(page: Page): Promise<void> {
  const warning = page.getByRole("status").filter({ hasText: "192.168.x.x" });
  await expect(warning).toHaveCount(1);
  await warning.evaluate((element: HTMLElement): void => {
    element.style.display = "none";
  });
}

/** An open control panel: its page and the page object. */
interface RunPanel {
  readonly page: Page;
  readonly panel: ControlPanelPage;
}

/** The control panel opened with its clock paused, so the run time does not move in the picture. */
async function openRunPanel(
  context: BrowserContext,
  scene: LandingScene,
  look: Look,
): Promise<RunPanel> {
  const page = await newPanelPage(context, look);
  const panel = new ControlPanelPage(page);
  await panel.openFrozen(scene.session.sessionId, scene.session.instructorToken);
  // The run screen is one screen with no navigation (MX-90), so the content area is all there is to wait for.
  await expect(panel.content()).toBeVisible();
  return { page, panel };
}

/**
 * The run screen, the panel "Monitor" and the panel "Tasks" of the run just after the first adrenaline, in
 * every theme and language. The panels are opened with the chip and the button and every wait is for a locator.
 */
export async function capturePanelViews(
  context: BrowserContext,
  scene: LandingScene,
  codec: PictureCodec,
): Promise<void> {
  for (const look of LOOKS) {
    const { page } = await openRunPanel(context, scene, look);
    const patient = new PatientTabPage(page);
    await patient.showScreen();
    await codec.saveView("panel-patient", look.theme, look.locale, await viewport(page));

    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.list()).toBeVisible();
    await codec.saveView("panel-devices", look.theme, look.locale, await viewport(page));

    // The panel "Monitor" covers the strip, so it is closed (Escape) before the button "Tasks" is pressed.
    await page.keyboard.press("Escape");
    await expect(devices.panel()).toBeHidden();
    const scenario = new ScenarioViewPage(page);
    await scenario.openPanel();
    await expect(scenario.region()).toBeVisible();
    await codec.saveView("panel-scenario", look.theme, look.locale, await viewport(page));
    await page.close();
  }
}

/** The debriefing in the frame at the end of the run, in every theme and language. */
export async function captureDebriefingViews(
  context: BrowserContext,
  scene: LandingScene,
  codec: PictureCodec,
): Promise<void> {
  for (const look of LOOKS) {
    const { page } = await openRunPanel(context, scene, look);
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await expect(debriefing.tile("rosc")).toBeVisible();
    verifyDebriefing(await tileTexts(debriefing), scene.instructor);
    await codec.saveView("panel-debriefing", look.theme, look.locale, await viewport(page));
    await page.close();
  }
}

/** The text of every tile of the debriefing by its id (`cpr`, `task:adrenaline`, ...). */
async function tileTexts(debriefing: DebriefingPage): Promise<ReadonlyMap<string, string>> {
  const tiles = debriefing.region().locator("[data-tile]");
  const ids = await tiles.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-tile") ?? ""),
  );
  const texts = await tiles.allInnerTexts();
  return new Map(ids.map((id, index): [string, string] => [id, texts.at(index) ?? ""]));
}
