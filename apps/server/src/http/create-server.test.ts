import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createFakeClock, createSeededRng } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import {
  ApiErrorSchema,
  CreateSessionRequestSchema,
  HealthResponseSchema,
  PROTOCOL_VERSION,
} from "@openresus/protocol";

import { createSequenceRandom } from "../domain/sessions/sequence-random.test-support.js";
import { createSessionEndFeed } from "../domain/sessions/session-end-feed.js";
import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { BODY_LIMIT_BYTES, createServer } from "./create-server.js";
import {
  createMemoryWallClock,
  createTestServer,
  openMemoryStorage,
} from "./fixtures.test-support.js";
import { createLogger } from "./logger.js";

import type { ServerInstance } from "./server-types.js";
import type { LightMyRequestResponse } from "fastify";

const PUBLIC_ORIGIN = "http://localhost:5173";
const OTHER_ORIGIN = "https://evil.example.org";
const START_MS = 5000;
const SECRET = "very-secret-value";

const LAN_ORIGIN = "http://192.168.1.20:5173";

interface TestServer {
  readonly app: ServerInstance;
  readonly clock: FakeClock;
  readonly logLines: () => readonly string[];
}

function buildTestServer(publicOrigins: readonly string[] = [PUBLIC_ORIGIN]): TestServer {
  const lines: string[] = [];
  const clock = createFakeClock(START_MS);
  const app = createServer({
    config: {
      port: 0,
      host: "127.0.0.1",
      dbPath: ":memory:",
      publicOrigins,
      logLevel: "info",
      sessionRetentionDays: 30,
      maxSessionsPerIpPerHour: 20,
      maxDevicesPerSession: 8,
      maxInstructorsPerSession: 4,
      trustProxy: false,
    },
    clock,
    wallClock: createMemoryWallClock(clock),
    rng: createSeededRng(1),
    secureRandom: createSequenceRandom(),
    storage: openMemoryStorage(clock),
    sessionEnds: createSessionEndFeed(() => undefined),
    logger: createLogger({
      level: "info",
      destination: {
        write: (line: string): void => {
          lines.push(line);
        },
      },
    }),
  });
  return { app, clock, logLines: () => lines };
}

function parseJson(response: LightMyRequestResponse): unknown {
  return JSON.parse(response.body);
}

function apiErrorOf(response: LightMyRequestResponse): z.infer<typeof ApiErrorSchema> {
  return ApiErrorSchema.parse(parseJson(response));
}

describe("GET /api/health", () => {
  it("answers with status, protocol version and uptime", async () => {
    const { app } = buildTestServer();
    const response = await app.inject({ method: "GET", url: "/api/health" });
    expect(response.statusCode).toBe(200);
    expect(HealthResponseSchema.parse(parseJson(response))).toEqual({
      status: "ok",
      protocolVersion: PROTOCOL_VERSION,
      uptimeMs: 0,
    });
    await app.close();
  });

  it("measures the uptime with the injected clock", async () => {
    const { app, clock } = buildTestServer();
    clock.advanceBy(1500.75);
    const response = await app.inject({ method: "GET", url: "/api/health" });
    expect(HealthResponseSchema.parse(parseJson(response)).uptimeMs).toBe(1500);
    clock.advanceBy(1000);
    const later = await app.inject({ method: "GET", url: "/api/health" });
    expect(HealthResponseSchema.parse(parseJson(later)).uptimeMs).toBe(2500);
    await app.close();
  });

  it("answers with JSON", async () => {
    const { app } = buildTestServer();
    const response = await app.inject({ method: "GET", url: "/api/health" });
    expect(response.headers["content-type"]).toContain("application/json");
    await app.close();
  });
});

