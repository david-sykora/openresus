import { z } from "zod";

import {
  CreateSessionRequestSchema,
  CreateSessionResponseSchema,
  EventHistoryQuerySchema,
  EventHistoryResponseSchema,
  SessionCodeSchema,
  SessionIdSchema,
  SessionInfoSchema,
  SessionPublicInfoSchema,
} from "@openresus/protocol";
import type {
  CreateSessionResponse,
  EventHistoryResponse,
  SessionInfo,
  SessionPublicInfo,
} from "@openresus/protocol";

import { parseBearerToken } from "./bearer-token.js";
import {
  createHourlyLimitHook,
  EVENT_HISTORY_LIMIT,
  RATE_LIMIT_WINDOW_MS,
  SESSION_CREATE_LIMIT,
  SESSION_LOOKUP_LIMIT,
} from "./rate-limit.js";

import type { SessionService } from "../domain/sessions/session-service.js";
import type { ServerInstance } from "./server-types.js";

const CODE_PARAMS = z.strictObject({ code: SessionCodeSchema });
const ID_PARAMS = z.strictObject({ id: SessionIdSchema });

const HTTP_CREATED = 201;

/** Keeps proxies and browsers from storing answers that carry or depend on a secret. */
const NO_STORE = "no-store";

/** What {@link registerSessionRoutes} needs besides the application. */
export interface SessionRoutesOptions {
  /** Session rules. */
  readonly service: SessionService;
  /** Most sessions one client IP address may create per hour (SE-11). */
  readonly maxSessionsPerIpPerHour: number;
}

function addSessionRoutes(app: ServerInstance, options: SessionRoutesOptions): void {
  const { service } = options;
  app.post(
    "/api/sessions",
    {
      preHandler: createHourlyLimitHook(app, options.maxSessionsPerIpPerHour),
      config: { rateLimit: { max: SESSION_CREATE_LIMIT, timeWindow: RATE_LIMIT_WINDOW_MS } },
      schema: {
        body: CreateSessionRequestSchema,
        response: { [HTTP_CREATED]: CreateSessionResponseSchema },
      },
    },
    (request, reply): CreateSessionResponse => {
      void reply.status(HTTP_CREATED).header("cache-control", NO_STORE);
      return service.create(request.body);
    },
  );

  app.get(
    "/api/sessions/:code/public",
    {
      config: { rateLimit: { max: SESSION_LOOKUP_LIMIT, timeWindow: RATE_LIMIT_WINDOW_MS } },
      schema: { params: CODE_PARAMS, response: { 200: SessionPublicInfoSchema } },
    },
    (request): SessionPublicInfo => service.getPublicInfo(request.params.code),
  );

  app.get(
    "/api/sessions/:id",
    { schema: { params: ID_PARAMS, response: { 200: SessionInfoSchema } } },
    (request, reply): SessionInfo => {
      void reply.header("cache-control", NO_STORE);
      return service.getInfo(request.params.id, parseBearerToken(request.headers.authorization));
    },
  );

  app.get(
    "/api/sessions/:id/events",
    {
      config: { rateLimit: { max: EVENT_HISTORY_LIMIT, timeWindow: RATE_LIMIT_WINDOW_MS } },
      schema: {
        params: ID_PARAMS,
        querystring: EventHistoryQuerySchema,
        response: { 200: EventHistoryResponseSchema },
      },
    },
    (request, reply): EventHistoryResponse => {
      void reply.header("cache-control", NO_STORE);
      return service.getEventHistory(
        request.params.id,
        parseBearerToken(request.headers.authorization),
        request.query,
      );
    },
  );
}

/**
 * Registers the session routes: `POST /api/sessions` (10 requests per minute
 * and IP, and at most `maxSessionsPerIpPerHour` per hour and IP), `GET /api/sessions/:code/public` (30 per minute and IP),
 * `GET /api/sessions/:id` (instructor token as `Authorization: Bearer`) and
 * `GET /api/sessions/:id/events` (the same token; 120 per minute and IP; one page of the event log).
 * The routes only translate between HTTP and the {@link SessionService}.
 *
 * The rate limit plugin must be registered first (`registerRateLimit`).
 *
 * @param app - Application to add the routes to.
 * @param options - Session rules and the hourly cap per IP address.
 */
export function registerSessionRoutes(app: ServerInstance, options: SessionRoutesOptions): void {
  void app.register((scope, _pluginOptions, done) => {
    addSessionRoutes(scope, options);
    done();
  });
}
