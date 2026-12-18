import type { Clock } from "@openresus/kernel";
import { HealthResponseSchema, PROTOCOL_VERSION } from "@openresus/protocol";
import type { HealthResponse } from "@openresus/protocol";

import { computeUptimeMs } from "../domain/uptime.js";

import type { ServerInstance } from "./server-types.js";

/**
 * Registers `GET /api/health`: liveness, the protocol version and the uptime
 * measured with the injected clock since this call.
 *
 * @param app - Application to add the route to.
 * @param clock - Time source for the uptime.
 */
export function registerHealthRoute(app: ServerInstance, clock: Clock): void {
  const startedAtMs = clock.now();
  app.get(
    "/api/health",
    { schema: { response: { 200: HealthResponseSchema } } },
    (): HealthResponse => ({
      status: "ok",
      protocolVersion: PROTOCOL_VERSION,
      uptimeMs: computeUptimeMs(startedAtMs, clock.now()),
    }),
  );
}