describe("unknown routes", () => {
  it("answers notFound (404) as an ApiError", async () => {
    const { app } = buildTestServer();
    const response = await app.inject({ method: "GET", url: "/api/nope" });
    expect(response.statusCode).toBe(404);
    expect(apiErrorOf(response).error).toBe("notFound");
    await app.close();
  });

  it("answers notFound for any method", async () => {
    const { app } = buildTestServer();
    const response = await app.inject({ method: "POST", url: "/nowhere", payload: {} });
    expect(response.statusCode).toBe(404);
    expect(apiErrorOf(response).error).toBe("notFound");
    await app.close();
  });
});

describe("request validation", () => {
  function withEchoRoute(): TestServer {
    const server = buildTestServer();
    server.app.post("/test/echo", { schema: { body: CreateSessionRequestSchema } }, (request) => ({
      devices: request.body.allowedDevices,
    }));
    server.app.get(
      "/test/items/:count",
      { schema: { params: z.strictObject({ count: z.coerce.number().int().min(1) }) } },
      (request) => ({ count: request.params.count }),
    );
    return server;
  }

  it("accepts a body that matches the protocol schema", async () => {
    const { app } = withEchoRoute();
    const response = await app.inject({
      method: "POST",
      url: "/test/echo",
      payload: { allowedDevices: [FIXTURE_DEVICE_ID] },
    });
    expect(response.statusCode).toBe(200);
    expect(parseJson(response)).toEqual({ devices: [FIXTURE_DEVICE_ID] });
    await app.close();
  });

  it("answers invalidPayload (400) naming the failing field", async () => {
    const { app } = withEchoRoute();
    const response = await app.inject({
      method: "POST",
      url: "/test/echo",
      payload: { allowedDevices: [] },
    });
    expect(response.statusCode).toBe(400);
    const body = apiErrorOf(response);
    expect(body.error).toBe("invalidPayload");
    expect(body.message).toContain("body.allowedDevices");
    await app.close();
  });

  it("rejects unknown fields because the protocol schemas are strict", async () => {
    const { app } = withEchoRoute();
    const response = await app.inject({
      method: "POST",
      url: "/test/echo",
      payload: { allowedDevices: [FIXTURE_DEVICE_ID], extra: true },
    });
    expect(response.statusCode).toBe(400);
    expect(apiErrorOf(response).error).toBe("invalidPayload");
    await app.close();
  });

  it("answers invalidPayload for a missing body and for invalid params", async () => {
    const { app } = withEchoRoute();
    const missing = await app.inject({ method: "POST", url: "/test/echo" });
    expect(missing.statusCode).toBe(400);
    expect(apiErrorOf(missing).error).toBe("invalidPayload");
    const params = await app.inject({ method: "GET", url: "/test/items/0" });
    expect(params.statusCode).toBe(400);
    expect(apiErrorOf(params).message).toContain("params.count");
    const valid = await app.inject({ method: "GET", url: "/test/items/3" });
    expect(parseJson(valid)).toEqual({ count: 3 });
    await app.close();
  });

  it("answers invalidPayload for a body that is not valid JSON", async () => {
    const { app } = withEchoRoute();
    const response = await app.inject({
      method: "POST",
      url: "/test/echo",
      headers: { "content-type": "application/json" },
      payload: `{"allowedDevices": ${SECRET}`,
    });
    expect(response.statusCode).toBe(400);
    const body = apiErrorOf(response);
    expect(body.error).toBe("invalidPayload");
    expect(response.body).not.toContain(SECRET);
    await app.close();
  });

  it("answers invalidPayload (415) for an unsupported content type", async () => {
    const { app } = withEchoRoute();
    const response = await app.inject({
      method: "POST",
      url: "/test/echo",
      headers: { "content-type": "application/xml" },
      payload: "<a/>",
    });
    expect(response.statusCode).toBe(415);
    expect(apiErrorOf(response).error).toBe("invalidPayload");
    await app.close();
  });
});

