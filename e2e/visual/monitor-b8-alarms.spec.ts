import { expect, test } from "../fixtures/test.js";
import { selectAudioOffGroup, setTemperaturePriority } from "../support/monitor-b8-alarm-menus.js";
import {
  failRunningNibp,
  moveBy,
  openAlarmScreen,
  pressAudioPause,
  startAsystole,
  startFever,
  takeOffElectrode,
  takeOffSamplingLine,
} from "../support/monitor-b8-alarm-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-b8";

/**
 * The times of the alarm baselines, in ms after the instructor command of the scenario. The scenario
 * starts at the session time 33.75 s (`ALARM_AFTER_ON_MS`), so every edge of the screen lies on a
 * multiple of 250 ms after it, and each capture is at an odd multiple of 125 ms from them, or at a
 * time whose nearest edge is further away; the reasons are given with the constants.
 */

/**
 * `T1 high` is active 750 ms after the command: the temperature channel takes a new value at the
 * next half second of the clock (34.5 s), and the box phase of its flash starts then (B8-ALM-091).
 * The box phases of a medium alarm last 800 ms: on from 750 to 1550 ms, off to 2350 ms, on again
 * to 3150 ms.
 *
 * 1000 ms is in the middle of the first box phase between the colon edges at 750 and 1250 ms (250 ms
 * from both) and 550 ms from the end of the phase at 1550 ms.
 */
const MEDIUM_BOX_MS = 1_000;

/** 2000 ms: in the middle of the normal phase between the colon edges at 1750 and 2250 ms, 450 ms from its start at 1550 ms. */
const MEDIUM_NORMAL_MS = 2_000;

/** `Leads off` is active at once (B8-ALM-070); 500 ms is between the colon edges at 250 and 750 ms and 300 ms from the end of the box phase at 800 ms. */
const LEADS_OFF_MS = 500;

/** `Asystole` is active 5000 ms after the rhythm is first seen (B8-ALM-062); its box phases last 250 ms. */
const ASYSTOLE_ACTIVE_MS = 5_000;

/** 125 ms into the first box phase of a high alarm: 125 ms from both of its edges and from the colon edge at 5250 ms. */
const HIGH_BOX_MS = ASYSTOLE_ACTIVE_MS + 125;

/**
 * The pause key is pressed 1000 ms after the command, when `T1 high` has been active for 250 ms.
 * The countdown stays at 2:00 to 2000 ms and shows 1:59 from then to 3000 ms, so the capture at
 * 2500 ms is 500 ms from both of its edges, 150 ms into the second box phase of `T1 high`
 * (2350 ms) and 250 ms from the colon edges at 2250 and 2750 ms.
 */
const PAUSE_PRESS_MS = 1_000;
const PAUSED_MS = 2_500;

/**
 * The breakthrough comes 5000 ms after the rhythm is first seen, which is 6000 ms after the
 * command; 125 ms later the box phase of `Asystole` is at its middle. The countdown changes to 1:55
 * at 6000 ms, so the capture is 125 ms after that edge and 125 ms before the colon edge at 6250 ms;
 * the box phase of `T1 high` runs from 5550 to 6350 ms.
 */
const BREAKTHROUGH_MS = PAUSE_PRESS_MS + ASYSTOLE_ACTIVE_MS + 125;

/**
 * The cooling of the patient comes at 2250 ms, when `T1 high` at high priority is in its box phase;
 * the channel takes the new value at the next half second and the alarm latches (B8-ALM-144). The
 * capture at 4375 ms is 125 ms from the colon edges at 4250 and 4500 ms and in the middle of a
 * lit phase of the alarm light (4250 to 4500 ms).
 */
const COOLING_AT_MS = 2_250;
const LATCHED_MS = 4_375;

/**
 * Five boxes: the failure of the NIBP measurement comes 2000 ms after its start, the `Asystole`
 * box phase starts at 5000 ms and `No SpO2 pulse` is on the screen by 7750 ms. The capture at
 * 8125 ms is 125 ms from the edges of the `Asystole` box phase (8000, 8250 ms) and of the colon
 * (8250 ms), and 175 ms after the end of the box phase of `T1 high` (7950 ms).
 */
const NIBP_FAILS_AT_MS = 2_000;
const FIVE_BOXES_MS = 8_125;

test.beforeEach(() => {
  requireVisualContainer();
});

