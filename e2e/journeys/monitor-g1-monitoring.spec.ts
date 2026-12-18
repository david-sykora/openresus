import { RhythmIdSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import {
  LANDSCAPE_VIEWPORT,
  MonitorG1Page,
  PORTRAIT_SCALE_ONE_VIEWPORT,
  setEcgCable,
  setPart,
  startMonitorG1Session,
} from "../pages/monitor-g1.page.js";

import type { G1Part, G1Viewport, Ink } from "../pages/monitor-g1.page.js";
import type { ServerControl } from "../support/server-control.js";
import type { Page } from "@playwright/test";

/** How long a device join and the first snapshot may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** The sweeps are drawn in steps, as on a running device. */
const STEP_MS = 400;

/** The colours of the rows as the canvas gives them (`#047857`, `#1d4ed8`, `#a16207`). */
const ECG_COLOUR = "rgb(4, 120, 87)";
const SPO2_COLOUR = "rgb(29, 78, 216)";
const CO2_COLOUR = "rgb(161, 98, 7)";

/** The channels of an `rgb(r, g, b)` colour. */
function channelsOf(colour: string): readonly number[] {
  return [...colour.matchAll(/\d+/gu)].map((match) => Number(match[0]));
}

/**
 * Whether two colours are the same to the canvas: an anti-aliased pixel of a thin line is stored
 * premultiplied and comes back a few levels off.
 */
function sameColour(actual: string, expected: string): boolean {
  const wanted = channelsOf(expected);
  return channelsOf(actual).every(
    (channel, index) => Math.abs(channel - (wanted.at(index) ?? -99)) <= 3,
  );
}

/** What the write point may differ from its place by: the erase bar, the round caps and the whole pixels. */
const EDGE_TOLERANCE_PX = 16;

/** A device page of a new session of MonitorG1 and the connection of the instructor. */
interface OpenedG1 {
  readonly device: MonitorG1Page;
  readonly session: Awaited<ReturnType<typeof startMonitorG1Session>>;
  readonly serverControl: ServerControl;
}

/** Opens the device page of a new session of MonitorG1 with some parts attached before the page loads. */
async function openDevice(
  page: Page,
  serverControl: ServerControl,
  viewport: G1Viewport,
  parts: readonly G1Part[],
): Promise<OpenedG1> {
  const session = await startMonitorG1Session(page, serverControl, false);
  for (const part of parts) {
    await setPart(session.instructor, part, true);
  }
  const device = new MonitorG1Page(page);
  await device.open(session.created.sessionCode, viewport);
  return { device, session, serverControl };
}

/** Moves the server clock and the page clock together in steps, so the sweeps are drawn as on a running device. */
async function runFor(opened: OpenedG1, totalMs: number): Promise<void> {
  for (let done = 0; done < totalMs; done += STEP_MS) {
    const step = Math.min(STEP_MS, totalMs - done);
    await opened.serverControl.advanceClock(step);
    await opened.device.advance(step);
  }
}

/** The ECG, the pleth and the capnogram of a patient with everything attached. */
const EVERYTHING: readonly G1Part[] = ["pads", "spo2Probe", "co2Line"];

test.describe("MonitorG1 ECG, SpO2 and CO2 journeys", () => {
  test("G1-ECG-001 G1-ECG-002 G1-ECG-003 G1-ECG-006 G1-ECG-007 the instructor takes the pads and the cable off and puts them on: the chosen source draws or shows a dashed baseline, HR follows, the lead buttons keep their look and stay enabled", async ({
    page,
    serverControl,
  }) => {
    const { device, session } = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT, [
      "spo2Probe",
      "co2Line",
    ]);
    const trace = device.region("ecg.trace");
    const heartRate = device.region("ecg.number");
    await expect(device.button("Pads")).toHaveAttribute("aria-pressed", "true");
    await expect(device.button("II")).toHaveAttribute("aria-pressed", "false");
    await expect(trace).toHaveAttribute("data-trace", "dashed");
    await expect(heartRate).toHaveText("–");
    await setPart(session.instructor, "pads", true);
    await expect(trace).toHaveAttribute("data-trace", "wave", { timeout: JOIN_TIMEOUT_MS });
    await expect(heartRate).toHaveText("80");
    // II needs the cable: with only the pads on the patient it is a missing source.
    await device.button("II").click();
    await expect(device.button("II")).toHaveAttribute("aria-pressed", "true");
    await expect(device.button("Pads")).toHaveAttribute("aria-pressed", "false");
    await expect(trace).toHaveAttribute("data-trace", "dashed");
    await expect(heartRate).toHaveText("–");
    await expect(device.button("Pads")).toBeEnabled();
    await expect(device.button("II")).toBeEnabled();
    await setEcgCable(session.instructor, "limb3");
    await expect(trace).toHaveAttribute("data-trace", "wave");
    await expect(heartRate).toHaveText("80");
    // The electrodes of lead II are RA and LL; the other electrodes do not matter.
    await setEcgCable(session.instructor, "limb3", ["LL"]);
    await expect(trace).toHaveAttribute("data-trace", "dashed");
    await setEcgCable(session.instructor, "limb3", ["RA"]);
    await expect(trace).toHaveAttribute("data-trace", "dashed");
    await setEcgCable(session.instructor, "limb5", ["LA", "RL"]);
    await expect(trace).toHaveAttribute("data-trace", "wave");
    await expect(heartRate).toHaveText("80");
    // Pads is a source of its own: the pads draw while the cable is off.
    await setEcgCable(session.instructor, "none");
    await expect(trace).toHaveAttribute("data-trace", "dashed");
    await device.button("Pads").click();
    await expect(device.button("Pads")).toHaveAttribute("aria-pressed", "true");
    await expect(trace).toHaveAttribute("data-trace", "wave");
    await expect(heartRate).toHaveText("80");
    await setPart(session.instructor, "pads", false);
    await expect(trace).toHaveAttribute("data-trace", "dashed");
    await expect(heartRate).toHaveText("–");
    // A press on the pressed button changes nothing.
    await device.button("Pads").click();
    await expect(device.button("Pads")).toHaveAttribute("aria-pressed", "true");
  });

  test("G1-SPO-001 G1-SPO-003 G1-SPO-004 G1-PLT-001 the probe off, then a patient without a pulse: a dashed baseline, SpO2 and PR read the en dash; the probe on and a pulse again draws the pleth", async ({
    page,
    serverControl,
  }) => {
    const { device, session } = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT, ["pads"]);
    const trace = device.region("spo2.trace");
    await expect(device.region("ecg.number")).toHaveText("80", { timeout: JOIN_TIMEOUT_MS });
    await expect(trace).toHaveAttribute("data-trace", "dashed");
    await expect(device.region("spo2.number")).toHaveText("–");
    await expect(device.region("spo2.pulse")).toHaveText("PR – /min");
    await setPart(session.instructor, "spo2Probe", true);
    await expect(trace).toHaveAttribute("data-trace", "wave");
    await expect(device.region("spo2.number")).toHaveText("98");
    await expect(device.region("spo2.pulse")).toHaveText("PR 80 /min");
    await session.instructor.command({
      type: "setRhythm",
      rhythmId: RhythmIdSchema.parse("vf-coarse"),
    });
    await expect(trace).toHaveAttribute("data-trace", "dashed");
    await expect(device.region("spo2.number")).toHaveText("–");
    await expect(device.region("spo2.pulse")).toHaveText("PR – /min");
    await session.instructor.command({
      type: "setRhythm",
      rhythmId: RhythmIdSchema.parse("sinus"),
      rateBpm: 80,
    });
    await expect(trace).toHaveAttribute("data-trace", "wave");
    await expect(device.region("spo2.pulse")).toHaveText("PR 80 /min");
    await setPart(session.instructor, "spo2Probe", false);
    await expect(trace).toHaveAttribute("data-trace", "dashed");
    await expect(device.region("ecg.number")).toHaveText("80");
  });

  test("G1-CO2-001 G1-CO2-003 G1-CO2-004 the sampling line off and on: a dashed baseline with the en dash, then the capnogram with EtCO2 and RR", async ({
    page,
    serverControl,
  }) => {
    const { device, session } = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT, [
      "pads",
      "spo2Probe",
    ]);
    const trace = device.region("co2.trace");
    await expect(device.region("spo2.number")).toHaveText("98", { timeout: JOIN_TIMEOUT_MS });
    await expect(trace).toHaveAttribute("data-trace", "dashed");
    await expect(device.region("co2.number")).toHaveText("–");
    await expect(device.region("co2.resp")).toHaveText("RR – /min");
    await setPart(session.instructor, "co2Line", true);
    await expect(trace).toHaveAttribute("data-trace", "wave");
    await expect(device.region("co2.number")).toHaveText("38");
    await expect(device.region("co2.resp")).toHaveText("RR 16 /min");
    await setPart(session.instructor, "co2Line", false);
    await expect(trace).toHaveAttribute("data-trace", "dashed");
    await expect(device.region("co2.number")).toHaveText("–");
    await expect(device.region("spo2.number")).toHaveText("98");
  });

  test("G1-ECG-007 G1-SPO-003 G1-SPO-004 G1-CO2-003 G1-CO2-004 G1-ECG-010 the instructor changes the vitals and the numbers follow at once, whatever their value: no hold, no alarm", async ({
    page,
    serverControl,
  }) => {
    const { device, session } = await openDevice(
      page,
      serverControl,
      LANDSCAPE_VIEWPORT,
      EVERYTHING,
    );
    await expect(device.region("ecg.number")).toHaveText("80", { timeout: JOIN_TIMEOUT_MS });
    await session.instructor.command({
      type: "setVitals",
      vitals: { hr: 148, spo2: 71, etco2: 12, rr: 31 },
      transitionMs: 0,
    });
    await expect(device.region("ecg.number")).toHaveText("148");
    await expect(device.region("spo2.number")).toHaveText("71");
    await expect(device.region("spo2.pulse")).toHaveText("PR 148 /min");
    await expect(device.region("co2.number")).toHaveText("12");
    await expect(device.region("co2.resp")).toHaveText("RR 31 /min");
    // Every number keeps the colour of its row whatever its value (G1-ECG-010).
    const colourOf = (region: string): Promise<string> =>
      device.region(region).evaluate((element) => getComputedStyle(element).color);
    expect(await colourOf("ecg.number")).toBe(ECG_COLOUR);
    expect(await colourOf("spo2.number")).toBe(SPO2_COLOUR);
    expect(await colourOf("co2.number")).toBe(CO2_COLOUR);
    await session.instructor.command({
      type: "setVitals",
      vitals: { hr: 40, spo2: 96, etco2: 38, rr: 12 },
      transitionMs: 0,
    });
    await expect(device.region("ecg.number")).toHaveText("40");
    await expect(device.region("co2.resp")).toHaveText("RR 12 /min");
    expect(await colourOf("ecg.number")).toBe(ECG_COLOUR);
  });
});

