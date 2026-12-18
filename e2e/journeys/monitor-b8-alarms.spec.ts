import { expect, test } from "../fixtures/test.js";
import { activateAllAudible, selectAudioOffGroup } from "../support/monitor-b8-alarm-menus.js";
import {
  moveBy,
  openAlarmScreen,
  pressAudioPause,
  startAsystole,
  takeOffElectrode,
} from "../support/monitor-b8-alarm-steps.js";
import { advanceUntil, startTachycardia } from "../support/monitor-b8-journey-steps.js";

import type { MonitoredScreenSetup } from "../support/monitor-b8-visual.js";

/** The step and the limit of the wait for `Tachy`: the HR shows the new rate after a few beats of 0.5 s. */
const TACHY_STEP_MS = 500;
const TACHY_LIMIT_MS = 12_000;

/** The HR high limit of `alarm-training` and the steps that lift it above the 120 per minute of the patient (B8-SET-042, B8-ALM-181). */
const HR_LIMIT_STEP = 5;
const HR_LIMIT_STEPS_TO_ABOVE_RATE = 5;

/** `Asystole` starts 5 s after its rhythm is first seen (B8-ALM-062). */
const ASYSTOLE_DELAY_MS = 5_000;
const BEFORE_EDGE_MS = 250;

/** The patient of the alarm journeys on `alarm-training`, in sinus rhythm at 80 per minute, with `Tachy` active once the tachycardia is seen. */
async function tachyActive(
  page: Parameters<typeof openAlarmScreen>[0],
  serverControl: Parameters<typeof openAlarmScreen>[1],
): Promise<MonitoredScreenSetup> {
  const setup = await openAlarmScreen(page, serverControl, { profile: "alarm-training" });
  await expect(setup.device.messageBoxes()).toHaveCount(0);
  await startTachycardia(setup);
  await advanceUntil(
    setup,
    async () => (await setup.device.messageIds()).includes("tachy"),
    TACHY_STEP_MS,
    TACHY_LIMIT_MS,
  );
  return setup;
}

test.describe("MonitorB8 alarm journeys", () => {
  test("B8-ALM-020 B8-ALM-083 B8-ALM-106 B8-ALM-160 B8-ALM-165 B8-ALM-181 an HR above the limit after the arming gives Tachy in a yellow box with the yellow pause key, and Alarms Setup raising the HR limit above the rate ends the alarm", async ({
    page,
    serverControl,
  }) => {
    const setup = await tachyActive(page, serverControl);
    const { device } = setup;
    expect(await device.messageIds()).toEqual(["tachy"]);
    await expect(device.messageBoxes().first()).toHaveAttribute("data-kind", "medium");
    await expect(device.menuKey("audioPause")).toHaveAttribute("data-fill", "audioKeyAlarm");
    await expect(device.window("hr").getByTestId("limit-high")).toHaveText("100");

    // The bar `HR ECG` of `Alarm Limits` opens the ECG menu at its tab `HR/PR Alarms` (B8-ALM-165).
    await device.touchElement(device.menuKey("alarmsSetup"));
    await expect(device.panel()).toHaveAttribute("data-menu", "alarmsSetup");
    await device.touchElement(device.panelControl("bar.hr"));
    await expect(device.panel()).toHaveAttribute("data-menu", "ecg");
    await expect(device.panelTab("hrPrAlarms")).toHaveAttribute("data-selected", "true");
    const up = device.panelControl("hr.high").getByTestId("spinner-up");
    for (let step = 0; step < HR_LIMIT_STEPS_TO_ABOVE_RATE; step += 1) {
      await device.touchElement(up);
    }
    await expect(device.window("hr").getByTestId("limit-high")).toHaveText(
      String(100 + HR_LIMIT_STEP * HR_LIMIT_STEPS_TO_ABOVE_RATE),
    );
    await expect(device.messageBoxes()).toHaveCount(0);
    await expect(device.menuKey("audioPause")).not.toHaveAttribute("data-fill", "audioKeyAlarm");
  });

  test("B8-ALM-120 B8-ALM-121 B8-ALM-131 B8-ALM-141 B8-ALM-062 the pause key shows 2:00, removes the message and keeps the window box, and Asystole during the pause breaks through 5 s after its rhythm", async ({
    page,
    serverControl,
  }) => {
    const setup = await tachyActive(page, serverControl);
    const { device } = setup;
    await pressAudioPause(device);
    await expect(device.audioIcon()).toHaveAttribute("data-icon", "paused");
    await expect(device.audioCountdown()).toHaveText("2:00");
    await expect(device.messageBoxes()).toHaveCount(0);
    await expect(device.lamp("alarm_light_left")).toHaveAttribute("data-lit", "true");
    await advanceUntil(
      setup,
      async () => (await device.windowAlarmFill("hr").count()) === 1,
      BEFORE_EDGE_MS,
      TACHY_LIMIT_MS,
    );

    await startAsystole(setup);
    await moveBy(setup, ASYSTOLE_DELAY_MS - BEFORE_EDGE_MS);
    expect(await device.messageIds()).toEqual([]);
    await moveBy(setup, BEFORE_EDGE_MS);
    expect(await device.messageIds()).toEqual(["asystole"]);
    await expect(device.messageBoxes().first()).toHaveAttribute("data-kind", "high");
    await expect(device.audioIcon()).toHaveAttribute("data-icon", "paused");
    await expect(device.lamp("alarm_light_right")).toHaveAttribute("data-lit", "true");
  });

  test("B8-ALM-070 B8-ALM-123 B8-ALM-076 Leads off is deactivated by the pause key: its message and light are gone while the cable stays off", async ({
    page,
    serverControl,
  }) => {
    const setup = await openAlarmScreen(page, serverControl, { profile: "alarm-training" });
    const { device } = setup;
    await takeOffElectrode(setup);
    await advanceUntil(
      setup,
      async () => (await device.messageIds()).includes("leadsOff"),
      BEFORE_EDGE_MS,
      TACHY_LIMIT_MS,
    );
    await expect(device.messageBoxes().first()).toHaveAttribute("data-kind", "medium");
    await pressAudioPause(device);
    await expect(device.messageBoxes()).toHaveCount(0);
    await expect(device.lamp("alarm_light_right")).toHaveAttribute("data-lit", "false");
    await moveBy(setup, ASYSTOLE_DELAY_MS);
    await expect(device.messageBoxes()).toHaveCount(0);
  });

  test("B8-ALM-150 B8-ALM-153 B8-ALM-089 B8-ALM-133 B8-ALM-102 ECG Audio Off shows ECG in the icon slot with the left alarm light blue, and Activate All Audible Alarms takes both away", async ({
    page,
    serverControl,
  }) => {
    const setup = await openAlarmScreen(page, serverControl, { profile: "alarm-training" });
    const { device } = setup;
    await expect(device.audioIcon()).toHaveCount(0);
    await selectAudioOffGroup(device, "ecg");
    await expect(device.audioIcon()).toHaveAttribute("data-icon", "off");
    await expect(device.audioOffGroup()).toHaveText("ECG");
    await expect(device.lamp("alarm_light_left")).toHaveAttribute("data-lit", "true");

    await activateAllAudible(device);
    await expect(device.audioIcon()).toHaveCount(0);
    await expect(device.audioOffGroup()).toHaveCount(0);
    await expect(device.lamp("alarm_light_left")).toHaveAttribute("data-lit", "false");
  });
});
