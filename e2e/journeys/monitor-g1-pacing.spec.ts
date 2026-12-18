import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import {
  LANDSCAPE_VIEWPORT,
  MonitorG1Page,
  PORTRAIT_SCALE_ONE_VIEWPORT,
  setPart,
  startMonitorG1Session,
} from "../pages/monitor-g1.page.js";
import { PATIENT_TICK_MS } from "../support/instructor-connection.js";

import type { G1Viewport } from "../pages/monitor-g1.page.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** How long a device join and the first snapshot may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** The server clock and the page clock move together in steps, as on a running device. */
const STEP_MS = 400;

/** The time between two presses: the server keeps one action of a type for each session time, so two presses never share a millisecond. */
const PRESS_GAP_MS = 100;

/** The capture threshold of the patient: above the 60 mA the device starts with, below the 85 mA the journey raises it to. */
const THRESHOLD_MA = 80;

/** The rate and the current the device starts with (G1-PWR-004). */
const START_RATE = "70";
const START_CURRENT = "60";

/** A device page of MonitorG1 with the run started, and what the journey needs to drive it. */
interface Opened {
  readonly device: MonitorG1Page;
  readonly session: Awaited<ReturnType<typeof startMonitorG1Session>>;
  readonly serverControl: ServerControl;
}

/** Moves the server clock and the page clock together; the pulses run on the page clock. */
async function runFor(opened: Opened, totalMs: number): Promise<void> {
  for (let done = 0; done < totalMs; done += STEP_MS) {
    const step = Math.min(STEP_MS, totalMs - done);
    await opened.serverControl.advanceClock(step);
    await opened.device.advance(step);
  }
}

/** Opens the device page of a new session with the run started and the patient in asystole, so that every complex on the ECG is the device's own. */
async function openDevice(
  page: Page,
  serverControl: ServerControl,
  viewport: G1Viewport,
  pads = true,
): Promise<Opened> {
  const session = await startMonitorG1Session(page, serverControl, true);
  await session.instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("asystole"),
  });
  if (pads) {
    await setPart(session.instructor, "pads", true);
  }
  await setPart(session.instructor, "spo2Probe", true);
  await session.instructor.command({
    type: "setPacingResponse",
    captureThresholdMa: THRESHOLD_MA,
    mechanicalCapture: true,
  });
  const device = new MonitorG1Page(page);
  await device.open(session.created.sessionCode, viewport);
  const opened: Opened = { device, session, serverControl };
  await expect(device.region("pace.state")).toHaveText(pads ? "Off" : "Attach the pads", {
    timeout: JOIN_TIMEOUT_MS,
  });
  await expect(device.region("ecg.trace")).toHaveAttribute("data-trace", pads ? "wave" : "dashed", {
    timeout: JOIN_TIMEOUT_MS,
  });
  await runFor(opened, STEP_MS);
  return opened;
}

/** Presses a stepper button and moves both clocks on, so that the next press has its own session time. */
async function pressStep(opened: Opened, name: string, times: number): Promise<void> {
  for (let press = 0; press < times; press += 1) {
    await opened.device.button(name).click();
    await runFor(opened, PRESS_GAP_MS);
  }
}

