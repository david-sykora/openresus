import { describe, expect, it } from "vitest";

import { createFakeWallClock, createSeededRng } from "@openresus/kernel";
import { createPatientCatalogue, respirationSeed } from "@openresus/physiology";
import type { RhythmCatalogue } from "@openresus/physiology";
import { PatientSnapshotSchema, RhythmIdSchema } from "@openresus/protocol";

import { createSessionTime } from "../realtime/session-time.js";
import { createRuntimeFixture, FIXTURE_SEED, FIXTURE_SESSION_ID } from "./fixtures.test-support.js";
import { PatientRuntimeError } from "./patient-runtime-error.js";
import { createPatientRuntimeFactory, PatientSessionRuntime } from "./patient-session-runtime.js";

const MAX_SEED = 0xff_ff_ff_ff;

describe("PatientSessionRuntime start", () => {
  it("gives a snapshot that matches the protocol", () => {
    const { runtime } = createRuntimeFixture();

    expect(PatientSnapshotSchema.safeParse(runtime.snapshot()).success).toBe(true);
  });

  it("takes the rhythm from the generated catalogue", () => {
    const sinus = createPatientCatalogue().rhythm(RhythmIdSchema.parse("sinus"));

    expect(sinus).toBeDefined();
    expect(createRuntimeFixture().runtime.snapshot().rhythm).toMatchObject({
      id: "sinus",
      category: "perfusing",
      generator: sinus?.generator,
      rateBpm: 80,
    });
  });

  it("forks the rhythm seed and the respiration seed from the session seed", () => {
    const patientRng = createSeededRng(FIXTURE_SEED).fork("patient");
    const snapshot = createRuntimeFixture().runtime.snapshot();

    expect(snapshot.rhythm.seed).toBe(patientRng.fork("rhythm").fork("1").int(0, MAX_SEED));
    expect(snapshot.respiration.seed).toBe(respirationSeed(patientRng, 0));
  });

  it("gives the same patient for the same session seed and another for another seed", () => {
    const first = createRuntimeFixture({ seed: 5 }).runtime.snapshot();
    const same = createRuntimeFixture({ seed: 5 }).runtime.snapshot();
    const other = createRuntimeFixture({ seed: 6 }).runtime.snapshot();

    expect(same).toEqual(first);
    expect(other.rhythm.seed).not.toBe(first.rhythm.seed);
    expect(other.respiration.seed).not.toBe(first.respiration.seed);
  });

  it("the factory builds a PatientSessionRuntime for a session", () => {
    const fixture = createRuntimeFixture();
    const factory = createPatientRuntimeFactory({
      clock: fixture.clock,
      catalogue: createPatientCatalogue(),
      logger: { error: (): void => undefined },
    });
    const time = createSessionTime({
      clock: fixture.clock,
      wallClock: createFakeWallClock(fixture.clock, 0),
      createdAtEpochMs: 0,
      loggedUntilMs: 0,
    });

    const runtime = factory({ sessionId: FIXTURE_SESSION_ID, seed: 1, time });

    expect(runtime).toBeInstanceOf(PatientSessionRuntime);
    runtime.dispose();
  });

  it("starts with the normal preset", () => {
    const snapshot = createRuntimeFixture().runtime.snapshot();

    expect(snapshot.seq).toBe(0);
    expect(snapshot.rhythm.id).toBe("sinus");
    expect(snapshot.vitals).toMatchObject({
      hr: 80,
      spo2: 98,
      systolic: 120,
      diastolic: 80,
      mean: 93,
      etco2: 38,
      rr: 16,
    });
    expect(snapshot.flags).toMatchObject({ cprInProgress: false, motion: false, ecgNoise: false });
    expect(snapshot.flags.pulsePresent).toBe(true);
  });

  it("starts with every attachment off", () => {
    expect(createRuntimeFixture().runtime.snapshot().attachments).toEqual({
      pads: false,
      spo2Probe: false,
      nibpCuff: false,
      co2Line: false,
      tempProbe: false,
      ecgLeads: { set: "none", off: [] },
    });
  });

  it("starts the rhythm and the breath schedule at the session time of the start", () => {
    const snapshot = createRuntimeFixture({ startMs: 42_000 }).runtime.snapshot();

    expect(snapshot.sessionTimeMs).toBe(42_000);
    expect(snapshot.rhythm.startedAtMs).toBe(42_000);
    expect(snapshot.respiration.startedAtMs).toBe(42_000);
  });

  it("refuses a catalogue without the initial preset", () => {
    const real = createPatientCatalogue();
    const withoutPresets: RhythmCatalogue = {
      rhythms: real.rhythms,
      presets: [],
      rhythm: (id) => real.rhythm(id),
      preset: () => undefined,
    };

    expect(() => createRuntimeFixture({ catalogue: withoutPresets })).toThrow(PatientRuntimeError);
  });

  it("refuses a catalogue whose initial preset has no rhythm", () => {
    const real = createPatientCatalogue();
    const withoutRhythms: RhythmCatalogue = {
      rhythms: [],
      presets: real.presets,
      rhythm: () => undefined,
      preset: (id) => real.preset(id),
    };

    expect(() => createRuntimeFixture({ catalogue: withoutRhythms })).toThrow(PatientRuntimeError);
  });
});
