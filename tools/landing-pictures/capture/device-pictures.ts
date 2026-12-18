import type { DeviceId } from "@openresus/protocol";

import { expect } from "../../../e2e/fixtures/test.js";
import { pinDeviceClient } from "../../../e2e/pages/control-panel.page.js";
import { MonitorB8Page } from "../../../e2e/pages/monitor-b8.page.js";
import { MonitorC3Page } from "../../../e2e/pages/monitor-c3.page.js";
import { MonitorD3Page } from "../../../e2e/pages/monitor-d3.page.js";
import { PairedMonitorL15Page } from "../../../e2e/pages/paired-monitor-l15.page.js";
import { advanceToQuietFrame } from "../../../e2e/support/l15-quiet-frame.js";
import { advanceTogether } from "../../../e2e/support/monitor-b8-steps.js";
import {
  advanceInSteps,
  advanceTogether as advanceTogetherD3,
} from "../../../e2e/support/monitor-d3-steps.js";
import { VALUES_SETTLE_MS } from "../../../e2e/support/monitoring-setup.js";
import { SAMPLE_COUNT, SEARCH_STEP_MS, pictureStepOf } from "../src/flash-phase.js";
import { LandingPicturesError } from "../src/landing-pictures-error.js";
import { hideMenuButton, useEnglish } from "./device-look.js";
import { L15_PROFILE } from "./landing-scene.js";
import { verifyDevicePatient } from "./verify-run.js";

import type { MomentSample } from "../src/flash-phase.js";
import type { DevicePictureId } from "../src/picture-set.js";
import type { LandingScene } from "./landing-scene.js";
import type { PictureCodec } from "./picture-codec.js";
import type { BrowserContext, Page } from "@playwright/test";

/** The viewport of the device pages: the device stage fills it. */
const DEVICE_VIEWPORT = { width: 1920, height: 1080 } as const;

/**
 * Clears the page background and the background of the stage (the custom property that
 * `FixedStage` offers for it), so the screenshot is transparent around the device front.
 */
const CLEAR_BACKGROUND_CSS =
  ":root { --openresus-stage-background: transparent; } html, body, #root { background: transparent !important; }";

/** Opens a page for a device with the client id the journeys pin, so its instance id is the same in every run. */
async function newDevicePage(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.setViewportSize(DEVICE_VIEWPORT);
  await useEnglish(page);
  await pinDeviceClient(page);
  return page;
}

/** The setup profile the page of an early join asks for, by model; a model without an entry joins with `factory`. */
const PRE_JOIN_PROFILES: ReadonlyMap<DeviceId, string> = new Map([["monitor-d3", "als-training"]]);

/** The profile every model has. */
const FACTORY_PROFILE = "factory";

/** Whether the latest `session:state` lists an instance of `deviceId` with the given connection. */
function instanceListed(scene: LandingScene, deviceId: DeviceId, connected: boolean): boolean {
  return scene.instructor
    .joinedDevices()
    .some((device) => device.deviceId === deviceId && device.connected === connected);
}

/**
 * Joins the session as `deviceId` while it has no scenario, then leaves. A model that cannot run
 * the scenario of the pictures is refused as a new instance once the scenario is chosen (MP-06), but a
 * known instance that rejoins is admitted, so the page of the picture is opened later with the same
 * client id (`newDevicePage` pins it) and takes this instance over. The tool polls the `session:state`
 * the instructor receives: first until the instance is listed as connected, then until it is listed as
 * not connected, so nothing moves the clocks and nothing waits for time (TE-03).
 *
 * @param context - The browser context of the run.
 * @param scene - A session that has no scenario yet.
 * @param deviceId - The model that joins early, one of `PRE_JOIN_MODELS`.
 */
