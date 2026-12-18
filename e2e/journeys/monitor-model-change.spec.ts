import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { MonitorC3Page } from "../pages/monitor-c3.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { openDevicesTab, startSession } from "../support/monitor-c3-journey-steps.js";
import { joinedDeviceId } from "../support/nibp-steps.js";

/** The empty state of the panel "Monitor" while no monitor has joined (MP-12), in English. */
const NO_MONITOR_TEXT = "No monitor is connected yet.";

/** The rhythm the patient has all through the journey. */
const VF = RhythmIdSchema.parse("vf");

/** Page time between two device actions of the same type: the session logs one action per type for each session time. */
const SETTLE_MS = 100;

/** Detents of the jog dial in the sync menu from `Auto Sync.` up to `Sync.` (counter-clockwise, C3-SYN-003). */
const DETENTS_TO_SYNC = -1;

test.describe("monitors of different models in one run", () => {
  test("CC-14 PV-04 MP-12 a MonitorL15 runs and is removed, a MonitorC3 joins, and the run record names both models without a reload", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl);
    await started.instructor.command({ type: "setRhythm", rhythmId: VF });
    const devices = await openDevicesTab(page, started);
    // No monitor has joined: the list says so and shows no placeholder of a model (MP-12).
    await expect(page.getByText(NO_MONITOR_TEXT)).toBeVisible();

    // MonitorL15 joins, switches on and turns SYNC on: a device-state row of the first model.
    const l15Page = await page.context().newPage();
    await pinDeviceClient(l15Page);
    const l15 = new MonitorL15Page(l15Page);
    await l15.open(started.created.sessionCode);
    await l15.boot();
    await expect.poll(() => started.instructor.deviceInstanceId()).toBeDefined();
    await l15.advance(SETTLE_MS);
    await l15.press("SYNC");
    await expect.poll(() => started.instructor.eventsOfType("syncChanged")).toHaveLength(1);
    await expect(devices.row(/^MonitorL15/u)).toBeVisible();
    await expect(devices.pendingSlot("MonitorL15")).toHaveCount(0);

    // The instructor removes it; the row goes. The session has no model of its own to change (ADR 0028).
    await started.instructor.command({
      type: "removeDevice",
      deviceInstanceId: joinedDeviceId(started.instructor),
    });
    await expect(devices.row(/^MonitorL15/u)).toHaveCount(0);
    await expect(page.getByText(NO_MONITOR_TEXT)).toBeVisible();

    // MonitorC3 joins through its link, enters manual mode and chooses the Sync mode.
    const c3Page = await page.context().newPage();
    await pinDeviceClient(c3Page);
    const c3 = new MonitorC3Page(c3Page);
    await c3.open(started.created.sessionCode);
    await c3.bootInManual();
    await expect
      .poll(() => started.instructor.eventsOfType("syncChanged").map((entry) => entry.payload))
      .toMatchObject([{ on: true }, { on: true, mode: "autoSync" }]);
    await c3.advance(SETTLE_MS);
    await c3.press("Softkey 2");
    await c3.turnDial(DETENTS_TO_SYNC);
    await c3.pressDial();
    await expect
      .poll(() => started.instructor.eventsOfType("syncChanged").at(-1)?.payload)
      .toMatchObject({ on: true, mode: "sync" });

    // The model change resets the device, never the patient.
    expect(started.instructor.snapshot()?.rhythm.id).toBe("vf");

    // The same control-panel page, no reload: rows of both models, with the model after the text.
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    await expect(debriefing.entry("Sync on · MonitorL15").first()).toBeVisible();
    await expect(debriefing.entry("Auto Sync on · MonitorC3")).toBeVisible();
    await expect(debriefing.entry(/(?<!Auto )Sync on · MonitorC3/u)).toBeVisible();
  });
});
