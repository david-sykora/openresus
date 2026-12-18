import { z } from "zod";

/** The fields of a payload that may nest: one level, as the allowlist flattens them. */
const MAX_NESTING = 1;

/**
 * Narrows what a Zod container holds to a schema of the classic API.
 *
 * @param value - An entry of `shape`, `options` or `in`.
 */
function schemaOf(value: unknown): z.ZodType {
  if (value instanceof z.ZodType) {
    return value;
  }
  throw new Error("A schema holds something that is not a Zod schema.");
}

function unwrap(schema: z.ZodType): z.ZodType {
  if (
    schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodDefault ||
    schema instanceof z.ZodReadonly
  ) {
    return unwrap(schemaOf(schema.unwrap()));
  }
  if (schema instanceof z.ZodPipe) {
    return unwrap(schemaOf(schema.in));
  }
  return schema;
}

/**
 * The object schemas a schema is made of: itself when it is an object, the objects of its options
 * when it is a union of objects (a discriminated union included), nothing otherwise.
 *
 * @param schema - Any schema.
 * @returns The objects, or `undefined` when the schema is not made of objects only.
 */
export function objectsOf(schema: z.ZodType): readonly z.ZodObject[] | undefined {
  const inner = unwrap(schema);
  if (inner instanceof z.ZodObject) {
    return [inner];
  }
  if (inner instanceof z.ZodUnion) {
    const parts = inner.options.map((option) => objectsOf(schemaOf(option)));
    return parts.every((part) => part !== undefined) ? parts.flat() : undefined;
  }
  return undefined;
}

/** One field of a message, as the allowlist names it, with the schema of its value. */
export interface FieldLeaf {
  /** The key, or `parent.child` for a field one level down. */
  readonly path: string;
  /** The schema of the value; an object one level down is walked, so a leaf is never such an object. */
  readonly schema: z.ZodType;
}

/**
 * The object schemas a payload is made of. A payload that is neither an object nor a union of objects
 * (an intersection, a lazy schema, a record) cannot be walked, and a walk that skipped it would force no
 * decision, so it is an error.
 *
 * @param schema - A payload or message schema.
 * @param what - What it is, for the message.
 */
function requireObjects(schema: z.ZodType, what: string): readonly z.ZodObject[] {
  const objects = objectsOf(schema);
  if (objects === undefined) {
    throw new Error(
      `The schema of ${what} is not an object or a union of objects; the walk cannot read it.`,
    );
  }
  return objects;
}

/** The fields of one object: leaves by their key, objects one level down by `parent.child`. */
function leavesOfObject(object: z.ZodObject, prefix: string, depth: number): readonly FieldLeaf[] {
  return Object.entries(object.shape).flatMap(([key, child]) => {
    const path = `${prefix}${key}`;
    const schema = schemaOf(child);
    const nested = depth < MAX_NESTING ? objectsOf(schema) : undefined;
    return nested === undefined
      ? [{ path, schema }]
      : nested.flatMap((part) => leavesOfObject(part, `${path}.`, depth + 1));
  });
}

/** The paths of some leaves, without duplicates, in order of appearance. */
function pathsOf(leaves: readonly FieldLeaf[]): readonly string[] {
  return [...new Set(leaves.map((leaf) => leaf.path))];
}

/**
 * Every field a payload of this schema can carry, with the schema of its value.
 *
 * @param payload - A payload schema, an object or a union of objects.
 * @throws Error when the payload cannot be read.
 */
export function payloadLeaves(payload: z.ZodType): readonly FieldLeaf[] {
  return requireObjects(payload, "a payload").flatMap((object) => leavesOfObject(object, "", 0));
}

/**
 * Every field a payload of this schema can carry, as the allowlist names it: the key of a field, or
 * `parent.child` for a field one level down. A field of a deeper level is named by the key of its parent
 * at that level (a list or a record is one field).
 *
 * @param payload - A payload schema, an object or a union of objects.
 * @returns The field paths, without duplicates, in a stable order.
 * @throws Error when the payload cannot be read.
 */
export function payloadFields(payload: z.ZodType): readonly string[] {
  return pathsOf(payloadLeaves(payload));
}

/**
 * The variants of a union of messages: one object schema each (nested unions are flattened).
 *
 * @throws Error when the union has a member that is not an object.
 */
