import { describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/device-sdk";
import type { Rng, ToneDefinition } from "@openresus/device-sdk";

import { QUIET, rig } from "./alarm-tone-engine.test-support.js";
import { gainOfVolume } from "./gain.js";

import type { Rig } from "./alarm-tone-engine.test-support.js";
import type { AlarmToneRequest } from "./alarm-tone-request.js";

/** The medium tone request with a volume. */
function medium(volume: number, mediumS = 20): AlarmToneRequest {
  return { ...QUIET, audible: "medium", volume, intervals: { highS: 10, mediumS, lowS: 20 } };
}

describe("MonitorD3 alarm tone engine: requests that arrive between a pass boundary and a late timer", () => {
  it.each([2.4, 30])(
    "D3-ALM-126 D3-SND-011 the same request applied again 0.5 ms after every boundary, with timers %s ms late, still applies the new volume at the first boundary after the change",
    (skewMs) => {
      const { calls, times, apply, clock } = rig(skewMs);
      clock.advanceBy(1000);
      apply(medium(2));
      clock.advanceTo(4000);
      apply(medium(8));
      for (let boundary = 22_000; boundary < 200_000; boundary += 21_000) {
        clock.advanceTo(boundary - 1);
        apply(medium(8));
        clock.advanceTo(boundary + 0.5);
        apply(medium(8));
      }
      clock.advanceTo(200_000);
      expect(calls).toEqual(["play tone-alarm-medium 0.2", "play tone-alarm-medium 0.8"]);
      expect(times[1]).toBe(22_000.5);
    },
  );

  it.each([2.4, 30])(
    "D3-ALM-126 D3-ALM-151 a second changed request between the boundary and a timer %s ms late is carried out at once, with its values, and once",
    (skewMs) => {
      const { calls, times, apply, clock } = rig(skewMs);
      clock.advanceBy(1000);
      apply(medium(2));
      clock.advanceTo(4000);
      apply(medium(8));
      clock.advanceTo(22_000.5);
      expect(calls).toEqual(["play tone-alarm-medium 0.2"]);
      apply(medium(5));
      expect(calls).toEqual(["play tone-alarm-medium 0.2", "play tone-alarm-medium 0.5"]);
      expect(times[1]).toBe(22_000.5);
      clock.advanceTo(100_000);
      expect(calls).toHaveLength(2);
    },
  );

  it("D3-ALM-126 D3-ALM-151 a change withdrawn between the boundary and the late timer plays nothing, and the next change waits for the next boundary", () => {
    const { calls, times, apply, clock } = rig(30);
    clock.advanceBy(1000);
    apply(medium(2));
    clock.advanceTo(4000);
    apply(medium(8));
    clock.advanceTo(22_000.5);
    apply(medium(2));
    clock.advanceTo(30_000);
    expect(calls).toEqual(["play tone-alarm-medium 0.2"]);
    apply(medium(8));
    clock.advanceTo(43_000);
    expect(calls).toHaveLength(1);
    clock.advanceTo(43_100);
    expect(calls).toEqual(["play tone-alarm-medium 0.2", "play tone-alarm-medium 0.8"]);
    expect(times[1]).toBeGreaterThanOrEqual(43_000);
  });

  it("D3-ALM-126 D3-SND-011 a request that stops the tone or changes its class between the boundary and the late timer cancels the pending change", () => {
    const { calls, apply, clock } = rig(30);
    apply(medium(2));
    clock.advanceTo(3000);
    apply(medium(8));
    clock.advanceTo(21_000.5);
    apply(QUIET);
    clock.advanceTo(80_000);
    expect(calls).toEqual(["play tone-alarm-medium 0.2", "stop tone-alarm-medium"]);
    apply(medium(8));
    clock.advanceTo(81_000);
    apply({ ...medium(5), audible: "high" });
    clock.advanceTo(200_000);
    expect(calls.slice(2)).toEqual([
      "play tone-alarm-medium 0.8",
      "stop tone-alarm-medium",
      "play tone-alarm-high 0.5",
    ]);
  });
});

/** The values of a request that decide whether the tone restarts: volume and interval. */
interface Shape {
  readonly volume: number;
  readonly mediumS: number;
}

const SHAPES: readonly Shape[] = [
  { volume: 2, mediumS: 20 },
  { volume: 5, mediumS: 20 },
  { volume: 8, mediumS: 20 },
  { volume: 2, mediumS: 10 },
  { volume: 8, mediumS: 10 },
];

/** The most a timer fires late in the property test, in ms. */
const MAX_LATE_MS = 40;

/** The length of one pass of a tone. */
function passOf(tone: ToneDefinition | undefined): number {
  return (tone?.segments ?? []).reduce((sum, segment) => sum + segment.durationMs, 0);
}

/** What the oracle of the property test knows: the tone that plays, and the change that waits. */
interface Oracle {
  played: Shape;
  latest: Shape;
  anchorMs: number;
  passMs: number;
  /** The first pass start at or after the first request that differs from the playing tone. */
  pendingMs: number | undefined;
  seen: number;
  readonly problems: string[];
}

function sameShape(left: Shape, right: Shape): boolean {
  return left.volume === right.volume && left.mediumS === right.mediumS;
}

/** The pass start the specification gives a change at `nowMs`. */
function boundaryAfter(oracle: Oracle, nowMs: number): number {
  const passes = Math.max(1, Math.ceil((nowMs - oracle.anchorMs) / oracle.passMs));
  return oracle.anchorMs + passes * oracle.passMs;
}

/** Checks the plays since the last call against the oracle, then updates it. */
function checkPlays(oracle: Oracle, test: Rig, label: string): void {
  while (oracle.seen < test.times.length) {
    const at = test.times[oracle.seen] ?? Number.NaN;
    const tone = test.tones[oracle.seen];
    const gain = test.calls.filter((call) => call.startsWith("play tone-alarm-medium"))[
      oracle.seen
    ];
    if (oracle.pendingMs === undefined) {
      oracle.problems.push(`${label}: a pass at ${String(at)} without a pending change`);
    } else if (at < oracle.pendingMs || at > oracle.pendingMs + MAX_LATE_MS + 1) {
      oracle.problems.push(
        `${label}: pass at ${String(at)} for the boundary ${String(oracle.pendingMs)}`,
      );
    }
    if (gain !== `play tone-alarm-medium ${String(gainOfVolume(oracle.latest.volume))}`) {
      oracle.problems.push(`${label}: pass at ${String(at)} played ${String(gain)}`);
    }
    if (passOf(tone) !== (oracle.latest.mediumS === 20 ? 21_000 : 11_000)) {
      oracle.problems.push(
        `${label}: pass at ${String(at)} has the length ${String(passOf(tone))}`,
      );
    }
    oracle.played = oracle.latest;
    oracle.anchorMs = at;
    oracle.passMs = passOf(tone);
    oracle.pendingMs = undefined;
    oracle.seen += 1;
  }
}

/** One request at `nowMs`: what the specification says happens, then what the engine did. */
function applyAndCheck(oracle: Oracle, test: Rig, shape: Shape, label: string): void {
  const nowMs = test.clock.now();
  oracle.latest = shape;
  let expectNow = false;
  if (sameShape(shape, oracle.played)) {
    oracle.pendingMs = undefined;
  } else {
    oracle.pendingMs = oracle.pendingMs ?? boundaryAfter(oracle, nowMs);
    expectNow = oracle.pendingMs <= nowMs;
  }
  const before = test.times.length;
  test.apply(medium(shape.volume, shape.mediumS));
  if (test.times.length - before !== (expectNow ? 1 : 0)) {
    oracle.problems.push(`${label}: ${String(test.times.length - before)} passes at once`);
  }
  if (expectNow) {
    oracle.pendingMs = nowMs;
  }
  checkPlays(oracle, test, label);
}

/** Runs random requests and timer delays from a seed; returns what went against the specification. */
function simulate(rng: Rng): string[] {
  const skew = (): number => rng.float(-3, MAX_LATE_MS);
  const test = rig(skew);
  const first = SHAPES[0] ?? { volume: 2, mediumS: 20 };
  const oracle: Oracle = {
    played: first,
    latest: first,
    anchorMs: 0,
    passMs: 21_000,
    pendingMs: undefined,
    seen: 0,
    problems: [],
  };
  test.apply(medium(first.volume, first.mediumS));
  checkPlays({ ...oracle, pendingMs: 0 }, test, "start");
  oracle.seen = 1;
  for (let step = 0; step < 400; step += 1) {
    const label = `step ${String(step)}`;
    test.clock.advanceBy(rng.next() < 0.5 ? rng.float(0, 60) : rng.float(0, 9000));
    checkPlays(oracle, test, label);
    if (oracle.pendingMs !== undefined && test.clock.now() > oracle.pendingMs + MAX_LATE_MS + 1) {
      oracle.problems.push(`${label}: the pass of ${String(oracle.pendingMs)} never played`);
    }
    if (rng.next() < 0.8) {
      applyAndCheck(oracle, test, SHAPES[rng.int(0, SHAPES.length - 1)] ?? first, label);
    }
  }
  return oracle.problems;
}

describe("MonitorD3 alarm tone engine: random requests and timer delays", () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])(
    "D3-ALM-126 D3-ALM-151 D3-SND-011 seed %s: every change plays at the first pass start at or after it, no pass plays twice or is skipped, with timers from 3 ms early to 40 ms late",
    (seed) => {
      expect(simulate(createSeededRng(seed))).toEqual([]);
    },
  );
});
