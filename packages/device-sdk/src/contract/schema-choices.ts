import type { ZodType } from "zod";

/** One value a `segmented` or `select` control can offer. */
export type SchemaChoice = string | number;

const WRAPPER_TYPES: ReadonlySet<string> = new Set([
  "optional",
  "nullable",
  "default",
  "prefault",
  "readonly",
  "nonoptional",
  "catch",
  "success",
]);

/**
 * Whether a value is a Zod schema. Used while walking a schema's own definition,
 * which the public types only describe in part.
 *
 * @param value - A child of a schema definition.
 * @returns True when the value is a Zod schema.
 */
function isZodType(value: unknown): value is ZodType {
  return (
    typeof value === "object" &&
    value !== null &&
    "def" in value &&
    "_zod" in value &&
    "safeParse" in value
  );
}

/**
 * The schema inside a wrapper (`nullable`, `optional`, `default`, ...), or the
 * schema itself when it is not a wrapper.
 *
 * @param schema - A Zod schema.
 * @returns The schema the wrapper hides, or `schema`.
 */
function unwrap(schema: ZodType): ZodType {
  let current = schema;
  while (WRAPPER_TYPES.has(current.type)) {
    const { def } = current;
    if (!("innerType" in def) || !isZodType(def.innerType)) {
      return current;
    }
    current = def.innerType;
  }
  return current;
}

/**
 * The fields of an object schema, after wrappers are removed. A union, an array
 * and every other schema have no fields: they are leaves.
 *
 * @param schema - A Zod schema.
 * @returns The fields, or `undefined` when the schema is not an object.
 */
function objectFields(schema: ZodType): ReadonlyMap<string, ZodType> | undefined {
  const current = unwrap(schema);
  if (current.type !== "object" || !("shape" in current.def)) {
    return undefined;
  }
  const { shape } = current.def;
  if (typeof shape !== "object" || shape === null) {
    return undefined;
  }
  const fields = new Map<string, ZodType>();
  for (const [key, value] of Object.entries(shape)) {
    if (isZodType(value)) {
      fields.set(key, value);
    }
  }
  return fields;
}

/**
 * The schema at a dot path.
 *
 * @param schema - The root schema.
 * @param path - A dot path (`monitoring.channel2`). An empty path is the root.
 * @returns The schema at that path, or `undefined` when a segment is missing.
 */
export function schemaAt(schema: ZodType, path: string): ZodType | undefined {
  if (path === "") {
    return unwrap(schema);
  }
  let current = schema;
  for (const segment of path.split(".")) {
    const child = objectFields(current)?.get(segment);
    if (child === undefined) {
      return undefined;
    }
    current = child;
  }
  return unwrap(current);
}

/**
 * The closed choices of a schema: the values of an enum, a literal or a union
 * of those. `null` from a nullable schema is left out. A schema without a
 * closed set of values (a string, a number range, an array) returns an empty list.
 *
 * This is the only place a settings form reads those values, so the lists are
 * not copied next to the schema.
 *
 * @param schema - The schema that holds the field.
 * @param path - Dot path of the field.
 * @returns The choices, in the order the schema lists them.
 */
export function schemaChoiceValues(schema: ZodType, path: string): readonly SchemaChoice[] {
  const field = schemaAt(schema, path);
  const values = field?._zod.values;
  if (values === undefined) {
    return [];
  }
  const choices: SchemaChoice[] = [];
  for (const value of values) {
    if (typeof value === "string" || typeof value === "number") {
      choices.push(value);
    }
  }
  return choices;
}

/**
 * Dot paths of the leaves of a schema. An object is walked; every other schema,
 * including an array, a union and a discriminated union, is one leaf.
 *
 * @param schema - The root schema.
 * @returns The leaf paths, sorted.
 */
export function schemaLeafPaths(schema: ZodType): readonly string[] {
  return [...leavesOf(schema, "")].sort(comparePaths);
}

/** Orders dot paths by code point, so the order does not depend on a locale. */
function comparePaths(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/**
 * The leaves at and under a schema.
 *
 * @param schema - The schema at `prefix`.
 * @param prefix - The dot path so far; empty at the root.
 * @returns The leaf paths, unsorted.
 */
function leavesOf(schema: ZodType, prefix: string): readonly string[] {
  const fields = objectFields(schema);
  if (fields === undefined) {
    return prefix === "" ? [] : [prefix];
  }
  const paths: string[] = [];
  for (const [key, child] of fields) {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    paths.push(...leavesOf(child, path));
  }
  return paths;
}
