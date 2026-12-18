import { CHANNEL_ASSET_DIRECTORY, buildChannelFigures } from "./channel-figures.js";
import { channelGoldens } from "./channel-golden.js";
import { encodePng } from "./png-encoder.js";

import type { CliInput, ExitCode } from "./cli.js";

function renderChannels(input: CliInput): ExitCode {
  for (const figure of buildChannelFigures()) {
    const path = `${CHANNEL_ASSET_DIRECTORY}/${figure.fileName}`;
    const bytes = encodePng(figure.image);
    input.system.writeFile(path, bytes);
    input.writeOut(`waveform-render: wrote ${path} (${String(bytes.length)} bytes)`);
  }
  return 0;
}

async function goldenChannels(input: CliInput): Promise<ExitCode> {
  for (const golden of channelGoldens()) {
    for (const [path, json] of golden.planFiles()) {
      input.system.writeFile(path, await input.format(json));
      input.writeOut(`waveform-render: wrote ${path}`);
    }
  }
  return 0;
}

function checkChannels(input: CliInput): ExitCode {
  const problems = channelGoldens().flatMap((golden) => golden.findProblems(input.system));
  for (const problem of problems) {
    input.writeOut(`waveform-render: ${problem}`);
  }
  if (problems.length > 0) {
    input.writeOut(`waveform-render: ${String(problems.length)} channel problem(s)`);
    return 1;
  }
  input.writeOut("waveform-render: channel golden files are current");
  return 0;
}

/**
 * Runs the same three commands as `runCli` for the pleth and capnogram
 * channels: `render` (writes their PNG strips), `golden` (writes
 * their golden files) and `golden-check` (fails when a golden file is missing
 * or no longer matches the generator).
 *
 * @param input - Arguments and injected access.
 * @returns The exit code; 2 for a command it does not know.
 */
export async function runChannelsCli(input: CliInput): Promise<ExitCode> {
  const [command, ...extra] = input.args;
  if (extra.length > 0) {
    return 2;
  }
  if (command === "render") {
    return renderChannels(input);
  }
  if (command === "golden") {
    return goldenChannels(input);
  }
  return command === "golden-check" ? checkChannels(input) : 2;
}
