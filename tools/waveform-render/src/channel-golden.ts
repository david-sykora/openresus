import { z } from "zod";

import {
  CapnogramSampleInputSchema,
  PlethSampleInputSchema,
  sampleCapnogram,
  samplePleth,
} from "@openresus/waveforms";

import { capnogramCases, plethCases } from "./channel-cases.js";
import { ORPHAN_GOLDEN_HINT, folderExtraProblems } from "./folder-extras.js";

import type { ChannelCase } from "./channel-cases.js";
import type { SystemAccess } from "./system.js";

/** Decimals of a stored sample: the rounding stays far below every tolerance. */
const SAMPLE_DECIMALS = 1e6;

/** A channel of the review: where its golden files live, how large a difference counts, and its cases. */
interface ChannelSpec<TInput> {
  readonly channel: string;
  readonly directory: string;
  /** Largest difference of a sample from its golden value that still counts as unchanged. */
  readonly tolerance: number;
  readonly inputSchema: z.ZodType<TInput>;
  readonly sample: (input: TInput) => Float32Array;
  readonly cases: () => readonly ChannelCase<TInput>[];
}

/** What the commands do with the golden files of one channel. */
export interface ChannelGolden {
  /** Name of the channel, for messages. */
  readonly channel: string;
  /** Plans the golden files: repository-relative path to JSON text before formatting. */
  readonly planFiles: () => ReadonlyMap<string, string>;
  /** Checks the golden files against the generator and reports files no case writes; one line per problem. */
  readonly findProblems: (system: SystemAccess) => readonly string[];
}

/** Tolerances of the two channels: pleth in percent, capnogram in mmHg. */
export const PLETH_GOLDEN_TOLERANCE = 1e-5;
export const CAPNOGRAM_GOLDEN_TOLERANCE = 1e-4;

function pathIn<TInput>(spec: ChannelSpec<TInput>, name: string): string {
  return `${spec.directory}/${name}.json`;
}

function caseProblems<TInput>(
  spec: ChannelSpec<TInput>,
  system: SystemAccess,
  entry: ChannelCase<TInput>,
): readonly string[] {
  const fileSchema = z.strictObject({
    name: z.string(),
    input: spec.inputSchema,
    samples: z.array(z.number()),
  });
  const path = pathIn(spec, entry.name);
  const text = system.readTextFile(path);
  if (text === undefined) {
    return [`${path}: missing; run \`pnpm waveforms:golden\``];
  }
  const parsed = fileSchema.safeParse(JSON.parse(text));
  if (!parsed.success) {
    return [`${path}: not a golden file; run \`pnpm waveforms:golden\``];
  }
  // Both sides go through the schema, so the key order of the file does not matter.
  if (JSON.stringify(parsed.data.input) !== JSON.stringify(spec.inputSchema.parse(entry.input))) {
    return [`${path}: describes another case than the generator's; run \`pnpm waveforms:golden\``];
  }
  const expected = spec.sample(entry.input);
  const worst = Array.from(expected).reduce(
    (largest, value, index) =>
      Math.max(largest, Math.abs(value - (parsed.data.samples.at(index) ?? Infinity))),
    parsed.data.samples.length === expected.length ? 0 : Infinity,
  );
  return worst > spec.tolerance
    ? [
        `${path}: differs from the generator by ${worst.toExponential(2)}; run \`pnpm waveforms:golden\``,
      ]
    : [];
}

function createChannelGolden<TInput>(spec: ChannelSpec<TInput>): ChannelGolden {
  return {
    channel: spec.channel,
    planFiles: (): ReadonlyMap<string, string> =>
      new Map(
        spec.cases().map((entry) => [
          pathIn(spec, entry.name),
          JSON.stringify({
            name: entry.name,
            input: entry.input,
            samples: Array.from(
              spec.sample(entry.input),
              (value) => Math.round(value * SAMPLE_DECIMALS) / SAMPLE_DECIMALS,
            ),
          }),
        ]),
      ),
    findProblems: (system): readonly string[] => [
      ...spec.cases().flatMap((entry) => caseProblems(spec, system, entry)),
      ...folderExtraProblems(
        system,
        spec.directory,
        spec.cases().map((entry) => pathIn(spec, entry.name)),
        ORPHAN_GOLDEN_HINT,
      ),
    ],
  };
}

/** The golden files of the channels: pleth and capnogram. */
export function channelGoldens(): readonly ChannelGolden[] {
  return [
    createChannelGolden({
      channel: "pleth",
      directory: "packages/waveforms/src/pleth/golden",
      tolerance: PLETH_GOLDEN_TOLERANCE,
      inputSchema: PlethSampleInputSchema,
      sample: samplePleth,
      cases: plethCases,
    }),
    createChannelGolden({
      channel: "capnogram",
      directory: "packages/waveforms/src/capnogram/golden",
      tolerance: CAPNOGRAM_GOLDEN_TOLERANCE,
      inputSchema: CapnogramSampleInputSchema,
      sample: sampleCapnogram,
      cases: capnogramCases,
    }),
  ];
}
