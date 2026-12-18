import { afterEach, describe, expect, it } from "vitest";

import { ApiErrorSchema } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { createTestServer } from "./fixtures.test-support.js";
import { RATE_LIMIT_WINDOW_MS, SESSION_CREATE_LIMIT, SESSION_LOOKUP_LIMIT } from "./rate-limit.js";

import type { TestServer } from "./fixtures.test-support.js";
import type { LightMyRequestResponse } from "fastify";

const OPEN_SERVERS: TestServer[] = [];
const FIRST_CLIENT = "10.0.0.1";
const SECOND_CLIENT = "10.0.0.2";

function startServer(): TestServer {
  const server = createTestServer();
  OPEN_SERVERS.push(server);
  return server;
}

afterEach(async () => {
  for (const server of OPEN_SERVERS.splice(0)) {
    await server.close();
  }
});

async function create(server: TestServer, client: string): Promise<LightMyRequestResponse> {
  return server.app.inject({
    method: "POST",
    url: "/api/sessions",
    remoteAddress: client,
    payload: JSON.stringify({ allowedDevices: [FIXTURE_DEVICE_ID] }),
    headers: { "content-type": "application/json" },
  });
}

async function lookup(server: TestServer, client: string): Promise<LightMyRequestResponse> {
  return server.app.inject({
    method: "GET",
    url: "/api/sessions/ZZZZZZ/public",
    remoteAddress: client,
  });
}

async function repeat(
  count: number,
  request: () => Promise<LightMyRequestResponse>,
): Promise<readonly number[]> {
  const statuses: number[] = [];
  for (let index = 0; index < count; index += 1) {
    statuses.push((await request()).statusCode);
  }
  return statuses;
}

describe("rate limit of POST /api/sessions", () => {
  it("allows 10 creations per minute and IP and rejects the 11th with rateLimited", async () => {
    const server = startServer();
    expect(SESSION_CREATE_LIMIT).toBe(10);
    expect(RATE_LIMIT_WINDOW_MS).toBe(60_000);
    const statuses = await repeat(10, () => create(server, FIRST_CLIENT));
    expect(statuses).toEqual(Array.from({ length: 10 }, () => 201));
    const rejected = await create(server, FIRST_CLIENT);
    expect(rejected.statusCode).toBe(429);
    expect(ApiErrorSchema.parse(JSON.parse(rejected.body)).error).toBe("rateLimited");
  });

  it("tells the client when to retry", async () => {
    const server = startServer();
    await repeat(10, () => create(server, FIRST_CLIENT));
    server.clock.advanceBy(15_000);
    const rejected = await create(server, FIRST_CLIENT);
    expect(rejected.headers["retry-after"]).toBe("45");
  });

  it("keeps rejecting until the minute is over, then allows again", async () => {
    const server = startServer();
    await repeat(10, () => create(server, FIRST_CLIENT));
    server.clock.advanceBy(RATE_LIMIT_WINDOW_MS - 1);
    expect((await create(server, FIRST_CLIENT)).statusCode).toBe(429);
    server.clock.advanceBy(1);
    expect((await create(server, FIRST_CLIENT)).statusCode).toBe(201);
  });

  it("counts each IP address on its own", async () => {
    const server = startServer();
    await repeat(11, () => create(server, FIRST_CLIENT));
    expect((await create(server, SECOND_CLIENT)).statusCode).toBe(201);
  });

  it("counts requests that fail validation too", async () => {
    const server = startServer();
    const invalid = async (): Promise<LightMyRequestResponse> =>
      server.app.inject({
        method: "POST",
        url: "/api/sessions",
        remoteAddress: FIRST_CLIENT,
        payload: "{}",
        headers: { "content-type": "application/json" },
      });
    const statuses = await repeat(10, invalid);
    expect(statuses).toEqual(Array.from({ length: 10 }, () => 400));
    expect((await invalid()).statusCode).toBe(429);
  });
});

describe("rate limit of GET /api/sessions/:code/public", () => {
  it("allows 30 lookups per minute and IP and rejects the 31st with rateLimited", async () => {
    const server = startServer();
    expect(SESSION_LOOKUP_LIMIT).toBe(30);
    const statuses = await repeat(30, () => lookup(server, FIRST_CLIENT));
    expect(statuses).toEqual(Array.from({ length: 30 }, () => 404));
    const rejected = await lookup(server, FIRST_CLIENT);
    expect(rejected.statusCode).toBe(429);
    expect(ApiErrorSchema.parse(JSON.parse(rejected.body)).error).toBe("rateLimited");
  });

  it("allows lookups again when the minute is over", async () => {
    const server = startServer();
    await repeat(31, () => lookup(server, FIRST_CLIENT));
    server.clock.advanceBy(RATE_LIMIT_WINDOW_MS - 1);
    expect((await lookup(server, FIRST_CLIENT)).statusCode).toBe(429);
    server.clock.advanceBy(1);
    expect((await lookup(server, FIRST_CLIENT)).statusCode).toBe(404);
  });

  it("counts each IP address on its own", async () => {
    const server = startServer();
    await repeat(31, () => lookup(server, FIRST_CLIENT));
    expect((await lookup(server, SECOND_CLIENT)).statusCode).toBe(404);
  });

  it("keeps the creation limit and the lookup limit apart", async () => {
    const server = startServer();
    await repeat(11, () => create(server, FIRST_CLIENT));
    expect((await lookup(server, FIRST_CLIENT)).statusCode).toBe(404);
    await repeat(31, () => lookup(server, SECOND_CLIENT));
    expect((await create(server, SECOND_CLIENT)).statusCode).toBe(201);
  });
});
