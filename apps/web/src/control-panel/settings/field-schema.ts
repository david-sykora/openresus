import { z } from "zod";

import { schemaAt, schemaChoiceValues } from "@openresus/device-sdk";
import type { SchemaChoice } from "@openresus/device-sdk";

import { writePath } from "./profile-path.js";

import type { JsonValue } from "./json-value.js";
import type { ZodType } from "zod";

/** Smallest and largest value of a number field, and the distance between its allowed values. */
export interface NumberBounds {
  readonly min: number;
  readonly max: number;
  /** The distance between neighbouring allowed values; 1 when the schema allows every integer. */
  readonly step: number;
}

/** How many items a list field holds. */
export interface ListBounds {
  readonly minItems: number;
  readonly maxItems: number;
}

/** Bounds used when the schema states none. */
const OPEN_NUMBER_BOUNDS: NumberBounds = {
  min: Number.MIN_SAFE_INTEGER,
  max: Number.MAX_SAFE_INTEGER,
  step: 1,
};

/** The most values after the minimum that are tried to find the step of a field. */
const STEP_PROBE_LIMIT = 1000;

/** The most digits after the decimal point that a step has; 0.01 is the finest step of the probe. */
const MAX_STEP_DECIMALS = 2;

/**
 * The grid on which a decimal step is searched: a step is a multiple of 0.01 below 1 (B8-SET-210
 * has the step 0.1). A schema that accepts every real number is not stepped, so it stays whole.
 */
const PROBES_PER_UNIT = 10 ** MAX_STEP_DECIMALS;

/** Tolerance when a step is counted with floating point numbers. */
const STEP_TOLERANCE = 1e-9;

/**
 * The number schema of a field: the field itself, or the number member of a union such as "a
 * whole number or `off`".
 */
function numberSchemaOf(field: ZodType | undefined): z.ZodNumber | undefined {
  if (field instanceof z.ZodNumber) {
    return field;
  }
  if (field instanceof z.ZodUnion) {
    return field.options.find((option): option is z.ZodNumber => option instanceof z.ZodNumber);
  }
  return undefined;
}

/** Rounds a value to the digits of the probe grid, so that `25 + 0.1` is `25.1` and not `25.1000000000000014`. */
function onGrid(value: number): number {
  return Number(value.toFixed(MAX_STEP_DECIMALS));
}

/**
 * The smallest step below 1 that the schema accepts above its minimum, or `undefined` for a
 * schema without a decimal step. A schema that also accepts a value half way between its minimum
 * and that offset has no step at all (a plain bounded number), so it is not stepped.
 */
function decimalStepOf(field: z.ZodNumber, min: number, max: number): number | undefined {
  for (let probe = 1; probe < PROBES_PER_UNIT && probe / PROBES_PER_UNIT <= max - min; probe += 1) {
    const candidate = probe / PROBES_PER_UNIT;
    if (field.safeParse(onGrid(min + candidate)).success) {
      return field.safeParse(min + candidate / 2).success ? undefined : candidate;
    }
  }
  return undefined;
}

/**
 * The distance between the allowed values of a number schema above its minimum: the smallest
 * offset the schema accepts. Found by trying the values after the minimum, so the form needs no
 * knowledge of how the schema checks its steps. A schema with a decimal step (a temperature in
 * tenths) gives that step; every other schema gives a whole one.
 */
function stepOf(field: z.ZodNumber, min: number, max: number): number {
  const decimal = decimalStepOf(field, min, max);
  if (decimal !== undefined) {
    return decimal;
  }
  const last = Math.min(max - min, STEP_PROBE_LIMIT);
  for (let offset = 1; offset <= last; offset += 1) {
    if (field.safeParse(min + offset).success) {
      return offset;
    }
  }
  return 1;
}

/**
 * How many digits a number field shows after the decimal point: those of its step, so a step of
 * 0.1 shows `36.0` and a whole step shows `36`.
 *
 * @param step - The step of the field (`NumberBounds.step`).
 * @returns 0 for a whole step, otherwise the digits of the step, at most 2.
 */
export function decimalsOfStep(step: number): number {
  for (let digits = 0; digits < MAX_STEP_DECIMALS; digits += 1) {
    const scaled = step * 10 ** digits;
    if (Math.abs(scaled - Math.round(scaled)) < STEP_TOLERANCE) {
      return digits;
    }
  }
  return MAX_STEP_DECIMALS;
}

/**
 * The range of a number field, read from its schema. A field that is a whole number or `off`
 * (a union) is read from its number member.
 *
 * @param schema - The setup profile schema.
 * @param path - Dot path of the field.
 * @returns The range and step; the safe integers and step 1 when the schema states none.
 */
