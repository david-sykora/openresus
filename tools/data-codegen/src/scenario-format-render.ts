import { buildModel } from "./scenario-format-model.js";
import { FIELD_NOTES } from "./scenario-format-notes.js";
import {
  describeRequired,
  describeType,
  describeValues,
  linkTo,
} from "./scenario-format-values.js";

import type {
  ReferenceModel,
  SectionModel,
  TableModel,
  TableSource,
  UnionModel,
} from "./scenario-format-model.js";
import type { SchemaNode } from "./scenario-format-schema.js";

/** A rhythm of the catalogue as the page lists it. */
export interface RhythmRow {
  readonly id: string;
  /** The English name. */
  readonly name: string;
  /** Whether the rhythm gives a pulse. */
  readonly perfusing: boolean;
  readonly defaultRateBpm: number | null;
}

/** A limit that the schema does not hold. */
export interface LimitRow {
  readonly limit: string;
  readonly value: string;
  readonly appliesTo: string;
}

/** An example file embedded as it is. */
export interface ExampleFile {
  readonly title: string;
  /** One sentence: what the example shows. */
  readonly purpose: string;
  readonly text: string;
}

/** Everything the generated part of the format page is made of. */
export interface ReferenceInput {
  readonly sources: readonly TableSource[];
  readonly rhythms: readonly RhythmRow[];
  readonly limits: readonly LimitRow[];
  readonly examples: readonly ExampleFile[];
}

/** A cell of a Markdown table: a pipe would end it. */
function cell(text: string): string {
  return text.replaceAll("|", "\\|").replaceAll("\n", " ");
}

function row(cells: readonly string[]): string {
  return `| ${cells.map(cell).join(" | ")} |`;
}

function tableLines(header: readonly string[], rows: readonly (readonly string[])[]): string[] {
  return [row(header), row(header.map(() => "---")), ...rows.map(row)];
}

function sentence(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}${text.endsWith(".") ? "" : "."}`;
}

function fieldRow(
  table: TableModel,
  [name, node]: readonly [string, SchemaNode],
  model: ReferenceModel,
): readonly string[] {
  const required = table.node.required?.includes(name) ?? false;
  const note = FIELD_NOTES[`${table.group}.${name}`];
  const values = [describeValues(node, model), ...(note === undefined ? [] : [note])]
    .filter((part) => part.length > 0)
    .join("; ");
  return [`\`${name}\``, describeType(node, model), describeRequired(node, required), values];
}

function renderTable(table: TableModel, model: ReferenceModel): string {
  const rows = Object.entries(table.node.properties ?? {}).map((field) =>
    fieldRow(table, field, model),
  );
  const rules = table.rules.map((rule) => `- ${sentence(rule)}`);
  return [
    `${"#".repeat(table.level)} ${table.title}`,
    ...(table.purpose === "" ? [] : ["", sentence(table.purpose)]),
    "",
    ...tableLines(["Field", "Type", "Required", "Values and limits"], rows),
    ...(rules.length === 0 ? [] : ["", "Rules:", "", ...rules]),
  ].join("\n");
}

function renderUnion(union: UnionModel): string {
  return [
    `### ${union.title}`,
    "",
    `${sentence(union.purpose)} The field \`${union.discriminator}\` decides which of these maps it is:`,
    "",
    ...union.memberTitles.map((title) => `- ${linkTo(title)}`),
  ].join("\n");
}

function renderSection(section: SectionModel, model: ReferenceModel): string {
  return section.kind === "table" ? renderTable(section.table, model) : renderUnion(section.union);
}

function renderRhythms(rhythms: readonly RhythmRow[]): string {
  const rows = rhythms.map((rhythm): readonly string[] => [
    `\`${rhythm.id}\``,
    rhythm.name,
    rhythm.perfusing ? "yes" : "no",
    rhythm.defaultRateBpm === null ? "none" : String(rhythm.defaultRateBpm),
  ]);
  return [
    "### Rhythm ids",
    "",
    "The `rhythmId` of a phase is one of these ids. Pulse says whether the rhythm gives a pulse; the default rate is the rate of the rhythm when `rateBpm` is left out.",
    "",
    ...tableLines(["Id", "Name", "Pulse", "Default rate (beats per minute)"], rows),
  ].join("\n");
}

function renderLimits(limits: readonly LimitRow[]): string {
  const rows = limits.map((limit): readonly string[] => [
    limit.limit,
    limit.value,
    limit.appliesTo,
  ]);
  return [
    "### Limits outside the tables",
    "",
    "These limits belong to the whole file or to the upload, so the tables above cannot show them.",
    "",
    ...tableLines(["Limit", "Value", "Applies to"], rows),
  ].join("\n");
}

function renderExample(example: ExampleFile): string {
  return [
    `## ${example.title}`,
    "",
    sentence(example.purpose),
    "",
    "```yaml",
    example.text.trimEnd(),
    "```",
  ].join("\n");
}

/**
 * The generated part of the format page: one table per map of the format with its fields, the
 * rhythm ids, the limits outside the schema and the example files as they are. Nothing in it is
 * typed twice: the fields come from the schema, the ids and ranges from the catalogue and the
 * protocol, the examples from their files. The text is not yet formatted.
 *
 * @param input - The maps of the format, the rhythms, the limits and the examples.
 * @returns The Markdown of the section.
 */
export function renderReference(input: ReferenceInput): string {
  const model = buildModel(input.sources);
  return [
    "## Reference",
    "",
    "The tables are written from the schema that the import checks, the rhythm catalogue and the limits of the import, so they always match them.",
    "",
    ...model.sections.flatMap((section) => [renderSection(section, model), ""]),
    renderRhythms(input.rhythms),
    "",
    renderLimits(input.limits),
    "",
    ...input.examples.flatMap((example) => [renderExample(example), ""]),
  ]
    .join("\n")
    .trimEnd();
}
