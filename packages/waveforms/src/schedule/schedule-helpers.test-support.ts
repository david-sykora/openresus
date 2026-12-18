import { WaveformError } from "../waveform-error.js";
import { createBeatSchedule } from "./create-beat-schedule.js";
import { BEAT_FIXTURES, rhythmOf } from "./fixtures.test-support.js";

import type { BeatEvent } from "./beat-event.js";
import type { RhythmFixture } from "./fixtures.test-support.js";

/**
 * Helpers shared by the schedule tests. Not exported from the package entry.
 */

/**
 * Finds a beat-based fixture by name.
 *
 * @param name - Name of the fixture.
 * @throws {Error} When there is no fixture of that name (a mistake in a test).
 */
export function fixtureNamed(name: string): RhythmFixture {
  const fixture = BEAT_FIXTURES.find((candidate) => candidate.name === name);
  if (fixture === undefined) {
    throw new Error(`No fixture named '${name}'`);
  }
  return fixture;
}

/**
 * The events of a fixture in a window, with the fixture seed and start 0.
 *
 * @param fixture - The rhythm.
 * @param fromMs - Start of the window.
 * @param toMs - End of the window.
 */
export function eventsOf(
  fixture: RhythmFixture,
  fromMs: number,
  toMs: number,
): readonly BeatEvent[] {
  return createBeatSchedule(rhythmOf(fixture)).beatsBetween(fromMs, toMs);
}

/** The times of the QRS complexes among the events (events without a QRS are skipped). */
export function qrsTimes(events: readonly BeatEvent[]): readonly number[] {
  return events.filter((event) => event.qrsMs > 0).map((event) => event.at);
}

/** The distances between neighbouring times. */
export function gapsOf(times: readonly number[]): readonly number[] {
  return times.slice(1).map((time, index) => time - (times.at(index) ?? 0));
}

/** The mean of the values. */
export function meanOf(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** The standard deviation of the values relative to their mean. */
export function relativeSd(values: readonly number[]): number {
  const mean = meanOf(values);
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance) / mean;
}

/**
 * Runs an action that is expected to fail with a {@link WaveformError}.
 *
 * @param action - The action.
 * @returns The code of the error, or `undefined` when the action succeeded.
 */
export function codeOf(action: () => unknown): string | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test asks for the code of the expected failure; anything else is a bug and is rethrown.
    if (error instanceof WaveformError) {
      return error.code;
    }
    throw error;
  }
  return undefined;
}
