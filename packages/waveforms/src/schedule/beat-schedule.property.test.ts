import { assert as assertProperty, constantFrom, integer, property, record } from "fast-check";
import { describe, expect, it } from "vitest";

import type { PatientRhythm } from "@openresus/protocol";

import { MIN_BEAT_INTERVAL_MS } from "./beat-event.js";
import { createBeatSchedule } from "./create-beat-schedule.js";
import { BEAT_FIXTURES, makeRhythm } from "./fixtures.test-support.js";
import { gapsOf, qrsTimes } from "./schedule-helpers.test-support.js";

import type { BeatEvent } from "./beat-event.js";
import type { RhythmFixture } from "./fixtures.test-support.js";
import type { Arbitrary } from "fast-check";

// Fixed seed: a failing run can be repeated exactly (TE-04).
const PROPERTY_SEED = 20_261_011;
const RUNS = 60;
const SPAN_MS = 120_000;
/** Long enough that the uneven gaps of a conduction cycle do not bias the mean rate. */
const RATE_SPAN_MS = 600_000;
const MAX_SEED = 4_294_967_295;
const MAX_START_MS = 100_000;
/** Allowed deviation of the mean rate on top of the variability (rounding to whole milliseconds). */
const ROUNDING_TOLERANCE = 0.005;

interface Scenario {
  readonly fixture: RhythmFixture;
  readonly rateBpm: number;
  readonly seed: number;
  readonly startedAtMs: number;
}

function rateVariabilityOf(fixture: RhythmFixture): number {
  const value = fixture.params["rateVariability"];
  return typeof value === "number" ? value : 0;
}

/**
 * The mean ventricular rate the rhythm must have: the commanded rate, except for
 * a flutter, which conducts in whole ratios of its atrial rate (1 to 8).
 */
function expectedRateOf(scenario: Scenario): number {
  const atrialRateBpm = scenario.fixture.params["atrialRateBpm"];
  if (scenario.fixture.generatorId !== "atrial-flutter" || typeof atrialRateBpm !== "number") {
    return scenario.rateBpm;
  }
  const ratio = Math.min(8, Math.max(1, Math.round(atrialRateBpm / scenario.rateBpm)));
  return atrialRateBpm / ratio;
}

function rhythmOfScenario(scenario: Scenario): PatientRhythm {
  return makeRhythm({
    generatorId: scenario.fixture.generatorId,
    params: scenario.fixture.params,
    rateBpm: scenario.rateBpm,
    seed: scenario.seed,
    startedAtMs: scenario.startedAtMs,
  });
}

/** A catalogue-like rhythm at a rate inside its catalogue range, with any seed and start. */
const scenarios: Arbitrary<Scenario> = constantFrom(...BEAT_FIXTURES).chain((fixture) =>
  record({
    fixture: constantFrom(fixture),
    rateBpm: integer({ min: fixture.rateRange.minBpm, max: fixture.rateRange.maxBpm }),
    seed: integer({ min: 0, max: MAX_SEED }),
    startedAtMs: integer({ min: 0, max: MAX_START_MS }),
  }),
);

function check(body: (scenario: Scenario) => void): void {
  assertProperty(property(scenarios, body), { seed: PROPERTY_SEED, numRuns: RUNS });
}

function eventsOfScenario(scenario: Scenario, fromMs: number, toMs: number): readonly BeatEvent[] {
  return createBeatSchedule(rhythmOfScenario(scenario)).beatsBetween(fromMs, toMs);
}

describe("beat schedule properties", () => {
  it("keeps the mean ventricular rate within the rate variability of the rhythm rate", () => {
    check((scenario) => {
      const start = scenario.startedAtMs;
      const times = qrsTimes(eventsOfScenario(scenario, start, start + RATE_SPAN_MS));
      const meanGapMs = ((times.at(-1) ?? 0) - (times.at(0) ?? 0)) / (times.length - 1);
      const meanRateBpm = 60_000 / meanGapMs;
      const tolerance = rateVariabilityOf(scenario.fixture) + ROUNDING_TOLERANCE;

      const expectedBpm = expectedRateOf(scenario);

      expect(Math.abs(meanRateBpm - expectedBpm) / expectedBpm).toBeLessThanOrEqual(tolerance);
    });
  });

  it("never puts two QRS complexes closer than 200 ms", () => {
    check((scenario) => {
      const start = scenario.startedAtMs;
      const gaps = gapsOf(qrsTimes(eventsOfScenario(scenario, start, start + SPAN_MS)));

      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(MIN_BEAT_INTERVAL_MS);
    });
  });

  it("gives the same beats for a window and for the two halves it is split into", () => {
    assertProperty(
      property(
        scenarios,
        integer({ min: 0, max: SPAN_MS }),
        integer({ min: 0, max: SPAN_MS }),
        (scenario, first, second) => {
          const [from, middle] = [Math.min(first, second), Math.max(first, second)];
          const schedule = createBeatSchedule(rhythmOfScenario(scenario));
          const whole = schedule.beatsBetween(0, SPAN_MS);
          const parts = [
            ...schedule.beatsBetween(0, from),
            ...schedule.beatsBetween(from, middle),
            ...schedule.beatsBetween(middle, SPAN_MS),
          ];

          expect(parts).toEqual(whole);
        },
      ),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });

  it("splits 0 to 10 s into 0 to 3 s and 3 to 10 s without a difference", () => {
    check((scenario) => {
      const schedule = createBeatSchedule(rhythmOfScenario(scenario));

      expect([...schedule.beatsBetween(0, 3000), ...schedule.beatsBetween(3000, 10_000)]).toEqual(
        schedule.beatsBetween(0, 10_000),
      );
    });
  });

  it("gives a window the same beats no matter in which order windows are asked", () => {
    assertProperty(
      property(scenarios, integer({ min: 0, max: SPAN_MS }), (scenario, from) => {
        const first = createBeatSchedule(rhythmOfScenario(scenario));
        const second = createBeatSchedule(rhythmOfScenario(scenario));
        first.beatsBetween(0, SPAN_MS);
        first.beatsBetween(SPAN_MS, 2 * SPAN_MS);

        expect(first.beatsBetween(from, from + 5000)).toEqual(
          second.beatsBetween(from, from + 5000),
        );
      }),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });

  it("returns no event that starts before the rhythm", () => {
    check((scenario) => {
      const events = eventsOfScenario(scenario, 0, scenario.startedAtMs + 20_000);

      expect(
        events.every(
          (event) => Math.min(event.at, event.pWaveAt ?? event.at) >= scenario.startedAtMs,
        ),
      ).toBe(true);
    });
  });
});
