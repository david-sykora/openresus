import { SetupProfileListResponseSchema } from "@openresus/protocol";
import type { SetupProfileSummary } from "@openresus/protocol";

import { parseOrDrop } from "../../session/payload-validation.js";

import type { HttpGet } from "../../services/app-services.js";
import type { SessionLogger } from "../../session/session-logger.js";

const HTTP_OK = 200;

/**
 * Lists the setup profiles of one model. The token travels only in the
 * `Authorization` header and is never logged. A failure returns `undefined`.
 *
 * @param httpGet - Sends the request.
 * @param sessionId - The session id.
 * @param deviceId - The device model id.
 * @param token - The instructor token. Never logged.
 * @param logger - Receives a failed or invalid answer.
 */
export async function loadSetupProfiles(
  httpGet: HttpGet,
  sessionId: string,
  deviceId: string,
  token: string,
  logger: SessionLogger,
): Promise<readonly SetupProfileSummary[] | undefined> {
  const path =
    `/api/sessions/${encodeURIComponent(sessionId)}` +
    `/setup-profiles?deviceId=${encodeURIComponent(deviceId)}`;
  try {
    const response = await httpGet(path, { headers: { Authorization: `Bearer ${token}` } });
    const body: unknown = await response.json();
    if (response.status !== HTTP_OK) {
      logger.warn("The setup profile list was refused", { status: response.status });
      return undefined;
    }
    return parseOrDrop(SetupProfileListResponseSchema, body, logger, "GET setup profiles")
      ?.profiles;
  } catch {
    // The network failed or the body was not JSON.
    logger.warn("The setup profile list failed", { deviceId });
    return undefined;
  }
}
