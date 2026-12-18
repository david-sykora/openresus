import { describe, expect, it } from "vitest";

import { EcgPathologySchema, NO_ECG_PATHOLOGY } from "@openresus/protocol";
import type { Flags, PatientSnapshot } from "@openresus/protocol";
import {
  CAPNOGRAM_SAMPLE_RATE_HZ,
  ECG_SAMPLE_RATE_HZ,
  PLETH_SAMPLE_RATE_HZ,
  sampleCapnogram,
  sampleEcg,
} from "@openresus/waveforms";
import type { PacingOverlay } from "@openresus/waveforms";

import { ASYSTOLE, monitoredPatient, patientWith } from "../patient.test-support.js";
import {
  PLETH_REFERENCE_PERCENT,
  createCapnogramSampler,
  createEcgSampler,
  createPlethSampler,
  samplerOf,
} from "./trace-samplers.js";

/** A reader that always gives the same patient. */
function reading(patient: PatientSnapshot | undefined): () => PatientSnapshot | undefined {
  return () => patient;
}

/** A patient whose rhythm the waveform engine refuses (a rate of 0 for a beat-based rhythm). */
function refusedPatient(): PatientSnapshot {
  const patient = monitoredPatient();
  return { ...patient, rhythm: { ...patient.rhythm, rateBpm: 0 } };
}

/** The overlay of one pulse at 1000 ms, captured or not, as the device lists its own pulses (G1-PAC-009). */
function overlayOf(captured: boolean): PacingOverlay {
  return {
    pulseTimesMs: [1000],
    currentMa: 60,
    captureThresholdMa: 0,
    refractoryMs: 249,
    capturedPulseTimesMs: captured ? [1000] : [],
  };
}

describe("MonitorG1 ECG sampler with the pacing of the device", () => {
  const asystole = reading(monitoredPatient({ rhythm: ASYSTOLE }));
  const samplesAround = (overlay: PacingOverlay | undefined): readonly number[] =>
    createEcgSampler(asystole, () => overlay)(900, 125);
  const at = (samples: readonly number[], timeMs: number): number =>
    samples[Math.round(((timeMs - 900) * ECG_SAMPLE_RATE_HZ) / 1000)] ?? Number.NaN;

  it("G1-PAC-008 a pulse draws the pace spike of the engine at its time and nowhere else", () => {
    const plain = samplesAround(undefined);
    const spiked = samplesAround(overlayOf(false));
    // The pace marker of the engine is 2 mV high and 20 ms wide, so 1010 ms is its middle.
    expect(at(spiked, 1010)).toBeGreaterThan(at(plain, 1010) + 1.9);
    expect(at(spiked, 900)).toBe(at(plain, 900));
    expect(at(spiked, 1100)).toBe(at(plain, 1100));
    expect(at(spiked, 1400)).toBe(at(plain, 1400));
  });

  it("G1-PAC-009 a pulse that the snapshot said captured is followed by a wide paced complex, one that did not capture by nothing: the device never captures by itself", () => {
    const plain = samplesAround(undefined);
    const missed = samplesAround(overlayOf(false));
    const captured = samplesAround(overlayOf(true));
    for (const timeMs of [1080, 1100, 1120, 1140]) {
      expect(at(missed, timeMs)).toBe(at(plain, timeMs));
      expect(Math.abs(at(captured, timeMs) - at(plain, timeMs))).toBeGreaterThan(0.2);
    }
    expect(at(captured, 1010)).toBeCloseTo(at(missed, 1010), 1);
  });

  it("G1-PAC-008 no overlay gives exactly the trace of the rhythm, and the sampler of the sweep takes the overlay as its fourth argument", () => {
    const read = reading(monitoredPatient());
    expect(createEcgSampler(read, () => undefined)(0, 50)).toEqual(createEcgSampler(read)(0, 50));
    const overlay = overlayOf(true);
    expect(samplerOf("ecg", read, 250, () => overlay)(900, 125)).toEqual(
      createEcgSampler(read, () => overlay)(900, 125),
    );
  });

  describe("the pleth", () => {
    const pleth = (
      flags: Pick<Flags, "pacingCaptured" | "pulsePresent">,
      overlay: PacingOverlay | undefined,
    ): readonly number[] =>
      createPlethSampler(reading(monitoredPatient({ rhythm: ASYSTOLE, flags })), () => overlay)(
        900,
        200,
      );

    it("G1-SPO-002 OQ-2617 a captured pulse of the device makes a paced pleth pulse a little over 200 ms after the pulse, in step with the paced complex", () => {
      const samples = pleth({ pacingCaptured: true, pulsePresent: true }, overlayOf(true));
      expect(Math.max(...samples)).toBe(1);
      expect(samples.slice(0, 30).every((value) => value === 0)).toBe(true);
      expect(samples.findIndex((value) => value > 0.5)).toBeGreaterThan(40);
    });

    it("G1-SPO-002 OQ-2617 electrical capture without a pulse draws no pleth pulse, and neither does a pulse that did not capture or no pulse of the device", () => {
      expect(
        Math.max(...pleth({ pacingCaptured: true, pulsePresent: false }, overlayOf(true))),
      ).toBe(0);
      expect(
        Math.max(...pleth({ pacingCaptured: false, pulsePresent: true }, overlayOf(true))),
      ).toBe(0);
      expect(
        Math.max(...pleth({ pacingCaptured: true, pulsePresent: true }, overlayOf(false))),
      ).toBe(0);
      expect(Math.max(...pleth({ pacingCaptured: true, pulsePresent: true }, undefined))).toBe(0);
    });

    it("G1-SPO-002 OQ-2617 the sampler of the sweep gives the overlay to the pleth as to the ECG", () => {
      const read = reading(monitoredPatient({ rhythm: ASYSTOLE, flags: { pacingCaptured: true } }));
      const overlay = overlayOf(true);
      expect(samplerOf("pleth", read, 100, () => overlay)(900, 200)).toEqual(
        createPlethSampler(read, () => overlay)(900, 200),
      );
    });
  });
});

