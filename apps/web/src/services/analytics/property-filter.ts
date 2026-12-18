import { CUSTOM_SETUP_PROFILE_ID_PREFIX } from "@openresus/protocol";

import { ALLOWED_PROPERTY_KEYS } from "./property-allowlist.js";

/** The most properties one event carries, those added by the sink (`role`, `trainingRef`, `count`) included. */
export const MAX_EVENT_PROPERTIES = 20;

/** How many properties of the message are kept: the rest of the limit is for `role`, `trainingRef` and `count`. */
export const MAX_MESSAGE_PROPERTIES = MAX_EVENT_PROPERTIES - 3;

/** A value that is sent: a boolean, a finite number, or a short text of a few safe characters. */
export type PropertyValue = string | number | boolean;

/** The properties of one event after the allowlist, in a stable order. */
export type SentProperties = Readonly<Record<string, PropertyValue>>;

// A catalogue key, a unit, a mode: letters and digits, with `.`, `_`, `:` and `-` inside. A space, a
// quote or a symbol makes a text something a person wrote, and it is not sent.
const IDENTIFIER_VALUE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/u;

const ALLOWED_KEYS: ReadonlySet<string> = new Set(ALLOWED_PROPERTY_KEYS);

/**
 * Whether a value may be sent: a boolean, a finite number or an identifier text.
 *
 * @param value - Any value of a message.
 */
export function isSendableValue(value: unknown): value is PropertyValue {
  if (typeof value === "boolean") {
    return true;
  }
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  return typeof value === "string" && IDENTIFIER_VALUE.test(value);
}

function byKey(
  left: readonly [string, PropertyValue],
  right: readonly [string, PropertyValue],
): number {
  if (left[0] === right[0]) {
    return 0;
  }
  return left[0] < right[0] ? -1 : 1;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The fields of a message with the keys of one nested level joined by a dot; deeper levels stay objects. */
function flatten(
  properties: Readonly<Record<string, unknown>>,
): readonly (readonly [string, unknown])[] {
  const fields: (readonly [string, unknown])[] = [];
  for (const [key, value] of Object.entries(properties)) {
    if (isRecord(value)) {
      for (const [inner, innerValue] of Object.entries(value)) {
        fields.push([`${key}.${inner}`, innerValue]);
      }
    } else {
      fields.push([key, value]);
    }
  }
  return fields;
}

/** The value sent for the id of a custom setup profile, which holds a UUID (AE-03). */
export const CUSTOM_PROFILE_VALUE = "custom";

/**
 * The value of a field as it is sent: the id of a custom setup profile becomes
 * {@link CUSTOM_PROFILE_VALUE}, as its UUID would make `beforeSend` cancel the whole event (AE-02).
 */
function sentValueOf(key: string, value: unknown): unknown {
  return key === "profileId" &&
    typeof value === "string" &&
    value.startsWith(CUSTOM_SETUP_PROFILE_ID_PREFIX)
    ? CUSTOM_PROFILE_VALUE
    : value;
}

/**
 * The properties of a message that may be sent (AE-03): the allowed keys whose value is a
 * boolean, a finite number or an identifier text. Everything else, free text, arrays, objects deeper
 * than one level, ids of sessions and device instances, codes and tokens, is dropped. The result is in
 * the order of the keys, at most {@link MAX_MESSAGE_PROPERTIES} long. The id of a custom setup
 * profile is sent as `custom`.
 *
 * @param properties - The fields of a protocol message, or the properties of a lifecycle event; anything
 *   that is not an object gives no properties.
 * @returns The properties to send.
 */
export function filterProperties(properties: unknown): SentProperties {
  const kept: (readonly [string, PropertyValue])[] = [];
  for (const [key, raw] of isRecord(properties) ? flatten(properties) : []) {
    const value = sentValueOf(key, raw);
    if (ALLOWED_KEYS.has(key) && isSendableValue(value)) {
      kept.push([key, value]);
    }
  }
  kept.sort(byKey);
  return Object.fromEntries(kept.slice(0, MAX_MESSAGE_PROPERTIES));
}
