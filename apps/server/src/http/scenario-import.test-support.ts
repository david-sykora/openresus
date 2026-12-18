import { parse as parseYaml, stringify } from "yaml";
import { z } from "zod";

import { ImportedScenariosResponseSchema, ScenarioImportAnswerSchema } from "@openresus/protocol";
import type {
  CreateSessionResponse,
  ImportedScenariosResponse,
  ScenarioImportAnswer,
} from "@openresus/protocol";

import type { TestServer } from "./fixtures.test-support.js";
import type { LightMyRequestResponse } from "fastify";

/** What a test needs to call the import routes of a session. */
export type ImportTarget = Pick<TestServer, "app">;

/**
 * Posts a scenario file to the import route of a session.
 *
 * @param target - The server.
 * @param session - The session and its token.
 * @param body - The body, as JSON text or an object.
 * @param token - The token to send; the session's instructor token by default, `null` for none.
 * @returns The raw response.
 */
export async function postImport(
  target: ImportTarget,
  session: Pick<CreateSessionResponse, "sessionId" | "instructorToken">,
  body: unknown,
  token: string | null = session.instructorToken,
): Promise<LightMyRequestResponse> {
  return target.app.inject({
    method: "POST",
    url: `/api/sessions/${session.sessionId}/scenario-import`,
    headers: {
      "content-type": "application/json",
      ...(token === null ? {} : { authorization: `Bearer ${token}` }),
    },
    payload: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/**
 * Imports a file and parses the answer.
 *
 * @param target - The server.
 * @param session - The session.
 * @param source - The text of the file.
 * @param fileName - The file name.
 * @returns The answer of a `200`.
 * @throws Error when the status is not 200.
 */
export async function importFile(
  target: ImportTarget,
  session: CreateSessionResponse,
  source: string,
  fileName = "scenario.yaml",
): Promise<ScenarioImportAnswer> {
  const response = await postImport(target, session, { fileName, source });
  if (response.statusCode !== 200) {
    throw new Error(
      `the import was answered with ${String(response.statusCode)}: ${response.body}`,
    );
  }
  return ScenarioImportAnswerSchema.parse(JSON.parse(response.body));
}

/**
 * Reads the list of the imports of a session.
 *
 * @param target - The server.
 * @param session - The session.
 * @returns The list.
 */
export async function importedScenarios(
  target: ImportTarget,
  session: CreateSessionResponse,
): Promise<ImportedScenariosResponse> {
  const response = await target.app.inject({
    method: "GET",
    url: `/api/sessions/${session.sessionId}/imported-scenarios`,
    headers: { authorization: `Bearer ${session.instructorToken}` },
  });
  return ImportedScenariosResponseSchema.parse(JSON.parse(response.body));
}

/**
 * A scenario file as YAML text, built from a base file by changing a few fields.
 *
 * @param base - The text of a sample file.
 * @param change - Gets the parsed file and returns the changed one.
 * @returns The YAML text of the changed file.
 */
export function changedSource(
  base: string,
  change: (file: Record<string, unknown>) => Record<string, unknown>,
): string {
  return stringify(change(parseExample(base)));
}

function parseExample(source: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(JSON.stringify(parseYaml(source)));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("the sample file is not a map");
  }
  return Object.fromEntries(Object.entries(parsed));
}

const PhasesSchema = z.array(z.record(z.string(), z.unknown()));

/**
 * The phases of a parsed scenario file.
 *
 * @param file - The parsed file or the stored definition.
 * @returns The phases as maps.
 */
export function phasesOf(file: Readonly<Record<string, unknown>>): Record<string, unknown>[] {
  return PhasesSchema.parse(file["phases"]);
}
