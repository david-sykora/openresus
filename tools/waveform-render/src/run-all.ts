import { runBenchCli } from "./bench-cli.js";
import { runChannelsCli } from "./channels-cli.js";
import { runCli } from "./cli.js";
import { runFiguresCli } from "./figures-cli.js";
import { runTwelveLeadCli } from "./twelve-lead-cli.js";

import type { CliInput, ExitCode } from "./cli.js";

/**
 * Runs a command that one runner handles alone (`bench`, `twelve-lead`, `figures`), or else a
 * command for the ECG (`runCli`) and then for the other channels (`runChannelsCli`). A usage
 * error stops after the first, which has printed the usage; otherwise the result is the worst of
 * the two.
 *
 * @param input - Arguments and injected access.
 * @returns The exit code.
 */
export async function runAll(input: CliInput): Promise<ExitCode> {
  const single = runBenchCli(input) ?? runTwelveLeadCli(input) ?? runFiguresCli(input);
  if (single !== undefined) {
    return single;
  }
  const ecg = await runCli(input);
  if (ecg === 2) {
    return ecg;
  }
  const channels = await runChannelsCli(input);
  return Math.max(ecg, channels) === 1 ? 1 : 0;
}
