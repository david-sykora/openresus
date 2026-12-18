import { LOCALES_DIR, REFERENCE_LOCALE } from "./load.js";

import type { LoadedCatalogues } from "./load.js";
import type { Problem } from "./problem.js";
import type { SystemAccess } from "./system.js";

/** A start of keys that the code completes at runtime, so the whole key is in no source file. */
export interface DynamicKeyPrefix {
  /** The start of the keys, ending with a dot, for example `physiology.rhythm.`. */
  readonly prefix: string;
  /** Where the code builds the rest of the key and from what; shown to the reviewer of the list. */
  readonly reason: string;
}

/** Where the check looks for keys and which keys the code builds at runtime. */
export interface KeyUsagePlan {
  /** Repository-relative path of the file that holds the plan; problems of the plan name it. */
  readonly planFile: string;
  /** Repository-relative folders whose source files are searched, recursively. */
  readonly sourceDirectories: readonly string[];
  /** Every key below one of these prefixes counts as read. */
  readonly dynamicPrefixes: readonly DynamicKeyPrefix[];
}

/** What the check of the key usage compares. */
export interface KeyUsageInput {
  readonly loaded: LoadedCatalogues;
  readonly plan: KeyUsagePlan;
  readonly system: SystemAccess;
}

/** Code and data files that can name a key: TypeScript, and YAML data such as the rhythm presets. */
const SOURCE_FILE = /\.(?:ts|tsx|yaml|yml)$/u;
/** A unit test may name a key that the app never reads; it does not count as a reader. */
const TEST_FILE = /\.test\.tsx?$/u;
/** The generated files of the catalogue package list every key; they read none. */
const GENERATED_CATALOGUE_FILE = /^packages\/i18n\/src\/[^/]+\.generated\.ts$/u;
/** Installed packages and build output are not the repository's sources. */
const SKIPPED_FOLDERS: ReadonlySet<string> = new Set(["node_modules", "dist"]);
/** A run of letters, digits, `_` and dots: a key as source writes it, maybe with dots around it. */
const NAME_RUN = /[\w.]+/gu;

/** The run without the dots at its ends, for example `common.app` from `.common.app.`. */
function trimDots(run: string): string {
  let start = 0;
  let end = run.length;
  while (start < end && run.charAt(start) === ".") {
    start += 1;
  }
  while (end > start && run.charAt(end - 1) === ".") {
    end -= 1;
  }
  return run.slice(start, end);
}

/**
 * Whether a repository-relative path is a source file that can read a key: TypeScript or
 * YAML outside the tests, the catalogues, the generated catalogue files and installed packages.
 */
export function isKeySource(path: string): boolean {
  if (path.split("/").some((segment) => SKIPPED_FOLDERS.has(segment))) {
    return false;
  }
  if (path.startsWith(`${LOCALES_DIR}/`) || GENERATED_CATALOGUE_FILE.test(path)) {
    return false;
  }
  return SOURCE_FILE.test(path) && !TEST_FILE.test(path);
}

/** Every dotted name in the source files of the plan: the keys that some file names in full. */
function namedKeys(plan: KeyUsagePlan, system: SystemAccess): ReadonlySet<string> {
  const names = new Set<string>();
  for (const directory of plan.sourceDirectories) {
    for (const path of system.listFiles(directory).filter(isKeySource)) {
      for (const run of system.readTextFile(path)?.match(NAME_RUN) ?? []) {
        const name = trimDots(run);
        if (name.includes(".")) {
          names.add(name);
        }
      }
    }
  }
  return names;
}

function planProblems(plan: KeyUsagePlan, keys: readonly string[]): readonly Problem[] {
  return plan.dynamicPrefixes.flatMap((entry): readonly Problem[] => {
    if (!entry.prefix.endsWith(".") || entry.reason.trim() === "") {
      return [
        {
          path: plan.planFile,
          message: `dynamic prefix "${entry.prefix}" needs a trailing dot and a reason`,
        },
      ];
    }
    return keys.some((key) => key.startsWith(entry.prefix))
      ? []
      : [
          {
            path: plan.planFile,
            message: `dynamic prefix "${entry.prefix}" matches no catalogue key; remove it`,
          },
        ];
  });
}

/**
 * Reports the keys of the reference catalogue that no source file reads: a key is read when
 * a source file names it in full or when it lies below a dynamic prefix of the plan. Also reports a
 * prefix of the plan without a reason, without a trailing dot, or that matches no key.
 */
export function checkKeyUsage(input: KeyUsageInput): readonly Problem[] {
  const reference = input.loaded.locales.get(REFERENCE_LOCALE);
  if (reference === undefined) {
    // The catalogue check reports the missing reference locale.
    return [];
  }
  const entries = [...reference.entries.values()];
  const named = namedKeys(input.plan, input.system);
  const prefixes = input.plan.dynamicPrefixes.map((entry) => entry.prefix);
  const unread = entries
    .filter((entry) => !named.has(entry.key))
    .filter((entry) => !prefixes.some((prefix) => entry.key.startsWith(prefix)))
    .map((entry) => ({
      path: entry.path,
      message: `${entry.key}: no source file reads this key; delete it, or list the prefix the code builds in ${input.plan.planFile}`,
    }));
  return [
    ...unread,
    ...planProblems(
      input.plan,
      entries.map((entry) => entry.key),
    ),
  ];
}
