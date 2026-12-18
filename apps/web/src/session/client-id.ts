import { ClientIdSchema } from "@openresus/protocol";
import type { ClientId } from "@openresus/protocol";

/** Key under which a tab keeps its client ID in `sessionStorage`. */
export const CLIENT_ID_STORAGE_KEY = "openresus.clientId";

/** The part of `Storage` that the client ID needs. */
export interface ClientIdStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Returns the client ID of this tab: the one stored in `storage`, or a new one
 * from `generateUuid` that is stored. The same tab (also after a reload) so
 * gets the same `deviceInstanceId` from the server. A stored value that is not
 * a UUID (storage is external input, TS-61) is replaced.
 *
 * @param storage - The tab's `sessionStorage`.
 * @param generateUuid - Makes a new UUID (`crypto.randomUUID` in the browser).
 */
export function loadClientId(storage: ClientIdStorage, generateUuid: () => string): ClientId {
  const stored = ClientIdSchema.safeParse(storage.getItem(CLIENT_ID_STORAGE_KEY));
  if (stored.success) {
    return stored.data;
  }
  const created = ClientIdSchema.parse(generateUuid());
  storage.setItem(CLIENT_ID_STORAGE_KEY, created);
  return created;
}

/** The part of the browser's `crypto` object that makes a UUID. */
export interface UuidSource {
  /** Makes a UUID; present only in a secure context (HTTPS or `localhost`). */
  readonly randomUUID?: (() => string) | undefined;
  /** Fills the bytes with random values; present in every context. */
  getRandomValues(bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer>;
}

/** Number of random bytes of a UUID. */
const UUID_BYTES = 16;
/** Index of the byte that holds the version in its high nibble. */
const VERSION_BYTE = 6;
/** Index of the byte that holds the variant in its two high bits. */
const VARIANT_BYTE = 8;

function withVersionAndVariant(byte: number, index: number): number {
  if (index === VERSION_BYTE) {
    return (byte & 0x0f) | 0x40;
  }
  if (index === VARIANT_BYTE) {
    return (byte & 0x3f) | 0x80;
  }
  return byte;
}

/**
 * Makes a UUID for the client ID. A secure context has `randomUUID`; a page opened
 * over plain HTTP on a LAN address (a tablet in a training centre) has not, so then
 * the UUID is a random version 4 UUID (RFC 4122 section 4.4) built from
 * `getRandomValues`, which every context has.
 *
 * @param source - The browser's `crypto` object.
 * @returns A UUID in its canonical lower-case form.
 */
export function generateClientUuid(source: UuidSource): string {
  if (source.randomUUID !== undefined) {
    return source.randomUUID();
  }
  const bytes = source.getRandomValues(new Uint8Array(UUID_BYTES));
  const hex = Array.from(bytes, (byte, index) =>
    withVersionAndVariant(byte, index).toString(16).padStart(2, "0"),
  ).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
