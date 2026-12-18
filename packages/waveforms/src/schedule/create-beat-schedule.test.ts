import { describe, expect, it } from "vitest";

import type { PatientRhythm } from "@openresus/protocol";

import { MAX_WINDOW_MS } from "./beat-event.js";
import { createBeatSchedule } from "./create-beat-schedule.js";
import {
  BEAT_FIXTURES,
  CONTINUOUS_FIXTURES,
  makeRhythm,
  rhythmOf,
} from "./fixtures.test-support.js";
import {
  codeOf,
  eventsOf,
  fixtureNamed,
  gapsOf,
  qrsTimes,
} from "./schedule-helpers.test-support.js";

import type { FixtureParams } from "./fixtures.test-support.js";

const MINUTE_MS = 60_000;

function rhythmWith(
  generatorId: string,
  params: FixtureParams,
  rateBpm: number | null,
): PatientRhythm {
  return makeRhythm({ generatorId, params, rateBpm });
}

describe("createBeatSchedule: schedule contract", () => {
  it("gives a beat with all its fields for a sinus rhythm", () => {
    const events = eventsOf(fixtureNamed("sinus"), 0, 1000);

    expect(events).toEqual([
      { at: 160, kind: "sinus", qrsMs: 90, conducted: true, beatIndex: 0, pWaveAt: 0 },
      expect.objectContaining({ kind: "sinus", conducted: true }),
    ]);
  });

  it("returns events in order of time", () => {
    for (const fixture of BEAT_FIXTURES) {
      const times = eventsOf(fixture, 0, 30_000).map((event) => event.at);

      expect(times, fixture.name).toEqual([...times].sort((first, second) => first - second));
    }
  });

  it("includes an event at the start of the window and excludes one at its end", () => {
    const fixture = fixtureNamed("svt");
    const schedule = createBeatSchedule(rhythmOf(fixture));
    const [first, second] = eventsOf(fixture, 0, 1000).map((event) => event.at);

    expect(first).toBe(0);
    expect(schedule.beatsBetween(0, second ?? 0).map((event) => event.at)).toEqual([0]);
    expect(schedule.beatsBetween(0, 1).map((event) => event.at)).toEqual([0]);
    expect(schedule.beatsBetween(1, second ?? 0)).toEqual([]);
    expect(schedule.beatsBetween(second ?? 0, (second ?? 0) + 1).map((event) => event.at)).toEqual([
      second,
    ]);
  });

  it("gives an empty result for an empty window", () => {
    expect(eventsOf(fixtureNamed("sinus"), 160, 160)).toEqual([]);
  });

  it("gives the same result for a window whatever was asked before", () => {
    for (const fixture of BEAT_FIXTURES) {
      const fresh = createBeatSchedule(rhythmOf(fixture)).beatsBetween(300_000, 310_000);
      const used = createBeatSchedule(rhythmOf(fixture));
      used.beatsBetween(0, 10_000);
      used.beatsBetween(700_000, 705_000);
      used.beatsBetween(300_000, 305_000);

      expect(used.beatsBetween(300_000, 310_000), fixture.name).toEqual(fresh);
    }
  });

  it("gives a window that is the matching part of a longer window", () => {
    for (const fixture of BEAT_FIXTURES) {
      const long = eventsOf(fixture, 0, 120_000).filter(
        (event) => event.at >= 90_000 && event.at < 100_000,
      );

      expect(eventsOf(fixture, 90_000, 100_000), fixture.name).toEqual(long);
    }
  });

  it("gives the same beats on every device for the same rhythm", () => {
    const first = eventsOf(fixtureNamed("atrial fibrillation"), 0, 20_000);
    const second = eventsOf(fixtureNamed("atrial fibrillation"), 0, 20_000);

    expect(second).toEqual(first);
  });

  it("gives other beats for another seed when the rhythm varies", () => {
    const fixture = fixtureNamed("atrial fibrillation");
    const other = createBeatSchedule(rhythmOf(fixture, 12_345)).beatsBetween(0, 20_000);

    expect(other).not.toEqual(eventsOf(fixture, 0, 20_000));
  });

  it("gives no beats for a continuous rhythm", () => {
    for (const fixture of CONTINUOUS_FIXTURES) {
      expect(eventsOf(fixture, 0, MINUTE_MS), fixture.name).toEqual([]);
    }
  });
});

