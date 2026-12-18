import type { SetupFieldDescriptor } from "@openresus/device-sdk";

import { jsonEqual, readPath } from "./profile-path.js";

import type { JsonValue } from "./json-value.js";

/** One field of the generated form. */
export type FormField = SetupFieldDescriptor<unknown>;

/** One entry of the group list. */
export interface GroupSummary {
  /** A group of the descriptors. */
  readonly id: string;
  /** Number of fields in the group. */
  readonly fieldCount: number;
  /** Number of fields in the group that the draft changes. */
  readonly changeCount: number;
}

/** The fields of one group that the form shows. */
export interface FieldSection {
  /** The group of every field of the section. */
  readonly group: string;
  /** The fields, in descriptor order. */
  readonly fields: readonly FormField[];
}

/** What decides which fields are shown. */
export interface VisibilityInput {
  readonly fields: readonly FormField[];
  /** The selected group id. */
  readonly selected: string;
  /** The search text; empty when there is none. */
  readonly query: string;
  /** The texts a search looks in for a field (its translated label and hint). */
  readonly textsOf: (field: FormField) => readonly string[];
}

/**
 * Lower-cases a text and removes diacritics, so a search ignores case and accents.
 *
 * @param text - Any text.
 * @returns The text in search form.
 */
export function normaliseSearch(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Whether every word of a search text occurs in the texts of a field.
 *
 * @param texts - The translated label and hint of the field.
 * @param query - The search text.
 * @returns True for an empty query and when all its words are found.
 */
export function matchesQuery(texts: readonly string[], query: string): boolean {
  const haystack = normaliseSearch(texts.join(" "));
  return normaliseSearch(query)
    .split(/\s+/u)
    .filter((word) => word !== "")
    .every((word) => haystack.includes(word));
}

/**
 * The fields whose value in the draft differs from the profile it started from.
 *
 * @param fields - The descriptors of the form.
 * @param draft - The profile being edited.
 * @param base - The profile as saved.
 * @returns The paths of the changed fields.
 */
export function changedPaths(
  fields: readonly FormField[],
  draft: JsonValue,
  base: JsonValue,
): ReadonlySet<string> {
  return new Set(
    fields
      .filter((field) => !jsonEqual(readPath(draft, field.path), readPath(base, field.path)))
      .map((field) => field.path),
  );
}

function groupIds(fields: readonly FormField[]): readonly string[] {
  return [...new Set(fields.map((field) => field.group))];
}

function summary(
  id: string,
  members: readonly FormField[],
  changed: ReadonlySet<string>,
): GroupSummary {
  return {
    id,
    fieldCount: members.length,
    changeCount: members.filter((field) => changed.has(field.path)).length,
  };
}

/**
 * The group list: the groups in descriptor order.
 *
 * @param fields - The descriptors of the form.
 * @param changed - Paths of the changed fields.
 * @returns One entry per group.
 */
export function summariseGroups(
  fields: readonly FormField[],
  changed: ReadonlySet<string>,
): readonly GroupSummary[] {
  return groupIds(fields).map((id) =>
    summary(
      id,
      fields.filter((field) => field.group === id),
      changed,
    ),
  );
}

function inScope(field: FormField, input: VisibilityInput): boolean {
  if (input.query.trim() !== "") {
    return matchesQuery(input.textsOf(field), input.query);
  }
  return field.group === input.selected;
}

function sectionsOf(fields: readonly FormField[]): readonly FieldSection[] {
  return groupIds(fields).map((group) => ({
    group,
    fields: fields.filter((field) => field.group === group),
  }));
}

/**
 * The fields the form shows, grouped. Without a search text: every field of the selected group.
 * With a search text: every field of every group whose label or hint matches.
 *
 * @param input - Fields, selection and search.
 * @returns The sections to show; empty when nothing matches.
 */
export function visibleSections(input: VisibilityInput): readonly FieldSection[] {
  return sectionsOf(input.fields.filter((field) => inScope(field, input)));
}
