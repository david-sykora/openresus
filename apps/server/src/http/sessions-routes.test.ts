import { afterEach, describe, expect, it } from "vitest";

import {
  ApiErrorSchema,
  CreateSessionResponseSchema,
  ScenarioIdSchema,
  SessionInfoSchema,
  SessionPublicInfoSchema,
} from "@openresus/protocol";
import type { CreateSessionResponse } from "@openresus/protocol";

import { hashInstructorToken } from "../domain/sessions/instructor-token.js";
import { createSequenceRandom } from "../domain/sessions/sequence-random.test-support.js";
import { MAX_CODE_ATTEMPTS } from "../domain/sessions/session-code.js";
import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { createTestServer } from "./fixtures.test-support.js";

import type { TestServer, TestServerOptions } from "./fixtures.test-support.js";
import type { LightMyRequestResponse } from "fastify";

const OPEN_SERVERS: TestServer[] = [];
const VALID_BODY = { allowedDevices: [FIXTURE_DEVICE_ID] };
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000999";

function startServer(options: TestServerOptions = {}): TestServer {
  const server = createTestServer(options);
  OPEN_SERVERS.push(server);
  return server;
}

afterEach(async () => {
  for (const server of OPEN_SERVERS.splice(0)) {
    await server.close();
  }
});

function json(response: LightMyRequestResponse): unknown {
  return JSON.parse(response.body);
}

