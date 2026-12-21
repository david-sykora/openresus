import { describe, expect, it } from "vitest";

import { TwelveLeadError, resampleSignal } from "@openresus/device-sdk/twelve-lead";
import { EcgPathologySchema, PatientRhythmSchema } from "@openresus/protocol";
import type { EcgPathology, PatientSnapshot } from "@openresus/protocol";

import {
  ASYSTOLE,
  SINUS_60,
  freshChannels,
  monitoredPatient,
} from "../monitoring/fixtures.test-support.js";
import {
  CPR_RATE_CPM,
  MAINS_AMPLITUDE_MV,
  MAINS_HZ,
  MOTION_INTENSITY,
  createEcgSampler,
} from "../screen/curve-samplers.js";
import { curveViewsOf } from "../screen/curve-view.js";
import { createDeviceHistory } from "./device-history.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { CurveView } from "../screen/curve-view.js";
import type { MachineFacts } from "./machine-facts.js";

const ECG_STEP_MS = 4;
const NO_FACTS: MachineFacts = { pulses: [], refractoryMs: undefined, shockTimesMs: [] };

/** A patient snapshot the device applies at a session time. */
interface Step {
  readonly atMs: number;
  readonly snapshot: PatientSnapshot;
}

/** Sinus rhythm at 120 per minute that starts at 22 s: the rhythm the window changes to. */
const FAST_SINUS = PatientRhythmSchema.parse({
  ...SINUS_60,
  rateBpm: 120,
  seed: 77_000_001,
  startedAtMs: 22_000,
});

function facts(changes: Partial<MachineFacts> = {}): MachineFacts {
  return { ...NO_FACTS, ...changes };
}

function stemi(sinceMs: number): EcgPathology {
  return EcgPathologySchema.parse({
    preset: "stemiInferiorRca",
    stMm: 2,
    stage: "acute",
    sinceMs,
    previous: { preset: "none", stMm: null, stage: null },
  });
}

function patient(overrides: PatientOverrides = {}, pathology?: EcgPathology): PatientSnapshot {
  const base = monitoredPatient(overrides);
  return pathology === undefined ? base : { ...base, ecgPathology: pathology };
}

describe("createDeviceHistory recording", () => {
  it("C3-L12-018 covers nothing before the first snapshot", () => {
    const history = createDeviceHistory();
    history.applyMachine(0, facts());
    expect(() => history.history.freeze(0)).toThrow(TwelveLeadError);
  });

  it("C3-L12-018 records a snapshot at the time it is applied as the inputs of the segment", () => {
    const history = createDeviceHistory();
    const flags = { cprInProgress: true, cprQuality: 0.6, motion: true, ecgNoise: true };
    const snapshot = patient({ flags }, stemi(900));

    history.applyPatient(1000, snapshot);

    expect(history.history.freeze(1000).segments).toEqual([
      {
        fromMs: 1000,
        toMs: 11_000,
        rhythm: snapshot.rhythm,
        ecgPathology: snapshot.ecgPathology,
        cpr: { inProgress: true, quality: 0.6 },
        motion: true,
        ecgNoise: true,
        ecgLeads: snapshot.attachments.ecgLeads,
      },
    ]);
  });

  it("C3-L12-018 merges identical consecutive snapshots and starts a segment at a change", () => {
    const history = createDeviceHistory();
    history.applyPatient(0, patient());
    history.applyPatient(2000, patient({ vitals: { hr: 90 } }));
    history.applyPatient(5000, patient({ flags: { motion: true } }));
    history.applyPatient(8000, patient({ flags: { motion: true } }));

    const bounds = history.history
      .freeze(0)
      .segments.map((segment) => [segment.fromMs, segment.toMs, segment.motion]);

    expect(bounds).toEqual([
      [0, 5000, false],
      [5000, 10_000, true],
    ]);
  });

  it("C3-L12-018 records a change of the rhythm, the pathology and the cable", () => {
    const history = createDeviceHistory();
    history.applyPatient(0, patient({ rhythm: SINUS_60 }));
    history.applyPatient(1000, patient({ rhythm: ASYSTOLE }));
    history.applyPatient(2000, patient({ rhythm: ASYSTOLE }, stemi(2000)));
    history.applyPatient(
      3000,
      patient(
        { rhythm: ASYSTOLE, attachments: { ecgLeads: { set: "twelveLead", off: [] } } },
        stemi(2000),
      ),
    );

    const segments = history.history.freeze(0).segments;

    expect(segments.map((segment) => segment.fromMs)).toEqual([0, 1000, 2000, 3000]);
    expect(segments.at(1)?.rhythm.id).toBe("asystole");
    expect(segments.at(2)?.ecgPathology.preset).toBe("stemiInferiorRca");
    expect(segments.at(3)?.ecgLeads.set).toBe("twelveLead");
  });

  it("C3-L12-018 the history is one for the life of the instance: it is never replaced", () => {
    const history = createDeviceHistory();
    const first = history.history;

    history.applyPatient(0, patient());
    history.applyMachine(1000, facts({ refractoryMs: 200 }));

    expect(history.history).toBe(first);
  });
});

