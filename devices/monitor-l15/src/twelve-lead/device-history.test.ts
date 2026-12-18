import { describe, expect, it } from "vitest";

import { resampleSignal, TwelveLeadError } from "@openresus/device-sdk/twelve-lead";
import { EcgPathologySchema, PatientRhythmSchema } from "@openresus/protocol";
import type { EcgPathology, PatientSnapshot } from "@openresus/protocol";

import {
  CPR_RATE_CPM,
  MAINS_AMPLITUDE_MV,
  MOTION_INTENSITY,
  createEcgSampler,
} from "../screen/channels/channel-samplers.js";
import { ASYSTOLE_RHYTHM, SINUS_RHYTHM, patientWith } from "../screen/patient.test-support.js";
import { createDeviceHistory } from "./device-history.js";

import type { PatientOverrides } from "../screen/patient.test-support.js";
import type { MachineFacts } from "./machine-facts.js";

const ECG_STEP_MS = 4;

/** A patient snapshot the device applies at a session time. */
interface Step {
  readonly atMs: number;
  readonly snapshot: PatientSnapshot;
}

/** Sinus rhythm at 120 per minute that starts at 22 s: the rhythm the window changes to. */
const FAST_SINUS = PatientRhythmSchema.parse({
  ...SINUS_RHYTHM,
  rateBpm: 120,
  seed: 77_000_001,
  startedAtMs: 22_000,
});
const QUIET_FACTS: MachineFacts = { mainsHz: 60, pulses: [], refractoryMs: 240, shockTimesMs: [] };

function facts(changes: Partial<MachineFacts> = {}): MachineFacts {
  return { ...QUIET_FACTS, ...changes };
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
  const base = patientWith(overrides);
  return pathology === undefined ? base : { ...base, ecgPathology: pathology };
}

