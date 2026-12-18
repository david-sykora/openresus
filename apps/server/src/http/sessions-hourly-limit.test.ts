import { afterEach, describe, expect, it } from "vitest";

import { ApiErrorSchema } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { createTestServer } from "./fixtures.test-support.js";
import { RATE_LIMIT_WINDOW_MS, SESSION_CREATE_HOURLY_WINDOW_MS } from "./rate-limit.js";

import type { TestServer } from "./fixtures.test-support.js";
import type { LightMyRequestResponse } from "fastify";

const OPEN_SERVERS: TestServer[] = [];
const FIRST_CLIENT = "10.0.0.1";
const SECOND_CLIENT = "10.0.0.2";
const HOUR_MS = 60 * 60 * 1000;

function startServer(maxSessionsPerIpPerHour?: number): TestServer {
  const server = createTestServer(
    maxSessionsPerIpPerHour === undefined ? {} : { config: { maxSessionsPerIpPerHour } },
  );
  OPEN_SERVERS.push(server);
  return server;
}

afterEach(async () => {
  for (const server of OPEN_SERVERS.splice(0)) {
    await server.close();
  }
});

async function create(
  server: TestServer,
  client: string,
  body: unknown = { allowedDevices: [FIXTURE_DEVICE_ID] },
): Promise<LightMyRequestResponse> {
  return server.app.inject({
    method: "POST",
    url: "/api/sessions",
    remoteAddress: client,
    payload: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

async function createMany(
  server: TestServer,
  client: string,
  count: number,
): Promise<readonly number[]> {
  const statuses: number[] = [];
  for (let index = 0; index < count; index += 1) {
    statuses.push((await create(server, client)).statusCode);
  }
  return statuses;
}

describe("hourly cap on sessions per IP address", () => {
  it("allows the configured number of sessions per hour and rejects the next with rateLimited", async () => {
    const server = startServer(3);
    expect(await createMany(server, FIRST_CLIENT, 3)).toEqual([201, 201, 201]);
    const rejected = await create(server, FIRST_CLIENT);
    expect(rejected.statusCode).toBe(429);
    expect(ApiErrorSchema.parse(JSON.parse(rejected.body)).error).toBe("rateLimited");
  });

  it("defaults to 20 sessions per hour, across several minutes", async () => {
    const server = startServer();
    expect(await createMany(server, FIRST_CLIENT, 10)).toEqual(
      Array.from({ length: 10 }, () => 201),
    );
    server.clock.advanceBy(RATE_LIMIT_WINDOW_MS);
    expect(await createMany(server, FIRST_CLIENT, 10)).toEqual(
      Array.from({ length: 10 }, () => 201),
    );
    server.clock.advanceBy(RATE_LIMIT_WINDOW_MS);
    const rejected = await create(server, FIRST_CLIENT);
    expect(rejected.statusCode).toBe(429);
    expect(ApiErrorSchema.parse(JSON.parse(rejected.body)).error).toBe("rateLimited");
  });

  it("keeps rejecting after the minute is over until the hour is over", async () => {
    const server = startServer(2);
    await createMany(server, FIRST_CLIENT, 2);
    server.clock.advanceBy(RATE_LIMIT_WINDOW_MS);
    expect((await create(server, FIRST_CLIENT)).statusCode).toBe(429);
    server.clock.advanceBy(SESSION_CREATE_HOURLY_WINDOW_MS - RATE_LIMIT_WINDOW_MS - 1);
    expect((await create(server, FIRST_CLIENT)).statusCode).toBe(429);
    server.clock.advanceBy(1);
    expect((await create(server, FIRST_CLIENT)).statusCode).toBe(201);
  });

  it("uses a window of one hour on the injected clock", () => {
    expect(SESSION_CREATE_HOURLY_WINDOW_MS).toBe(HOUR_MS);
  });

  it("tells the client when to retry", async () => {
    const server = startServer(1);
    await create(server, FIRST_CLIENT);
    server.clock.advanceBy(10 * 60 * 1000);
    const rejected = await create(server, FIRST_CLIENT);
    expect(rejected.headers["retry-after"]).toBe("3000");
  });

  it("counts each IP address on its own", async () => {
    const server = startServer(1);
    await create(server, FIRST_CLIENT);
    expect((await create(server, FIRST_CLIENT)).statusCode).toBe(429);
    expect((await create(server, SECOND_CLIENT)).statusCode).toBe(201);
  });

  it("does not count requests that fail validation", async () => {
    const server = startServer(2);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await create(server, FIRST_CLIENT, {})).statusCode).toBe(400);
    }
    expect(await createMany(server, FIRST_CLIENT, 2)).toEqual([201, 201]);
  });

  it("does not count requests the per-minute limit rejected", async () => {
    const server = startServer(12);
    expect(await createMany(server, FIRST_CLIENT, 10)).toEqual(
      Array.from({ length: 10 }, () => 201),
    );
    expect(await createMany(server, FIRST_CLIENT, 5)).toEqual(Array.from({ length: 5 }, () => 429));
    server.clock.advanceBy(RATE_LIMIT_WINDOW_MS);
    expect(await createMany(server, FIRST_CLIENT, 3)).toEqual([201, 201, 429]);
  });

  it("keeps the per-minute limit of 10 when the hourly cap is higher", async () => {
    const server = startServer(100);
    await createMany(server, FIRST_CLIENT, 10);
    expect((await create(server, FIRST_CLIENT)).statusCode).toBe(429);
    server.clock.advanceBy(RATE_LIMIT_WINDOW_MS);
    expect((await create(server, FIRST_CLIENT)).statusCode).toBe(201);
  });

  it("does not limit the public lookup", async () => {
    const server = startServer(1);
    await create(server, FIRST_CLIENT);
    await create(server, FIRST_CLIENT);
    const lookup = await server.app.inject({
      method: "GET",
      url: "/api/sessions/ZZZZZZ/public",
      remoteAddress: FIRST_CLIENT,
    });
    expect(lookup.statusCode).toBe(404);
  });
});