describe("createDeviceHistory overlays", () => {
  it("C3-L12-018 gives the signal the values the live curves draw with: 50 Hz mains, the CPR rate, the motion intensity and the mains amplitude", () => {
    const history = createDeviceHistory();
    history.applyPatient(0, patient());

    expect(history.history.freeze(0)).toMatchObject({
      mainsHz: MAINS_HZ,
      cprRateCpm: CPR_RATE_CPM,
      motionIntensity: MOTION_INTENSITY,
      mainsAmplitudeMv: MAINS_AMPLITUDE_MV,
    });
    expect(MAINS_HZ).toBe(50);
  });

  it("C3-L12-018 C3-PAC-038 records each pulse once with the capture it had when it was delivered, and never changes it", () => {
    const history = createDeviceHistory();
    history.applyPatient(0, patient());
    history.applyMachine(1000, facts({ pulses: [{ atMs: 900, captured: true }] }));
    history.applyMachine(
      2000,
      facts({
        pulses: [
          { atMs: 900, captured: false },
          { atMs: 1900, captured: false },
        ],
      }),
    );
    history.applyMachine(
      2100,
      facts({
        pulses: [
          { atMs: 900, captured: false },
          { atMs: 1900, captured: false },
        ],
      }),
    );

    expect(history.history.freeze(0).pulses).toEqual([
      { atMs: 900, captured: true },
      { atMs: 1900, captured: false },
    ]);
  });

  it("C3-L12-018 records the refractory period from the time it is first seen and when it changes; nothing before the first pulse", () => {
    const history = createDeviceHistory();
    history.applyPatient(1000, patient());
    history.applyMachine(2000, facts());
    history.applyMachine(3000, facts({ refractoryMs: 270 }));
    history.applyMachine(4000, facts({ refractoryMs: 200 }));
    history.applyMachine(5000, facts({ refractoryMs: 200 }));

    const refractory = history.history
      .freeze(1000)
      .segments.map((segment) => [segment.fromMs, segment.toMs, segment.refractoryMs]);

    expect(refractory).toEqual([
      [1000, 3000, undefined],
      [3000, 4000, 270],
      [4000, 11_000, 200],
    ]);
  });

  it("C3-L12-018 C3-ECG-036 records no shock while the device has delivered none", () => {
    const history = createDeviceHistory();
    history.applyPatient(0, patient());
    history.applyMachine(3100, facts());

    expect(history.history.freeze(0).shockTimesMs).toEqual([]);
  });

  it("C3-L12-018 C3-ECG-036 records each shock once, with the time of its delivery", () => {
    const history = createDeviceHistory();
    history.applyPatient(0, patient());
    history.applyMachine(3100, facts({ shockTimesMs: [3000] }));
    history.applyMachine(6200, facts({ shockTimesMs: [3000, 6100] }));
    history.applyMachine(6300, facts({ shockTimesMs: [3000, 6100] }));

    expect(history.history.freeze(0).shockTimesMs).toEqual([3000, 6100]);
  });

  it("C3-L12-018 C3-ECG-036 a shock before the window still belongs to the window within the look-back, and one after its end does not", () => {
    const history = createDeviceHistory();
    history.applyPatient(0, patient());
    history.applyMachine(1000, facts({ shockTimesMs: [500] }));
    history.applyMachine(8000, facts({ shockTimesMs: [500, 5000, 12_000] }));

    expect(history.history.freeze(1000).shockTimesMs).toEqual([500, 5000]);
  });
});

