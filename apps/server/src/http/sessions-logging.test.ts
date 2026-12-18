import { afterEach, describe, expect, it } from "vitest";

import { CreateSessionResponseSchema } from "@openresus/protocol";
import type { CreateSessionResponse } from "@openresus/protocol";

import { hashInstructorToken } from "../domain/sessions/instructor-token.js";
import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { createTestServer } from "./fixtures.test-support.js";

import type { TestServer } from "./fixtures.test-support.js";

const OPEN_SERVERS: TestServer[] = [];
const WRONG_TOKEN = "wrong-token-that-must-not-be-logged";

function startServer(): TestServer {
  const server = createTestServer({ logLevel: "trace" });
  OPEN_SERVERS.push(server);
  return server;
}

afterEach(async () => {
  for (const server of OPEN_SERVERS.splice(0)) {
    await server.close();
  }
});

async function createSession(server: TestServer): Promise<CreateSessionResponse> {
  const response = await server.app.inject({
    method: "POST",
    url: "/api/sessions",
    payload: JSON.stringify({ allowedDevices: [FIXTURE_DEVICE_ID] }),
    headers: { "content-type": "application/json" },
  });
  return CreateSessionResponseSchema.parse(JSON.parse(response.body));
}

function expectNoSecretsLogged(
  server: TestServer,
  created: CreateSessionResponse,
  extra: readonly string[] = [],
): void {
  const log = server.logLines().join("\n");
  expect(log.length).toBeGreaterThan(0);
  for (const secret of [
    created.instructorToken,
    hashInstructorToken(created.instructorToken),
    ...extra,
  ]) {
    expect(log).not.toContain(secret);
  }
}

describe("logging of session requests", () => {
  it("does not log the token or its hash when a session is created and read", async () => {
    const server = startServer();
    const created = await createSession(server);
    await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionId}`,
      headers: { authorization: `Bearer ${created.instructorToken}` },
    });
    await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionCode}/public`,
    });
    expectNoSecretsLogged(server, created);
    expect(server.logLines().some((line) => line.includes("/api/sessions"))).toBe(true);
  });

  it("does not log the tokens of failed authentication", async () => {
    const server = startServer();
    const created = await createSession(server);
    await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionId}`,
      headers: { authorization: `Bearer ${WRONG_TOKEN}` },
    });
    await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionId}`,
      headers: { authorization: "Bearer" },
    });
    expectNoSecretsLogged(server, created, [WRONG_TOKEN, hashInstructorToken(WRONG_TOKEN)]);
  });

  it("does not log a token sent to the public lookup", async () => {
    const server = startServer();
    const created = await createSession(server);
    await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionId}/public`,
      headers: { authorization: `Bearer ${created.instructorToken}` },
    });
    expectNoSecretsLogged(server, created);
  });

  it("does not log tokens when a request is rate limited", async () => {
    const server = startServer();
    const created = await createSession(server);
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await server.app.inject({
        method: "POST",
        url: "/api/sessions",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${created.instructorToken}`,
        },
        payload: JSON.stringify({ allowedDevices: [FIXTURE_DEVICE_ID] }),
      });
    }
    expectNoSecretsLogged(server, created);
    expect(server.logLines().some((line) => line.includes("429"))).toBe(true);
  });

  it("does not log tokens when a request fails with an internal error", async () => {
    const server = startServer();
    const created = await createSession(server);
    server.storage.close();
    const response = await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionId}`,
      headers: { authorization: `Bearer ${created.instructorToken}` },
    });
    expect(response.statusCode).toBe(500);
    expectNoSecretsLogged(server, created);
    expect(server.logLines().some((line) => line.includes("unhandled error"))).toBe(true);
  });
});