test.describe("MonitorG1 pacing journeys", () => {
  for (const [size, viewport] of [
    ["1280 x 720", LANDSCAPE_VIEWPORT],
    ["390 x 912", PORTRAIT_SCALE_ONE_VIEWPORT],
  ] as const) {
    test(`G1-PAC-001 G1-PAC-003 G1-PAC-005 G1-PAC-006 G1-PAC-008 G1-PAC-009 G1-PAC-010 G1-PAC-012 G1-PLT-013 G1-PLT-033 at ${size} pacing is started, the current is raised above the threshold of the instructor, the heart is captured and HR follows, pacing is stopped and the run record holds the pacing rows`, async ({
      page,
      serverControl,
    }) => {
      const opened = await openDevice(page, serverControl, viewport);
      const { device, session } = opened;
      const offBoxes = await device.paceBoxes();
      await expect(device.button("Start pacing")).toBeEnabled();
      await expect(device.region("pace.rateValue")).toHaveText(START_RATE);
      await expect(device.region("pace.curValue")).toHaveText(START_CURRENT);
      await expect(device.region("ecg.number")).toHaveText("0");
      expect(session.instructor.eventsOfType("pacingChanged")).toHaveLength(0);

      await device.button("Start pacing").click();
      await expect(device.region("pace.state")).toHaveText("● Running");
      await expect(device.button("Stop pacing")).toBeEnabled();
      await expect
        .poll(() => session.instructor.eventsOfType("pacingChanged"), { timeout: JOIN_TIMEOUT_MS })
        .toHaveLength(1);
      expect(session.instructor.eventsOfType("pacingChanged")[0]?.payload).toMatchObject({
        on: true,
        rateBpm: 70,
        currentMa: 60,
        mode: "demand",
        paused: false,
      });
      expect(await device.paceBoxes()).toEqual(offBoxes);

      await runFor(opened, 3000);
      const spikes = await device.inkOf("ecg.trace");
      expect(spikes.top).toBe(0);
      expect(spikes.pixels).toBeGreaterThan(0);
      await expect
        .poll(() => session.instructor.snapshot()?.flags.pacingCaptured, {
          timeout: JOIN_TIMEOUT_MS,
        })
        .toBe(false);
      await expect(device.region("ecg.number")).toHaveText("0");

      await pressStep(opened, "Increase current", 5);
      await expect(device.region("pace.curValue")).toHaveText("85");
      await expect
        .poll(() => session.instructor.eventsOfType("pacingChanged"), { timeout: JOIN_TIMEOUT_MS })
        .toHaveLength(6);
      expect(session.instructor.eventsOfType("pacingChanged").at(-1)?.payload).toMatchObject({
        on: true,
        rateBpm: 70,
        currentMa: 85,
      });
      await serverControl.advanceClock(PATIENT_TICK_MS);
      await expect
        .poll(() => session.instructor.snapshot()?.flags.pacingCaptured, {
          timeout: JOIN_TIMEOUT_MS,
        })
        .toBe(true);
      await expect(device.region("ecg.number")).toHaveText("70", { timeout: JOIN_TIMEOUT_MS });
      await expect(device.region("spo2.pulse")).toHaveText("PR 70 /min");
      await runFor(opened, 3000);
      expect(await device.paceBoxes()).toEqual(offBoxes);
      expect(session.instructor.eventsOfType("pacingCaptureChanged").at(-1)?.payload).toMatchObject(
        { captured: true },
      );
      expect(await device.textOf("pace.rateValue")).toBe(START_RATE);

      await device.button("Stop pacing").click();
      await expect(device.region("pace.state")).toHaveText("Off");
      await expect(device.button("Start pacing")).toBeEnabled();
      await expect
        .poll(() => session.instructor.eventsOfType("pacingChanged"), { timeout: JOIN_TIMEOUT_MS })
        .toHaveLength(7);
      expect(session.instructor.eventsOfType("pacingChanged").at(-1)?.payload).toMatchObject({
        on: false,
        rateBpm: 70,
        currentMa: 85,
        mode: "demand",
        paused: false,
      });
      await serverControl.advanceClock(PATIENT_TICK_MS);
      await expect
        .poll(() => session.instructor.snapshot()?.flags.pacingCaptured, {
          timeout: JOIN_TIMEOUT_MS,
        })
        .toBe(false);
      await expect(device.region("ecg.number")).toHaveText("0", { timeout: JOIN_TIMEOUT_MS });
      expect(await device.paceBoxes()).toEqual(offBoxes);
      expect(session.instructor.eventsOfType("pacingCaptureChanged").at(-1)?.payload).toMatchObject(
        { captured: false },
      );
    });
  }

  test("G1-PAC-002 G1-PAC-003 G1-PAC-004 G1-PAC-006 the steppers go to the ends of their ranges and stay there, stay enabled, and send nothing while pacing is off", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    const { device, session } = opened;
    const steppers = ["Decrease rate", "Increase rate", "Decrease current", "Increase current"];
    for (let press = 0; press < 13; press += 1) {
      await device.button("Increase rate").click();
    }
    await expect(device.region("pace.rateValue")).toHaveText("180");
    for (let press = 0; press < 42; press += 1) {
      await device.button("Increase current").click();
    }
    await expect(device.region("pace.curValue")).toHaveText("200");
    for (const name of steppers) {
      await expect(device.button(name)).toBeEnabled();
    }
    for (let press = 0; press < 16; press += 1) {
      await device.button("Decrease rate").click();
    }
    await expect(device.region("pace.rateValue")).toHaveText("30");
    for (let press = 0; press < 42; press += 1) {
      await device.button("Decrease current").click();
    }
    await expect(device.region("pace.curValue")).toHaveText("0");
    for (const name of steppers) {
      await expect(device.button(name)).toBeEnabled();
    }
    await runFor(opened, STEP_MS);
    expect(session.instructor.eventsOfType("pacingChanged")).toHaveLength(0);

    await device.button("Start pacing").click();
    await expect
      .poll(() => session.instructor.eventsOfType("pacingChanged"), { timeout: JOIN_TIMEOUT_MS })
      .toHaveLength(1);
    expect(session.instructor.eventsOfType("pacingChanged")[0]?.payload).toMatchObject({
      on: true,
      rateBpm: 30,
      currentMa: 0,
    });
  });

  test("G1-PAC-001 G1-PAC-005 G1-PAC-011 OQ-2581 pacing cannot start without the pads and the device asks for them; the pads taken off stop it, the stop is sent and the pads put back do not start it", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT, false);
    const { device, session } = opened;
    const offBoxes = await device.paceBoxes();
    await expect(device.button("Start pacing")).toBeDisabled();
    expect(session.instructor.eventsOfType("pacingChanged")).toHaveLength(0);

    await setPart(session.instructor, "pads", true);
    await expect(device.region("pace.state")).toHaveText("Off", { timeout: JOIN_TIMEOUT_MS });
    await device.button("Start pacing").click();
    await expect(device.region("pace.state")).toHaveText("● Running");
    await expect
      .poll(() => session.instructor.eventsOfType("pacingChanged"), { timeout: JOIN_TIMEOUT_MS })
      .toHaveLength(1);
    await runFor(opened, 1000);
    await device.button("Charge").click();
    await runFor(opened, 2600);
    await expect(device.button("Disarm")).toBeEnabled();
    await expect(device.region("pace.state")).toHaveText("● Running");

    await setPart(session.instructor, "pads", false);
    await expect(device.region("pace.state")).toHaveText("Attach the pads", {
      timeout: JOIN_TIMEOUT_MS,
    });
    await expect(device.region("defi.status")).toHaveText("Attach the pads");
    await expect(device.button("Start pacing")).toBeDisabled();
    await expect
      .poll(() => session.instructor.eventsOfType("pacingChanged"), { timeout: JOIN_TIMEOUT_MS })
      .toHaveLength(2);
    expect(session.instructor.eventsOfType("pacingChanged").at(-1)?.payload).toMatchObject({
      on: false,
      rateBpm: 70,
      currentMa: 60,
    });
    expect(await device.paceBoxes()).toEqual(offBoxes);

    await setPart(session.instructor, "pads", true);
    await expect(device.region("pace.state")).toHaveText("Off", { timeout: JOIN_TIMEOUT_MS });
    await runFor(opened, 1000);
    await expect(device.button("Start pacing")).toBeEnabled();
    expect(session.instructor.eventsOfType("pacingChanged")).toHaveLength(2);
  });

  test("G1-SYN-004 OQ-2612 G1-SYN-003 G1-SYN-005 in asystole the sync markers stand only on the paced complexes of the device's own capturing pulses and a synchronised shock is delivered at one", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT);
    const { device, session } = opened;
    await pressStep(opened, "Increase current", 5);
    await device.button("Start pacing").click();
    await runFor(opened, 1000);
    await expect
      .poll(() => session.instructor.eventsOfType("pacingChanged"), { timeout: JOIN_TIMEOUT_MS })
      .toHaveLength(1);
    await serverControl.advanceClock(PATIENT_TICK_MS);
    await expect(device.region("ecg.number")).toHaveText("70", { timeout: JOIN_TIMEOUT_MS });

    await device.button("SYNC off").click();
    await expect(device.button("SYNC on")).toBeVisible();
    await runFor(opened, 3000);
    const markers = await device.markerInk();
    expect(markers.pixels).toBeGreaterThan(0);
    expect(markers.top).toBe(0);
    expect(markers.bottom).toBe(10);

    await device.button("Charge").click();
    await runFor(opened, 2600);
    await expect(device.button("Disarm")).toBeEnabled();
    await device.button("SHOCK").click();
    await runFor(opened, 1000);
    await expect(device.region("defi.status")).toHaveText("Sync shock delivered: 200 J");
    await expect
      .poll(() => session.instructor.eventsOfType("defibrillate"), { timeout: JOIN_TIMEOUT_MS })
      .toHaveLength(1);
    expect(session.instructor.eventsOfType("defibrillate")[0]?.payload).toMatchObject({
      synchronized: true,
      shockNumber: 1,
    });
    await expect(device.region("pace.state")).toHaveText("● Running");
  });
});
