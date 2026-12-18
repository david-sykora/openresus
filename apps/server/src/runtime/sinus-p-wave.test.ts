import { describe, expect, it } from "vitest";

import { createBeatSchedule, sampleEcg } from "@openresus/waveforms";
import type { BeatEvent } from "@openresus/waveforms";

import { command, createRuntimeFixture, tickFor } from "./fixtures.test-support.js";
import { TICK_INTERVAL_MS } from "./patient-session-runtime.js";

const SAMPLE_RATE_HZ = 1000;
const WINDOW_MS = 10_000;
/** The first second is left out: the trace of a new rhythm starts there. */
const SETTLE_MS = 1000;
/**
 * How far the signal rises again between the T wave and the QRS, at least, for a P peak of its own.
 * The shortest beats at 180 bpm rise about 0.011 mV; with a fixed PR of 160 ms the rise is 0 from
 * about 150 bpm.
 */
const MIN_RISE_MV = 0.01;
const RATES_BPM = [101, 110, 120, 130, 140, 150, 160, 170, 180];

interface PSeparation {
  /** How far the signal rises again after the dip that follows the T wave, in mV. */
  readonly riseMv: number;
  /** Sample index of the top of that rise. */
  readonly peakAt: number;
}

function highestIndex(samples: Float32Array, from: number, to: number): number {
  let best = from;
  for (let index = from; index < to; index += 1) {
    if ((samples.at(index) ?? -Infinity) > (samples.at(best) ?? -Infinity)) {
      best = index;
    }
  }
  return best;
}

/**
 * Looks for the P wave between the T wave of the beat before and the QRS: the highest point of the
 * T wave, then the largest rise of the signal above the lowest point after it, before the QRS.
 */
function separation(
  samples: Float32Array,
  t0Ms: number,
  previous: BeatEvent,
  beat: BeatEvent,
): PSeparation {
  const pStart = (beat.pWaveAt ?? beat.at) - t0Ms;
  const qrsStart = beat.at - t0Ms;
  const tPeak = highestIndex(samples, previous.at + previous.qrsMs - t0Ms, pStart);
  let lowest = samples.at(tPeak) ?? 0;
  let riseMv = 0;
  let peakAt = tPeak;
  for (let index = tPeak; index < qrsStart; index += 1) {
    const value = samples.at(index) ?? 0;
    lowest = Math.min(lowest, value);
    if (value - lowest > riseMv) {
      riseMv = value - lowest;
      peakAt = index;
    }
  }
  return { riseMv, peakAt };
}

describe("P wave of a fast sinus rhythm in lead II", () => {
  it.each(RATES_BPM)(
    "OQ-392 keeps a P peak of its own, apart from the T wave before it, at %i bpm",
    (rateBpm) => {
      const fixture = createRuntimeFixture();
      const result = fixture.runtime.handleInstructorCommand(
        command({ type: "setRhythm", rhythmId: "sinus-tachycardia", rateBpm }),
      );
      expect(result).toEqual({ ok: true });
      tickFor(fixture, TICK_INTERVAL_MS);
      const rhythm = fixture.runtime.snapshot().rhythm;
      const t0Ms = rhythm.startedAtMs;
      const samples = sampleEcg({
        rhythm,
        lead: "II",
        t0Ms,
        count: (WINDOW_MS * SAMPLE_RATE_HZ) / 1000,
        sampleRateHz: SAMPLE_RATE_HZ,
      });
      const beats = createBeatSchedule(rhythm)
        .beatsBetween(t0Ms, t0Ms + WINDOW_MS)
        .filter((beat) => beat.pWaveAt !== undefined);
      expect(beats.length).toBeGreaterThan(10);
      for (const [index, beat] of beats.entries()) {
        const previous = beats[index - 1];
        if (previous === undefined || previous.at < t0Ms + SETTLE_MS) {
          continue;
        }
        const found = separation(samples, t0Ms, previous, beat);
        const pStart = (beat.pWaveAt ?? beat.at) - t0Ms;
        expect(found.riseMv, `beat at ${String(beat.at)}`).toBeGreaterThan(MIN_RISE_MV);
        expect(found.peakAt, `beat at ${String(beat.at)}`).toBeGreaterThan(pStart);
      }
    },
  );
});
