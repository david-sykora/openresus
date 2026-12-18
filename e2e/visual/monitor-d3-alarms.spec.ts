import { expect, test } from "../fixtures/test.js";
import {
  CAPTURE_MS,
  HIGH_LIT_AFTER_MS,
  MEDIUM_DARK_AFTER_MS,
  MEDIUM_LIT_AFTER_MS,
  closeMenu,
  lowerHrHigh,
  openAlarmTable,
  passMs,
  setHrLevelHigh,
  startMsFor,
} from "../support/monitor-d3-alarm-steps.js";
import { setD3Battery } from "../support/monitor-d3-steps.js";
import { openMonitored } from "../support/monitor-d3-visual.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { D3ProfilePatch } from "../support/monitor-d3-steps.js";
import type { MonitoredD3 } from "../support/monitor-d3-visual.js";
import type { Page } from "@playwright/test";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-d3";

test.beforeEach(() => {
  requireVisualContainer();
});

type ServerControl = MonitoredD3["serverControl"];

/** What a scene changes: the probe and the line on the patient, a custom profile. */
interface SceneOptions {
  readonly sensors: boolean;
  readonly profile?: string | D3ProfilePatch;
}

/** The scene: `als-training`, Monitor mode, the cable and the pads, the probe and the line, running to `ms` after the turn. */
async function sceneAt(
  page: Page,
  serverControl: ServerControl,
  ms: number,
  options: SceneOptions = { sensors: true },
): Promise<MonitoredD3> {
  return openMonitored(page, serverControl, options.profile ?? "als-training", "Monitor", ms, {
    sensors: options.sensors,
  });
}

/** The HR high limit goes to 74 at `ms` after the turn: HR Too High starts in that frame; the menu closes and `afterMs` pass. */
async function medium(
  scene: MonitoredD3,
  afterMs: number,
  extra?: (scene: MonitoredD3) => Promise<void>,
): Promise<void> {
  await openAlarmTable(scene.device);
  await lowerHrHigh(scene.device);
  await closeMenu(scene.device);
  await extra?.(scene);
  await passMs(scene.device, scene.serverControl, afterMs);
  await expect(scene.device.heartRate()).toHaveCount(afterMs === MEDIUM_DARK_AFTER_MS ? 0 : 1);
  await expect(scene.device.part("block-ecgBlock").getByTestId("heart")).toHaveCount(0);
}

test("D3-ALM-090 D3-ALM-093 D3-ALM-105 D3-ALM-110 D3-ALM-111 D3-ALM-120 monitor-d3-alarms-medium-lit baseline: HR Too High, a yellow box with ** HR Too High, the HR and the high limit drawn 300 ms into their flash, the medium lamp yellow 300 ms into its 800 ms phase", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, startMsFor(MEDIUM_LIT_AFTER_MS));
  await medium(scene, MEDIUM_LIT_AFTER_MS);
  await expect(scene.device.part("phys-alarm-text")).toHaveText("** HR Too High");
  await expect(scene.device.lamp("alarmLamp")).toHaveAttribute("data-colour", "yellow");
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarms-medium-lit", PREFIX);
});

test("D3-ALM-105 D3-ALM-111 D3-SCR-044 monitor-d3-alarms-medium-dark baseline: the same alarm 650 ms into the flash: the HR and the high limit not drawn, the low limit and the rest steady, the lamp still lit", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, startMsFor(MEDIUM_DARK_AFTER_MS));
  await medium(scene, MEDIUM_DARK_AFTER_MS);
  await expect(scene.device.part("block-ecgBlock").getByTestId("limit-high")).toHaveCount(0);
  await expect(scene.device.part("block-ecgBlock").getByTestId("limit-low")).toHaveCount(1);
  await expect(scene.device.lamp("alarmLamp")).toHaveAttribute("data-colour", "yellow");
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarms-medium-dark", PREFIX);
});

test("D3-ALM-090 D3-ALM-093 D3-ALM-110 D3-ALM-111 monitor-d3-alarms-high-lit baseline: the HR row at level High: a red box with *** HR Too High, the lamp red 125 ms into its 250 ms phase", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, startMsFor(HIGH_LIT_AFTER_MS));
  await openAlarmTable(scene.device);
  await setHrLevelHigh(scene.device);
  await scene.device.turnKnob(2);
  await scene.device.pressKnob();
  await scene.device.turnKnob(-46);
  await scene.device.pressKnob();
  await closeMenu(scene.device);
  await passMs(scene.device, scene.serverControl, HIGH_LIT_AFTER_MS);
  await expect(scene.device.part("phys-alarm-text")).toHaveText("*** HR Too High");
  await expect(scene.device.lamp("alarmLamp")).toHaveAttribute("data-colour", "red");
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarms-high-lit", PREFIX);
});

