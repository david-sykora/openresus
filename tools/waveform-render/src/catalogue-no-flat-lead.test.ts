/*
 * No flat lead (CS-07) and the VF and asystole limits, over every rhythm of the physiology
 * catalogue. These tests live in the tool, not in `packages/waveforms`, because the waveform
 * package does not depend on `@openresus/physiology` (the catalogue) and the tool does, so a
 * rhythm added to the catalogue is covered automatically. The package's own
 * `src/ecg/no-flat-lead.test.ts` tests the beat templates and its wide-complex fixtures.
 */

import { describe, expect, it } from "vitest";

import type { PatientRhythm } from "@openresus/protocol";
import { ECG_LEADS, createBeatSchedule, sampleEcgLeads } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import { catalogueRhythms } from "./rhythms.js";

/** Smallest QRS peak to peak in every lead in millivolts (twelve-lead.md sections 3 and 7). */
const MIN_QRS_PEAK_TO_PEAK_MV = 0.1;

/** The QRS span ends this long before the J point, so that an ST shift at J is not read as part of the QRS (twelve-lead.md section 1). */
const J_UPSTROKE_MS = 8;

/** Start of the measured window in milliseconds (the rhythm has settled). */
const WINDOW_START_MS = 4000;

/** Length of the measured window in milliseconds. */
const WINDOW_MS = 10_000;

/** Samples per second of the measured window. */
const WINDOW_RATE_HZ = 500;

/** Smallest share of the lead II peak to peak that every other lead of VF reaches in a window of 4 s (CS-02). */
const MIN_VF_LEAD_SHARE = 0.25;

/** Largest peak to peak of the baseline wander in every lead in millivolts (CS-06). */
const MAX_ASYSTOLE_PEAK_TO_PEAK_MV = 0.08;

/** Time allowed to draw all rhythms; drawing takes seconds, more under coverage. */
const SLOW_TEST_MS = 120_000;

type LeadSamples = Readonly<Record<EcgLead, Float32Array>>;

function sampleLeads(rhythm: PatientRhythm, t0Ms: number, durationMs: number): LeadSamples {
  const result = sampleEcgLeads({
    rhythm,
    leads: [...ECG_LEADS],
    t0Ms,
    count: (durationMs * WINDOW_RATE_HZ) / 1000,
    sampleRateHz: WINDOW_RATE_HZ,
  });
  const lead = (name: EcgLead): Float32Array =>
    result.samples.at(result.leads.indexOf(name)) ?? new Float32Array(0);
  return {
    I: lead("I"),
    II: lead("II"),
    III: lead("III"),
    aVR: lead("aVR"),
    aVL: lead("aVL"),
    aVF: lead("aVF"),
    V1: lead("V1"),
    V2: lead("V2"),
    V3: lead("V3"),
    V4: lead("V4"),
    V5: lead("V5"),
    V6: lead("V6"),
  };
}

function samplesOf(leads: LeadSamples, lead: EcgLead): Float32Array {
  // A destructured computed key is a typed lookup of the 12 keys, not an index into unknown data.
  const { [lead]: samples } = leads;
  return samples;
}

function peakToPeak(samples: ArrayLike<number>): number {
  const values = Array.from(samples);
  return Math.max(...values) - Math.min(...values);
}

/** A beat with a QRS: the onset and the duration of the QRS. */
interface QrsBeat {
  readonly onsetMs: number;
  readonly qrsMs: number;
}

/** The beats with a QRS whose whole QRS lies in the window (the P-only events of a block have none). */
function beatsWithQrs(rhythm: PatientRhythm): readonly QrsBeat[] {
  return createBeatSchedule(rhythm)
    .beatsBetween(WINDOW_START_MS + 20, WINDOW_START_MS + WINDOW_MS)
    .filter((event) => event.qrsMs > 0 && event.at + event.qrsMs <= WINDOW_START_MS + WINDOW_MS - 2)
    .map((event) => ({ onsetMs: event.at, qrsMs: event.qrsMs }));
}

/** The peak to peak of a lead over the QRS span of a beat: from the onset to 8 ms before the J point. */
function qrsPeakToPeak(samples: Float32Array, beat: QrsBeat): number {
  const first = Math.ceil(((beat.onsetMs - WINDOW_START_MS) * WINDOW_RATE_HZ) / 1000);
  const last = Math.floor(
    ((beat.onsetMs + beat.qrsMs - J_UPSTROKE_MS - WINDOW_START_MS) * WINDOW_RATE_HZ) / 1000,
  );
  return peakToPeak(samples.subarray(first, last + 1));
}

