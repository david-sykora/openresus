import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { attachEverything } from "../support/journey-steps.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { AppScreenshotSize } from "./visual-support.js";
import type { Page } from "@playwright/test";

/** The phone width of the control panel. */
const PHONE_SIZE = { width: 390, height: 844 } as const;

test.beforeEach(() => {
  requireVisualContainer();
});

/**
 * A MonitorL15 joins and everything is attached to the patient, so that the desk shows its channels
 * as they are with a monitor on the patient: switches on, no "monitor shows nothing" (MX-61,
 * MX-62). The device page comes first because it pauses the clock of the browser context.
 */
async function monitorWithSensors(page: Page, session: TestSession): Promise<void> {
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  await new MonitorL15Page(devicePage).open(session.sessionCode);
  await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
  await attachEverything(session.instructor);
}

test("MX-28 MX-29 MX-38 MX-42 patient-full baseline: the rhythm column with its card and the two disclosures collapsed, the desk beside it with a running change of SpO2", async ({
  page,
  session,
  serverControl,
}) => {
  test.setTimeout(120_000);
  await session.instructor.command({ type: "startRun" });
  await monitorWithSensors(page, session);
  // A perfusing rhythm: the card says so in green and shows the hemodynamics row.
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setFlags",
      flags: { cprInProgress: true },
    }),
  );
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setVitals",
      vitals: { spo2: 90 },
      transitionMs: 60_000,
    }),
  );
  await serverControl.advanceClock(PATIENT_TICK_MS);

  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(page.getByRole("radio", { name: "Stabilní", exact: true })).toBeVisible();
  await expect(page.getByText("Pacient má pulz", { exact: true })).toBeVisible();
  await expect(new PatientTabPage(page).slider("SpO2 %")).toBeVisible();
  // The channel of SpO2 says where the running change ends.
  await expect(page.getByText(/→ 90/u)).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "patient-full", APP_SCREENSHOT_SIZES.compact);
});

test("MX-39 MD-05 change-time-custom baseline: the custom duration dialog over the run screen, the dock dimmed under it", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await new PatientTabPage(page).setChangeTime("Vlastní…");
  const dialog = page.getByRole("dialog", { name: "Vlastní délka změny" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("group", { name: "min" }).getByRole("button", { name: "Zvýšit" }).click();
  for (let step = 0; step < 6; step += 1) {
    await dialog.getByRole("group", { name: "s" }).getByRole("button", { name: "Zvýšit" }).click();
  }
  await expect(dialog.getByRole("button", { name: "Hodnota 30" })).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "change-time-custom", APP_SCREENSHOT_SIZES.compact);
});

test("MX-29 MX-42 patient-no-pulse baseline: a rhythm without perfusion has 'No pulse' in red and no state control, the desk shows HR by rhythm and SpO2 and NIBP not measurable", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await session.instructor.command(
    InstructorCommandSchema.parse({ type: "setRhythm", rhythmId: "vf-coarse" }),
  );
  await serverControl.advanceClock(PATIENT_TICK_MS);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(new PatientTabPage(page).perfusionNo()).toBeVisible();
  await expect(page.getByRole("radio", { name: "Stabilní", exact: true })).toHaveCount(0);
  // The desk of a rhythm without perfusion: HR follows the rhythm, SpO2 and NIBP are not
  // measurable.
  await expect(page.getByText("podle rytmu", { exact: true })).toBeVisible();
  await expect(page.getByText("nelze měřit", { exact: true })).toHaveCount(2);
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "patient-no-pulse", APP_SCREENSHOT_SIZES.compact);
});

test("RP-04 VO-03 MX-42 patient-forced baseline: sinus with systolic 40 forced, the channels of SpO2 and NIBP say forced", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await monitorWithSensors(page, session);
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setVitals",
      vitals: { systolic: 40, diastolic: 20 },
      transitionMs: 0,
    }),
  );
  await session.instructor.command(
    InstructorCommandSchema.parse({ type: "setFlags", flags: { forceMeasurable: true } }),
  );
  await serverControl.advanceClock(PATIENT_TICK_MS);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(page.getByText("vynuceno", { exact: true })).toHaveCount(2);
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "patient-forced", APP_SCREENSHOT_SIZES.compact);
});

