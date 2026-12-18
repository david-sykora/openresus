import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { pinDeviceClient } from "../pages/control-panel.page.js";
import { MonitorC3Page } from "../pages/monitor-c3.page.js";
import { PairedMonitorL15Page } from "../pages/paired-monitor-l15.page.js";
import { RunPage } from "../pages/run.page.js";
import { ScenarioViewPage } from "../pages/scenario-view.page.js";
import { InstructorConnection } from "../support/instructor-connection.js";
import { chargeAndShock, finishShock, openFrozenPanel } from "../support/scenario-steps.js";

const COMPACT = { width: 1180, height: 820 } as const;

/** More than the 5 s the pending transition waits for. */
const HOLD_RUNS_OUT_MS = 6_000;

/** Page time after the Charge press at which the MonitorC3 has charged 200 J (C3-MAN-029), with a margin. */
const C3_CHARGED_AFTER_MS = 5_400;

/** How long the Shock key of the MonitorC3 is held in Sync mode: past the next QRS (C3-SYN-009). */
const C3_SYNC_HOLD_MS = 1_100;

/** Page time that lets the session log a device action of its own session time. */
const C3_SETTLE_MS = 100;

/** Detents of the jog dial in the sync menu from `Auto Sync.` up to `Sync.` (counter-clockwise, C3-SYN-003). */
const C3_DETENTS_TO_SYNC = -1;

