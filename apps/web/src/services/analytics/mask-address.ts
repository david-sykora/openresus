import { SessionCodeSchema } from "@openresus/protocol";

/** Base that lets the URL parser read a path without an origin; it never leaves this module. */
const PLACEHOLDER_ORIGIN = "https://placeholder.invalid";

/** A scheme at the start of an address: the address is absolute. */
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/u;

/** Characters that can be part of an instructor token (URL-safe base64). */
const NOT_TOKEN_CHARACTER = /[^A-Za-z0-9_-]+/u;

/** Length of an instructor token in characters (32 bytes, base64url). */
const TOKEN_LENGTH = 43;

/** A session id: a UUID. */
const UUID = /[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}/u;

/** The fields of a payload that hold an address. */
const ADDRESS_FIELDS: readonly string[] = ["url", "referrer"];

/** The field of a payload that holds the website id, a UUID by design. */
const WEBSITE_FIELD = "website";

/** What `maskPath` makes of the path segments after the first one; `undefined` leaves the path as it is. */
type SegmentRule = (second: string, third: string) => string | undefined;

function maskDevicePath(second: string, third: string): string | undefined {
  if (second === "") {
    return undefined;
  }
  return third === "" ? "/d/:code" : "/d/:code/:deviceId";
}

function maskControlPath(second: string, third: string): string | undefined {
  if (second === "") {
    return undefined;
  }
  return third === "setup" ? "/control/:sessionId/setup" : "/control/:sessionId";
}

function maskDevPath(second: string, third: string): string | undefined {
  return second === "instructor" && third !== "" ? "/dev/instructor/:sessionId" : undefined;
}

const SEGMENT_RULES: ReadonlyMap<string, SegmentRule> = new Map<string, SegmentRule>([
  ["d", maskDevicePath],
  ["control", maskControlPath],
  ["dev", maskDevPath],
]);

/**
 * Rewrites the path of a page that belongs to a session to its pattern: `/d/:code`,
 * `/d/:code/:deviceId`, `/control/:sessionId/setup`, `/control/:sessionId` and
 * `/dev/instructor/:sessionId`. Anything after the pattern is dropped with it. Other paths stay.
 */
function maskPath(path: string): string {
  const [, first = "", second = "", third = ""] = path.split("/");
  return SEGMENT_RULES.get(first)?.(second, third) ?? path;
}

/**
 * Masks one address (AN-06): the fragment and the query go, and the path of a page that belongs to a
 * session is rewritten to its pattern. An address with an origin keeps it; a path stays a path.
 *
 * @param address - A page address or a path, as the tracker reports it.
 * @returns The masked address, or `undefined` when it is not an address at all.
 */
export function maskAddress(address: string): string | undefined {
  if (address === "") {
    return "";
  }
  let parsed: URL;
  try {
    parsed = new URL(address, PLACEHOLDER_ORIGIN);
  } catch {
    // Not an address the browser could have opened: the caller drops the payload.
    return undefined;
  }
  const path = maskPath(parsed.pathname);
  return SCHEME.test(address) ? `${parsed.origin}${path}` : path;
}

/** Whether a path segment of a masked address is a session code. */
function hasSessionCode(address: string): boolean {
  return address.split("/").some((segment) => SessionCodeSchema.safeParse(segment).success);
}

/** Whether a text holds a token, a session id or a `#t=` fragment. */
function hasSecret(text: string): boolean {
  return (
    text.includes("#t=") ||
    UUID.test(text) ||
    text.split(NOT_TOKEN_CHARACTER).some((part) => part.length === TOKEN_LENGTH)
  );
}

/** What the tracker hands to `beforeSend` and takes back: a record, or a falsy value to cancel the send. */
export type BeforeSendResult = Readonly<Record<string, unknown>> | false;

/** The payload as a record, or `undefined` when it is not one. */
function recordOf(payload: unknown): Readonly<Record<string, unknown>> | undefined {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return undefined;
  }
  return Object.fromEntries(Object.entries(payload));
}

/** Masks `url` and `referrer`; `undefined` when one of them cannot be masked or still holds a code. */
function maskAddresses(
  record: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> | undefined {
  const entries: (readonly [string, unknown])[] = [];
  for (const [key, value] of Object.entries(record)) {
    if (!ADDRESS_FIELDS.includes(key) || typeof value !== "string") {
      entries.push([key, value]);
      continue;
    }
    const address = maskAddress(value);
    if (address === undefined || hasSessionCode(address)) {
      return undefined;
    }
    entries.push([key, address]);
  }
  return Object.fromEntries(entries);
}

/** The text of a payload for the last check; the website id is left out. */
function textOf(record: Readonly<Record<string, unknown>>): string | undefined {
  const rest = Object.fromEntries(Object.entries(record).filter(([key]) => key !== WEBSITE_FIELD));
  try {
    return JSON.stringify(rest);
  } catch {
    // A payload that cannot be written out cannot be checked either, so it is not sent.
    return undefined;
  }
}

/**
 * The `beforeSend` hook of the tracker (AN-06): rewrites `url` and `referrer` of every
 * payload and cancels the send of a payload that still holds a token, a session id, a session code
 * or a `#t=` fragment. It is pure.
 *
 * @param _type - The kind of payload (`event`, `identify`, ...); every kind is treated the same.
 * @param payload - What the tracker is about to send.
 * @returns The masked payload, or `false` to cancel the send.
 */
export function beforeSend(_type: unknown, payload: unknown): BeforeSendResult {
  const record = recordOf(payload);
  const masked = record === undefined ? undefined : maskAddresses(record);
  const text = masked === undefined ? undefined : textOf(masked);
  if (masked === undefined || text === undefined || hasSecret(text)) {
    return false;
  }
  return masked;
}
