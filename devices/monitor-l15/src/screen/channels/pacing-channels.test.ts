import { cleanup, render } from "@solidjs/testing-library";
import { createComponent, createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { PatientSnapshot } from "@openresus/protocol";

import { send, snapshotOf } from "../../machine/harness.test-support.js";
import { pacingOverlayOf } from "../../machine/index.js";
import { pacingNow, pacerOf, pulseTimes } from "../../machine/pacer-rig.test-support.js";
import { qrs } from "../../machine/sync-rig.test-support.js";
import { createQrsDetector } from "../../monitoring/qrs-detector.js";
import { showPatient } from "../../monitoring/rig.test-support.js";
import { factoryProfile } from "../../setup-profile.js";
import { monitoringWith, profileWithChannels } from "../monitoring.test-support.js";
import { ASYSTOLE_RHYTHM, patientWith } from "../patient.test-support.js";
import { FULL_COLOUR_PALETTE, HIGH_CONTRAST_PALETTE } from "../theme.js";
import {
  ECG_PX_PER_MV,
  ECG_REST_SHARE,
  ECG_SPEED_MM_PER_S,
  PACE_MARKER,
  PX_PER_MM,
  SENSE_BAR,
} from "./channel-geometry.js";
import { planChannels } from "./channel-plan.js";
import { createEcgSampler, createPlethSampler, fixedLead } from "./channel-samplers.js";
import { ChannelLayer } from "./ChannelLayer.js";
import { createPacerMarkerSource, joinMarkerSources } from "./pacer-markers.js";
import {
  canvasAtTop,
  installRecordingCanvas,
  restoreCanvas,
} from "./recording-canvas.test-support.js";

import type { Harness } from "../../machine/harness.test-support.js";
import type { MachineSnapshot } from "../../machine/index.js";
import type { PatientOverrides } from "../patient.test-support.js";
import type { SamplerSources } from "./channel-samplers.js";
import type { RecordedCanvas, RecordedFill } from "./recording-canvas.test-support.js";

/** A frame trigger the test fires by hand. */
class ManualScheduler implements FrameScheduler {
  private readonly callbacks = new Map<number, () => void>();
  private next = 1;

  request(callback: () => void): number {
    this.callbacks.set(this.next, callback);
    this.next += 1;
    return this.next - 1;
  }

  cancel(handle: number): void {
    this.callbacks.delete(handle);
  }

  fire(): void {
    const pending = [...this.callbacks.values()];
    this.callbacks.clear();
    for (const callback of pending) {
      callback();
    }
  }
}

const CHANNEL_1 = 17;
/** The left edge and the width of channel 1 (L15-SCR-016). */
const CHANNEL_LEFT = 126;
const CHANNEL_WIDTH = 514;
/** The rest line of channel 1 on the screen: top of the channel plus 62 % of its 143 px (OQ-262). */
const BASELINE_Y = CHANNEL_1 + Math.round(143 * ECG_REST_SHARE);
/** The pale green-white of the pace marker and the sense bar in full colour (L15-PAC-013, OQ-344). */
const PACE_GREEN_WHITE = "#E0F5D8";
/** Time between two frames of the test, in milliseconds. */
const FRAME_MS = 100;
/** The rate and the current of the pacer of these tests: 60 PPM, 50 mA (below the threshold of 70 mA). */
const PACING_50_MA = { ...factoryProfile.pacing, ratePpm: 60, currentMa: 50 };
const PACING_80_MA = { ...PACING_50_MA, currentMa: 80 };
/** A patient in asystole, so that nothing but the pacer makes a complex. */
const ASYSTOLE: PatientOverrides = { rhythm: ASYSTOLE_RHYTHM };

let canvases: readonly RecordedCanvas[] = [];

beforeEach(() => {
  canvases = installRecordingCanvas();
});

afterEach(() => {
  cleanup();
  restoreCanvas();
});

interface Fixture {
  readonly harness: Harness;
  readonly frame: (times?: number) => void;
}

/** A device with the pacer on and channel 1 drawn by the real channel layer on a recording canvas. */
function pacingChannel(
  overrides: PatientOverrides,
  pacing = PACING_50_MA,
  channelOverrides: PatientOverrides = overrides,
): Fixture {
  const setup = { ...profileWithChannels("none", "none"), pacing };
  const harness = pacingNow(overrides, { setup });
  const [snapshot, setSnapshot] = createSignal<MachineSnapshot>(snapshotOf(harness));
  const [patient] = createSignal<PatientSnapshot | undefined>(patientWith(channelOverrides));
  harness.actor.subscribe((next) => {
    setSnapshot(next);
  });
  const scheduler = new ManualScheduler();
  render(() =>
    createComponent(ChannelLayer, { snapshot, patient, clock: harness.clock, scheduler }),
  );
  return {
    harness,
    frame: (times = 1): void => {
      for (let count = 0; count < times; count += 1) {
        harness.clock.advanceBy(FRAME_MS);
        scheduler.fire();
      }
    },
  };
}

function fillsOf(): readonly RecordedFill[] {
  const entry = canvasAtTop(canvases, CHANNEL_1);
  if (entry === undefined) {
    throw new Error("No canvas for channel 1");
  }
  return entry.context.fills;
}

/** The width and the height of a marker in px. */
interface FillSize {
  readonly width: number;
  readonly height: number;
}

function sizeOf(fill: RecordedFill): FillSize {
  const xs = fill.points.map((point) => point.x);
  const ys = fill.points.map((point) => point.y);
  return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

/** The left edge a glyph of a width gets for a marker at a session time: the column of the trace there, centred. */
function leftEdgeAt(atMs: number, glyphWidthPx: number): number {
  const pxPerMs = (ECG_SPEED_MM_PER_S * PX_PER_MM) / 1000;
  const travelled = atMs * pxPerMs;
  const lap = Math.floor(travelled / CHANNEL_WIDTH);
  return Math.floor(CHANNEL_LEFT + travelled - lap * CHANNEL_WIDTH) - Math.floor(glyphWidthPx / 2);
}

function paceFills(): readonly RecordedFill[] {
  return fillsOf().filter((fill) => sizeOf(fill).height === PACE_MARKER.heightPx);
}

function senseFills(): readonly RecordedFill[] {
  return fillsOf().filter((fill) => sizeOf(fill).width === SENSE_BAR.widthPx);
}

describe("L15-PAC-013 L15-PAC-029 the pacer marker source", () => {
  const source = createPacerMarkerSource(
    { paceMs: () => [100, 200, 300], senseMs: () => [150, 250] },
    PACE_GREEN_WHITE,
  );

  it("L15-PAC-013 OQ-163 OQ-344 gives a pace marker of 40 px, one column wide, from the baseline upward", () => {
    const paces = source(100, 300).filter((marker) => marker.glyph.kind === "verticalLine");
    expect(paces.map((marker) => marker.atMs)).toEqual([100, 200]);
    expect(paces[0]?.glyph).toEqual({ kind: "verticalLine", heightPx: 40, centredOnTrace: false });
    expect(paces.every((marker) => marker.colour === PACE_GREEN_WHITE)).toBe(true);
  });

  it("L15-PAC-029 OQ-163 OQ-344 gives a sense bar of 8 x 2 px centred on the trace", () => {
    const bars = source(100, 300).filter((marker) => marker.glyph.kind === "bar");
    expect(bars.map((marker) => marker.atMs)).toEqual([150, 250]);
    expect(bars[0]?.glyph).toEqual({ kind: "bar", widthPx: 8, heightPx: 2 });
  });

  it("L15-PAC-013 gives the markers with from <= time < to and nothing for an empty range", () => {
    expect(source(200, 300).map((marker) => marker.atMs)).toEqual([200, 250]);
    expect(source(300, 300)).toEqual([]);
    expect(source(301, 1000)).toEqual([]);
  });

  it("L15-PAC-013 joins the sources of the pacer and of Sync mode", () => {
    const other = createPacerMarkerSource({ paceMs: () => [900], senseMs: () => [] }, "#fff");
    const joined = joinMarkerSources([source, other]);
    expect(joined(0, 1000).map((marker) => marker.atMs)).toEqual([100, 200, 300, 150, 250, 900]);
  });
});

describe("L15-PAC-013 pace markers on channel 1", () => {
  it("L15-PAC-013 OQ-344 draws a pace marker of 1 x 40 px in pale green-white at every delivered pulse", () => {
    const fixture = pacingChannel(ASYSTOLE);
    fixture.frame(45);
    const pulses = pulseTimes(fixture.harness);
    expect(pulses.length).toBeGreaterThanOrEqual(4);
    const fills = paceFills();
    expect(fills).toHaveLength(pulses.length);
    for (const fill of fills) {
      expect(fill.colour).toBe(PACE_GREEN_WHITE);
      expect(sizeOf(fill)).toEqual({ width: 1, height: PACE_MARKER.heightPx });
    }
  });

  it("L15-PAC-013 the marker rises from the baseline of channel 1, in the column of its pulse", () => {
    const fixture = pacingChannel(ASYSTOLE);
    fixture.frame(25);
    const [first] = pulseTimes(fixture.harness);
    const fill = paceFills().at(0);
    expect(first).toBeDefined();
    expect(fill).toBeDefined();
    const ys = fill?.points.map((point) => point.y) ?? [];
    const xs = fill?.points.map((point) => point.x) ?? [];
    expect(Math.max(...ys)).toBe(BASELINE_Y);
    expect(Math.min(...ys)).toBe(BASELINE_Y - PACE_MARKER.heightPx);
    expect(Math.min(...xs)).toBe(leftEdgeAt(first ?? 0, 1));
  });

  it("L15-PAC-013 draws the marker whether or not the pulse captures: with and without pacingCaptured", () => {
    for (const pacingCaptured of [false, true]) {
      const overrides: PatientOverrides = { ...ASYSTOLE, flags: { pacingCaptured } };
      const fixture = pacingChannel(overrides, PACING_80_MA);
      fixture.frame(25);
      expect(paceFills().length, String(pacingCaptured)).toBe(pulseTimes(fixture.harness).length);
      cleanup();
      canvases = installRecordingCanvas();
    }
  });

  it("L15-PAC-013 draws nothing at 0 mA, where no pulse is delivered", () => {
    const fixture = pacingChannel(ASYSTOLE, { ...PACING_50_MA, currentMa: 0 });
    fixture.frame(30);
    expect(pulseTimes(fixture.harness)).toEqual([]);
    expect(paceFills()).toEqual([]);
  });

  it("L15-PAC-013 the pulse itself is not in the trace (L15-PAC-004): the ECG stays near the baseline", () => {
    const fixture = pacingChannel(ASYSTOLE);
    fixture.frame(25);
    const entry = canvasAtTop(canvases, CHANNEL_1);
    const highest = Math.min(
      ...(entry?.context.traced() ?? []).flatMap((stroke) => [stroke.y1, stroke.y2]),
    );
    // A 2 mV spike would rise 2 * ECG_PX_PER_MV px above the baseline.
    expect(BASELINE_Y - highest).toBeLessThan(ECG_PX_PER_MV);
  });

  it("L15-PAC-013 OQ-344 draws no pace marker while channel 1 shows the dashed baseline", () => {
    const lost: PatientOverrides = {
      ...ASYSTOLE,
      attachments: { ecgLeads: { set: "limb5", off: ["RA"] } },
    };
    const fixture = pacingChannel(ASYSTOLE, PACING_50_MA, lost);
    showPatient(fixture.harness, lost);
    fixture.frame(40);
    expect(pacerOf(fixture.harness).pulses.length).toBeGreaterThan(0);
    expect(paceFills()).toEqual([]);
  });

  it("L15-PAC-013 OQ-344 the plan gives the markers the pale green-white in full colour and the trace colour in high contrast", () => {
    const inputs = {
      settings: snapshotOf(pacingNow(ASYSTOLE)).context.settings,
      monitoring: monitoringWith(),
      patient: patientWith(ASYSTOLE),
    };
    const full = planChannels({ ...inputs, palette: FULL_COLOUR_PALETTE }).at(0);
    const contrast = planChannels({ ...inputs, palette: HIGH_CONTRAST_PALETTE }).at(0);
    expect(full?.paceMarkerColour).toBe(PACE_GREEN_WHITE);
    expect(contrast?.paceMarkerColour).toBe(HIGH_CONTRAST_PALETTE.traces.ecg);
    expect(contrast?.colour).toBe(contrast?.paceMarkerColour);
  });
});

describe("L15-PAC-029 sense bars on channel 1", () => {
  it("L15-PAC-029 OQ-344 draws a bar of 8 x 2 px in pale green-white at the R peak of a sensed QRS, also at 0 mA", () => {
    const fixture = pacingChannel(ASYSTOLE, { ...PACING_50_MA, currentMa: 0 });
    fixture.frame(3);
    qrs(fixture.harness);
    fixture.frame(5);
    const bars = senseFills();
    expect(bars).toHaveLength(1);
    expect(bars[0]?.colour).toBe(PACE_GREEN_WHITE);
    expect(sizeOf(bars[0] ?? { colour: "", points: [] })).toEqual({
      width: SENSE_BAR.widthPx,
      height: SENSE_BAR.heightPx,
    });
  });

  it("L15-PAC-029 the bar is centred on the R peak: half of the QRS after the onset", () => {
    const fixture = pacingChannel(ASYSTOLE, { ...PACING_50_MA, currentMa: 0 });
    fixture.frame(3);
    const onsetMs = fixture.harness.clock.now();
    qrs(fixture.harness);
    fixture.frame(5);
    const xs =
      senseFills()
        .at(0)
        ?.points.map((point) => point.x) ?? [];
    expect(Math.min(...xs)).toBe(leftEdgeAt(onsetMs + 45, SENSE_BAR.widthPx));
  });

  it("L15-PAC-029 draws one bar for each sensed QRS and none for a QRS while the pacer is off", () => {
    const fixture = pacingChannel(ASYSTOLE, { ...PACING_50_MA, currentMa: 0 });
    for (let beat = 0; beat < 3; beat += 1) {
      qrs(fixture.harness);
      fixture.frame(8);
    }
    expect(senseFills()).toHaveLength(3);
    send(fixture.harness, { type: "press.pacer" });
    qrs(fixture.harness);
    fixture.frame(8);
    expect(senseFills()).toHaveLength(3);
  });

  it("L15-PAC-029 OQ-341 draws no bar when channel 1 has no ECG source", () => {
    const lost: PatientOverrides = {
      ...ASYSTOLE,
      attachments: { ecgLeads: { set: "limb5", off: ["RA"] } },
    };
    const fixture = pacingChannel(ASYSTOLE, { ...PACING_50_MA, currentMa: 0 }, lost);
    showPatient(fixture.harness, lost);
    fixture.frame(8);
    qrs(fixture.harness);
    fixture.frame(8);
    expect(senseFills()).toEqual([]);
  });

  it("L15-PAC-029 OQ-347 records a bar for each QRS the detector reports, a captured paced complex too", () => {
    const overrides: PatientOverrides = { ...ASYSTOLE, flags: { pacingCaptured: true } };
    const harness = pacingNow(overrides, {
      setup: { ...profileWithChannels("none", "none"), pacing: PACING_80_MA },
    });
    const detector = createQrsDetector({
      clock: harness.clock,
      patient: () => patientWith(overrides),
      pacing: () => pacingOverlayOf(snapshotOf(harness).context),
      onQrs: (found) => {
        send(harness, { type: "qrs.detected", at: found.at, qrsMs: found.qrsMs });
      },
    });
    harness.clock.advanceBy(4500);
    detector.dispose();
    const paced = pulseTimes(harness).filter((pulseMs) => pulseMs + 160 < harness.clock.now());
    expect(paced.length).toBeGreaterThanOrEqual(3);
    expect(pacerOf(harness).senseMarkersMs).toHaveLength(paced.length);
    // The R peak of a paced complex: its onset 40 ms after the pulse, half of the 160 ms QRS.
    expect(pacerOf(harness).senseMarkersMs[0]).toBe((paced[0] ?? 0) + 40 + 80);
  });

  it("L15-PAC-029 X20 forgets the bars of the QRS complexes before the ECG source was lost", () => {
    const fixture = pacingChannel(ASYSTOLE, { ...PACING_50_MA, currentMa: 0 });
    qrs(fixture.harness);
    expect(pacerOf(fixture.harness).senseMarkersMs).toHaveLength(1);
    showPatient(fixture.harness, {
      ...ASYSTOLE,
      attachments: { ecgLeads: { set: "limb5", off: ["RA"] } },
    });
    fixture.harness.clock.advanceBy(700);
    expect(pacerOf(fixture.harness).senseMarkersMs).toEqual([]);
  });
});

/** The sampler sources for an overlay taken from the machine after the pacer ran for a while, and the pulses it delivered. */
interface PacedSources {
  readonly sources: SamplerSources;
  readonly pulses: readonly number[];
}

function sourcesAfterPacing(
  overrides: PatientOverrides,
  pacing: typeof PACING_80_MA,
): PacedSources {
  const harness = pacingNow(overrides, {
    setup: { ...profileWithChannels("none", "none"), pacing },
  });
  harness.clock.advanceBy(4200);
  const overlay = pacingOverlayOf(snapshotOf(harness).context);
  return {
    pulses: pulseTimes(harness),
    sources: {
      patient: () => patientWith(overrides),
      mainsHz: () => 50,
      shockTimesMs: () => [],
      pacing: () => overlay,
    },
  };
}

/** The peak-to-peak of the trace in a window after a pulse, in mV. */
function peakToPeakAfter(sources: SamplerSources, fromMs: number, lengthMs: number): number {
  const sampler = createEcgSampler(sources, fixedLead("II"), 0);
  const values = sampler(fromMs, lengthMs / 4);
  return Math.max(...values) - Math.min(...values);
}

describe("L15-PAC-016 the ECG sampler gets the pacing overlay of the pacer", () => {
  it("L15-PAC-016 draws the captured complex only while pacingCaptured is true", () => {
    const captured = sourcesAfterPacing(
      { ...ASYSTOLE, flags: { pacingCaptured: true } },
      PACING_80_MA,
    );
    const missed = sourcesAfterPacing(
      { ...ASYSTOLE, flags: { pacingCaptured: false } },
      PACING_80_MA,
    );
    const first = captured.pulses.at(0) ?? 0;
    expect(captured.pulses).toEqual(missed.pulses);
    expect(peakToPeakAfter(captured.sources, first + 30, 400)).toBeGreaterThan(0.7);
    expect(peakToPeakAfter(missed.sources, first + 30, 400)).toBeLessThan(0.1);
  });

  it("L15-PAC-016 draws no complex without an overlay: the same asystole", () => {
    const { sources, pulses } = sourcesAfterPacing(
      { ...ASYSTOLE, flags: { pacingCaptured: true } },
      PACING_80_MA,
    );
    const bare: SamplerSources = { ...sources, pacing: () => undefined };
    expect(peakToPeakAfter(bare, (pulses.at(0) ?? 0) + 30, 400)).toBeLessThan(0.1);
  });

  it("L15-PAC-004 draws no spike of the pulse itself, with or without capture", () => {
    for (const pacingCaptured of [false, true]) {
      const { sources, pulses } = sourcesAfterPacing(
        { ...ASYSTOLE, flags: { pacingCaptured } },
        PACING_80_MA,
      );
      const first = pulses.at(0) ?? 0;
      const sampler = createEcgSampler(sources, fixedLead("II"), 0);
      // The 20 ms of the pulse: a spike would be 2 mV, the paced complex starts 40 ms later.
      expect(Math.max(...sampler(first, 5)), String(pacingCaptured)).toBeLessThan(0.5);
    }
  });

  it("L15-PAC-016 a past pulse keeps the capture it had: the overlay lists the capturing pulses", () => {
    const { pulses } = sourcesAfterPacing(
      { ...ASYSTOLE, flags: { pacingCaptured: true } },
      PACING_80_MA,
    );
    const harness = pacingNow(
      { ...ASYSTOLE, flags: { pacingCaptured: true } },
      { setup: { ...profileWithChannels("none", "none"), pacing: PACING_80_MA } },
    );
    harness.clock.advanceBy(4200);
    showPatient(harness, { ...ASYSTOLE, flags: { pacingCaptured: false } });
    const overlay = pacingOverlayOf(snapshotOf(harness).context);
    expect(overlay?.capturedPulseTimesMs).toEqual(pulses);
  });
});

describe("L15-PAC-016 the pleth follows the pulses and the snapshot's pulsePresent", () => {
  /** The highest value of the pleth in the 3 s after the first pulse, in percent perfusion index. */
  function plethPeak(overrides: PatientOverrides): number {
    const { sources, pulses } = sourcesAfterPacing(overrides, PACING_80_MA);
    const sampler = createPlethSampler(sources);
    return Math.max(...sampler(pulses.at(0) ?? 0, 300));
  }

  it("L15-PAC-016 gives a pleth pulse after a captured pulse when the snapshot has a pulse", () => {
    expect(
      plethPeak({ ...ASYSTOLE, flags: { pacingCaptured: true, pulsePresent: true } }),
    ).toBeGreaterThan(2);
  });

  it("L15-PAC-016 gives no pleth pulse when pulsePresent is false, although the pulse captures", () => {
    expect(
      plethPeak({ ...ASYSTOLE, flags: { pacingCaptured: true, pulsePresent: false } }),
    ).toBeLessThan(0.01);
  });

  it("L15-PAC-016 gives no pleth pulse when the pulses do not capture", () => {
    expect(
      plethPeak({ ...ASYSTOLE, flags: { pacingCaptured: false, pulsePresent: true } }),
    ).toBeLessThan(0.01);
  });
});
