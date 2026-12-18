import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { EcgPathologySchema } from "@openresus/protocol";
import { ECG_LEADS } from "@openresus/waveforms";

import { GOLDEN_12_TOLERANCE, findGolden12Problems } from "./golden-12-check.js";
import {
  GOLDEN_12_PATHOLOGY_FILES,
  GOLDEN_12_RHYTHM_IDS,
  GOLDEN_12_SAMPLE_COUNT,
  Golden12FileSchema,
  createGolden12,
  golden12Path,
  golden12PathologyOf,
  golden12PathologyPath,
  leadOfGolden12,
  planGolden12Files,
} from "./golden-12.js";
import { createMemorySystem } from "./memory-system.test-support.js";
import { rhythmById } from "./rhythms.js";
import { createSystemAccess } from "./system.js";

import type { Golden12File } from "./golden-12.js";

function writtenFiles(): Record<string, string> {
  return Object.fromEntries(planGolden12Files());
}

describe("12-lead golden files", () => {
  it("plans one file for each of the eleven rhythms and the two files with a pathology", () => {
    expect([...planGolden12Files().keys()]).toEqual([
      "packages/waveforms/src/ecg/golden-12/sinus.json",
      "packages/waveforms/src/ecg/golden-12/junctional.json",
      "packages/waveforms/src/ecg/golden-12/bundle-branch-block.json",
      "packages/waveforms/src/ecg/golden-12/right-bundle-branch-block.json",
      "packages/waveforms/src/ecg/golden-12/vt-pulse.json",
      "packages/waveforms/src/ecg/golden-12/idioventricular.json",
      "packages/waveforms/src/ecg/golden-12/av-block-3.json",
      "packages/waveforms/src/ecg/golden-12/paced.json",
      "packages/waveforms/src/ecg/golden-12/vf.json",
      "packages/waveforms/src/ecg/golden-12/atrial-fibrillation.json",
      "packages/waveforms/src/ecg/golden-12/atrial-flutter.json",
      "packages/waveforms/src/ecg/golden-12/sinus-stemiProximalLad-4.5-acute.json",
      "packages/waveforms/src/ecg/golden-12/sinus-nsteLateral-1.5.json",
    ]);
    expect(GOLDEN_12_RHYTHM_IDS).toHaveLength(11);
    expect(GOLDEN_12_PATHOLOGY_FILES).toHaveLength(2);
    expect(planGolden12Files().size).toBe(13);
    expect(golden12Path("sinus")).toBe("packages/waveforms/src/ecg/golden-12/sinus.json");
  });

  it("draws 625 samples at 250 Hz from time 0 for the twelve leads in order, rounded to 1e-4 mV", () => {
    const golden = createGolden12(rhythmById("bundle-branch-block", 0));

    expect(Golden12FileSchema.parse(golden)).toEqual(golden);
    expect(golden.t0Ms).toBe(0);
    expect(golden.sampleRateHz).toBe(250);
    expect(Object.keys(golden.leads)).toEqual([...ECG_LEADS]);
    for (const lead of ECG_LEADS) {
      const samples = leadOfGolden12(golden, lead);
      expect(samples).toHaveLength(GOLDEN_12_SAMPLE_COUNT);
      for (const value of samples) {
        expect(Math.abs(value * 1e4 - Math.round(value * 1e4))).toBeLessThan(1e-6);
      }
    }
  });

  it("keeps the identities of the limb leads within the rounding in the file", () => {
    const golden = createGolden12(rhythmById("sinus", 0));
    const [i, ii, iii] = [
      leadOfGolden12(golden, "I"),
      leadOfGolden12(golden, "II"),
      leadOfGolden12(golden, "III"),
    ];

    for (const [index, value] of ii.entries()) {
      expect(Math.abs((i.at(index) ?? 0) + (iii.at(index) ?? 0) - value)).toBeLessThan(2e-4);
    }
  });

  it("draws the same file every time", () => {
    expect(planGolden12Files()).toEqual(planGolden12Files());
  });

  it("rejects a file with an unknown field, a missing lead or a wrong number of samples", () => {
    const golden = createGolden12(rhythmById("sinus", 0));

    expect(Golden12FileSchema.safeParse({ ...golden, extra: 1 }).success).toBe(false);
    expect(Golden12FileSchema.safeParse({ ...golden, t0Ms: 5 }).success).toBe(false);
    expect(Golden12FileSchema.safeParse({ ...golden, sampleRateHz: 500 }).success).toBe(false);
    expect(
      Golden12FileSchema.safeParse({ ...golden, leads: { ...golden.leads, V6: [0] } }).success,
    ).toBe(false);
    const { V6: removed, ...fewer } = golden.leads;
    expect(removed).toHaveLength(GOLDEN_12_SAMPLE_COUNT);
    expect(Golden12FileSchema.safeParse({ ...golden, leads: fewer }).success).toBe(false);
  });
});

