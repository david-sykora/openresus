import type {
  ImportedScenario,
  ImportedScenariosResponse,
  ScenarioImportRequest,
  SessionId,
} from "@openresus/protocol";
import { parseImportedDefinition } from "@openresus/scenario-engine";
import type { ScenarioReferences } from "@openresus/scenario-engine";

import { SessionError } from "../sessions/session-error.js";
import { authenticateInstructor } from "../sessions/session-service.js";
import { ScenarioError } from "./scenario-error.js";
import { importScenarioFile } from "./scenario-import.js";

import type { EventLogRepository, SessionRecord, SessionRepository } from "../../storage/index.js";
import type { ImportResult } from "./scenario-import.js";

/** What {@link createScenarioImportService} needs. */
export interface ScenarioImportDeps {
  /** Where the sessions and their instructor tokens are. */
  readonly sessions: Pick<SessionRepository, "findById">;
  /** The run records, for the list of the imports of a session. */
  readonly eventLog: Pick<EventLogRepository, "scenarioImports">;
  /** The rhythm ids and vital names of the patient model, built once on the server (SI-04). */
  readonly references: ScenarioReferences;
}

/** The request of an instructor that passed the checks of {@link ScenarioImportService.check}. */
export interface CheckedImport {
  /** The stored session. */
  readonly record: SessionRecord;
  /** The file name as the client sent it. */
  readonly fileName: string;
  /** The scenario to store, or the problems of the file. */
  readonly result: ImportResult;
}

/** The scenario import of a session over REST (SI-01, SI-05, SI-11). All methods are synchronous. */
export interface ScenarioImportService {
  /**
   * Checks the instructor and the body of an import and parses the text of the file. Nothing is
   * stored: the caller stores a file that can be imported (see `selectImportedScenario`).
   *
   * @param sessionId - The session.
   * @param token - The token the client sent, `undefined` when it sent none.
   * @param body - The body as Fastify validated it (`ScenarioImportRequestSchema`, which counts the UTF-8 bytes).
   * @returns The session, the file name and the outcome of the parse.
   * @throws {SessionError} `SESSION_NOT_FOUND` for an unknown session, `UNAUTHORIZED` for a missing or wrong token.
   * @throws {ScenarioError} `SESSION_ENDED` for a session that has ended.
   */
  check(
    sessionId: SessionId,
    token: string | undefined,
    body: ScenarioImportRequest,
  ): CheckedImport;

  /**
   * The scenarios a session imported, each id once from its newest entry, newest first.
   *
   * @param sessionId - The session.
   * @param token - The token the client sent, `undefined` when it sent none.
   * @returns The imports with their definitions; empty when there is none.
   * @throws {SessionError} `SESSION_NOT_FOUND` for an unknown session, `UNAUTHORIZED` for a missing or wrong token.
   */
  list(sessionId: SessionId, token: string | undefined): ImportedScenariosResponse;
}

function authenticate(
  deps: ScenarioImportDeps,
  sessionId: SessionId,
  token: string | undefined,
): SessionRecord {
  if (deps.sessions.findById(sessionId) === undefined) {
    throw new SessionError("SESSION_NOT_FOUND", "Session not found");
  }
  return authenticateInstructor(deps.sessions, sessionId, token);
}

function importsOf(deps: ScenarioImportDeps, sessionId: SessionId): readonly ImportedScenario[] {
  const seen = new Set<string>();
  const imports: ImportedScenario[] = [];
  for (const entry of deps.eventLog.scenarioImports(sessionId).toReversed()) {
    if (entry.type !== "scenarioImported") {
      continue;
    }
    const { scenarioId, fileName, languages, warnings, definition } = entry.payload;
    // An entry whose definition is no valid scenario file cannot be played; it is not offered again.
    if (!seen.has(scenarioId) && parseImportedDefinition(definition) !== undefined) {
      seen.add(scenarioId);
      imports.push({ scenarioId, fileName, languages, warnings, definition });
    }
  }
  return imports;
}

/**
 * Builds the scenario import of the REST layer.
 *
 * @param deps - Sessions, run records and the references of the validator.
 * @returns The service.
 */
export function createScenarioImportService(deps: ScenarioImportDeps): ScenarioImportService {
  return {
    check: (
      sessionId: SessionId,
      token: string | undefined,
      body: ScenarioImportRequest,
    ): CheckedImport => {
      const record = authenticate(deps, sessionId, token);
      if (record.status === "ended") {
        throw new ScenarioError("SESSION_ENDED", "The session has ended");
      }
      return {
        record,
        fileName: body.fileName,
        result: importScenarioFile(body.source, deps.references),
      };
    },
    list: (sessionId: SessionId, token: string | undefined): ImportedScenariosResponse => {
      authenticate(deps, sessionId, token);
      return { imports: [...importsOf(deps, sessionId)] };
    },
  };
}