test("B8-ALM-035 B8-ALM-062 B8-ALM-083 B8-ALM-090 B8-ALM-091 B8-ALM-100 monitor-b8-alarm-high-box baseline: Asystole in the first box phase, the red message box in the alarm area, the HR numeric in a red box with black digits, the right alarm light lit red", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await startAsystole(setup);
  await moveBy(setup, HIGH_BOX_MS);
  await expect(device.messageBoxes()).toHaveCount(1);
  await expect(device.messageBoxes().first()).toHaveAttribute("data-kind", "high");
  await expect(device.windowAlarmFill("hr")).toHaveCount(1);
  await expect(device.lamp("alarm_light_right")).toHaveAttribute("data-lit", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "hidden");
  await expectScreenshot(page, "alarm-high-box", PREFIX);
});

test("B8-ALM-034 B8-ALM-083 B8-ALM-090 B8-ALM-091 B8-ALM-101 monitor-b8-alarm-medium-box baseline: T1 high in the box phase, the yellow message box, the temperature numeric in a yellow box, the right alarm light lit yellow", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await startFever(setup);
  await moveBy(setup, MEDIUM_BOX_MS);
  await expect(device.messageBoxes()).toHaveCount(1);
  await expect(device.messageBoxes().first()).toHaveAttribute("data-message", "t1High");
  await expect(device.windowAlarmFill("temp")).toHaveCount(1);
  await expect(device.lamp("alarm_light_right")).toHaveAttribute("data-lit", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "hidden");
  await expectScreenshot(page, "alarm-medium-box", PREFIX);
});

test("B8-ALM-034 B8-ALM-090 B8-ALM-091 B8-ALM-101 monitor-b8-alarm-medium-normal baseline: the same alarm in the normal phase, the message box still yellow, the temperature numeric with its normal look, the right alarm light dark", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await startFever(setup);
  await moveBy(setup, MEDIUM_NORMAL_MS);
  await expect(device.messageBoxes()).toHaveCount(1);
  await expect(device.windowAlarmFill("temp")).toHaveCount(0);
  await expect(device.lamp("alarm_light_right")).toHaveAttribute("data-lit", "false");
  await expect(device.timeText()).toHaveAttribute("data-colon", "hidden");
  await expectScreenshot(page, "alarm-medium-normal", PREFIX);
});

test("B8-ALM-070 B8-ALM-076 B8-ALM-083 B8-ALM-095 monitor-b8-alarm-technical baseline: Leads off in a yellow box without a window box, RA lead off in the ECG field, the right alarm light lit yellow", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await takeOffElectrode(setup);
  await moveBy(setup, LEADS_OFF_MS);
  await expect(device.messageBoxes()).toHaveCount(1);
  await expect(device.messageBoxes().first()).toHaveAttribute("data-message", "leadsOff");
  await expect(device.windowAlarmFill("hr")).toHaveCount(0);
  await expect(device.lamp("alarm_light_right")).toHaveAttribute("data-lit", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "alarm-technical", PREFIX);
});

test("B8-ALM-080 B8-ALM-081 B8-ALM-072 B8-ALM-073 B8-ALM-078 B8-ALM-083 monitor-b8-alarm-five-boxes baseline: Asystole red, T1 high, No SpO2 pulse and Check sample line yellow, NIBP air leakage cyan, left to right in that order, the HR numeric in its box phase", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl, { nibp: true });
  const { device } = setup;
  await startAsystole(setup);
  await startFever(setup);
  await takeOffSamplingLine(setup);
  await device.touchElement(device.menuKey("nibpStart"));
  await moveBy(setup, NIBP_FAILS_AT_MS);
  await failRunningNibp(setup, "airLeak");
  await moveBy(setup, FIVE_BOXES_MS - NIBP_FAILS_AT_MS);
  await expect(device.messageBoxes()).toHaveCount(5);
  expect(await device.messageIds()).toEqual([
    "asystole",
    "t1High",
    "noSpo2Pulse",
    "checkSampleLine",
    "nibpAirLeakageAlarm",
  ]);
  await expect(device.windowAlarmFill("hr")).toHaveCount(1);
  await expect(device.windowAlarmFill("temp")).toHaveCount(0);
  await expect(device.timeText()).toHaveAttribute("data-colon", "hidden");
  await expectScreenshot(page, "alarm-five-boxes", PREFIX);
});

