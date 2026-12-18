import type { SystemAccess } from "./system.js";

/** Repository-relative folder with one folder per locale. */
export const LOCALES_DIR = "packages/i18n/locales";

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error: unknown) {
    // Malformed JSON means no keys can be found; the caller reports the file as unreadable.
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}

function hasMessage(catalogue: unknown, path: readonly string[]): boolean {
  let node: unknown = catalogue;
  for (const segment of path) {
    if (!isRecord(node) || !Object.hasOwn(node, segment)) {
      return false;
    }
    node = new Map(Object.entries(node)).get(segment);
  }
  return typeof node === "string" && node.length > 0;
}

function findInLocale(
  system: SystemAccess,
  locale: string,
  namespace: string,
  keys: readonly string[],
): readonly string[] {
  const path = `${LOCALES_DIR}/${locale}/${namespace}.json`;
  const text = system.readTextFile(path);
  if (text === undefined) {
    return [`${path}: missing (needed for the label keys of the catalogue)`];
  }
  const catalogue = parseJson(text);
  if (!isRecord(catalogue)) {
    return [`${path}: not a JSON object`];
  }
  return keys
    .filter((key) => !hasMessage(catalogue, key.split(".").slice(1)))
    .map((key) => `${path}: no message for label key '${key}'`);
}

/**
 * Checks that every label key exists, as a non-empty message, in the
 * `physiology` catalogue of every locale. The first segment of a key is the
 * catalogue file name, the others the path inside it.
 *
 * @param system - File system access.
 * @param labelKeys - The label keys the catalogue uses.
 * @returns One text per missing file or message.
 */
export function findMissingLabelKeys(
  system: SystemAccess,
  labelKeys: readonly string[],
): readonly string[] {
  const locales = system.listDirectories(LOCALES_DIR);
  if (locales.length === 0) {
    return [`${LOCALES_DIR}: no locales found`];
  }
  return locales.flatMap((locale) => findInLocale(system, locale, "physiology", labelKeys));
}