test("D3-ALM-090 D3-ALM-093 D3-ALM-110 monitor-d3-alarms-low-technical baseline: no probe and no line: SpO2 Sensor Off in the light blue technical box, nothing flashes, the lamp steady yellow", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, CAPTURE_MS, { sensors: false });
  await expect(scene.device.part("tech-alarm-text")).toHaveText("SpO2 Sensor Off");
  await expect(scene.device.lamp("alarmLamp")).toHaveAttribute("data-colour", "yellow");
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarms-low-technical", PREFIX);
});

test("D3-ALM-090 D3-ALM-094 monitor-d3-alarms-both-areas baseline: a physiological message and a technical message at once, HR Too High and SpO2 Sensor Off", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, startMsFor(MEDIUM_LIT_AFTER_MS), {
    sensors: false,
  });
  await medium(scene, MEDIUM_LIT_AFTER_MS);
  await expect(scene.device.part("phys-alarm-text")).toHaveText("** HR Too High");
  await expect(scene.device.part("tech-alarm-text")).toHaveText("SpO2 Sensor Off");
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarms-both-areas", PREFIX);
});

test("D3-ALM-095 D3-ALM-101 D3-ALM-161 monitor-d3-alarms-reset baseline: Alarm Reset after the alarm: √ ** HR Too High, the reset symbol, the numeric still flashing, the lamp still on", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, startMsFor(MEDIUM_LIT_AFTER_MS));
  await medium(scene, MEDIUM_LIT_AFTER_MS, async ({ device }) => {
    await device.pressKey("Soft key 3");
  });
  await expect(scene.device.part("phys-alarm-text")).toHaveText("√ ** HR Too High");
  await expect(scene.device.part("alarm-status-symbol")).toHaveAttribute(
    "data-symbol",
    "alarmReset",
  );
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarms-reset", PREFIX);
});

test("D3-ALM-094 D3-ALM-145 monitor-d3-alarms-prompt baseline: Alarm Reset with SpO2 Sensor Off: the cleared class B alarm is its text in white without a box, no lamp", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, CAPTURE_MS, { sensors: false });
  await scene.device.pressKey("Soft key 3");
  await expect(scene.device.part("tech-alarm-area")).toHaveAttribute("data-look", "plain");
  await expect(scene.device.lamp("alarmLamp")).toHaveAttribute("data-lit", "false");
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarms-prompt", PREFIX);
});

test("D3-ALM-096 D3-ALM-170 monitor-d3-alarms-latched baseline: alarms.latching Yes, the HR back inside the limits: ** HR Too High with the time of its trigger, no flashing, the lamp still on", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, startMsFor(MEDIUM_LIT_AFTER_MS), {
    sensors: true,
    profile: { alarms: { latching: true } },
  });
  await openAlarmTable(scene.device);
  await lowerHrHigh(scene.device);
  await scene.device.pressKnob();
  await scene.device.turnKnob(46);
  await scene.device.pressKnob();
  await closeMenu(scene.device);
  await passMs(scene.device, scene.serverControl, MEDIUM_LIT_AFTER_MS);
  await expect(scene.device.part("phys-alarm-text")).toHaveText(
    /^\*\* HR Too High \d\d:\d\d:\d\d$/u,
  );
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarms-latched", PREFIX);
});

test("D3-ALM-097 D3-ALM-100 D3-ALM-113 D3-CTL-074 AP17 monitor-d3-alarms-paused baseline: the Alarm Pause key during the alarm: Alarm Pause 2 min at x 272 without a box, the pause symbol, the red key cap", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, startMsFor(MEDIUM_LIT_AFTER_MS));
  await medium(scene, MEDIUM_LIT_AFTER_MS, async ({ device }) => {
    await device.pressKey("Alarm Pause");
  });
  await expect(scene.device.part("phys-alarm-text")).toHaveText("Alarm Pause 2 min");
  await expect(scene.device.keyLight("alarmPause").locator("rect")).toHaveAttribute(
    "data-lit",
    "true",
  );
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarms-paused", PREFIX);
});

