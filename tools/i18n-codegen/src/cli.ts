import { checkCatalogues } from "./check.js";
import { checkEntryPlan } from "./entry-plan.js";
import { I18nCodegenError } from "./errors.js";
import { CATALOGUES_FILE, generateCataloguesSource } from "./generate-catalogues.js";
import { ENTRY_FILE, generateEntrySource } from "./generate-entry.js";
import { KEYS_FILE, generateKeysSource } from "./generate.js";
import { checkKeyUsage } from "./key-usage.js";
import { REFERENCE_LOCALE, loadCatalogues } from "./load.js";
import { compareProblems, formatProblem } from "./problem.js";

import type { MergedCatalogue } from "./catalogue.js";
import type { EntryPlan } from "./entry-plan.js";
import type { SourceFormatter } from "./generate.js";
import type { KeyUsagePlan } from "./key-usage.js";
import type { Problem } from "./problem.js";
import type { SystemAccess } from "./system.js";

/** Process exit codes: 0 = done or clean, 1 = problems found, 2 = usage or configuration error. */
export type ExitCode = 0 | 1 | 2;

/** Inputs of one run of the command. */
export interface CliInput {
  readonly args: readonly string[];
  readonly system: SystemAccess;
  /** What the first page of the web app needs from the catalogues. */
  readonly entryPlan: EntryPlan;
  /**
   * Where `check` looks for the source files that read the keys; `undefined` leaves out the
   * check of unread keys, for a repository without sources.
   */
  readonly keyUsage: KeyUsagePlan | undefined;
  /** Formats generated TypeScript source with the repository's Prettier options. */
  readonly format: SourceFormatter;
  readonly writeOut: (line: string) => void;
}

const USAGE = "Usage: i18n-codegen gen|check";

function printProblems(input: CliInput, problems: readonly Problem[]): void {
  for (const problem of [...problems].sort(compareProblems)) {
    input.writeOut(formatProblem(problem));
  }
  input.writeOut(`i18n-codegen: ${String(problems.length)} problem(s)`);
}

function referenceProblems(reference: MergedCatalogue | undefined): readonly Problem[] {
  return reference === undefined
    ? [{ path: KEYS_FILE, message: `no "${REFERENCE_LOCALE}" catalogue files to generate from` }]
    : reference.problems;
}

async function runGenerate(input: CliInput): Promise<ExitCode> {
  const loaded = loadCatalogues(input.system);
  const reference = loaded.locales.get(REFERENCE_LOCALE);
  const problems = [
    ...loaded.problems,
    ...referenceProblems(reference),
    ...checkEntryPlan(loaded, input.entryPlan),
  ];
  if (reference === undefined || problems.length > 0) {
    printProblems(input, problems);
    return 1;
  }
  input.system.writeTextFile(KEYS_FILE, await generateKeysSource(reference.entries, input.format));
  input.writeOut(`i18n-codegen: wrote ${KEYS_FILE} (${String(reference.entries.size)} key(s))`);
  input.system.writeTextFile(
    CATALOGUES_FILE,
    await generateCataloguesSource(loaded.files, input.format),
  );
  input.writeOut(
    `i18n-codegen: wrote ${CATALOGUES_FILE} (${String(loaded.files.length)} file(s) in ${String(loaded.locales.size)} locale(s))`,
  );
  input.system.writeTextFile(
    ENTRY_FILE,
    await generateEntrySource(loaded, input.entryPlan, input.format),
  );
  input.writeOut(`i18n-codegen: wrote ${ENTRY_FILE}`);
  return 0;
}

async function runCheck(input: CliInput): Promise<ExitCode> {
  const loaded = loadCatalogues(input.system);
  const reference = loaded.locales.get(REFERENCE_LOCALE);
  const expectedKeysSource =
    reference?.problems.length === 0
      ? await generateKeysSource(reference.entries, input.format)
      : undefined;
  const catalogueProblems = checkCatalogues({
    loaded,
    generated: [
      {
        path: KEYS_FILE,
        expected: expectedKeysSource,
        actual: input.system.readTextFile(KEYS_FILE),
      },
      {
        path: CATALOGUES_FILE,
        expected: await generateCataloguesSource(loaded.files, input.format),
        actual: input.system.readTextFile(CATALOGUES_FILE),
      },
      {
        path: ENTRY_FILE,
        expected: await generateEntrySource(loaded, input.entryPlan, input.format),
        actual: input.system.readTextFile(ENTRY_FILE),
      },
    ],
  });
  const problems = [
    ...catalogueProblems,
    ...checkEntryPlan(loaded, input.entryPlan),
    ...(input.keyUsage === undefined
      ? []
      : checkKeyUsage({ loaded, plan: input.keyUsage, system: input.system })),
  ];
  if (problems.length > 0) {
    printProblems(input, problems);
    return 1;
  }
  input.writeOut(
    `i18n-codegen: clean (${String(loaded.locales.size)} locale(s), ${String(reference?.entries.size ?? 0)} key(s))`,
  );
  return 0;
}

/**
 * Runs `gen` (writes the generated keys file from the English catalogue) or
 * `check` (fails when catalogues are incomplete or out of sync, the
 * generated file is stale, or a key is read by no source file) and returns
 * the process exit code.
 */
export async function runCli(input: CliInput): Promise<ExitCode> {
  try {
    const [command, ...extra] = input.args;
    if (extra.length > 0 || (command !== "gen" && command !== "check")) {
      throw new I18nCodegenError(USAGE);
    }
    return command === "gen" ? await runGenerate(input) : await runCheck(input);
  } catch (error: unknown) {
    // Usage and configuration problems are reported as a readable message with
    // exit code 2; anything else is a defect in the tool and is rethrown.
    if (error instanceof I18nCodegenError) {
      input.writeOut(`i18n-codegen: ${error.message}`);
      return 2;
    }
    throw error;
  }
}
