import { InstructorTokenSchema, SessionIdSchema } from "@openresus/protocol";
import type { InstructorToken, SessionId } from "@openresus/protocol";

/** Name of the URL fragment parameter that carries the instructor token. */
export const TOKEN_FRAGMENT_KEY = "t";

/** What the address of the developer instructor page names. */
export interface InstructorAddress {
  readonly sessionId: SessionId;
  readonly token: InstructorToken;
}

/**
 * Reads the session and the instructor token of the developer instructor page: the session ID from
 * the route parameter and the token from the URL fragment `#t=<token>`. The fragment is never sent
 * to a server and never logged (SE-08).
 *
 * @param rawSessionId - The route parameter `sessionId`.
 * @param hash - The URL fragment with its `#`, as `location.hash` has it.
 * @returns The address, or `undefined` when the session ID or the token is missing or malformed.
 */
export function parseInstructorAddress(
  rawSessionId: string | undefined,
  hash: string,
): InstructorAddress | undefined {
  const sessionId = SessionIdSchema.safeParse(rawSessionId);
  const token = InstructorTokenSchema.safeParse(
    new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash).get(TOKEN_FRAGMENT_KEY),
  );
  return sessionId.success && token.success
    ? { sessionId: sessionId.data, token: token.data }
    : undefined;
}
