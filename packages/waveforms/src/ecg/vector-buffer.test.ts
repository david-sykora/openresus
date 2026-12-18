import { describe, expect, it } from "vitest";

import { WaveformError } from "../waveform-error.js";
import { addDipoleSignal } from "./dipole-signal.js";
import { ECG_LEADS } from "./ecg-lead.js";
import { projectOnLead } from "./heart-vector.js";
import { ECG_SAMPLE_RATE_HZ, createSampleGrid, timeOfSample } from "./sample-grid.js";
import {
  addChestOffsets,
  addChestShape,
  addShape,
  blendBuffers,
  createVectorBuffer,
  projectBuffer,
} from "./vector-buffer.js";

import type { ChestShares, DipoleSignal } from "./dipole-signal.js";

describe("heart vector over a window", () => {
  it("starts with zeros in all three components", () => {
    const buffer = createVectorBuffer(4);

    expect(Array.from(buffer.x)).toEqual([0, 0, 0, 0]);
    expect(Array.from(buffer.y)).toEqual([0, 0, 0, 0]);
    expect(Array.from(buffer.z)).toEqual([0, 0, 0, 0]);
  });

  it("adds a shape in the direction of a vector from the given sample on", () => {
    const buffer = createVectorBuffer(5);

    addShape(buffer, 1, Float64Array.from([1, 2, 3]), { x: 2, y: 0, z: -1 });
    addShape(buffer, 1, Float64Array.from([1, 1, 1]), { x: 1, y: 0, z: 0 });

    expect(Array.from(buffer.x)).toEqual([0, 3, 5, 7, 0]);
    expect(Array.from(buffer.y)).toEqual([0, 0, 0, 0, 0]);
    expect(Array.from(buffer.z)).toEqual([0, -1, -2, -3, 0]);
  });

  it("projects the buffer on every lead as the lead's vector times the heart vector", () => {
    const buffer = createVectorBuffer(3);
    addShape(buffer, 0, Float64Array.from([1, -0.5, 2]), { x: 0.4, y: 0.7, z: -0.2 });

    for (const lead of ECG_LEADS) {
      const samples = projectBuffer(buffer, lead);
      const factor = projectOnLead({ x: 0.4, y: 0.7, z: -0.2 }, lead);

      expect(samples.at(0), lead).toBeCloseTo(factor * 1, 12);
      expect(samples.at(1), lead).toBeCloseTo(factor * -0.5, 12);
      expect(samples.at(2), lead).toBeCloseTo(factor * 2, 12);
    }
  });

  it("blends two buffers with the weight of the second one per sample", () => {
    const before = createVectorBuffer(3);
    const after = createVectorBuffer(3);
    addShape(before, 0, Float64Array.from([1, 1, 1]), { x: 10, y: 20, z: 30 });
    addShape(after, 0, Float64Array.from([1, 1, 1]), { x: 0, y: 0, z: 0 });

    const mixed = blendBuffers(before, after, Float64Array.from([0, 0.25, 1]));

    expect(Array.from(mixed.x)).toEqual([10, 7.5, 0]);
    expect(Array.from(mixed.y)).toEqual([20, 15, 0]);
    expect(Array.from(mixed.z)).toEqual([30, 22.5, 0]);
  });
});

describe("a continuous signal is evaluated once per sample", () => {
  function countingSignal(calls: number[]): DipoleSignal {
    return {
      vector: { x: 0.5, y: 1, z: -1 },
      valueAt(timeMs: number): number {
        calls.push(timeMs);
        return timeMs / 1000;
      },
    };
  }

  it("calls the signal once per sample and not once per lead", () => {
    const grid = createSampleGrid(100, 50, ECG_SAMPLE_RATE_HZ);
    const buffer = createVectorBuffer(50);
    const calls: number[] = [];

    addDipoleSignal(buffer, grid, countingSignal(calls));
    for (const lead of ECG_LEADS) {
      projectBuffer(buffer, lead);
    }

    expect(calls).toEqual(Array.from({ length: 50 }, (_, index) => timeOfSample(grid, index)));
  });

  it("adds the signal along its vector, times the gain", () => {
    const grid = createSampleGrid(0, 4, 1000);
    const buffer = createVectorBuffer(4);

    addDipoleSignal(buffer, grid, countingSignal([]), 2);

    expect(Array.from(buffer.x)).toEqual([0, 0.001, 0.002, 0.003]);
    expect(Array.from(buffer.y)).toEqual([0, 0.002, 0.004, 0.006]);
    expect(Array.from(buffer.z)).toEqual([0, -0.002, -0.004, -0.006]);
  });
});

