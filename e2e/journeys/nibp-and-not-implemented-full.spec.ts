import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { NibpGroupPage } from "../pages/nibp-group.page.js";
import { PairedMonitorL15Page } from "../pages/paired-monitor-l15.page.js";
import { expectRowsInOrder } from "../support/journey-steps.js";
import {
  NIBP_DIASTOLIC_MMHG,
  NIBP_MAP_MMHG,
  NIBP_SYSTOLIC_MMHG,
  runMeasurementUntilLogged,
  startNibpScene,
} from "../support/nibp-steps.js";

import type { ControlName } from "../pages/monitor-l15.page.js";

const COMPACT = { width: 1180, height: 820 } as const;

/** Detents of the speed dial from no outline to the NIBP area, to its `Interval` row and down to `5 min` (L15-SCR-050, L15-NBP-005). */
const NIBP_AREA_DETENTS = 9;
const NIBP_INTERVAL_ROW_DETENTS = 1;
const NIBP_INTERVAL_5_MIN_DETENTS = 5;

/** The interval the menu sets, in page milliseconds. */
const INTERVAL_MS = 300_000;

/** The rows of the `Options` menu in dial order: `Patient`, then `Pacing...` (L15-OPT-008). */
const OPTIONS_PACING_DETENTS = 1;

/** The keys of the backlog features, which open the panel (TRANSMIT opens the Transmit menu, L15-REP-020). */
const PANEL_KEYS: readonly ControlName[] = ["EVENT", "EVENT SUMMARY", "PRINT"];

test.describe("journey NIBP and the Not Implemented panel", () => {
  test("L15-NBP-005 L15-NBP-006 L15-OPT-008 NX-01 NX-03 interval 5 min, a measurement, an armed air leak on the next one, values again; the backlog keys show Not Implemented and TRANSMIT opens the Transmit menu", async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(240_000);
    const { instructor } = session;
    await instructor.command({ type: "startRun" });
    const devicePage = await page.context().newPage();
    await pinDeviceClient(devicePage);
    const device = new PairedMonitorL15Page(devicePage, serverControl);
    await device.open(session.sessionCode);
    await startNibpScene(device, instructor);
    await expect.poll(() => instructor.deviceInstanceId()).toBeDefined();

    // Interval 5 min from the NIBP menu.
    await device.turnDial(NIBP_AREA_DETENTS);
    await device.pressDial();
    await device.turnDial(NIBP_INTERVAL_ROW_DETENTS);
    await device.pressDial();
    await device.turnDial(NIBP_INTERVAL_5_MIN_DETENTS);
    await expect(device.dropDown()).toContainText("5 min");
    await device.pressDial();
    await device.press("HOME SCREEN");
    await expect(device.menuPanel()).toBeHidden();
    await expect(device.area("nibp")).toContainText("05:00");

    // A measurement with values.
    await device.press("NIBP");
    await runMeasurementUntilLogged(device, instructor, "nibpMeasured", 1);
    expect(instructor.eventsOfType("nibpMeasured")[0]?.payload).toMatchObject({
      systolic: NIBP_SYSTOLIC_MMHG,
      diastolic: NIBP_DIASTOLIC_MMHG,
      mean: NIBP_MAP_MMHG,
    });
    await expect(device.area("nibp")).toContainText(String(NIBP_SYSTOLIC_MMHG));

    // The instructor arms an air leak for the next one.
    await page.setViewportSize(COMPACT);
    await new ControlPanelPage(page).open(session.sessionId, session.instructorToken);
    const nibp = new NibpGroupPage(page);
    await nibp.open();
    await nibp.armSelect().selectOption({ label: "Air leak" });
    await expect.poll(() => instructor.eventsOfType("setNextNibpFailure")).toHaveLength(1);
    await expect(nibp.armSelect()).toHaveValue("airLeak");

    // The interval runs out: the next measurement fails with the armed air leak.
    await device.jump(INTERVAL_MS);
    await runMeasurementUntilLogged(device, instructor, "nibpFailed", 1);
    expect(instructor.eventsOfType("nibpFailed")[0]?.payload.kind).toBe("airLeak");
    await expect(device.messageArea()).toContainText("NIBP Air Leak");
    await expect(nibp.armSelect()).toHaveValue("none");
    await nibp.close();

    // The interval runs out again: values.
    await device.jump(INTERVAL_MS);
    await runMeasurementUntilLogged(device, instructor, "nibpMeasured", 2);
    await expect(device.area("nibp")).toContainText(String(NIBP_SYSTOLIC_MMHG));

    // The Debriefing chronology shows the NIBP rows.
    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    await expectRowsInOrder(debriefing, [
      "NIBP 128/82 (97)",
      "Next NIBP fails: Air leak",
      "NIBP failed: Air leak",
      "NIBP 128/82 (97)",
    ]);

    // EVENT, EVENT SUMMARY and PRINT, and Options / Pacing..., each open the Not Implemented panel; TRANSMIT opens the Transmit menu.
    for (const key of PANEL_KEYS) {
      await device.press(key);
      await expect(device.menuPanel(), key).toContainText("Not Implemented");
      await device.press("HOME SCREEN");
      await expect(device.menuPanel(), key).toBeHidden();
    }
    await device.press("TRANSMIT");
    await expect(device.menuPanel()).toContainText("Transmit");
    await expect(device.menuPanel()).not.toContainText("Not Implemented");
    await device.press("HOME SCREEN");
    await expect(device.menuPanel()).toBeHidden();
    await device.press("OPTIONS");
    await expect(device.menuPanel()).toContainText("Pacing");
    await device.turnDial(OPTIONS_PACING_DETENTS);
    await device.pressDial();
    await expect(device.menuPanel()).toContainText("Not Implemented");
    await device.press("HOME SCREEN");
    await expect(device.menuPanel()).toBeHidden();
  });
});
