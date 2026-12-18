/** The text the session id is hashed with, so the reference is of this product and of nothing else. */
export const TRAINING_REF_PREFIX = "openresus-training:";

/** How many hexadecimal characters of the SHA-256 digest the reference keeps (64 bits). */
export const TRAINING_REF_LENGTH = 16;

/** The part of Web Crypto the reference needs: `crypto.subtle.digest`. */
export interface DigestApi {
  digest(algorithm: "SHA-256", data: BufferSource): Promise<ArrayBuffer>;
}

function isDigestApi(value: unknown): value is DigestApi {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof Reflect.get(value, "digest") === "function"
  );
}

/**
 * Web Crypto of the page, or `undefined` where there is none (an `http:` page that is not `localhost`).
 *
 * @param scope - The global object of the page.
 */
export function digestApiOf(scope: object): DigestApi | undefined {
  const crypto: unknown = Reflect.get(scope, "crypto");
  const subtle: unknown =
    typeof crypto === "object" && crypto !== null ? Reflect.get(crypto, "subtle") : undefined;
  return isDigestApi(subtle) ? subtle : undefined;
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * The reference of a training (AE-05): the first {@link TRAINING_REF_LENGTH} lower-case hex
 * characters of the SHA-256 of `openresus-training:` and the session id. It links the events of the
 * instructor and the devices of one training and cannot be used to join it, because the session id
 * cannot be computed back from it. The promise never rejects.
 *
 * @param sessionId - The id of the session.
 * @param digester - Web Crypto; `undefined` without it.
 * @returns The reference, or `undefined` without Web Crypto or when the digest fails.
 */
export async function trainingRefOf(
  sessionId: string,
  digester: DigestApi | undefined,
): Promise<string | undefined> {
  if (digester === undefined) {
    return undefined;
  }
  try {
    const bytes = new TextEncoder().encode(`${TRAINING_REF_PREFIX}${sessionId}`);
    const digest = await digester.digest("SHA-256", bytes);
    return hex(new Uint8Array(digest)).slice(0, TRAINING_REF_LENGTH);
  } catch {
    // The browser refused the digest: the events go without a reference, the app is not affected.
    return undefined;
  }
}
