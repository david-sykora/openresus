import { describe, expect, it } from "vitest";

import { planSweep } from "@openresus/device-sdk/sweep";
import type { FillCommand, SweepConfig, SweepState } from "@openresus/device-sdk/sweep";
import { PatientRhythmSchema } from "@openresus/protocol";

import {
  QRS_PEAK_LOOKBEHIND_MS,
  beatsOf,
  createBeatsReader,
  intrinsicComplexesBetween,
  qrsPeaksBetween,
  rPeakMs,
} from "./machine/index.js";
import { ASYSTOLE, FIBRILLATION, SINUS_80, patientWith } from "./patient.test-support.js";
import { LANDSCAPE_LAYOUT } from "./screen/layout.js";
import {
  SYNC_MARKER_GLYPH,
  SYNC_MARKER_HEIGHT_PX,
  SYNC_MARKER_WIDTH_PX,
  markerSweepOf,
  syncMarkerSourceOf,
} from "./screen/sync-markers.js";
import { SCREEN_THEME } from "./screen/theme.js";
import { traceConfigOf } from "./screen/trace-config.js";

/** The R peaks of the sinus rhythm at 80 per minute that starts at 0: 205 ms and every 750 ms after. */
const SINUS_PEAKS = [205, 955, 1705, 2455];

describe("MonitorG1 QRS detection", () => {
  it("G1-SYN-004 a QRS is detected at the R peak of each beat: the onset plus half of the complex, rounded", () => {
    expect(rPeakMs(160, 90)).toBe(205);
    expect(rPeakMs(1000, 91)).toBe(1046);
    expect(qrsPeaksBetween(beatsOf(SINUS_80), 0, 3000)).toEqual(SINUS_PEAKS);
  });

  it("G1-SYN-004 a period holds the peaks with fromMs <= peak < toMs, whatever the onsets: the periods join without a gap or a repeat", () => {
    const beats = beatsOf(SINUS_80);
    expect(qrsPeaksBetween(beats, 205, 206)).toEqual([205]);
    expect(qrsPeaksBetween(beats, 206, 955)).toEqual([]);
    expect(qrsPeaksBetween(beats, 0, 205)).toEqual([]);
    const joined = [
      ...qrsPeaksBetween(beats, 0, 190),
      ...qrsPeaksBetween(beats, 190, 1000),
      ...qrsPeaksBetween(beats, 1000, 2500),
    ];
    expect(joined).toEqual([205, 955, 1705, 2455]);
    expect(qrsPeaksBetween(beats, 500, 500)).toEqual([]);
    expect(qrsPeaksBetween(beats, 500, 400)).toEqual([]);
  });

  it("G1-SYN-004 a complex that begins before the period and peaks in it is found; the look-behind is half of the longest QRS", () => {
    expect(QRS_PEAK_LOOKBEHIND_MS).toBe(250);
    const wide = PatientRhythmSchema.parse({
      ...SINUS_80,
      generator: {
        id: "sinus",
        params: { prMs: 160, qrsMs: 500, rateVariability: 0, morphology: "normal" },
      },
    });
    const beats = beatsOf(wide);
    const [onset] = beats(0, 400);
    expect(onset).toEqual({ atMs: 160, qrsMs: 500 });
    expect(qrsPeaksBetween(beats, 400, 500)).toEqual([410]);
    expect(qrsPeaksBetween(beats, 0, 410)).toEqual([]);
  });

  it("G1-SYN-004 no QRS is detected in asystole and in fibrillation", () => {
    for (const rhythm of [ASYSTOLE, FIBRILLATION]) {
      expect(qrsPeaksBetween(beatsOf(rhythm), 0, 10_000)).toEqual([]);
    }
  });

  it("G1-SYN-004 no beat lies before the start of the rhythm", () => {
    const later = PatientRhythmSchema.parse({ ...SINUS_80, startedAtMs: 5000 });
    expect(qrsPeaksBetween(beatsOf(later), 0, 6000)).toEqual([5205, 5955]);
  });

  it("G1-SYN-004 OQ-2612 the paced complexes of capturing pulses are detected, 40 ms after the pulse and 160 ms wide, and the intrinsic beat they suppress is not", () => {
    const pulses = [1000, 1500];
    const beats = beatsOf(ASYSTOLE);
    const paced = qrsPeaksBetween(beats, 0, 3000, {
      pulseTimesMs: pulses,
      currentMa: 100,
      captureThresholdMa: 50,
      capturedPulseTimesMs: pulses,
    });
    expect(paced).toEqual([1120, 1620]);
    expect(
      qrsPeaksBetween(beats, 0, 3000, {
        pulseTimesMs: pulses,
        currentMa: 10,
        captureThresholdMa: 50,
        capturedPulseTimesMs: [],
      }),
    ).toEqual([]);
  });

  it("G1-PAC-008 G1-SYN-004 the intrinsic complexes have their onset and their R peak, a peak in the period is found whichever side its onset is on, and an empty period has none", () => {
    const beats = beatsOf(SINUS_80);
    expect(intrinsicComplexesBetween(beats, 0, 1000)).toEqual([
      { onsetMs: 160, peakMs: 205 },
      { onsetMs: 910, peakMs: 955 },
    ]);
    expect(intrinsicComplexesBetween(beats, 200, 206)).toEqual([{ onsetMs: 160, peakMs: 205 }]);
    expect(intrinsicComplexesBetween(beats, 206, 955)).toEqual([]);
    expect(intrinsicComplexesBetween(beats, 500, 500)).toEqual([]);
    expect(intrinsicComplexesBetween(beats, 500, 400)).toEqual([]);
  });

  it("G1-SYN-004 a reader of the beats builds the schedule once for a rhythm and again for another one; before the first snapshot it has none", () => {
    let patient: ReturnType<typeof patientWith> | undefined;
    const reader = createBeatsReader(() => patient);
    expect(reader()).toBeUndefined();
    patient = patientWith();
    const first = reader();
    expect(first).toBeDefined();
    expect(reader()).toBe(first);
    patient = patientWith({ rhythm: ASYSTOLE });
    const second = reader();
    expect(second).not.toBe(first);
    expect(second?.(0, 3000)).toEqual([]);
  });
});

