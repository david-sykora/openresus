import { entryPlaceholders } from "./catalogue.js";
import { LOCALES_DIR, REFERENCE_LOCALE } from "./load.js";
import { requiredPluralCategories } from "./plural.js";

import type { CatalogueEntry, MergedCatalogue } from "./catalogue.js";
import type { LoadedCatalogues } from "./load.js";
import type { Problem } from "./problem.js";

/** A generated file and the content it must have. */
export interface GeneratedFile {
  /** Repository-relative path of the generated file. */
  readonly path: string;
  /** Content the file must have, or undefined when it cannot be computed (the English catalogue is broken). */
  readonly expected: string | undefined;
  /** Current content of the file, or undefined when it does not exist. */
  readonly actual: string | undefined;
}

/** What the check compares the catalogues and the generated files with. */
export interface CheckInput {
  readonly loaded: LoadedCatalogues;
  readonly generated: readonly GeneratedFile[];
}

function fileOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

function formatNames(names: readonly string[]): string {
  return names.length === 0 ? "none" : names.map((name) => `{${name}}`).join(", ");
}

function sameNames(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((name, index) => name === right.at(index));
}

function describeKind(entry: CatalogueEntry): string {
  return entry.kind === "plural" ? "a plural message" : "a text";
}

function checkPluralCategories(locale: string, entry: CatalogueEntry): readonly Problem[] {
  if (entry.kind !== "plural") {
    return [];
  }
  const required = requiredPluralCategories(locale);
  const missing = required
    .filter((category) => !entry.messages.has(category))
    .map((category) => ({
      path: entry.path,
      message: `${entry.key}: plural message lacks the category "${category}" that Intl.PluralRules requires for "${locale}"`,
    }));
  const unused = [...entry.messages.keys()]
    .filter((category) => !required.some((name) => name === category))
    .map((category) => ({
      path: entry.path,
      message: `${entry.key}: plural category "${category}" is never selected by Intl.PluralRules for "${locale}"`,
    }));
  return [...missing, ...unused];
}

function compareWithReference(
  reference: CatalogueEntry,
  entry: CatalogueEntry,
): readonly Problem[] {
  if (reference.kind !== entry.kind) {
    return [
      {
        path: entry.path,
        message: `${entry.key}: is ${describeKind(entry)} but ${REFERENCE_LOCALE} has ${describeKind(reference)}`,
      },
    ];
  }
  const expected = entryPlaceholders(reference);
  const actual = entryPlaceholders(entry);
  if (sameNames(expected, actual)) {
    return [];
  }
  return [
    {
      path: entry.path,
      message: `${entry.key}: placeholders ${formatNames(actual)} differ from ${REFERENCE_LOCALE} (${formatNames(expected)})`,
    },
  ];
}

function checkAgainstReference(
  locale: string,
  reference: MergedCatalogue,
  catalogue: MergedCatalogue,
): readonly Problem[] {
  const problems: Problem[] = [];
  for (const [key, referenceEntry] of reference.entries) {
    const entry = catalogue.entries.get(key);
    if (entry === undefined) {
      problems.push({
        path: `${LOCALES_DIR}/${locale}/${fileOf(referenceEntry.path)}`,
        message: `${key}: missing translation`,
      });
    } else {
      problems.push(...compareWithReference(referenceEntry, entry));
    }
  }
  for (const [key, entry] of catalogue.entries) {
    if (!reference.entries.has(key)) {
      problems.push({
        path: entry.path,
        message: `${key}: extra key, it does not exist in ${REFERENCE_LOCALE}`,
      });
    }
  }
  return problems;
}

function checkGeneratedFile(file: GeneratedFile): readonly Problem[] {
  if (file.expected === undefined || file.expected === file.actual) {
    return [];
  }
  const state = file.actual === undefined ? "is missing" : "is stale";
  return [{ path: file.path, message: `${state}; run "pnpm i18n:gen"` }];
}

/**
 * Checks the catalogues: layout and content problems of every file, missing and
 * extra keys, text/plural mismatches, placeholders that differ from English,
 * plural categories required by `Intl.PluralRules`, and stale generated files.
 */
export function checkCatalogues(input: CheckInput): readonly Problem[] {
  const { locales } = input.loaded;
  const problems: Problem[] = [...input.loaded.problems];
  const reference = locales.get(REFERENCE_LOCALE);
  if (reference === undefined) {
    problems.push({
      path: `${LOCALES_DIR}/${REFERENCE_LOCALE}`,
      message: `reference locale "${REFERENCE_LOCALE}" has no catalogue files`,
    });
  }
  for (const [locale, catalogue] of locales) {
    problems.push(...catalogue.problems);
    for (const entry of catalogue.entries.values()) {
      problems.push(...checkPluralCategories(locale, entry));
    }
    if (reference !== undefined && locale !== REFERENCE_LOCALE) {
      problems.push(...checkAgainstReference(locale, reference, catalogue));
    }
  }
  problems.push(...input.generated.flatMap(checkGeneratedFile));
  return problems;
}
