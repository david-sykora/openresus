import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import { fastify } from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";

import { createPatientCatalogue } from "@openresus/physiology";
import type { RhythmCatalogue } from "@openresus/physiology";

import { createScenarioImportService } from "../domain/scenarios/scenario-import-service.js";
import { scenarioReferencesOf } from "../domain/scenarios/scenario-references.js";
import { createScenarioService } from "../domain/scenarios/scenario-service.js";
import { createSessionService } from "../domain/sessions/session-service.js";
import { createSetupProfileService } from "../domain/setup-profiles/setup-profile-service.js";
import { attachGateway } from "../realtime/gateway.js";
import { createPatientRuntimeFactory } from "../runtime/patient-session-runtime.js";
import { registerCatalogueRoutes } from "./catalogue-routes.js";
import { registerClientConfigRoute } from "./client-config-route.js";
import { createHelmetOptions } from "./content-security-policy.js";
import { mapError, NOT_FOUND_BODY, NOT_FOUND_STATUS_CODE } from "./error-mapping.js";
import { registerHealthRoute } from "./health-route.js";
import { registerRateLimit } from "./rate-limit.js";
import { registerScenarioImportRoutes } from "./scenario-import-routes.js";
import { registerScenarioRoutes } from "./scenarios-routes.js";
import { registerSessionRoutes } from "./sessions-routes.js";
import { registerSetupProfileRoutes } from "./setup-profiles-routes.js";
import { isClientRoute, registerStaticRoutes, sendIndexFile } from "./static-routes.js";

import type { Gateway } from "../realtime/gateway.js";
import type { Storage } from "../storage/index.js";
import type { ServerDeps, ServerInstance } from "./server-types.js";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

/** Decides whether the proxy `hop` hops away (0 is the socket peer) is trusted. */
type TrustProxyFunction = (address: string, hop: number) => boolean;

/** Largest accepted request body: 64 KiB (SE-11). */
export const BODY_LIMIT_BYTES = 64 * 1024;

/** Registers the routes of the scenario import, which need the gateway to select the scenario (SI-08). */
function registerScenarioImport(
  app: ServerInstance,
  storage: Storage,
  catalogue: RhythmCatalogue,
  gateway: Gateway,
): void {
  registerScenarioImportRoutes(app, {
    service: createScenarioImportService({
      sessions: storage.sessions,
      eventLog: storage.eventLog,
      references: scenarioReferencesOf(catalogue),
    }),
    gateway: gateway.scenarioImport,
  });
}

/**
 * Turns the configured number of trusted hops into the form Fastify's types
 * accept: a function that trusts the first `hops` proxies (the same rule as a
 * number given to `proxy-addr`). `false` stays `false`.
 */
function toTrustProxySetting(trustProxy: false | number): boolean | TrustProxyFunction {
  if (trustProxy === false) {
    return false;
  }
  return (_address: string, hop: number): boolean => hop < trustProxy;
}

function registerErrorHandling(app: ServerInstance, servesWebApp: boolean): void {
  app.setNotFoundHandler((request, reply) => {
    if (servesWebApp && isClientRoute(request)) {
      void sendIndexFile(reply);
      return;
    }
    void reply.status(NOT_FOUND_STATUS_CODE).send(NOT_FOUND_BODY);
  });
  app.setErrorHandler((error, request, reply) => {
    const mapped = mapError(error);
    if (mapped.statusCode >= 500) {
      // Unexpected failure: the cause goes to the log, never into the response.
      request.log.error({ err: error }, "unhandled error");
    } else {
      request.log.info({ statusCode: mapped.statusCode }, "request rejected");
    }
    void reply.status(mapped.statusCode).send(mapped.body);
  });
}

/**
 * Builds the Fastify application. Nothing is listening yet; call `listen`, or
 * use `inject` in tests.
 *
 * - Validation with the Zod schemas of `@openresus/protocol`; failures answer
 *   `invalidPayload` (400).
 * - Uniform `ApiError` answers: `notFound` (404) for unknown routes, `internal`
 *   (500) for unexpected errors, without stack traces.
 * - The client address is the socket address, or the forwarded address when
 *   `TRUST_PROXY` is set (`trustProxy`); the rate limits use it.
 * - Security headers (helmet; its Content Security Policy upgrades insecure requests only when
 *   every public origin is https), CORS restricted to the configured public origins
 *   and a request body limit of 64 KiB.
 * - `GET /api/health`, `GET /api/client-config` (see `registerClientConfigRoute`), the session routes (see `registerSessionRoutes`), the
 *   setup profile routes under `/api/sessions/:id/setup-profiles` (see
 *   `registerSetupProfileRoutes`), the catalogue routes `GET /api/rhythms` and
 *   `GET /api/presets` (see `registerCatalogueRoutes`) and the scenario routes
 *   `GET /api/scenarios` and `GET /api/scenarios/:id` (see
 *   `registerScenarioRoutes`), the scenario import `POST /api/sessions/:id/scenario-import` with its own
 *   body limit and `GET /api/sessions/:id/imported-scenarios` (see `registerScenarioImportRoutes`),
 *   with per-IP rate limits.
 * - With `WEB_ROOT` set, the built web app: its files and `index.html` for client routes
 *   (see `registerStaticRoutes`). Unknown `/api` paths keep the JSON 404.
 * - The Socket.IO gateway on the same HTTP server (see `attachGateway`); every
 *   session runs the patient model with the catalogue (see `PatientSessionRuntime`).
 *
 * @param deps - Configuration, clock, random source and logger.
 * @returns The application, not yet started.
 */
export function createServer(deps: ServerDeps): ServerInstance {
  const app = fastify({
    loggerInstance: deps.logger,
    bodyLimit: BODY_LIMIT_BYTES,
    trustProxy: toTrustProxySetting(deps.config.trustProxy),
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Registration is queued by Fastify; a failing plugin surfaces on `ready`/`listen`.
  void app.register(
    helmet,
    createHelmetOptions(deps.config.publicOrigins, deps.config.analytics?.origin),
  );
  void app.register(cors, { origin: [...deps.config.publicOrigins] });

  const catalogue = deps.catalogue ?? createPatientCatalogue();
  registerErrorHandling(app, deps.config.webRoot !== undefined);
  registerHealthRoute(app, deps.clock);
  registerClientConfigRoute(app, deps.config.analytics);
  registerRateLimit(app, deps.clock);
  registerSessionRoutes(app, {
    service: createSessionService({
      sessions: deps.storage.sessions,
      eventLog: deps.storage.eventLog,
      random: deps.secureRandom,
      rng: deps.rng,
    }),
    maxSessionsPerIpPerHour: deps.config.maxSessionsPerIpPerHour,
  });
  registerSetupProfileRoutes(
    app,
    createSetupProfileService({
      sessions: deps.storage.sessions,
      profiles: deps.storage.setupProfiles,
      random: deps.secureRandom,
    }),
  );
  registerCatalogueRoutes(app, catalogue);
  registerScenarioRoutes(app, {
    service: createScenarioService(),
    sessions: deps.storage.sessions,
  });
  if (deps.config.webRoot !== undefined) {
    registerStaticRoutes(app, deps.config.webRoot);
  }
  const gateway = attachGateway(app, {
    config: deps.config,
    clock: deps.clock,
    wallClock: deps.wallClock,
    storage: deps.storage,
    logger: deps.logger,
    sessionEnds: deps.sessionEnds,
    createRuntime: createPatientRuntimeFactory({
      clock: deps.clock,
      catalogue,
      logger: deps.logger,
    }),
  });
  registerScenarioImport(app, deps.storage, catalogue, gateway);
  return app;
}
