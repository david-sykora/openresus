import { describe, expect, it } from "vitest";

import { ECG_PATHOLOGY_PRESETS } from "@openresus/protocol";

import { qtScale } from "../beat-render.js";
import { CHEST_LEADS, ECG_LEADS } from "../ecg-lead.js";
import { ZERO_VECTOR } from "../heart-vector.js";
import {
  REFERENCE_QT_MS as MEASURE_QT_MS,
  leadValue,
} from "../measure/beat-fixtures.test-support.js";
import { J_UPSTROKE_MS } from "../measure/beat-measures.test-support.js";
import { pulseValue } from "../pulse-shape.js";
import {
  FIXED_PRESET,
  NO_CHEST_MM,
  TEST_CHEST_MM,
  TEST_DEFAULT_ST_MM,
  TEST_PRESET,
  TEST_ST_VECTOR_MM,
  expectedStMm,
  pathologyOf,
  renderAll,
  stageTable,
  tableOf,
} from "./layer-fixtures.test-support.js";
import { ACS_LAYER_TABLE, layerSetOf, stScaleOf } from "./layer-table.js";
import { WINDOW_RATE_HZ, beatDifference } from "./layer-window.test-support.js";
import { REFERENCE_QT_MS, ST_RISE_MS } from "./st-envelope.js";

import type { EcgLead } from "../ecg-lead.js";
import type { LayerSet, StShape, TPulseLayer } from "./layer-data.js";
import type { BeatDifference } from "./layer-window.test-support.js";

const TOLERANCE_MV = 1e-6;

/** The ST layer of the test vector with a shape and a stage factor. */
function stSet(shape: StShape, stFactor = 1): LayerSet {
  return {
    stFactor,
    st: { vectorMm: TEST_ST_VECTOR_MM, chestCorrectionMm: TEST_CHEST_MM, shape },
  };
}

function tSet(...pulses: readonly TPulseLayer[]): LayerSet {
  return { stFactor: 1, t: { pulses } };
}

/** A T pulse that only lead I sees: 6 mm along x, i.e. 0.6 mV in lead I. */
function leadIPulse(overrides: Partial<TPulseLayer> = {}): TPulseLayer {
  return {
    vectorMm: { x: 6, y: 0, z: 0 },
    offsetMs: 0,
    widthFactor: 1,
    chestCorrectionMm: NO_CHEST_MM,
    ...overrides,
  };
}

const acute = (set: LayerSet): ReturnType<typeof stageTable> => stageTable("acute", set);

function stBeat(shape: StShape, stMm = TEST_DEFAULT_ST_MM, stFactor = 1): BeatDifference {
  return beatDifference(acute(stSet(shape, stFactor)), {
    pathology: pathologyOf(TEST_PRESET, stMm, "acute"),
  });
}

/** The sample of the largest magnitude. */
interface Extreme {
  readonly at: number;
  readonly value: number;
}

function peakOf(samples: Float64Array, from: number, to: number): Extreme {
  let best: Extreme = { at: from, value: 0 };
  for (let index = from; index < to; index += 1) {
    const value = samples.at(index) ?? 0;
    if (Math.abs(value) > Math.abs(best.value)) {
      best = { at: index, value };
    }
  }
  return best;
}

