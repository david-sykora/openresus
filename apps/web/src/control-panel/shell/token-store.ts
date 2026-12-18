import { InstructorTokenSchema, SessionIdSchema } from "@openresus/protocol";
import type { InstructorToken, SessionId } from "@openresus/protocol";

import { announceAddressCleaned } from "../../services/analytics/analytics-context.js";
import { controlTokenKey, rememberControlToken } from "./token-key.js";

import type { KeyValueStore } from "../../services/app-services.js";

export { controlTokenKey };

/** A control link fragment `#t=<token>`. */
const HASH_TOKEN = /^#t=([A-Za-z0-9_-]{43})$/u;

function addressWithoutHash(): string {
  return `${window.location.pathname}${window.location.search}`;
}

function dropHash(): void {
  if (window.location.hash.length === 0) {
    return;
  }
  window.history.replaceState(window.history.state, "", addressWithoutHash());
  // The analytics scripts wait for this: they must not see the address before the token is gone (AN-05).
  announceAddressCleaned(window);
}

/**
 * Reads a `#t=` fragment, stores a valid token for `sessionId` and removes the
 * fragment before anything else reads it (CP-01). An invalid session id stores
 * nothing. The token is never logged.
 */
export function takeControlToken(
  sessionIdText: string | undefined,
  store: KeyValueStore,
): InstructorToken | undefined {
  const hash = window.location.hash;
  const sessionId = SessionIdSchema.safeParse(sessionIdText);
  const captured = HASH_TOKEN.exec(hash)?.[1];
  const parsed = captured === undefined ? undefined : InstructorTokenSchema.safeParse(captured);
  dropHash();
  if (!sessionId.success) {
    return undefined;
  }
  if (parsed?.success === true) {
    rememberControlToken(sessionId.data, parsed.data, store);
  }
  const stored = InstructorTokenSchema.safeParse(store.getItem(controlTokenKey(sessionId.data)));
  return stored.success ? stored.data : undefined;
}

/** The session id of the route, when it is one. */
export function readSessionId(sessionIdText: string | undefined): SessionId | undefined {
  const parsed = SessionIdSchema.safeParse(sessionIdText);
  return parsed.success ? parsed.data : undefined;
}
