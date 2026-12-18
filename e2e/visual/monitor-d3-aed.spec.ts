import { test, expect } from "../fixtures/test.js";
import { advanceInSteps, setD3TherapyCable } from "../support/monitor-d3-steps.js";
import { STEP_MS, openMonitored } from "../support/monitor-d3-visual.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

import type { D3ProfilePatch } from "../support/monitor-d3-steps.js";
import type { MonitoredD3 } from "../support/monitor-d3-visual.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-d3";

/**
 * The AED protocol starts when the main screen appears, 2.0 s after the turn (D3-AED-002), so the
 * analysis ends at 8.0 s, charging starts at 10.6 s and ends at 13.5 s (200 J, 2.9 s). The
 * capture times are in ms after the turn of the knob and each is at least 120 ms from the edges of
 * what the scene shows: the runtime changes at the whole seconds of the turn time; the date and
 * time change 500 ms after them with a built-in profile and 250 ms after them with a custom one (the
 * turn is at 12:00:00.5 or 12:00:00.75); the sinus rhythm of 75 per minute has a beat
 * every 800 ms (at 5.8 s + k x 0.8 s with a built-in profile, at 5.55 s + k x 0.8 s with a custom one)
 * and the heart is drawn for 200 ms each; the Shock light flips every 250 ms from charge done; the
 * countdown steps at the whole seconds of the CPR status; the `nsaMonitor` text swaps every 2 s; the
 * charge bar is redrawn every 50 ms from the start of the charge.
 */
const OPEN_MS = 2400;
const WAITING_MS = 5250;
const WAITING_CUSTOM_MS = 5650;
const ADVISED_MS = 9200;
const CHARGING_MS = 12_275;
const CHARGED_MS = 14_625;
const SHOCK_PRESS_MS = 14_375;
const DELIVERED_MS = 14_750;
const CUSTOM_PRESS_MS = 13_875;
const IMPEDANCE_MS = 14_500;
const NO_SHOCK_MS = 9200;
const NSA_MONITOR_MS = 10_500;
const CPR_MS = 12_250;
const CPR_CUSTOM_MS = 12_750;

test.beforeEach(requireVisualContainer);

/** A scene that runs on the clock of the turn: the device, the instructor and the time elapsed since the turn. */
interface Scene extends MonitoredD3 {
  elapsedMs: number;
}

/** What a scene changes before the turn of the knob. */
interface SceneOptions {
  readonly profile?: string | D3ProfilePatch;
  readonly pads?: boolean;
  /** The instructor forces the decision of the next analysis. */
  readonly decision?: "shock" | "noShock";
  /** The pads cable is unplugged. */
  readonly cableOff?: boolean;
}

/** Opens AED mode, as a scene at {@link OPEN_MS}: the main screen shows and the protocol has just begun. */
async function openScene(
  page: Page,
  serverControl: ServerControl,
  options: SceneOptions = {},
): Promise<Scene> {
  const opened = await openMonitored(
    page,
    serverControl,
    options.profile ?? "als-training",
    "AED",
    OPEN_MS,
    { pads: options.pads ?? true },
    async (instructor): Promise<void> => {
      if (options.decision !== undefined) {
        await instructor.command({ type: "setNextAnalysisOverride", decision: options.decision });
      }
      if (options.cableOff === true) {
        await setD3TherapyCable(instructor, false);
      }
    },
  );
  return { ...opened, elapsedMs: OPEN_MS };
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

test("D3-AED-021 D3-AED-013 D3-AED-015 monitor-d3-aed-connect-cable baseline: AED, als-training, the pads cable unplugged: the cable pictogram, Connect Pads Cable, the indicator all white with ---, soft1 blank", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { cableOff: true });
  await runTo(scene, WAITING_MS);
  await expect(scene.device.part("therapy-line-prompt")).toHaveText("Connect Pads Cable");
  await expect(scene.device.part("pictogram-cable")).toHaveCount(1);
  await expect(scene.device.part("impedance-value")).toHaveText("---");
  await capture(page, scene, "aed-connect-cable");
});

test("D3-AED-022 D3-AED-013 monitor-d3-aed-apply-pads baseline: the pads off the patient: the pads pictogram, Apply Pads, the indicator with the red third circle and ---", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { pads: false });
  await runTo(scene, WAITING_MS);
  await expect(scene.device.part("therapy-line-prompt")).toHaveText("Apply Pads");
  await expect(scene.device.part("pictogram-pads")).toHaveCount(1);
  await capture(page, scene, "aed-apply-pads");
});

test("D3-AED-031 D3-AED-090 monitor-d3-aed-analyzing baseline: the analysis: Analyzing, and Do Not Touch Patient! without a pictogram, Pause for CPR, High Contrast and the voice-volume key", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl);
  await runTo(scene, WAITING_MS);
  await expect(scene.device.part("therapy-line-prompt")).toHaveText([
    "Analyzing,",
    "Do Not Touch Patient!",
  ]);
  await capture(page, scene, "aed-analyzing");
});

test("D3-AED-040 D3-AED-017 D3-MAN-049 monitor-d3-aed-shock-advised baseline: a forced shock decision: Shock Advised! and Charging to 200 J with the empty charge bar", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { decision: "shock" });
  await runTo(scene, ADVISED_MS);
  await expect(scene.device.part("therapy-line-prompt")).toHaveText("Shock Advised!");
  await expect(scene.device.part("therapy-line-subPrompt")).toHaveText("Charging to 200 J");
  await expect(scene.device.part("charge-fill")).toHaveCount(0);
  await capture(page, scene, "aed-shock-advised");
});

