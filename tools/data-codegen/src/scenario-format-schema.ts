import { z } from "zod";

/** The part of a JSON Schema the format page reads; every other key is ignored. */
export interface SchemaNode {
  readonly type?: string | undefined;
  readonly const?: unknown;
  readonly enum?: readonly unknown[] | undefined;
  readonly default?: unknown;
  readonly minimum?: number | undefined;
  readonly maximum?: number | undefined;
  readonly exclusiveMinimum?: number | undefined;
  readonly minLength?: number | undefined;
  readonly maxLength?: number | undefined;
  readonly minItems?: number | undefined;
  readonly maxItems?: number | undefined;
  readonly pattern?: string | undefined;
  readonly properties?: Readonly<Record<string, SchemaNode>> | undefined;
  readonly required?: readonly string[] | undefined;
  readonly items?: SchemaNode | undefined;
  readonly oneOf?: readonly SchemaNode[] | undefined;
  readonly anyOf?: readonly SchemaNode[] | undefined;
}

const SchemaNodeSchema: z.ZodType<SchemaNode> = z.lazy(() =>
  z.looseObject({
    type: z.string().optional(),
    const: z.unknown().optional(),
    enum: z.array(z.unknown()).optional(),
    default: z.unknown().optional(),
    minimum: z.number().optional(),
    maximum: z.number().optional(),
    exclusiveMinimum: z.number().optional(),
    minLength: z.number().optional(),
    maxLength: z.number().optional(),
    minItems: z.number().optional(),
    maxItems: z.number().optional(),
    pattern: z.string().optional(),
    properties: z.record(z.string(), SchemaNodeSchema).optional(),
    required: z.array(z.string()).optional(),
    items: SchemaNodeSchema.optional(),
    oneOf: z.array(SchemaNodeSchema).optional(),
    anyOf: z.array(SchemaNodeSchema).optional(),
  }),
);

/**
 * The JSON Schema of a schema as an author writes the data: a default makes a field optional, and a
 * refinement is not part of it (see {@link refineMessages}).
 *
 * @param schema - A Zod schema.
 * @returns The part of its JSON Schema the page reads.
 */
export function schemaNodeOf(schema: z.core.$ZodType): SchemaNode {
  return SchemaNodeSchema.parse(z.toJSONSchema(schema, { io: "input" }));
}

/** A raw issue that asks a refinement for its message; the message does not depend on it. */
function askIssue(schema: z.core.$ZodType): z.core.$ZodRawIssue {
  return { code: "custom", input: undefined, inst: schema };
}

/**
 * The messages of the refinements of a schema (`.refine(check, { message })`), which JSON Schema
 * cannot say: the rule in words, as the author of the schema wrote it.
 *
 * @param schema - A Zod schema.
 * @returns One message per refinement, in the order they were added.
 */
export function refineMessages(schema: z.core.$ZodType): readonly string[] {
  const checks = schema._zod.def.checks ?? [];
  return checks.flatMap((check): readonly string[] => {
    const { error } = check._zod.def;
    if (check._zod.def.check !== "custom" || typeof error !== "function") {
      return [];
    }
    // The error map of a check takes the issue of its own kind, which the generic list cannot name.
    const message: unknown = Reflect.apply(error, undefined, [askIssue(schema)]);
    return typeof message === "string" ? [message] : [];
  });
}