describe("createDeviceHistory recording", () => {
  it("L15-L12-015 covers nothing before the first snapshot", () => {
    const history = createDeviceHistory(60);
    history.applyMachine(0, facts());
    expect(() => history.current().freeze(0)).toThrow(TwelveLeadError);
  });

  it("L15-L12-015 records a snapshot at the time it is applied as the inputs of the segment", () => {
    const history = createDeviceHistory(60);
    const flags = { cprInProgress: true, cprQuality: 0.6, motion: true, ecgNoise: true };
    const snapshot = patient({ flags }, stemi(900));
    history.applyPatient(1_000, snapshot);
    const signal = history.current().freeze(1_000);
    expect(signal.segments).toEqual([
      {
        fromMs: 1_000,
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

  it("L15-L12-015 merges identical consecutive snapshots and starts a segment at a change", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(0, patient());
    history.applyPatient(2_000, patient({ vitals: { hr: 90 } }));
    history.applyPatient(5_000, patient({ flags: { motion: true } }));
    history.applyPatient(8_000, patient({ flags: { motion: true } }));
    const bounds = history
      .current()
      .freeze(0)
      .segments.map((segment) => [segment.fromMs, segment.toMs, segment.motion]);
    expect(bounds).toEqual([
      [0, 5_000, false],
      [5_000, 10_000, true],
    ]);
  });

  it("L15-L12-015 records a change of the rhythm, the pathology and the cable", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(0, patient({ rhythm: SINUS_RHYTHM }));
    history.applyPatient(1_000, patient({ rhythm: ASYSTOLE_RHYTHM }));
    history.applyPatient(2_000, patient({ rhythm: ASYSTOLE_RHYTHM }, stemi(2_000)));
    history.applyPatient(
      3_000,
      patient(
        {
          rhythm: ASYSTOLE_RHYTHM,
          attachments: { ecgLeads: { set: "twelveLead", off: [] } },
        },
        stemi(2_000),
      ),
    );
    const segments = history.current().freeze(0).segments;
    expect(segments.map((segment) => segment.fromMs)).toEqual([0, 1_000, 2_000, 3_000]);
    expect(segments.at(1)?.rhythm.id).toBe("asystole");
    expect(segments.at(2)?.ecgPathology.preset).toBe("stemiInferiorRca");
    expect(segments.at(3)?.ecgLeads.set).toBe("twelveLead");
  });
});

describe("createDeviceHistory overlays", () => {
  it("L15-L12-015 gives the signal the values the live channel samplers draw with", () => {
    const history = createDeviceHistory(50);
    history.applyPatient(0, patient());
    const signal = history.current().freeze(0);
    expect(signal).toMatchObject({
      mainsHz: 50,
      cprRateCpm: CPR_RATE_CPM,
      motionIntensity: MOTION_INTENSITY,
      mainsAmplitudeMv: MAINS_AMPLITUDE_MV,
    });
  });

  it("L15-L12-015 records each pulse once with the capture it had when it was delivered", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(0, patient());
    history.applyMachine(1_000, facts({ pulses: [{ atMs: 900, captured: true }] }));
    history.applyMachine(
      2_000,
      facts({
        pulses: [
          { atMs: 900, captured: true },
          { atMs: 1_900, captured: false },
        ],
      }),
    );
    history.applyMachine(
      2_100,
      facts({
        pulses: [
          { atMs: 900, captured: true },
          { atMs: 1_900, captured: false },
        ],
      }),
    );
    expect(history.current().freeze(0).pulses).toEqual([
      { atMs: 900, captured: true },
      { atMs: 1_900, captured: false },
    ]);
  });

  it("L15-L12-015 never changes a recorded capture decision when the machine reports another one later", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(0, patient());
    history.applyMachine(1_000, facts({ pulses: [{ atMs: 900, captured: true }] }));
    history.applyMachine(
      3_000,
      facts({
        pulses: [
          { atMs: 900, captured: false },
          { atMs: 2_900, captured: true },
        ],
      }),
    );
    expect(history.current().freeze(0).pulses).toEqual([
      { atMs: 900, captured: true },
      { atMs: 2_900, captured: true },
    ]);
  });

  it("L15-L12-015 records the refractory period from the time it changes", () => {
    const history = createDeviceHistory(60);
    history.applyMachine(0, facts({ refractoryMs: 270 }));
    history.applyPatient(1_000, patient());
    history.applyMachine(4_000, facts({ refractoryMs: 200 }));
    history.applyMachine(5_000, facts({ refractoryMs: 200 }));
    const refractory = history
      .current()
      .freeze(1_000)
      .segments.map((segment) => [segment.fromMs, segment.toMs, segment.refractoryMs]);
    expect(refractory).toEqual([
      [1_000, 4_000, 270],
      [4_000, 11_000, 200],
    ]);
  });

  it("L15-L12-015 records each shock once", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(0, patient());
    history.applyMachine(3_100, facts({ shockTimesMs: [3_000] }));
    history.applyMachine(6_100, facts({ shockTimesMs: [3_000, 6_000] }));
    history.applyMachine(6_200, facts({ shockTimesMs: [3_000, 6_000] }));
    expect(history.current().freeze(0).shockTimesMs).toEqual([3_000, 6_000]);
  });

  it("L15-L12-015 keeps the history while the mains frequency stays", () => {
    const history = createDeviceHistory(60);
    const first = history.current();
    history.applyMachine(0, facts());
    history.applyMachine(1_000, facts());
    expect(history.current()).toBe(first);
  });

  it("L15-L12-015 starts a new history from the state now when a power on brings another mains frequency", () => {
    const history = createDeviceHistory(60);
    const pulse = { atMs: 4_900, captured: true };
    history.applyMachine(0, facts({ refractoryMs: 250 }));
    history.applyPatient(1_000, patient());
    history.applyMachine(5_000, facts({ pulses: [pulse], shockTimesMs: [4_000] }));
    const before = history.current();
    history.applyMachine(
      6_000,
      facts({ mainsHz: 50, refractoryMs: 250, pulses: [pulse], shockTimesMs: [4_000] }),
    );
    const after = history.current();
    expect(after).not.toBe(before);
    expect(before.freeze(1_000).mainsHz).toBe(60);
    expect(() => after.freeze(1_000)).toThrow(TwelveLeadError);
    const signal = after.freeze(6_000);
    expect(signal.mainsHz).toBe(50);
    expect(signal.segments.at(0)).toMatchObject({ fromMs: 6_000, refractoryMs: 250 });
    expect(signal.pulses).toEqual([pulse]);
    expect(signal.shockTimesMs).toEqual([4_000]);
  });

  it("L15-L12-015 records the pulses of the machine only once after a new history started", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(0, patient());
    history.applyMachine(6_000, facts({ mainsHz: 50, pulses: [{ atMs: 5_900, captured: false }] }));
    history.applyMachine(6_100, facts({ mainsHz: 50, pulses: [{ atMs: 5_900, captured: false }] }));
    expect(history.current().freeze(6_000).pulses).toEqual([{ atMs: 5_900, captured: false }]);
  });
});

