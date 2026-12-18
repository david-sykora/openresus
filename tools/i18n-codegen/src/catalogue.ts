import {
  COUNT_PLACEHOLDER,
  extractPlaceholders,
  findSyntaxError,
  isPluralCategory,
} from "@openresus/i18n/syntax";

import type { Problem } from "./problem.js";
import type { CatalogueTree } from "./schema.js";

/** A message that is one text with optional `{name}` placeholders. */
export interface TextEntry {
  readonly kind: "text";
  readonly key: string;
  /** Repository-relative path of the file that defines the key. */
  readonly path: string;
  readonly text: string;
}

/** A message with one text per plural category (`one`, `few`, `other`, ...). */
export interface PluralEntry {
  readonly kind: "plural";
  readonly key: string;
  readonly path: string;
  /** Text by plural category; `other` is always present. */
  readonly messages: ReadonlyMap<string, string>;
}

/** One translatable message of a locale. */
export type CatalogueEntry = TextEntry | PluralEntry;

function compareText(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/**
 * The parameter names a message needs, sorted. A plural message always needs
 * `count`, in addition to the placeholders of all its categories.
 */
export function entryPlaceholders(entry: CatalogueEntry): readonly string[] {
  if (entry.kind === "text") {
    return extractPlaceholders(entry.text);
  }
  const names = new Set<string>([COUNT_PLACEHOLDER]);
  for (const text of entry.messages.values()) {
    for (const name of extractPlaceholders(text)) {
      names.add(name);
    }
  }
  return [...names].sort(compareText);
}

/** Entries and problems found in one catalogue file. */
export interface FlattenResult {
  readonly entries: readonly CatalogueEntry[];
  readonly problems: readonly Problem[];
}

interface FlattenState {
  readonly path: string;
  readonly entries: CatalogueEntry[];
  readonly problems: Problem[];
}

function report(state: FlattenState, key: string, message: string): void {
  state.problems.push({ path: state.path, message: `${key}: ${message}` });
}

function checkText(state: FlattenState, key: string, text: string): void {
  const syntaxError = findSyntaxError(text);
  if (syntaxError !== undefined) {
    report(state, key, syntaxError);
  }
}

function addPlural(state: FlattenState, key: string, node: CatalogueTree): void {
  const messages = new Map<string, string>();
  for (const [name, value] of Object.entries(node)) {
    if (!isPluralCategory(name)) {
      report(state, key, `"${name}" is not a plural category, so it cannot be mixed with them`);
    } else if (typeof value === "string") {
      checkText(state, `${key}.${name}`, value);
      messages.set(name, value);
    } else {
      report(state, key, `plural category "${name}" must be a text`);
    }
  }
  if (!messages.has("other")) {
    report(state, key, 'a plural message needs the category "other"');
    return;
  }
  state.entries.push({ kind: "plural", key, path: state.path, messages });
}

function visitTree(state: FlattenState, prefix: readonly string[], node: CatalogueTree): void {
  for (const [name, child] of Object.entries(node)) {
    const key = [...prefix, name].join(".");
    if (typeof child === "string") {
      checkText(state, key, child);
      state.entries.push({ kind: "text", key, path: state.path, text: child });
    } else if (Object.keys(child).some(isPluralCategory)) {
      addPlural(state, key, child);
    } else {
      visitTree(state, [...prefix, name], child);
    }
  }
}

/**
 * Flattens the tree of one catalogue file into entries whose keys are
 * `<namespace>.<path>`. Plural messages (objects with `Intl.PluralRules`
 * category keys) become one entry. Problems are collected, never thrown.
 */
export function flattenTree(
  path: string,
  namespace: readonly string[],
  tree: CatalogueTree,
): FlattenResult {
  const state: FlattenState = { path, entries: [], problems: [] };
  visitTree(state, namespace, tree);
  return { entries: state.entries, problems: state.problems };
}

/** All entries of one locale, by key, with the problems found while merging files. */
export interface MergedCatalogue {
  readonly entries: ReadonlyMap<string, CatalogueEntry>;
  readonly problems: readonly Problem[];
}

function* parentKeys(key: string): Generator<string> {
  let index = key.indexOf(".");
  while (index >= 0) {
    yield key.slice(0, index);
    index = key.indexOf(".", index + 1);
  }
}

/**
 * Merges the entries of all files of a locale. Reports a key defined in two
 * files and a key that is a message in one place and a group in another.
 */
export function mergeEntries(files: readonly FlattenResult[]): MergedCatalogue {
  const entries = new Map<string, CatalogueEntry>();
  const problems: Problem[] = files.flatMap((file) => [...file.problems]);
  for (const entry of files.flatMap((file) => [...file.entries])) {
    const existing = entries.get(entry.key);
    if (existing === undefined) {
      entries.set(entry.key, entry);
    } else {
      problems.push({
        path: entry.path,
        message: `${entry.key}: key is already defined in ${existing.path}`,
      });
    }
  }
  for (const entry of entries.values()) {
    for (const parent of parentKeys(entry.key)) {
      const parentEntry = entries.get(parent);
      if (parentEntry !== undefined) {
        problems.push({
          path: parentEntry.path,
          message: `${parent}: key is a message and also a group (${entry.key} in ${entry.path})`,
        });
      }
    }
  }
  return { entries, problems };
}
