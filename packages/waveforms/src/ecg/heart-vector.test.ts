import { describe, expect, it } from "vitest";

import * as waveforms from "../index.js";
import { CHEST_LEADS, ECG_LEADS, LIMB_LEADS } from "./ecg-lead.js";
import {
  LEAD_VECTORS,
  alongLeadII,
  projectOnLead,
  ZERO_VECTOR,
  rotateAboutAxis,
  scaleVector,
  shiftOffLeadII,
  vectorFromAngles,
} from "./heart-vector.js";

import type { ChestLead, EcgLead } from "./ecg-lead.js";
import type { HeartVector } from "./heart-vector.js";

/** The Dower rows of docs/architecture/twelve-lead.md section 2 (the z sign turned to anterior). */
const DOWER_ROWS: Readonly<Record<ChestLead, HeartVector>> = {
  V1: { x: -0.515, y: 0.157, z: 0.917 },
  V2: { x: 0.044, y: 0.164, z: 1.387 },
  V3: { x: 0.882, y: 0.098, z: 1.277 },
  V4: { x: 1.213, y: 0.127, z: 0.601 },
  V5: { x: 1.125, y: 0.127, z: 0.086 },
  V6: { x: 0.831, y: 0.076, z: -0.23 },
};

const SAMPLE_VECTORS: readonly HeartVector[] = [
  { x: 0.4, y: 0.7, z: -0.2 },
  { x: -0.3, y: 0.1, z: 0.9 },
  { x: 1.2, y: -0.8, z: 0.05 },
  { x: 0, y: 0, z: 1 },
];

function dot(first: HeartVector, second: HeartVector): number {
  return first.x * second.x + first.y * second.y + first.z * second.z;
}

function leadVector(lead: EcgLead): HeartVector {
  const { [lead]: vector } = LEAD_VECTORS;
  return vector;
}

function dowerRow(lead: ChestLead): HeartVector {
  const { [lead]: row } = DOWER_ROWS;
  return row;
}

function expectClose(actual: HeartVector, expected: HeartVector): void {
  expect(actual.x).toBeCloseTo(expected.x, 15);
  expect(actual.y).toBeCloseTo(expected.y, 15);
  expect(actual.z).toBeCloseTo(expected.z, 15);
}

describe("lead vectors", () => {
  it("has a lead vector for each of the twelve leads", () => {
    expect(Object.keys(LEAD_VECTORS).sort()).toEqual([...ECG_LEADS].sort());
  });

  it("gives lead I the vector (1, 0, 0) and lead II the exact vector (0.5, sqrt(3) / 2, 0)", () => {
    expect(LEAD_VECTORS.I).toEqual({ x: 1, y: 0, z: 0 });
    expect(LEAD_VECTORS.II).toEqual({ x: 0.5, y: Math.sqrt(3) / 2, z: 0 });
    expect(LEAD_VECTORS.II.y).not.toBe(0.866);
  });

  it("derives III, aVR, aVL and aVF from I and II", () => {
    const { I, II } = LEAD_VECTORS;
    const combine = (
      first: HeartVector,
      firstFactor: number,
      second: HeartVector,
      secondFactor: number,
    ): HeartVector => ({
      x: firstFactor * first.x + secondFactor * second.x,
      y: firstFactor * first.y + secondFactor * second.y,
      z: firstFactor * first.z + secondFactor * second.z,
    });

    expectClose(LEAD_VECTORS.III, combine(II, 1, I, -1));
    expectClose(LEAD_VECTORS.aVR, combine(I, -0.5, II, -0.5));
    expectClose(LEAD_VECTORS.aVL, combine(I, 1, II, -0.5));
    expectClose(LEAD_VECTORS.aVF, combine(II, 1, I, -0.5));
  });

  it("uses the Dower rows of the lead system for V1 to V6", () => {
    for (const lead of CHEST_LEADS) {
      expect(leadVector(lead), lead).toEqual(dowerRow(lead));
    }
  });

  it("projects a vector on a lead as the dot product with the lead vector", () => {
    for (const lead of ECG_LEADS) {
      for (const vector of SAMPLE_VECTORS) {
        expect(projectOnLead(vector, lead), lead).toBeCloseTo(dot(vector, leadVector(lead)), 12);
      }
    }
  });

  it("gives the zero vector 0 in every lead and flips the sign with the vector", () => {
    const vector = SAMPLE_VECTORS[0] ?? { x: 0, y: 0, z: 0 };

    for (const lead of ECG_LEADS) {
      expect(projectOnLead({ x: 0, y: 0, z: 0 }, lead)).toBeCloseTo(0, 15);
      expect(projectOnLead(scaleVector(vector, -1), lead)).toBeCloseTo(
        -projectOnLead(vector, lead),
        15,
      );
    }
  });

  it("exports the heart vector API from the package entry", () => {
    expect(waveforms.LEAD_VECTORS).toBe(LEAD_VECTORS);
    expect(waveforms.projectOnLead).toBe(projectOnLead);
  });

  it("keeps Einthoven's and Goldberger's identities for any vector", () => {
    for (const vector of SAMPLE_VECTORS) {
      const at = (lead: (typeof ECG_LEADS)[number]): number => projectOnLead(vector, lead);

      expect(at("I") + at("III")).toBeCloseTo(at("II"), 12);
      expect(at("aVR") + at("aVL") + at("aVF")).toBeCloseTo(0, 12);
    }
  });
});

