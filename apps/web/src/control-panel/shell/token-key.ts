import type { InstructorToken, SessionId } from "@openresus/protocol";

import type { KeyValueStore } from "../../services/app-services.js";

/** Storage key of the instructor token of one session (CP-01). Tab storage only. */
export function controlTokenKey(sessionId: SessionId): string {
  return `openresus.controlPanel.token.v1.${sessionId}`;
}

/**
 * Stores the instructor token of a session in the tab storage (CP-01). The route that reads a `#t=`
 * fragment and the landing page that creates a training both call it, so the key and the store are one
 * place. The token is never logged.
 *
 * @param sessionId - The session the token belongs to.
 * @param token - The instructor token.
 * @param store - The tab storage.
 */
export function rememberControlToken(
  sessionId: SessionId,
  token: InstructorToken,
  store: KeyValueStore,
): void {
  store.setItem(controlTokenKey(sessionId), token);
}