describe("createDeviceHistory lead-off intervals", () => {
  it("C3-L12-019 C3-ECG-014 records the leads that are not valid from the time the cable or an electrode changes", () => {
    const history = createDeviceHistory();
    const twelve = (off: readonly ("V3" | "RA")[]): PatientOverrides => ({
      attachments: { ecgLeads: { set: "twelveLead", off: [...off] } },
    });
    history.applyPatient(0, patient(twelve([])));
    history.applyPatient(3000, patient(twelve(["V3"])));
    history.applyPatient(6000, patient(twelve([])));
    history.applyPatient(8000, patient({ attachments: { ecgLeads: { set: "none", off: [] } } }));

    const intervals = history.history
      .freeze(0)
      .leadsOff.filter((interval) => interval.lead === "V3" || interval.lead === "II");

    expect(intervals).toEqual([
      { lead: "II", fromMs: 8000, toMs: 10_000 },
      { lead: "V3", fromMs: 3000, toMs: 6000 },
      { lead: "V3", fromMs: 8000, toMs: 10_000 },
    ]);
  });

  it("C3-L12-019 marks every lead off for the whole window when no cable was attached", () => {
    const history = createDeviceHistory();
    history.applyPatient(0, patient({ attachments: { ecgLeads: { set: "none", off: [] } } }));

    const { leadsOff } = history.history.freeze(0);

    expect(leadsOff).toHaveLength(12);
    expect(leadsOff.every((interval) => interval.fromMs === 0 && interval.toMs === 10_000)).toBe(
      true,
    );
  });

  it("C3-L12-019 C3-ECG-030 the chest leads are off with the 4-pole cable", () => {
    const history = createDeviceHistory();
    history.applyPatient(0, patient({ attachments: { ecgLeads: { set: "limb5", off: [] } } }));

    expect(history.history.freeze(0).leadsOff.map((interval) => interval.lead)).toEqual([
      "V1",
      "V2",
      "V3",
      "V4",
      "V5",
      "V6",
    ]);
  });
});

describe("createDeviceHistory retention and coverage", () => {
  it("C3-L12-018 keeps the segment in force 60 s ago and nothing that ended before", () => {
    const history = createDeviceHistory();
    history.applyPatient(0, patient());
    history.applyPatient(50_000, patient({ flags: { motion: true } }));
    history.applyPatient(100_000, patient());

    const signal = history.history.freeze(40_000);

    expect(
      signal.segments.map((segment) => [segment.fromMs, segment.toMs, segment.motion]),
    ).toEqual([[40_000, 50_000, false]]);
    expect(() => history.history.freeze(39_999)).toThrow(TwelveLeadError);
  });

  it("C3-L12-018 prunes the pulses that no window of the retention can reach", () => {
    const history = createDeviceHistory();
    history.applyPatient(0, patient());
    history.applyMachine(1000, facts({ pulses: [{ atMs: 900, captured: true }] }));
    history.applyPatient(100_000, patient());

    expect(history.history.freeze(40_000).pulses).toEqual([]);
  });

  it("OQ-845 covers nothing before the first snapshot and from the first snapshot on", () => {
    const history = createDeviceHistory();
    history.applyMachine(500, facts());
    expect(history.coveredFromMs()).toBeUndefined();

    history.applyPatient(1000, patient());
    history.applyPatient(5000, patient({ flags: { motion: true } }));

    expect(history.coveredFromMs()).toBe(1000);
    const from = history.coveredFromMs() ?? Number.NaN;
    expect(() => history.history.freeze(from)).not.toThrow();
    expect(() => history.history.freeze(from - 1)).toThrow(TwelveLeadError);
  });

  it("OQ-845 the coverage moves with the retention of 60 s", () => {
    const history = createDeviceHistory();
    history.applyPatient(1000, patient());
    history.applyPatient(60_999, patient({ flags: { motion: true } }));
    expect(history.coveredFromMs()).toBe(1000);
    history.applyPatient(61_000, patient({ flags: { ecgNoise: true } }));
    expect(history.coveredFromMs()).toBe(1000);

    history.applyPatient(70_000, patient());

    expect(history.coveredFromMs()).toBe(10_000);
    const from = history.coveredFromMs() ?? Number.NaN;
    expect(() => history.history.freeze(from)).not.toThrow();
    expect(() => history.history.freeze(from - 1)).toThrow(TwelveLeadError);
  });
});

