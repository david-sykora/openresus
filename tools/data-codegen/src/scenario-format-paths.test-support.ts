import type { SchemaNode } from "./scenario-format-schema.js";

/** A value that is a map (not a list, not `null`). */
function isMap(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The tag of a member of a union: its constant fields, `{source=monitor}`; empty when it has none. */
function tagOf(variant: SchemaNode): string {
  const constants = Object.entries(variant.properties ?? {}).filter(
    ([, property]) => property.const !== undefined,
  );
  return constants.length === 0
    ? ""
    : `{${constants.map(([name, property]) => `${name}=${String(property.const)}`).join(",")}}`;
}

/**
 * Every field path a schema has: the names of the fields joined by dots, `[]` after a list and the
 * tag of the member after a union (`phases[].transitions[]{source=monitor}.condition`).
 *
 * @param node - The schema.
 * @param prefix - The path of the node.
 * @returns The paths, in schema order.
 */
export function schemaPaths(node: SchemaNode, prefix = ""): readonly string[] {
  const variants = node.oneOf ?? node.anyOf ?? [];
  const fromVariants = variants.flatMap((variant) =>
    schemaPaths(variant, `${prefix}${tagOf(variant)}`),
  );
  const fromItems = node.items === undefined ? [] : schemaPaths(node.items, `${prefix}[]`);
  const fromFields = Object.entries(node.properties ?? {}).flatMap(([name, property]) => {
    const path = prefix === "" ? name : `${prefix}.${name}`;
    return [path, ...schemaPaths(property, path)];
  });
  return [...fromVariants, ...fromItems, ...fromFields];
}

/** Whether a value fits one member of a union: its constant fields are equal, or its kind is. */
function fitsVariant(value: unknown, variant: SchemaNode): boolean {
  if (variant.const !== undefined) {
    return value === variant.const;
  }
  if (variant.type === "array") {
    return Array.isArray(value);
  }
  const constants = Object.entries(variant.properties ?? {}).filter(
    ([, property]) => property.const !== undefined,
  );
  return (
    isMap(value) &&
    constants.every(([name, property]) => Reflect.get(value, name) === property.const)
  );
}

function pathOf(prefix: string, name: string): string {
  return prefix === "" ? name : `${prefix}.${name}`;
}

function variantPaths(value: unknown, node: SchemaNode, prefix: string): readonly string[] {
  const variants = node.oneOf ?? node.anyOf ?? [];
  return variants
    .filter((member) => fitsVariant(value, member))
    .flatMap((variant) => [...valuePaths(value, variant, `${prefix}${tagOf(variant)}`)]);
}

function itemPaths(value: unknown, node: SchemaNode, prefix: string): readonly string[] {
  if (!Array.isArray(value) || node.items === undefined) {
    return [];
  }
  const items: readonly unknown[] = value;
  const itemNode = node.items;
  return items.flatMap((item) => [...valuePaths(item, itemNode, `${prefix}[]`)]);
}

function fieldPaths(value: unknown, node: SchemaNode, prefix: string): readonly string[] {
  if (!isMap(value)) {
    return [];
  }
  return Object.entries(node.properties ?? {})
    .filter(([name]) => Object.hasOwn(value, name))
    .flatMap(([name, property]) => {
      const path = pathOf(prefix, name);
      return [path, ...valuePaths(Reflect.get(value, name), property, path)];
    });
}

/**
 * The field paths of a schema that a value uses at least once, written like {@link schemaPaths}.
 *
 * @param value - The parsed file.
 * @param node - The schema.
 * @param prefix - The path of the node.
 * @returns The paths the value has.
 */
export function valuePaths(value: unknown, node: SchemaNode, prefix = ""): ReadonlySet<string> {
  return new Set([
    ...variantPaths(value, node, prefix),
    ...itemPaths(value, node, prefix),
    ...fieldPaths(value, node, prefix),
  ]);
}