export async function joinBeforeScenario(
  context: BrowserContext,
  scene: LandingScene,
  deviceId: DeviceId,
): Promise<void> {
  const page = await newDevicePage(context);
  await page.goto(
    `/d/${scene.session.sessionCode}/${deviceId}?profile=${encodeURIComponent(PRE_JOIN_PROFILES.get(deviceId) ?? FACTORY_PROFILE)}`,
  );
  await expect.poll(() => instanceListed(scene, deviceId, true)).toBe(true);
  await page.close();
  await expect.poll(() => instanceListed(scene, deviceId, false)).toBe(true);
}

/** A MonitorL15 page whose clock moves the session clock with it, booted and settled. */
export interface ConnectedMonitor {
  readonly page: Page;
  readonly device: PairedMonitorL15Page;
}

/**
 * Opens MonitorL15 with the profile `als-training`, boots it and lets its values settle. The page stays open; the shocks of the run are made on it. `quiet` moves the page to a
 * frame after a detected beat, for the device picture.
 */
export async function connectMonitorL15(
  context: BrowserContext,
  scene: LandingScene,
  quiet: boolean,
): Promise<ConnectedMonitor> {
  const page = await newDevicePage(context);
  const device = new PairedMonitorL15Page(page, scene.serverControl);
  await device.open(scene.session.sessionCode, L15_PROFILE);
  await device.boot();
  await device.advance(VALUES_SETTLE_MS);
  await expect(device.channelCanvases()).toHaveCount(3);
  if (quiet) {
    // A frame without the heart symbol of a detected beat: only a rhythm with QRS complexes has one.
    await advanceToQuietFrame(device);
  }
  return { page, device };
}

/** Takes the whole device page with a transparent background and writes the two widths of its front. */
async function saveFront(page: Page, codec: PictureCodec, device: DevicePictureId): Promise<void> {
  await page.addStyleTag({ content: CLEAR_BACKGROUND_CSS });
  await hideMenuButton(page);
  await codec.saveDevice(device, await page.screenshot({ omitBackground: true }));
}

/** Saves the front of a booted, settled MonitorL15. */
export async function captureMonitorL15(
  monitor: ConnectedMonitor,
  codec: PictureCodec,
): Promise<void> {
  await saveFront(monitor.page, codec, "l15");
}

/** MonitorC3 booted to the monitor screen and settled; saves its front. */
export async function captureMonitorC3(
  context: BrowserContext,
  scene: LandingScene,
  codec: PictureCodec,
): Promise<void> {
  const page = await newDevicePage(context);
  const device = new MonitorC3Page(page);
  await device.open(scene.session.sessionCode);
  await device.boot();
  await device.advance(VALUES_SETTLE_MS);
  await device.releaseFocus();
  await device.advanceToMiddleOfSecond();
  await saveFront(page, codec, "c3");
  await page.close();
}

/** The setup profile of the MonitorB8 picture: it starts at once and shows the four windows (B8-SET-041). */
const B8_PROFILE = "als-training";

/**
 * The time the monitor runs after the switch-on before the picture is searched for, in ms. The probe
 * shows values 8 s after the switch-on (B8-SPO-003) and the SpO2 alarms arm 60 s later (B8-ALM-051);
 * the CO2 alarms arm 60 s after the first breath that follows the 20 s calibration (B8-CO2-001,
 * B8-ALM-054). 90 s covers both, so the first phase of `post-rosc-adult` (SpO2 89 %) has raised
 * `SpO2 low` by then.
 */
const B8_RUN_MS = 90_000;

/**
 * The longest step of the session clock and the page clock together, in ms. The web app measures its
 * offset to the session clock every minute of page time; clocks that move in steps of a second never
 * let the page clock stray far from the session clock in between (see `PairedMonitorL15Page`).
 */
const B8_SLICE_MS = 1_000;

/** The step of the search for the first frame of the alarm box, in ms. */
const B8_SEARCH_STEP_MS = 100;

/** The longest each part of the search runs, in ms: a flash of a medium alarm has a period of 1.6 s (B8-ALM-091). */
const B8_SEARCH_LIMIT_MS = 5_000;

