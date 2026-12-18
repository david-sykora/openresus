import { describe, expect, it } from "vitest";

import { findGoldenProblems } from "./golden-check.js";
import {
  GOLDEN_DIRECTORY,
  GOLDEN_SAMPLE_COUNT,
  GoldenFileSchema,
  createGolden,
  goldenPath,
  planGoldenFiles,
} from "./golden.js";
import { createMemorySystem } from "./memory-system.test-support.js";
import { catalogueRhythms, rhythmById } from "./rhythms.js";

import type { MemorySystem } from "./memory-system.test-support.js";

function currentFiles(): Record<string, string> {
  return Object.fromEntries(planGoldenFiles());
}

function systemWith(files: Readonly<Record<string, string>>): MemorySystem {
  return createMemorySystem(files);
}

describe("golden files", () => {
  it("holds 2500 samples: ten seconds at 250 Hz", () => {
    expect(GOLDEN_SAMPLE_COUNT).toBe(2500);
    expect(createGolden(rhythmById("sinus", 0)).samples).toHaveLength(2500);
  });

  it("draws lead II from time 0 and keeps the rhythm in the file", () => {
    const golden = createGolden(rhythmById("sinus", 0));

    expect(GoldenFileSchema.safeParse(golden).success).toBe(true);
    expect(golden.lead).toBe("II");
    expect(golden.t0Ms).toBe(0);
    expect(golden.rhythm.id).toBe("sinus");
  });

  it("rounds the samples far below the tolerance of 1e-6", () => {
    const golden = createGolden(rhythmById("sinus", 0));

    expect(
      golden.samples.every((value) => Math.abs(value * 1e7 - Math.round(value * 1e7)) < 1e-6),
    ).toBe(true);
  });

  it("plans one file per catalogue rhythm in the golden folder", () => {
    const plan = planGoldenFiles();

    expect([...plan.keys()]).toEqual(catalogueRhythms().map((rhythm) => goldenPath(rhythm.id)));
    expect(goldenPath("vf")).toBe(`${GOLDEN_DIRECTORY}/vf.json`);
    for (const json of plan.values()) {
      expect(GoldenFileSchema.safeParse(JSON.parse(json)).success).toBe(true);
    }
  });

  it("rejects a file with the wrong number of samples or lead", () => {
    const golden = createGolden(rhythmById("sinus", 0));

    expect(GoldenFileSchema.safeParse({ ...golden, samples: [0] }).success).toBe(false);
    expect(GoldenFileSchema.safeParse({ ...golden, lead: "V1" }).success).toBe(false);
    expect(GoldenFileSchema.safeParse({ ...golden, extra: 1 }).success).toBe(false);
  });
});

describe("golden check", () => {
  it("finds nothing wrong with current golden files", () => {
    expect(findGoldenProblems(systemWith(currentFiles()))).toEqual([]);
  });

  it("reports a missing file", () => {
    const files = currentFiles();
    Reflect.deleteProperty(files, goldenPath("vf"));

    expect(findGoldenProblems(systemWith(files))).toEqual([
      `${goldenPath("vf")}: missing; run \`pnpm waveforms:golden\``,
    ]);
  });

  it("reports a file that is not a golden file", () => {
    const files = { ...currentFiles(), [goldenPath("vf")]: JSON.stringify({ samples: [] }) };

    expect(findGoldenProblems(systemWith(files))).toEqual([
      `${goldenPath("vf")}: not a golden file; run \`pnpm waveforms:golden\``,
    ]);
  });

  it("reports samples that no longer match the generator", () => {
    const golden = createGolden(rhythmById("sinus", 0));
    const drifted = {
      ...golden,
      samples: golden.samples.map((value, index) => (index === 700 ? value + 0.01 : value)),
    };
    const files = { ...currentFiles(), [goldenPath("sinus")]: JSON.stringify(drifted) };

    const problems = findGoldenProblems(systemWith(files));

    expect(problems).toHaveLength(1);
    expect(problems.at(0)).toContain("differs from the generator by 1.00e-2");
  });

  it("accepts a difference below the tolerance", () => {
    const golden = createGolden(rhythmById("sinus", 0));
    const nudged = { ...golden, samples: golden.samples.map((value) => value + 5e-7) };
    const files = { ...currentFiles(), [goldenPath("sinus")]: JSON.stringify(nudged) };

    expect(findGoldenProblems(systemWith(files))).toEqual([]);
  });

  it("reports a file that describes another rhythm than the catalogue", () => {
    const golden = createGolden(rhythmById("sinus", 0));
    const other = { ...golden, rhythm: { ...golden.rhythm, rateBpm: 90 } };
    const files = { ...currentFiles(), [goldenPath("sinus")]: JSON.stringify(other) };

    const problems = findGoldenProblems(systemWith(files));

    expect(problems.some((problem) => problem.includes("describes another rhythm"))).toBe(true);
  });
});