describe("createBeatSchedule: window and errors", () => {
  const schedule = createBeatSchedule(rhythmOf(fixtureNamed("sinus")));

  it("rejects a window that is not finite", () => {
    expect(codeOf(() => schedule.beatsBetween(Number.NaN, 10))).toBe("INVALID_WINDOW");
    expect(codeOf(() => schedule.beatsBetween(0, Number.POSITIVE_INFINITY))).toBe("INVALID_WINDOW");
  });

  it("rejects a window that ends before it starts", () => {
    expect(codeOf(() => schedule.beatsBetween(10, 9))).toBe("INVALID_WINDOW");
  });

  it("accepts a window of exactly the longest length and rejects a longer one", () => {
    expect(codeOf(() => schedule.beatsBetween(0, MAX_WINDOW_MS))).toBeUndefined();
    expect(codeOf(() => schedule.beatsBetween(0, MAX_WINDOW_MS + 1))).toBe("INVALID_WINDOW");
  });

  it("rejects a rhythm without a rate when its generator needs one", () => {
    expect(codeOf(() => createBeatSchedule(rhythmOf(fixtureNamed("sinus"))))).toBeUndefined();
    const params = fixtureNamed("sinus").params;

    expect(codeOf(() => createBeatSchedule(rhythmWith("sinus", params, null)))).toBe(
      "INVALID_RATE",
    );
    expect(codeOf(() => createBeatSchedule(rhythmWith("sinus", params, 0)))).toBe("INVALID_RATE");
  });

  it("does not need a rate for a flutter rhythm or an asystole", () => {
    const flutter = fixtureNamed("atrial flutter 2:1").params;

    expect(
      codeOf(() => createBeatSchedule(rhythmWith("atrial-flutter", flutter, null))),
    ).toBeUndefined();
    expect(codeOf(() => createBeatSchedule(rhythmWith("asystole", {}, null)))).toBeUndefined();
  });

  it("rejects an unknown generator and invalid parameters when the schedule is created", () => {
    expect(codeOf(() => createBeatSchedule(rhythmWith("beat-template", {}, 80)))).toBe(
      "UNKNOWN_GENERATOR",
    );
    expect(codeOf(() => createBeatSchedule(rhythmWith("svt", { qrsMs: 80 }, 180)))).toBe(
      "INVALID_GENERATOR_PARAMS",
    );
  });

  it("rejects a conduction pattern whose QRS complexes would be closer than 200 ms", () => {
    const fast = { prStartMs: 160, prIncrementMs: 40, pWavesPerCycle: 4, qrsMs: 90 };

    expect(codeOf(() => createBeatSchedule(rhythmWith("wenckebach", fast, 300)))).toBe(
      "INVALID_TIMING",
    );
    expect(codeOf(() => createBeatSchedule(rhythmWith("wenckebach", fast, 100)))).toBeUndefined();
  });

  it("accepts the fastest regular rate the protocol allows", () => {
    const events = createBeatSchedule(
      rhythmWith("svt", { qrsMs: 80, rateVariability: 0 }, 300),
    ).beatsBetween(0, 10_000);

    expect(new Set(gapsOf(qrsTimes(events)))).toEqual(new Set([200]));
  });
});

describe("createBeatSchedule: start of the rhythm", () => {
  it("starts a sinus rhythm with the P wave at startedAtMs", () => {
    const rhythm = rhythmOf(fixtureNamed("sinus"), undefined, 5000);
    const events = createBeatSchedule(rhythm).beatsBetween(0, 7000);

    expect(events[0]).toEqual({
      at: 5160,
      kind: "sinus",
      qrsMs: 90,
      conducted: true,
      beatIndex: 0,
      pWaveAt: 5000,
    });
  });

  it("starts a rhythm without P wave with a beat at startedAtMs", () => {
    const rhythm = rhythmOf(fixtureNamed("ventricular tachycardia"), undefined, 5000);

    expect(createBeatSchedule(rhythm).beatsBetween(0, 6000)[0]?.at).toBe(5000);
  });

  it("returns no beat before startedAtMs", () => {
    for (const fixture of BEAT_FIXTURES) {
      const schedule = createBeatSchedule(rhythmOf(fixture, undefined, 12_345));

      expect(schedule.beatsBetween(0, 12_345), fixture.name).toEqual([]);
      const events = schedule.beatsBetween(0, 40_000);
      expect(events.length, fixture.name).toBeGreaterThan(0);
      expect(
        events.every((event) => Math.min(event.at, event.pWaveAt ?? event.at) >= 12_345),
        fixture.name,
      ).toBe(true);
    }
  });

  it("shifts all beats with the start of the rhythm", () => {
    const fixture = fixtureNamed("sinus");
    const atZero = createBeatSchedule(rhythmOf(fixture, undefined, 0)).beatsBetween(0, 30_000);
    const shifted = createBeatSchedule(rhythmOf(fixture, undefined, 4000)).beatsBetween(
      4000,
      34_000,
    );

    expect(shifted.map((event) => event.at - 4000)).toEqual(atZero.map((event) => event.at));
  });

  it("starts the schedule when a window begins at a negative time", () => {
    const events = createBeatSchedule(rhythmOf(fixtureNamed("svt"))).beatsBetween(-5000, 1000);

    expect(events[0]?.at).toBe(0);
  });
});
