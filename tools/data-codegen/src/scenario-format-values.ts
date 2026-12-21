import { keyOf } from "./scenario-format-model.js";

import type { ReferenceModel, Target } from "./scenario-format-model.js";
import type { SchemaNode } from "./scenario-format-schema.js";

/** The anchor GitHub gives a heading: lower case, no punctuation, spaces as hyphens. */
export function anchorOf(title: string): string {
  return title
    .replace(/[`*]/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s/gu, "-");
}

/** A link to the table with this title. */
export function linkTo(title: string): string {
  return `[${title}](#${anchorOf(title)})`;
}

/** A value as the author writes it in YAML, in code font. */
function literal(value: unknown): string {
  if (typeof value === "string") {
    return `\`${value}\``;
  }
  return `\`${JSON.stringify(value)}\``;
}

function seeTarget(target: Target): string {
  return `see ${linkTo(target.title)}`;
}

function targetOf(node: SchemaNode, model: ReferenceModel): Target | undefined {
  return model.targets.get(keyOf(node));
}

function rangeOf(minimum: number | undefined, maximum: number | undefined): string | undefined {
  if (minimum !== undefined && maximum !== undefined) {
    return `${String(minimum)} to ${String(maximum)}`;
  }
  if (minimum !== undefined) {
    return `at least ${String(minimum)}`;
  }
  return maximum === undefined ? undefined : `at most ${String(maximum)}`;
}

function numberValues(node: SchemaNode): readonly string[] {
  const { exclusiveMinimum, maximum } = node;
  if (exclusiveMinimum !== undefined) {
    return [
      `above ${String(exclusiveMinimum)}`,
      ...(maximum === undefined ? [] : [`at most ${String(maximum)}`]),
    ];
  }
  const range = rangeOf(node.minimum, maximum);
  return range === undefined ? [] : [range];
}

function stringValues(node: SchemaNode): readonly string[] {
  const length = rangeOf(node.minLength, node.maxLength);
  const characters = length === undefined ? [] : [`${length} characters`];
  return node.pattern === undefined ? characters : [`pattern \`${node.pattern}\``, ...characters];
}

function countOf(node: SchemaNode): readonly string[] {
  const { minItems, maxItems } = node;
  if (maxItems === undefined) {
    return minItems === undefined
      ? []
      : [`at least ${String(minItems)} ${minItems === 1 ? "item" : "items"}`];
  }
  return [`${String(minItems ?? 0)} to ${String(maxItems)} items`];
}

function listValues(node: SchemaNode, model: ReferenceModel): readonly string[] {
  const items = node.items === undefined ? [] : [`each: ${describeValues(node.items, model)}`];
  return [...countOf(node), ...items];
}

function enumValues(values: readonly unknown[]): string {
  return `one of ${values.map(literal).join(", ")}`;
}

function shapeValues(node: SchemaNode, model: ReferenceModel): string {
  switch (node.type ?? "") {
    case "string":
      return stringValues(node).join(", ");
    case "integer":
    case "number":
      return numberValues(node).join(", ");
    case "array":
      return listValues(node, model).join("; ");
    case "boolean":
      return "true or false";
    case "object":
      return Object.keys(node.properties ?? {}).length === 0 ? "an empty map `{}`" : "a map";
    default:
      return "";
  }
}

/** The values of a constant, an enumeration or a choice between schemas; undefined for others. */
function fixedValues(node: SchemaNode, model: ReferenceModel): string | undefined {
  if (node.const !== undefined) {
    return `exactly ${literal(node.const)}`;
  }
  if (node.enum !== undefined) {
    return enumValues(node.enum);
  }
  const alternatives = node.anyOf ?? node.oneOf;
  return alternatives?.map((member) => describeValues(member, model)).join("; or ");
}

/** The allowed values and limits of a node in words, as one line. */
export function describeValues(node: SchemaNode, model: ReferenceModel): string {
  const target = targetOf(node, model);
  return target === undefined
    ? (fixedValues(node, model) ?? shapeValues(node, model))
    : seeTarget(target);
}

const TYPE_NAMES: ReadonlyMap<string, string> = new Map([
  ["string", "text"],
  ["integer", "whole number"],
  ["number", "number"],
  ["boolean", "true or false"],
  ["array", "list"],
]);

/** The type of a node as the page names it. */
export function describeType(node: SchemaNode, model: ReferenceModel): string {
  const target = targetOf(node, model);
  if (target !== undefined) {
    return target.typeName;
  }
  const alternatives = node.anyOf ?? node.oneOf;
  if (alternatives !== undefined) {
    return [...new Set(alternatives.map((member) => describeType(member, model)))].join(" or ");
  }
  return TYPE_NAMES.get(node.type ?? "") ?? (node.const === undefined ? "map" : "text");
}

/** Whether a field must be written, and what it is when it is left out. */
export function describeRequired(node: SchemaNode, required: boolean): string {
  if (required) {
    return "required";
  }
  return node.default === undefined ? "optional" : `optional, default ${literal(node.default)}`;
}
