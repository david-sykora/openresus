import { afterEach, describe, expect, it } from "vitest";

import { ClientConfigSchema } from "@openresus/protocol";

import { toClientConfig } from "./client-config-route.js";
import { createTestServer } from "./fixtures.test-support.js";

import type { AnalyticsConfig } from "../config/analytics-config.js";
import type { ServerConfig } from "../config/config.js";
import type { TestServer } from "./fixtures.test-support.js";

const WEBSITE_ID = "123e4567-e89b-42d3-a456-426614174000";
const SCRIPT_URL = "https://analytics.example.org/script.js";
const RECORDER_URL = "https://analytics.example.org/recorder.js";

const ANALYTICS: AnalyticsConfig = {
  provider: "umami",
  scriptUrl: SCRIPT_URL,
  websiteId: WEBSITE_ID,
  origin: "https://analytics.example.org",
};

let server: TestServer | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

interface Answer {
  readonly status: number;
  readonly cacheControl: unknown;
  readonly body: unknown;
}

async function answerFor(config: Partial<ServerConfig>): Promise<Answer> {
  server = createTestServer({ config });
  const response = await server.app.inject({ method: "GET", url: "/api/client-config" });
  return {
    status: response.statusCode,
    cacheControl: response.headers["cache-control"],
    body: response.json(),
  };
}

describe("GET /api/client-config", () => {
  it("answers analytics null when analytics is off", async () => {
    const answer = await answerFor({});
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({ analytics: null });
  });

  it("answers the tracker without a recorder when none is configured", async () => {
    const answer = await answerFor({ analytics: ANALYTICS });
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      analytics: { provider: "umami", scriptUrl: SCRIPT_URL, websiteId: WEBSITE_ID },
    });
  });

  it("answers the recorder address when one is configured, and never the origin", async () => {
    const answer = await answerFor({ analytics: { ...ANALYTICS, recorderUrl: RECORDER_URL } });
    expect(answer.body).toEqual({
      analytics: {
        provider: "umami",
        scriptUrl: SCRIPT_URL,
        websiteId: WEBSITE_ID,
        recorderUrl: RECORDER_URL,
      },
    });
  });

  it("serialises a body that the shared schema accepts, with and without analytics", async () => {
    for (const config of [{}, { analytics: ANALYTICS }]) {
      const answer = await answerFor(config);
      expect(ClientConfigSchema.safeParse(answer.body).success).toBe(true);
    }
  });

  it("is never cached, so a changed configuration reaches the next page load", async () => {
    expect((await answerFor({})).cacheControl).toBe("no-store");
    expect((await answerFor({ analytics: ANALYTICS })).cacheControl).toBe("no-store");
  });

  it("needs no authentication and exists without WEB_ROOT", async () => {
    server = createTestServer();
    const response = await server.app.inject({ method: "GET", url: "/api/client-config" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("application/json");
  });

  it("answers 404 to a method other than GET", async () => {
    server = createTestServer();
    const response = await server.app.inject({ method: "POST", url: "/api/client-config" });
    expect(response.statusCode).toBe(404);
  });
});

describe("toClientConfig", () => {
  it("turns the server configuration into the client config", () => {
    expect(toClientConfig(undefined)).toEqual({ analytics: null });
    expect(toClientConfig(ANALYTICS).analytics?.recorderUrl).toBeUndefined();
    expect(toClientConfig({ ...ANALYTICS, recorderUrl: RECORDER_URL }).analytics?.recorderUrl).toBe(
      RECORDER_URL,
    );
  });
});
