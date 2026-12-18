import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { MonitorB8Page } from "../pages/monitor-b8.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { startSession } from "../support/monitor-b8-steps.js";

import type { TestSession } from "../fixtures/test.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** The compact layout of the control panel. */
const COMPACT = { width: 1180, height: 820 } as const;

/** The built-in scenarios that wait for a shock, Sync, pacing or an analysis (NT-11). */
const THERAPY_SCENARIO_COUNT = 9;

/** A session that allows every monitor model, with the instructor connected (the `session` fixture allows MonitorL15 only). */
async function startedSession(page: Page, serverControl: ServerControl): Promise<TestSession> {
  const started = await startSession(page, serverControl, false);
  return { ...started.created, instructor: started.instructor };
}

/** A MonitorB8 joins the session through its model link, in a page of its own. */
async function joinB8(page: Page, session: TestSession): Promise<void> {
  const b8Page = await page.context().newPage();
  await pinDeviceClient(b8Page);
  await new MonitorB8Page(b8Page).open(session.sessionCode);
  await expect.poll(() => session.instructor.joinedDevices().length).toBe(1);
}

/** A MonitorB8 is the only monitor of the session (MP-11), the run has started and the run screen is open. */
async function openPatientTab(page: Page, session: TestSession): Promise<PatientTabPage> {
  await joinB8(page, session);
  await session.instructor.command({ type: "startRun" });
  await page.setViewportSize(COMPACT);
  await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await patient.showScreen();
  await expect(patient.vitalsCard()).toBeVisible();
  return patient;
}

