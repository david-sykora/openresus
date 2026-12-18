import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { advanceUntil } from "../support/monitor-d3-alarm-steps.js";
import { advanceInSteps, advanceTogether } from "../support/monitor-d3-steps.js";
import { openMonitored } from "../support/monitor-d3-visual.js";

import type { InstructorConnection } from "../support/instructor-connection.js";
import type { MonitoredD3 } from "../support/monitor-d3-visual.js";
import type { Page } from "@playwright/test";

/** The sinus rate above the HR high limit of `als-training` (120 for the adult category, D3-SET-200). */
const FAST_RATE_BPM = 130;

/** The time after the turn at which the ECG relearn has ended and the HR is shown (D3-ECG-052): 17 s, with the rest of the start-up. */
const RELEARNED_MS = 20_000;

/** The longest wait for an alarm message to appear: 30 s of the clocks. */
const ALARM_WAIT_MS = 30_000;

/** The sweeps are drawn in steps of 0.4 s, as on a running device. */
const STEP_MS = 400;

/** The asystole delay of the profile in force: 5 s (`ecg.asystoleDelayS`, D3-ECG-064). */
const ASYSTOLE_DELAY_MS = 5000;

/** The instructor puts a sinus tachycardia of a rate on the patient. */
async function setRate(instructor: InstructorConnection, rateBpm: number): Promise<void> {
  await instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("sinus-tachycardia"),
    rateBpm,
  });
}

/** `als-training` in Monitor mode with the cable, the pads, the probe and the line, and a fast sinus rhythm, run until the HR shows. */
async function fastPatient(
  page: Page,
  serverControl: MonitoredD3["serverControl"],
  pads = false,
): Promise<MonitoredD3> {
  return openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    RELEARNED_MS,
    { sensors: true, pads },
    (instructor) => setRate(instructor, FAST_RATE_BPM),
  );
}

/** Runs the clocks until the physiological alarm area shows a text. */
async function untilPhysText(scene: MonitoredD3, text: string): Promise<void> {
  await advanceUntil(
    scene.device,
    scene.serverControl,
    async () => {
      const shown = scene.device.part("phys-alarm-text");
      return (await shown.count()) > 0 && (await shown.first().textContent()) === text;
    },
    ALARM_WAIT_MS,
  );
}