describe("layer data and scaling", () => {
  it("has an entry for each of the fifteen presets in the production table (filled from the preset data and the model data)", () => {
    const ids = Object.keys(ECG_PATHOLOGY_PRESETS);

    expect(Object.keys(ACS_LAYER_TABLE)).toEqual(ids);
    expect(ids).toHaveLength(15);
    for (const [preset, data] of Object.entries(ACS_LAYER_TABLE)) {
      expect(data.natural !== undefined || data.stages !== undefined, preset).toBe(true);
    }
  });

  it("gives no layer set for none, or for a stage the table lacks", () => {
    expect(
      layerSetOf(ACS_LAYER_TABLE, { preset: "none", stMm: null, stage: null }),
    ).toBeUndefined();
    expect(
      layerSetOf(stageTable("old", stSet("straight")), pathologyOf(TEST_PRESET, 4.5, "acute")),
    ).toBeUndefined();
  });

  it.each([
    [0.5, 1],
    [4.5, 1],
    [10, 1],
    [0.5, 0.25],
    [4.5, 0.25],
    [10, 0.5],
  ])(
    "scales the ST layer and its chest correction by stMm / defaultStMm times the stage factor (stMm %s, stage factor %s)",
    (stMm, stFactor) => {
      const beat = stBeat("straight", stMm, stFactor);

      for (const lead of ECG_LEADS) {
        const expectedMv =
          (expectedStMm(TEST_ST_VECTOR_MM, TEST_CHEST_MM, lead) / 10) *
          (stMm / TEST_DEFAULT_ST_MM) *
          stFactor;
        expect(Math.abs(beat.at(lead, beat.jMs) - expectedMv), lead).toBeLessThan(TOLERANCE_MV);
      }
    },
  );

  it("uses the factors 1 for a preset without an ST value and without a stage", () => {
    const set: LayerSet = { ...stSet("straight"), stFactor: 0.25 };
    const fixedTable = tableOf({ [FIXED_PRESET]: { natural: set } });

    const beat = beatDifference(fixedTable, { pathology: pathologyOf(FIXED_PRESET, null, null) });

    for (const lead of ECG_LEADS) {
      const expectedMv = expectedStMm(TEST_ST_VECTOR_MM, TEST_CHEST_MM, lead) / 10;
      expect(Math.abs(beat.at(lead, beat.jMs) - expectedMv), lead).toBeLessThan(TOLERANCE_MV);
    }
  });

  it("uses the stage factor 1 for a preset without stages and the ST value over the default of the preset", () => {
    const set: LayerSet = { ...stSet("straight"), stFactor: 0.25 };
    const table = tableOf({ deWinter: { natural: set } });
    const defaultMm = ECG_PATHOLOGY_PRESETS.deWinter.st.defaultMm;

    const beat = beatDifference(table, { pathology: pathologyOf("deWinter", 5, null) });

    for (const lead of ECG_LEADS) {
      const expectedMv =
        (expectedStMm(TEST_ST_VECTOR_MM, TEST_CHEST_MM, lead) / 10) * (5 / defaultMm);
      expect(Math.abs(beat.at(lead, beat.jMs) - expectedMv), lead).toBeLessThan(TOLERANCE_MV);
    }
  });

  it("scales with stMm and the stage factor only through stScaleOf", () => {
    const set: LayerSet = { stFactor: 0.25 };

    expect(stScaleOf(pathologyOf(TEST_PRESET, 0.5, "hyperacute"), set)).toBeCloseTo(
      (0.5 / 4.5) * 0.25,
      12,
    );
    expect(stScaleOf(pathologyOf(TEST_PRESET, 10, "hyperacute"), set)).toBeCloseTo(
      (10 / 4.5) * 0.25,
      12,
    );
    expect(stScaleOf(pathologyOf(FIXED_PRESET, null, null), set)).toBe(1);
    expect(stScaleOf({ preset: "none", stMm: null, stage: null }, set)).toBe(1);
  });

  it("does not scale the T and Q/R layers with stMm or the stage factor", () => {
    const set: LayerSet = {
      stFactor: 0.25,
      t: { pulses: [leadIPulse({ chestCorrectionMm: TEST_CHEST_MM })] },
      qr: { vectorMm: { x: -4, y: 1, z: 2 } },
    };
    const table = stageTable("hyperacute", set);

    const low = beatDifference(table, { pathology: pathologyOf(TEST_PRESET, 0.5, "hyperacute") });
    const high = beatDifference(table, { pathology: pathologyOf(TEST_PRESET, 10, "hyperacute") });

    for (const lead of ECG_LEADS) {
      const { [lead]: lowSamples } = low.d;
      const { [lead]: highSamples } = high.d;
      expect(Array.from(lowSamples), lead).toEqual(Array.from(highSamples));
    }
    expect(Math.abs(peakOf(low.d.I, 0, 1100).value)).toBeGreaterThan(0.5);
  });

  it("does not scale any layer with amplitudeMv", () => {
    const set: LayerSet = {
      ...stSet("convex"),
      t: { pulses: [leadIPulse({ chestCorrectionMm: TEST_CHEST_MM })] },
      qr: { vectorMm: { x: -4, y: 1, z: 2 } },
    };
    const table = acute(set);

    const reference = beatDifference(table, { amplitudeMv: 1 });
    for (const amplitudeMv of [0.25, 2]) {
      const other = beatDifference(table, { amplitudeMv });
      for (const lead of ECG_LEADS) {
        const { [lead]: expected } = reference.d;
        const { [lead]: samples } = other.d;
        const worst = Math.max(
          ...samples.map((value, index) => Math.abs(value - (expected.at(index) ?? 0))),
        );
        expect(worst, `${lead} at ${String(amplitudeMv)} mV`).toBeLessThan(1e-9);
      }
    }
  });

  it("adds the layers of one set: the difference is the sum of the differences of each layer", () => {
    const qr = { vectorMm: { x: -4, y: 1, z: 2 } };
    const pulse = leadIPulse({ chestCorrectionMm: TEST_CHEST_MM });
    const all = beatDifference(acute({ ...stSet("convex"), t: { pulses: [pulse] }, qr }));
    const parts = [
      beatDifference(acute(stSet("convex"))),
      beatDifference(acute(tSet(pulse))),
      beatDifference(acute({ stFactor: 1, qr })),
    ];

    for (const lead of ECG_LEADS) {
      const { [lead]: sum } = all.d;
      const worst = Math.max(
        ...sum.map((value, index) => {
          const partsSum = parts.reduce(
            (total, part) => total + (leadValue(part.d, lead).at(index) ?? 0),
            0,
          );
          return Math.abs(value - partsSum);
        }),
      );
      expect(worst, lead).toBeLessThan(1e-12);
    }
  });
});

