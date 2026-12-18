import { InstructorCommandSchema, RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { PatientTabPage } from "../pages/patient-tab.page.js";
import { RunPage } from "../pages/run.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { DeviceSocketTap } from "../support/device-socket-tap.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";
import { attachEverything } from "../support/journey-steps.js";

import type { TestSession } from "../fixtures/test.js";
import type { Locator, Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;
const LARGE = { width: 1920, height: 1080 } as const;
/** A tablet in portrait, between 700 px and `--split`. */
const TABLET = { width: 800, height: 1000 } as const;
const PHONE = { width: 390, height: 844 } as const;

/** The size of a window in CSS px. */
interface WindowSize {
  readonly width: number;
  readonly height: number;
}

const DISCARD_PHASE = "Unsent changes discarded: the phase changed.";
const DISCARD_RHYTHM = "Unsent changes discarded: the rhythm changed.";

/** Opens the run screen of a panel at a size, with the mode "Prepare and send" chosen. */
async function openPrepare(
  page: Page,
  session: TestSession,
  size: WindowSize = COMPACT,
): Promise<PatientTabPage> {
  await page.setViewportSize(size);
  await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
  const patient = new PatientTabPage(page);
  await patient.showScreen();
  await expect(patient.perfusionYes()).toBeVisible();
  await patient.chooseMode("prepare");
  return patient;
}

/** Two drafts: HR 120 and NIBP 110/70. */
async function draftHrAndNibp(patient: PatientTabPage): Promise<void> {
  await patient.draftBy("HR", "120");
  await patient.draftPressure("110", "70");
  await expect(patient.draftBar()).toContainText("2 unsent changes");
}

/** The height of an element in CSS pixels; fails when it has no box. */
async function heightOf(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error("The element has no box");
  }
  return box.height;
}

/** The toast stands above the dock, centred, at most 36 rem wide (MX-60). */
async function expectToastAboveDock(page: Page, toast: Locator): Promise<void> {
  const dockBox = await new ControlPanelPage(page).dock().boundingBox();
  const toastBox = await toast.boundingBox();
  if (dockBox === null || toastBox === null) {
    throw new Error("The dock or the toast has no box");
  }
  expect(toastBox.y + toastBox.height).toBeLessThanOrEqual(dockBox.y);
  expect(toastBox.width).toBeLessThanOrEqual(36 * 16);
  expect(Math.abs(toastBox.x + toastBox.width / 2 - COMPACT.width / 2)).toBeLessThanOrEqual(2);
}

/** Whether the document or the column of the desk scrolls (MX-56: the bar must not make it). */
async function scrolls(page: Page, patient: PatientTabPage): Promise<boolean> {
  const pageScrolls = await page.evaluate(
    () => document.documentElement.scrollHeight > document.documentElement.clientHeight,
  );
  return pageScrolls || (await patient.deskScrolls());
}

test.describe("Prepare and send", () => {
  test("MX-54 MX-56 MX-60 drafts of HR and NIBP reach the patient only after Send, as one setVitals with the chosen change time", async ({
    page,
    session,
    serverControl,
  }) => {
    const tap = await DeviceSocketTap.install(page);
    await session.instructor.command({ type: "startRun" });
    await attachEverything(session.instructor);
    const patient = await openPrepare(page, session);
    // Prepare without drafts: the selection says so and there is no bar.
    await expect(patient.modeOption("prepare")).toHaveAttribute("aria-checked", "true");
    await expect(patient.draftBar()).toBeHidden();
    await patient.setChangeTime("30 s");
    await draftHrAndNibp(patient);

    // The channels show the drafts with the patient's value in their note.
    await expect(patient.valueButton("HR")).toHaveText("120");
    await expect(patient.channel("HR")).toContainText("now 80");
    await expect(patient.valueButton("NIBP")).toHaveText("110/70");
    await expect(patient.channel("NIBP")).toContainText("now 120/80");
    await expect(patient.channel("HR")).toHaveAttribute("data-draft", "");
    await expect(patient.channel("SpO2")).not.toHaveAttribute("data-draft", "");

    // Nothing was sent: not by the page, not logged, and the patient is as he was.
    await serverControl.advanceClock(PATIENT_TICK_MS);
    expect(tap.timesSent("setVitals")).toBe(0);
    expect(session.instructor.eventsOfType("setVitals")).toHaveLength(0);
    expect(session.instructor.snapshot()?.vitals).toMatchObject({
      hr: 80,
      systolic: 120,
      diastolic: 80,
    });

    // The bar and the desk fit at 1180 x 820 without a scroll, and the buttons are at least 44 px.
    expect(await scrolls(page, patient)).toBe(false);
    expect(await heightOf(patient.sendDrafts())).toBeGreaterThanOrEqual(44);
    expect(await heightOf(patient.discardDrafts())).toBeGreaterThanOrEqual(44);
    await expectNoAxeViolations(page);

    await patient.sendDrafts().click();
    await expect.poll(() => session.instructor.eventsOfType("setVitals")).toHaveLength(1);
    const [entry] = session.instructor.eventsOfType("setVitals");
    expect(entry?.payload).toEqual({
      vitals: { hr: 120, systolic: 110, diastolic: 70 },
      transitionMs: 30_000,
    });
    expect(tap.timesSent("setVitals")).toBe(1);
    await expect(patient.draftBar()).toBeHidden();
    await expect(patient.channel("HR")).not.toHaveAttribute("data-draft", "");

    // The change time of 30 s makes a trend: the channels say where they end.
    await expect
      .poll(async () => {
        await serverControl.advanceClock(PATIENT_TICK_MS);
        return patient
          .channel("HR")
          .getByText(/^→ 120 in /u)
          .count();
      })
      .toBe(1);
    expect(session.instructor.eventsOfType("setVitals")).toHaveLength(1);
  });

  test("MX-56 'Discard changes' removes every draft and sends nothing; the other controls send at once", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const patient = await openPrepare(page, session);
    await draftHrAndNibp(patient);
    await patient.discardDrafts().click();
    await expect(patient.draftBar()).toBeHidden();
    await expect(patient.valueButton("HR")).toHaveText("80");
    await expect(patient.valueButton("NIBP")).toHaveText("120/80");
    expect(session.instructor.eventsOfType("setVitals")).toHaveLength(0);

    // An artefact goes out at once even in this mode.
    await patient.openDeskAdvanced();
    await patient.vitalsCard().getByRole("checkbox", { name: "Patient motion" }).check();
    await expect
      .poll(async () => {
        await serverControl.advanceClock(PATIENT_TICK_MS);
        return session.instructor.snapshot()?.flags.motion;
      })
      .toBe(true);
    await expect(patient.draftBar()).toBeHidden();
  });

  test("MX-57 MX-60 a rhythm change discards the drafts and a neutral toast above the dock says so", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const patient = await openPrepare(page, session);
    await draftHrAndNibp(patient);
    await session.instructor.command({
      type: "setRhythm",
      rhythmId: RhythmIdSchema.parse("vf-coarse"),
    });
    await serverControl.advanceClock(PATIENT_TICK_MS);

    const notice = patient.discardNotice();
    await expect(notice).toHaveText(DISCARD_RHYTHM);
    await expect(notice).toHaveAttribute("data-tone", "neutral");
    await expect(patient.draftBar()).toBeHidden();
    await expectToastAboveDock(page, notice);

    // The notice goes away with its × and the mode stays Prepare.
    await page.getByRole("button", { name: "Close message" }).click();
    await expect(notice).toBeHidden();
    await expect(patient.modeOption("prepare")).toHaveAttribute("aria-checked", "true");
  });

  test("MX-57 a reload loses the drafts without a notice", async ({ page, session }) => {
    await session.instructor.command({ type: "startRun" });
    const patient = await openPrepare(page, session);
    await draftHrAndNibp(patient);
    await page.reload();
    await patient.showScreen();
    await expect(patient.perfusionYes()).toBeVisible();
    await expect(patient.draftBar()).toBeHidden();
    await expect(patient.valueButton("HR")).toHaveText("80");
    await expect(patient.discardNotice()).toBeHidden();
  });

  test("MX-57 MX-59 a phase jump discards the drafts after the dialog that says so, and the notice names the phase", async ({
    page,
    session,
    serverControl,
  }) => {
    await session.instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "acs-stemi" }),
    );
    await session.instructor.command({ type: "startRun" });
    const patient = await openPrepare(page, session);
    const run = new RunPage(page);

    // Phases 2 and 3 of the scenario have the same rhythm, so only the phase changes between them.
    await run.phaseCard(/^2\. /u).click();
    await run.jumpDialog().getByRole("button", { name: "Go" }).click();
    await expect(run.currentPhase()).toContainText("2 · ");
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(patient.perfusionYes()).toBeVisible();

    await patient.draftBy("HR", "95");
    await expect(patient.draftBar()).toContainText("1 unsent change");
    await run.phaseCard(/^3\. /u).click();
    await expect(run.jumpDialog()).toContainText(
      "Unsent changes to the vital signs will be discarded.",
    );
    await run.jumpDialog().getByRole("button", { name: "Go" }).click();
    await expect(patient.discardNotice()).toHaveText(DISCARD_PHASE);
    await expect(patient.draftBar()).toBeHidden();
    // The scenario sets the patient of a phase itself (source server); the instructor sent nothing.
    expect(
      session.instructor.eventsOfType("setVitals").filter((entry) => entry.source === "instructor"),
    ).toHaveLength(0);
  });

  test("MX-57 the end of the run discards the drafts: 'the run ended'", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const patient = await openPrepare(page, session);
    await draftHrAndNibp(patient);
    await session.instructor.command({ type: "endRun" });
    await expect(patient.discardNotice()).toHaveText("Unsent changes discarded: the run ended.");
  });

  test("MX-58 switching to Immediate with drafts asks: Cancel keeps Prepare, Discard removes the drafts, Send sends and then switches", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const patient = await openPrepare(page, session);
    await draftHrAndNibp(patient);

    await patient.modeOption("now").click();
    await expect(patient.switchDialog()).toBeVisible();
    await expect(patient.switchDialog()).toContainText("2 unsent changes · what to do with them");
    await patient.switchDialog().getByRole("button", { name: "Cancel" }).click();
    await expect(patient.switchDialog()).toBeHidden();
    await expect(patient.modeOption("prepare")).toHaveAttribute("aria-checked", "true");
    await expect(patient.draftBar()).toBeVisible();

    await patient.modeOption("now").click();
    await patient.switchDialog().getByRole("button", { name: "Discard" }).click();
    await expect(patient.modeOption("now")).toHaveAttribute("aria-checked", "true");
    await expect(patient.draftBar()).toBeHidden();
    expect(session.instructor.eventsOfType("setVitals")).toHaveLength(0);

    await patient.chooseMode("prepare");
    await patient.draftBy("HR", "130");
    await patient.modeOption("now").click();
    await patient.switchDialog().getByRole("button", { name: "Send" }).click();
    await expect(patient.modeOption("now")).toHaveAttribute("aria-checked", "true");
    await expect.poll(() => session.instructor.eventsOfType("setVitals")).toHaveLength(1);
    expect(session.instructor.eventsOfType("setVitals")[0]?.payload).toEqual({
      vitals: { hr: 130 },
      transitionMs: 0,
    });

    // Without drafts it switches at once.
    await patient.chooseMode("prepare");
    await patient.chooseMode("now");
    await expect(patient.switchDialog()).toBeHidden();
  });

  test("MX-56 a lost connection keeps the drafts and disables Send, described by the banner", async ({
    page,
    session,
  }) => {
    await session.instructor.command({ type: "startRun" });
    const patient = await openPrepare(page, session);
    await draftHrAndNibp(patient);
    await page.context().setOffline(true);
    await expect(page.getByText("Connection lost – reconnecting…")).toBeVisible();
    await expect(patient.sendDrafts()).toBeDisabled();
    await expect(patient.sendDrafts()).toHaveAccessibleDescription(
      "Connection lost – reconnecting…",
    );
    await expect(patient.draftBar()).toContainText("2 unsent changes");
    await expect(patient.valueButton("HR")).toHaveText("120");
    await page.context().setOffline(false);
    await expect(page.getByText("Connection lost – reconnecting…")).toBeHidden();
    await expect(patient.sendDrafts()).toBeEnabled();
    await expect(patient.draftBar()).toContainText("2 unsent changes");
  });

  for (const size of [LARGE, TABLET, PHONE]) {
    test(`MX-55 MX-56 at ${String(size.width)} x ${String(size.height)} the drafted channels have a 2 px warn frame and the bar fits: no horizontal scroll, buttons at least 44 px`, async ({
      page,
      session,
    }) => {
      await session.instructor.command({ type: "startRun" });
      const patient = await openPrepare(page, session, size);
      await draftHrAndNibp(patient);
      for (const name of ["HR", "NIBP"]) {
        await expect(patient.channel(name)).toHaveCSS("border-top-width", "2px");
      }
      await expect(patient.channel("SpO2")).toHaveCSS("border-top-width", "1px");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      ).toBe(true);
      expect(await heightOf(patient.sendDrafts())).toBeGreaterThanOrEqual(44);
      expect(await heightOf(patient.discardDrafts())).toBeGreaterThanOrEqual(44);
      if (size.width >= 1100) {
        expect(await scrolls(page, patient)).toBe(false);
      }
      const bar = await patient.draftBar().boundingBox();
      expect((bar?.x ?? 0) + (bar?.width ?? 0)).toBeLessThanOrEqual(size.width);
      if (size.width < 700) {
        // The phone cuts the count and says "Discard".
        await expect(patient.discardDrafts()).toHaveText("Discard");
      }
    });
  }
});
