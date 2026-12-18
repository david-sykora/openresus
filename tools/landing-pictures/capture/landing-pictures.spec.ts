import { join } from "node:path";

import type { DeviceId } from "@openresus/protocol";

import { expect, test } from "../../../e2e/fixtures/test.js";
import { resolveOutputDir } from "../src/output-dir.js";
import { allPictures } from "../src/picture-set.js";
import { readSet } from "../src/read-set.js";
import { PICTURE_MOMENTS } from "../src/run-plan.js";
import { DEVICE_SCENARIO_ID, RUN_SCENARIO_ID, preJoinOf } from "../src/scenes.js";
import {
  captureMonitorB8,
  captureMonitorC3,
  captureMonitorD3,
  captureMonitorL15,
  connectMonitorL15,
  joinBeforeScenario,
} from "./device-pictures.js";
import { attachSensors, createScene, prepareProfile, prepareSetup } from "./landing-scene.js";
import { captureDebriefingViews, capturePanelViews, captureSetupViews } from "./panel-pictures.js";
import { PictureCodec } from "./picture-codec.js";
import { RunPlayer } from "./run-player.js";
import { captureMonitorG1 } from "./screen-pictures.js";
import { verifyDevicePatient, verifyPanelMoment, verifyRun } from "./verify-run.js";

import type { ServerControl } from "../../../e2e/support/server-control.js";
import type { LandingScene } from "./landing-scene.js";
import type { BrowserContext } from "@playwright/test";

/** The folder of the committed set. */
const COMMITTED_DIRECTORY = join(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "apps",
  "web",
  "src",
  "landing",
  "pictures",
);

/** The pictures of the panel and the setup page, from the run of `als-adult`. */
async function captureRunViews(
  context: BrowserContext,
  serverControl: ServerControl,
  codec: PictureCodec,
): Promise<void> {
  // The run of the scenario `als-adult`: the setup before it, two moments in it.
  const run = await createScene(serverControl);
  try {
    // The setup page shows a scenario every model can run, chosen through the list "Scenario"; the run then
    // plays `als-adult`.
    await prepareProfile(run);
    await captureSetupViews(context, run, codec);
    await prepareSetup(run, RUN_SCENARIO_ID);
    const monitor = await connectMonitorL15(context, run, false);
    await attachSensors(run.instructor);
    const player = new RunPlayer({
      instructor: run.instructor,
      device: monitor.device,
      devicePage: monitor.page,
    });
    await player.playUntil(PICTURE_MOMENTS.panelMs);
    // A run that is not where the pictures need it stops the tool before a file is written.
    verifyPanelMoment(run.instructor);
    await capturePanelViews(context, run, codec);
    await player.playUntil(PICTURE_MOMENTS.debriefingMs);
    // The shocks of the whole run are counted before the debriefing is taken: a wrong run writes no file.
    verifyRun(run.instructor);
    await captureDebriefingViews(context, run, codec);
    await monitor.page.close();
  } finally {
    run.instructor.close();
  }
}

/**
 * A session of its own in the first phase of `post-rosc-adult` with the sensors on and the run started,
 * for one device picture: the run of the panel pictures leaves no trace in it. The
 * models of `preJoin` join and leave before the scenario is chosen, so the server admits their page
 * later as the known instance (MP-06).
 */
async function startDeviceScene(
  context: BrowserContext,
  serverControl: ServerControl,
  preJoin: readonly DeviceId[],
): Promise<LandingScene> {
  const scene = await createScene(serverControl);
  for (const deviceId of preJoin) {
    await joinBeforeScenario(context, scene, deviceId);
  }
  await prepareSetup(scene, DEVICE_SCENARIO_ID);
  await attachSensors(scene.instructor);
  await scene.instructor.command({ type: "startRun" });
  return scene;
}

/** The MonitorL15 and MonitorC3 pictures, from one session. */
async function captureL15AndC3(
  context: BrowserContext,
  serverControl: ServerControl,
  codec: PictureCodec,
): Promise<void> {
  const devices = await startDeviceScene(context, serverControl, []);
  try {
    const monitor = await connectMonitorL15(context, devices, true);
    verifyDevicePatient(devices.instructor);
    await captureMonitorL15(monitor, codec);
    await monitor.page.close();
    await captureMonitorC3(context, devices, codec);
  } finally {
    devices.instructor.close();
  }
}

/**
 * MonitorB8 comes from a session of its own with the same scenario: its picture is taken a minute and
 * a half after the switch-on, so the first phase must not have been left by then.
 */
async function captureBedside(
  context: BrowserContext,
  serverControl: ServerControl,
  codec: PictureCodec,
): Promise<void> {
  const bedside = await startDeviceScene(context, serverControl, []);
  try {
    await captureMonitorB8(context, bedside, codec);
  } finally {
    bedside.instructor.close();
  }
}

/**
 * MonitorD3 comes from a session of its own with the same scenario: its picture is taken in a flash of
 * the SpO2 alarm of the first phase, well inside the phase. MonitorD3 cannot run the scenario,
 * so it joins the session before the scenario is chosen and its page rejoins as the known instance
 * (MP-06).
 */
async function captureCompact(
  context: BrowserContext,
  serverControl: ServerControl,
  codec: PictureCodec,
): Promise<void> {
  const compact = await startDeviceScene(context, serverControl, preJoinOf("monitor-d3"));
  try {
    await captureMonitorD3(context, compact, codec);
  } finally {
    compact.instructor.close();
  }
}

/**
 * MonitorG1 comes from a session of its own with the same scenario: its picture is its screen with the
 * sweeps of the sinus rhythm of the first phase. MonitorG1 cannot run the scenario, so it joins
 * the session before the scenario is chosen and its page rejoins as the known instance (MP-06).
 */
async function captureScreen(
  context: BrowserContext,
  serverControl: ServerControl,
  codec: PictureCodec,
): Promise<void> {
  const screen = await startDeviceScene(context, serverControl, preJoinOf("monitor-g1"));
  try {
    await captureMonitorG1(context, screen, codec);
  } finally {
    screen.instructor.close();
  }
}

test("the landing set is rendered from the running app", async ({ context, serverControl }) => {
  const directory = resolveOutputDir(process.env["LANDING_PICTURES_OUT"], COMMITTED_DIRECTORY);
  const codec = await PictureCodec.open(context, directory);
  try {
    await captureRunViews(context, serverControl, codec);
    await captureL15AndC3(context, serverControl, codec);
    await captureBedside(context, serverControl, codec);
    await captureCompact(context, serverControl, codec);
    await captureScreen(context, serverControl, codec);
  } finally {
    await codec.close();
  }

  // Every picture of the set was written, and nothing else is in the folder.
  const written = (await readSet(directory)).map((picture) => picture.fileName).sort();
  expect(written).toEqual(
    allPictures()
      .map((spec) => spec.fileName)
      .sort(),
  );
});