describe("vectors in the chest leads", () => {
  it("shows a vector in a chest lead exactly through that lead's x, y and z coefficients", () => {
    for (const lead of CHEST_LEADS) {
      const row = dowerRow(lead);

      expect(projectOnLead({ x: 1, y: 0, z: 0 }, lead), lead).toBe(row.x);
      expect(projectOnLead({ x: 0, y: 1, z: 0 }, lead), lead).toBe(row.y);
      expect(projectOnLead({ x: 0, y: 0, z: 1 }, lead), lead).toBe(row.z);
      expect(projectOnLead({ x: 0.3, y: -0.5, z: 0.8 }, lead), lead).toBeCloseTo(
        0.3 * row.x - 0.5 * row.y + 0.8 * row.z,
        12,
      );
    }
  });

  it("gives the vector (0, 0, 1) the Dower z column in V1 to V6 and 0 in every limb lead", () => {
    const z = { x: 0, y: 0, z: 1 };

    expect(CHEST_LEADS.map((lead) => projectOnLead(z, lead))).toEqual([
      0.917, 1.387, 1.277, 0.601, 0.086, -0.23,
    ]);
    for (const lead of LIMB_LEADS) {
      expect(projectOnLead(z, lead), lead).toBeCloseTo(0, 15);
    }
  });

  it("changes a chest lead by the x and y coefficients only when the frontal part of a vector turns", () => {
    const before = { x: 0.6, y: 0.2, z: 0.5 };
    const after = { x: -0.2, y: 0.6, z: 0.5 };

    for (const lead of CHEST_LEADS) {
      const row = dowerRow(lead);
      const expected = row.x * (after.x - before.x) + row.y * (after.y - before.y);

      expect(projectOnLead(after, lead) - projectOnLead(before, lead), lead).toBeCloseTo(
        expected,
        12,
      );
    }
  });

  it("leaves every limb lead alone when only the z component changes", () => {
    for (const lead of LIMB_LEADS) {
      expect(projectOnLead({ x: 0.4, y: 0.7, z: 0 }, lead)).toBe(
        projectOnLead({ x: 0.4, y: 0.7, z: 0.9 }, lead),
      );
    }
  });
});

