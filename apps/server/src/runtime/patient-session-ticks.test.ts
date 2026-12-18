import { describe, expect, it } from "vitest";

import {
  command,
  createRuntimeFixture,
  deviceAction,
  FIXTURE_SENDER,
  lastOf,
  setVitals,
  tickFor,
} from "./fixtures.test-support.js";
import {
  HEARTBEAT_INTERVAL_MS,
  HEARTBEAT_TICKS,
  TICK_INTERVAL_MS,
} from "./patient-session-runtime.js";

describe("PatientSessionRuntime ticks", () => {
  it("ticks 4 times per second and publishes a change with the next tick", () => {
    const fixture = createRuntimeFixture();
    expect(TICK_INTERVAL_MS).toBe(250);
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 120 }));
    fixture.clock.advanceBy(TICK_INTERVAL_MS - 1);
    expect(fixture.published).toEqual([]);

    fixture.clock.advanceBy(1);

    expect(fixture.published).toHaveLength(1);
    expect(lastOf(fixture.published)).toMatchObject({
      seq: 1,
      sessionTimeMs: TICK_INTERVAL_MS,
      vitals: { hr: 120 },
    });
  });

  it("publishes nothing while nothing changed, until the heartbeat after 2 s", () => {
    const fixture = createRuntimeFixture();

    fixture.clock.advanceBy(HEARTBEAT_INTERVAL_MS - 1);
    expect(fixture.published).toEqual([]);
    fixture.clock.advanceBy(1);

    expect(fixture.published).toHaveLength(1);
    expect(fixture.published[0]).toMatchObject({ seq: 1, sessionTimeMs: HEARTBEAT_INTERVAL_MS });
  });

  it("publishes at least every 2 s and counts the heartbeat from the last snapshot", () => {
    const fixture = createRuntimeFixture();
    expect(HEARTBEAT_TICKS).toBe(8);

    tickFor(fixture, 10_000);
    expect(fixture.published.map((snapshot) => snapshot.sessionTimeMs)).toEqual([
      2000, 4000, 6000, 8000, 10_000,
    ]);

    fixture.runtime.handleInstructorCommand(setVitals({ rr: 20 }));
    tickFor(fixture, 250);
    expect(lastOf(fixture.published).sessionTimeMs).toBe(10_250);
    tickFor(fixture, 1750);
    expect(lastOf(fixture.published).sessionTimeMs).toBe(10_250);
    tickFor(fixture, 250);
    expect(lastOf(fixture.published).sessionTimeMs).toBe(12_250);
  });

  it("gives every published snapshot the next seq", () => {
    const fixture = createRuntimeFixture();

    for (let step = 0; step < 6; step += 1) {
      fixture.runtime.handleInstructorCommand(setVitals({ hr: 100 + step }));
      tickFor(fixture, TICK_INTERVAL_MS);
    }

    expect(fixture.published.map((snapshot) => snapshot.seq)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("never publishes more than 4 snapshots per second, however often the patient changes", () => {
    const fixture = createRuntimeFixture();

    for (let step = 0; step < 200; step += 1) {
      fixture.runtime.handleInstructorCommand(setVitals({ hr: 40 + (step % 100) }));
      fixture.clock.advanceBy(10);
    }

    const times = fixture.published.map((snapshot) => snapshot.sessionTimeMs);
    expect(times).toHaveLength(8);
    for (const [index, time] of times.entries()) {
      const previous = times[index - 1];
      if (previous !== undefined) {
        expect(time - previous).toBeGreaterThanOrEqual(TICK_INTERVAL_MS);
      }
    }
  });

  it("publishes a change that survives rounding and not one that rounds away", () => {
    const fixture = createRuntimeFixture();

    fixture.runtime.handleInstructorCommand(setVitals({ temperatureC: 36.84 }));
    tickFor(fixture, TICK_INTERVAL_MS);
    expect(fixture.published).toEqual([]);

    fixture.runtime.handleInstructorCommand(setVitals({ temperatureC: 36.86 }));
    tickFor(fixture, TICK_INTERVAL_MS);
    expect(lastOf(fixture.published).vitals.temperatureC).toBe(36.9);
  });

  it("publishes a changed attachment, flag or rhythm, not only vitals", () => {
    const fixture = createRuntimeFixture();

    fixture.runtime.handleInstructorCommand(
      command({ type: "setAttachment", attachment: "pads", value: true }),
    );
    tickFor(fixture, TICK_INTERVAL_MS);
    fixture.runtime.handleInstructorCommand(command({ type: "setFlags", flags: { motion: true } }));
    tickFor(fixture, TICK_INTERVAL_MS);
    fixture.runtime.handleInstructorCommand(command({ type: "setRhythm", rhythmId: "vf" }));
    tickFor(fixture, TICK_INTERVAL_MS);

    const [pads, motion, rhythm] = fixture.published;
    expect(pads?.attachments.pads).toBe(true);
    expect(motion?.flags.motion).toBe(true);
    expect(rhythm?.rhythm.id).toBe("vf");
  });

  it("publishes the intermediate values of a trend until it has arrived", () => {
    const fixture = createRuntimeFixture();

    fixture.runtime.handleInstructorCommand(setVitals({ hr: 40 }, 4000));
    tickFor(fixture, 6000);

    const rates = fixture.published.map((snapshot) => snapshot.vitals.hr ?? 0);
    expect(rates.slice(0, 3)).toEqual([78, 75, 73]);
    expect(rates.at(-1)).toBe(40);
    expect(rates.length).toBeGreaterThanOrEqual(16);
    expect([...rates].sort((a, b) => b - a)).toEqual(rates);
    expect(fixture.published.map((snapshot) => snapshot.seq)).toEqual(
      fixture.published.map((_snapshot, index) => index + 1),
    );
  });

  it("snapshot() is exactly the last published snapshot, with seq 0 before the first", () => {
    const fixture = createRuntimeFixture();
    expect(fixture.runtime.snapshot()).toMatchObject({ seq: 0, sessionTimeMs: 0 });
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 120 }));
    tickFor(fixture, TICK_INTERVAL_MS);
    const published = lastOf(fixture.published);
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 130 }));
    fixture.clock.advanceBy(100);

    expect(fixture.runtime.snapshot()).toEqual(published);
    expect(fixture.runtime.snapshot()).toEqual(published);
    expect(fixture.runtime.snapshot()).toMatchObject({ seq: 1, sessionTimeMs: 250 });
    expect(fixture.published).toHaveLength(1);

    fixture.clock.advanceBy(TICK_INTERVAL_MS - 100);

    expect(fixture.published).toHaveLength(2);
    expect(fixture.runtime.snapshot()).toEqual(lastOf(fixture.published));
    expect(fixture.runtime.snapshot()).toMatchObject({
      seq: 2,
      sessionTimeMs: 500,
      vitals: { hr: 130 },
    });
  });

  it("snapshot() does not change the patient: respiration restarts only on a tick", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ rr: 0 }));
    tickFor(fixture, TICK_INTERVAL_MS);
    const apnoea = lastOf(fixture.published);
    fixture.runtime.handleInstructorCommand(setVitals({ rr: 12 }));
    fixture.clock.advanceBy(100);

    expect(fixture.runtime.snapshot()).toEqual(apnoea);
    expect(fixture.runtime.snapshot()).toEqual(apnoea);

    fixture.clock.advanceBy(TICK_INTERVAL_MS - 100);

    expect(lastOf(fixture.published).respiration.startedAtMs).toBe(2 * TICK_INTERVAL_MS);
    expect(fixture.runtime.snapshot()).toEqual(lastOf(fixture.published));
  });

  it("a removed listener gets nothing and a failing listener does not stop the ticks", () => {
    const fixture = createRuntimeFixture();
    const received: number[] = [];
    const unsubscribe = fixture.runtime.subscribe((snapshot) => {
      received.push(snapshot.seq);
    });
    fixture.runtime.subscribe(() => {
      throw new Error("a listener failed");
    });
    unsubscribe();

    fixture.runtime.handleInstructorCommand(setVitals({ hr: 120 }));
    tickFor(fixture, TICK_INTERVAL_MS);
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 121 }));
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(received).toEqual([]);
    expect(fixture.failures).toHaveLength(2);
    expect(fixture.published.map((snapshot) => snapshot.seq)).toEqual([1, 2]);
  });

  it("a pacing report from a device shows in the next snapshot", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(
      command({ type: "setAttachment", attachment: "pads", value: true }),
    );
    fixture.runtime.handleDeviceAction(
      FIXTURE_SENDER,
      deviceAction({
        type: "pacingChanged",
        on: true,
        rateBpm: 100,
        currentMa: 80,
        mode: "demand",
        paused: false,
        at: 0,
      }),
    );

    tickFor(fixture, TICK_INTERVAL_MS);

    expect(lastOf(fixture.published).vitals.hr).toBe(100);
  });

  it("stops ticking, forgets its listeners and refuses commands after dispose", () => {
    const fixture = createRuntimeFixture();
    expect(fixture.clock.pendingTimerCount()).toBe(1);

    fixture.runtime.dispose();
    fixture.runtime.dispose();

    expect(fixture.clock.pendingTimerCount()).toBe(0);
    expect(fixture.runtime.handleInstructorCommand(setVitals({ hr: 120 }))).toMatchObject({
      ok: false,
      error: "sessionEnded",
    });
    fixture.runtime.handleDeviceAction(
      FIXTURE_SENDER,
      deviceAction({ type: "powerChanged", on: true, at: 0 }),
    );
    fixture.clock.advanceBy(10_000);
    expect(fixture.published).toEqual([]);
  });
});
