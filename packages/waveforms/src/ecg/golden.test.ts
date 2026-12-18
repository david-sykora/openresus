import { describe, expect, it } from "vitest";
import { z } from "zod";

import { PatientRhythmSchema } from "@openresus/protocol";

import { maxDifference, peakToPeak } from "./ecg-fixtures.test-support.js";
import asystole from "./golden/asystole.json" with { type: "json" };
import atrialFibrillation from "./golden/atrial-fibrillation.json" with { type: "json" };
import atrialFlutter from "./golden/atrial-flutter.json" with { type: "json" };
import avBlock1 from "./golden/av-block-1.json" with { type: "json" };
import avBlock2Mobitz1 from "./golden/av-block-2-mobitz-1.json" with { type: "json" };
import avBlock2Mobitz2 from "./golden/av-block-2-mobitz-2.json" with { type: "json" };
import avBlock3 from "./golden/av-block-3.json" with { type: "json" };
import bundleBranchBlock from "./golden/bundle-branch-block.json" with { type: "json" };
import idioventricular from "./golden/idioventricular.json" with { type: "json" };
import junctional from "./golden/junctional.json" with { type: "json" };
import paced from "./golden/paced.json" with { type: "json" };
import pea from "./golden/pea.json" with { type: "json" };
import polymorphicVt from "./golden/polymorphic-vt.json" with { type: "json" };
import rightBundleBranchBlock from "./golden/right-bundle-branch-block.json" with { type: "json" };
import sinusBradycardia from "./golden/sinus-bradycardia.json" with { type: "json" };
import sinusTachycardia from "./golden/sinus-tachycardia.json" with { type: "json" };
import sinus from "./golden/sinus.json" with { type: "json" };
import svt from "./golden/svt.json" with { type: "json" };
import vfCoarse from "./golden/vf-coarse.json" with { type: "json" };
import vfFine from "./golden/vf-fine.json" with { type: "json" };
import vf from "./golden/vf.json" with { type: "json" };
import vtPulse from "./golden/vt-pulse.json" with { type: "json" };
import vtPulseless from "./golden/vt-pulseless.json" with { type: "json" };
import { sampleEcg } from "./sample-ecg.js";

/**
 * Golden snapshots: for every catalogue rhythm the lead II samples of ten
 * seconds from session time 0 at 250 Hz with a fixed seed. The files are
 * written by `pnpm waveforms:golden` (`tools/waveform-render`), which draws
 * them from the physiology catalogue; the waveform engine itself does not
 * depend on that package, so the descriptor of each rhythm is stored in its file.
 */

/** Largest difference of a sample from its snapshot in millivolts. */
const TOLERANCE_MV = 1e-6;

const SAMPLE_COUNT = 2500;

const GoldenFileSchema = z.strictObject({
  rhythm: PatientRhythmSchema,
  lead: z.literal("II"),
  t0Ms: z.literal(0),
  sampleRateHz: z.literal(250),
  samples: z.array(z.number()).length(SAMPLE_COUNT),
});

const GOLDEN_FILES: readonly unknown[] = [
  asystole,
  atrialFibrillation,
  atrialFlutter,
  avBlock1,
  avBlock2Mobitz1,
  avBlock2Mobitz2,
  avBlock3,
  bundleBranchBlock,
  idioventricular,
  junctional,
  paced,
  pea,
  polymorphicVt,
  rightBundleBranchBlock,
  sinus,
  sinusBradycardia,
  sinusTachycardia,
  svt,
  vf,
  vfCoarse,
  vfFine,
  vtPulse,
  vtPulseless,
];

const goldens = GOLDEN_FILES.map((file) => GoldenFileSchema.parse(file));

const CATALOGUE_RHYTHM_IDS: readonly string[] = [
  "asystole",
  "atrial-fibrillation",
  "atrial-flutter",
  "av-block-1",
  "av-block-2-mobitz-1",
  "av-block-2-mobitz-2",
  "av-block-3",
  "bundle-branch-block",
  "idioventricular",
  "junctional",
  "paced",
  "pea",
  "polymorphic-vt",
  "right-bundle-branch-block",
  "sinus",
  "sinus-bradycardia",
  "sinus-tachycardia",
  "svt",
  "vf",
  "vf-coarse",
  "vf-fine",
  "vt-pulse",
  "vt-pulseless",
];

describe("golden snapshots", () => {
  it("has one snapshot for every catalogue rhythm", () => {
    expect(goldens.map((golden) => golden.rhythm.id).sort()).toEqual(
      [...CATALOGUE_RHYTHM_IDS].sort(),
    );
  });

  it("uses a fixed seed and starts every rhythm at time 0", () => {
    expect(new Set(goldens.map((golden) => golden.rhythm.seed))).toEqual(new Set([20_261_011]));
    expect(new Set(goldens.map((golden) => golden.rhythm.startedAtMs))).toEqual(new Set([0]));
  });

  it.each(CATALOGUE_RHYTHM_IDS.map((id) => [id] as const))(
    "draws the snapshot of %s within 1e-6 mV",
    (id) => {
      const golden = goldens.find((entry) => entry.rhythm.id === id);
      expect(golden).toBeDefined();
      if (golden === undefined) {
        return;
      }

      const drawn = sampleEcg({
        rhythm: golden.rhythm,
        lead: golden.lead,
        t0Ms: golden.t0Ms,
        count: SAMPLE_COUNT,
        sampleRateHz: golden.sampleRateHz,
      });

      expect(drawn).toHaveLength(SAMPLE_COUNT);
      expect(maxDifference(drawn, golden.samples)).toBeLessThan(TOLERANCE_MV);
    },
  );

  it.each([["atrial-fibrillation"], ["atrial-flutter"]] as const)(
    "AW-01 AW-03 stores the lead II snapshot of %s as the engine's values rounded to 1e-7 mV, so that regenerating it writes the same file",
    (id) => {
      const golden = goldens.find((entry) => entry.rhythm.id === id);
      expect(golden).toBeDefined();
      if (golden === undefined) {
        return;
      }

      const drawn = sampleEcg({
        rhythm: golden.rhythm,
        lead: golden.lead,
        t0Ms: golden.t0Ms,
        count: SAMPLE_COUNT,
        sampleRateHz: golden.sampleRateHz,
      });

      expect(Array.from(drawn, (value) => Math.round(value * 1e7) / 1e7)).toEqual(golden.samples);
    },
  );

  it("keeps every snapshot a live signal in a plausible range", () => {
    for (const golden of goldens) {
      const size = peakToPeak(golden.samples);

      expect(golden.samples.every((value) => Number.isFinite(value))).toBe(true);
      expect(size).toBeGreaterThan(0);
      expect(size).toBeLessThan(2.5);
    }
  });

  it("would notice a change of the generator: another seed differs by more than the tolerance", () => {
    const golden = goldens.find((entry) => entry.rhythm.id === "atrial-fibrillation");
    expect(golden).toBeDefined();
    if (golden === undefined) {
      return;
    }

    const changed = sampleEcg({
      rhythm: { ...golden.rhythm, seed: 1 },
      lead: "II",
      t0Ms: 0,
      count: SAMPLE_COUNT,
    });

    expect(maxDifference(changed, golden.samples)).toBeGreaterThan(TOLERANCE_MV);
  });
});