export function numberBounds(schema: ZodType, path: string): NumberBounds {
  const field = numberSchemaOf(schemaAt(schema, path));
  if (field === undefined) {
    return OPEN_NUMBER_BOUNDS;
  }
  const min = Math.max(field.minValue ?? OPEN_NUMBER_BOUNDS.min, OPEN_NUMBER_BOUNDS.min);
  const max = Math.min(field.maxValue ?? OPEN_NUMBER_BOUNDS.max, OPEN_NUMBER_BOUNDS.max);
  return { min, max, step: stepOf(field, min, max) };
}

/**
 * Whether a field also accepts `off` next to its number (a union with the literal `off`, such as
 * an alarm limit or a volume that can be switched off). Read with `schemaAt`, so the form needs no
 * list of such fields (CC-10, OQ-796).
 *
 * @param schema - The setup profile schema.
 * @param path - Dot path of the field.
 * @returns True when `off` is one of the values of the field.
 */
export function acceptsOff(schema: ZodType, path: string): boolean {
  const field = schemaAt(schema, path);
  return (
    field instanceof z.ZodUnion &&
    field.options.some(
      (option) => option instanceof z.ZodLiteral && option.def.values.some((v) => v === "off"),
    )
  );
}

/**
 * The values of the `kind` field of a discriminated union such as a battery (charged, absent, ...):
 * the kinds the schema of the field allows.
 *
 * @param schema - The setup profile schema.
 * @param path - Dot path of the field.
 * @returns The kinds in the order of the schema; empty when the field is no union of kinds.
 */
export function kindsOf(schema: ZodType, path: string): readonly string[] {
  const field = schemaAt(schema, path);
  if (!(field instanceof z.ZodDiscriminatedUnion)) {
    return [];
  }
  return field.options.flatMap((option) => {
    const kind: unknown = option instanceof z.ZodObject ? option.shape["kind"] : undefined;
    return kind instanceof z.ZodLiteral
      ? kind.def.values.filter((value): value is string => typeof value === "string")
      : [];
  });
}

/**
 * The schema of one item of a list field (an array or a tuple).
 *
 * @param schema - The setup profile schema.
 * @param path - Dot path of the list field.
 * @returns The item schema, or `undefined` when the field is not a list.
 */
export function itemSchemaOf(schema: ZodType, path: string): ZodType | undefined {
  const field = schemaAt(schema, path);
  if (field instanceof z.ZodArray) {
    return field.element instanceof z.ZodType ? field.element : undefined;
  }
  if (field instanceof z.ZodTuple) {
    const [first] = field.def.items;
    return first instanceof z.ZodType ? first : undefined;
  }
  return undefined;
}

/**
 * The closed choices of the items of a list field, such as the energies of an energy protocol.
 * The values are read with the same helper as a select (`schemaChoiceValues`).
 *
 * @param schema - The setup profile schema.
 * @param path - Dot path of the list field.
 * @returns The item choices, empty when the items are free values.
 */
export function itemChoices(schema: ZodType, path: string): readonly SchemaChoice[] {
  const item = itemSchemaOf(schema, path);
  return item === undefined ? [] : schemaChoiceValues(z.strictObject({ item }), "item");
}

function lengthCheck(field: z.ZodArray, kind: "min_length" | "max_length"): number | undefined {
  for (const check of field.def.checks ?? []) {
    const def: unknown = check._zod.def;
    if (typeof def === "object" && def !== null && "check" in def && def.check === kind) {
      const limit: unknown =
        kind === "min_length" ? Reflect.get(def, "minimum") : Reflect.get(def, "maximum");
      return typeof limit === "number" ? limit : undefined;
    }
  }
  return undefined;
}

/**
 * How many items a list field holds: the length of a tuple, or the limits of an array.
 *
 * @param schema - The setup profile schema.
 * @param path - Dot path of the list field.
 * @returns The bounds; zero to unbounded when the schema states none.
 */
export function listBounds(schema: ZodType, path: string): ListBounds {
  const field = schemaAt(schema, path);
  if (field instanceof z.ZodTuple) {
    return { minItems: field.def.items.length, maxItems: field.def.items.length };
  }
  if (field instanceof z.ZodArray) {
    return {
      minItems: lengthCheck(field, "min_length") ?? 0,
      maxItems: lengthCheck(field, "max_length") ?? Number.MAX_SAFE_INTEGER,
    };
  }
  return { minItems: 0, maxItems: Number.MAX_SAFE_INTEGER };
}

/**
 * Whether a field accepts `null` (a nullable schema). Found by trying `null` in a valid profile,
 * so the form needs no knowledge of the schema's wrappers.
 *
 * @param schema - The setup profile schema.
 * @param validProfile - A profile that satisfies the schema.
 * @param path - Dot path of the field.
 * @returns True when the profile stays valid with `null` at the path.
 */
export function acceptsNull(schema: ZodType, validProfile: JsonValue, path: string): boolean {
  return schema.safeParse(writePath(validProfile, path, null)).success;
}