describe("createDeviceHistory lead-off intervals", () => {
  it("L15-L12-005 records the leads that are off from the time the cable or an electrode changes", () => {
    const history = createDeviceHistory(60);
    const twelve = (off: readonly ("V3" | "RA")[]): PatientOverrides => ({
      attachments: { ecgLeads: { set: "twelveLead", off: [...off] } },
    });
    history.applyPatient(0, patient(twelve([])));
    history.applyPatient(3_000, patient(twelve(["V3"])));
    history.applyPatient(6_000, patient(twelve([])));
    history.applyPatient(8_000, patient({ attachments: { ecgLeads: { set: "none", off: [] } } }));
    const intervals = history
      .current()
      .freeze(0)
      .leadsOff.filter((interval) => interval.lead === "V3" || interval.lead === "II");
    expect(intervals).toEqual([
      { lead: "II", fromMs: 8_000, toMs: 10_000 },
      { lead: "V3", fromMs: 3_000, toMs: 6_000 },
      { lead: "V3", fromMs: 8_000, toMs: 10_000 },
    ]);
  });

  it("L15-L12-005 marks every lead off for the whole window when no cable was ever attached", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(0, patient({ attachments: { ecgLeads: { set: "none", off: [] } } }));
    const { leadsOff } = history.current().freeze(0);
    expect(leadsOff).toHaveLength(12);
    expect(leadsOff.every((interval) => interval.fromMs === 0 && interval.toMs === 10_000)).toBe(
      true,
    );
  });

  it("L15-L12-005 takes the 5-wire cable as V1 only from the single chest electrode", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(0, patient({ attachments: { ecgLeads: { set: "limb5", off: [] } } }));
    const leads = history
      .current()
      .freeze(0)
      .leadsOff.map((interval) => interval.lead);
    expect(leads).toEqual(["V2", "V3", "V4", "V5", "V6"]);
  });
});

describe("createDeviceHistory retention", () => {
  it("L15-L12-015 keeps the segment in force 60 s ago", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(0, patient());
    history.applyPatient(50_000, patient({ flags: { motion: true } }));
    history.applyPatient(100_000, patient());
    const signal = history.current().freeze(40_000);
    expect(
      signal.segments.map((segment) => [segment.fromMs, segment.toMs, segment.motion]),
    ).toEqual([[40_000, 50_000, false]]);
    expect(() => history.current().freeze(39_999)).toThrow(TwelveLeadError);
  });

  it("L15-L12-015 drops what ended before the segment in force 60 s ago", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(0, patient());
    history.applyPatient(50_000, patient({ flags: { motion: true } }));
    history.applyPatient(100_000, patient());
    history.applyPatient(130_000, patient({ flags: { ecgNoise: true } }));
    const signal = history.current().freeze(70_000);
    expect(
      signal.segments.map((segment) => [segment.fromMs, segment.toMs, segment.motion]),
    ).toEqual([[70_000, 80_000, true]]);
    expect(() => history.current().freeze(69_999)).toThrow(TwelveLeadError);
    expect(() => history.current().freeze(40_000)).toThrow(TwelveLeadError);
  });

  it("L15-L12-015 prunes the pulses and the shocks that no window of the retention can reach", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(0, patient());
    history.applyMachine(
      1_000,
      facts({ pulses: [{ atMs: 900, captured: true }], shockTimesMs: [800] }),
    );
    history.applyPatient(100_000, patient());
    const signal = history.current().freeze(40_000);
    expect(signal.pulses).toEqual([]);
    expect(signal.shockTimesMs).toEqual([]);
  });
});