describe("ST layer", () => {
  it("ties its constants to the measures: the 8 ms upstroke and the 396 ms T end", () => {
    expect(ST_RISE_MS).toBe(J_UPSTROKE_MS);
    expect(REFERENCE_QT_MS).toBe(MEASURE_QT_MS);
  });

  it.each<StShape>([
    "straight",
    "straightOrConvex",
    "convex",
    "concave",
    "upsloping",
    "horizontalOrDownsloping",
  ])("reaches projection plus correction in every lead at the J point (%s)", (shape) => {
    const beat = stBeat(shape);

    for (const lead of ECG_LEADS) {
      const expectedMv = expectedStMm(TEST_ST_VECTOR_MM, TEST_CHEST_MM, lead) / 10;
      expect(Math.abs(beat.at(lead, beat.jMs) - expectedMv), `${shape} ${lead}`).toBeLessThan(
        TOLERANCE_MV,
      );
    }
  });

  it.each<StShape>([
    "straight",
    "straightOrConvex",
    "convex",
    "concave",
    "upsloping",
    "horizontalOrDownsloping",
  ])("is 0 at and before J - 8 ms in every lead (%s)", (shape) => {
    const beat = stBeat(shape);

    for (const lead of ECG_LEADS) {
      const { [lead]: samples } = beat.d;
      const upstrokeStart = beat.jMs - J_UPSTROKE_MS - (beat.onsetMs - 300);
      for (let index = 0; index <= upstrokeStart; index += 1) {
        expect(
          Math.abs(samples.at(index) ?? Number.NaN),
          `${shape} ${lead} sample ${String(index)}`,
        ).toBeLessThanOrEqual(TOLERANCE_MV);
      }
    }
  });

  it("rises within the last 8 ms of the QRS: monotonic from J - 8 ms to J", () => {
    const beat = stBeat("straight");

    const levels = Array.from({ length: 9 }, (_, step) => beat.at("V3", beat.jMs - 8 + step));
    expect(levels.at(0)).toBeLessThanOrEqual(TOLERANCE_MV);
    for (let index = 1; index < levels.length; index += 1) {
      expect(levels.at(index) ?? 0).toBeGreaterThan(levels.at(index - 1) ?? 0);
    }
  });

  it("returns to 0 by the T end, QRS onset plus 396 ms at a beat interval of one second", () => {
    for (const shape of [
      "straight",
      "convex",
      "concave",
      "upsloping",
      "horizontalOrDownsloping",
    ] as const) {
      const beat = stBeat(shape);
      const tEndMs = beat.onsetMs + MEASURE_QT_MS;

      for (const lead of ECG_LEADS) {
        for (let time = tEndMs; time < beat.onsetMs + 800; time += 1) {
          expect(
            Math.abs(beat.at(lead, time)),
            `${shape} ${lead} at ${String(time - beat.onsetMs)}`,
          ).toBeLessThanOrEqual(TOLERANCE_MV);
        }
      }
      expect(Math.abs(beat.at("V3", tEndMs - 20))).toBeGreaterThan(0.001);
    }
  });

  it("stretches with the QT of the beat: at 120 beats per minute the T end and the plateau move with the cube root of the interval", () => {
    const stretch = qtScale(500);
    const beat = beatDifference(acute(stSet("straight")), { rateBpm: 120 });
    const fullMv = beat.at("V3", beat.jMs);

    expect(stretch).toBeCloseTo(Math.cbrt(0.5), 12);
    expect(Math.abs(beat.at("V3", beat.jMs + 198 * stretch) - fullMv)).toBeLessThan(0.005 * fullMv);
    expect(
      Math.abs(beat.at("V3", beat.onsetMs + Math.ceil(MEASURE_QT_MS * stretch) + 1)),
    ).toBeLessThanOrEqual(TOLERANCE_MV);
    expect(beat.at("V3", beat.onsetMs + MEASURE_QT_MS * stretch - 30)).toBeGreaterThan(0.01);
  });

  it("pins no step after J: the level changes by at most 4 % within 8 ms and 10 % within 20 ms for every shape", () => {
    for (const shape of [
      "straight",
      "straightOrConvex",
      "convex",
      "concave",
      "upsloping",
      "horizontalOrDownsloping",
    ] as const) {
      const beat = stBeat(shape);
      const atJ = beat.at("V3", beat.jMs);

      expect(Math.abs(beat.at("V3", beat.jMs + 8) - atJ), shape).toBeLessThanOrEqual(0.04 * atJ);
      expect(Math.abs(beat.at("V3", beat.jMs + 20) - atJ), shape).toBeLessThanOrEqual(0.1 * atJ);
    }
  });

  describe("shapes as measured on d in a lead with |d(J)| of at least 1 mm", () => {
    const tpOffsetMs = 198;

    function leadsOver1Mm(beat: BeatDifference): readonly EcgLead[] {
      return ECG_LEADS.filter((lead) => Math.abs(beat.at(lead, beat.jMs)) >= 0.1);
    }

    function ratio(beat: BeatDifference, lead: EcgLead, offsetMs: number): number {
      return Math.abs(beat.at(lead, beat.jMs + offsetMs)) / Math.abs(beat.at(lead, beat.jMs));
    }

    function straightLike(beat: BeatDifference, lead: EcgLead): boolean {
      return Math.abs(ratio(beat, lead, 40) - 1) <= 0.05;
    }

    function convexLike(beat: BeatDifference, lead: EcgLead): boolean {
      return ratio(beat, lead, tpOffsetMs / 2) >= 1.1;
    }

    it("has at least four leads of 1 mm or more with the test vector", () => {
      expect(leadsOver1Mm(stBeat("straight")).length).toBeGreaterThanOrEqual(4);
    });

    it("straight: |d(J + 40 ms) - d(J)| is at most 5 % of |d(J)|", () => {
      const beat = stBeat("straight");

      for (const lead of leadsOver1Mm(beat)) {
        expect(straightLike(beat, lead), lead).toBe(true);
        expect(convexLike(beat, lead), lead).toBe(false);
      }
    });

    it("convex: the magnitude at the midpoint of J..Tp is at least 110 % of that at J", () => {
      const beat = stBeat("convex");

      for (const lead of leadsOver1Mm(beat)) {
        expect(convexLike(beat, lead), lead).toBe(true);
        expect(straightLike(beat, lead), lead).toBe(false);
      }
    });

    it("straightOrConvex: is straight or convex", () => {
      const beat = stBeat("straightOrConvex");

      for (const lead of leadsOver1Mm(beat)) {
        expect(straightLike(beat, lead) || convexLike(beat, lead), lead).toBe(true);
      }
    });

    it("concave: the magnitude at the midpoint of J..Tp is at most 80 % of that at J", () => {
      const beat = stBeat("concave");

      for (const lead of leadsOver1Mm(beat)) {
        expect(ratio(beat, lead, tpOffsetMs / 2), lead).toBeLessThanOrEqual(0.8);
      }
    });

    it("upsloping: the magnitude at J + 80 ms is at most 70 % of that at J", () => {
      const beat = stBeat("upsloping");

      for (const lead of leadsOver1Mm(beat)) {
        expect(ratio(beat, lead, 80), lead).toBeLessThanOrEqual(0.7);
      }
    });

    it("horizontalOrDownsloping: the magnitude at J + 80 ms is at least 110 % of that at J", () => {
      const beat = stBeat("horizontalOrDownsloping");

      for (const lead of leadsOver1Mm(beat)) {
        expect(ratio(beat, lead, 80), lead).toBeGreaterThanOrEqual(1.1);
      }
    });

    it("keeps every shape for a depression: the sign of the vector does not change the measures", () => {
      const depression = beatDifference(
        acute({
          stFactor: 1,
          st: {
            vectorMm: { x: -0.5, y: 2, z: -3.25 },
            chestCorrectionMm: NO_CHEST_MM,
            shape: "upsloping",
          },
        }),
      );

      expect(depression.at("V3", depression.jMs)).toBeLessThan(-0.1);
      expect(ratio(depression, "V3", 80)).toBeLessThanOrEqual(0.7);
    });
  });

  it("measures at 1000 Hz, one sample per millisecond", () => {
    expect(WINDOW_RATE_HZ).toBe(1000);
  });
});

