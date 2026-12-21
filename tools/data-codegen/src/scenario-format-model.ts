import { refineMessages, schemaNodeOf } from "./scenario-format-schema.js";

import type { SchemaNode } from "./scenario-format-schema.js";
import type { z } from "zod";

/** A map of the data that gets a table of its own. */
export interface ObjectSource {
  readonly kind: "object";
  readonly title: string;
  /** One sentence for the reader: what the map is. */
  readonly purpose: string;
  readonly schema: z.core.$ZodType;
  /** How the type column calls the map; "map" when absent. */
  readonly typeName?: string;
}

/** A choice between maps that a field of the discriminator decides; every member gets a table. */
export interface UnionSource {
  readonly kind: "union";
  readonly title: string;
  readonly purpose: string;
  /** The field that tells the members apart (`source`, `type`). */
  readonly discriminator: string;
  /** The union as a whole, to find the fields that hold one of its members. */
  readonly schema: z.core.$ZodType;
  readonly options: readonly z.core.$ZodType[];
}

/** What the page has a table for. */
export type TableSource = ObjectSource | UnionSource;

/** One table of the reference: a map and its fields. */
export interface TableModel {
  readonly title: string;
  /** The title of the notes: the title of the union for one of its members. */
  readonly group: string;
  /** One sentence for the reader; empty for a member of a union, which the union explains. */
  readonly purpose: string;
  readonly node: SchemaNode;
  /** The rules that the schema states in words (its refinements). */
  readonly rules: readonly string[];
  /** The heading level of the table. */
  readonly level: 3 | 4;
}

/** The overview of a union: what the members have in common and where each is described. */
export interface UnionModel {
  readonly title: string;
  readonly purpose: string;
  readonly discriminator: string;
  readonly memberTitles: readonly string[];
}

/** One part of the reference, in the order of the page. */
export type SectionModel = TableSection | UnionSection;

/** The table of one map. */
export interface TableSection {
  readonly kind: "table";
  readonly table: TableModel;
}

/** The overview of one union. */
export interface UnionSection {
  readonly kind: "union";
  readonly union: UnionModel;
}

/** A place in the page that a field links to: the table of a map, or the overview of a union. */
export interface Target {
  readonly title: string;
  /** How the type column calls the value. */
  readonly typeName: string;
}

/** The tables of the reference and the places the fields refer to. */
export interface ReferenceModel {
  readonly sections: readonly SectionModel[];
  /** Every table, also the members of the unions, in the order of the page. */
  readonly tables: readonly TableModel[];
  /** The schema of a map or a union, as JSON text, to the place that describes it. */
  readonly targets: ReadonlyMap<string, Target>;
}

const DEFAULT_TYPE_NAME = "map";

/** The text that two equal schema nodes share; the `$schema` of a whole schema is not part of it. */
export function keyOf(node: SchemaNode): string {
  return JSON.stringify(node, (key, value: unknown) => (key === "$schema" ? undefined : value));
}

/** The value of the discriminator of one member of a union, from its schema. */
function memberValue(node: SchemaNode, discriminator: string): string {
  const entry = Object.entries(node.properties ?? {}).find(([name]) => name === discriminator);
  const value = entry?.[1].const;
  return typeof value === "string" ? value : "";
}

function tableOf(source: ObjectSource): TableModel {
  return {
    title: source.title,
    group: source.title,
    purpose: source.purpose,
    node: schemaNodeOf(source.schema),
    rules: refineMessages(source.schema),
    level: 3,
  };
}

function memberTables(source: UnionSource): readonly TableModel[] {
  return source.options.map((option): TableModel => {
    const node = schemaNodeOf(option);
    return {
      title: `${source.title} with ${source.discriminator} ${memberValue(node, source.discriminator)}`,
      group: source.title,
      purpose: "",
      node,
      rules: refineMessages(option),
      level: 4,
    };
  });
}

function sectionsOf(source: TableSource): readonly SectionModel[] {
  if (source.kind === "object") {
    return [{ kind: "table", table: tableOf(source) }];
  }
  const members = memberTables(source);
  return [
    {
      kind: "union",
      union: {
        title: source.title,
        purpose: source.purpose,
        discriminator: source.discriminator,
        memberTitles: members.map((member) => member.title),
      },
    },
    ...members.map((table): SectionModel => ({ kind: "table", table })),
  ];
}

/**
 * The tables of the reference and what links to them: a field whose schema equals the schema of a
 * map (or of a union of maps) points there, so the page needs no hand-written list of which field
 * holds which map.
 *
 * @param sources - The maps and unions of the format, in the order of the page.
 * @returns The sections in order and the targets by schema.
 */
export function buildModel(sources: readonly TableSource[]): ReferenceModel {
  const sections = sources.flatMap(sectionsOf);
  const targets = new Map<string, Target>();
  for (const source of sources) {
    targets.set(keyOf(schemaNodeOf(source.schema)), {
      title: source.title,
      typeName:
        source.kind === "object" ? (source.typeName ?? DEFAULT_TYPE_NAME) : DEFAULT_TYPE_NAME,
    });
  }
  const tables = sections.flatMap((section) => (section.kind === "table" ? [section.table] : []));
  return { sections, tables, targets };
}