async function createSession(
  server: TestServer,
  body: unknown = VALID_BODY,
): Promise<LightMyRequestResponse> {
  return server.app.inject({
    method: "POST",
    url: "/api/sessions",
    payload: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

async function createdSession(server: TestServer): Promise<CreateSessionResponse> {
  const response = await createSession(server);
  expect(response.statusCode).toBe(201);
  return CreateSessionResponseSchema.parse(json(response));
}

async function getInfo(
  server: TestServer,
  id: string,
  authorization?: string,
): Promise<LightMyRequestResponse> {
  return server.app.inject({
    method: "GET",
    url: `/api/sessions/${id}`,
    ...(authorization === undefined ? {} : { headers: { authorization } }),
  });
}

describe("POST /api/sessions", () => {
  it("creates a session and answers 201 with id, code and token", async () => {
    const server = startServer();
    const response = await createSession(server);
    expect(response.statusCode).toBe(201);
    const body = CreateSessionResponseSchema.parse(json(response));
    expect(Object.keys(body).sort()).toEqual(["instructorToken", "sessionCode", "sessionId"]);
    expect(server.storage.sessions.findById(body.sessionId)?.code).toBe(body.sessionCode);
  });

  it("asks caches not to store the answer that carries the token", async () => {
    const server = startServer();
    const response = await createSession(server);
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("gives a code of six characters from the code alphabet", async () => {
    const server = startServer();
    const { sessionCode } = await createdSession(server);
    expect(sessionCode).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/u);
  });

  it("stores the hash of the token and never the token", async () => {
    const server = startServer();
    const created = await createdSession(server);
    const stored = server.storage.sessions.findById(created.sessionId);
    expect(stored?.instructorTokenHash).toBe(hashInstructorToken(created.instructorToken));
    expect(JSON.stringify(stored)).not.toContain(created.instructorToken);
  });

  it("stores the session idle with the requested devices", async () => {
    const server = startServer();
    const created = await createdSession(server);
    expect(server.storage.sessions.findById(created.sessionId)).toMatchObject({
      status: "idle",
      allowedDevices: [FIXTURE_DEVICE_ID],
    });
  });

  it("gives every session its own id, code and token", async () => {
    const server = startServer();
    const first = await createdSession(server);
    const second = await createdSession(server);
    expect(second.sessionId).not.toBe(first.sessionId);
    expect(second.sessionCode).not.toBe(first.sessionCode);
    expect(second.instructorToken).not.toBe(first.instructorToken);
  });

  it.each([
    ["no body", undefined],
    ["an empty object", {}],
    ["an empty device list", { allowedDevices: [] }],
    ["a repeated device", { allowedDevices: [FIXTURE_DEVICE_ID, FIXTURE_DEVICE_ID] }],
    ["an unknown device", { allowedDevices: ["toaster"] }],
    ["a device that is not a string", { allowedDevices: [1] }],
    ["an unknown field", { allowedDevices: [FIXTURE_DEVICE_ID], admin: true }],
    ["a list that is not an array", { allowedDevices: FIXTURE_DEVICE_ID }],
  ])("rejects %s with invalidPayload and stores nothing", async (_name, body) => {
    const server = startServer();
    const response = await server.app.inject({
      method: "POST",
      url: "/api/sessions",
      ...(body === undefined
        ? {}
        : { payload: JSON.stringify(body), headers: { "content-type": "application/json" } }),
    });
    expect(response.statusCode).toBe(400);
    expect(ApiErrorSchema.parse(json(response)).error).toBe("invalidPayload");
    expect(server.storage.sessions.listExpired("9999-12-31T23:59:59.999Z")).toEqual([]);
  });

  it("answers conflict (409) when no free code is found in ten attempts", async () => {
    const code = [0, 0, 0, 0, 0, 0];
    const taken = Array.from({ length: MAX_CODE_ATTEMPTS }, () => code).flat();
    const server = startServer({
      secureRandom: createSequenceRandom({ ints: [...code, ...taken] }),
    });
    await createdSession(server);
    const response = await createSession(server);
    expect(response.statusCode).toBe(409);
    expect(ApiErrorSchema.parse(json(response)).error).toBe("conflict");
  });

  it("retries a taken code and then succeeds", async () => {
    const first = [0, 0, 0, 0, 0, 0];
    const second = [1, 1, 1, 1, 1, 1];
    const server = startServer({
      secureRandom: createSequenceRandom({ ints: [...first, ...first, ...second] }),
    });
    await createdSession(server);
    const response = await createSession(server);
    expect(response.statusCode).toBe(201);
    expect(CreateSessionResponseSchema.parse(json(response)).sessionCode).toBe("BBBBBB");
  });
});

describe("GET /api/sessions/:code/public", () => {
  it("returns the allowed devices and the status", async () => {
    const server = startServer();
    const created = await createdSession(server);
    const response = await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionCode}/public`,
    });
    expect(response.statusCode).toBe(200);
    expect(SessionPublicInfoSchema.parse(json(response))).toEqual({
      allowedDevices: [FIXTURE_DEVICE_ID],
      status: "idle",
      lockedDevices: [],
    });
  });

  it("MP-07 lists the models the chosen scenario locks", async () => {
    const server = startServer();
    const created = CreateSessionResponseSchema.parse(
      json(await createSession(server, { allowedDevices: ["monitor-b8", "monitor-l15"] })),
    );
    server.storage.sessions.setScenario(created.sessionId, ScenarioIdSchema.parse("als-adult"));
    const response = await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionCode}/public`,
    });
    expect(SessionPublicInfoSchema.parse(json(response)).lockedDevices).toEqual([
      {
        deviceId: "monitor-b8",
        missingActions: ["defibrillate", "analysisStarted"],
      },
    ]);
  });

  it("does not reveal the id, the token or the hash", async () => {
    const server = startServer();
    const created = await createdSession(server);
    const response = await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionCode}/public`,
    });
    expect(response.body).not.toContain(created.sessionId);
    expect(response.body).not.toContain(created.instructorToken);
    expect(response.body).not.toContain(hashInstructorToken(created.instructorToken));
  });

  it("answers notFound (404) for a code no session has", async () => {
    const server = startServer();
    const response = await server.app.inject({ method: "GET", url: "/api/sessions/ZZZZZZ/public" });
    expect(response.statusCode).toBe(404);
    expect(ApiErrorSchema.parse(json(response)).error).toBe("notFound");
  });

  it("answers notFound for the code of an ended session", async () => {
    const server = startServer();
    const created = await createdSession(server);
    server.storage.sessions.updateStatus(created.sessionId, "ended");
    const response = await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionCode}/public`,
    });
    expect(response.statusCode).toBe(404);
  });

  it("reports the status of a running session", async () => {
    const server = startServer();
    const created = await createdSession(server);
    server.storage.sessions.updateStatus(created.sessionId, "running");
    const response = await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionCode}/public`,
    });
    expect(SessionPublicInfoSchema.parse(json(response)).status).toBe("running");
  });

  it("finds a session when the code is typed in lower case", async () => {
    const server = startServer();
    const created = await createdSession(server);
    const response = await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionCode.toLowerCase()}/public`,
    });
    expect(response.statusCode).toBe(200);
    expect(SessionPublicInfoSchema.parse(json(response))).toEqual({
      allowedDevices: [FIXTURE_DEVICE_ID],
      status: "idle",
      lockedDevices: [],
    });
  });

  it("answers a lower-case code that no session has with notFound", async () => {
    const server = startServer();
    const response = await server.app.inject({ method: "GET", url: "/api/sessions/zzzzzz/public" });
    expect(response.statusCode).toBe(404);
  });

  it.each(["ABCDE", "ABCDEFG", "abcde", "ABCDE0", "abcdeo", "ABC-EF"])(
    "rejects the malformed code %s with invalidPayload",
    async (code) => {
      const server = startServer();
      const response = await server.app.inject({
        method: "GET",
        url: `/api/sessions/${code}/public`,
      });
      expect(response.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(json(response)).error).toBe("invalidPayload");
    },
  );
});