test.describe("a monitor model without therapy", () => {
  test("NT-02 NT-03 NT-09 MP-11 MX-32 a session with only a MonitorB8 joined has no next-shock section and no Pacing row, and CPR still works", async ({
    page,
    serverControl,
  }) => {
    const session = await startedSession(page, serverControl);
    const patient = await openPatientTab(page, session);
    const panel = new ControlPanelPage(page);

    await expect(patient.rhythmCard()).toBeVisible();
    await expect(patient.rhythmsToggle()).toBeVisible();
    await patient.openAdvanced();
    await expect(page.getByRole("region", { name: "Myocardial ischemia" })).toBeVisible();
    await expect(patient.nextShockSection()).toHaveCount(0);
    await expect(patient.nextShockSelect()).toHaveCount(0);
    await expect(patient.pacingRow()).toHaveCount(0);

    // The dock stays: CPR and the analysis row are team actions (ADR 0023 decision 3).
    await panel.cpr().click();
    await expect.poll(() => session.instructor.eventsOfType("setFlags")).toHaveLength(1);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(panel.cpr()).toHaveAttribute("data-state", "on");
    await panel.analysis().click();
    await expect.poll(() => session.instructor.eventsOfType("rhythmAnalysed")).toHaveLength(1);
  });

  test("NT-01 a joined MonitorL15 brings them back", async ({ page, serverControl }) => {
    const session = await startedSession(page, serverControl);
    const patient = await openPatientTab(page, session);
    await patient.openAdvanced();
    await expect(patient.nextShockSection()).toHaveCount(0);
    await expect(patient.pacingRow()).toHaveCount(0);

    const l15Page = await page.context().newPage();
    await pinDeviceClient(l15Page);
    await new MonitorL15Page(l15Page).open(session.sessionCode);
    await expect.poll(() => session.instructor.joinedDevices().length).toBe(2);

    await expect(patient.nextShockSection()).toBeVisible();
    await expect(patient.nextShockSelect()).toBeVisible();
    await expect(patient.pacingRow()).toBeVisible();
  });

  test("NT-12 NT-13 MP-04 MP-05 the list locks the nine therapy scenarios while only a MonitorB8 is connected, a 12-lead scenario can be chosen, the server refuses als-adult, and a joined MonitorL15 allows it", async ({
    page,
    serverControl,
  }) => {
    const session = await startedSession(page, serverControl);
    await joinB8(page, session);
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await preparation.openScenario();

    // The nine scenarios that need therapy leave their categories for the folded group at the end,
    // each with its own reason; the other seventeen stay in their cards.
    const locked = preparation.lockedGroup();
    await expect(locked).toContainText(
      `Not possible with the connected MonitorB8 · ${String(THERAPY_SCENARIO_COUNT)}`,
    );
    await expect(locked).toContainText(
      "They need defibrillation, synchronised cardioversion, pacing, or AED rhythm analysis.",
    );
    await expect(locked).toHaveAttribute("aria-expanded", "false");
    await locked.click();
    // The rows of the group are plain: a lock and the title, no button, no link and no reason per row.
    await expect(
      page.getByRole("listitem").filter({ has: page.locator("svg[data-icon='lock']") }),
    ).toHaveCount(THERAPY_SCENARIO_COUNT);
    await expect(preparation.lockedRow("ALS adult")).toBeVisible();
    await expect(preparation.lockedRow("ALS adult").getByRole("button")).toHaveCount(0);
    await expect(preparation.lockedRow("ALS adult").getByRole("link")).toHaveCount(0);
    await expect(page.getByText("the scenario needs")).toHaveCount(0);
    await preparation.scenarioSearch().fill("Post-ROSC");
    await expect(preparation.scenarioRow("Post-ROSC care (adult)")).toBeVisible();
    await preparation.scenarioSearch().fill("");
    await preparation.scenarioSearch().fill("ALS adult");
    await expect(preparation.scenarioRow("ALS adult")).toHaveCount(0);
    expect(session.instructor.eventsOfType("scenarioSelected")).toHaveLength(0);

    // A scenario that needs only the 12-lead record is chosen with one tap.
    await preparation.scenarioSearch().fill("Post-ROSC");
    await preparation.scenarioRow("Post-ROSC care (adult)").click();
    await expect(preparation.chosenSection()).toBeVisible();
    await expect.poll(() => session.instructor.eventsOfType("scenarioSelected")).toHaveLength(1);

    // The server refuses what the list locks.
    expect(
      await session.instructor.commandRefusal(
        InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
      ),
    ).toMatchObject({ ok: false, error: "conflict", message: "unsupportedMonitor" });
    expect(session.instructor.eventsOfType("scenarioSelected")).toHaveLength(1);

    // With a MonitorL15 connected as well, one of the two monitors can run it (MP-05).
    const l15Page = await page.context().newPage();
    await pinDeviceClient(l15Page);
    await new MonitorL15Page(l15Page).open(session.sessionCode);
    await expect.poll(() => session.instructor.joinedDevices().length).toBe(2);
    expect(
      await session.instructor.commandRefusal(
        InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
      ),
    ).toBeUndefined();
  });

  test("MP-06 MP-07 MP-08 with als-adult chosen the picker of the participant shows MonitorB8 locked with the missing words, the join of a MonitorB8 is refused with a way back, and a MonitorL15 joins", async ({
    page,
    serverControl,
  }) => {
    const session = await startedSession(page, serverControl);
    // No monitor is connected, so every scenario can be chosen (MP-04).
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
    );
    const participant = await page.context().newPage();
    await pinDeviceClient(participant);
    await participant.goto(`/d/${session.sessionCode}`);

    const locked = participant.getByRole("group", { name: "MonitorB8" });
    await expect(locked).toHaveAttribute("aria-disabled", "true");
    await expect(locked).toContainText(
      "Not available with the chosen scenario: it needs defibrillation, AED rhythm analysis.",
    );
    await expect(participant.getByRole("link", { name: "MonitorB8" })).toHaveCount(0);
    await expect(participant.getByRole("link", { name: "MonitorL15" })).toBeVisible();
    // MonitorD3 lacks the 12-lead record the scenario waits for (PR-11).
    await expect(participant.getByRole("group", { name: "MonitorD3" })).toContainText(
      "Not available with the chosen scenario: it needs a 12-lead ECG.",
    );
    // MonitorG1 has no AED analysis and no 12-lead either.
    await expect(participant.getByRole("group", { name: "MonitorG1" })).toContainText(
      "Not available with the chosen scenario: it needs AED rhythm analysis, a 12-lead ECG.",
    );
    // The models stand in the order of the registry, with no mark of a chosen one.
    await expect(participant.getByRole("listitem")).toHaveText([
      /^MonitorL15/u,
      /^MonitorC3/u,
      /^MonitorB8/u,
      /^MonitorD3/u,
      /^MonitorG1/u,
    ]);

    // A join of the locked model that raced the picker is refused, nothing joins and the page offers the way back.
    await participant.goto(`/d/${session.sessionCode}/monitor-b8`);
    await expect(participant.getByRole("alert")).toHaveText(
      "The chosen scenario cannot run on this device.",
    );
    expect(session.instructor.joinedDevices()).toEqual([]);
    await participant.getByRole("link", { name: "Choose another device" }).click();
    await expect(locked).toBeVisible();

    // MonitorL15 joins from the same picker.
    await participant.getByRole("link", { name: "MonitorL15" }).click();
    await expect
      .poll(() => session.instructor.joinedDevices().map((d) => d.deviceId))
      .toEqual(["monitor-l15"]);
  });
});
