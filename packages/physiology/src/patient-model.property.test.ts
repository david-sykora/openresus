import {
  array,
  assert as assertProperty,
  boolean,
  constant,
  constantFrom,
  double,
  integer,
  oneof,
  property,
  record,
  uniqueArray,
} from "fast-check";
import { describe, expect, it } from "vitest";

import { DeviceActionSchema, MAX_TRANSITION_MS, PatientSnapshotSchema } from "@openresus/protocol";
import type { DeviceAction, PatientSnapshot } from "@openresus/protocol";

import { applyCommand } from "./apply-command.js";
import { applyDeviceAction } from "./apply-device-action.js";
import { fixtureContext, presetId, rhythmId, sinusPatient } from "./fixtures.test-support.js";
import { createSnapshot } from "./snapshot.js";
import { evaluateVital } from "./vital-target.js";
import { mapVitals } from "./vital-values.js";

import type { PatientCommand } from "./apply-command.js";
import type { PatientState } from "./patient-state.js";
import type { VitalTarget } from "./vital-target.js";
import type { Arbitrary } from "fast-check";

// Fixed seed: a failing run can be repeated exactly (TE-04).
const PROPERTY_SEED = 20_261_011;
const RUNS = 150;
const MAX_STEP_MS = 20_000;

interface CommandStep {
  readonly kind: "command";
  readonly command: PatientCommand;
}

interface ActionStep {
  readonly kind: "action";
  readonly action: DeviceAction;
}

type Step = CommandStep | ActionStep;

interface TimedStep {
  readonly advanceMs: number;
  readonly step: Step;
}

const optionalInt = (min: number, max: number): Arbitrary<number> => integer({ min, max });

const vitalsArbitrary = record(
  {
    hr: optionalInt(0, 300),
    spo2: optionalInt(0, 100),
    systolic: optionalInt(0, 250),
    diastolic: optionalInt(0, 150),
    mean: optionalInt(0, 250),
    etco2: optionalInt(0, 100),
    rr: optionalInt(0, 60),
    temperatureC: double({ min: 20, max: 45, noNaN: true }),
    perfusionIndex: double({ min: 0, max: 20, noNaN: true }),
    cohb: optionalInt(0, 100),
    methb: optionalInt(0, 100),
  },
  { requiredKeys: [] },
);

const transitionArbitrary = oneof(
  constant(0),
  constant(MAX_TRANSITION_MS),
  integer({ min: 0, max: MAX_TRANSITION_MS }),
);

const setRhythmArbitrary: Arbitrary<PatientCommand> = record(
  {
    key: constantFrom("sinus", "ventricular-fibrillation", "asystole", "no-rate"),
    rateBpm: optionalInt(0, 300),
    amplitudeMv: optionalInt(0, 30),
    keepVitals: boolean(),
  },
  { requiredKeys: ["key"] },
).map(({ key, ...options }) => ({
  type: "setRhythm" as const,
  rhythmId: rhythmId(key),
  ...options,
}));

const attachmentArbitrary: Arbitrary<PatientCommand> = oneof(
  record({
    attachment: constantFrom("pads", "spo2Probe", "nibpCuff", "co2Line", "tempProbe"),
    value: boolean(),
  }).map((fields) => ({ type: "setAttachment" as const, ...fields })),
  record({
    set: constantFrom("none", "limb3", "limb5", "twelveLead"),
    off: uniqueArray(constantFrom("RA", "LA", "RL", "LL", "V", "V1", "V2"), {
      maxLength: 7,
    }),
  }).map((value) => ({ type: "setAttachment" as const, attachment: "ecgLeads" as const, value })),
);

const commandArbitrary: Arbitrary<PatientCommand> = oneof(
  setRhythmArbitrary,
  record({ vitals: vitalsArbitrary, transitionMs: transitionArbitrary }).map((fields) => ({
    type: "setVitals" as const,
    ...fields,
  })),
  record({ key: constantFrom("rosc", "slowing"), transitionMs: transitionArbitrary }).map(
    ({ key, transitionMs }) => ({
      type: "applyPreset" as const,
      presetId: presetId(key),
      transitionMs,
    }),
  ),
  attachmentArbitrary,
  record(
    { cprInProgress: boolean(), motion: boolean(), ecgNoise: boolean() },
    { requiredKeys: [] },
  ).map((flags) => ({ type: "setFlags" as const, flags })),
);

