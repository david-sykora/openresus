import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { advanceInSteps, setD3TherapyCable } from "../support/monitor-d3-steps.js";
import { RELEARNED_CAPTURE_MS, STEP_MS, openMonitored } from "../support/monitor-d3-visual.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { D3ProfilePatch } from "../support/monitor-d3-steps.js";
import type { MonitoredD3 } from "../support/monitor-d3-visual.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-d3";

/**
 * Capture times, in ms after the turn of the knob (the sinus rhythm of 75 per minute has a beat every
 * 800 ms from 19.4 s and the heart is drawn for 200 ms each; the runtime and the date and time change
 * at every 500 ms of the turn time, the turn being at 12:00:00.5). Every time below is
 * at least 120 ms from those edges and from the edges of what the scene shows (the Shock light
 * every 250 ms from charge done, the `SYNC` box 0.4 s of every 1.0 s from its switch-on).
 */
const READY_MS = RELEARNED_CAPTURE_MS;
const SAFE_20_75 = 20_750;
const SAFE_22_25 = 22_250;
const SAFE_23_25 = 23_250;
const SAFE_23_75 = 23_750;

test.beforeEach(requireVisualContainer);

/** A scene that runs on the clock of the turn: the device, the instructor and the time elapsed since the turn. */
interface Scene extends MonitoredD3 {
  elapsedMs: number;
}

/** Opens Manual Defib mode with the pads on, past the relearn, as a scene at {@link READY_MS}. */
async function openScene(
  page: Page,
  serverControl: ServerControl,
  profile: string | D3ProfilePatch = "als-training",
): Promise<Scene> {
  const opened = await openMonitored(page, serverControl, profile, "Manual Defib", READY_MS, {
    pads: true,
  });
  return { ...opened, elapsedMs: READY_MS };
}

/** Runs the scene to a time after the turn. */
async function runTo(scene: Scene, targetMs: number): Promise<void> {
  await advanceInSteps(scene.device, scene.serverControl, targetMs - scene.elapsedMs, STEP_MS);
  scene.elapsedMs = targetMs;
}

/** Takes the screenshot of a scene after the audio hint is gone. */
async function capture(page: Page, scene: Scene, name: string): Promise<void> {
  await scene.device.unlockAudio();
  await expectScreenshot(page, name, PREFIX);
}

test("D3-MAN-010 D3-MAN-011 D3-MAN-012 D3-MAN-050 D3-SCR-047 D3-SCR-048 monitor-d3-manual-ready baseline: Manual Defib, als-training: Select Energy: (J) and 200 in orange, the impedance indicator green 80, Energy: 200J, Shocks: 0, the CO2 row below", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await expect(scene.device.part("therapy-line-prompt")).toHaveText("Select Energy: (J)");
  await expect(scene.device.part("impedance-value")).toHaveText("80Ω");
  await capture(page, scene, "manual-ready");
});

test("D3-MAN-002 D3-MAN-015 D3-SET-453 D3-SET-455 monitor-d3-manual-ready-no-aux baseline: Manual Defib, factory: no auxiliary row, the window y 259..424, no impedance indicator", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, "factory");
  await expect(scene.device.part("impedance-indicator")).toHaveCount(0);
  await capture(page, scene, "manual-ready-no-aux");
});

test("D3-MAN-013 D3-MAN-022 D3-MAN-023 monitor-d3-manual-energy-changed baseline: the energy changed while charging: 300 and the notice Energy Changed. Please Recharge.", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await scene.device.pressKey("Charge");
  await runTo(scene, 20_250);
  await scene.device.pressKey("Energy up");
  await runTo(scene, SAFE_20_75);
  await expect(scene.device.part("therapy-line-note")).toHaveText(
    "Energy Changed. Please Recharge.",
  );
  await capture(page, scene, "manual-energy-changed");
});

test("D3-MAN-027 D3-MAN-028 D3-MAN-031 monitor-d3-manual-charging baseline: charging to 200 J, the bar half full, Disarm on soft1", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await runTo(scene, 20_800);
  await scene.device.pressKey("Charge");
  await runTo(scene, SAFE_22_25);
  await expect(scene.device.part("therapy-line-prompt")).toHaveText("Charging to 200 J");
  await expect(scene.device.part("charge-fill")).toHaveAttribute("width", "200");
  await capture(page, scene, "manual-charging");
});

test("D3-MAN-033 D3-MAN-034 D3-MAN-035 D3-CTL-073 monitor-d3-manual-charged baseline: charged: Do Not Touch Patient!, Press Shock Button, the pads tile, the energy in red and the Shock key light in a lit phase", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await runTo(scene, 20_725);
  await scene.device.pressKey("Charge");
  await runTo(scene, SAFE_23_75);
  await expect(scene.device.part("therapy-line-prompt")).toHaveCount(2);
  await expect(scene.device.keyLight("shock")).toHaveAttribute("data-lit", "true");
  await capture(page, scene, "manual-charged");
});

test("D3-MAN-038 D3-MAN-041 monitor-d3-manual-charge-removed baseline: Disarm: Charge Removed alone, soft1 blank", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await scene.device.pressKey("Charge");
  await runTo(scene, 22_750);
  await scene.device.pressKey("Soft key 1");
  await runTo(scene, SAFE_23_25);
  await expect(scene.device.part("therapy-line-prompt")).toHaveText("Charge Removed");
  await capture(page, scene, "manual-charge-removed");
});

