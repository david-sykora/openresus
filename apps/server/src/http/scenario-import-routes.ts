import { z } from "zod";

import {
  ImportedScenariosResponseSchema,
  ScenarioImportAnswerSchema,
  ScenarioImportRequestSchema,
  SCENARIO_IMPORT_BODY_LIMIT_BYTES,
  SessionIdSchema,
} from "@openresus/protocol";
import type { ImportedScenariosResponse, ScenarioImportAnswer } from "@openresus/protocol";

import { ScenarioError } from "../domain/scenarios/scenario-error.js";
import { storedFileName } from "../domain/scenarios/scenario-import.js";
import { parseBearerToken } from "./bearer-token.js";
import { RATE_LIMIT_WINDOW_MS, SCENARIOS_LIMIT, SCENARIO_IMPORT_LIMIT } from "./rate-limit.js";

import type { ScenarioImportService } from "../domain/scenarios/scenario-import-service.js";
import type { ScenarioImportPort } from "../realtime/scenario/scenario-import-select.js";
import type { ServerInstance } from "./server-types.js";

const ID_PARAMS = z.strictObject({ id: SessionIdSchema });
const NO_STORE = "no-store";

/** What {@link registerScenarioImportRoutes} needs. */
export interface ScenarioImportRoutesDeps {
  /** The checks and the parse of an import, and the list of the imports of a session. */
  readonly service: ScenarioImportService;
  /** The gateway that stores and selects an imported scenario. */
  readonly gateway: ScenarioImportPort;
}

function addImportRoute(app: ServerInstance, deps: ScenarioImportRoutesDeps): void {
  app.post(
    "/api/sessions/:id/scenario-import",
    {
      bodyLimit: SCENARIO_IMPORT_BODY_LIMIT_BYTES,
      config: { rateLimit: { max: SCENARIO_IMPORT_LIMIT, timeWindow: RATE_LIMIT_WINDOW_MS } },
      schema: {
        params: ID_PARAMS,
        body: ScenarioImportRequestSchema,
        response: { 200: ScenarioImportAnswerSchema },
      },
    },
    (request, reply): ScenarioImportAnswer => {
      void reply.header("cache-control", NO_STORE);
      const checked = deps.service.check(
        request.params.id,
        parseBearerToken(request.headers.authorization),
        request.body,
      );
      const { result } = checked;
      if (result.kind === "problems") {
        return { status: "invalid", problems: [...result.problems], more: result.more };
      }
      const { refusal } = deps.gateway.select(checked.record, result, checked.fileName);
      if (refusal !== undefined) {
        throw new ScenarioError("CONFLICT", refusal);
      }
      return {
        status: "imported",
        scenarioId: result.definition.id,
        fileName: storedFileName(checked.fileName),
        languages: [...result.languages],
        warnings: [...result.warnings],
      };
    },
  );
}

function addListRoute(app: ServerInstance, deps: ScenarioImportRoutesDeps): void {
  app.get(
    "/api/sessions/:id/imported-scenarios",
    {
      config: { rateLimit: { max: SCENARIOS_LIMIT, timeWindow: RATE_LIMIT_WINDOW_MS } },
      schema: { params: ID_PARAMS, response: { 200: ImportedScenariosResponseSchema } },
    },
    (request, reply): ImportedScenariosResponse => {
      void reply.header("cache-control", NO_STORE);
      return deps.service.list(request.params.id, parseBearerToken(request.headers.authorization));
    },
  );
}

/**
 * Registers `POST /api/sessions/:id/scenario-import` (SI-01) and
 * `GET /api/sessions/:id/imported-scenarios` (SI-11). Both expect
 * `Authorization: Bearer <instructorToken>` of that session. The import takes `{ fileName,
 * source }`, has its own body limit of 384 KiB and is limited to 10 requests per minute and IP
 * address; the list is limited to 60. A file with problems is answered with status 200 and
 * `status: "invalid"` (SI-05), a refusal of the session's state with `409 conflict`.
 *
 * The rate limit plugin must be registered first (`registerRateLimit`).
 *
 * @param app - Application to add the routes to.
 * @param deps - The import service and the gateway.
 */
export function registerScenarioImportRoutes(
  app: ServerInstance,
  deps: ScenarioImportRoutesDeps,
): void {
  void app.register((scope, _pluginOptions, done) => {
    addImportRoute(scope, deps);
    addListRoute(scope, deps);
    done();
  });
}