/** The four files of supraventricular rhythms and bundle branch blocks. */
const SUPRAVENTRICULAR_RHYTHMS: readonly string[] = [
  "sinus",
  "junctional",
  "bundle-branch-block",
  "right-bundle-branch-block",
];

/** The four files of rhythms with ventricular complexes. */
const VENTRICULAR_RHYTHMS: readonly string[] = [
  "vt-pulse",
  "idioventricular",
  "av-block-3",
  "paced",
];

/** The three files of continuous signals. */
const CONTINUOUS_RHYTHMS: readonly string[] = ["vf", "atrial-fibrillation", "atrial-flutter"];

describe("size of the 12-lead golden files", () => {
  const system = createSystemAccess(fileURLToPath(new URL("../../..", import.meta.url)));
  const sizeOf = (path: string): number =>
    new TextEncoder().encode(system.readTextFile(path) ?? "").length;

  it("keeps the four files of supraventricular rhythms under 300 KB together", () => {
    const sizes = SUPRAVENTRICULAR_RHYTHMS.map((id) => sizeOf(golden12Path(id)));

    expect(sizes.every((size) => size > 50_000)).toBe(true);
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(300_000);
  });

  // Four files of 625 samples x 12 leads at 1e-4 mV (Prettier width 100) take 270 KB.
  it("keeps the four files of ventricular complexes under 280 KB together", () => {
    const sizes = VENTRICULAR_RHYTHMS.map((id) => sizeOf(golden12Path(id)));

    expect(sizes.every((size) => size > 50_000)).toBe(true);
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(280_000);
  });

  // Three files of the same format take about 67 KB each (201 KB together).
  it("keeps the three files of continuous signals under 210 KB together", () => {
    const sizes = CONTINUOUS_RHYTHMS.map((id) => sizeOf(golden12Path(id)));

    expect(sizes.every((size) => size > 50_000)).toBe(true);
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(210_000);
  });

  it("keeps the files of atrial fibrillation and flutter at 60 to 70 KB each", () => {
    const sizes = ["atrial-fibrillation", "atrial-flutter"].map((id) => sizeOf(golden12Path(id)));

    expect(sizes.every((size) => size > 60_000 && size < 70_000)).toBe(true);
  });

  it("keeps every file of the golden-12 folder under 1 MB together", () => {
    const names = system.listFiles("packages/waveforms/src/ecg/golden-12");
    const total = names.reduce(
      (sum, name) => sum + sizeOf(`packages/waveforms/src/ecg/golden-12/${name}`),
      0,
    );

    expect(names.length).toBeGreaterThanOrEqual(
      SUPRAVENTRICULAR_RHYTHMS.length + VENTRICULAR_RHYTHMS.length + CONTINUOUS_RHYTHMS.length,
    );
    expect(total).toBeLessThan(1_000_000);
  });
});