test.describe("MonitorD3 alarm journeys", () => {
  test("D3-ALM-090 D3-ALM-093 D3-ALM-110 D3-ALM-111 D3-ALM-007 an HR above the high limit gives ** HR Too High in a yellow box with the yellow lamp; Alarm Reset gives the check mark and the reset symbol; the Alarm Pause key gives Alarm Pause 2 min, the pause symbol and the red key", async ({
    page,
    serverControl,
  }) => {
    const scene = await fastPatient(page, serverControl);
    const { device } = scene;
    await untilPhysText(scene, "** HR Too High");
    await expect(device.part("phys-alarm-area")).toHaveAttribute("data-look", "box");
    await expect(device.part("phys-alarm-area")).toHaveAttribute("data-level", "medium");
    await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "yellow");
    await expect(device.softLabel(3)).toHaveText("Alarm Reset");

    await device.pressKey("Soft key 3");
    await expect(device.part("phys-alarm-text")).toHaveText("√ ** HR Too High");
    await expect(device.part("alarm-status-symbol")).toHaveAttribute("data-symbol", "alarmReset");

    await device.pressKey("Alarm Pause");
    await expect(device.part("phys-alarm-text")).toHaveText("Alarm Pause 2 min");
    await expect(device.part("alarm-status-symbol")).toHaveAttribute("data-symbol", "alarmPause");
    await expect(device.keyLight("alarmPause").locator("[data-lit]")).toHaveAttribute(
      "data-lit",
      "true",
    );
  });

  test("D3-ALM-007 D3-ALM-190 D3-ALM-192 Para. Alarm from the ECG menu: raising the high limit above the HR ends the alarm", async ({
    page,
    serverControl,
  }) => {
    const scene = await fastPatient(page, serverControl);
    const { device } = scene;
    await untilPhysText(scene, "** HR Too High");
    await device.turnKnob(5);
    await expect(device.cursor()).toHaveAttribute("data-cursor", "ecgBlock");
    await device.pressKnob();
    await expect(device.panel()).toHaveAttribute("data-menu", "ecgSetup");
    await device.turnKnob(1);
    await device.pressKnob();
    await expect(device.panel()).toHaveAttribute("data-menu", "paraAlarmEcg");
    // The cursor of the table starts on its first cell; the third cell holds the high limit of the HR row.
    await device.turnKnob(3);
    await device.pressKnob();
    await device.turnKnob(FAST_RATE_BPM + 10 - 120);
    await device.pressKnob();
    await advanceTogether(device, serverControl, STEP_MS);
    await expect(device.part("phys-alarm-text")).toHaveCount(0);
    await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "none");
  });

  test("D3-ALM-130 D3-ALM-133 D3-ALM-136 the knob to Manual Defib gives Alarm Off, and Enter Sync gives the normal state again", async ({
    page,
    serverControl,
  }) => {
    const scene = await fastPatient(page, serverControl, true);
    const { device } = scene;
    await untilPhysText(scene, "** HR Too High");
    await device.turnTo("Manual Defib");
    await advanceInSteps(device, serverControl, 1000, STEP_MS);
    await expect(device.part("phys-alarm-text")).toHaveText("Alarm Off");
    await expect(device.part("alarm-status-symbol")).toHaveAttribute("data-symbol", "alarmOff");
    await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "none");
    await device.pressKey("Soft key 2");
    await expect(device.dialog()).toContainText("Are you sure to enter [SYNC]?");
    await device.pressKey("Soft key 2");
    await expect(device.dialog()).toHaveCount(0);
    await advanceInSteps(device, serverControl, 1000, STEP_MS);
    await expect(device.screen().locator('[data-symbol="alarmOff"]')).toHaveCount(0);
    await expect(device.part("phys-alarm-text").filter({ hasText: "Alarm Off" })).toHaveCount(0);
  });

  test("D3-ALM-045 D3-ECG-064 asystole with the cable ECG gives *** Asystole after the asystole delay of the profile", async ({
    page,
    serverControl,
  }) => {
    const scene = await openMonitored(
      page,
      serverControl,
      "als-training",
      "Monitor",
      RELEARNED_MS,
      {
        sensors: true,
      },
    );
    const { device, instructor } = scene;
    await expect(device.part("phys-alarm-area")).toHaveCount(0);
    await instructor.command({ type: "setRhythm", rhythmId: RhythmIdSchema.parse("asystole") });
    await advanceInSteps(device, serverControl, ASYSTOLE_DELAY_MS - 2000, STEP_MS);
    await expect(device.part("phys-alarm-text")).not.toHaveText("*** Asystole");
    await untilPhysText(scene, "*** Asystole");
    await expect(device.part("phys-alarm-area")).toHaveAttribute("data-level", "high");
    await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "red");
  });

  test("D3-ALM-132 D3-ALM-130 in AED mode no physiological alarm shows", async ({
    page,
    serverControl,
  }) => {
    const scene = await fastPatient(page, serverControl);
    const { device } = scene;
    await untilPhysText(scene, "** HR Too High");
    await device.turnTo("AED");
    await advanceInSteps(device, serverControl, 1000, STEP_MS);
    await expect(device.part("phys-alarm-area")).toHaveCount(0);
    await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "none");
  });

  test("D3-ALM-090 D3-SPO-004 SpO2 Sensor Off shows the technical message in the blue box", async ({
    page,
    serverControl,
  }) => {
    const scene = await openMonitored(
      page,
      serverControl,
      "als-training",
      "Monitor",
      RELEARNED_MS,
      {
        sensors: false,
      },
    );
    const { device } = scene;
    await expect(device.part("tech-alarm-text")).toHaveText("SpO2 Sensor Off");
    await expect(device.part("tech-alarm-area")).toHaveAttribute("data-look", "box");
    await expect(device.part("tech-alarm-area")).toHaveAttribute("data-level", "low");
    await expect(device.part("phys-alarm-area")).toHaveCount(0);
  });
});