test("B8-ALM-120 B8-ALM-121 B8-ALM-131 B8-ALM-102 monitor-b8-alarm-paused baseline: the audio pause 1.5 s after the key, the red bell with a cross and 1:59 in the icon slot, the message gone from the alarm area, the temperature numeric still in its yellow box, the left alarm light blue and the pause key yellow", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await startFever(setup);
  await moveBy(setup, PAUSE_PRESS_MS);
  await expect(device.messageBoxes()).toHaveCount(1);
  await pressAudioPause(device);
  await moveBy(setup, PAUSED_MS - PAUSE_PRESS_MS);
  await expect(device.audioIcon()).toHaveAttribute("data-icon", "paused");
  await expect(device.audioCountdown()).toHaveText("1:59");
  await expect(device.messageBoxes()).toHaveCount(0);
  await expect(device.windowAlarmFill("temp")).toHaveCount(1);
  await expect(device.lamp("alarm_light_left")).toHaveAttribute("data-lit", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "alarm-paused", PREFIX);
});

test("B8-ALM-130 B8-ALM-140 B8-ALM-141 B8-ALM-131 monitor-b8-alarm-breakthrough baseline: Asystole 5 s after the pause started, breaking through it as a red message box and a red HR numeric box with the countdown at 1:55, the temperature numeric in its box phase without a message", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await startFever(setup);
  await moveBy(setup, PAUSE_PRESS_MS);
  await pressAudioPause(device);
  await startAsystole(setup);
  await moveBy(setup, BREAKTHROUGH_MS - PAUSE_PRESS_MS);
  await expect(device.audioCountdown()).toHaveText("1:55");
  await expect(device.messageBoxes()).toHaveCount(1);
  await expect(device.messageBoxes().first()).toHaveAttribute("data-message", "asystole");
  await expect(device.windowAlarmFill("hr")).toHaveCount(1);
  await expect(device.windowAlarmFill("temp")).toHaveCount(1);
  await expect(device.timeText()).toHaveAttribute("data-colon", "hidden");
  await expectScreenshot(page, "alarm-breakthrough", PREFIX);
});

test("B8-ALM-144 B8-ALM-094 B8-ALM-100 B8-ALM-168 monitor-b8-alarm-latched baseline: T1 high at high priority whose condition has ended, latched: the red message box stays, the temperature numeric is back to its normal look, the right alarm light flashing red, the focus outline on the patient box after the menu closed (B8-SCR-089) and the sweeps restarted from the left edge by the closing (B8-SCR-033)", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await setTemperaturePriority(device, "High");
  await startFever(setup);
  await moveBy(setup, COOLING_AT_MS);
  await setup.instructor.command({
    type: "setVitals",
    vitals: { temperatureC: 37 },
    transitionMs: 0,
  });
  await moveBy(setup, LATCHED_MS - COOLING_AT_MS);
  await expect(device.messageBoxes()).toHaveCount(1);
  await expect(device.messageBoxes().first()).toHaveAttribute("data-kind", "high");
  await expect(device.windowAlarmFill("temp")).toHaveCount(0);
  await expect(device.lamp("alarm_light_right")).toHaveAttribute("data-lit", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  await expectScreenshot(page, "alarm-latched", PREFIX);
});

test("B8-ALM-150 B8-ALM-151 B8-ALM-152 B8-ALM-153 B8-ALM-089 B8-ALM-102 monitor-b8-alarm-audio-off baseline: ECG Audio Off selected, the red crossed bell with ECG under it in the icon slot, the left alarm light blue, Asystole shown in its box phase with its box, message and light as without the group, the focus outline on the patient box after the menu closed (B8-SCR-089) and the sweeps restarted from the left edge by the closing (B8-SCR-033)", async ({
  page,
  serverControl,
}) => {
  const setup = await openAlarmScreen(page, serverControl);
  const { device } = setup;
  await selectAudioOffGroup(device, "ecg");
  await startAsystole(setup);
  await moveBy(setup, HIGH_BOX_MS);
  await expect(device.audioIcon()).toHaveAttribute("data-icon", "off");
  await expect(device.audioOffGroup()).toHaveText("ECG");
  await expect(device.messageBoxes()).toHaveCount(1);
  await expect(device.windowAlarmFill("hr")).toHaveCount(1);
  await expect(device.lamp("alarm_light_left")).toHaveAttribute("data-lit", "true");
  await expect(device.timeText()).toHaveAttribute("data-colon", "hidden");
  await expectScreenshot(page, "alarm-audio-off", PREFIX);
});