describe("GET /api/sessions/:id", () => {
  it("returns the full session information for the right token", async () => {
    const server = startServer();
    const created = await createdSession(server);
    const response = await getInfo(server, created.sessionId, `Bearer ${created.instructorToken}`);
    expect(response.statusCode).toBe(200);
    expect(SessionInfoSchema.parse(json(response))).toEqual({
      sessionId: created.sessionId,
      sessionCode: created.sessionCode,
      status: "idle",
      allowedDevices: [FIXTURE_DEVICE_ID],
    });
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("never returns the token or its hash", async () => {
    const server = startServer();
    const created = await createdSession(server);
    const response = await getInfo(server, created.sessionId, `Bearer ${created.instructorToken}`);
    expect(response.body).not.toContain(created.instructorToken);
    expect(response.body).not.toContain(hashInstructorToken(created.instructorToken));
  });

  it("accepts the scheme in any letter case", async () => {
    const server = startServer();
    const created = await createdSession(server);
    const response = await getInfo(server, created.sessionId, `bEaReR ${created.instructorToken}`);
    expect(response.statusCode).toBe(200);
  });

  it("still returns an ended session to its instructor", async () => {
    const server = startServer();
    const created = await createdSession(server);
    server.storage.sessions.updateStatus(created.sessionId, "ended");
    const response = await getInfo(server, created.sessionId, `Bearer ${created.instructorToken}`);
    expect(SessionInfoSchema.parse(json(response)).status).toBe("ended");
  });

  it("answers unauthorized (401) without an Authorization header", async () => {
    const server = startServer();
    const created = await createdSession(server);
    const response = await getInfo(server, created.sessionId);
    expect(response.statusCode).toBe(401);
    expect(ApiErrorSchema.parse(json(response)).error).toBe("unauthorized");
  });

  it("answers unauthorized for the token of another session", async () => {
    const server = startServer();
    const first = await createdSession(server);
    const second = await createdSession(server);
    const response = await getInfo(server, first.sessionId, `Bearer ${second.instructorToken}`);
    expect(response.statusCode).toBe(401);
    expect(ApiErrorSchema.parse(json(response)).error).toBe("unauthorized");
  });

  it.each([
    ["a wrong token", "Bearer wrong"],
    ["an empty token", "Bearer "],
    ["only the scheme", "Bearer"],
    ["another scheme", "Basic dXNlcjpwYXNz"],
    ["the token without a scheme", "abc"],
    ["a token with a second part", "Bearer one two"],
    ["a doubled space", "Bearer  token"],
  ])("answers unauthorized for %s", async (_name, header) => {
    const server = startServer();
    const created = await createdSession(server);
    const response = await getInfo(server, created.sessionId, header);
    expect(response.statusCode).toBe(401);
    expect(ApiErrorSchema.parse(json(response)).error).toBe("unauthorized");
  });

  it("does not accept the token in the query string", async () => {
    const server = startServer();
    const created = await createdSession(server);
    const response = await server.app.inject({
      method: "GET",
      url: `/api/sessions/${created.sessionId}?token=${created.instructorToken}`,
    });
    expect(response.statusCode).toBe(401);
  });

  it("answers a session that does not exist exactly like a wrong token", async () => {
    const server = startServer();
    const created = await createdSession(server);
    const wrongToken = await getInfo(server, created.sessionId, "Bearer wrong");
    const unknownSession = await getInfo(server, UNKNOWN_ID, `Bearer ${created.instructorToken}`);
    const unknownNoHeader = await getInfo(server, UNKNOWN_ID);
    expect(unknownSession.statusCode).toBe(wrongToken.statusCode);
    expect(unknownSession.body).toBe(wrongToken.body);
    expect(unknownNoHeader.statusCode).toBe(401);
    expect(unknownNoHeader.body).toBe(wrongToken.body);
  });

  it("rejects an id that is not a UUID with invalidPayload", async () => {
    const server = startServer();
    const response = await getInfo(server, "not-a-uuid", "Bearer x");
    expect(response.statusCode).toBe(400);
    expect(ApiErrorSchema.parse(json(response)).error).toBe("invalidPayload");
  });
});
