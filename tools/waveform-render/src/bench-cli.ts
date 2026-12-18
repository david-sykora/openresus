import { BENCH_RUNS, BENCH_TARGET_MS, BENCH_TARGET_RHYTHM, runBenchmark } from "./bench.js";

import type { CliInput, ExitCode } from "./cli.js";

function runBench(input: CliInput, now: () => number): ExitCode {
  input.writeOut(
    `waveform-render: bench, median of ${String(BENCH_RUNS)} runs of sampleEcgLeads, 12 leads x 10 s at 500 Hz`,
  );
  for (const result of runBenchmark(BENCH_RUNS, now)) {
    const target =
      result.rhythmId === BENCH_TARGET_RHYTHM
        ? ` (target below ${String(BENCH_TARGET_MS)} ms: ${result.medianMs < BENCH_TARGET_MS ? "met" : "missed"})`
        : "";
    input.writeOut(`waveform-render: ${result.rhythmId} ${result.medianMs.toFixed(1)} ms${target}`);
  }
  return 0;
}

/**
 * Runs the command `bench` (heart vector work): it prints the time of `sampleEcgLeads`
 * for 12 leads of every catalogue rhythm.
 *
 * @param input - Arguments and injected access.
 * @param now - Clock in milliseconds for `bench`; the system's high resolution clock when omitted.
 * @returns The exit code, or `undefined` when the command is not `bench`.
 */
export function runBenchCli(
  input: CliInput,
  now: () => number = () => performance.now(),
): ExitCode | undefined {
  const [command, ...extra] = input.args;
  if (command !== "bench") {
    return undefined;
  }
  if (extra.length > 0) {
    input.writeOut("waveform-render: Usage: waveform-render bench");
    return 2;
  }
  return runBench(input, now);
}
