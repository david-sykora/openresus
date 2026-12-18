import { z } from "zod";

import { ScenarioIdSchema } from "@openresus/protocol";
import { ScenarioListResponseSchema, ScenarioLocaleQuerySchema } from "@openresus/scenario-engine";
import type { LocalizedScenario, ScenarioListItem } from "@openresus/scenario-engine";

import { authenticateAnyInstructor } from "../domain/sessions/session-service.js";
import { parseBearerToken } from "./bearer-token.js";
import { RATE_LIMIT_WINDOW_MS, SCENARIOS_LIMIT } from "./rate-limit.js";

import type { ScenarioService } from "../domain/scenarios/scenario-service.js";
import type { SessionRepository } from "../storage/index.js";
import type { ServerInstance } from "./server-types.js";

const ID_PARAMS = z.strictObject({ id: ScenarioIdSchema });
const NO_STORE = "no-store";
const rateLimit = { max: SCENARIOS_LIMIT, timeWindow: RATE_LIMIT_WINDOW_MS };

/** What {@link registerScenarioRoutes} needs. */
export interface ScenarioRoutesDeps {
  readonly service: ScenarioService;
  /** Where the instructor token is checked: any session that has not ended. */
  readonly sessions: Pick<SessionRepository, "findActiveByTokenHash">;
}

function addListRoute(app: ServerInstance, deps: ScenarioRoutesDeps): void {
  app.get(
    "/api/scenarios",
    {
      config: { rateLimit },
      schema: {
        querystring: ScenarioLocaleQuerySchema,
        response: { 200: ScenarioListResponseSchema },
      },
    },
    (request, reply): ScenarioListItem[] => {
      authenticateAnyInstructor(deps.sessions, parseBearerToken(request.headers.authorization));
      void reply.header("cache-control", NO_STORE);
      return deps.service.list(request.query.locale);
    },
  );
}

function addDetailRoute(app: ServerInstance, deps: ScenarioRoutesDeps): void {
  app.get(
    "/api/scenarios/:id",
    {
      config: { rateLimit },
      schema: { params: ID_PARAMS, querystring: ScenarioLocaleQuerySchema },
    },
    (request, reply): LocalizedScenario => {
      authenticateAnyInstructor(deps.sessions, parseBearerToken(request.headers.authorization));
      void reply.header("cache-control", NO_STORE);
      return deps.service.get(request.params.id, request.query.locale);
    },
  );
}

/**
 * Registers `GET /api/scenarios` (the built-in scenarios as the picker shows them, SR-07) and
 * `GET /api/scenarios/:id` (one scenario with every text in one language, for the preview). Both
 * expect `Authorization: Bearer <instructorToken>` of any session that has not ended, take
 * `?locale=en` or `?locale=cs` (English when absent; English is also what a text without a version in
 * the asked language shows), read the built-in scenarios only (no storage) and are limited to 60 requests
 * per minute and IP address.
 *
 * The rate limit plugin must be registered first (`registerRateLimit`).
 *
 * @param app - Application to add the routes to.
 * @param deps - The scenario service and the sessions the token is checked against.
 */
export function registerScenarioRoutes(app: ServerInstance, deps: ScenarioRoutesDeps): void {
  void app.register((scope, _pluginOptions, done) => {
    addListRoute(scope, deps);
    addDetailRoute(scope, deps);
    done();
  });
}
