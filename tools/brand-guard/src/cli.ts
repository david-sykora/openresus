import { DENYLIST_ENV_VAR, DENYLIST_FILE_NAME, loadDenylist } from "./denylist.js";
import { BrandGuardConfigError, BrandGuardUsageError } from "./errors.js";
import { createTermMatcher } from "./matcher.js";
import { scanCommitMessage, scanFiles } from "./scan.js";

import type { ScanReport, UnreadableFile, Violation } from "./scan.js";
import type { SystemAccess } from "./system.js";

/** Supported modes of the brand guard command. */
export type BrandGuardMode = "files" | "staged" | "commit-msg";

/** Environment variables read by the brand guard. */
export interface BrandGuardEnv {
  readonly BRANDGUARD_DENYLIST?: string | undefined;
  /** Set by CI services; with it a missing denylist is an error instead of a warning. */
  readonly CI?: string | undefined;
  /**
   * `true` when the CI run is for a pull request from a fork (the workflow sets it). Such a run
   * cannot reach the private denylist, so it passes with a notice.
   */
  readonly BRANDGUARD_FORK_PULL_REQUEST?: string | undefined;
}

/** Inputs of one brand guard run. */
export interface CliInput {
  readonly args: readonly string[];
  readonly env: BrandGuardEnv;
  readonly system: SystemAccess;
  readonly writeOut: (line: string) => void;
}

/** Process exit codes of the brand guard. */
export type ExitCode = 0 | 1 | 2;

const USAGE = "Usage: brand-guard <files | staged | commit-msg <message-file>>";
const CI_OFF_VALUES = new Set(["", "0", "false"]);

/** Printed outside CI when no denylist is configured; the run then passes without checking. */
export const MISSING_DENYLIST_WARNING =
  `warning: no denylist (${DENYLIST_ENV_VAR} or ${DENYLIST_FILE_NAME}), so nothing was checked. ` +
  "The maintainer runs the full check with the private denylist before a change is merged.";

/**
 * Printed in CI for a pull request from a fork, which cannot reach the private denylist: the run
 * passes without checking, the maintainer runs the full check before merging.
 */
export const FORK_PULL_REQUEST_NOTICE =
  "notice: this run is for a pull request from a fork, which cannot reach the private denylist, " +
  "so nothing was checked. The maintainer runs the full brand guard before merging, and CI " +
  "enforces it on every push to main.";

const MISSING_DENYLIST_IN_CI =
  `No denylist found. In CI the secret ${DENYLIST_ENV_VAR} must be set; the brand guard ` +
  "never passes without terms there.";

function parseMode(value: string | undefined): BrandGuardMode {
  if (value === "files" || value === "staged" || value === "commit-msg") {
    return value;
  }
  throw new BrandGuardUsageError(USAGE);
}

/** True if the environment says the run is in CI (`CI` set to anything but empty, 0 or false). */
export function isCi(env: BrandGuardEnv): boolean {
  return env.CI !== undefined && !CI_OFF_VALUES.has(env.CI.trim().toLowerCase());
}

/** True if the workflow marked the run as a pull request from a fork (`true`, any case). */
export function isForkPullRequest(env: BrandGuardEnv): boolean {
  return env.BRANDGUARD_FORK_PULL_REQUEST?.trim().toLowerCase() === "true";
}

/** File and line only: the log of a run may be public, so nothing about the term is printed. */
function formatViolation(violation: Violation): string {
  return `${violation.source}:${String(violation.line)} [${violation.location}] holds a name of the denylist`;
}

function formatUnreadable(file: UnreadableFile): string {
  return `${file.source} [metadata] cannot be checked: ${file.reason}`;
}

function collectFindings(
  mode: BrandGuardMode,
  args: readonly string[],
  terms: readonly string[],
  system: SystemAccess,
): ScanReport {
  const matcher = createTermMatcher(terms);
  const ignored = new Set([DENYLIST_FILE_NAME]);
  switch (mode) {
    case "files":
      return scanFiles(
        system.listRepositoryFiles().filter((path) => !ignored.has(path)),
        matcher,
        { readFile: system.readWorkingFile },
      );
    case "staged":
      return scanFiles(
        system.listStagedFiles().filter((path) => !ignored.has(path)),
        matcher,
        { readFile: system.readStagedFile },
      );
    case "commit-msg": {
      const messageFile = args[1];
      const message = messageFile === undefined ? undefined : system.readTextFile(messageFile);
      if (message === undefined) {
        throw new BrandGuardUsageError(USAGE);
      }
      return { violations: scanCommitMessage(message, matcher), unreadable: [] };
    }
  }
}

function report(findings: ScanReport, writeOut: (line: string) => void): ExitCode {
  findings.violations.forEach((violation) => {
    writeOut(formatViolation(violation));
  });
  findings.unreadable.forEach((file) => {
    writeOut(formatUnreadable(file));
  });
  if (findings.violations.length > 0 || findings.unreadable.length > 0) {
    writeOut(
      `brand-guard: ${String(findings.violations.length)} violation(s), ` +
        `${String(findings.unreadable.length)} file(s) that cannot be checked. ` +
        "Use the glossary in docs/standards/naming-and-legal.md.",
    );
    return 1;
  }
  writeOut("brand-guard: clean");
  return 0;
}

/**
 * Runs the brand guard and returns the process exit code: 0 = clean (or no denylist outside CI,
 * a warning, or no denylist in a CI run for a pull request from a fork, a notice), 1 =
 * violations or files that cannot be checked, 2 = configuration or usage error.
 */
export function runCli(input: CliInput): ExitCode {
  try {
    const mode = parseMode(input.args[0]);
    const terms = loadDenylist({
      envValue: input.env.BRANDGUARD_DENYLIST,
      readLocalFile: () => input.system.readTextFile(DENYLIST_FILE_NAME),
    });
    if (terms.length === 0) {
      if (isCi(input.env)) {
        if (isForkPullRequest(input.env)) {
          input.writeOut(`brand-guard: ${FORK_PULL_REQUEST_NOTICE}`);
          return 0;
        }
        throw new BrandGuardConfigError(MISSING_DENYLIST_IN_CI);
      }
      input.writeOut(`brand-guard: ${MISSING_DENYLIST_WARNING}`);
      return 0;
    }
    return report(collectFindings(mode, input.args, terms, input.system), input.writeOut);
  } catch (error: unknown) {
    // Configuration and usage problems are reported, not crashed on, so that
    // hooks show a readable message. Anything else is unexpected and rethrown.
    if (error instanceof Error && error.name.startsWith("BrandGuard")) {
      input.writeOut(`brand-guard: ${error.message}`);
      return 2;
    }
    throw error;
  }
}
