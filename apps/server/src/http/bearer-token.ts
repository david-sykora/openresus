const BEARER_SCHEME = "bearer";

/**
 * Reads the token of an `Authorization: Bearer <token>` header.
 *
 * The scheme is case-insensitive (RFC 9110); the header must be the scheme, a
 * single space and a non-empty token without spaces. The token is not
 * validated here: any string is compared with the stored hash, so a malformed
 * token is simply wrong.
 *
 * @param header - Value of the `Authorization` header, `undefined` when absent.
 * @returns The token, or `undefined` when the header is absent or not a bearer credential.
 */
export function parseBearerToken(header: string | undefined): string | undefined {
  if (header === undefined) {
    return undefined;
  }
  const parts = header.split(" ");
  const [scheme, token] = parts;
  if (parts.length !== 2 || scheme?.toLowerCase() !== BEARER_SCHEME) {
    return undefined;
  }
  return token === undefined || token === "" ? undefined : token;
}