describe("T layer", () => {
  it("draws each T pulse as the asymmetric Gaussian of the template's main T pulse (peak 198 ms after the QRS, widths 56 and 34 ms)", () => {
    const beat = beatDifference(acute(tSet(leadIPulse())));
    const geometry = { centreMs: beat.jMs + 198, riseMs: 56, fallMs: 34 };

    for (const offset of [-120, -56, -20, 0, 17, 34, 68, 120]) {
      const time = beat.jMs + 198 + offset;
      expect(
        Math.abs(beat.at("I", time) - 0.6 * pulseValue(geometry, time)),
        String(offset),
      ).toBeLessThan(1e-9);
    }
    expect(beat.at("I", beat.jMs + 198)).toBeCloseTo(0.6, 9);
  });

  it("moves a pulse by its offset and widens it by its factor", () => {
    const beat = beatDifference(acute(tSet(leadIPulse({ offsetMs: -30, widthFactor: 2 }))));
    const geometry = { centreMs: beat.jMs + 168, riseMs: 112, fallMs: 68 };

    for (const offset of [-150, -60, 0, 60, 140]) {
      const time = beat.jMs + 168 + offset;
      expect(
        Math.abs(beat.at("I", time) - 0.6 * pulseValue(geometry, time)),
        String(offset),
      ).toBeLessThan(1e-9);
    }
    const peak = peakOf(beat.d.I, 0, 1100);
    expect(peak.at + beat.onsetMs - 300).toBe(beat.jMs + 168);
  });

  it("stretches a pulse with the QT: at 120 beats per minute the peak lies 198 ms times the stretch after J", () => {
    const stretch = qtScale(500);
    const beat = beatDifference(acute(tSet(leadIPulse({ offsetMs: 40 }))), { rateBpm: 120 });
    const from = beat.jMs - (beat.onsetMs - 300);

    const peak = peakOf(beat.d.I, from, from + 350);

    expect(
      Math.abs(peak.at + beat.onsetMs - 300 - (beat.jMs + (198 + 40) * stretch)),
    ).toBeLessThanOrEqual(0.5);
  });

  it("gives a biphasic T (terminal inversion) from a negative pulse after a positive one", () => {
    const beat = beatDifference(
      acute(
        tSet(
          leadIPulse({ offsetMs: -40 }),
          leadIPulse({ vectorMm: { x: -6, y: 0, z: 0 }, offsetMs: 70, widthFactor: 1.2 }),
        ),
      ),
    );
    const samples = beat.d.I;
    let highIndex = 0;
    let lowIndex = 0;
    for (let index = 0; index < samples.length; index += 1) {
      highIndex = (samples.at(index) ?? 0) > (samples.at(highIndex) ?? 0) ? index : highIndex;
      lowIndex = (samples.at(index) ?? 0) < (samples.at(lowIndex) ?? 0) ? index : lowIndex;
    }
    const high = { at: highIndex, value: samples.at(highIndex) ?? 0 };

    expect(high.value).toBeGreaterThan(0.3);
    expect(samples.at(lowIndex) ?? 0).toBeLessThan(-0.3);
    expect(high.at).toBeLessThan(lowIndex);
    const between = Array.from(samples.subarray(high.at, lowIndex));
    expect(between.some((value) => value <= 0)).toBe(true);
  });

  it("adds the chest correction of a pulse at its peak to the chest leads only", () => {
    const pulse: TPulseLayer = {
      vectorMm: ZERO_VECTOR,
      offsetMs: 0,
      widthFactor: 1,
      chestCorrectionMm: { V1: 0, V2: -5, V3: 0, V4: 0, V5: 2.5, V6: 0 },
    };
    const beat = beatDifference(acute(tSet(pulse)));

    expect(beat.at("V2", beat.jMs + 198)).toBeCloseTo(-0.5, 9);
    expect(beat.at("V5", beat.jMs + 198)).toBeCloseTo(0.25, 9);
    for (const lead of ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V3", "V4", "V6"] as const) {
      expect(Math.max(...leadValue(beat.d, lead).map(Math.abs)), lead).toBe(0);
    }
  });
});

