import { describe, expect, it } from "vitest";
import { z } from "zod";

import { EcgPathologySchema, PatientRhythmSchema } from "@openresus/protocol";

import { ECG_LEADS } from "./ecg-lead.js";
import lead2AtrialFibrillation from "./golden/atrial-fibrillation.json" with { type: "json" };
import lead2AtrialFlutter from "./golden/atrial-flutter.json" with { type: "json" };
import atrialFibrillation from "./golden-12/atrial-fibrillation.json" with { type: "json" };
import atrialFlutter from "./golden-12/atrial-flutter.json" with { type: "json" };
import avBlock3 from "./golden-12/av-block-3.json" with { type: "json" };
import bundleBranchBlock from "./golden-12/bundle-branch-block.json" with { type: "json" };
import idioventricular from "./golden-12/idioventricular.json" with { type: "json" };
import junctional from "./golden-12/junctional.json" with { type: "json" };
import paced from "./golden-12/paced.json" with { type: "json" };
import rightBundleBranchBlock from "./golden-12/right-bundle-branch-block.json" with { type: "json" };
import sinusNsteLateral from "./golden-12/sinus-nsteLateral-1.5.json" with { type: "json" };
import sinusStemiProximalLad from "./golden-12/sinus-stemiProximalLad-4.5-acute.json" with { type: "json" };
import sinus from "./golden-12/sinus.json" with { type: "json" };
import vf from "./golden-12/vf.json" with { type: "json" };
import vtPulse from "./golden-12/vt-pulse.json" with { type: "json" };
import { sampleEcgLeads } from "./sample-ecg-leads.js";

import type { EcgLead } from "./ecg-lead.js";

/**
 * 12-lead golden snapshots: for the rhythms `sinus`,
 * `junctional`, `bundle-branch-block`, `right-bundle-branch-block`, `vt-pulse`, `idioventricular`,
 * `av-block-3`, `paced`, `vf`, `atrial-fibrillation` and `atrial-flutter`, the twelve leads from session time 0
 * at 250 Hz (625 samples per lead) with a fixed seed, rounded to 1e-4 mV. The files are written
 * by `pnpm waveforms:golden` (`tools/waveform-render`), which draws them from the physiology
 * catalogue; the waveform engine does not depend on that package, so the rhythm is in the file.
 */

/** Largest difference of a sample from its snapshot in millivolts. */
const TOLERANCE_MV = 1e-4;

const SAMPLE_COUNT = 625;

const LeadSamplesSchema = z.array(z.number()).length(SAMPLE_COUNT);

const Golden12FileSchema = z.strictObject({
  rhythm: PatientRhythmSchema,
  pathology: EcgPathologySchema.optional(),
  t0Ms: z.literal(0),
  sampleRateHz: z.literal(250),
  leads: z.strictObject({
    I: LeadSamplesSchema,
    II: LeadSamplesSchema,
    III: LeadSamplesSchema,
    aVR: LeadSamplesSchema,
    aVL: LeadSamplesSchema,
    aVF: LeadSamplesSchema,
    V1: LeadSamplesSchema,
    V2: LeadSamplesSchema,
    V3: LeadSamplesSchema,
    V4: LeadSamplesSchema,
    V5: LeadSamplesSchema,
    V6: LeadSamplesSchema,
  }),
});

const FILES: ReadonlyMap<string, unknown> = new Map<string, unknown>([
  ["sinus", sinus],
  ["junctional", junctional],
  ["bundle-branch-block", bundleBranchBlock],
  ["right-bundle-branch-block", rightBundleBranchBlock],
  ["vt-pulse", vtPulse],
  ["idioventricular", idioventricular],
  ["av-block-3", avBlock3],
  ["paced", paced],
  ["vf", vf],
  ["atrial-fibrillation", atrialFibrillation],
  ["atrial-flutter", atrialFlutter],
]);

const goldens = [...FILES].map(([id, file]) => ({ id, golden: Golden12FileSchema.parse(file) }));

