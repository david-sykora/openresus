import { describe, expect, it } from "vitest";

import { createBeatSchedule } from "./create-beat-schedule.js";
import { BEAT_FIXTURES, rhythmOf } from "./fixtures.test-support.js";
import { eventsOf, fixtureNamed } from "./schedule-helpers.test-support.js";

import type { BeatEvent } from "./beat-event.js";

const MINUTE_MS = 60_000;

function indexByTime(events: readonly BeatEvent[]): ReadonlyMap<number, number> {
  return new Map(events.map((event) => [event.at, event.beatIndex]));
}

describe("beat index", () => {
  it("gives the same beat the same index in every window", () => {
    for (const fixture of BEAT_FIXTURES) {
      const schedule = createBeatSchedule(rhythmOf(fixture));
      const whole = indexByTime(schedule.beatsBetween(0, 2 * MINUTE_MS));
      const late = schedule.beatsBetween(70_000, 80_000);
      const overlapping = schedule.beatsBetween(75_000, 85_000);

      expect(late.length, fixture.name).toBeGreaterThan(0);
      expect(
        late.every((event) => whole.get(event.at) === event.beatIndex),
        fixture.name,
      ).toBe(true);
      expect(
        overlapping.every((event) => whole.get(event.at) === event.beatIndex),
        fixture.name,
      ).toBe(true);
    }
  });

  it("gives the same index for a beat after splitting the window", () => {
    const schedule = createBeatSchedule(rhythmOf(fixtureNamed("atrial fibrillation")));

    expect([...schedule.beatsBetween(0, 7000), ...schedule.beatsBetween(7000, 20_000)]).toEqual(
      schedule.beatsBetween(0, 20_000),
    );
  });

  it("counts the beats of a single stream from 0 without a gap", () => {
    for (const name of ["sinus", "atrial fibrillation", "svt", "junctional", "polymorphic vt"]) {
      const events = eventsOf(fixtureNamed(name), 0, MINUTE_MS);

      expect(
        events.map((event) => event.beatIndex),
        name,
      ).toEqual(events.map((_, position) => position));
    }
  });

  it("gives the first beat of a rhythm index 0 whatever the start time", () => {
    const schedule = createBeatSchedule(rhythmOf(fixtureNamed("svt"), undefined, 4000));

    expect(schedule.beatsBetween(0, 10_000)[0]?.beatIndex).toBe(0);
    expect(schedule.beatsBetween(4000, 10_000)[0]?.beatIndex).toBe(0);
  });

  it("counts the P waves of a cycle so that the position is the index modulo the cycle", () => {
    const events = eventsOf(fixtureNamed("mobitz I"), 0, MINUTE_MS);

    expect(events.map((event) => event.beatIndex)).toEqual(events.map((_, position) => position));
    expect(
      events.filter((event) => !event.conducted).every((event) => event.beatIndex % 4 === 3),
    ).toBe(true);
  });

  it("counts the P waves and the escape beats of a third-degree block separately", () => {
    const events = eventsOf(fixtureNamed("third-degree block"), 0, MINUTE_MS);
    const atrial = events.filter((event) => event.qrsMs === 0).map((event) => event.beatIndex);
    const escape = events.filter((event) => event.qrsMs > 0).map((event) => event.beatIndex);

    expect(atrial).toEqual(atrial.map((_, position) => position));
    expect(escape).toEqual(escape.map((_, position) => position));
  });

  it("lets the index give the twist phase of polymorphic VT from the window alone", () => {
    const fixture = fixtureNamed("polymorphic vt");
    const [event] = eventsOf(fixture, 30_000, 31_000);

    expect(event).toBeDefined();
    // 220 bpm: beat n lies at round(n * 60000 / 220).
    expect(event?.at).toBe(Math.round(((event?.beatIndex ?? 0) * 60_000) / 220));
  });
});
