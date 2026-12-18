import { describe, expect, it } from "vitest";

import { NO_ECG_PATHOLOGY } from "@openresus/protocol";

import {
  FIXTURE_SENDER,
  command,
  createRuntimeFixture,
  deviceAction,
  lastOf,
  setVitals,
  tickFor,
} from "./fixtures.test-support.js";
import { HEARTBEAT_INTERVAL_MS, TICK_INTERVAL_MS } from "./patient-session-runtime.js";

describe("PatientSessionRuntime commands", () => {
  it("answers an unknown rhythm with an error and changes nothing", () => {
    const fixture = createRuntimeFixture();
    const before = fixture.runtime.snapshot();

    const result = fixture.runtime.handleInstructorCommand(
      command({ type: "setRhythm", rhythmId: "no-such-rhythm" }),
    );
    tickFor(fixture, HEARTBEAT_INTERVAL_MS - TICK_INTERVAL_MS);

    expect(result).toEqual({ ok: false, error: "notFound", message: "Unknown rhythm" });
    expect(fixture.published).toEqual([]);
    expect(fixture.runtime.snapshot()).toEqual(before);
  });

  it("answers an unknown preset with an error and changes nothing", () => {
    const fixture = createRuntimeFixture();
    const before = fixture.runtime.snapshot();

    const result = fixture.runtime.handleInstructorCommand(
      command({ type: "applyPreset", presetId: "no-such-preset", transitionMs: 0 }),
    );
    tickFor(fixture, HEARTBEAT_INTERVAL_MS - TICK_INTERVAL_MS);

    expect(result).toMatchObject({ ok: false, error: "notFound" });
    expect(fixture.published).toEqual([]);
    expect(fixture.runtime.snapshot().rhythm).toEqual(before.rhythm);
  });

  it("a refused command does not touch the commands that came before", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 120 }));
    fixture.runtime.handleInstructorCommand(
      command({ type: "setRhythm", rhythmId: "sinus", rateBpm: 130 }),
    );
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(lastOf(fixture.published)).toMatchObject({ seq: 1, vitals: { hr: 120 } });
    // RP-06: the rate follows the heart rate of 120, although the range of sinus ends at 100.
    expect(lastOf(fixture.published).rhythm).toMatchObject({ id: "sinus", rateBpm: 120 });
  });

  it("refuses a rate outside the range of the rhythm and a rhythm that is not selectable", () => {
    const fixture = createRuntimeFixture();

    expect(
      fixture.runtime.handleInstructorCommand(
        command({ type: "setRhythm", rhythmId: "sinus", rateBpm: 101 }),
      ),
    ).toMatchObject({ ok: false, error: "invalidPayload" });
    expect(
      fixture.runtime.handleInstructorCommand(command({ type: "setRhythm", rhythmId: "paced" })),
    ).toMatchObject({ ok: false, error: "invalidPayload" });
    expect(fixture.runtime.snapshot().rhythm.id).toBe("sinus");
  });

  it("applies setRhythm with the catalogue's descriptors and the commanded rate", () => {
    const fixture = createRuntimeFixture();

    const result = fixture.runtime.handleInstructorCommand(
      command({ type: "setRhythm", rhythmId: "vf", rateBpm: 250, amplitudeMv: 0.4 }),
    );
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(result).toEqual({ ok: true });
    const { rhythm, vitals, flags } = lastOf(fixture.published);
    expect(rhythm).toMatchObject({
      id: "vf",
      category: "nonPerfusing",
      generator: { id: "fibrillation" },
      rateBpm: 250,
      amplitudeMv: 0.4,
      startedAtMs: 0,
      shockAdvisory: { pulseless: true },
    });
    expect(vitals).toMatchObject({ hr: 0, systolic: null, spo2: null });
    expect(flags.pulsePresent).toBe(false);
  });

  it("gives every rhythm command a new rhythm seed and keeps it between commands", () => {
    const fixture = createRuntimeFixture();
    const seeds: number[] = [fixture.runtime.snapshot().rhythm.seed];

    for (const rhythmId of ["vf", "asystole", "sinus"]) {
      fixture.runtime.handleInstructorCommand(command({ type: "setRhythm", rhythmId }));
      tickFor(fixture, TICK_INTERVAL_MS);
      seeds.push(fixture.runtime.snapshot().rhythm.seed);
    }
    fixture.runtime.handleInstructorCommand(setVitals({ spo2: 90 }));
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(new Set(seeds).size).toBe(4);
    expect(fixture.runtime.snapshot().rhythm.seed).toBe(seeds.at(-1));
  });

  it("applies a preset with its trend", () => {
    const fixture = createRuntimeFixture();

    fixture.runtime.handleInstructorCommand(
      command({ type: "applyPreset", presetId: "rosc", transitionMs: 2000 }),
    );
    tickFor(fixture, 3000);

    const published = fixture.published;
    expect(published[0]?.vitals.spo2).toBeLessThan(98);
    expect(published[0]?.vitals.spo2).toBeGreaterThan(92);
    expect(lastOf(published).vitals).toMatchObject({ hr: 100, spo2: 92, systolic: 90, rr: 20 });
    expect(lastOf(published).rhythm.rateBpm).toBe(100);
  });

  it("SR-10 steps the rhythm rate along with a heart rate trend and publishes it", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 100 }, 20_000));
    tickFor(fixture, 10_000);

    const middle = fixture.runtime.snapshot();
    tickFor(fixture, 10_000);
    const last = fixture.runtime.snapshot();

    expect(middle.vitals.hr).toBeGreaterThan(85);
    expect(middle.vitals.hr).toBeLessThan(95);
    expect(middle.rhythm.rateBpm).toBeGreaterThan(85);
    expect(middle.rhythm.rateBpm).toBeLessThan(95);
    expect(last.vitals.hr).toBe(100);
    expect(last.rhythm.rateBpm).toBe(100);
  });

  it("ignores the commands that do not change the patient and accepts them", () => {
    const fixture = createRuntimeFixture();
    const ignored = [
      { type: "selectScenario", scenarioId: "als-adult" },
      { type: "setTransitionMode", mode: "ask" },
      { type: "endScenario" },
      { type: "setNextAnalysisOverride", decision: "shock" },
      { type: "endSession" },
    ];

    for (const input of ignored) {
      expect(fixture.runtime.handleInstructorCommand(command(input))).toEqual({ ok: true });
    }
    tickFor(fixture, HEARTBEAT_INTERVAL_MS - TICK_INTERVAL_MS);

    expect(fixture.published).toEqual([]);
  });

  it("US-01 applies the vitals of a preset without the heart rate and keeps the rhythm", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 120 }));

    const result = fixture.runtime.handleInstructorCommand(
      command({ type: "applyPreset", presetId: "rosc", transitionMs: 0, vitalsOnly: true }),
    );
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(result).toEqual({ ok: true });
    expect(lastOf(fixture.published).vitals).toMatchObject({
      hr: 120,
      spo2: 92,
      systolic: 90,
      diastolic: 60,
      etco2: 35,
      rr: 20,
    });
    // RP-06: the rate follows the heart rate of 120, although the range of sinus ends at 100.
    expect(lastOf(fixture.published).rhythm).toMatchObject({ id: "sinus", rateBpm: 120 });
  });

  it("shows SpO2 and pressure of a forced perfusing patient below the pulse threshold", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ systolic: 40, diastolic: 20 }));
    tickFor(fixture, TICK_INTERVAL_MS);
    expect(lastOf(fixture.published).vitals).toMatchObject({ spo2: null, systolic: null });

    const forced = fixture.runtime.handleInstructorCommand(
      command({ type: "setFlags", flags: { forceMeasurable: true } }),
    );
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(forced).toEqual({ ok: true });
    expect(lastOf(fixture.published)).toMatchObject({
      flags: { forceMeasurable: true, pulsePresent: true },
      vitals: { spo2: 98, systolic: 40, diastolic: 20 },
    });
  });

  it("refuses forcing after the rhythm became non-perfusing and changes nothing", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(command({ type: "setRhythm", rhythmId: "vf" }));

    const result = fixture.runtime.handleInstructorCommand(
      command({ type: "setFlags", flags: { forceMeasurable: true } }),
    );

    expect(result).toMatchObject({ ok: false, error: "conflict" });
    expect(fixture.runtime.snapshot().flags.forceMeasurable).toBe(false);
  });

  it("PM-03 starts the patient with the paced vitals 90/55 mmHg and 94 %", () => {
    const fixture = createRuntimeFixture();

    expect(fixture.runtime.snapshot().pacingResponse).toEqual({
      captureThresholdMa: 70,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    });
  });

  it("PM-06 applies setPacingResponse to the patient and publishes the new response with the pulse rule", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(command({ type: "setRhythm", rhythmId: "asystole" }));
    fixture.runtime.handleInstructorCommand(
      command({ type: "setAttachment", attachment: "pads", value: true }),
    );
    fixture.runtime.handleDeviceAction(
      FIXTURE_SENDER,
      deviceAction({
        type: "pacingChanged",
        on: true,
        rateBpm: 70,
        currentMa: 80,
        mode: "demand",
        paused: false,
        at: 0,
      }),
    );
    tickFor(fixture, TICK_INTERVAL_MS);
    expect(lastOf(fixture.published)).toMatchObject({
      flags: { pulsePresent: false },
      vitals: { hr: 70, systolic: null, spo2: null },
      pacingResponse: { captureThresholdMa: 70, mechanicalCapture: false },
    });

    const result = fixture.runtime.handleInstructorCommand(
      command({ type: "setPacingResponse", mechanicalCapture: true }),
    );
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(result).toEqual({ ok: true });
    expect(lastOf(fixture.published)).toMatchObject({
      flags: { pulsePresent: true },
      vitals: { hr: 70, systolic: 90, spo2: 94 },
      pacingResponse: { captureThresholdMa: 70, mechanicalCapture: true },
    });
  });

  it("publishes a setEcgPathology at the next tick with the value, its time and the previous value", () => {
    const fixture = createRuntimeFixture();
    tickFor(fixture, TICK_INTERVAL_MS);
    const publishedBefore = fixture.published.length;

    const result = fixture.runtime.handleInstructorCommand(
      command({ type: "setEcgPathology", preset: "stemiProximalLad", stMm: 4.5, stage: "acute" }),
    );
    expect(result).toEqual({ ok: true });
    expect(fixture.published).toHaveLength(publishedBefore);
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(fixture.published).toHaveLength(publishedBefore + 1);
    expect(lastOf(fixture.published).ecgPathology).toEqual({
      preset: "stemiProximalLad",
      stMm: 4.5,
      stage: "acute",
      sinceMs: TICK_INTERVAL_MS,
      previous: { preset: "none", stMm: null, stage: null },
    });
  });

  it("starts every patient without a pathology", () => {
    const fixture = createRuntimeFixture();

    expect(fixture.runtime.snapshot().ecgPathology).toEqual(NO_ECG_PATHOLOGY);
  });

  it("PX-05 keeps the pathology across setRhythm and applyPreset", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(
      command({ type: "setEcgPathology", preset: "nsteInferior", stMm: 1, stage: null }),
    );
    fixture.runtime.handleInstructorCommand(
      command({ type: "setRhythm", rhythmId: "ventricular-fibrillation" }),
    );
    fixture.runtime.handleInstructorCommand(
      command({ type: "applyPreset", presetId: "rosc", transitionMs: 0 }),
    );
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(lastOf(fixture.published).ecgPathology).toMatchObject({
      preset: "nsteInferior",
      stMm: 1,
      stage: null,
      sinceMs: 0,
    });
  });
});