test("D3-MAN-043 D3-MAN-044 monitor-d3-manual-shock-delivered baseline: a shock at 200 J: Shock Delivered, 200.0 J Delivered, Shocks: 1", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await scene.device.pressKey("Charge");
  await runTo(scene, 22_750);
  await scene.device.pressKey("Shock");
  await runTo(scene, SAFE_23_25);
  await expect(scene.device.part("therapy-line-note")).toHaveText("200.0 J Delivered");
  await capture(page, scene, "manual-shock-delivered");
});

test("D3-MAN-045 D3-MAN-052 monitor-d3-manual-impedance-high baseline: 350 ohm: the shock is refused, Impedance Too High, Shock Not Delivered on two lines, the indicator red with ---", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { simulation: { padImpedanceOhm: 350 } });
  await scene.device.pressKey("Charge");
  await runTo(scene, 22_750);
  await scene.device.pressKey("Shock");
  await runTo(scene, SAFE_23_25);
  await expect(scene.device.part("therapy-line-prompt")).toHaveText([
    "Impedance Too High,",
    "Shock Not Delivered",
  ]);
  await expect(scene.device.part("impedance-value")).toHaveText("---");
  await capture(page, scene, "manual-impedance-high");
});

test("D3-MAN-052 monitor-d3-manual-impedance-amber baseline: 200 ohm: the second circle and the value in amber", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { simulation: { padImpedanceOhm: 200 } });
  await expect(scene.device.part("impedance-value")).toHaveText("200Ω");
  await capture(page, scene, "manual-impedance-amber");
});

test("D3-MAN-053 monitor-d3-manual-cable-off baseline: the pads cable unplugged: all circles white and --- in white (the ECG on a cable lead)", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await scene.device.pressKey("Lead Select");
  await setD3TherapyCable(scene.instructor, false);
  await runTo(scene, SAFE_20_75);
  await expect(scene.device.part("impedance-value")).toHaveText("---");
  await capture(page, scene, "manual-cable-off");
});

test("D3-SYN-001 D3-SCR-019 monitor-d3-sync-confirm baseline: the Prompt dialog Are you sure to enter [SYNC]?, no therapy window, Confirm selected on soft2, Cancel on soft3", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await scene.device.pressKey("Soft key 2");
  await expect(scene.device.dialog()).toContainText("Are you sure to enter [SYNC]?");
  await capture(page, scene, "sync-confirm");
});

test("D3-SYN-021 D3-SET-491 monitor-d3-sync-source-dialog baseline: Remote Sync on: Select Sync Mode with Local, Remote and Exit, the focus on Local", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { manual: { remoteSync: true } });
  await scene.device.pressKey("Soft key 2");
  await expect(scene.device.dialog()).toContainText("Select Sync Mode");
  await capture(page, scene, "sync-source-dialog");
});

test("D3-SYN-004 D3-SYN-005 D3-SYN-008 monitor-d3-sync-on baseline: sync on with sinus rhythm: the SYNC box lit, white markers over the R waves, Exit Sync and Alarm Reset", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await runTo(scene, 20_550);
  await scene.device.pressKey("Soft key 2");
  await scene.device.pressKey("Soft key 2");
  await runTo(scene, SAFE_23_75);
  await expect(scene.device.part("sync-box")).toHaveCount(1);
  await capture(page, scene, "sync-on");
});

test("D3-SYN-012 D3-MAN-035 monitor-d3-sync-charged baseline: sync on and charged: the SYNC box lit, the pads tile and the Shock key light, Disarm and Exit Sync", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await runTo(scene, 20_550);
  await scene.device.pressKey("Soft key 2");
  await scene.device.pressKey("Soft key 2");
  await runTo(scene, 20_725);
  await scene.device.pressKey("Charge");
  await runTo(scene, SAFE_23_75);
  await expect(scene.device.part("sync-box")).toHaveCount(1);
  await expect(scene.device.keyLight("shock")).toHaveAttribute("data-lit", "true");
  await capture(page, scene, "sync-charged");
});

test("D3-SYN-011 monitor-d3-sync-no-rwave baseline: sync on and asystole for more than 3 s: R-Wave Not Detected on the notice line", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  // Sync on at 20.05 s: its box is lit at 23.25 s (phase 0.2 s) and 3 s without an R wave have run out at 23.05 s.
  await runTo(scene, 20_050);
  await scene.device.pressKey("Soft key 2");
  await scene.device.pressKey("Soft key 2");
  await scene.instructor.command({ type: "setRhythm", rhythmId: RhythmIdSchema.parse("asystole") });
  await runTo(scene, SAFE_23_25);
  await expect(scene.device.part("therapy-line-note")).toHaveText("R-Wave Not Detected");
  await capture(page, scene, "sync-no-rwave");
});

test("D3-SCR-087 monitor-d3-manual-high-contrast baseline: high contrast: the window white, the texts black, the impedance indicator in its colours", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { display: { highContrast: true } });
  await expect(scene.device.screen()).toHaveAttribute("data-palette", "highContrast");
  await capture(page, scene, "manual-high-contrast");
});
