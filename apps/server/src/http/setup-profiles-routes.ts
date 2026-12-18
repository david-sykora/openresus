import { z } from "zod";

import {
  CreateSetupProfileRequestSchema,
  SetupProfileDetailResponseSchema,
  SetupProfileIdSchema,
  SetupProfileListQuerySchema,
  SetupProfileListResponseSchema,
  SetupProfileNameSchema,
  SetupProfileSummarySchema,
  SessionIdSchema,
} from "@openresus/protocol";
import type {
  SetupProfileDetailResponse,
  SetupProfileListResponse,
  SetupProfileSummary,
} from "@openresus/protocol";

import { parseBearerToken } from "./bearer-token.js";
import { RATE_LIMIT_WINDOW_MS, SETUP_PROFILES_LIMIT } from "./rate-limit.js";

import type { SetupProfileService } from "../domain/setup-profiles/setup-profile-service.js";
import type { ServerInstance } from "./server-types.js";

const ID_PARAMS = z.strictObject({ id: SessionIdSchema });
const PROFILE_PARAMS = z.strictObject({
  id: SessionIdSchema,
  profileId: SetupProfileIdSchema,
});

/** PUT body without the refine, which Fastify's Zod compiler does not run. */
const UpdateBodySchema = z.strictObject({
  name: SetupProfileNameSchema.optional(),
  profile: z.json().optional(),
});

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const NO_STORE = "no-store";
const rateLimit = { max: SETUP_PROFILES_LIMIT, timeWindow: RATE_LIMIT_WINDOW_MS };

function addReadRoutes(app: ServerInstance, service: SetupProfileService): void {
  app.get(
    "/api/sessions/:id/setup-profiles",
    {
      config: { rateLimit },
      schema: {
        params: ID_PARAMS,
        querystring: SetupProfileListQuerySchema,
        response: { 200: SetupProfileListResponseSchema },
      },
    },
    (request, reply): SetupProfileListResponse => {
      void reply.header("cache-control", NO_STORE);
      return service.list(
        request.params.id,
        parseBearerToken(request.headers.authorization),
        request.query.deviceId,
      );
    },
  );
  app.get(
    "/api/sessions/:id/setup-profiles/:profileId",
    {
      config: { rateLimit },
      schema: {
        params: PROFILE_PARAMS,
        querystring: SetupProfileListQuerySchema,
        response: { 200: SetupProfileDetailResponseSchema },
      },
    },
    (request, reply): SetupProfileDetailResponse => {
      void reply.header("cache-control", NO_STORE);
      return service.get(
        request.params.id,
        parseBearerToken(request.headers.authorization),
        request.query.deviceId,
        request.params.profileId,
      );
    },
  );
}

function addWriteRoutes(app: ServerInstance, service: SetupProfileService): void {
  app.post(
    "/api/sessions/:id/setup-profiles",
    {
      config: { rateLimit },
      schema: {
        params: ID_PARAMS,
        body: CreateSetupProfileRequestSchema,
        response: { [HTTP_CREATED]: SetupProfileSummarySchema },
      },
    },
    (request, reply): SetupProfileSummary => {
      void reply.status(HTTP_CREATED).header("cache-control", NO_STORE);
      return service.create(
        request.params.id,
        parseBearerToken(request.headers.authorization),
        request.body,
      );
    },
  );
  app.put(
    "/api/sessions/:id/setup-profiles/:profileId",
    {
      config: { rateLimit },
      schema: {
        params: PROFILE_PARAMS,
        body: UpdateBodySchema,
        response: { 200: SetupProfileSummarySchema },
      },
    },
    (request, reply): SetupProfileSummary => {
      void reply.header("cache-control", NO_STORE);
      return service.update(
        request.params.id,
        parseBearerToken(request.headers.authorization),
        request.params.profileId,
        request.body,
      );
    },
  );
  app.delete(
    "/api/sessions/:id/setup-profiles/:profileId",
    { config: { rateLimit }, schema: { params: PROFILE_PARAMS } },
    (request, reply): void => {
      service.remove(
        request.params.id,
        parseBearerToken(request.headers.authorization),
        request.params.profileId,
      );
      void reply.status(HTTP_NO_CONTENT).send();
    },
  );
}

/**
 * Registers the setup profile routes of a session. All of them expect
 * `Authorization: Bearer <instructorToken>` and are limited to 60 requests per
 * minute and IP. A custom profile belongs to its session: the instructors of that
 * session may create, edit and delete it while the session is active, no other session sees it.
 *
 * The rate limit plugin must be registered first (`registerRateLimit`).
 *
 * @param app - Application to add the routes to.
 * @param service - Setup profile rules.
 */
export function registerSetupProfileRoutes(
  app: ServerInstance,
  service: SetupProfileService,
): void {
  void app.register((scope, _pluginOptions, done) => {
    addReadRoutes(scope, service);
    addWriteRoutes(scope, service);
    done();
  });
}