describe("size of the 12-lead golden files with a pathology", () => {
  const system = createSystemAccess(fileURLToPath(new URL("../../..", import.meta.url)));
  const sizes = GOLDEN_12_PATHOLOGY_FILES.map(
    (file) =>
      new TextEncoder().encode(system.readTextFile(golden12PathologyPath(file)) ?? "").length,
  );

  it("keeps the two files under 150 KB together", () => {
    expect(sizes).toHaveLength(2);
    expect(sizes.every((size) => size > 50_000)).toBe(true);
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(150_000);
  });
});

describe("12-lead golden check", () => {
  it("accepts files that are current", () => {
    expect(findGolden12Problems(createMemorySystem(writtenFiles()))).toEqual([]);
  });

  it("names every missing file", () => {
    const problems = findGolden12Problems(createMemorySystem({}));

    expect(problems).toHaveLength(13);
    expect(problems.at(0)).toContain("sinus.json: missing");
  });

  it("refuses a file that is not a 12-lead golden file", () => {
    const files = { ...writtenFiles(), [golden12Path("sinus")]: JSON.stringify({ rhythm: 1 }) };

    expect(findGolden12Problems(createMemorySystem(files))).toEqual([
      expect.stringContaining("sinus.json: not a 12-lead golden file"),
    ]);
  });

  it("refuses a file that describes another rhythm than the catalogue", () => {
    const golden = createGolden12(rhythmById("sinus", 0));
    const other: Golden12File = { ...golden, rhythm: { ...golden.rhythm, rateBpm: 61 } };
    const files = { ...writtenFiles(), [golden12Path("sinus")]: JSON.stringify(other) };

    expect(findGolden12Problems(createMemorySystem(files))).toEqual([
      expect.stringContaining("sinus.json: describes another rhythm"),
    ]);
  });

  it("compares within 1e-4 mV: a drift of 0.5e-4 passes and one of 3e-4 fails", () => {
    const golden = createGolden12(rhythmById("sinus", 0));
    const shifted = (by: number): string =>
      JSON.stringify({
        ...golden,
        leads: { ...golden.leads, V3: golden.leads.V3.map((value) => value + by) },
      });

    expect(GOLDEN_12_TOLERANCE).toBe(1e-4);
    expect(
      findGolden12Problems(
        createMemorySystem({ ...writtenFiles(), [golden12Path("sinus")]: shifted(0.5e-4) }),
      ),
    ).toEqual([]);
    const problems = findGolden12Problems(
      createMemorySystem({ ...writtenFiles(), [golden12Path("sinus")]: shifted(3e-4) }),
    );
    expect(problems).toEqual([expect.stringContaining("sinus.json: differs from the generator")]);
  });
});

describe("12-lead golden files with an ECG pathology", () => {
  const PATHOLOGY = EcgPathologySchema.parse({
    preset: "stemiAnteroseptal",
    stMm: 3.5,
    stage: "acute",
    sinceMs: 0,
    previous: { preset: "none", stMm: null, stage: null },
  });

  it("has no pathology field in any golden file of the catalogue", () => {
    const files = planGolden12Files();
    for (const id of GOLDEN_12_RHYTHM_IDS) {
      const text = files.get(golden12Path(id)) ?? "null";

      expect("pathology" in Golden12FileSchema.parse(JSON.parse(text)), id).toBe(false);
    }
  });

  it("keeps the pathology in the file and draws the samples with it", () => {
    const golden = createGolden12(rhythmById("sinus", 0), PATHOLOGY);

    expect(golden.pathology).toEqual(PATHOLOGY);
    expect(Golden12FileSchema.parse(golden)).toEqual(golden);
    expect(Object.keys(golden)).toEqual(["rhythm", "pathology", "t0Ms", "sampleRateHz", "leads"]);
    const without = createGolden12(rhythmById("sinus", 0)).leads;
    // The layer table is filled: the acute proximal LAD pattern changes the chest leads and the limb leads.
    expect(golden.leads.V3).not.toEqual(without.V3);
    expect(golden.leads.II).not.toEqual(without.II);
    expect(golden.leads.V3.length).toBe(without.V3.length);
  });

  it("accepts a file with a pathology in the check and refuses an invalid pathology", () => {
    const golden = createGolden12(rhythmById("sinus", 0), PATHOLOGY);
    const files = { ...writtenFiles(), [golden12Path("sinus")]: JSON.stringify(golden) };
    const invalid = { ...golden, pathology: { ...PATHOLOGY, stMm: 99 } };

    expect(findGolden12Problems(createMemorySystem(files))).toEqual([]);
    expect(Golden12FileSchema.safeParse(invalid).success).toBe(false);
    expect(
      findGolden12Problems(
        createMemorySystem({ ...files, [golden12Path("sinus")]: JSON.stringify(invalid) }),
      ),
    ).toEqual([expect.stringContaining("sinus.json: not a 12-lead golden file")]);
  });
});

