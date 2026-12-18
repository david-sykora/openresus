import type { SetupProfileDetailResponse } from "@openresus/protocol";

/** A JSON value: what a setup profile is made of before its schema has parsed it. */
export type JsonValue = SetupProfileDetailResponse["profile"];

/** A JSON object, the shape of a whole setup profile or of one of its groups. */
export type JsonObject = Extract<JsonValue, Readonly<Record<string, unknown>>>;

/**
 * Whether a JSON value is an object (not an array and not `null`).
 *
 * @param value - Any JSON value.
 * @returns True for an object.
 */
export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
