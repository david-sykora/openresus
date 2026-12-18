import { isJsonObject } from "./json-value.js";

import type { JsonObject, JsonValue } from "./json-value.js";

/** The member of a JSON object, found by comparing names so a key is never used as a property name. */
function member(object: JsonObject, key: string): JsonValue | undefined {
  for (const [name, value] of Object.entries(object)) {
    if (name === key) {
      return value;
    }
  }
  return undefined;
}

/**
 * Reads the value at a dot path of a setup profile.
 *
 * @param profile - The profile (or any JSON value).
 * @param path - Dot path, for example `monitoring.channel2`.
 * @returns The value, or `undefined` when a segment is missing.
 */
export function readPath(profile: JsonValue, path: string): JsonValue | undefined {
  let current: JsonValue | undefined = profile;
  for (const segment of path.split(".")) {
    if (!isJsonObject(current)) {
      return undefined;
    }
    current = member(current, segment);
  }
  return current;
}

function withSegment(
  base: JsonValue | undefined,
  segments: readonly string[],
  value: JsonValue,
): JsonValue {
  const [head, ...rest] = segments;
  if (head === undefined) {
    return value;
  }
  const object: JsonObject = isJsonObject(base) ? base : {};
  return { ...object, [head]: withSegment(member(object, head), rest, value) };
}

/**
 * Copies a setup profile with one value replaced. The profile itself is not changed.
 *
 * @param profile - The profile.
 * @param path - Dot path of the leaf to replace.
 * @param value - The new value.
 * @returns The new profile.
 */
export function writePath(profile: JsonValue, path: string, value: JsonValue): JsonValue {
  return withSegment(profile, path.split("."), value);
}

/**
 * Whether two JSON values are equal, comparing objects by their members and arrays by their items.
 *
 * @param left - A JSON value, or `undefined` for a missing one.
 * @param right - A JSON value, or `undefined` for a missing one.
 * @returns True when they are equal.
 */
export function jsonEqual(left: JsonValue | undefined, right: JsonValue | undefined): boolean {
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length && left.every((item, index) => jsonEqual(item, right.at(index)))
    );
  }
  if (isJsonObject(left) && isJsonObject(right)) {
    const keys = Object.keys(left);
    return (
      keys.length === Object.keys(right).length &&
      keys.every((key) => jsonEqual(member(left, key), member(right, key)))
    );
  }
  return left === right;
}
