import type { SessionCode } from "@openresus/protocol";

import { fetchPublicSessionInfo } from "../session/public-session-api.js";
import { sessionCodeFromFieldValue } from "./device-link.js";

import type { HttpGet } from "../services/app-services.js";
import type { PublicInfoError } from "../session/public-session-api.js";
import type { SessionLogger } from "../session/session-logger.js";

/** Why a typed code did not open a device. */
export type JoinSessionError = "invalidCode" | "notFound" | "ended" | "rateLimited" | "network";

/** A code that names a running session. */
export interface JoinSessionSuccess {
  readonly ok: true;
  readonly code: SessionCode;
}

/** The code did not open a device. */
export interface JoinSessionFailure {
  readonly ok: false;
  readonly error: JoinSessionError;
}

/** Outcome of {@link lookupSessionCode}. */
export type JoinSessionResult = JoinSessionSuccess | JoinSessionFailure;

/** Trims and upper-cases a typed session code before it is validated. */
export function normaliseSessionCode(raw: string): string {
  return raw.trim().toUpperCase();
}

function joinError(error: PublicInfoError): JoinSessionError {
  switch (error) {
    case "notFound":
      return "notFound";
    case "sessionEnded":
      return "ended";
    case "invalidCode":
      return "invalidCode";
    case "rateLimited":
      return "rateLimited";
    case "unavailable":
      return "network";
    default: {
      const unexpected: never = error;
      return unexpected;
    }
  }
}

/**
 * Checks a typed or scanned code and reads the public session (LN-30). The field value is a
 * code or a device link (LN-29); a value without a code is not sent. When the value was a link,
 * `onCode` receives the code before the request, so the field can show what is looked up. The
 * promise never rejects.
 *
 * @param httpGet - Sends the public request.
 * @param raw - The field value, before normalisation.
 * @param logger - Receives a failed or invalid answer.
 * @param onCode - Called with the code of a link before the lookup; not called for a bare code.
 */
export async function lookupSessionCode(
  httpGet: HttpGet,
  raw: string,
  logger: SessionLogger,
  onCode?: (code: SessionCode) => void,
): Promise<JoinSessionResult> {
  const code = sessionCodeFromFieldValue(raw);
  if (code === undefined) {
    return { ok: false, error: "invalidCode" };
  }
  if (normaliseSessionCode(raw) !== code) {
    onCode?.(code);
  }
  const info = await fetchPublicSessionInfo(httpGet, code, logger);
  return info.ok ? { ok: true, code } : { ok: false, error: joinError(info.error) };
}
