import {
  ApiErrorSchema,
  MAX_IMPORT_FILE_NAME_LENGTH,
  MAX_SCENARIO_IMPORT_BYTES,
  STORED_IMPORT_FILE_NAME_LENGTH,
  ScenarioImportAnswerSchema,
} from "@openresus/protocol";
import type { ScenarioImportImportedAnswer, ScenarioImportProblem } from "@openresus/protocol";

import type { HttpPost, HttpResponse } from "../../services/app-services.js";
import type { CommandRefused } from "../client/command-outcome.js";

const HTTP_OK = 200;

/** The part of a browser `File` the import reads. */
export interface ImportFile {
  readonly name: string;
  /** The size in bytes. */
  readonly size: number;
  /** The text of the file. */
  text(): Promise<string>;
}

/** What {@link sendScenarioImport} needs. The token travels only in the `Authorization` header. */
export interface ImportRequest {
  readonly httpPost: HttpPost;
  readonly sessionId: string;
  /** The instructor token. Never logged. */
  readonly token: string;
  readonly file: ImportFile;
}

/** The server imported and chose the scenario (SI-63). */
export interface ImportedOutcome {
  readonly kind: "imported";
  readonly answer: ScenarioImportImportedAnswer;
}

/** The file has problems; nothing changed (SI-65). */
export interface InvalidOutcome {
  readonly kind: "invalid";
  readonly fileName: string;
  /** At most 20 problems. */
  readonly problems: readonly ScenarioImportProblem[];
  /** How many more the server found. */
  readonly more: number;
}

/** The file was not sent: it is over 256 KiB (SI-62). */
export interface TooLargeOutcome {
  readonly kind: "tooLarge";
}

/** The file could not be read in the browser (SI-66). */
export interface UnreadableOutcome {
  readonly kind: "unreadable";
}

/** The server or the network refused the import (SI-66). */
export interface RefusedOutcome {
  readonly kind: "refused";
  readonly refusal: CommandRefused;
}

/** What one upload came to. */
export type ImportOutcome =
  ImportedOutcome | InvalidOutcome | TooLargeOutcome | UnreadableOutcome | RefusedOutcome;

/** A refusal with the error code and, when the server gave one, its message. */
function refusedOutcome(error: string, message: string | undefined): RefusedOutcome {
  return {
    kind: "refused",
    refusal: { ok: false, error, ...(message === undefined ? {} : { message }) },
  };
}

/** The outcome of an answer that is no `200`: the error code and message of the body (SI-66). */
async function refusalOf(response: HttpResponse): Promise<RefusedOutcome> {
  try {
    const body = ApiErrorSchema.safeParse(await response.json());
    return body.success
      ? refusedOutcome(body.data.error, body.data.message)
      : refusedOutcome("internal", undefined);
  } catch {
    // The body is not JSON (a proxy page, for example): the refusal is the generic one.
    return refusedOutcome("internal", undefined);
  }
}

/** The outcome of a `200` answer: the status of the body tells an import from a file with problems. */
async function answerOf(response: HttpResponse, fileName: string): Promise<ImportOutcome> {
  try {
    const answer = ScenarioImportAnswerSchema.safeParse(await response.json());
    if (!answer.success) {
      return refusedOutcome("internal", undefined);
    }
    return answer.data.status === "imported"
      ? { kind: "imported", answer: answer.data }
      : { kind: "invalid", fileName, problems: answer.data.problems, more: answer.data.more };
  } catch {
    // The body is not JSON: the answer cannot be trusted and nothing is shown of it.
    return refusedOutcome("internal", undefined);
  }
}

/**
 * Reads a file in the browser and sends its text to `POST /api/sessions/:id/scenario-import`
 * (SI-62, SI-66). A file over 256 KiB is refused without a request; a file that cannot be read says
 * so; every answer is validated with the protocol schema (TS-61). Never throws.
 *
 * @param request - The transport, the session, the token and the file.
 */
export async function sendScenarioImport(request: ImportRequest): Promise<ImportOutcome> {
  const { file } = request;
  if (file.size > MAX_SCENARIO_IMPORT_BYTES) {
    return { kind: "tooLarge" };
  }
  let source: string;
  try {
    source = await file.text();
  } catch {
    // The browser could not read the file (it was removed or is not readable): the block says so.
    return { kind: "unreadable" };
  }
  const fileName = file.name.slice(0, MAX_IMPORT_FILE_NAME_LENGTH);
  let response: HttpResponse;
  try {
    response = await request.httpPost(
      `/api/sessions/${encodeURIComponent(request.sessionId)}/scenario-import`,
      {
        headers: { Authorization: `Bearer ${request.token}` },
        body: { fileName, source },
      },
    );
  } catch {
    // The network failed before an answer arrived: the panel is not connected to the server.
    return refusedOutcome("unavailable", undefined);
  }
  return response.status === HTTP_OK
    ? answerOf(response, fileName.slice(0, STORED_IMPORT_FILE_NAME_LENGTH))
    : refusalOf(response);
}