test("SO-08 MX-32 next-shock-armed baseline: Advanced open with an armed rhythm, its preview and Cancel", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setNextShockOutcome",
      outcome: { kind: "rhythm", rhythmId: "sinus" },
    }),
  );
  await serverControl.advanceClock(PATIENT_TICK_MS);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await new PatientTabPage(page).openAdvanced();
  await expect(page.getByText("→ Sinusový rytmus 80/min (platí jen pro 1 výboj)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Zrušit" })).toBeVisible();
  await expectAppScreenshot(page, "next-shock-armed", APP_SCREENSHOT_SIZES.compact);
});

/** The pathology a baseline of the "Myocardial ischemia" card starts from (IC-02..IC-06). */
interface IschemiaScene {
  readonly preset: string;
  readonly stMm: number | null;
  readonly stage: string | null;
  /** A rhythm that does not show the pathology, or none. */
  readonly rhythmId?: string;
}

/** Sets the pathology (and the rhythm) through the test instructor and lets the server publish it. */
async function setIschemiaScene(
  session: TestSession,
  serverControl: ServerControl,
  scene: IschemiaScene,
): Promise<void> {
  await session.instructor.command({ type: "startRun" });
  if (scene.rhythmId !== undefined) {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "setRhythm", rhythmId: scene.rhythmId }),
    );
  }
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setEcgPathology",
      preset: scene.preset,
      stMm: scene.stMm,
      stage: scene.stage,
    }),
  );
  await serverControl.advanceClock(PATIENT_TICK_MS);
}

/** Scrolls the block to the end of its column and moves the pointer off the controls. */
async function scrollIschemiaIntoView(page: Page): Promise<void> {
  await page.getByRole("region", { name: "Ischemie myokardu" }).evaluate((element) => {
    element.scrollIntoView({ block: "end" });
  });
  await page.mouse.move(600, 4);
}

/** Opens the run screen at the given size and "Advanced", which holds the block "Myocardial ischemia" (MX-32). */
async function showIschemia(
  page: Page,
  session: TestSession,
  size: AppScreenshotSize,
): Promise<void> {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(size);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await new PatientTabPage(page).openAdvanced();
  const block = page.getByRole("region", { name: "Ischemie myokardu" });
  await expect(block).toBeVisible();
  await expect(block.getByRole("combobox", { name: "Vzor" })).toBeVisible();
  await scrollIschemiaIntoView(page);
}

test("IC-02 IC-03 IC-04 MX-32 ischemia-stemi baselines: the block in Advanced with a STEMI preset, its ST value and stage", async ({
  page,
  session,
  serverControl,
}) => {
  await setIschemiaScene(session, serverControl, {
    preset: "stemiProximalLad",
    stMm: 4.5,
    stage: "acute",
  });
  await showIschemia(page, session, APP_SCREENSHOT_SIZES.compact);
  await expect(page.getByRole("group", { name: "Elevace ST (V3)" })).toBeVisible();
  await expectAppScreenshot(page, "ischemia-stemi", APP_SCREENSHOT_SIZES.compact);

  // Advanced stays open in the run screen at 1920 x 1080 (the rhythm column is 360 px wide).
  await page.setViewportSize(APP_SCREENSHOT_SIZES.large);
  await expect(page.getByRole("combobox", { name: "Vzor" })).toBeVisible();
  await scrollIschemiaIntoView(page);
  await expectAppScreenshot(page, "ischemia-stemi", APP_SCREENSHOT_SIZES.large);
});

test("IC-03 MX-32 ischemia-fixed baseline: the block with a preset that has no ST value, the pattern select only", async ({
  page,
  session,
  serverControl,
}) => {
  await setIschemiaScene(session, serverControl, { preset: "wellensB", stMm: null, stage: null });
  await showIschemia(page, session, APP_SCREENSHOT_SIZES.compact);
  await expect(page.getByRole("combobox", { name: "Stadium" })).toHaveCount(0);
  await expectAppScreenshot(page, "ischemia-fixed", APP_SCREENSHOT_SIZES.compact);
});