/**
 * The time from the frame in which the alarm box is first seen to the picture, in ms. The box phase of
 * a medium alarm starts when the alarm becomes active, which is a half second of the session clock
 * (B8-ALM-091), and lasts 800 ms; the colon of the time changes at every half second. The first frame
 * seen is up to one search step after that start, so a picture 150 ms later is 150 to 250 ms into the
 * box phase: at least 150 ms from the start of the phase and from the colon edge, 250 ms from the next
 * colon edge and 550 ms from the end of the phase (blink edges at least 120 ms away).
 */
const B8_PICTURE_AFTER_BOX_MS = 150;

/** Moves the server clock and the page clock together by `ms`, a second at a time. */
async function runTogether(device: MonitorB8Page, scene: LandingScene, ms: number): Promise<void> {
  for (let done = 0; done < ms; done += B8_SLICE_MS) {
    await advanceTogether(device, scene.serverControl, Math.min(B8_SLICE_MS, ms - done));
  }
}

/**
 * Advances the pages in search steps until the alarm box of a parameter window is `shown` or gone
 * (B8-ALM-090), so that the picture is taken in a known phase of the flash.
 *
 * @throws {LandingPicturesError} When the box does not change within {@link B8_SEARCH_LIMIT_MS}.
 */
async function advanceUntilBox(
  device: MonitorB8Page,
  scene: LandingScene,
  windowId: string,
  shown: boolean,
): Promise<void> {
  for (let waited = 0; waited < B8_SEARCH_LIMIT_MS; waited += B8_SEARCH_STEP_MS) {
    const boxShows = (await device.windowAlarmFill(windowId).count()) > 0;
    if (boxShows === shown) {
      return;
    }
    await advanceTogether(device, scene.serverControl, B8_SEARCH_STEP_MS);
  }
  throw new LandingPicturesError(
    `The window ${windowId} of the MonitorB8 does not ${shown ? "show" : "end"} its alarm box within ${String(B8_SEARCH_LIMIT_MS)} ms.`,
  );
}

/**
 * MonitorB8 with the profile `als-training`, switched on and settled; it shows the alarm the first
 * phase of `post-rosc-adult` raises (SpO2 below its low limit) in the middle of the first box phase
 * of the flash. The server clock and the page clock move together (TE-03).
 */
export async function captureMonitorB8(
  context: BrowserContext,
  scene: LandingScene,
  codec: PictureCodec,
): Promise<void> {
  const page = await newDevicePage(context);
  const device = new MonitorB8Page(page);
  await device.open(scene.session.sessionCode, B8_PROFILE);
  await device.pressPower();
  await expect(device.screen()).toHaveAttribute("data-power-state", "on");
  await runTogether(device, scene, B8_RUN_MS);
  // The rising edge of the flash: wait for the end of a box phase, if one is showing, then for the next.
  await advanceUntilBox(device, scene, "spo2", false);
  await advanceUntilBox(device, scene, "spo2", true);
  await advanceTogether(device, scene.serverControl, B8_PICTURE_AFTER_BOX_MS);
  await device.unlockAudio();
  // The patient is still the one of the first phase a minute later: nothing is written otherwise.
  verifyDevicePatient(scene.instructor);
  await saveFront(page, codec, "b8");
  await page.close();
}

/** The setup profile of the MonitorD3 picture: the training profile the control panel offers as the default (D3-SET-051). */
const D3_PROFILE = "als-training";

/**
 * The time the device runs after the turn of the mode knob before the picture is searched for, in
 * ms. The ECG relearns for 17 s, the SpO2 shows its first value once its averaging time has passed
 * (D3-SPO-004) and the CO2 module starts for 20 s and zeroes for 10 s, then the first breath of the
 * 9 breaths per minute of the scenario follows within 7 s (D3-CO2-002). The first phase of
 * `post-rosc-adult` (SpO2 89 %) holds `SpO2 Too Low` against the limit 90 of the profile, which
 * starts without a delay (D3-ALM-005).
 */