describe("a set that holds its T peak", () => {
  /** The ST layer of the test vector with a normal J offset, in a stage whose T peak is held. */
  const held: LayerSet = {
    ...stSet("convex", 0.5),
    st: {
      vectorMm: TEST_ST_VECTOR_MM,
      chestCorrectionMm: TEST_CHEST_MM,
      normalJOffsetMm: { V1: -0.5, V2: -0.8, V3: 0, V4: 0, V5: 0, V6: 0.1 },
      shape: "convex",
    },
    holdsTPeak: true,
  };
  const table = stageTable("evolved", held);
  const beatAt = (stMm: number): BeatDifference =>
    beatDifference(table, { pathology: pathologyOf(TEST_PRESET, stMm, "evolved") });

  it("keeps the change at the T peak of the default ST value at every ST value in every lead", () => {
    const reference = beatAt(TEST_DEFAULT_ST_MM);

    for (const stMm of [0.5, 2, 10]) {
      const beat = beatAt(stMm);
      for (const lead of ECG_LEADS) {
        expect(
          Math.abs(beat.at(lead, beat.jMs + 198) - reference.at(lead, reference.jMs + 198)),
          `${lead} at ${String(stMm)} mm`,
        ).toBeLessThan(1e-4);
      }
    }
  });

  it("still scales the ST change at J with the ST value", () => {
    const reference = beatAt(TEST_DEFAULT_ST_MM);
    const double = beatAt(2 * TEST_DEFAULT_ST_MM);

    expect(Math.abs(double.at("III", double.jMs))).toBeGreaterThan(
      1.9 * Math.abs(reference.at("III", reference.jMs)),
    );
  });

  it("adds nothing at the default ST value", () => {
    const plain = beatDifference(stageTable("evolved", { ...held, holdsTPeak: false }), {
      pathology: pathologyOf(TEST_PRESET, TEST_DEFAULT_ST_MM, "evolved"),
    });
    const reference = beatAt(TEST_DEFAULT_ST_MM);

    for (const lead of ECG_LEADS) {
      const { [lead]: expected } = plain.d;
      const { [lead]: samples } = reference.d;
      expect(Array.from(samples), lead).toEqual(Array.from(expected));
    }
  });

  it("holds the T peak in the stages other than acute of the production table and not in acute", () => {
    for (const [id, data] of Object.entries(ACS_LAYER_TABLE)) {
      expect(data.natural?.holdsTPeak, id).toBeUndefined();
      for (const [stage, set] of Object.entries(data.stages ?? {})) {
        expect(set.holdsTPeak, `${id} ${stage}`).toBe(stage === "acute" ? undefined : true);
      }
    }
  });
});