describe("other client errors", () => {
  it("keeps the status of a 4xx raised by a handler and answers invalidPayload", async () => {
    const { app } = buildTestServer();
    app.get("/test/method-not-allowed", () => {
      throw Object.assign(new Error(`not allowed: ${SECRET}`), { statusCode: 405 });
    });
    const response = await app.inject({ method: "GET", url: "/test/method-not-allowed" });
    expect(response.statusCode).toBe(405);
    expect(apiErrorOf(response)).toEqual({
      error: "invalidPayload",
      message: "The request was rejected",
    });
    expect(response.body).not.toContain(SECRET);
    await app.close();
  });
});

describe("unexpected errors", () => {
  it("answers internal (500) without a stack trace or the error message", async () => {
    const { app, logLines } = buildTestServer();
    app.get("/test/boom", () => {
      throw new Error(`failure containing ${SECRET}`);
    });
    const response = await app.inject({ method: "GET", url: "/test/boom" });
    expect(response.statusCode).toBe(500);
    expect(apiErrorOf(response).error).toBe("internal");
    expect(response.body).not.toContain(SECRET);
    expect(response.body).not.toContain("stack");
    expect(response.body).not.toMatch(/\bat .*\.ts/);
    expect(logLines().join("\n")).toContain("unhandled error");
    await app.close();
  });

  it("answers internal (500) when a handler rejects", async () => {
    const { app } = buildTestServer();
    app.get("/test/reject", () => Promise.reject(new Error("async failure")));
    const response = await app.inject({ method: "GET", url: "/test/reject" });
    expect(response.statusCode).toBe(500);
    expect(apiErrorOf(response).error).toBe("internal");
    await app.close();
  });

  it("answers internal (500) when a response does not match its schema", async () => {
    const { app } = buildTestServer();
    app.get(
      "/test/bad-response",
      { schema: { response: { 200: z.strictObject({ code: z.string().min(5) }) } } },
      // Type-correct, but shorter than the schema allows at run time.
      () => ({ code: "ab" }),
    );
    const response = await app.inject({ method: "GET", url: "/test/bad-response" });
    expect(response.statusCode).toBe(500);
    expect(apiErrorOf(response).error).toBe("internal");
    await app.close();
  });
});