describe("12-lead golden snapshots", () => {
  it("has one snapshot for each of the eleven rhythms, with the fixed seed from time 0", () => {
    expect(goldens.map(({ golden }) => golden.rhythm.id).sort()).toEqual([
      "atrial-fibrillation",
      "atrial-flutter",
      "av-block-3",
      "bundle-branch-block",
      "idioventricular",
      "junctional",
      "paced",
      "right-bundle-branch-block",
      "sinus",
      "vf",
      "vt-pulse",
    ]);
    expect(new Set(goldens.map(({ golden }) => golden.rhythm.seed))).toEqual(new Set([20_261_011]));
    expect(new Set(goldens.map(({ golden }) => golden.rhythm.startedAtMs))).toEqual(new Set([0]));
  });

  it("has no pathology in any file of the catalogue and takes one where a file states it", () => {
    expect(goldens.every(({ golden }) => golden.pathology === undefined)).toBe(true);
    expect(
      Golden12FileSchema.safeParse({
        ...goldens[0]?.golden,
        pathology: {
          preset: "wellensA",
          stMm: null,
          stage: null,
          sinceMs: 0,
          previous: { preset: "none", stMm: null, stage: null },
        },
      }).success,
    ).toBe(true);
    expect(
      Golden12FileSchema.safeParse({ ...goldens[0]?.golden, pathology: { preset: "wellensA" } })
        .success,
    ).toBe(false);
  });

  it("lists the leads in the order I, II, III, aVR, aVL, aVF, V1 to V6", () => {
    for (const { golden } of goldens) {
      expect(Object.keys(golden.leads)).toEqual([...ECG_LEADS]);
    }
  });

  it.each([...FILES.keys()].map((id) => [id] as const))(
    "draws the 12-lead snapshot of %s within 1e-4 mV",
    (id) => {
      const entry = goldens.find((candidate) => candidate.id === id);
      expect(entry).toBeDefined();
      if (entry === undefined) {
        return;
      }
      const { golden } = entry;

      const drawn = sampleEcgLeads({
        rhythm: golden.rhythm,
        ...(golden.pathology === undefined ? {} : { pathology: golden.pathology }),
        leads: [...ECG_LEADS],
        t0Ms: golden.t0Ms,
        count: SAMPLE_COUNT,
        sampleRateHz: golden.sampleRateHz,
      });

      expect(drawn.leads).toEqual([...ECG_LEADS]);
      for (const lead of ECG_LEADS) {
        const stored = leadOf(golden.leads, lead);
        const samples = drawn.samples.at(drawn.leads.indexOf(lead)) ?? new Float32Array(0);
        expect(samples, `${id} ${lead}`).toHaveLength(SAMPLE_COUNT);
        const worst = Math.max(
          ...Array.from(samples, (value, index) =>
            Math.abs(value - (stored.at(index) ?? Infinity)),
          ),
        );
        expect(worst, `${id} ${lead}`).toBeLessThan(TOLERANCE_MV);
      }
    },
  );

  it("rounds the stored values to 1e-4 mV and keeps them finite", () => {
    for (const { golden } of goldens) {
      for (const lead of ECG_LEADS) {
        for (const value of leadOf(golden.leads, lead)) {
          expect(Number.isFinite(value)).toBe(true);
          expect(Math.abs(value * 1e4 - Math.round(value * 1e4))).toBeLessThan(1e-6);
        }
      }
    }
  });

  it("would notice a change of a lead: a snapshot differs from another rhythm by more than the tolerance", () => {
    const [first, second] = goldens;
    const left = first === undefined ? [] : leadOf(first.golden.leads, "V1");
    const right = second === undefined ? [] : leadOf(second.golden.leads, "V1");
    const worst = Math.max(...left.map((value, index) => Math.abs(value - (right.at(index) ?? 0))));

    expect(worst).toBeGreaterThan(TOLERANCE_MV);
  });
});

describe("12-lead golden files of atrial fibrillation and flutter", () => {
  const LeadIISchema = z.object({ samples: z.array(z.number()) });
  const LEAD_II_FILES: readonly (readonly [string, unknown])[] = [
    ["atrial-fibrillation", lead2AtrialFibrillation],
    ["atrial-flutter", lead2AtrialFlutter],
  ];

  it.each(LEAD_II_FILES)(
    "AW-01 AW-03 shows in lead II of the 12-lead file of %s the samples of the lead II golden within 1e-4 mV",
    (id, leadIIFile) => {
      const golden = goldens.find((entry) => entry.id === id)?.golden;
      const reference = LeadIISchema.parse(leadIIFile).samples;

      expect(golden).toBeDefined();
      if (golden === undefined) {
        return;
      }
      expect(reference.length).toBeGreaterThanOrEqual(SAMPLE_COUNT);
      for (const [index, value] of leadOf(golden.leads, "II").entries()) {
        expect(
          Math.abs(value - (reference.at(index) ?? Infinity)),
          `${id} ${String(index)}`,
        ).toBeLessThan(TOLERANCE_MV);
      }
    },
  );

  it.each(LEAD_II_FILES)(
    "AW-01 keeps I + III = II and aVR + aVL + aVF = 0 in the 12-lead file of %s within the rounding (2e-4 mV)",
    (id) => {
      const golden = goldens.find((entry) => entry.id === id)?.golden;
      expect(golden).toBeDefined();
      if (golden === undefined) {
        return;
      }
      const at = (lead: EcgLead, index: number): number =>
        leadOf(golden.leads, lead).at(index) ?? NaN;

      for (let index = 0; index < SAMPLE_COUNT; index += 1) {
        expect(Math.abs(at("I", index) + at("III", index) - at("II", index))).toBeLessThan(2e-4);
        expect(Math.abs(at("aVR", index) + at("aVL", index) + at("aVF", index))).toBeLessThan(2e-4);
      }
    },
  );
});