test("IC-06 MX-32 ischemia-not-applicable baseline: a STEMI preset with ventricular fibrillation has the hint under the controls", async ({
  page,
  session,
  serverControl,
}) => {
  await setIschemiaScene(session, serverControl, {
    preset: "stemiInferiorRca",
    stMm: 3,
    stage: "evolved",
    rhythmId: "vf-coarse",
  });
  await showIschemia(page, session, APP_SCREENSHOT_SIZES.compact);
  await expect(page.getByText("U aktuálního rytmu se neprojeví.")).toBeVisible();
  await expectAppScreenshot(page, "ischemia-not-applicable", APP_SCREENSHOT_SIZES.compact);
});

test("MX-28 MX-32 ischemia-compact baseline: at 390 x 844 Advanced is full width under the rhythm card, the controls stacked", async ({
  page,
  session,
  serverControl,
}) => {
  await setIschemiaScene(session, serverControl, {
    preset: "stemiInferiorRcaRv",
    stMm: 2.5,
    stage: "evolved",
  });
  await showIschemia(page, session, PHONE_SIZE);
  await expect(page.getByRole("combobox", { name: "Stadium" })).toBeVisible();
  await expectAppScreenshot(page, "ischemia-compact", PHONE_SIZE);
});

/** Opens the run screen in Czech at 1180 x 820 with the clock paused. */
async function openCzechPatient(page: Page, session: TestSession): Promise<PatientTabPage> {
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await expect(patient.perfusionYes()).toBeVisible();
  return patient;
}

test("MX-28 MX-30 rhythm-column-rhythms-open baseline: Change rhythm open with the six quick rhythms in two columns, the current one selected, and All rhythms…", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const patient = await openCzechPatient(page, session);

  await patient.openRhythms();

  await expect(patient.rhythmButton("Sinusový rytmus")).toHaveAttribute("aria-pressed", "true");
  await expect(patient.allRhythmsButton()).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "rhythm-column-rhythms-open", APP_SCREENSHOT_SIZES.compact);
});

test("MX-28 MX-32 rhythm-column-advanced-open baseline: Advanced open under the collapsed Change rhythm with the next shock, the ischemia with its ST stepper and the Pacing row", async ({
  page,
  session,
  serverControl,
}) => {
  await setIschemiaScene(session, serverControl, {
    preset: "stemiInferiorRca",
    stMm: 2,
    stage: "acute",
  });
  const patient = await openCzechPatient(page, session);

  await patient.openAdvanced();

  await expect(patient.ischemiaStValue()).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "rhythm-column-advanced-open", APP_SCREENSHOT_SIZES.compact);
});

test("MX-31 all-rhythms-dialog baseline: the dialog of all rhythms in its groups over the open rhythm column, the current rhythm selected", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const patient = await openCzechPatient(page, session);

  await patient.openRhythms();
  await patient.allRhythmsButton().click();

  await expect(patient.allRhythmsDialog()).toBeVisible();
  await expect(patient.allRhythmsDialog().getByRole("heading", { name: "Sinusové" })).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "all-rhythms-dialog", APP_SCREENSHOT_SIZES.compact);
});

test("MX-38 MX-40 desk-normal baseline: the desk of a sinus rhythm with six channels, ink faders and the unit under each value", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  await monitorWithSensors(page, session);
  const patient = await openCzechPatient(page, session);

  await expect(patient.slider("TF /min")).toBeVisible();
  await expect(patient.valueButton("TK")).toHaveText("120/80");
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-normal", APP_SCREENSHOT_SIZES.compact);
});

test("MX-42 MX-117 desk-trend baseline: a shock over 60 s starts trends, the notes of HR and NIBP say where they end in the warn colour, the faders stand at the values of the patient now and a marker shows each target", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await monitorWithSensors(page, session);
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "applyPreset",
      presetId: "worsening",
      transitionMs: 60_000,
    }),
  );
  await serverControl.advanceClock(PATIENT_TICK_MS);
  const patient = await openCzechPatient(page, session);

  await expect(patient.channel("TK").getByText(/^→ \d+\/\d+ za /u)).toBeVisible();
  await expect(patient.channel("TF").getByText(/^→ \d+ za /u)).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-trend", APP_SCREENSHOT_SIZES.compact);
});

