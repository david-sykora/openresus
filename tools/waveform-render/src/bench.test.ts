import { describe, expect, it } from "vitest";

import { ECG_LEADS } from "@openresus/waveforms";

import { runBenchCli } from "./bench-cli.js";
import {
  BENCH_RUNS,
  BENCH_TARGET_MS,
  BENCH_TARGET_RHYTHM,
  drawBenchWindow,
  measureMedianMs,
  medianOf,
  runBenchmark,
} from "./bench.js";
import { createMemorySystem } from "./memory-system.test-support.js";
import { catalogueRhythms, rhythmById } from "./rhythms.js";
import { runAll } from "./run-all.js";

/** Time allowed to draw all rhythms; drawing takes seconds, more under coverage. */
const SLOW_TEST_MS = 120_000;

/** Timed runs of the ratio test (after one warm-up). */
const RATIO_RUNS = 5;

/** The most 12 leads may cost compared with one lead. */
const MAX_LEAD_RATIO = 4;

/** A clock that advances by a fixed step at every reading. */
function steppingClock(stepMs: number): () => number {
  let time = 0;
  return () => {
    time += stepMs;
    return time;
  };
}

describe("bench helpers", () => {
  it("takes the middle value of an odd count and the mean of the middle two of an even count", () => {
    expect(medianOf([5, 1, 3])).toBe(3);
    expect(medianOf([4, 1, 3, 2])).toBe(2.5);
    expect(medianOf([7])).toBe(7);
  });

  it("refuses the median of no numbers", () => {
    expect(() => medianOf([])).toThrow(Error);
  });

  it("times a function with one warm-up run and the given number of timed runs", () => {
    let calls = 0;

    const median = measureMedianMs(
      () => {
        calls += 1;
      },
      5,
      steppingClock(3),
    );

    expect(calls).toBe(6);
    expect(median).toBe(3);
  });

  it("gives the median and not the mean of the timed runs", () => {
    // Seven timed runs of 1, 1, 100, 2, 3, 2 and 1 ms: the median is 2, the mean 15.7.
    const readings = [0, 1, 10, 11, 20, 120, 130, 132, 140, 143, 150, 152, 160, 161];
    let index = 0;

    const median = measureMedianMs(
      () => undefined,
      7,
      () => readings.at(index++) ?? 0,
    );

    expect(median).toBe(2);
  });
});

describe("bench command", () => {
  it(
    "prints one line per catalogue rhythm and the target for atrial fibrillation",
    () => {
      const output: string[] = [];
      const system = createMemorySystem({});

      const code = runBenchCli(
        {
          args: ["bench"],
          system,
          format: (source) => Promise.resolve(source),
          writeOut: (line) => {
            output.push(line);
          },
        },
        steppingClock(5),
      );

      expect(code).toBe(0);
      expect(system.files.size).toBe(0);
      expect(output).toHaveLength(catalogueRhythms().length + 1);
      expect(output.at(0)).toContain(`median of ${String(BENCH_RUNS)} runs`);
      const af = output.find((line) => line.includes(` ${BENCH_TARGET_RHYTHM} `));
      expect(af).toMatch(/\d+\.\d ms \(target below 120 ms: (met|missed)\)$/);
      expect(output.filter((line) => line.includes("target below"))).toHaveLength(1);
    },
    SLOW_TEST_MS,
  );

  it("runs the benchmark for every catalogue rhythm with the clock it is given", () => {
    const results = runBenchmark(1, steppingClock(5));

    expect(results.map((result) => result.rhythmId)).toEqual(
      catalogueRhythms().map((rhythm) => rhythm.id),
    );
    expect(results.every((result) => result.medianMs === 5)).toBe(true);
    expect(BENCH_TARGET_MS).toBe(120);
  });

  it("refuses extra arguments and writes nothing", async () => {
    const output: string[] = [];

    const code = await runAll({
      args: ["bench", "fast"],
      system: createMemorySystem({}),
      format: (source) => Promise.resolve(source),
      writeOut: (line) => {
        output.push(line);
      },
    });

    expect(code).toBe(2);
    expect(output).toEqual(["waveform-render: Usage: waveform-render bench"]);
  });
});

describe("cost of the leads", () => {
  it(
    "draws 12 leads of atrial fibrillation (10 s at 500 Hz) in at most 4 times the time of 1 lead",
    () => {
      const rhythm = rhythmById(BENCH_TARGET_RHYTHM, 0);
      const now = (): number => performance.now();

      const oneLead = measureMedianMs(
        () => {
          drawBenchWindow(rhythm, ["II"]);
        },
        RATIO_RUNS,
        now,
      );
      const twelveLeads = measureMedianMs(
        () => {
          drawBenchWindow(rhythm, ECG_LEADS);
        },
        RATIO_RUNS,
        now,
      );

      expect(twelveLeads).toBeLessThanOrEqual(MAX_LEAD_RATIO * oneLead);
    },
    SLOW_TEST_MS,
  );
});

describe("CS-05 cost of the leads of the continuous signals", () => {
  // Real time on purpose, as in the test above: the requirement is about elapsed time (an exception to TE-03).
  it.each(["vf", "atrial-fibrillation", "atrial-flutter"])(
    "CS-05 draws 12 leads of %s (10 s at 500 Hz) in at most 4 times the time of 1 lead",
    (id) => {
      const rhythm = rhythmById(id, 0);
      const now = (): number => performance.now();

      const oneLead = measureMedianMs(
        () => {
          drawBenchWindow(rhythm, ["II"]);
        },
        RATIO_RUNS,
        now,
      );
      const twelveLeads = measureMedianMs(
        () => {
          drawBenchWindow(rhythm, ECG_LEADS);
        },
        RATIO_RUNS,
        now,
      );

      expect(twelveLeads).toBeLessThanOrEqual(MAX_LEAD_RATIO * oneLead);
    },
    SLOW_TEST_MS,
  );
});