describe("Q/R layer", () => {
  const QR_VECTOR_MM = { x: -8, y: 0, z: 0 };

  it.each([60, 80, 90, 96, 120, 150])(
    "AM-01 puts at least 98 %% of the area of the pulse into the first 40 ms of a QRS of %s ms",
    (qrsMs) => {
      const beat = beatDifference(acute({ stFactor: 1, qr: { vectorMm: QR_VECTOR_MM } }), {
        qrsMs,
      });

      let inside = 0;
      let total = 0;
      for (let time = beat.onsetMs - 300; time < beat.onsetMs + 800; time += 1) {
        const area = Math.abs(beat.at("I", time));
        total += area;
        if (time >= beat.onsetMs && time <= beat.onsetMs + 40) {
          inside += area;
        }
      }

      expect(total).toBeGreaterThan(0);
      expect(inside / total).toBeGreaterThanOrEqual(0.98);
    },
  );

  it.each([60, 90, 120, 150])(
    "AM-01 anchors the pulse at the QRS onset and does not stretch it with the QRS: the peak lies 20 ms after the onset of a QRS of %s ms and the pulse is 7.5 ms wide",
    (qrsMs) => {
      const beat = beatDifference(acute({ stFactor: 1, qr: { vectorMm: QR_VECTOR_MM } }), {
        qrsMs,
      });

      const peak = peakOf(beat.d.I, 0, 1100);

      expect(peak.at + beat.onsetMs - 300).toBe(beat.onsetMs + 20);
      expect(peak.value).toBeLessThan(-0.79);
      expect(peak.value).toBeGreaterThan(-0.81);
      // The Gaussian of a standard deviation of 7.5 ms, 7 ms before and 8 ms after the peak.
      const gaussian = (distanceMs: number): number => Math.exp(-0.5 * (distanceMs / 7.5) ** 2);
      expect(beat.at("I", beat.onsetMs + 13)).toBeCloseTo(0.8 * -gaussian(7), 6);
      expect(beat.at("I", beat.onsetMs + 28)).toBeCloseTo(0.8 * -gaussian(8), 6);
    },
  );

  it("is the vector along the layer's direction in every lead", () => {
    const vector = { x: -4, y: 2, z: 6 };
    const beat = beatDifference(acute({ stFactor: 1, qr: { vectorMm: vector } }), { qrsMs: 100 });
    const peakTime = beat.onsetMs + 20;

    for (const lead of ECG_LEADS) {
      expect(
        Math.abs(beat.at(lead, peakTime) - expectedStMm(vector, NO_CHEST_MM, lead) / 10),
        lead,
      ).toBeLessThan(1e-6);
    }
  });
});