type RhythmClass = "beats" | "polymorphic" | "vf" | "asystole";

function classOf(rhythm: PatientRhythm): RhythmClass {
  switch (rhythm.generator.id) {
    case "fibrillation":
      return "vf";
    case "asystole":
      return "asystole";
    case "polymorphic-vt":
      return "polymorphic";
    default:
      return "beats";
  }
}

function rhythmsOf(wanted: RhythmClass): readonly PatientRhythm[] {
  return catalogueRhythms().filter((rhythm) => classOf(rhythm) === wanted);
}

describe("CS-07 no flat lead over the whole catalogue", () => {
  it("CS-07 reads the catalogue: 23 rhythms, each a beat rhythm, polymorphic VT, VF or asystole", () => {
    const all = catalogueRhythms();

    expect(all.length).toBeGreaterThanOrEqual(23);
    expect(rhythmsOf("vf").map((rhythm) => rhythm.id)).toEqual(["vf", "vf-coarse", "vf-fine"]);
    expect(rhythmsOf("asystole").map((rhythm) => rhythm.id)).toEqual(["asystole"]);
    expect(rhythmsOf("polymorphic").map((rhythm) => rhythm.id)).toEqual(["polymorphic-vt"]);
    expect(rhythmsOf("beats").length).toBe(all.length - 5);
  });

  it(
    "CS-07 gives every beat of every beat rhythm a QRS peak to peak of at least 0.1 mV in every lead (10 s, default parameters)",
    () => {
      for (const rhythm of rhythmsOf("beats")) {
        const leads = sampleLeads(rhythm, WINDOW_START_MS, WINDOW_MS);
        const beats = beatsWithQrs(rhythm);

        expect(beats.length, rhythm.id).toBeGreaterThanOrEqual(3);
        for (const lead of ECG_LEADS) {
          for (const beat of beats) {
            expect(
              qrsPeakToPeak(samplesOf(leads, lead), beat),
              `${rhythm.id} ${lead} at ${String(beat.onsetMs)}`,
            ).toBeGreaterThanOrEqual(MIN_QRS_PEAK_TO_PEAK_MV);
          }
        }
      }
    },
    SLOW_TEST_MS,
  );

  it("CS-07 gives polymorphic VT a QRS peak to peak of at least 0.1 mV in every lead in every beat of 10 s (the form of WC-07 after the axis turn of VW-04)", () => {
    for (const rhythm of rhythmsOf("polymorphic")) {
      const leads = sampleLeads(rhythm, WINDOW_START_MS, WINDOW_MS);
      const beats = beatsWithQrs(rhythm);

      expect(beats.length).toBeGreaterThanOrEqual(3);
      for (const lead of ECG_LEADS) {
        for (const beat of beats) {
          expect(
            qrsPeakToPeak(samplesOf(leads, lead), beat),
            `${rhythm.id} ${lead} at ${String(beat.onsetMs)}`,
          ).toBeGreaterThanOrEqual(MIN_QRS_PEAK_TO_PEAK_MV);
        }
      }
    }
  });

  it("CS-07 keeps every other lead of VF at 25 % of lead II or more in every window of 4 s, with lead II at the advisory peak to peak within 10 % (CS-02)", () => {
    for (const rhythm of rhythmsOf("vf")) {
      for (const startMs of [0, 3000, 6000]) {
        const leads = sampleLeads(rhythm, startMs, 4000);
        const target = rhythm.shockAdvisory.peakToPeakMv;

        expect(Math.abs(peakToPeak(leads.II) - target) / target, rhythm.id).toBeLessThan(0.1);
        for (const lead of ECG_LEADS) {
          expect(
            peakToPeak(samplesOf(leads, lead)) / peakToPeak(leads.II),
            `${rhythm.id} ${lead} at ${String(startMs)}`,
          ).toBeGreaterThanOrEqual(MIN_VF_LEAD_SHARE);
        }
      }
    }
  });

  it("CS-07 exempts asystole, which stays below 0.08 mV peak to peak in every lead (CS-06)", () => {
    for (const rhythm of rhythmsOf("asystole")) {
      const leads = sampleLeads(rhythm, 0, 30_000);

      for (const lead of ECG_LEADS) {
        expect(peakToPeak(samplesOf(leads, lead)), lead).toBeLessThan(MAX_ASYSTOLE_PEAK_TO_PEAK_MV);
      }
    }
  });
});
