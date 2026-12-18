import { EcgPathologyValueSchema } from "@openresus/protocol";
import type { EcgPathologyValue } from "@openresus/protocol";

import { twelveLeadFigure } from "./figure-sets.js";
import { encodePng } from "./png-encoder.js";
import { catalogueRhythmIds } from "./rhythms.js";

import type { CliInput, ExitCode } from "./cli.js";

const USAGE =
  "Usage: waveform-render twelve-lead --out <dir> --rhythm <id> [--rhythm <id>]... [--preset <id> [--st <mm>] [--stage <id>]] (a folder inside the repository; `pnpm waveforms:figures` writes the committed sets)";

/** What the command line of `twelve-lead` asks for. */
interface TwelveLeadRequest {
  readonly out: string;
  readonly rhythms: readonly string[];
  /** The ECG pathology of every page; absent without `--preset`. */
  readonly pathology?: EcgPathologyValue;
}

/** The options that describe the pathology, as the command line gives them. */
interface PathologyOptions {
  readonly preset: string | undefined;
  readonly st: string | undefined;
  readonly stage: string | undefined;
}

function isInsideRepository(folder: string): boolean {
  return folder.length > 0 && !folder.startsWith("/") && !folder.split("/").includes("..");
}

/**
 * The pathology the options describe, validated with the schema of the `setEcgPathology` command.
 *
 * @param options - `--preset`, `--st` and `--stage`.
 * @returns The value, `null` when no option is given, `undefined` when the options are invalid
 *   (an ST value or a stage without a preset, a number that is not one, or a value the schema refuses).
 */
function pathologyOf(options: PathologyOptions): EcgPathologyValue | null | undefined {
  if (options.preset === undefined) {
    return options.st === undefined && options.stage === undefined ? null : undefined;
  }
  const result = EcgPathologyValueSchema.safeParse({
    preset: options.preset,
    stMm: options.st === undefined ? null : Number(options.st),
    stage: options.stage ?? null,
  });
  return result.success ? result.data : undefined;
}

/** The options the command knows; `--rhythm` may repeat, the others take their last value. */
const OPTION_NAMES: ReadonlySet<string> = new Set([
  "--out",
  "--rhythm",
  "--preset",
  "--st",
  "--stage",
]);

/** The values of each option of the command line, in order; `undefined` for an unknown option or a missing value. */
function optionValues(args: readonly string[]): ReadonlyMap<string, readonly string[]> | undefined {
  const values = new Map<string, string[]>();
  for (let index = 0; index < args.length; index += 2) {
    const option = args.at(index);
    const value = args.at(index + 1);
    if (option === undefined || !OPTION_NAMES.has(option)) {
      return undefined;
    }
    if (value === undefined || value.startsWith("--")) {
      return undefined;
    }
    values.set(option, [...(values.get(option) ?? []), value]);
  }
  return values;
}

function parseRequest(args: readonly string[]): TwelveLeadRequest | undefined {
  const values = optionValues(args);
  if (values === undefined) {
    return undefined;
  }
  const last = (option: string): string | undefined => values.get(option)?.at(-1);
  const rhythms = values.get("--rhythm") ?? [];
  const out = last("--out") ?? "";
  const pathology = pathologyOf({
    preset: last("--preset"),
    st: last("--st"),
    stage: last("--stage"),
  });
  return isInsideRepository(out) && rhythms.length > 0 && pathology !== undefined
    ? { out, rhythms, ...(pathology === null ? {} : { pathology }) }
    : undefined;
}

/**
 * Runs the command `twelve-lead`: it draws the 12-lead review page of every rhythm asked for
 * (`--rhythm <id>`, at least one, repeatable) into a folder inside the repository (`--out <dir>`,
 * required) as `<id>.png`, for pages outside the committed sets; `figures` writes those.
 * With `--preset <id>` (and `--st <mm>` and `--stage <id>` where the preset needs them, validated
 * as the command `setEcgPathology` is) every page shows that ECG pathology, printed after the
 * rhythm id in the header, and is written as `<id>-<preset>[-<st>][-<stage>].png`, for example `sinus-stemiProximalLad-4.5-acute.png`.
 *
 * @param input - Arguments and injected access.
 * @returns The exit code, or `undefined` when the command is not `twelve-lead`.
 */
export function runTwelveLeadCli(input: CliInput): ExitCode | undefined {
  const [command, ...rest] = input.args;
  if (command !== "twelve-lead") {
    return undefined;
  }
  const request = parseRequest(rest);
  const known = new Set(catalogueRhythmIds());
  if (request === undefined || request.rhythms.some((id) => !known.has(id))) {
    input.writeOut(`waveform-render: ${USAGE}`);
    return 2;
  }
  for (const id of request.rhythms) {
    const page = twelveLeadFigure(id, request.pathology);
    const path = `${request.out}/${page.fileName}`;
    const bytes = encodePng(page.draw());
    input.system.writeFile(path, bytes);
    input.writeOut(`waveform-render: wrote ${path} (${String(bytes.length)} bytes)`);
  }
  return 0;
}
