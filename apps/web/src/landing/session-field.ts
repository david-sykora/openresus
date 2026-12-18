/** Characters of a session code, matching the protocol. */
const CODE_LENGTH = 6;

/** Longest text the field keeps when it holds anything but a code, for example a device link (LN-28). */
const LINK_CANDIDATE_LENGTH = 200;

const CODE_CHARACTERS = /^[A-Z0-9]*$/u;

/**
 * The code field: no spaces, upper case. A value of letters and digits only is a code and is cut at
 * six characters; any other value is a link candidate, for example a scanned device link, and
 * is kept up to 200 characters (LN-28).
 */
export function sessionFieldValue(raw: string): string {
  const value = raw.replaceAll(/\s/gu, "").toUpperCase();
  return CODE_CHARACTERS.test(value)
    ? value.slice(0, CODE_LENGTH)
    : value.slice(0, LINK_CANDIDATE_LENGTH);
}