export function variantsOf(union: z.ZodType): readonly z.ZodObject[] {
  return requireObjects(union, "a union of messages");
}

/** The value of the literal `type` of a message variant. */
export function typeOf(variant: z.ZodObject): string {
  const literal: unknown = variant.shape["type"];
  if (!(literal instanceof z.ZodLiteral)) {
    throw new Error("A message variant has no literal type.");
  }
  const [value] = [...literal.values];
  return String(value);
}

/**
 * The fields of the messages of a discriminated union, without the `type` that names the event, with
 * the schema of their values.
 *
 * @param union - `InstructorCommandSchema` or `DeviceActionSchema`.
 */
export function messageLeaves(union: z.ZodType): readonly FieldLeaf[] {
  return variantsOf(union).flatMap((variant) =>
    leavesOfObject(variant, "", 0).filter((leaf) => leaf.path !== "type"),
  );
}

/** The paths of {@link messageLeaves}. */
export function messageFields(union: z.ZodType): readonly string[] {
  return pathsOf(messageLeaves(union));
}

/**
 * The fields of the payloads of the entries of the event log: the entry's own fields (`seq`, the time,
 * the source, the device instance) are not sent, only what its `payload` holds.
 *
 * @param union - `EventLogEntrySchema`.
 */
export function entryPayloadLeaves(union: z.ZodType): readonly FieldLeaf[] {
  return variantsOf(union).flatMap((variant) => payloadLeaves(schemaOf(variant.shape["payload"])));
}

/** The paths of {@link entryPayloadLeaves}. */
export function entryPayloadFields(union: z.ZodType): readonly string[] {
  return pathsOf(entryPayloadLeaves(union));
}

/** Whether the checks of a string schema include a format with a pattern (`regex`, `startsWith`, ...). */
function hasPattern(schema: z.ZodString): boolean {
  return (schema.def.checks ?? []).some((check) => check._zod.def.check === "string_format");
}

/**
 * Whether the values of a schema are bounded, so that an allowed key can never carry free text: a
 * boolean, a number, an enum, a literal, a string with a pattern check, or a union of such.
 *
 * @param schema - The schema of a field.
 */
export function isBoundedValue(schema: z.ZodType): boolean {
  const inner = unwrap(schema);
  if (inner instanceof z.ZodStringFormat) {
    // A format such as `uuid` or `url` is a pattern check of its own.
    return true;
  }
  if (inner instanceof z.ZodString) {
    return hasPattern(inner);
  }
  if (inner instanceof z.ZodUnion) {
    return inner.options.every((option) => isBoundedValue(schemaOf(option)));
  }
  return (
    inner instanceof z.ZodBoolean ||
    inner instanceof z.ZodNumber ||
    inner instanceof z.ZodEnum ||
    inner instanceof z.ZodLiteral
  );
}

/**
 * The allowed fields that some message can fill with unbounded text: a field of an allowed key whose
 * schema is a plain string, a record, an array or anything else that is not bounded. The allowlist is by
 * key, so a new message that reuses an allowed key for free text would otherwise be sent.
 *
 * @param leaves - Every field the schemas have, with its schema.
 * @param allowed - The allowed keys.
 * @returns The paths, without duplicates.
 */
export function unboundedAllowedFields(
  leaves: readonly FieldLeaf[],
  allowed: readonly string[],
): readonly string[] {
  return pathsOf(
    leaves.filter((leaf) => allowed.includes(leaf.path) && !isBoundedValue(leaf.schema)),
  );
}

/**
 * The fields that neither list decides: a new field of a protocol message that nobody decided about.
 *
 * @param fields - Every field the schemas have.
 * @param decided - The allowed and the excluded keys.
 */
export function undecidedFields(
  fields: readonly string[],
  decided: readonly string[],
): readonly string[] {
  return fields.filter((field) => !decided.includes(field));
}

/**
 * The decided keys that no schema has: a key that stayed behind when a field was removed or renamed.
 *
 * @param fields - Every field the schemas have.
 * @param decided - The allowed and the excluded keys.
 */
export function staleKeys(
  fields: readonly string[],
  decided: readonly string[],
): readonly string[] {
  return decided.filter((key) => !fields.includes(key));
}
