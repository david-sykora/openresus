import { ApiErrorSchema, SessionPublicInfoSchema } from "@openresus/protocol";
import type { SessionCode, SessionPublicInfo } from "@openresus/protocol";

import { parseOrDrop } from "./payload-validation.js";

import type { HttpGet } from "../services/app-services.js";
import type { SessionLogger } from "./session-logger.js";

/**
 * Why the public information of a session could not be read.
 *
 * - `notFound`: no session has this code.
 * - `sessionEnded`: the session exists but has ended.
 * - `invalidCode`: the server did not accept the code.
 * - `rateLimited`: too many requests.
 * - `unavailable`: the server did not answer, or not with what the protocol says.
 */
export type PublicInfoError =
  "notFound" | "sessionEnded" | "invalidCode" | "rateLimited" | "unavailable";

/** The public information was read. */
export interface PublicInfoSuccess {
  readonly ok: true;
  readonly info: SessionPublicInfo;
}

/** The public information could not be read. */
export interface PublicInfoFailure {
  readonly ok: false;
  readonly error: PublicInfoError;
}

/** Outcome of {@link fetchPublicSessionInfo}. */
export type PublicInfoResult = PublicInfoSuccess | PublicInfoFailure;

const HTTP_OK = 200;

/** Status and parsed JSON body of an answer. */
interface RawAnswer {
  readonly status: number;
  readonly body: unknown;
}

/** Reads the body as JSON; `undefined` when the request or the parsing failed. */
async function readBody(
  httpGet: HttpGet,
  path: string,
  logger: SessionLogger,
): Promise<RawAnswer | undefined> {
  try {
    const response = await httpGet(path);
    return { status: response.status, body: await response.json() };
  } catch {
    // A network failure or a body that is not JSON: the caller reports the server as unavailable.
    logger.warn("The public session request failed", { path });
    return undefined;
  }
}

function errorOf(status: number, body: unknown, logger: SessionLogger): PublicInfoError {
  const apiError = parseOrDrop(
    ApiErrorSchema,
    body,
    logger,
    `GET public session (${String(status)})`,
  );
  const code = apiError?.error;
  if (code === "notFound") {
    return "notFound";
  }
  if (code === "invalidPayload") {
    return "invalidCode";
  }
  if (code === "rateLimited") {
    return "rateLimited";
  }
  return "unavailable";
}

/**
 * Reads what a device may know before it joins: `GET /api/sessions/:code/public`.
 * The answer is validated with the protocol schemas; the promise never rejects.
 *
 * @param httpGet - Sends the request.
 * @param code - The session code.
 * @param logger - Receives the entry for a failed or invalid answer.
 */
export async function fetchPublicSessionInfo(
  httpGet: HttpGet,
  code: SessionCode,
  logger: SessionLogger,
): Promise<PublicInfoResult> {
  const answer = await readBody(
    httpGet,
    `/api/sessions/${encodeURIComponent(code)}/public`,
    logger,
  );
  if (answer === undefined) {
    return { ok: false, error: "unavailable" };
  }
  if (answer.status !== HTTP_OK) {
    return { ok: false, error: errorOf(answer.status, answer.body, logger) };
  }
  const info = parseOrDrop(SessionPublicInfoSchema, answer.body, logger, "GET public session");
  if (info === undefined) {
    return { ok: false, error: "unavailable" };
  }
  return info.status === "ended" ? { ok: false, error: "sessionEnded" } : { ok: true, info };
}
