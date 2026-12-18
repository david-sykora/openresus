import { describe, expect, it } from "vitest";

import { CHEST_LEADS, ECG_LEADS, LIMB_LEADS } from "../ecg-lead.js";
import { projectOnLead, ZERO_VECTOR } from "../heart-vector.js";
import { J_UPSTROKE_MS } from "../measure/beat-measures.test-support.js";
import { createLayerSource } from "./beat-layers.js";
import {
  stageTable,
  TEST_PRESET,
  pathologyOf,
  identityResidue,
} from "./layer-fixtures.test-support.js";
import { beatDifference } from "./layer-window.test-support.js";
import { qrsForceShare } from "./r-loss.js";

import type { EcgLead } from "../ecg-lead.js";
import type { HeartVector } from "../heart-vector.js";
import type { ChestShares, LayerSet, LayerTable, QrLayer, RGainLayer } from "./layer-data.js";
import type { BeatDifference } from "./layer-window.test-support.js";

/**
 * The R loss of the Q/R layer removes the share of every QRS force of the template that
 * points towards the infarct, as a change of the QRS vectors that stops at the J point.
 */

function lossTable(fraction: number, directionMm: HeartVector): LayerTable {
  const set: LayerSet = {
    stFactor: 1,
    qr: { vectorMm: ZERO_VECTOR, rLoss: { fraction, directionMm } },
  };
  return stageTable("acute", set);
}

const LEFT: HeartVector = { x: 1, y: 0, z: 0 };

/** A direction with a component on every axis, so that every chest lead sees the loss. */
const SLANTED: HeartVector = { x: 0.4, y: 0.5, z: 0.77 };

function sharesTable(chestShare: ChestShares): LayerTable {
  const set: LayerSet = {
    stFactor: 1,
    qr: { vectorMm: ZERO_VECTOR, rLoss: { fraction: 1, directionMm: SLANTED, chestShare } },
  };
  return stageTable("acute", set);
}

function gainTable(gain: RGainLayer): LayerTable {
  return stageTable("acute", { stFactor: 1, qr: { vectorMm: ZERO_VECTOR, gain } });
}

const ACUTE = pathologyOf(TEST_PRESET, 4.5, "acute");

/** The difference `d(t)` of a lead of a measured beat, in millivolts. */
function dOf(beat: BeatDifference, lead: EcgLead): Float64Array {
  // A destructured computed key is a typed lookup of the twelve leads.
  const { [lead]: samples } = beat.d;
  return samples;
}

describe("R loss", () => {
  it("keeps the force of the QRS up to 8 ms before J and takes it to 0 at J (the complement of the ST rise)", () => {
    expect(J_UPSTROKE_MS).toBe(8);
    expect(qrsForceShare(1000, 900)).toBe(1);
    expect(qrsForceShare(1000, 992)).toBe(1);
    expect(qrsForceShare(1000, 996)).toBeCloseTo(0.5, 12);
    expect(qrsForceShare(1000, 1000)).toBe(0);
    expect(qrsForceShare(1000, 1100)).toBe(0);
    expect(qrsForceShare(1000, 994)).toBeGreaterThan(qrsForceShare(1000, 998));
  });

  it("removes the leftward force of the QRS from lead I and leaves nothing at J and after it", () => {
    const beat = beatDifference(lossTable(1, LEFT), {
      pathology: pathologyOf(TEST_PRESET, 4.5, "acute"),
    });

    const lowest = Math.min(...Array.from(beat.d.I));
    expect(lowest).toBeLessThan(-0.5);
    for (let time = beat.jMs; time < beat.onsetMs + 800; time += 1) {
      expect(Math.abs(beat.at("I", time)), `${String(time - beat.onsetMs)} ms`).toBeLessThan(1e-9);
    }
    expect(Math.max(...Array.from(beat.d.I))).toBeLessThan(0.02);
  });

  it("scales with the fraction: half the loss is half the change", () => {
    const pathology = pathologyOf(TEST_PRESET, 4.5, "acute");
    const full = beatDifference(lossTable(1, LEFT), { pathology });
    const half = beatDifference(lossTable(0.5, LEFT), { pathology });

    for (const lead of ECG_LEADS) {
      const { [lead]: fullSamples } = full.d;
      const { [lead]: halfSamples } = half.d;
      const worst = Math.max(
        ...fullSamples.map((value, index) => Math.abs(0.5 * value - (halfSamples.at(index) ?? 0))),
      );
      expect(worst, lead).toBeLessThan(1e-12);
    }
  });

  it("keeps Einthoven's and Goldberger's identities exact", () => {
    const beat = beatDifference(lossTable(0.8, { x: 0.4, y: 0.7, z: -0.3 }), {
      pathology: pathologyOf(TEST_PRESET, 4.5, "acute"),
    });

    expect(identityResidue(beat.d)).toBeLessThan(1e-12);
  });

  it("removes only the force that points towards the infarct: a direction against the QRS changes little", () => {
    const pathology = pathologyOf(TEST_PRESET, 4.5, "acute");
    const towards = beatDifference(lossTable(1, LEFT), { pathology });
    const against = beatDifference(lossTable(1, { x: -1, y: 0, z: 0 }), { pathology });

    expect(Math.min(...Array.from(towards.d.I))).toBeLessThan(-0.5);
    expect(Math.min(...Array.from(against.d.I))).toBeGreaterThan(-0.5);
    expect(Math.max(...Array.from(against.d.I))).toBeGreaterThan(0);
  });

  it("adds no layer for a fraction of 0 or a direction of length 0", () => {
    const pathology = pathologyOf(TEST_PRESET, 4.5, "acute");

    expect(createLayerSource(pathology, lossTable(0, LEFT))).toBeDefined();
    expect(
      beatDifference(lossTable(0, LEFT), { pathology }).d.I.every((value) => value === 0),
    ).toBe(true);
    expect(
      beatDifference(lossTable(1, ZERO_VECTOR), { pathology }).d.I.every((value) => value === 0),
    ).toBe(true);
  });
});

