import { z } from "zod";

/** Constraint that keeps a payload from declaring its own `type` field. */
export interface PayloadWithoutType {
  readonly type?: never;
}

/** The `type` discriminator that {@link typedObject} adds to a payload. */
export interface TypeMarker<TType extends string> {
  readonly type: z.ZodLiteral<TType>;
}

/** Shape of a payload with the `type` discriminator added. */
export type TypedShape<TType extends string, TShape extends z.ZodRawShape> = TypeMarker<TType> &
  TShape;

/** Schema type returned by {@link typedObject}. */
export type TypedObjectSchema<TType extends string, TShape extends z.ZodRawShape> = z.ZodObject<
  TypedShape<TType, TShape>,
  z.core.$strict
>;

/**
 * Builds a member of a discriminated union: the fields of a payload schema
 * plus the literal `type` discriminator. The payload schema stays usable on
 * its own (the event log stores payloads without the `type`).
 *
 * @param type - Value of the discriminator.
 * @param payload - Object schema of the member's fields (must not declare `type`).
 * @returns A strict object schema with `type` and the payload fields.
 */
export function typedObject<
  TType extends string,
  TShape extends z.ZodRawShape & PayloadWithoutType,
>(type: TType, payload: z.ZodObject<TShape>): TypedObjectSchema<TType, TShape> {
  return z.strictObject({ type: z.literal(type), ...payload.shape });
}