/** The sweep configuration of the ECG trace of the landscape stage. */
function ecgTrace(): SweepConfig {
  return traceConfigOf({
    kind: "ecg",
    band: LANDSCAPE_LAYOUT.regions["ecg.trace"],
    pxPerMm: LANDSCAPE_LAYOUT.pxPerMm,
    colour: SCREEN_THEME.ecg,
    originMs: 0,
    disconnected: false,
    sample: (_start, count) => Array.from({ length: count }, () => 0),
  });
}

describe("MonitorG1 sync markers", () => {
  const sources = (since: number | undefined): Parameters<typeof syncMarkerSourceOf>[0] => ({
    beats: createBeatsReader(() => patientWith()),
    pacing: () => undefined,
    syncSinceMs: () => since,
    colour: SCREEN_THEME.sync,
  });

  it("G1-SYN-003 the marker is a triangle pointing down, 16 px wide and 10 px high, in the sync colour, one at each R peak", () => {
    expect([SYNC_MARKER_WIDTH_PX, SYNC_MARKER_HEIGHT_PX]).toEqual([16, 10]);
    expect(SYNC_MARKER_GLYPH).toEqual({
      kind: "triangleDown",
      widthPx: 16,
      heightPx: 10,
      offsetAboveTracePx: 0,
    });
    const source = syncMarkerSourceOf(sources(0));
    expect(source(0, 3000)).toEqual(
      SINUS_PEAKS.map((atMs) => ({ atMs, glyph: SYNC_MARKER_GLYPH, colour: SCREEN_THEME.sync })),
    );
    expect(SCREEN_THEME.sync).toBe("#0b1220");
  });

  it("G1-SYN-003 there is no marker before SYNC was switched on, while it is off or before the first snapshot", () => {
    expect(syncMarkerSourceOf(sources(1000))(0, 3000).map((marker) => marker.atMs)).toEqual([
      1705, 2455,
    ]);
    expect(syncMarkerSourceOf(sources(1705))(0, 3000).map((marker) => marker.atMs)).toEqual([
      1705, 2455,
    ]);
    expect(syncMarkerSourceOf(sources(1706))(0, 3000).map((marker) => marker.atMs)).toEqual([2455]);
    expect(syncMarkerSourceOf(sources(undefined))(0, 3000)).toEqual([]);
    expect(syncMarkerSourceOf({ ...sources(0), beats: () => undefined })(0, 3000)).toEqual([]);
  });

  it("G1-SYN-004 OQ-2612 the markers stand on the paced complexes of the device's own capturing pulses, 120 ms after each pulse, and on none of the pulses that did not capture", () => {
    const paced = (captured: number[]): Parameters<typeof syncMarkerSourceOf>[0] => ({
      beats: createBeatsReader(() => patientWith({ rhythm: ASYSTOLE })),
      pacing: () => ({
        pulseTimesMs: [1000, 1857, 2714],
        currentMa: 60,
        captureThresholdMa: 0,
        refractoryMs: 270,
        capturedPulseTimesMs: captured,
      }),
      syncSinceMs: () => 0,
      colour: SCREEN_THEME.sync,
    });
    const atTimes = (captured: number[]): readonly number[] =>
      syncMarkerSourceOf(paced(captured))(0, 4000).map((marker) => marker.atMs);
    expect(atTimes([1000, 1857, 2714])).toEqual([1120, 1977, 2834]);
    expect(atTimes([1857])).toEqual([1977]);
    expect(atTimes([])).toEqual([]);
  });

  it("G1-SYN-003 the layer has the rectangle, speed and origin of the trace, draws no line and has its rest line 10 px from the top", () => {
    const trace = ecgTrace();
    const layer = markerSweepOf(trace, syncMarkerSourceOf(sources(0)));
    expect(layer.rect).toEqual(trace.rect);
    expect(layer.speedMmPerS).toBe(trace.speedMmPerS);
    expect(layer.pxPerMm).toBe(trace.pxPerMm);
    expect(layer.originMs).toBe(trace.originMs);
    expect(layer.colour).toBe("transparent");
    expect(layer.mapping).toMatchObject({ baselineY: 10, minY: 0, maxY: trace.rect.height });
    expect(layer.sample(0, 3)).toEqual([0, 0, 0]);
    expect(layer.disconnected).toBe(false);
  });

  it("G1-SYN-003 the sweep draws each marker with its top edge at the top of the band and its centre on the R peak, 16 px wide and 10 px high, and erases it with the trace", () => {
    const layer = markerSweepOf(ecgTrace(), syncMarkerSourceOf(sources(0)));
    const pxPerMs = (layer.speedMmPerS * layer.pxPerMm) / 1000;
    const plan = planSweep(layer, undefined, 1500);
    const fills = plan.commands.filter(
      (command): command is FillCommand => command.kind === "fill",
    );
    expect(fills).toHaveLength(2);
    for (const [index, fill] of fills.entries()) {
      const xs = fill.points.map((point) => point.x);
      const ys = fill.points.map((point) => point.y);
      expect(fill.colour).toBe(SCREEN_THEME.sync);
      expect(Math.min(...ys)).toBe(0);
      expect(Math.max(...ys)).toBe(10);
      expect(Math.max(...xs) - Math.min(...xs)).toBe(16);
      const peak = SINUS_PEAKS.at(index) ?? 0;
      expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(Math.floor(peak * pxPerMs), 0);
    }
    const next: SweepState = plan.state;
    expect(next.nowMs).toBe(1500);
  });
});
