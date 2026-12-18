import { describe, expect, it } from "vitest";

import { command, createRuntimeFixture, setVitals, tickFor } from "./fixtures.test-support.js";
import { TICK_INTERVAL_MS } from "./patient-session-runtime.js";

describe("PatientSessionRuntime respiration", () => {
  it("keeps the respiration seed and start while the patient keeps breathing", () => {
    const fixture = createRuntimeFixture();
    const first = fixture.runtime.snapshot().respiration;

    fixture.runtime.handleInstructorCommand(setVitals({ rr: 24 }));
    tickFor(fixture, 5000);
    fixture.runtime.handleInstructorCommand(
      command({ type: "setRhythm", rhythmId: "sinus-tachycardia" }),
    );
    tickFor(fixture, 5000);

    expect(fixture.runtime.snapshot().respiration).toEqual(first);
  });

  it("starts a new respiration after the breathing stopped and came back", () => {
    const fixture = createRuntimeFixture();
    const first = fixture.runtime.snapshot().respiration;

    fixture.runtime.handleInstructorCommand(setVitals({ rr: 0 }));
    tickFor(fixture, TICK_INTERVAL_MS);
    fixture.runtime.handleInstructorCommand(setVitals({ rr: 12 }));
    tickFor(fixture, TICK_INTERVAL_MS);

    const second = fixture.runtime.snapshot().respiration;
    expect(second.seed).not.toBe(first.seed);
    expect(second.startedAtMs).toBe(2 * TICK_INTERVAL_MS);
  });

  it("publishes the restart so that clients can follow it", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ rr: 0 }));
    tickFor(fixture, TICK_INTERVAL_MS);
    fixture.runtime.handleInstructorCommand(setVitals({ rr: 12 }));
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(fixture.published.map((snapshot) => snapshot.respiration.startedAtMs)).toEqual([
      0,
      2 * TICK_INTERVAL_MS,
    ]);
  });
});