describe("12-lead golden files with a pathology in the plan", () => {
  const [lad, nste] = GOLDEN_12_PATHOLOGY_FILES;

  it("names the files like the review pages: rhythm, preset, ST value and stage", () => {
    expect(GOLDEN_12_PATHOLOGY_FILES.map((file) => golden12PathologyPath(file))).toEqual([
      "packages/waveforms/src/ecg/golden-12/sinus-stemiProximalLad-4.5-acute.json",
      "packages/waveforms/src/ecg/golden-12/sinus-nsteLateral-1.5.json",
    ]);
  });

  it("plans each file with its pathology from time 0 and the samples drawn with it", () => {
    const files = planGolden12Files();
    for (const file of GOLDEN_12_PATHOLOGY_FILES) {
      const golden = Golden12FileSchema.parse(
        JSON.parse(files.get(golden12PathologyPath(file)) ?? "null"),
      );

      expect(golden.pathology).toEqual(golden12PathologyOf(file));
      expect(golden.pathology?.sinceMs).toBe(0);
      // The file is JSON text, which has no negative zero.
      const drawn = createGolden12(rhythmById(file.rhythmId, 0), golden12PathologyOf(file)).leads;
      expect(golden.leads).toEqual(JSON.parse(JSON.stringify(drawn)));
    }
  });

  it("checks the files with their pathology: current files pass, a file with another pathology or without one fails", () => {
    const files = writtenFiles();
    if (lad === undefined || nste === undefined) {
      throw new Error("The plan has no pathology files");
    }
    const ladPath = golden12PathologyPath(lad);
    const plain = createGolden12(rhythmById("sinus", 0));
    const other = createGolden12(rhythmById("sinus", 0), golden12PathologyOf(nste));

    expect(findGolden12Problems(createMemorySystem(files))).toEqual([]);
    expect(
      findGolden12Problems(createMemorySystem({ ...files, [ladPath]: JSON.stringify(other) })),
    ).toEqual([
      expect.stringContaining("sinus-stemiProximalLad-4.5-acute.json: describes another pathology"),
    ]);
    expect(
      findGolden12Problems(createMemorySystem({ ...files, [ladPath]: JSON.stringify(plain) })),
    ).toEqual([expect.stringContaining("describes another pathology")]);
  });

  it("names a missing file with a pathology", () => {
    const files = writtenFiles();
    const missing = golden12PathologyPath(
      GOLDEN_12_PATHOLOGY_FILES[1] ?? {
        rhythmId: "sinus",
        value: { preset: "wellensA", stMm: null, stage: null },
      },
    );
    const { [missing]: removed, ...rest } = files;

    expect(removed).toBeDefined();
    expect(findGolden12Problems(createMemorySystem(rest))).toEqual([
      expect.stringContaining("sinus-nsteLateral-1.5.json: missing"),
    ]);
  });
});
