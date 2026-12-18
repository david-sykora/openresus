import {
  lineEndingMarkerId,
  rowRequirementId,
  trailingCellRequirementId,
} from "./requirement-id.js";

/** Marker that turns a primary definition row into a retired requirement. */
const RETIRED_MARKER = "RETIRED";

/** File names in a device folder that never define requirements. */
const NON_SPEC_FILE_NAMES: ReadonlySet<string> = new Set([
  "conformance.md",
  "open-questions.md",
  "README.md",
]);

/**
 * How a requirement is defined:
 * `primary` = table row whose first cell is the ID,
 * `trailing` = table row whose last cell is the ID (trailing `Req` column),
 * `marker` = line that ends with `(<ID>)` or `(<ID>; <text>)`.
 */
export type DefinitionKind = "primary" | "trailing" | "marker";

/** Preference order when one ID is defined in several forms. */
const KIND_ORDER: readonly DefinitionKind[] = ["primary", "trailing", "marker"];

/** A requirement defined by a line of a specification file. */
export interface DefinedRequirement {
  readonly id: string;
  readonly path: string;
  readonly line: number;
  readonly kind: DefinitionKind;
  /** Only primary definitions can be retired. */
  readonly retired: boolean;
}

/** Returns true when a Markdown file of a device folder may define requirements. */
export function isSpecFileName(fileName: string): boolean {
  return fileName.endsWith(".md") && !NON_SPEC_FILE_NAMES.has(fileName);
}

function definitionsOfLine(
  path: string,
  text: string,
  line: number,
): readonly DefinedRequirement[] {
  const found: DefinedRequirement[] = [];
  const primary = rowRequirementId(text);
  if (primary !== undefined) {
    found.push({
      id: primary,
      path,
      line,
      kind: "primary",
      retired: text.includes(RETIRED_MARKER),
    });
  }
  const trailing = trailingCellRequirementId(text);
  if (trailing !== undefined && trailing !== primary) {
    found.push({ id: trailing, path, line, kind: "trailing", retired: false });
  }
  const marker = lineEndingMarkerId(text);
  if (marker !== undefined) {
    found.push({ id: marker, path, line, kind: "marker", retired: false });
  }
  return found;
}

/** Extracts the requirements defined by one specification file (forms a, b and c). */
export function parseSpecFile(path: string, text: string): readonly DefinedRequirement[] {
  return text.split("\n").flatMap((line, index) => definitionsOfLine(path, line, index + 1));
}

/**
 * Picks one definition per ID: the primary one if there is any, otherwise the
 * trailing one, otherwise the marker; the first in document order within a kind.
 */
export function indexDefinitions(
  definitions: readonly DefinedRequirement[],
): ReadonlyMap<string, DefinedRequirement> {
  const index = new Map<string, DefinedRequirement>();
  for (const definition of definitions) {
    const current = index.get(definition.id);
    if (
      current === undefined ||
      KIND_ORDER.indexOf(definition.kind) < KIND_ORDER.indexOf(current.kind)
    ) {
      index.set(definition.id, definition);
    }
  }
  return index;
}