describe("security headers and limits", () => {
  it("sets security headers on every answer", async () => {
    const { app } = buildTestServer();
    for (const url of ["/api/health", "/api/nope"]) {
      const response = await app.inject({ method: "GET", url });
      expect(response.headers["x-content-type-options"]).toBe("nosniff");
      expect(response.headers["x-frame-options"]).toBeDefined();
      expect(response.headers["strict-transport-security"]).toBeDefined();
      expect(response.headers["referrer-policy"]).toBeDefined();
    }
    await app.close();
  });

  it("sends a content security policy without unsafe-inline scripts", async () => {
    const { app } = buildTestServer();
    const response = await app.inject({ method: "GET", url: "/api/health" });
    const policy = response.headers["content-security-policy"];
    expect(typeof policy).toBe("string");
    const scriptPolicy = String(policy)
      .split(";")
      .map((directive) => directive.trim())
      .find((directive) => directive.startsWith("script-src"));
    expect(scriptPolicy).toBeDefined();
    expect(scriptPolicy).not.toContain("unsafe-inline");
    await app.close();
  });

  it("AN-03 widens the policy for the analytics origin only when analytics is configured", async () => {
    const off = buildTestServer();
    const offResponse = await off.app.inject({ method: "GET", url: "/api/client-config" });
    expect(offResponse.json()).toEqual({ analytics: null });
    expect(String(offResponse.headers["content-security-policy"])).not.toContain("analytics");
    await off.app.close();

    const on = createTestServer({
      config: {
        analytics: {
          provider: "umami",
          scriptUrl: "https://analytics.example.org/script.js",
          websiteId: "123e4567-e89b-42d3-a456-426614174000",
          origin: "https://analytics.example.org",
        },
      },
    });
    const onResponse = await on.app.inject({ method: "GET", url: "/api/client-config" });
    expect(onResponse.json()).toMatchObject({ analytics: { provider: "umami" } });
    expect(String(onResponse.headers["content-security-policy"])).toContain(
      "script-src 'self' https://analytics.example.org",
    );
    await on.close();
  });

  it("allows CORS for the public origin only", async () => {
    const { app } = buildTestServer();
    const allowed = await app.inject({
      method: "GET",
      url: "/api/health",
      headers: { origin: PUBLIC_ORIGIN },
    });
    expect(allowed.headers["access-control-allow-origin"]).toBe(PUBLIC_ORIGIN);
    const denied = await app.inject({
      method: "GET",
      url: "/api/health",
      headers: { origin: OTHER_ORIGIN },
    });
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
    const none = await app.inject({ method: "GET", url: "/api/health" });
    expect(none.headers["access-control-allow-origin"]).toBeUndefined();
    await app.close();
  });

  it("allows CORS for every configured origin and for no other", async () => {
    const { app } = buildTestServer([PUBLIC_ORIGIN, LAN_ORIGIN]);
    const get = (origin: string): Promise<LightMyRequestResponse> =>
      app.inject({ method: "GET", url: "/api/health", headers: { origin } });

    expect((await get(PUBLIC_ORIGIN)).headers["access-control-allow-origin"]).toBe(PUBLIC_ORIGIN);
    expect((await get(LAN_ORIGIN)).headers["access-control-allow-origin"]).toBe(LAN_ORIGIN);
    expect((await get(OTHER_ORIGIN)).headers["access-control-allow-origin"]).toBeUndefined();
    await app.close();
  });

  it("answers a preflight request from the public origin and refuses another", async () => {
    const { app } = buildTestServer();
    const allowed = await app.inject({
      method: "OPTIONS",
      url: "/api/health",
      headers: { origin: PUBLIC_ORIGIN, "access-control-request-method": "GET" },
    });
    expect(allowed.statusCode).toBe(204);
    expect(allowed.headers["access-control-allow-origin"]).toBe(PUBLIC_ORIGIN);
    const denied = await app.inject({
      method: "OPTIONS",
      url: "/api/health",
      headers: { origin: OTHER_ORIGIN, "access-control-request-method": "GET" },
    });
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
    await app.close();
  });

  it("limits the request body to 64 KiB", async () => {
    const { app } = buildTestServer();
    app.post("/test/echo", { schema: { body: CreateSessionRequestSchema } }, () => ({}));
    expect(BODY_LIMIT_BYTES).toBe(65_536);
    const send = (size: number): Promise<LightMyRequestResponse> =>
      app.inject({
        method: "POST",
        url: "/test/echo",
        headers: { "content-type": "application/json" },
        payload: "x".repeat(size),
      });
    // At the limit the body is read and fails validation or parsing; above it, Fastify refuses it.
    expect((await send(BODY_LIMIT_BYTES)).statusCode).toBe(400);
    const tooLarge = await send(BODY_LIMIT_BYTES + 1);
    expect(tooLarge.statusCode).toBe(413);
    expect(apiErrorOf(tooLarge).error).toBe("invalidPayload");
    await app.close();
  });
});

describe("logging", () => {
  it("logs requests without bodies, headers or tokens", async () => {
    const { app, logLines } = buildTestServer();
    app.post("/test/echo", { schema: { body: CreateSessionRequestSchema } }, () => ({}));
    await app.inject({
      method: "POST",
      url: "/test/echo",
      headers: { authorization: `Bearer ${SECRET}` },
      payload: { allowedDevices: [FIXTURE_DEVICE_ID], token: SECRET, note: "private-note" },
    });
    await app.close();
    const written = logLines().join("\n");
    expect(written).toContain("incoming request");
    expect(written).toContain("request completed");
    expect(written).not.toContain(SECRET);
    expect(written).not.toContain("private-note");
  });
});