describe("the conversion of a length and two angles", () => {
  it("converts a length and two angles with x = m cos f, y = m sin f, z = m sin h", () => {
    const vector = vectorFromAngles(0.84, 60, -30);

    expect(vector.x).toBeCloseTo(0.84 * Math.cos(Math.PI / 3), 12);
    expect(vector.y).toBeCloseTo(0.84 * Math.sin(Math.PI / 3), 12);
    expect(vector.z).toBeCloseTo(-0.42, 12);
  });

  it("shows a converted dipole in the limb leads as m cos(f - lead angle)", () => {
    for (const frontalDeg of [-150, -90, -30, 0, 45, 60, 135, 200]) {
      const vector = vectorFromAngles(1.3, frontalDeg, 20);
      const radians = (degrees: number): number => (degrees * Math.PI) / 180;

      expect(projectOnLead(vector, "I")).toBeCloseTo(1.3 * Math.cos(radians(frontalDeg)), 12);
      expect(projectOnLead(vector, "II")).toBeCloseTo(1.3 * Math.cos(radians(frontalDeg - 60)), 12);
      expect(projectOnLead(vector, "III")).toBeCloseTo(
        1.3 * Math.cos(radians(frontalDeg - 120)),
        12,
      );
    }
  });

  it("VW-04 turns a vector about (0, 0, 1) like the frontal rotation (x cos a - y sin a, x sin a + y cos a, z)", () => {
    const vector = { x: 0.5, y: -0.3, z: 0.8 };
    const z = { x: 0, y: 0, z: 1 };

    for (const angle of [-200, -36, 0, 36, 90, 123, 180, 360]) {
      const turned = rotateAboutAxis(vector, z, angle);
      const cosine = Math.cos((angle * Math.PI) / 180);
      const sine = Math.sin((angle * Math.PI) / 180);

      expect(turned.x).toBeCloseTo(vector.x * cosine - vector.y * sine, 12);
      expect(turned.y).toBeCloseTo(vector.x * sine + vector.y * cosine, 12);
      expect(turned.z).toBeCloseTo(vector.z, 12);
    }
  });

  it("VW-04 turns (1, 0, 0) a quarter turn about (0, 0.7071, 0.7071) to (0, 0.7071, -0.7071)", () => {
    const axis = { x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 };
    const quarter = rotateAboutAxis({ x: 1, y: 0, z: 0 }, axis, 90);
    const half = rotateAboutAxis({ x: 0, y: 1, z: 0 }, axis, 180);

    expect(quarter.x).toBeCloseTo(0, 12);
    expect(quarter.y).toBeCloseTo(Math.SQRT1_2, 12);
    expect(quarter.z).toBeCloseTo(-Math.SQRT1_2, 12);
    // a half turn mirrors a vector about the axis: y becomes z
    expect(half.x).toBeCloseTo(0, 12);
    expect(half.y).toBeCloseTo(0, 12);
    expect(half.z).toBeCloseTo(1, 12);
  });

  it("VW-04 keeps the length of a vector and its component along the axis", () => {
    const axis = { x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 };
    const vector = { x: -0.2, y: 0.9, z: -0.4 };
    const along = (value: HeartVector): number => axis.y * value.y + axis.z * value.z;

    for (const angle of [-200, -36, 0, 36, 123, 270]) {
      const turned = rotateAboutAxis(vector, axis, angle);

      expect(Math.hypot(turned.x, turned.y, turned.z)).toBeCloseTo(
        Math.hypot(vector.x, vector.y, vector.z),
        12,
      );
      expect(along(turned)).toBeCloseTo(along(vector), 12);
    }
  });

  it("VW-04 leaves a vector unchanged by a full turn, turns it back by the opposite angle and normalises the axis", () => {
    const axis = { x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 };
    const vector = { x: -0.2, y: 0.9, z: -0.4 };
    const full = rotateAboutAxis(vector, axis, 360);
    const back = rotateAboutAxis(rotateAboutAxis(vector, axis, 47), axis, -47);
    const scaled = rotateAboutAxis(vector, { x: 0, y: 3, z: 3 }, 47);
    const unit = rotateAboutAxis(vector, axis, 47);

    expectClose(full, vector);
    expectClose(back, vector);
    expectClose(scaled, unit);
  });

  it("VW-04 refuses the zero vector as the axis", () => {
    expect(() => rotateAboutAxis({ x: 1, y: 0, z: 0 }, ZERO_VECTOR, 10)).toThrow(RangeError);
  });

  it("scales every component of a vector", () => {
    expect(scaleVector({ x: 1, y: -2, z: 3 }, 0.5)).toEqual({ x: 0.5, y: -1, z: 1.5 });
  });
});

describe("vectors moved off lead II", () => {
  it("keeps the projection on lead II of any vector exactly when it is shifted", () => {
    for (const base of SAMPLE_VECTORS) {
      const shifted = shiftOffLeadII(base, 0.37, -0.81);

      expect(projectOnLead(shifted, "II")).toBeCloseTo(projectOnLead(base, "II"), 15);
    }
  });

  it("moves the frontal part along -30 degrees (towards lead I) and the anterior part along z", () => {
    const shifted = shiftOffLeadII(ZERO_VECTOR, 1, 0.25);

    expect(shifted.x).toBeCloseTo(Math.sqrt(3) / 2, 15);
    expect(shifted.y).toBe(-0.5);
    expect(shifted.z).toBe(0.25);
    expect(projectOnLead(shifted, "I")).toBeGreaterThan(0.8);
    expect(projectOnLead(shifted, "II")).toBeCloseTo(0, 15);
  });

  it("gives a pulse without any projection on lead II from the zero vector", () => {
    expect(ZERO_VECTOR).toEqual({ x: 0, y: 0, z: 0 });
    expect(projectOnLead(shiftOffLeadII(ZERO_VECTOR, -0.5, 0.4), "II")).toBeCloseTo(0, 15);
  });
});

describe("WC-01 pulses written as a lead II value plus a shift off lead II", () => {
  it("WC-01 gives a vector along lead II exactly the lead II voltage asked for and nothing in z", () => {
    for (const valueMv of [-0.7, 0, 0.35, 1]) {
      const vector = alongLeadII(valueMv);

      expect(projectOnLead(vector, "II")).toBeCloseTo(valueMv, 15);
      expect(vector.z).toBe(0);
    }
  });

  it("WC-01 keeps the lead II voltage when the vector is shifted off lead II", () => {
    const shifted = shiftOffLeadII(alongLeadII(-0.4), 0.9, -0.3);

    expect(projectOnLead(shifted, "II")).toBeCloseTo(-0.4, 15);
    expect(shifted.z).toBe(-0.3);
  });
});
