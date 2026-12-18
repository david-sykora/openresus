import type { Rng } from "@openresus/kernel";
import { SessionIdSchema } from "@openresus/protocol";
import type {
  CreateSessionRequest,
  CreateSessionResponse,
  EventHistoryQuery,
  EventHistoryResponse,
  LockedDevice,
  SessionCode,
  SessionId,
  SessionInfo,
  SessionPublicInfo,
} from "@openresus/protocol";
import { lockedDevicesOf } from "@openresus/scenario-engine";

import { StorageConflictError } from "../../storage/index.js";
import { resolveScenario } from "../scenarios/scenario-resolver.js";
import {
  generateInstructorToken,
  hashInstructorToken,
  verifyInstructorToken,
} from "./instructor-token.js";
import { generateSessionCode, MAX_CODE_ATTEMPTS } from "./session-code.js";
import { SessionError } from "./session-error.js";

import type { EventLogRepository, SessionRecord, SessionRepository } from "../../storage/index.js";
import type { SecureRandom } from "./secure-random.js";

/** Largest value of the unsigned 32-bit session seed. */
export const MAX_SESSION_SEED = 0xff_ff_ff_ff;

/**
 * Hash that is compared when the session does not exist, so a request for a
 * missing session does the same work as one with a wrong token.
 */
const ABSENT_SESSION_TOKEN_HASH = hashInstructorToken("session-does-not-exist");

/** The part of the session repository the service uses. */
export type SessionStore = Pick<SessionRepository, "create" | "findActiveByCode" | "findById">;

/** The part of the event log repository the service uses. */
export type EventLogReader = Pick<
  EventLogRepository,
  "latestScenarioImport" | "latestSeq" | "listBySession"
>;

/** What {@link createSessionService} needs. */
export interface SessionServiceDeps {
  /** Where sessions are stored. */
  readonly sessions: SessionStore;
  /** Where the event logs of the sessions are stored. */
  readonly eventLog: EventLogReader;
  /** Secure source for codes, tokens and identifiers. */
  readonly random: SecureRandom;
  /** Seeded source for the session seed (not a secret). */
  readonly rng: Rng;
}

/** The session rules visible over REST. All methods are synchronous. */
export interface SessionService {
  /**
   * Creates an `idle` session with a fresh code and instructor token.
   *
   * @param request - The device models the session accepts.
   * @returns The session id, its code and the plain instructor token (the only time it is available).
   * @throws {SessionError} `CODE_SPACE_EXHAUSTED` when no free code was found in {@link MAX_CODE_ATTEMPTS} attempts.
   */
  create(request: CreateSessionRequest): CreateSessionResponse;

  /**
   * Public information a device may read before it joins.
   *
   * @param code - Session code.
   * @returns Allowed devices and status.
   * @throws {SessionError} `SESSION_NOT_FOUND` when no active session has the code.
   */
  getPublicInfo(code: SessionCode): SessionPublicInfo;

  /**
   * Full session information for its instructor.
   *
   * @param sessionId - Session id.
   * @param token - Instructor token the client sent, `undefined` when it sent none.
   * @returns The session information (never the token or its hash).
   * @throws {SessionError} `UNAUTHORIZED` when the token is missing or wrong or
   *   the session does not exist; the cases are not told apart.
   */
  getInfo(sessionId: SessionId, token: string | undefined): SessionInfo;

  /**
   * One page of the event log of a session for its instructor, also when the session has ended
   * (until it is purged).
   *
   * @param sessionId - Session id.
   * @param token - Instructor token the client sent, `undefined` when it sent none.
   * @param query - The entries after `afterSeq`, at most `limit`.
   * @returns The entries in `seq` order, and the `afterSeq` of the next page (`null` on the last page).
   * @throws {SessionError} `UNAUTHORIZED` as for {@link SessionService.getInfo}.
   */
  getEventHistory(
    sessionId: SessionId,
    token: string | undefined,
    query: EventHistoryQuery,
  ): EventHistoryResponse;
}

/**
 * Describes a stored session for its instructor.
 *
 * @param record - The stored session.
 * @returns The session information without secrets.
 */
export function toSessionInfo(record: SessionRecord): SessionInfo {
  return {
    sessionId: record.id,
    sessionCode: record.code,
    status: record.status,
    allowedDevices: record.allowedDevices,
  };
}

/** The allowed models the chosen scenario locks, built-in or imported; none without a scenario (MP-07, SI-09). */
function lockedModels(
  eventLog: Pick<EventLogRepository, "latestScenarioImport">,
  record: SessionRecord,
): LockedDevice[] {
  const definition =
    record.scenarioId === null
      ? undefined
      : resolveScenario(eventLog, record.id, record.scenarioId);
  return definition === undefined ? [] : lockedDevicesOf(definition, record.allowedDevices);
}

/**
 * Describes a stored session for a device that has only the code: the models it accepts and, once
 * the session has a scenario, the ones that cannot run it (MP-07).
 *
 * @param record - The stored session.
 * @param eventLog - The run records, where the imported scenarios of the session are.
 * @returns The public session information.
 */