test("D3-ALM-101 D3-ALM-153 monitor-d3-alarms-audio-off baseline: Alm Volume 0 with audio off enabled: the audio off symbol, the messages and the lamp as in normal", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, CAPTURE_MS, {
    sensors: false,
    profile: { alarms: { audioOff: "enabled" } },
  });
  await scene.device.pressKey("Menu");
  await scene.device.pressKnob();
  await scene.device.pressKnob();
  await scene.device.turnKnob(-5);
  await scene.device.pressKnob();
  await closeMenu(scene.device);
  await expect(scene.device.part("alarm-status-symbol")).toHaveAttribute("data-symbol", "audioOff");
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarms-audio-off", PREFIX);
});

/** The capture time of the baselines of an alarm that starts at the end of the lamp test (4.0 s): 36.625 s later, so a capture is 125 ms into a 250 ms lamp phase and 105 ms and 175 ms from the edges of the hearts. */
const SPECIAL_CAPTURE_MS = 40_625;

test("D3-ALM-076 D3-ALM-110 D3-ALM-126 monitor-d3-alarms-special baseline: Low Battery, a special alarm in the red technical box with the red lamp 125 ms into its lit phase", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    { simulation: { mains: false } },
    "Monitor",
    SPECIAL_CAPTURE_MS,
    { sensors: true },
    async (instructor) => {
      await setD3Battery(instructor, 8);
    },
  );
  await expect(device.part("tech-alarm-text")).toHaveText("Low Battery");
  await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "red");
  await device.unlockAudio();
  await expectScreenshot(page, "alarms-special", PREFIX);
});

test("D3-ALM-099 D3-ALM-138 monitor-d3-alarms-aed baseline: AED mode with Low Battery: the physiological area empty, no status symbol, the technical alarm in its red box", async ({
  page,
  serverControl,
}) => {
  const { device } = await openMonitored(
    page,
    serverControl,
    { simulation: { mains: false } },
    "AED",
    SPECIAL_CAPTURE_MS,
    { pads: true },
    async (instructor) => {
      await setD3Battery(instructor, 8);
    },
  );
  await expect(device.part("tech-alarm-text")).toHaveText("Low Battery");
  await expect(device.part("phys-alarm-area")).toHaveCount(0);
  await device.unlockAudio();
  await expectScreenshot(page, "alarms-aed", PREFIX);
});

test("D3-ALM-093 D3-SCR-087 monitor-d3-alarms-high-contrast baseline: the alarm in high contrast: the box, its text and the status keep their colours, the limits and numerics in the palette", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, startMsFor(MEDIUM_LIT_AFTER_MS), {
    sensors: true,
    profile: { display: { highContrast: true } },
  });
  await medium(scene, MEDIUM_LIT_AFTER_MS);
  await expect(scene.device.screen()).toHaveAttribute("data-palette", "highContrast");
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarms-high-contrast", PREFIX);
});

test("D3-ALM-180 D3-SCR-068 D3-SCR-069 OQ-2478 monitor-d3-alarm-setup baseline: Alarm Setup in two columns of three rows, Alm Volume 2 focused, the lead-off levels Low, Previous Menu and Exit", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, CAPTURE_MS, { sensors: true });
  await scene.device.pressKey("Menu");
  await scene.device.pressKnob();
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarm-setup", PREFIX);
});

test("D3-ALM-185 D3-ALM-186 D3-ALM-188 D3-ALM-217 D3-ALM-218 OQ-2479 OQ-2490 monitor-d3-alarm-table baseline: Para. Alarm from Alarm Setup, page 1: plain centred cells, the focus bar on the HR row, the one Prev/Next button, Auto Limits, Defaults, Previous Menu and Exit", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, CAPTURE_MS, { sensors: true });
  await openAlarmTable(scene.device);
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarm-table", PREFIX);
});

test("D3-ALM-186 D3-ALM-193 D3-ALM-217 OQ-2222 OQ-2479 monitor-d3-alarm-table-desat baseline: Para. Alarm from SpO2 Setup: the SpO2 and Desat rows, the Desat switch and level greyed, --- in its High", async ({
  page,
  serverControl,
}) => {
  const scene = await sceneAt(page, serverControl, CAPTURE_MS, { sensors: true });
  await scene.device.turnKnob(6);
  await scene.device.pressKnob();
  await scene.device.turnKnob(1);
  await scene.device.pressKnob();
  await scene.device.unlockAudio();
  await expectScreenshot(page, "alarm-table-desat", PREFIX);
});
