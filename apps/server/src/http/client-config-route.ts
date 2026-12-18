import { ClientConfigSchema } from "@openresus/protocol";
import type { ClientConfig } from "@openresus/protocol";

import type { AnalyticsConfig } from "../config/analytics-config.js";
import type { ServerInstance } from "./server-types.js";

/**
 * The client config the server answers with: the analytics tracker when the operator
 * switched it on, otherwise `{ analytics: null }`. The recorder is included only when configured.
 *
 * @param analytics - The analytics configuration, absent when analytics is off.
 * @returns The body of `GET /api/client-config`.
 */
export function toClientConfig(analytics: AnalyticsConfig | undefined): ClientConfig {
  if (analytics === undefined) {
    return { analytics: null };
  }
  return {
    analytics: {
      provider: analytics.provider,
      scriptUrl: analytics.scriptUrl,
      websiteId: analytics.websiteId,
      ...(analytics.recorderUrl === undefined ? {} : { recorderUrl: analytics.recorderUrl }),
    },
  };
}

/**
 * Registers `GET /api/client-config`: public, without authentication, answered with and without
 * `WEB_ROOT`, and never cached, so a changed configuration reaches the browser at the next load.
 * The body is serialised with `ClientConfigSchema`.
 *
 * @param app - Application to add the route to.
 * @param analytics - The analytics configuration, absent when analytics is off.
 */
export function registerClientConfigRoute(
  app: ServerInstance,
  analytics: AnalyticsConfig | undefined,
): void {
  const body = toClientConfig(analytics);
  app.get(
    "/api/client-config",
    { schema: { response: { 200: ClientConfigSchema } } },
    (_request, reply): ClientConfig => {
      void reply.header("cache-control", "no-store");
      return body;
    },
  );
}