describe("createDeviceHistory fidelity", () => {
  function leadIiView(): CurveView {
    const view = curveViewsOf("monitoring", freshChannels()).at(0);
    if (view === undefined) {
      throw new Error("No curve");
    }
    return { ...view, trace: "trace", lead: { lead: "II", inverted: false }, filter20Hz: false };
  }

  /** What the live sampler of lead II (20 Hz filter off) gives from a time on with a snapshot. */
  function liveLeadII(snapshot: PatientSnapshot, fromMs: number, toMs: number): readonly number[] {
    const sampler = createEcgSampler(() => snapshot, leadIiView());
    return sampler(fromMs, (toMs - fromMs) / ECG_STEP_MS);
  }

  it("C3-L12-018 draws lead II of a 10 s window with a rhythm change, a pathology change, motion on and off, ecgNoise and CPR as the live sampler drew it, within 1e-6 mV", () => {
    const steps: readonly Step[] = [
      { atMs: 20_000, snapshot: patient({ rhythm: SINUS_60 }) },
      { atMs: 22_000, snapshot: patient({ rhythm: FAST_SINUS }) },
      { atMs: 24_000, snapshot: patient({ rhythm: FAST_SINUS }, stemi(24_000)) },
      {
        atMs: 25_000,
        snapshot: patient({ rhythm: FAST_SINUS, flags: { motion: true } }, stemi(24_000)),
      },
      { atMs: 26_000, snapshot: patient({ rhythm: FAST_SINUS }, stemi(24_000)) },
      {
        atMs: 26_500,
        snapshot: patient({ rhythm: FAST_SINUS, flags: { ecgNoise: true } }, stemi(24_000)),
      },
      {
        atMs: 28_000,
        snapshot: patient(
          { rhythm: FAST_SINUS, flags: { cprInProgress: true, cprQuality: 0.7 } },
          stemi(24_000),
        ),
      },
      { atMs: 29_500, snapshot: patient({ rhythm: FAST_SINUS }, stemi(24_000)) },
    ];
    const history = createDeviceHistory();
    history.applyMachine(20_000, facts());
    for (const step of steps) {
      history.applyPatient(step.atMs, step.snapshot);
    }

    const resampled = resampleSignal(history.history.freeze(20_000), {
      t0Ms: 20_000,
      count: 2500,
      sampleRateHz: 250,
    });
    const lead = resampled.leads.at(1);

    expect(lead?.lead).toBe("II");
    let compared = 0;
    steps.forEach((step, index) => {
      const endMs = steps.at(index + 1)?.atMs ?? 30_000;
      const live = liveLeadII(step.snapshot, step.atMs, endMs);
      const first = (step.atMs - 20_000) / ECG_STEP_MS;
      live.forEach((value, offset) => {
        expect(Math.abs((lead?.samples.at(first + offset) ?? Number.NaN) - value)).toBeLessThan(
          1e-6,
        );
      });
      compared += live.length;
    });
    expect(compared).toBe(2500);
    expect(Math.max(...(lead?.samples ?? [0]))).toBeGreaterThan(0.2);
  }, 10_000);

  it("C3-L12-018 C3-ECG-036 draws lead II of a 10 s window with two shocks as the live sampler drew it, within 1e-6 mV", () => {
    const shocks = [22_500, 26_000];
    const snapshot = patient({ rhythm: SINUS_60 });
    const history = createDeviceHistory();
    history.applyPatient(20_000, snapshot);
    history.applyMachine(22_500, facts({ shockTimesMs: shocks.slice(0, 1) }));
    history.applyMachine(26_000, facts({ shockTimesMs: shocks }));

    const resampled = resampleSignal(history.history.freeze(20_000), {
      t0Ms: 20_000,
      count: 2500,
      sampleRateHz: 250,
    });
    const lead = resampled.leads.at(1);
    const live = createEcgSampler(
      () => snapshot,
      leadIiView(),
      undefined,
      () => shocks,
    )(20_000, 2500);

    expect(lead?.lead).toBe("II");
    live.forEach((value, index) => {
      expect(Math.abs((lead?.samples.at(index) ?? Number.NaN) - value)).toBeLessThan(1e-6);
    });
    // The rail of 4 mV stands 50 ms after the first shock.
    expect(Math.abs(live.at((22_550 - 20_000) / ECG_STEP_MS) ?? 0)).toBeCloseTo(4, 6);
  }, 10_000);

  it("C3-L12-018 C3-PAC-038 gives the frozen pulses and captures the pacer delivered", () => {
    const delivered = [
      { atMs: 21_000, captured: true },
      { atMs: 22_000, captured: true },
      { atMs: 23_000, captured: false },
      { atMs: 24_000, captured: true },
    ];
    const history = createDeviceHistory();
    history.applyPatient(20_000, patient({ rhythm: ASYSTOLE }));
    delivered.forEach((pulse, index) => {
      history.applyMachine(pulse.atMs, facts({ pulses: delivered.slice(0, index + 1) }));
    });

    expect(history.history.freeze(20_000).pulses).toEqual(delivered);
  });
});