function leadOf(
  leads: z.infer<typeof Golden12FileSchema>["leads"],
  lead: EcgLead,
): readonly number[] {
  // A destructured computed key is a typed lookup of the 12 keys, not an index into unknown data.
  const { [lead]: samples } = leads;
  return samples;
}

/**
 * Two 12-lead snapshots with an ECG pathology, on `sinus` at the default ST value of the
 * preset: the acute proximal LAD infarction and the lateral NSTE-ACS, named like the review pages.
 */
const PATHOLOGY_FILES: ReadonlyMap<string, unknown> = new Map<string, unknown>([
  ["sinus-stemiProximalLad-4.5-acute", sinusStemiProximalLad],
  ["sinus-nsteLateral-1.5", sinusNsteLateral],
]);

const pathologyGoldens = [...PATHOLOGY_FILES].map(([id, file]) => ({
  id,
  golden: Golden12FileSchema.parse(file),
}));

describe("12-lead golden files with a pathology", () => {
  it("has the acute proximal LAD infarction at 4.5 mm and the lateral NSTE-ACS at 1.5 mm on sinus", () => {
    expect(pathologyGoldens.map(({ golden }) => golden.pathology)).toEqual([
      {
        preset: "stemiProximalLad",
        stMm: 4.5,
        stage: "acute",
        sinceMs: 0,
        previous: { preset: "none", stMm: null, stage: null },
      },
      {
        preset: "nsteLateral",
        stMm: 1.5,
        stage: null,
        sinceMs: 0,
        previous: { preset: "none", stMm: null, stage: null },
      },
    ]);
    for (const { golden } of pathologyGoldens) {
      expect(golden.rhythm).toEqual(goldens.find(({ id }) => id === "sinus")?.golden.rhythm);
    }
  });

  it.each([...PATHOLOGY_FILES.keys()].map((id) => [id] as const))(
    "draws the 12-lead snapshot of %s within 1e-4 mV",
    (id) => {
      const entry = pathologyGoldens.find((candidate) => candidate.id === id);
      expect(entry).toBeDefined();
      if (entry === undefined) {
        return;
      }
      const { golden } = entry;

      const drawn = sampleEcgLeads({
        rhythm: golden.rhythm,
        ...(golden.pathology === undefined ? {} : { pathology: golden.pathology }),
        leads: [...ECG_LEADS],
        t0Ms: golden.t0Ms,
        count: SAMPLE_COUNT,
        sampleRateHz: golden.sampleRateHz,
      });

      for (const lead of ECG_LEADS) {
        const stored = leadOf(golden.leads, lead);
        const samples = drawn.samples.at(drawn.leads.indexOf(lead)) ?? new Float32Array(0);
        const worst = Math.max(
          ...Array.from(samples, (value, index) =>
            Math.abs(value - (stored.at(index) ?? Infinity)),
          ),
        );
        expect(worst, `${id} ${lead}`).toBeLessThan(TOLERANCE_MV);
      }
    },
  );

  it("shows the pathology: V4 differs from the sinus snapshot by more than 0.1 mV", () => {
    const plain = goldens.find(({ id }) => id === "sinus")?.golden;
    const reference = plain === undefined ? [] : leadOf(plain.leads, "V4");

    for (const { id, golden } of pathologyGoldens) {
      const worst = Math.max(
        ...leadOf(golden.leads, "V4").map((value, index) =>
          Math.abs(value - (reference.at(index) ?? 0)),
        ),
      );

      expect(worst, id).toBeGreaterThan(0.1);
    }
  });
});
