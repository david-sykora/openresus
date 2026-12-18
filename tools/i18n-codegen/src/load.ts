import { flattenTree, mergeEntries } from "./catalogue.js";
import { namespaceFromFileName } from "./namespace.js";
import { isValidLocale } from "./plural.js";
import { parseCatalogueFile } from "./schema.js";

import type { FlattenResult, MergedCatalogue } from "./catalogue.js";
import type { Problem } from "./problem.js";
import type { SystemAccess } from "./system.js";

/** Repository-relative folder that holds one sub-folder per locale. */
export const LOCALES_DIR = "packages/i18n/locales";

/** The reference locale; it defines the keys. */
export const REFERENCE_LOCALE = "en";

/** The catalogues of all locales found, and the problems with their layout. */
export interface LoadedCatalogues {
  readonly locales: ReadonlyMap<string, MergedCatalogue>;
  /** Every catalogue file with a valid locale folder and file name, sorted by path. */
  readonly files: readonly CatalogueFileRef[];
  readonly problems: readonly Problem[];
}

/** A catalogue file whose locale folder and file name are valid. */
export interface CatalogueFileRef {
  readonly locale: string;
  readonly fileName: string;
  readonly path: string;
}

function compareText(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function isCanonicalLocale(locale: string): boolean {
  return isValidLocale(locale) && Intl.getCanonicalLocales(locale)[0] === locale;
}

interface FileLayout {
  readonly files: readonly CatalogueFileRef[];
  readonly problems: readonly Problem[];
}

function groupByLocale(system: SystemAccess): FileLayout {
  const files: CatalogueFileRef[] = [];
  const problems: Problem[] = [];
  const reportedLocales = new Set<string>();
  for (const path of system.listFiles(LOCALES_DIR)) {
    const parts = path.slice(LOCALES_DIR.length + 1).split("/");
    const [locale = "", fileName = ""] = parts;
    if (parts.length !== 2) {
      problems.push({
        path,
        message: "catalogues must be files in locales/<locale>/<namespace>.json",
      });
    } else if (!isCanonicalLocale(locale)) {
      if (!reportedLocales.has(locale)) {
        reportedLocales.add(locale);
        problems.push({
          path: `${LOCALES_DIR}/${locale}`,
          message: "folder name is not a canonical BCP 47 locale tag",
        });
      }
    } else if (namespaceFromFileName(fileName) === undefined) {
      problems.push({
        path,
        message:
          "file name must be lower-case kebab-case segments separated by dots, ending in .json",
      });
    } else {
      files.push({ locale, fileName, path });
    }
  }
  return { files: files.sort((left, right) => compareText(left.path, right.path)), problems };
}

function loadFile(system: SystemAccess, file: CatalogueFileRef): FlattenResult {
  const text = system.readTextFile(file.path);
  if (text === undefined) {
    return { entries: [], problems: [{ path: file.path, message: "cannot be read" }] };
  }
  const parsed = parseCatalogueFile(file.path, text);
  if (parsed.kind === "invalid") {
    return { entries: [], problems: parsed.problems };
  }
  const namespace = namespaceFromFileName(file.fileName) ?? [];
  return flattenTree(file.path, namespace, parsed.tree);
}

/**
 * Reads, validates and flattens the catalogue files of every locale. Layout problems (stray files, bad names) and content problems are
 * returned, never thrown.
 */
export function loadCatalogues(system: SystemAccess): LoadedCatalogues {
  const { files, problems } = groupByLocale(system);
  const byLocale = new Map<string, FlattenResult[]>();
  for (const file of files) {
    const results = byLocale.get(file.locale) ?? [];
    results.push(loadFile(system, file));
    byLocale.set(file.locale, results);
  }
  const locales = new Map<string, MergedCatalogue>();
  for (const [locale, results] of byLocale) {
    locales.set(locale, mergeEntries(results));
  }
  return { locales, files, problems };
}
