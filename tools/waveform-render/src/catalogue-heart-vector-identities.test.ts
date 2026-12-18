/*
 * The lead identities of the heart vector over every rhythm of the physiology catalogue.
 * These tests live in the tool, not in `packages/waveforms`, because the waveform package does
 * not depend on `@openresus/physiology` (the catalogue) and the tool does, so a rhythm added to
 * the catalogue is covered automatically.
 */

import { describe, expect, it } from "vitest";

import { ECG_LEADS, sampleEcgLeads } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import { catalogueRhythms } from "./rhythms.js";

/** Largest error of an identity in millivolts (Float32 samples). */
const IDENTITY_TOLERANCE_MV = 1e-6;

/** Time allowed to draw all rhythms; drawing takes seconds, more under coverage. */
const SLOW_TEST_MS = 60_000;

describe("identities of the catalogue rhythms", () => {
  it(
    "gives I + III = II and aVR + aVL + aVF = 0 within 1e-6 mV in every sample of every catalogue rhythm through sampleEcgLeads",
    () => {
      for (const rhythm of catalogueRhythms()) {
        const result = sampleEcgLeads({
          rhythm,
          leads: [...ECG_LEADS],
          t0Ms: 0,
          count: 2500,
        });
        const lead = (name: EcgLead): Float32Array =>
          result.samples.at(result.leads.indexOf(name)) ?? new Float32Array(0);
        const [i, ii, iii, avr, avl, avf] = (
          ["I", "II", "III", "aVR", "aVL", "aVF"] satisfies readonly EcgLead[]
        ).map(lead);

        const einthoven = Array.from(i ?? [], (value, index) =>
          Math.abs(value + (iii?.at(index) ?? Number.NaN) - (ii?.at(index) ?? Number.NaN)),
        );
        const goldberger = Array.from(avr ?? [], (value, index) =>
          Math.abs(value + (avl?.at(index) ?? Number.NaN) + (avf?.at(index) ?? Number.NaN)),
        );

        expect(einthoven).toHaveLength(2500);
        expect(Math.max(...einthoven), rhythm.id).toBeLessThan(IDENTITY_TOLERANCE_MV);
        expect(Math.max(...goldberger), rhythm.id).toBeLessThan(IDENTITY_TOLERANCE_MV);
      }
    },
    SLOW_TEST_MS,
  );
});
