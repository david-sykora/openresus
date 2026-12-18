import { InstructorTokenSchema } from "@openresus/protocol";
import type { SessionId } from "@openresus/protocol";

import { controlTokenKey } from "../shell/token-store.js";
import { createProfileApi } from "./profile-api.js";

import type { KeyValueStore } from "../../services/app-services.js";
import type { ProfileApi } from "./profile-api.js";
import type { ProfileTransport } from "./profile-transport.js";

/**
 * The setup profile service of a session, with the instructor token of this tab.
 *
 * @param store - The tab's session storage, where the token lives (CP-01).
 * @param transport - Sends the requests.
 * @param sessionId - The session id.
 * @returns The service, or `undefined` when the tab holds no valid token.
 */
export function sessionProfileApi(
  store: KeyValueStore,
  transport: ProfileTransport,
  sessionId: SessionId | undefined,
): ProfileApi | undefined {
  if (sessionId === undefined) {
    return undefined;
  }
  const token = InstructorTokenSchema.safeParse(store.getItem(controlTokenKey(sessionId)));
  return token.success ? createProfileApi({ transport, sessionId, token: token.data }) : undefined;
}