/** The ink of the three bands. */
interface BandInks {
  readonly ecg: Ink;
  readonly spo2: Ink;
  readonly co2: Ink;
}

/** Reads the ink of the three bands. */
async function inksOf(device: MonitorG1Page): Promise<BandInks> {
  return {
    ecg: await device.inkOf("ecg.trace"),
    spo2: await device.inkOf("spo2.trace"),
    co2: await device.inkOf("co2.trace"),
  };
}

test.describe("MonitorG1 sweeps in the browser", () => {
  test("G1-ECG-005 G1-SPO-002 G1-CO2-002 G1-STG-005 G1-STG-006 G1-SCR-018 in the landscape stage the ECG and the pleth write 320 px in 2 s and the capnogram 160 px, each in the colour of its row", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT, EVERYTHING);
    await expect(opened.device.region("ecg.number")).toHaveText("80", {
      timeout: JOIN_TIMEOUT_MS,
    });
    await expect(opened.device.sweepCanvases()).toHaveCount(3);
    await runFor(opened, 2000);
    const { ecg, spo2, co2 } = await inksOf(opened.device);
    expect(ecg.band).toEqual({ width: 638, height: 134 });
    expect(spo2.band).toEqual({ width: 638, height: 106 });
    expect(co2.band).toEqual({ width: 638, height: 107 });
    expect(ecg.left).toBeLessThan(4);
    expect(ecg.right).toBeCloseTo(320, -1);
    expect(Math.abs(ecg.right - 320)).toBeLessThan(EDGE_TOLERANCE_PX);
    expect(Math.abs(spo2.right - 320)).toBeLessThan(EDGE_TOLERANCE_PX);
    expect(Math.abs(co2.right - 160)).toBeLessThan(EDGE_TOLERANCE_PX);
    expect(sameColour(ecg.colour, ECG_COLOUR), ecg.colour).toBe(true);
    expect(sameColour(spo2.colour, SPO2_COLOUR), spo2.colour).toBe(true);
    expect(sameColour(co2.colour, CO2_COLOUR), co2.colour).toBe(true);
    // The waves stay inside their bands and rise above their baselines (60 %, 82 % and 88 %).
    for (const [ink, baseline] of [
      [ecg, 0.6 * 134],
      [spo2, 0.82 * 106],
      [co2, 0.88 * 107],
    ] as const) {
      expect(ink.top).toBeGreaterThanOrEqual(0);
      expect(ink.bottom).toBeLessThanOrEqual(ink.band.height);
      expect(ink.top).toBeLessThan(baseline - 8);
    }
  });

  test("G1-STG-005 G1-ECG-009 the sweep speed does not depend on the viewport: a window of 1920 x 1080 writes the same logical width in the same time, only the pixels are more", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, { width: 1920, height: 1080 }, EVERYTHING);
    await expect(opened.device.region("ecg.number")).toHaveText("80", {
      timeout: JOIN_TIMEOUT_MS,
    });
    await runFor(opened, 2000);
    const { ecg, co2 } = await inksOf(opened.device);
    expect(ecg.scale).toBeCloseTo(1.5, 6);
    expect(Math.abs(ecg.right - 320)).toBeLessThan(EDGE_TOLERANCE_PX);
    expect(Math.abs(co2.right - 160)).toBeLessThan(EDGE_TOLERANCE_PX);
  });

  test("G1-ECG-006 G1-SPO-001 G1-CO2-001 G1-ECG-009 a source that is taken off is a dashed baseline across its whole band at once, a source that is put on sweeps again from the write point", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT, EVERYTHING);
    const { device, session } = opened;
    await expect(device.region("ecg.number")).toHaveText("80", { timeout: JOIN_TIMEOUT_MS });
    await runFor(opened, 1200);
    await setPart(session.instructor, "pads", false);
    await setPart(session.instructor, "co2Line", false);
    await expect(device.region("ecg.trace")).toHaveAttribute("data-trace", "dashed");
    await expect(device.region("co2.trace")).toHaveAttribute("data-trace", "dashed");
    await runFor(opened, 32);
    const dashed = await inksOf(device);
    for (const ink of [dashed.ecg, dashed.co2]) {
      expect(ink.left).toBeLessThan(2);
      expect(ink.right).toBeGreaterThan(ink.band.width - 2);
      // One line of 2.75 px with gaps: half of the columns have ink.
      expect(ink.bottom - ink.top).toBeLessThan(5);
      expect(ink.columns / (ink.band.width * ink.scale)).toBeGreaterThan(0.4);
      expect(ink.columns / (ink.band.width * ink.scale)).toBeLessThan(0.6);
    }
    expect(sameColour(dashed.ecg.colour, ECG_COLOUR), dashed.ecg.colour).toBe(true);
    expect(dashed.ecg.top).toBeCloseTo(0.6 * 134 - 1.4, -1);
    // The pleth went on, so it is not a baseline.
    expect(dashed.spo2.bottom - dashed.spo2.top).toBeGreaterThan(5);
    await setPart(session.instructor, "pads", true);
    await expect(device.region("ecg.trace")).toHaveAttribute("data-trace", "wave");
    await runFor(opened, 400);
    const back = await device.inkOf("ecg.trace");
    expect(back.bottom - back.top).toBeGreaterThan(5);
  });

  test("G1-STG-004 G1-ECG-005 G1-STG-005 the orientation switch restarts every sweep at the left edge of its new band: 57.5 px in 1 s in the portrait stage, the bands of the portrait table", async ({
    page,
    serverControl,
  }) => {
    const opened = await openDevice(page, serverControl, LANDSCAPE_VIEWPORT, EVERYTHING);
    const { device } = opened;
    await expect(device.region("ecg.number")).toHaveText("80", { timeout: JOIN_TIMEOUT_MS });
    await runFor(opened, 2000);
    await device.resize(PORTRAIT_SCALE_ONE_VIEWPORT);
    await expect(device.root()).toHaveAttribute("data-orientation", "portrait");
    await runFor(opened, 32);
    const restarted = await inksOf(device);
    expect(restarted.ecg.band).toEqual({ width: 228, height: 58 });
    expect(restarted.spo2.band).toEqual({ width: 228, height: 57 });
    expect(restarted.co2.band).toEqual({ width: 228, height: 57 });
    expect(restarted.ecg.right).toBeLessThan(EDGE_TOLERANCE_PX);
    await runFor(opened, 1000);
    const later = await inksOf(device);
    expect(Math.abs(later.ecg.right - 57.5)).toBeLessThan(EDGE_TOLERANCE_PX);
    expect(Math.abs(later.spo2.right - 57.5)).toBeLessThan(EDGE_TOLERANCE_PX);
    expect(Math.abs(later.co2.right - 28.75)).toBeLessThan(EDGE_TOLERANCE_PX);
  });
});