export function toPublicInfo(
  record: SessionRecord,
  eventLog: Pick<EventLogRepository, "latestScenarioImport">,
): SessionPublicInfo {
  return {
    allowedDevices: record.allowedDevices,
    status: record.status,
    lockedDevices: lockedModels(eventLog, record),
  };
}

/**
 * Checks an instructor's token against a session and returns the stored
 * session. A missing or wrong token and an unknown session are not told apart
 * (the same error, and the same work for an unknown session).
 *
 * @param sessions - Where sessions are stored.
 * @param sessionId - The session the instructor claims to control.
 * @param token - The token the client sent, `undefined` when it sent none.
 * @returns The stored session.
 * @throws {SessionError} `UNAUTHORIZED` when the token is missing or wrong or the session does not exist.
 */
export function authenticateInstructor(
  sessions: Pick<SessionRepository, "findById">,
  sessionId: SessionId,
  token: string | undefined,
): SessionRecord {
  const record = sessions.findById(sessionId);
  const storedHash = record?.instructorTokenHash ?? ABSENT_SESSION_TOKEN_HASH;
  const matches = verifyInstructorToken(token ?? "", storedHash);
  if (record === undefined || token === undefined || !matches) {
    throw new SessionError("UNAUTHORIZED", "Missing or invalid instructor token");
  }
  return record;
}

/**
 * Checks an instructor's token against any session that has not ended (SR-07): the routes that
 * are not about one session (the scenario list) accept the token of any active session. The
 * token is hashed and looked up, and the candidate is compared with the stored hash in constant
 * time.
 *
 * @param sessions - Where sessions are stored.
 * @param token - The token the client sent, `undefined` when it sent none.
 * @throws {SessionError} `UNAUTHORIZED` when the token is missing or belongs to no active session.
 */
export function authenticateAnyInstructor(
  sessions: Pick<SessionRepository, "findActiveByTokenHash">,
  token: string | undefined,
): void {
  const candidates =
    token === undefined ? [] : sessions.findActiveByTokenHash(hashInstructorToken(token));
  const accepted = candidates.some((record) =>
    verifyInstructorToken(token ?? "", record.instructorTokenHash),
  );
  if (!accepted) {
    throw new SessionError("UNAUTHORIZED", "Missing or invalid instructor token");
  }
}

function createWithFreeCode(
  deps: SessionServiceDeps,
  request: CreateSessionRequest,
): CreateSessionResponse {
  const { sessions, random, rng } = deps;
  const instructorToken = generateInstructorToken(random);
  const input = {
    id: SessionIdSchema.parse(random.uuid()),
    instructorTokenHash: hashInstructorToken(instructorToken),
    seed: rng.int(0, MAX_SESSION_SEED),
    scenarioId: null,
    allowedDevices: request.allowedDevices,
  };
  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
    const code = generateSessionCode(random);
    try {
      const record = sessions.create({ ...input, code });
      return { sessionId: record.id, sessionCode: record.code, instructorToken };
    } catch (error: unknown) {
      // Only a taken code is retried (with a new one); every other failure is rethrown.
      if (!(error instanceof StorageConflictError)) {
        throw error;
      }
    }
  }
  throw new SessionError(
    "CODE_SPACE_EXHAUSTED",
    `No free session code found in ${String(MAX_CODE_ATTEMPTS)} attempts`,
  );
}

/**
 * Builds the session rules on top of a session store.
 *
 * @param deps - Store, secure random source and seeded random source.
 * @returns The service.
 */
export function createSessionService(deps: SessionServiceDeps): SessionService {
  return {
    create: (request: CreateSessionRequest): CreateSessionResponse =>
      createWithFreeCode(deps, request),
    getPublicInfo: (code: SessionCode): SessionPublicInfo => {
      const record = deps.sessions.findActiveByCode(code);
      return record === undefined ? notFound() : toPublicInfo(record, deps.eventLog);
    },
    getInfo: (sessionId: SessionId, token: string | undefined): SessionInfo =>
      toSessionInfo(authenticateInstructor(deps.sessions, sessionId, token)),
    getEventHistory: (
      sessionId: SessionId,
      token: string | undefined,
      query: EventHistoryQuery,
    ): EventHistoryResponse => {
      authenticateInstructor(deps.sessions, sessionId, token);
      return readEventHistory(deps.eventLog, sessionId, query);
    },
  };
}

function readEventHistory(
  eventLog: EventLogReader,
  sessionId: SessionId,
  query: EventHistoryQuery,
): EventHistoryResponse {
  const entries = eventLog.listBySession(sessionId, query);
  const last = entries.at(-1);
  // Another page exists only when the log goes on after this page's last entry.
  const hasMore = last !== undefined && last.seq < eventLog.latestSeq(sessionId);
  return { entries: [...entries], nextAfterSeq: hasMore ? last.seq : null };
}

function notFound(): never {
  throw new SessionError("SESSION_NOT_FOUND", "Session not found");
}
