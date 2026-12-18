import { assert as assertProperty, constantFrom, integer, property, record } from "fast-check";
import { describe, expect, it } from "vitest";

import { refractoryMsForRate } from "@openresus/waveforms";

import {
  onsetsOf,
  pacerOf,
  pacingNow,
  pacingProfile,
  pulseTimes,
  sinusAt,
} from "./pacer-rig.test-support.js";
import { escapeIntervalMs } from "./pacer-timing.js";

import type { PacerMode } from "./pacer-context.js";

// Fixed seed: a failing run can be repeated exactly (TE-04).
const PROPERTY_SEED = 20_261_017;
const RUNS = 60;

/** The clock time at which the pacer is turned on. */
const START_MS = 11_000;

/** How long each run lets the pacer work; shorter than the 20 s history, so no pulse is dropped. */
const RUN_MS = 15_000;

interface Scenario {
  readonly ratePpm: number;
  readonly intrinsicBpm: number;
  readonly startedAtMs: number;
  readonly currentMa: number;
  readonly mode: PacerMode;
}

interface TimelineEvent {
  readonly atMs: number;
  readonly pulse: boolean;
}

/** In order of time; a beat comes before a pulse at the same time. */
function byTimeThenPulse(first: TimelineEvent, second: TimelineEvent): number {
  return first.atMs !== second.atMs
    ? first.atMs - second.atMs
    : Number(first.pulse) - Number(second.pulse);
}

const scenarios = record({
  ratePpm: integer({ min: 40, max: 170 }),
  intrinsicBpm: integer({ min: 30, max: 160 }),
  startedAtMs: integer({ min: 0, max: 5000 }),
  currentMa: integer({ min: 10, max: 200 }),
  mode: constantFrom<PacerMode>("demand", "nonDemand"),
});

function run(scenario: Scenario): ReturnType<typeof pacingNow> {
  const rhythm = sinusAt(scenario.intrinsicBpm, scenario.startedAtMs);
  const harness = pacingNow(
    { rhythm },
    {
      setup: pacingProfile({
        ratePpm: scenario.ratePpm,
        currentMa: scenario.currentMa,
        mode: scenario.mode,
      }),
    },
  );
  harness.clock.advanceBy(RUN_MS);
  return harness;
}

describe("L15-PAC-004 L15-PAC-014 property: demand and non-demand timing", () => {
  it("L15-PAC-014 PC17 demand pacing never delivers a pulse within the escape interval after a sensed beat", () => {
    assertProperty(
      property(scenarios, (scenario) => {
        const harness = run({ ...scenario, mode: "demand" });
        const rhythm = sinusAt(scenario.intrinsicBpm, scenario.startedAtMs);
        const intervalMs = escapeIntervalMs(scenario.ratePpm, false);
        const refractoryMs = refractoryMsForRate(scenario.ratePpm);
        const checkedUntilMs = pacerOf(harness).checkedUntilMs;
        const pulses = pulseTimes(harness);
        const beats = onsetsOf(rhythm, START_MS + 1, checkedUntilMs + 1);
        // Replay in order of time with a beat first at the same time: the reference model of the demand logic.
        const timeline = [
          ...beats.map((atMs) => ({ atMs, pulse: false })),
          ...pulses.map((atMs) => ({ atMs, pulse: true })),
        ].sort(byTimeThenPulse);
        let lastEventMs: number | undefined;
        let lastSensedMs: number | undefined;
        for (const event of timeline) {
          if (event.pulse) {
            if (lastSensedMs !== undefined) {
              expect(event.atMs - lastSensedMs).toBeGreaterThanOrEqual(Math.round(intervalMs));
            }
            lastEventMs = event.atMs;
          } else if (lastEventMs === undefined || event.atMs - lastEventMs >= refractoryMs) {
            lastEventMs = event.atMs;
            lastSensedMs = event.atMs;
          }
        }
      }),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });

  it("L15-PAC-014 non-demand always paces on the epoch grid, whatever the rhythm", () => {
    assertProperty(
      property(scenarios, (scenario) => {
        const harness = run({ ...scenario, mode: "nonDemand" });
        const intervalMs = escapeIntervalMs(scenario.ratePpm, false);
        const expected: number[] = [];
        for (
          let slot = 1;
          Math.round(START_MS + slot * intervalMs) <= START_MS + RUN_MS;
          slot += 1
        ) {
          expected.push(Math.round(START_MS + slot * intervalMs));
        }
        expect(pulseTimes(harness)).toEqual(expected);
        expect(pacerOf(harness).epochMs).toBe(START_MS);
      }),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });

  it("L15-PAC-004 two consecutive pulses are never closer than the escape interval allows, in both modes", () => {
    assertProperty(
      property(scenarios, (scenario) => {
        const harness = run(scenario);
        const floorMs = Math.floor(escapeIntervalMs(scenario.ratePpm, false));
        const pulses = pulseTimes(harness);
        pulses.slice(1).forEach((pulse, index) => {
          expect(pulse - (pulses.at(index) ?? 0)).toBeGreaterThanOrEqual(floorMs);
        });
      }),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });

  it("L15-PAC-014 an intrinsic rate above the set rate inhibits every pulse in demand mode (OQ-072 refractory permitting)", () => {
    assertProperty(
      property(
        record({
          ratePpm: integer({ min: 40, max: 100 }),
          extraBpm: integer({ min: 25, max: 60 }),
          startedAtMs: integer({ min: 0, max: 5000 }),
        }),
        (scenario) => {
          // The intrinsic interval is at most 70 per cent of the escape interval and longer than the refractory period.
          const intrinsicBpm = Math.min(160, scenario.ratePpm + scenario.extraBpm);
          const harness = run({
            ratePpm: scenario.ratePpm,
            intrinsicBpm,
            startedAtMs: scenario.startedAtMs,
            currentMa: 100,
            mode: "demand",
          });
          expect(pulseTimes(harness)).toEqual([]);
        },
      ),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });
});