describe("additions to single chest leads", () => {
  it("starts without any chest addition and allocates one only for a lead that gets a non-zero one", () => {
    const buffer = createVectorBuffer(4);

    addChestShape(buffer, "V2", 1, Float64Array.from([1, 2]), 0);
    expect(buffer.chest.size).toBe(0);

    addChestShape(buffer, "V2", 1, Float64Array.from([1, 2]), 0.5);
    addChestShape(buffer, "V2", 0, Float64Array.from([1]), 1);

    expect(Array.from(buffer.chest.get("V2") ?? [])).toEqual([1, 0.5, 1, 0]);
    expect(buffer.chest.size).toBe(1);
  });

  it("adds the addition to its chest lead only and leaves every limb lead and every other chest lead alone", () => {
    const buffer = createVectorBuffer(3);
    addChestShape(buffer, "V4", 0, Float64Array.from([1, 1, 1]), 0.25);

    for (const lead of ECG_LEADS) {
      const signal = Float64Array.from([1, 2, 3]);
      addChestOffsets(signal, buffer, lead);

      expect(Array.from(signal), lead).toEqual(lead === "V4" ? [1.25, 2.25, 3.25] : [1, 2, 3]);
    }
    expect(Array.from(buffer.chest.keys())).toEqual(["V4"]);
  });

  it("blends the chest additions of two buffers with the same weights as the heart vector, a missing one counting as zero", () => {
    const before = createVectorBuffer(3);
    const after = createVectorBuffer(3);
    addChestShape(before, "V1", 0, Float64Array.from([2, 2, 2]), 1);
    addChestShape(after, "V6", 0, Float64Array.from([4, 4, 4]), 1);

    const blended = blendBuffers(before, after, Float64Array.from([0, 0.5, 1]));

    expect(Array.from(blended.chest.get("V1") ?? [])).toEqual([2, 1, 0]);
    expect(Array.from(blended.chest.get("V6") ?? [])).toEqual([0, 2, 4]);
    expect(
      blendBuffers(createVectorBuffer(2), createVectorBuffer(2), new Float64Array(2)).chest.size,
    ).toBe(0);
  });
});

describe("AW-01 near-field term of a signal", () => {
  const grid = createSampleGrid(0, 4, 1000);

  function signalWith(nearField: ChestShares, calls: number[] = []): DipoleSignal {
    return {
      vector: { x: 0.5, y: 1, z: -1 },
      nearField,
      valueAt(timeMs: number): number {
        calls.push(timeMs);
        return timeMs / 1000;
      },
    };
  }

  it("AW-01 adds the share of the signal to its chest leads only, times the gain, and leaves the heart vector as without the term", () => {
    const withTerm = createVectorBuffer(4);
    const without = createVectorBuffer(4);

    addDipoleSignal(withTerm, grid, signalWith({ V1: 1, V2: 0.3 }), 2);
    addDipoleSignal(without, grid, signalWith({}), 2);

    expect(Array.from(withTerm.x)).toEqual(Array.from(without.x));
    expect(Array.from(withTerm.y)).toEqual(Array.from(without.y));
    expect(Array.from(withTerm.z)).toEqual(Array.from(without.z));
    expect(without.chest.size).toBe(0);
    expect([...withTerm.chest.keys()]).toEqual(["V1", "V2"]);
    expect(Array.from(withTerm.chest.get("V1") ?? [])).toEqual([0, 0.002, 0.004, 0.006]);
    const second = Array.from(withTerm.chest.get("V2") ?? []);
    expect(second).toHaveLength(4);
    for (const [index, value] of [0, 0.0006, 0.0012, 0.0018].entries()) {
      expect(second.at(index)).toBeCloseTo(value, 12);
    }
  });

  it("AW-01 reaches no limb lead and no other chest lead through the projection of the buffer", () => {
    const buffer = createVectorBuffer(4);
    const plain = createVectorBuffer(4);
    addDipoleSignal(buffer, grid, signalWith({ V1: 1 }));
    addDipoleSignal(plain, grid, signalWith({}));

    for (const lead of ECG_LEADS) {
      const samples = projectBuffer(buffer, lead);
      addChestOffsets(samples, buffer, lead);
      const expected = projectBuffer(plain, lead);
      if (lead === "V1") {
        expected.set(expected.map((value, index) => value + index / 1000));
      }

      expect(Array.from(samples), lead).toEqual(Array.from(expected));
    }
  });

  it("evaluates a signal with a near-field term once per sample, not once per lead", () => {
    const calls: number[] = [];
    const buffer = createVectorBuffer(4);

    addDipoleSignal(buffer, grid, signalWith({ V1: 1, V2: 0.3, V6: -0.2 }, calls));
    for (const lead of ECG_LEADS) {
      projectBuffer(buffer, lead);
    }

    expect(calls).toEqual([0, 1, 2, 3]);
  });

  it("AW-01 rejects a share for a limb lead before the signal is evaluated (the term exists only for chest leads)", () => {
    // A string-keyed record passes the compile-time key type; the run-time check is what refuses it.
    const limbShare: Record<string, number> = { V1: 1, aVF: 0.5 };
    const calls: number[] = [];
    const buffer = createVectorBuffer(4);

    expect(() => {
      addDipoleSignal(buffer, grid, signalWith(limbShare, calls));
    }).toThrow(WaveformError);
    expect(() => {
      addDipoleSignal(buffer, grid, signalWith(limbShare, calls));
    }).toThrow(/chest lead, not to aVF/);
    expect(calls).toEqual([]);
    expect(buffer.chest.size).toBe(0);
  });

  it.each(["I", "II", "III", "aVR", "aVL", "aVF", "V7", ""])(
    "AW-01 rejects the lead name %j as a share with INVALID_GENERATOR_PARAMS",
    (name) => {
      const share: Record<string, number> = { [name]: 1 };

      expect(() => {
        addDipoleSignal(createVectorBuffer(4), grid, signalWith(share));
      }).toThrow(expect.objectContaining({ code: "INVALID_GENERATOR_PARAMS" }));
    },
  );
});