test("D3-AED-041 D3-AED-017 D3-MAN-049 monitor-d3-aed-charging baseline: charging to 200 J, the bar half full", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { decision: "shock" });
  await runTo(scene, CHARGING_MS);
  await expect(scene.device.part("charge-fill")).toHaveAttribute("width", "228");
  await capture(page, scene, "aed-charging");
});

test("D3-AED-042 D3-AED-016 D3-AED-013 monitor-d3-aed-charged baseline: charged: Do Not Touch Patient!, Press Shock Button, the shock pictogram, the energy in red and the Shock key light in a lit phase", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { decision: "shock" });
  await runTo(scene, CHARGED_MS);
  await expect(scene.device.part("therapy-line-prompt")).toHaveText([
    "Do Not Touch Patient!",
    "Press Shock Button",
  ]);
  await expect(scene.device.keyLight("shock")).toHaveAttribute("data-lit", "true");
  await capture(page, scene, "aed-charged");
});

test("D3-AED-049 D3-AED-016 D3-AED-015 monitor-d3-aed-shock-delivered baseline: a shock at 200 J: Shock Delivered, 200.0 J Delivered, Shocks: 1, Energy: 300J still red", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { decision: "shock" });
  await runTo(scene, SHOCK_PRESS_MS);
  await scene.device.pressKey("Shock");
  await runTo(scene, DELIVERED_MS);
  await expect(scene.device.part("therapy-line-note")).toHaveText("200.0 J Delivered");
  await expect(scene.device.part("energy-line-value")).toHaveText("300J");
  await capture(page, scene, "aed-shock-delivered");
});

test("D3-AED-053 D3-AED-022 monitor-d3-aed-impedance-high baseline: 350 ohm: the shock is refused, Impedance Too High, Shock Not Delivered on two lines, soft1 blank", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, {
    decision: "shock",
    profile: { simulation: { padImpedanceOhm: 350 } },
  });
  await runTo(scene, CUSTOM_PRESS_MS);
  await scene.device.pressKey("Shock");
  await runTo(scene, IMPEDANCE_MS);
  await expect(scene.device.part("therapy-line-prompt")).toHaveText([
    "Impedance Too High,",
    "Shock Not Delivered",
  ]);
  await capture(page, scene, "aed-impedance-high");
});

test("D3-AED-066 D3-AED-065 monitor-d3-aed-no-shock baseline: a forced noShock decision with the NSA action CPR: No Shock Advised! on one line", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { decision: "noShock" });
  await runTo(scene, NO_SHOCK_MS);
  await expect(scene.device.part("therapy-line-prompt")).toHaveText("No Shock Advised!");
  await capture(page, scene, "aed-no-shock");
});

test("D3-AED-068 D3-SET-409 monitor-d3-aed-nsa-monitor baseline: the NSA action monitor: the first line shows Monitoring in its second 2 s", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, {
    decision: "noShock",
    profile: { aed: { nsaAction: "monitor" } },
  });
  await runTo(scene, NSA_MONITOR_MS);
  await expect(scene.device.part("therapy-line-prompt")).toHaveText("Monitoring");
  await capture(page, scene, "aed-nsa-monitor");
});

test("D3-AED-076 D3-AED-018 D3-AED-078 monitor-d3-aed-cpr baseline: the CPR status: Paused, If Needed, Begin CPR, the cpr pictogram, the orange countdown 1:57, Resume Analyzing on soft1", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { decision: "noShock" });
  await runTo(scene, CPR_MS);
  await expect(scene.device.part("window-text-countdown")).toHaveText("1:57");
  await capture(page, scene, "aed-cpr");
});

test("D3-AED-091 D3-SCR-087 D3-AED-018 monitor-d3-aed-cpr-high-contrast baseline: high contrast: the window white, the texts and the countdown black, Full Color on soft2", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, {
    decision: "noShock",
    profile: { display: { highContrast: true } },
  });
  await runTo(scene, CPR_CUSTOM_MS);
  await expect(scene.device.screen()).toHaveAttribute("data-palette", "highContrast");
  await expect(scene.device.part("window-text-countdown")).toHaveText("1:57");
  await capture(page, scene, "aed-cpr-high-contrast");
});

test("D3-AED-092 D3-AED-094 D3-SET-411 monitor-d3-aed-voice-low baseline: aed.voiceVolume low: one filled step of the voice-volume glyph", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { profile: { aed: { voiceVolume: "low" } } });
  await runTo(scene, WAITING_CUSTOM_MS);
  await expect(scene.device.part("voice-volume-glyph")).toHaveAttribute("data-level", "low");
  await capture(page, scene, "aed-voice-low");
});

test("D3-AED-010 D3-SCR-017 D3-SET-453 monitor-d3-aed-no-aux baseline: factory: no auxiliary row, the AED window y 259..424, no impedance indicator", async ({
  page,
  serverControl,
}) => {
  const scene = await openScene(page, serverControl, { profile: "factory" });
  await runTo(scene, WAITING_MS);
  await expect(scene.device.part("impedance-indicator")).toHaveCount(0);
  await capture(page, scene, "aed-no-aux");
});