test.describe("scenario journey: tachycardia with a pulse and the SYNC trap", () => {
  test("an unsynchronised shock makes the deterioration pending, Cancel suppresses it and a tap on the SYNC row changes the phase", async ({
    context,
    session,
    serverControl,
  }) => {
    test.setTimeout(240_000);
    const { instructor } = session;
    await instructor.command(
      InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "tachycardia-pulse" }),
    );
    await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
    const devicePage = await context.newPage();
    await pinDeviceClient(devicePage);
    const device = new PairedMonitorL15Page(devicePage, serverControl);
    await device.open(session.sessionCode);
    await device.boot();
    await expect.poll(() => instructor.snapshot()?.rhythm.id).toBe("svt");
    await instructor.command({ type: "startRun" });
    await device.advance(10_000);
    await expect(device.energyBolt()).toBeVisible();

    // The trap: the shock at 200 J is not synchronised, the transition to VF becomes pending in red.
    await chargeAndShock(device, instructor, 200, 1);
    expect(instructor.eventsOfType("defibrillate")[0]?.payload).toMatchObject({
      energyJ: 200,
      synchronized: false,
    });
    const panelPage = await openFrozenPanel(context, session, COMPACT);
    const run = new RunPage(panelPage);
    await expect(run.currentPhase()).toHaveAccessibleName(/^1\. /u);
    await expect(run.transitionBar()).toHaveAttribute("data-kind", "pending");
    await expect(run.transitionBar()).toHaveAttribute("data-deterioration", "true");
    await expect(run.transitionBar()).toContainText("Ventricular fibrillation");

    // "Cancel" suppresses it: the row stays marked, the phase does not change, and it does not return.
    await run.transitionBar().getByRole("button", { name: "Cancel" }).click();
    await expect(run.transitionBar()).toHaveCount(0);
    await run.openTasks();
    await expect(run.suppressedRows()).toHaveCount(1);
    await expect(run.suppressedRows()).toContainText("Unsynchronised shock · rejected");
    await run.closeTasks();
    await expect
      .poll(() => instructor.eventsOfType("scenarioTransitionDismissed").at(-1)?.payload.cause)
      .toBe("cancelled");
    await device.advance(HOLD_RUNS_OUT_MS);
    await finishShock(device);
    await expect(run.currentPhase()).toHaveAccessibleName(/^1\. /u);
    await expect(run.transitionBar()).toHaveCount(0);

    // A tap on the SYNC row fires its transition at once: no question, the cause is "forced".
    await run.openTasks();
    await run.panelButton(/^Tachycardia persists, Monitor, Synchronised shock/u).click();
    await run.closeTasks();
    await expect(run.currentPhase()).toHaveAccessibleName(/^2\. /u);
    await expect
      .poll(() => instructor.eventsOfType("scenarioPhaseEntered").at(-1)?.payload)
      .toMatchObject({ cause: "forced" });

    // The panel "Tasks" shows the past phase with its open tasks.
    const view = new ScenarioViewPage(panelPage);
    await view.openPanel();
    const past = view.card("Unstable tachycardia");
    await expect(past).toBeVisible();
    await expect(past.getByRole("button", { name: /^Recognise the instability/u })).toBeVisible();
    await expect(
      past.getByRole("button", { name: /^Synchronised shock \(at least 70 J\), not done$/u }),
    ).toBeVisible();
    await expect(view.card("Tachycardia persists")).toContainText("Current phase");
  });

  test("on the MonitorC3 the synchronised shock ticks both SYNC tasks and moves the scenario on", async ({
    context,
    serverControl,
  }) => {
    test.setTimeout(240_000);
    const created = await serverControl.createSession(["monitor-c3"]);
    const instructor = await InstructorConnection.join(created, serverControl);
    try {
      await instructor.command(
        InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "tachycardia-pulse" }),
      );
      const devicePage = await context.newPage();
      await pinDeviceClient(devicePage);
      const device = new MonitorC3Page(devicePage);
      await device.open(created.sessionCode);
      await device.bootInManual();
      await instructor.command({
        type: "setAttachment",
        attachment: "ecgLeads",
        value: { set: "limb5", off: [] },
      });
      await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
      await expect(device.screen().getByText("DEauto", { exact: true })).toBeVisible();
      await instructor.command({ type: "startRun" });

      // Sync mode from the softkey menu, charge to 200 J, hold Shock until a QRS releases the energy.
      await device.advance(C3_SETTLE_MS);
      await device.press("Softkey 2");
      await device.turnDial(C3_DETENTS_TO_SYNC);
      await device.pressDial();
      await expect(device.softkeyMenu()).toHaveCount(0);
      await expect
        .poll(() => instructor.eventsOfType("syncChanged").at(-1)?.payload)
        .toMatchObject({ on: true, mode: "sync" });
      await device.press("Charge");
      await device.advance(C3_CHARGED_AFTER_MS);
      await expect(device.instructionLine().getByText("Ready for shock")).toBeVisible();
      await device.hold("Shock", C3_SYNC_HOLD_MS);
      await expect
        .poll(() => instructor.eventsOfType("defibrillate").map((entry) => entry.payload))
        .toMatchObject([{ energyJ: 200, synchronized: true, shockNumber: 1 }]);

      // The monitor transition is pending (not red) and runs out; both SYNC tasks are met by themselves.
      const panelPage = await openFrozenPanel(context, created, COMPACT);
      const run = new RunPage(panelPage);
      await expect(run.currentPhase()).toHaveAccessibleName(/^1\. /u);
      await expect(run.transitionBar()).toHaveAttribute("data-kind", "pending");
      await expect(run.transitionBar()).not.toHaveAttribute("data-deterioration", "true");
      await expect(run.transitionBar()).toContainText("Tachycardia persists");
      await serverControl.advanceClock(HOLD_RUNS_OUT_MS);
      await expect(run.currentPhase()).toHaveAccessibleName(/^2\. /u);
      const view = new ScenarioViewPage(panelPage);
      await view.openPanel();
      const past = view.card("Unstable tachycardia");
      await past.getByRole("button", { name: /^Show all/u }).click();
      await expect(
        past.getByRole("button", {
          name: /^Switch on synchronisation \(SYNC\), met automatically/u,
        }),
      ).toBeVisible();
      await expect(
        past.getByRole("button", {
          name: /^Synchronised shock \(at least 70 J\), met automatically/u,
        }),
      ).toBeVisible();
    } finally {
      instructor.close();
    }
  });
});