const pacingArbitrary: Arbitrary<DeviceAction> = record({
  on: boolean(),
  rateBpm: optionalInt(40, 170),
  currentMa: optionalInt(0, 200),
  paused: boolean(),
}).map((fields) =>
  DeviceActionSchema.parse({ type: "pacingChanged", mode: "demand", at: 1_000, ...fields }),
);

const stepArbitrary: Arbitrary<TimedStep> = record({
  advanceMs: integer({ min: 0, max: MAX_STEP_MS }),
  step: oneof(
    commandArbitrary.map((command): Step => ({ kind: "command", command })),
    pacingArbitrary.map((action): Step => ({ kind: "action", action })),
  ),
});

const sequenceArbitrary = array(stepArbitrary, { maxLength: 25 });

interface RunResult {
  readonly snapshots: readonly PatientSnapshot[];
  readonly states: readonly PatientState[];
  readonly endMs: number;
}

/** Plays a timed sequence on a fresh patient; snapshots are taken after each step and shortly after. */
function play(steps: readonly TimedStep[], seed: number): RunResult {
  const { context, clock } = fixtureContext(0, seed);
  let state = sinusPatient();
  const snapshots: PatientSnapshot[] = [];
  const states: PatientState[] = [state];
  for (const { advanceMs, step } of steps) {
    clock.advanceBy(advanceMs);
    state =
      step.kind === "command"
        ? applyCommand(state, step.command, context)
        : applyDeviceAction(state, step.action, context);
    states.push(state);
    const nowMs = Math.floor(clock.now());
    snapshots.push(createSnapshot(state, nowMs), createSnapshot(state, nowMs + 1_500));
  }
  return { snapshots, states, endMs: Math.floor(clock.now()) };
}

describe("patient model properties", () => {
  it("gives identical snapshots for the same state, seed and timed command sequence", () => {
    assertProperty(
      property(sequenceArbitrary, integer({ min: 0, max: 1_000_000 }), (steps, seed) => {
        const first = play(steps, seed);
        const second = play(steps, seed);

        expect(second.snapshots).toEqual(first.snapshots);
      }),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });

  it("gives snapshots that match the protocol schema and count every change in seq", () => {
    assertProperty(
      property(sequenceArbitrary, (steps) => {
        const { snapshots, states } = play(steps, 7);

        expect(
          snapshots.every((snapshot) => PatientSnapshotSchema.safeParse(snapshot).success),
        ).toBe(true);
        expect(states.map((state) => state.seq)).toEqual(states.map((_state, index) => index));
        expect(snapshots.map((snapshot) => snapshot.seq)).toEqual(
          snapshots.map((_snapshot, index) => Math.floor(index / 2) + 1),
        );
      }),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });

  it("keeps every interpolated vital between its start and end value", () => {
    assertProperty(
      property(
        sequenceArbitrary,
        integer({ min: 0, max: MAX_TRANSITION_MS * 2 }),
        (steps, later) => {
          const { states, endMs } = play(steps, 7);
          const last = states.at(-1);
          if (last === undefined) {
            throw new Error("the run has at least the starting state");
          }

          const inRange = mapVitals(last.vitals, (target) => {
            const value = evaluateVital(target, endMs + later);
            return (
              value >= Math.min(target.from, target.to) && value <= Math.max(target.from, target.to)
            );
          });

          expect(Object.values(inRange).every(Boolean)).toBe(true);
        },
      ),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });

  it("keeps one vital target between its end values and reaches both ends", () => {
    const targetArbitrary: Arbitrary<VitalTarget> = record({
      from: double({ min: -1_000, max: 1_000, noNaN: true }),
      to: double({ min: -1_000, max: 1_000, noNaN: true }),
      startMs: integer({ min: 0, max: 100_000 }),
      durationMs: integer({ min: 0, max: MAX_TRANSITION_MS }),
      easing: constantFrom("linear" as const, "easeInOut" as const),
    });

    assertProperty(
      property(targetArbitrary, integer({ min: 0, max: 8_000_000 }), (target, atMs) => {
        const value = evaluateVital(target, atMs);

        expect(value).toBeGreaterThanOrEqual(Math.min(target.from, target.to));
        expect(value).toBeLessThanOrEqual(Math.max(target.from, target.to));
        if (atMs < target.startMs) {
          expect(value).toBe(target.from);
        }
        if (atMs >= target.startMs + target.durationMs) {
          expect(value).toBe(target.to);
        }
      }),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });
});
