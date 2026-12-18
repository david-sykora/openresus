import { ApiErrorSchema, CreateSessionResponseSchema, DeviceIdSchema } from "@openresus/protocol";
import type { CreateSessionResponse, DeviceId } from "@openresus/protocol";

import { TRAINING_CREATED_EVENT } from "../services/analytics/event-names.js";
import { parseOrDrop } from "../session/payload-validation.js";

import type { AnalyticsSink } from "../services/analytics/analytics-sink.js";
import type { HttpPost } from "../services/app-services.js";
import type { SessionLogger } from "../session/session-logger.js";

/** Why a session was not created. */
export type CreateSessionError = "rateLimited" | "network" | "rejected";

/** A created session. The token is never logged. */
export interface CreatedSession {
  readonly session: CreateSessionResponse;
}

/** The session was created. */
export interface CreateSessionSuccess {
  readonly ok: true;
  readonly created: CreatedSession;
}

/** The session was not created. */
export interface CreateSessionFailure {
  readonly ok: false;
  readonly error: CreateSessionError;
}

/** Outcome of {@link createSession}. */
export type CreateSessionResult = CreateSessionSuccess | CreateSessionFailure;

const HTTP_CREATED = 201;

/** Status and parsed JSON body of an answer. */
interface RawAnswer {
  readonly status: number;
  readonly body: unknown;
}

async function readPost(
  httpPost: HttpPost,
  deviceIds: readonly DeviceId[],
  logger: SessionLogger,
): Promise<RawAnswer | "network"> {
  try {
    const response = await httpPost("/api/sessions", { body: { allowedDevices: deviceIds } });
    return { status: response.status, body: await response.json() };
  } catch {
    // The network failed, or the body was not JSON.
    logger.warn("The session could not be created");
    return "network";
  }
}

function errorOf(status: number, body: unknown, logger: SessionLogger): CreateSessionError {
  const apiError = parseOrDrop(
    ApiErrorSchema,
    body,
    logger,
    `POST /api/sessions (${String(status)})`,
  );
  return apiError?.error === "rateLimited" ? "rateLimited" : "rejected";
}

/**
 * Creates a session that allows the given device models.
 * The answer is validated; the token is not logged. The promise never rejects.
 *
 * @param httpPost - Sends the request.
 * @param deviceIds - Every device model the app can run.
 * @param logger - Receives a failed or invalid answer.
 * @param analytics - Told that a training was created, after the answer passed its schema (AE-04);
 *   nothing when omitted.
 */
export async function createSession(
  httpPost: HttpPost,
  deviceIds: readonly DeviceId[],
  logger: SessionLogger,
  analytics?: AnalyticsSink,
): Promise<CreateSessionResult> {
  const answer = await readPost(httpPost, deviceIds, logger);
  if (answer === "network") {
    return { ok: false, error: "network" };
  }
  if (answer.status !== HTTP_CREATED) {
    return { ok: false, error: errorOf(answer.status, answer.body, logger) };
  }
  const session = parseOrDrop(
    CreateSessionResponseSchema,
    answer.body,
    logger,
    "POST /api/sessions",
  );
  if (session === undefined) {
    return { ok: false, error: "rejected" };
  }
  // The creator is the instructor of the training; its events carry the reference from now on (AE-05).
  analytics?.joinTraining("instructor", session.sessionId);
  analytics?.track(TRAINING_CREATED_EVENT);
  return { ok: true, created: { session } };
}

/**
 * Creates a session that allows every device model of the protocol. The registry of the app
 * has the same models; the landing page does not load it to create a session (LB-04).
 *
 * @param httpPost - Sends the request.
 * @param logger - Receives a failed or invalid answer.
 * @param analytics - Told that a training was created; nothing when omitted.
 */
export function createSessionForAllDevices(
  httpPost: HttpPost,
  logger: SessionLogger,
  analytics?: AnalyticsSink,
): Promise<CreateSessionResult> {
  return createSession(httpPost, DeviceIdSchema.options, logger, analytics);
}