describe("createDeviceHistory fidelity", () => {
  /** What the live sampler of channel 1 at size x1.0 gives from a time on with a snapshot. */
  function liveLeadII(snapshot: PatientSnapshot, fromMs: number, toMs: number): readonly number[] {
    const sampler = createEcgSampler(
      {
        patient: () => snapshot,
        mainsHz: () => 50,
        shockTimesMs: () => [],
        pacing: () => undefined,
      },
      () => ({ lead: "II", factor: 1 }),
      0,
    );
    return sampler(fromMs, (toMs - fromMs) / ECG_STEP_MS);
  }

  it("L15-L12-015 draws lead II of a 10 s window with changes as the live sampler drew it with the snapshot then in force", () => {
    const atrial = FAST_SINUS;
    const steps: readonly Step[] = [
      { atMs: 20_000, snapshot: patient({ rhythm: SINUS_RHYTHM }) },
      { atMs: 22_000, snapshot: patient({ rhythm: atrial }) },
      { atMs: 24_000, snapshot: patient({ rhythm: atrial }, stemi(24_000)) },
      {
        atMs: 25_000,
        snapshot: patient({ rhythm: atrial, flags: { motion: true } }, stemi(24_000)),
      },
      {
        atMs: 26_500,
        snapshot: patient({ rhythm: atrial, flags: { ecgNoise: true } }, stemi(24_000)),
      },
      {
        atMs: 28_000,
        snapshot: patient(
          { rhythm: atrial, flags: { cprInProgress: true, cprQuality: 0.7 } },
          stemi(24_000),
        ),
      },
      { atMs: 29_500, snapshot: patient({ rhythm: atrial }, stemi(24_000)) },
    ];
    const history = createDeviceHistory(50);
    history.applyMachine(20_000, facts({ mainsHz: 50 }));
    for (const step of steps) {
      history.applyPatient(step.atMs, step.snapshot);
    }
    const resampled = resampleSignal(history.current().freeze(20_000), {
      t0Ms: 20_000,
      count: 2_500,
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
    expect(compared).toBe(2_500);
    expect(Math.max(...(lead?.samples ?? [0]))).toBeGreaterThan(0.2);
  }, 2_000);

  it("L15-L12-015 gives the frozen pulses and captures the pacer delivered", () => {
    const delivered = [
      { atMs: 21_000, captured: true },
      { atMs: 22_000, captured: true },
      { atMs: 23_000, captured: false },
      { atMs: 24_000, captured: true },
    ];
    const history = createDeviceHistory(60);
    history.applyPatient(20_000, patient({ rhythm: ASYSTOLE_RHYTHM }));
    delivered.forEach((pulse, index) => {
      history.applyMachine(pulse.atMs, facts({ pulses: delivered.slice(0, index + 1) }));
    });
    expect(history.current().freeze(20_000).pulses).toEqual(delivered);
  });
});

describe("createDeviceHistory coverage", () => {
  it("L15-L12-015 OQ-369 covers nothing before the first snapshot and from the first snapshot on", () => {
    const history = createDeviceHistory(60);
    history.applyMachine(500, facts());
    expect(history.coveredFromMs()).toBeUndefined();
    history.applyPatient(1_000, patient());
    expect(history.coveredFromMs()).toBe(1_000);
    history.applyPatient(5_000, patient({ flags: { motion: true } }));
    expect(history.coveredFromMs()).toBe(1_000);
  });

  it("L15-L12-015 OQ-369 the start of the coverage is the first time a window can be frozen from", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(1_000, patient());
    const from = history.coveredFromMs() ?? Number.NaN;
    expect(() => history.current().freeze(from)).not.toThrow();
    expect(() => history.current().freeze(from - 1)).toThrow(TwelveLeadError);
  });

  it("L15-L12-015 OQ-369 the coverage moves with the retention of 60 s", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(1_000, patient());
    history.applyPatient(60_999, patient({ flags: { motion: true } }));
    expect(history.coveredFromMs()).toBe(1_000);
    history.applyPatient(61_000, patient({ flags: { ecgNoise: true } }));
    expect(history.coveredFromMs()).toBe(1_000);
    history.applyPatient(70_000, patient());
    expect(history.coveredFromMs()).toBe(10_000);
    const from = history.coveredFromMs() ?? Number.NaN;
    expect(() => history.current().freeze(from)).not.toThrow();
    expect(() => history.current().freeze(from - 1)).toThrow(TwelveLeadError);
  });

  it("L15-L12-015 OQ-369 a new history starts the coverage at the time of the mains change", () => {
    const history = createDeviceHistory(60);
    history.applyPatient(1_000, patient());
    history.applyMachine(30_000, facts({ mainsHz: 50 }));
    expect(history.coveredFromMs()).toBe(30_000);
    const from = history.coveredFromMs() ?? Number.NaN;
    expect(() => history.current().freeze(from)).not.toThrow();
    expect(() => history.current().freeze(from - 1)).toThrow(TwelveLeadError);
  });

  it("L15-L12-015 OQ-369 a history that began before any snapshot covers nothing until one arrives", () => {
    const history = createDeviceHistory(60);
    history.applyMachine(10_000, facts({ mainsHz: 50 }));
    expect(history.coveredFromMs()).toBeUndefined();
  });
});