describe("MonitorG1 ECG sampler", () => {
  it("G1-ECG-004 an available source draws lead II of the snapshot rhythm, the same signal for Pads and II", () => {
    const patient = monitoredPatient();
    const samples = createEcgSampler(reading(patient))(1500, 250);
    const expected = Array.from(
      sampleEcg({
        rhythm: patient.rhythm,
        lead: "II",
        t0Ms: 1500,
        count: 250,
        sampleRateHz: ECG_SAMPLE_RATE_HZ,
      }),
    );
    expect(samples).toEqual(expected);
    expect(Math.max(...samples)).toBeGreaterThan(0.5);
  });

  it("G1-ECG-008 the trace carries no artefact: compressions, motion, noise and the other flags change no sample", () => {
    const quiet = createEcgSampler(reading(monitoredPatient()))(2000, 500);
    const disturbed = createEcgSampler(
      reading(
        monitoredPatient({
          flags: { cprInProgress: true, cprQuality: 1, motion: true, ecgNoise: true },
        }),
      ),
    )(2000, 500);
    expect(disturbed).toEqual(quiet);
  });

  it("G1-ECG-004 G1-PLT-001 OQ-2606 the ECG is lead II of the rhythm descriptor alone: the pathology of the snapshot is not read", () => {
    const plain = monitoredPatient();
    const infarct: PatientSnapshot = {
      ...plain,
      ecgPathology: EcgPathologySchema.parse({
        preset: "stemiInferiorRca",
        stMm: 2,
        stage: "acute",
        sinceMs: 0,
        previous: NO_ECG_PATHOLOGY.previous,
      }),
    };
    expect(createEcgSampler(reading(infarct))(2000, 500)).toEqual(
      createEcgSampler(reading(plain))(2000, 500),
    );
  });

  it("G1-ECG-009 the samples are a closed form of the session time: two windows give what one window gives", () => {
    const sample = createEcgSampler(reading(monitoredPatient()));
    const whole = sample(3000, 500);
    expect([...sample(3000, 250), ...sample(4000, 250)]).toEqual(whole);
  });

  it("G1-ECG-009 a sample reads the latest patient at the moment it is asked: a new rhythm draws from then on", () => {
    let patient = monitoredPatient();
    const sample = createEcgSampler(() => patient);
    const before = sample(2000, 250);
    patient = monitoredPatient({ vitals: { hr: 80 } });
    expect(sample(2000, 250)).toEqual(before);
    patient = { ...patient, rhythm: { ...patient.rhythm, seed: 42 } };
    expect(sample(2000, 250)).not.toEqual(before);
  });

  it("G1-PLT-002 before the first snapshot and for a rhythm the engine refuses the line stays on its baseline", () => {
    expect(createEcgSampler(reading(undefined))(0, 5)).toEqual([0, 0, 0, 0, 0]);
    expect(createEcgSampler(reading(refusedPatient()))(0, 5)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("MonitorG1 pleth sampler", () => {
  it("G1-SPO-002 OQ-2606 the pleth is the engine's pleth of the snapshot rhythm with the foot of a pulse at 0 and its peak at 1, whatever the perfusion", () => {
    const samples = createPlethSampler(reading(monitoredPatient()))(2000, 300);
    expect(PLETH_SAMPLE_RATE_HZ).toBe(100);
    expect(Math.min(...samples)).toBe(0);
    expect(Math.max(...samples)).toBeGreaterThan(0.95);
    expect(Math.max(...samples)).toBeLessThanOrEqual(1);
    const lowPerfusion = createPlethSampler(
      reading(monitoredPatient({ vitals: { perfusionIndex: 0.5 } })),
    )(2000, 300);
    expect(lowPerfusion).toEqual(samples);
    expect(PLETH_REFERENCE_PERCENT).toBe(1);
  });

  it("G1-SPO-002 the pleth has a pulse for every beat: the number of its peaks in 10 s follows the heart rate", () => {
    const samples = createPlethSampler(reading(monitoredPatient()))(0, 1000);
    // A peak is a sample above 0.9 that is not lower than the one before it and higher than the next.
    const peaks = samples.filter(
      (at, index) =>
        at > 0.9 && at >= (samples.at(index - 1) ?? 0) && at > (samples.at(index + 1) ?? 0),
    ).length;
    expect(peaks).toBeGreaterThanOrEqual(12);
    expect(peaks).toBeLessThanOrEqual(14);
  });

  it("G1-PLT-002 before the first snapshot and for a rhythm the engine refuses the line stays on its baseline", () => {
    expect(createPlethSampler(reading(undefined))(0, 3)).toEqual([0, 0, 0]);
    expect(createPlethSampler(reading(refusedPatient()))(0, 3)).toEqual([0, 0, 0]);
  });
});

describe("MonitorG1 capnogram sampler", () => {
  it("G1-CO2-002 OQ-2607 the capnogram is the engine's capnogram of the seed, rr and etco2 of the snapshot, in mmHg", () => {
    const patient = monitoredPatient({ vitals: { etco2: 41, rr: 12 } });
    const samples = createCapnogramSampler(reading(patient), 80)(1000, 800);
    const expected = Array.from(
      sampleCapnogram({
        seed: patient.respiration.seed,
        startedAtMs: patient.respiration.startedAtMs,
        rr: 12,
        etco2: 41,
        t0Ms: 1000,
        count: 800,
        sampleRateHz: 80,
      }),
    );
    expect(samples).toEqual(expected);
    expect(Math.max(...samples)).toBeGreaterThan(35);
    expect(Math.max(...samples)).toBeLessThan(46);
    expect(Math.min(...samples)).toBeLessThan(2);
    expect(CAPNOGRAM_SAMPLE_RATE_HZ).toBe(20);
  });

  it("G1-CO2-002 a patient without breaths (rr or etco2 null, or rr 0) gives the zero line", () => {
    for (const vitals of [{ rr: null }, { etco2: null }, { rr: 0 }]) {
      const samples = createCapnogramSampler(reading(monitoredPatient({ vitals })), 80)(0, 400);
      expect(Math.max(...samples), JSON.stringify(vitals)).toBe(0);
    }
  });

  it("G1-PLT-002 before the first snapshot the line stays on its baseline", () => {
    expect(createCapnogramSampler(reading(undefined), 80)(0, 3)).toEqual([0, 0, 0]);
    expect(createCapnogramSampler(reading(patientWith()), 80)(0, 3)).toHaveLength(3);
  });

  it("G1-ECG-009 samplerOf gives the sampler of each trace", () => {
    const read = reading(monitoredPatient());
    expect(samplerOf("ecg", read, 250)(0, 10)).toEqual(createEcgSampler(read)(0, 10));
    expect(samplerOf("pleth", read, 100)(0, 10)).toEqual(createPlethSampler(read)(0, 10));
    expect(samplerOf("capnogram", read, 80)(0, 10)).toEqual(
      createCapnogramSampler(read, 80)(0, 10),
    );
  });
});