describe("AM-02 chest restore", () => {
  it("AM-02 adds back none of the removed force without a share and all of it with a share of 1", () => {
    const none = beatDifference(sharesTable({}), { pathology: ACUTE });
    const full = beatDifference(sharesTable({ V3: 1 }), { pathology: ACUTE });

    expect(Math.min(...Array.from(none.d.V3))).toBeLessThan(-0.1);
    for (const sample of full.d.V3) {
      expect(Math.abs(sample)).toBeLessThan(1e-12);
    }
    for (const lead of ["V1", "V2", "V4", "V5", "V6"] as const) {
      expect(Array.from(dOf(full, lead)), lead).toEqual(Array.from(dOf(none, lead)));
    }
  });

  it("AM-02 scales with the share: half restores half, a negative share removes more", () => {
    const none = beatDifference(sharesTable({}), { pathology: ACUTE });
    const half = beatDifference(sharesTable({ V5: 0.5 }), { pathology: ACUTE });
    const more = beatDifference(sharesTable({ V5: -0.5 }), { pathology: ACUTE });

    none.d.V5.forEach((value, index) => {
      expect(0.5 * value, `half ${String(index)}`).toBeCloseTo(
        half.d.V5.at(index) ?? Number.NaN,
        12,
      );
      expect(1.5 * value, `more ${String(index)}`).toBeCloseTo(
        more.d.V5.at(index) ?? Number.NaN,
        12,
      );
    });
    expect(Math.min(...Array.from(more.d.V5))).toBeLessThan(Math.min(...Array.from(none.d.V5)));
  });

  it("AM-02 restores the projection of the removed force on the lead: a lead the loss does not reach gets nothing", () => {
    const direction: HeartVector = { x: 0, y: 1, z: 0 };
    const set = (chestShare: ChestShares): LayerTable =>
      stageTable("acute", {
        stFactor: 1,
        qr: { vectorMm: ZERO_VECTOR, rLoss: { fraction: 1, directionMm: direction, chestShare } },
      });
    const without = beatDifference(set({}), { pathology: ACUTE });
    const restored = beatDifference(set({ V1: 1, V2: 1, V3: 1, V4: 1, V5: 1, V6: 1 }), {
      pathology: ACUTE,
    });

    for (const lead of CHEST_LEADS) {
      const expected = Math.abs(projectOnLead(direction, lead)) > 1e-9;
      expect(Math.max(...dOf(without, lead).map(Math.abs)) > 1e-6, lead).toBe(expected);
      expect(Math.max(...dOf(restored, lead).map(Math.abs)), lead).toBeLessThan(1e-12);
    }
  });

  it("AM-02 leaves the limb leads exact: any shares change them by less than 1e-9 mV and the identities hold", () => {
    const without = beatDifference(sharesTable({}), { pathology: ACUTE });
    const shares = beatDifference(
      sharesTable({ V1: 1, V2: -2, V3: 0.3, V4: 1.7, V5: -0.4, V6: 0.9 }),
      { pathology: ACUTE },
    );

    for (const lead of LIMB_LEADS) {
      const worst = Math.max(
        ...dOf(without, lead).map((value, index) =>
          Math.abs(value - (dOf(shares, lead).at(index) ?? 0)),
        ),
      );
      expect(worst, lead).toBeLessThan(1e-9);
    }
    expect(identityResidue(shares.d)).toBeLessThan(1e-9);
  });

  it("AM-02 rejects a share for a limb lead at compile time and takes only chest leads at run time", () => {
    // @ts-expect-error aVF is a limb lead and has no chest share
    const rejected: ChestShares = { aVF: 1 };
    const accepted: ChestShares = { V6: 0 };

    expect(Object.keys(rejected)).toEqual(["aVF"]);
    expect(Object.keys(accepted)).toEqual(["V6"]);
    const beat = beatDifference(sharesTable(rejected), { pathology: ACUTE });
    const plain = beatDifference(sharesTable({}), { pathology: ACUTE });
    for (const lead of ECG_LEADS) {
      expect(Array.from(dOf(beat, lead)), lead).toEqual(Array.from(dOf(plain, lead)));
    }
  });
});