const D3_RUN_MS = 42_000;

/**
 * The time the clocks run before the knob is turned, in ms. It moves the alarm against the whole
 * seconds of the session clock, which the top row shows: the flash and the seconds repeat every
 * 1000 ms, and when the seconds change in the middle of the drawn phase of the flash no moment is
 * 120 ms from both. With 0 ms they changed 250 ms into it; 500 ms moves them to 750 ms.
 */
const D3_TURN_DELAY_MS = 500;

/** The step in which the sweeps of the screen are drawn while the device runs, in ms. */
const D3_RUN_STEP_MS = 400;

/** What the device page shows now: the numeric of the SpO2, the lamp and the seconds. */
async function sampleOf(device: MonitorD3Page): Promise<MomentSample> {
  const [drawn, colour, second] = await Promise.all([
    device.blockValue("spo2Block").count(),
    device.lamp("alarmLamp").getAttribute("data-colour"),
    device.dateTime().textContent(),
  ]);
  return { drawn: drawn > 0, lit: colour !== "none", second: second ?? "" };
}

/** Samples the screen every {@link SEARCH_STEP_MS} over one common period, moving both clocks. */
async function sampleCommonPeriod(
  device: MonitorD3Page,
  scene: LandingScene,
): Promise<readonly MomentSample[]> {
  const samples: MomentSample[] = [];
  for (let index = 0; index < SAMPLE_COUNT; index += 1) {
    samples.push(await sampleOf(device));
    await advanceTogetherD3(device, scene.serverControl, SEARCH_STEP_MS);
  }
  return samples;
}

/**
 * MonitorD3 with the profile `als-training`, in Monitor mode and settled; it shows the alarm the first
 * phase of `post-rosc-adult` raises (SpO2 below its low limit) with the numeric drawn and the lamp lit.
 * The server clock and the page clock move together (TE-03).
 *
 * The flash of the numerics, the lit phase of the medium lamp and the whole seconds of the top row
 * are the edges a picture keeps 120 ms away from. They repeat together every 8000 ms, so the tool
 * samples the screen over one such period in steps of 25 ms, takes the sample with the numeric drawn
 * and the lamp lit that is farthest from every edge (`pictureStepOf`) and runs to the same moment
 * of the next period; the alarm has one message, so no message turns.
 */
export async function captureMonitorD3(
  context: BrowserContext,
  scene: LandingScene,
  codec: PictureCodec,
): Promise<void> {
  const page = await newDevicePage(context);
  const device = new MonitorD3Page(page);
  await device.open(scene.session.sessionCode, D3_PROFILE);
  await advanceInSteps(device, scene.serverControl, D3_TURN_DELAY_MS, SEARCH_STEP_MS);
  await device.turnTo("Monitor");
  await advanceInSteps(device, scene.serverControl, D3_RUN_MS, D3_RUN_STEP_MS);
  await expect(device.powerState()).toHaveAttribute("data-screen", "main");
  await expect(device.part("phys-alarm-text")).toHaveText("** SpO2 Too Low");
  const step = pictureStepOf(await sampleCommonPeriod(device, scene));
  await advanceInSteps(device, scene.serverControl, step * SEARCH_STEP_MS, SEARCH_STEP_MS);
  await expect(device.lamp("alarmLamp")).toHaveAttribute("data-colour", "yellow");
  await expect(device.part("phys-alarm-text")).toHaveText("** SpO2 Too Low");
  expect(await sampleOf(device)).toMatchObject({ drawn: true, lit: true });
  await device.unlockAudio();
  // The patient is still the one of the first phase: nothing is written otherwise.
  verifyDevicePatient(scene.instructor);
  await saveFront(page, codec, "d3");
  await page.close();
}