describe("chest corrections", () => {
  it("never changes a limb lead: a layer with chest corrections only leaves I..aVF bit for bit", () => {
    const chestOnly: LayerSet = {
      stFactor: 1,
      st: { vectorMm: ZERO_VECTOR, chestCorrectionMm: TEST_CHEST_MM, shape: "convex" },
      t: {
        pulses: [
          {
            vectorMm: ZERO_VECTOR,
            offsetMs: 0,
            widthFactor: 1,
            chestCorrectionMm: { V1: 3, V2: -3, V3: 1, V4: -2, V5: 2, V6: -1 },
          },
        ],
      },
    };
    const beat = beatDifference(acute(chestOnly));
    const window = { rhythm: beat.rhythm, t0Ms: 0, count: 2000, sampleRateHz: 500 };
    const table = acute(chestOnly);

    const without = renderAll(window, table);
    const withPathology = renderAll(
      { ...window, pathology: pathologyOf(TEST_PRESET, 4.5, "acute") },
      table,
    );

    for (const lead of ["I", "II", "III", "aVR", "aVL", "aVF"] as const) {
      expect(Array.from(leadValue(withPathology, lead)), lead).toEqual(
        Array.from(leadValue(without, lead)),
      );
    }
    for (const lead of CHEST_LEADS) {
      expect(Array.from(leadValue(withPathology, lead)), lead).not.toEqual(
        Array.from(leadValue(without, lead)),
      );
    }
  });

  it("adds the correction of the ST layer to the chest lead at the J point and nothing in the limb leads", () => {
    const chestOnly: LayerSet = {
      stFactor: 1,
      st: { vectorMm: ZERO_VECTOR, chestCorrectionMm: TEST_CHEST_MM, shape: "straight" },
    };
    const beat = beatDifference(acute(chestOnly));

    expect(beat.at("V5", beat.jMs)).toBeCloseTo(0.041, 9);
    expect(beat.at("V2", beat.jMs)).toBeCloseTo(-0.02, 9);
    expect(Math.max(...beat.d.II.map(Math.abs))).toBe(0);
    expect(Math.max(...beat.d.aVR.map(Math.abs))).toBe(0);
  });
});