describe("AM-03 R gain pulse", () => {
  const GAIN: RGainLayer = { centre: 0.4, sigma: 0.15, vectorMm: { x: 8, y: 0, z: 0 } };

  it.each([60, 96, 150])(
    "AM-03 puts the peak 0.4 of a QRS of %s ms after the onset, 0.15 of it wide, with the height of the vector",
    (qrsMs) => {
      const beat = beatDifference(gainTable(GAIN), { pathology: ACUTE, qrsMs });
      const centre = beat.onsetMs + Math.round(0.4 * qrsMs);
      const sigma = 0.15 * qrsMs;
      const gaussian = (distanceMs: number): number => Math.exp(-0.5 * (distanceMs / sigma) ** 2);

      expect(beat.at("I", centre)).toBeCloseTo(
        0.8 * gaussian(centre - (beat.onsetMs + 0.4 * qrsMs)),
        6,
      );
      expect(beat.at("I", centre + 10)).toBeCloseTo(
        0.8 * gaussian(centre + 10 - (beat.onsetMs + 0.4 * qrsMs)),
        6,
      );
      expect(beat.at("I", centre - 10)).toBeCloseTo(
        0.8 * gaussian(centre - 10 - (beat.onsetMs + 0.4 * qrsMs)),
        6,
      );
      expect(Math.max(...Array.from(beat.d.I))).toBeLessThanOrEqual(0.8 + 1e-12);
      expect(Math.min(...Array.from(beat.d.I))).toBeGreaterThanOrEqual(-1e-12);
    },
  );

  it("AM-03 draws a pulse that has left no more than 1e-3 of its height at the J point", () => {
    const beat = beatDifference(gainTable(GAIN), { pathology: ACUTE, qrsMs: 96 });

    expect(Math.abs(beat.at("I", beat.jMs))).toBeLessThan(1e-3 * 0.8);
  });

  it("AM-03 along z leaves the limb leads untouched and changes the chest leads by their z projection", () => {
    const beat = beatDifference(
      gainTable({ centre: 0.4, sigma: 0.15, vectorMm: { x: 0, y: 0, z: 10 } }),
      { pathology: ACUTE, qrsMs: 100 },
    );
    const centre = beat.onsetMs + 40;

    for (const lead of LIMB_LEADS) {
      expect(Math.max(...dOf(beat, lead).map(Math.abs)), lead).toBeLessThan(1e-12);
    }
    for (const lead of CHEST_LEADS) {
      expect(beat.at(lead, centre), lead).toBeCloseTo(projectOnLead({ x: 0, y: 0, z: 1 }, lead), 9);
    }
    expect(identityResidue(beat.d)).toBeLessThan(1e-12);
  });

  it("AM-03 adds the pulse to the early pulse and the loss without changing either", () => {
    const early: HeartVector = { x: -4, y: 1, z: 2 };
    const loss = { fraction: 1, directionMm: LEFT };
    const alone = (qr: QrLayer): LayerTable => stageTable("acute", { stFactor: 1, qr });
    const options = { pathology: ACUTE, qrsMs: 96 };
    const parts = beatDifference(alone({ vectorMm: early, rLoss: loss }), options);
    const gain = beatDifference(alone({ vectorMm: ZERO_VECTOR, gain: GAIN }), options);
    const all = beatDifference(alone({ vectorMm: early, rLoss: loss, gain: GAIN }), options);

    for (const lead of ECG_LEADS) {
      dOf(all, lead).forEach((value, index) => {
        expect(value, `${lead} ${String(index)}`).toBeCloseTo(
          (dOf(parts, lead).at(index) ?? 0) + (dOf(gain, lead).at(index) ?? 0),
          12,
        );
      });
    }
  });

  it("AM-03 adds no layer without a vector: a gain of 0 draws nothing", () => {
    const beat = beatDifference(gainTable({ centre: 0.4, sigma: 0.15, vectorMm: ZERO_VECTOR }), {
      pathology: ACUTE,
    });

    for (const lead of ECG_LEADS) {
      expect(
        dOf(beat, lead).every((value) => value === 0),
        lead,
      ).toBe(true);
    }
  });
});