test("MX-117 MX-118 desk-trend-midway baseline: 24 s into a change over 60 s the fills and the handles of HR and NIBP stand between the start and the marker of the target, in the warn colour", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await monitorWithSensors(page, session);
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setVitals",
      vitals: { hr: 150, spo2: 88, systolic: 90, diastolic: 50 },
      transitionMs: 60_000,
    }),
  );
  await serverControl.advanceClock(24_000);
  const patient = await openCzechPatient(page, session);

  await expect(patient.channel("TK").getByText(/^→ \d+\/\d+ za /u)).toBeVisible();
  await expect(patient.faderTarget("TF")).toHaveCount(1);
  await expect(patient.faderTarget("TK")).toHaveCount(2);
  await expect(patient.faderTarget("SpO2")).toHaveCount(1);
  expect(await patient.faderFraction("TF /min")).toBeLessThan(
    await patient.faderTargetFraction("TF /min"),
  );
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-trend-midway", APP_SCREENSHOT_SIZES.compact);
});

test("MX-119 desk-trend-hold baseline: a press of + with a change time of 30 s while a trend runs puts the fader of HR at the sent value, with the marker at it, until the next snapshot", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await monitorWithSensors(page, session);
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setVitals",
      vitals: { hr: 120 },
      transitionMs: 60_000,
    }),
  );
  await serverControl.advanceClock(12_000);
  const patient = await openCzechPatient(page, session);
  await patient.setChangeTime("30 s");
  await expect(patient.channel("TF").getByText(/^→ 120 za /u)).toBeVisible();
  await patient.stepButton("TF", "increase").click();
  await expect(patient.faderTarget("TF")).toHaveCount(1);
  await expect(patient.valueButton("TF")).toHaveText("125");
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-trend-hold", APP_SCREENSHOT_SIZES.compact);
});

test("MX-45 desk-advanced-open baseline: Advanced of the desk open with Shock, Artefacts and, while the measurement is forced, Measurement with Back to automatic", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await monitorWithSensors(page, session);
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setVitals",
      vitals: { systolic: 40, diastolic: 20 },
      transitionMs: 0,
    }),
  );
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setFlags",
      flags: { forceMeasurable: true, motion: true },
    }),
  );
  await serverControl.advanceClock(PATIENT_TICK_MS);
  const patient = await openCzechPatient(page, session);

  await patient.openDeskAdvanced();

  await expect(patient.automaticButton()).toBeVisible();
  await expect(
    patient.vitalsCard().getByRole("checkbox", { name: "Pohyb pacienta" }),
  ).toBeChecked();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-advanced-open", APP_SCREENSHOT_SIZES.compact);
});

test("MX-46 desk-phone baseline: at 390 x 844 each channel is a row with a horizontal slider, NIBP has a line S and a line D", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  await monitorWithSensors(page, session);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(PHONE_SIZE);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await expect(patient.perfusionYes()).toBeVisible();
  await patient.vitalsCard().evaluate((card) => {
    card.scrollIntoView({ block: "start" });
  });
  await expect(patient.slider("Diastolický tlak mmHg")).toBeVisible();
  await page.mouse.move(380, 4);
  await expectAppScreenshot(page, "desk-phone", PHONE_SIZE);
});

/** A tablet in portrait, between 700 px and `--split`. */
const TABLET_SIZE = { width: 820, height: 1180 } as const;

test("MX-61 MX-62 MX-66 desk-sensors baselines: the temperature probe is off with its value grey and 'monitor shows nothing', RR has 'no sensor', the pads card stands beside the channels", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  await monitorWithSensors(page, session);
  await session.instructor.command({
    type: "setAttachment",
    attachment: "tempProbe",
    value: false,
  });
  const patient = await openCzechPatient(page, session);
  await expect(patient.sensor("temperature")).not.toBeChecked();
  await expect(patient.channel("Teplota")).toContainText("monitor neukazuje");
  await expect(patient.padsSwitch()).toBeChecked();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-sensors", APP_SCREENSHOT_SIZES.compact);
  await page.setViewportSize(APP_SCREENSHOT_SIZES.large);
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-sensors", APP_SCREENSHOT_SIZES.large);
  await page.setViewportSize(TABLET_SIZE);
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-sensors", TABLET_SIZE);
});

