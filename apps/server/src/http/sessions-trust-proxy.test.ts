import { afterEach, describe, expect, it } from "vitest";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { createTestServer } from "./fixtures.test-support.js";

import type { TestServer } from "./fixtures.test-support.js";
import type { LightMyRequestResponse } from "fastify";

const OPEN_SERVERS: TestServer[] = [];
const PROXY = "172.16.0.1";
const CLIENT_A = "203.0.113.10";
const CLIENT_B = "203.0.113.20";

function startServer(trustProxy: false | number): TestServer {
  const server = createTestServer({ config: { trustProxy } });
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
  forwardedFor: string | undefined,
  socketAddress = PROXY,
): Promise<LightMyRequestResponse> {
  return server.app.inject({
    method: "POST",
    url: "/api/sessions",
    remoteAddress: socketAddress,
    payload: JSON.stringify({ allowedDevices: [FIXTURE_DEVICE_ID] }),
    headers: {
      "content-type": "application/json",
      ...(forwardedFor === undefined ? {} : { "x-forwarded-for": forwardedFor }),
    },
  });
}

async function fillMinuteLimit(
  server: TestServer,
  forwardedFor: string | undefined,
): Promise<readonly number[]> {
  const statuses: number[] = [];
  for (let index = 0; index < 10; index += 1) {
    statuses.push((await create(server, forwardedFor)).statusCode);
  }
  return statuses;
}

describe("TRUST_PROXY and the rate limit key", () => {
  it("uses the socket address when TRUST_PROXY is off, so forwarded addresses are ignored", async () => {
    const server = startServer(false);
    await fillMinuteLimit(server, CLIENT_A);
    expect((await create(server, CLIENT_A)).statusCode).toBe(429);
    expect((await create(server, CLIENT_B)).statusCode).toBe(429);
    expect((await create(server, undefined)).statusCode).toBe(429);
  });

  it("gives a client that spoofs the header no new allowance when TRUST_PROXY is off", async () => {
    const server = startServer(false);
    const spoofed = ["198.51.100.1", "198.51.100.2", "198.51.100.3"];
    for (let index = 0; index < 10; index += 1) {
      await create(server, spoofed[index % spoofed.length]);
    }
    expect((await create(server, "198.51.100.99")).statusCode).toBe(429);
  });

  it("keys on the forwarded address when TRUST_PROXY is enabled", async () => {
    const server = startServer(1);
    expect(await fillMinuteLimit(server, CLIENT_A)).toEqual(Array.from({ length: 10 }, () => 201));
    expect((await create(server, CLIENT_A)).statusCode).toBe(429);
    expect((await create(server, CLIENT_B)).statusCode).toBe(201);
  });

  it("falls back to the socket address when the trusted proxy sends no header", async () => {
    const server = startServer(1);
    await fillMinuteLimit(server, undefined);
    expect((await create(server, undefined)).statusCode).toBe(429);
    expect((await create(server, CLIENT_A)).statusCode).toBe(201);
  });

  it("trusts only the configured number of hops, so a spoofed entry does not help", async () => {
    const server = startServer(1);
    for (let index = 0; index < 10; index += 1) {
      await create(server, `198.51.100.${String(index)}, ${CLIENT_A}`);
    }
    expect((await create(server, `198.51.100.200, ${CLIENT_A}`)).statusCode).toBe(429);
    expect((await create(server, `198.51.100.200, ${CLIENT_B}`)).statusCode).toBe(201);
  });

  it("looks one entry further back for two trusted hops", async () => {
    const server = startServer(2);
    for (let index = 0; index < 10; index += 1) {
      await create(server, `${CLIENT_A}, 10.1.1.${String(index)}`);
    }
    expect((await create(server, `${CLIENT_A}, 10.1.1.200`)).statusCode).toBe(429);
    expect((await create(server, `${CLIENT_B}, 10.1.1.200`)).statusCode).toBe(201);
  });

  it("applies to the public lookup limit too", async () => {
    const server = startServer(1);
    const lookup = async (forwardedFor: string): Promise<number> =>
      (
        await server.app.inject({
          method: "GET",
          url: "/api/sessions/ZZZZZZ/public",
          remoteAddress: PROXY,
          headers: { "x-forwarded-for": forwardedFor },
        })
      ).statusCode;
    for (let index = 0; index < 30; index += 1) {
      await lookup(CLIENT_A);
    }
    expect(await lookup(CLIENT_A)).toBe(429);
    expect(await lookup(CLIENT_B)).toBe(404);
  });
});
