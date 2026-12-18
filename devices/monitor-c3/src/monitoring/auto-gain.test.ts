import { describe, expect, it } from "vitest";

import { EcgPathologySchema, NO_ECG_PATHOLOGY, monitorC3FactoryProfile } from "@openresus/protocol";
import { ECG_SAMPLE_RATE_HZ, sampleEcg } from "@openresus/waveforms";

import { autoGainInputOf } from "./auto-gain-input.js";
import { pickAutoGain, rhythmKeyOf } from "./auto-gain.js";
import { freshMonitoring } from "./channel-state.js";
import { AUTO_GAIN_WINDOW_MS, autoGainFor } from "./ecg-display.js";
import { refreshAutoGain } from "./ecg-select.js";
import { ASYSTOLE, patientWith, rhythmStartingAt } from "./fixtures.test-support.js";

describe("the gain Auto", () => {
  it("C3-ECG-010 picks the largest gain whose QRS stays within 47 px of the 94 px curve field (50 %)", () => {
    // 1 mV is 37.4 px at x1: 1 mV fits x1 (37 px), 2 mV fits x0.5 (37 px), 0.5 mV fits x2 (37 px).
    expect(autoGainFor(0.5)).toBe(2);
    expect(autoGainFor(1)).toBe(1);
    expect(autoGainFor(1.2)).toBe(1);
    expect(autoGainFor(1.3)).toBe(0.5);
    expect(autoGainFor(2)).toBe(0.5);
    expect(autoGainFor(2.6)).toBe(0.25);
    expect(autoGainFor(50)).toBe(0.25);
  });

  it("C3-ECG-010 OQ-599 OQ-751 measures the peak-to-peak amplitude of the rhythm over 4 s on the leads in view, valid or not", () => {
    expect(AUTO_GAIN_WINDOW_MS).toBe(4000);
    const patient = patientWith();
    const gain = pickAutoGain(patient, ["II", "III"], 0);
    expect([0.25, 0.5, 1, 2]).toContain(gain);
    expect(pickAutoGain(patient, ["auto"], 0)).toBe(pickAutoGain(patient, ["II"], 0));
    const limbOnly = patientWith({ attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } });
    expect(pickAutoGain(limbOnly, ["II"], 0)).toBe(pickAutoGain(patient, ["II"], 0));
  });

  it("C3-ECG-010 keeps x1 without a patient and for a rhythm without amplitude", () => {
    expect(pickAutoGain(undefined, ["II"], 0)).toBe(1);
    expect(pickAutoGain(patientWith({ rhythm: ASYSTOLE }), [], 0)).toBe(1);
  });

  it("C3-ECG-010 changes its key with the rhythm of the server", () => {
    const first = patientWith();
    const later = patientWith({ rhythm: rhythmStartingAt(first.rhythm, 5000) });
    expect(rhythmKeyOf(first)).not.toBe(rhythmKeyOf(later));
    expect(rhythmKeyOf(undefined)).toBe("");
  });
});

const PATHOLOGY = EcgPathologySchema.parse({
  preset: "nsteLateral",
  stMm: 1.5,
  stage: null,
  sinceMs: 13_000,
  previous: { preset: "none", stMm: null, stage: null },
});

describe("ECG input of the gain Auto", () => {
  it("carries the pathology of the snapshot with the rhythm, the lead and the 4 s window", () => {
    const patient = { ...patientWith(), ecgPathology: PATHOLOGY };

    const input = autoGainInputOf(patient, "V5", 12_000);

    expect(input.pathology).toEqual(PATHOLOGY);
    expect(input).toEqual({
      rhythm: patient.rhythm,
      pathology: PATHOLOGY,
      lead: "V5",
      t0Ms: 12_000,
      count: (AUTO_GAIN_WINDOW_MS * ECG_SAMPLE_RATE_HZ) / 1000,
    });
  });

  it("carries the pathology of a patient without one: none", () => {
    expect(autoGainInputOf(patientWith(), "II", 0).pathology?.preset).toBe("none");
  });

  it("gives the engine a pathology it accepts: Auto measures the trace and picks the same gain as without one before its change time (sinceMs 13000)", () => {
    const patient = { ...patientWith(), ecgPathology: PATHOLOGY };
    const values = sampleEcg(autoGainInputOf(patient, "II", 12_500));

    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.3);
    expect(pickAutoGain(patient, ["II"], 12_500)).toBe(pickAutoGain(patientWith(), ["II"], 12_500));
  });
});

describe("C3-ECG-010 OQ-844 Auto gain and the ECG pathology", () => {
  const AUTO = {
    ...freshMonitoring(monitorC3FactoryProfile),
    display: { ...freshMonitoring(monitorC3FactoryProfile).display, ecgGain: "auto" as const },
  };
  const CABLE = patientWith({ attachments: { ecgLeads: { set: "limb5", off: [] } } });
  const PATHOLOGY_AT_13_S = { ...CABLE, ecgPathology: PATHOLOGY };

  /** The pathology of the tests with another change time. */
  function pathologyFrom(sinceMs: number): typeof PATHOLOGY {
    return EcgPathologySchema.parse({ ...PATHOLOGY, sinceMs });
  }

  it("C3-ECG-010 OQ-844 a pathology change (a new sinceMs, the same rhythm) changes the key", () => {
    const later = {
      ...CABLE,
      ecgPathology: pathologyFrom(PATHOLOGY.sinceMs + 1_000),
    };

    expect(later.rhythm).toBe(CABLE.rhythm);
    expect(rhythmKeyOf(PATHOLOGY_AT_13_S)).not.toBe(rhythmKeyOf(CABLE));
    expect(rhythmKeyOf(later)).not.toBe(rhythmKeyOf(PATHOLOGY_AT_13_S));
  });

  it("C3-ECG-010 OQ-844 the same ecgPathology (the same sinceMs) keeps the key", () => {
    const copy = { ...CABLE, ecgPathology: { ...PATHOLOGY } };

    expect(rhythmKeyOf(copy)).toBe(rhythmKeyOf(PATHOLOGY_AT_13_S));
    expect(rhythmKeyOf(CABLE)).toBe(rhythmKeyOf({ ...CABLE, ecgPathology: NO_ECG_PATHOLOGY }));
  });

  it("C3-ECG-010 OQ-844 PX-05 an equal value set again gets a new sinceMs and Auto evaluates again with the same gain", () => {
    const first = refreshAutoGain(AUTO, PATHOLOGY_AT_13_S, "monitoring", 14_000, false);
    const again = {
      ...CABLE,
      ecgPathology: pathologyFrom(20_000),
    };

    const next = refreshAutoGain(first, again, "monitoring", 21_000, false);

    expect(next).not.toBe(first);
    expect(next.ecg.autoGainRhythm).toBe(rhythmKeyOf(again));
    expect(next.ecg.autoGain).toBe(first.ecg.autoGain);
  });

  it("C3-ECG-010 OQ-844 a pathology change with the same rhythm re-evaluates Auto, and the same pathology does not", () => {
    const first = refreshAutoGain(AUTO, CABLE, "monitoring", 0, false);

    const changed = refreshAutoGain(first, PATHOLOGY_AT_13_S, "monitoring", 13_500, false);
    const unchanged = refreshAutoGain(
      changed,
      { ...PATHOLOGY_AT_13_S },
      "monitoring",
      15_000,
      false,
    );

    expect(changed.ecg.autoGainRhythm).toBe(rhythmKeyOf(PATHOLOGY_AT_13_S));
    expect(changed.ecg.autoGainRhythm).not.toBe(first.ecg.autoGainRhythm);
    expect(unchanged).toBe(changed);
  });
});