test("MX-61 MX-66 desk-sensors-phone baseline: at 390 x 844 the switch starts each row and the pads card is the last card", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  await monitorWithSensors(page, session);
  await session.instructor.command({
    type: "setAttachment",
    attachment: "tempProbe",
    value: false,
  });
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(PHONE_SIZE);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await expect(patient.sensor("temperature")).not.toBeChecked();
  await patient.padsCard().scrollIntoViewIfNeeded();
  await patient.padsCard().evaluate((card) => {
    card.scrollIntoView({ block: "end" });
  });
  await page.mouse.move(380, 4);
  await expectAppScreenshot(page, "desk-sensors-phone", PHONE_SIZE);
});

test("MX-68 desk-sensors-no-monitor baseline: without a joined monitor every switch, the pads switch and the icons are disabled", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  await attachEverything(session.instructor);
  const patient = await openCzechPatient(page, session);
  await expect(patient.sensor("ecg")).toBeDisabled();
  await expect(patient.padsSwitch()).toBeDisabled();
  await expect(patient.advancedIcon("ecg")).toBeDisabled();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-sensors-no-monitor", APP_SCREENSHOT_SIZES.compact);
});

test("MX-66 desk-pads-dialog baseline: the dialog of the pads with the therapy cable Connected / Faulty over the desk", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  await monitorWithSensors(page, session);
  const patient = await openCzechPatient(page, session);
  await patient.advancedIcon("pads").click();
  await expect(page.getByRole("dialog", { name: "Defibrilační elektrody" })).toBeVisible();
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-pads-dialog", APP_SCREENSHOT_SIZES.compact);
});

/** "Force value" of a channel is visible, at least 44 px high and inside the card (UI-31). */
async function expectForceInsideCard(patient: PatientTabPage, name: string): Promise<void> {
  const button = patient.forceButton(patient.channel(name));
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  const card = await patient.channel(name).boundingBox();
  if (box === null || card === null) {
    throw new Error("The button or the card has no box");
  }
  expect(box.height).toBeGreaterThanOrEqual(43.5);
  expect(box.x).toBeGreaterThanOrEqual(card.x);
  expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
}

test("MX-42 desk-force baseline: sinus with systolic 40 not measured, SpO2 and NIBP offer Force value in place of − and +, inside the card and 44 px high", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await monitorWithSensors(page, session);
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "setVitals",
      vitals: { systolic: 40, diastolic: 20 },
      transitionMs: 0,
    }),
  );
  await serverControl.advanceClock(PATIENT_TICK_MS);
  const patient = await openCzechPatient(page, session);

  for (const name of ["SpO2", "TK"]) {
    await expectForceInsideCard(patient, name);
  }
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-force", APP_SCREENSHOT_SIZES.compact);
});

/** Opens the exact entry of NIBP, types a pair with the diastolic above the systolic and applies it. */
async function openTkEntryWithError(page: Page, patient: PatientTabPage): Promise<void> {
  await patient.valueButton("TK").click();
  const dialog = page.getByRole("dialog", { name: "TK" });
  await dialog.getByLabel("Systolický tlak").fill("60");
  await dialog.getByLabel("Diastolický tlak").fill("90");
  await dialog.getByRole("button", { name: "Použít" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "diastolický nesmí být vyšší než systolický",
  );
}

test("MX-44 desk-entry-error baseline: the exact entry of NIBP with two fields and the error that names the order of the pressures", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const patient = await openCzechPatient(page, session);

  await openTkEntryWithError(page, patient);

  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "desk-entry-error", APP_SCREENSHOT_SIZES.compact);
});

test("MX-44 desk-entry-phone baseline: at 390 x 844 the exact entry of NIBP is a bottom sheet with the error", async ({
  page,
  session,
}) => {
  await session.instructor.command({ type: "startRun" });
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(PHONE_SIZE);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await expect(patient.perfusionYes()).toBeVisible();
  await patient.vitalsCard().evaluate((card) => {
    card.scrollIntoView({ block: "start" });
  });

  await openTkEntryWithError(page, patient);

  await page.mouse.move(380, 4);
  await expectAppScreenshot(page, "desk-entry-phone", PHONE_SIZE);
});
