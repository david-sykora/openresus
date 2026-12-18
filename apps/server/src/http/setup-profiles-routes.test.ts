import { afterEach, describe, expect, it } from "vitest";

import {
  ApiErrorSchema,
  CreateSessionResponseSchema,
  SetupProfileDetailResponseSchema,
  SetupProfileListResponseSchema,
  SetupProfileSummarySchema,
  monitorB8AlarmTrainingProfile,
  monitorB8FactoryProfile,
  monitorD3AedTrainingProfile,
  monitorD3FactoryProfile,
  monitorL15FactoryProfile,
} from "@openresus/protocol";
import type { CreateSessionResponse, SetupProfileSummary } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { createTestServer } from "./fixtures.test-support.js";
import { RATE_LIMIT_WINDOW_MS, SETUP_PROFILES_LIMIT } from "./rate-limit.js";

import type { TestServer } from "./fixtures.test-support.js";
import type { LightMyRequestResponse } from "fastify";

const OPEN: TestServer[] = [];
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000999";
const DEVICE = FIXTURE_DEVICE_ID;
const CREATE_BODY = {
  deviceId: DEVICE,
  name: "Evening course",
  baseProfileId: "factory",
  profile: monitorL15FactoryProfile,
};

afterEach(async () => {
  for (const server of OPEN.splice(0)) {
    await server.close();
  }
});

function json(response: LightMyRequestResponse): unknown {
  return JSON.parse(response.body);
}

async function addSession(server: TestServer): Promise<CreateSessionResponse> {
  const response = await server.app.inject({
    method: "POST",
    url: "/api/sessions",
    payload: JSON.stringify({ allowedDevices: [DEVICE] }),
    headers: { "content-type": "application/json" },
  });
  return CreateSessionResponseSchema.parse(json(response));
}

interface Started {
  readonly server: TestServer;
  readonly session: CreateSessionResponse;
}

async function start(): Promise<Started> {
  const server = createTestServer();
  OPEN.push(server);
  return { server, session: await addSession(server) };
}

function authOf(session: CreateSessionResponse, token = session.instructorToken): string {
  return `Bearer ${token}`;
}

async function request(
  server: TestServer,
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  authorization: string | null,
  payload?: unknown,
): Promise<LightMyRequestResponse> {
  const headers: Record<string, string> = {};
  if (authorization !== null) {
    headers["authorization"] = authorization;
  }
  if (payload !== undefined) {
    headers["content-type"] = "application/json";
  }
  return server.app.inject({
    method,
    url: path,
    headers,
    ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }),
  });
}

async function createCustom(
  server: TestServer,
  session: CreateSessionResponse,
  name = CREATE_BODY.name,
): Promise<SetupProfileSummary> {
  const response = await request(
    server,
    "POST",
    `/api/sessions/${session.sessionId}/setup-profiles`,
    authOf(session),
    { ...CREATE_BODY, name },
  );
  expect(response.statusCode).toBe(201);
  return SetupProfileSummarySchema.parse(json(response));
}

describe("GET /api/sessions/:id/setup-profiles", () => {
  it("lists built-ins first in fixed order, then custom by name", async () => {
    const { server, session } = await start();
    await createCustom(server, session, "Zed");
    await createCustom(server, session, "Alpha");
    const response = await request(
      server,
      "GET",
      `/api/sessions/${session.sessionId}/setup-profiles?deviceId=${DEVICE}`,
      authOf(session),
    );
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const listed = SetupProfileListResponseSchema.parse(json(response));
    expect(listed.profiles.map((entry) => entry.id)).toEqual([
      "factory",
      "aed-training",
      "aed-passcode",
      "als-training",
      listed.profiles[4]?.id,
      listed.profiles[5]?.id,
    ]);
    expect(listed.profiles.slice(0, 4).every((entry) => entry.builtin)).toBe(true);
    expect(listed.profiles[0]).toMatchObject({
      builtin: true,
      nameKey: "controlPanel.setupProfiles.builtin.factory",
    });
    expect(listed.profiles.slice(4).map((entry) => (entry.builtin ? "" : entry.name))).toEqual([
      "Alpha",
      "Zed",
    ]);
  });
});

describe("GET /api/sessions/:id/setup-profiles/:profileId", () => {
  it("answers a built-in and a custom profile with their values", async () => {
    const { server, session } = await start();
    const created = await createCustom(server, session);
    const builtin = await request(
      server,
      "GET",
      `/api/sessions/${session.sessionId}/setup-profiles/factory?deviceId=${DEVICE}`,
      authOf(session),
    );
    expect(SetupProfileDetailResponseSchema.parse(json(builtin))).toMatchObject({
      id: "factory",
      builtin: true,
      profile: monitorL15FactoryProfile,
    });
    const custom = await request(
      server,
      "GET",
      `/api/sessions/${session.sessionId}/setup-profiles/${created.id}?deviceId=${DEVICE}`,
      authOf(session),
    );
    expect(SetupProfileDetailResponseSchema.parse(json(custom))).toMatchObject({
      id: created.id,
      builtin: false,
      name: "Evening course",
      profile: monitorL15FactoryProfile,
    });
  });
});

describe("GET /api/sessions/:id/setup-profiles/:profileId by model", () => {
  it("FD-03 answers the built-in of the model asked for when both models have the id", async () => {
    const { server, session } = await start();
    const base = `/api/sessions/${session.sessionId}/setup-profiles/als-training`;
    const c3 = await request(server, "GET", `${base}?deviceId=monitor-c3`, authOf(session));
    expect(c3.statusCode).toBe(200);
    expect(SetupProfileDetailResponseSchema.parse(json(c3))).toMatchObject({
      id: "als-training",
      deviceId: "monitor-c3",
      builtin: true,
    });
    const l15 = await request(server, "GET", `${base}?deviceId=monitor-l15`, authOf(session));
    expect(SetupProfileDetailResponseSchema.parse(json(l15))).toMatchObject({
      id: "als-training",
      deviceId: "monitor-l15",
    });
  });

  it("FD-03 answers notFound for a custom profile of another model and the profile for its own", async () => {
    const { server, session } = await start();
    const created = await createCustom(server, session);
    const path = `/api/sessions/${session.sessionId}/setup-profiles/${created.id}`;
    const other = await request(server, "GET", `${path}?deviceId=monitor-c3`, authOf(session));
    expect(other.statusCode).toBe(404);
    expect(ApiErrorSchema.parse(json(other)).error).toBe("notFound");
    const own = await request(server, "GET", `${path}?deviceId=monitor-l15`, authOf(session));
    expect(own.statusCode).toBe(200);
  });

  it("FD-03 refuses a detail request without or with an unknown deviceId", async () => {
    const { server, session } = await start();
    const path = `/api/sessions/${session.sessionId}/setup-profiles/factory`;
    for (const query of ["", "?deviceId=pump-x", "?deviceId=monitor-l15&extra=1"]) {
      const response = await request(server, "GET", `${path}${query}`, authOf(session));
      expect(response.statusCode, query).toBe(400);
      expect(ApiErrorSchema.parse(json(response)).error).toBe("invalidPayload");
    }
  });
});

describe("POST PUT DELETE setup profiles", () => {
  it("L15-SET-210 creates, updates and deletes a custom profile", async () => {
    const { server, session } = await start();
    const created = await createCustom(server, session);
    expect(created).toMatchObject({
      builtin: false,
      name: "Evening course",
      baseProfileId: "factory",
    });
    const path = `/api/sessions/${session.sessionId}/setup-profiles/${created.id}`;
    const renamed = await request(server, "PUT", path, authOf(session), { name: "ALS course" });
    expect(json(renamed)).toMatchObject({ builtin: false, name: "ALS course" });
    const removed = await request(server, "DELETE", path, authOf(session));
    expect(removed.statusCode).toBe(204);
    const missing = await request(server, "GET", `${path}?deviceId=${DEVICE}`, authOf(session));
    expect(ApiErrorSchema.parse(json(missing)).error).toBe("notFound");
  });

  it("L15-SET-210 gives another session no way to list, read, copy, change or delete a custom profile", async () => {
    const { server, session } = await start();
    const other = await addSession(server);
    const created = await createCustom(server, session);
    const list = `/api/sessions/${other.sessionId}/setup-profiles`;
    const path = `${list}/${created.id}`;

    const listed = await request(server, "GET", `${list}?deviceId=${DEVICE}`, authOf(other));
    const { profiles } = SetupProfileListResponseSchema.parse(json(listed));
    expect(profiles.every((profile) => profile.builtin)).toBe(true);

    const refused = [
      await request(server, "GET", `${path}?deviceId=${DEVICE}`, authOf(other)),
      await request(server, "PUT", path, authOf(other), { name: "Taken over" }),
      await request(server, "DELETE", path, authOf(other)),
      await request(server, "POST", list, authOf(other), {
        ...CREATE_BODY,
        name: "Copy",
        baseProfileId: created.id,
      }),
    ];
    for (const response of refused) {
      expect(response.statusCode).toBe(404);
      expect(ApiErrorSchema.parse(json(response)).error).toBe("notFound");
    }

    const kept = await request(
      server,
      "GET",
      `/api/sessions/${session.sessionId}/setup-profiles/${created.id}?deviceId=${DEVICE}`,
      authOf(session),
    );
    expect(json(kept)).toMatchObject({ name: "Evening course" });
  });

  it("refuses an empty update body with invalidPayload", async () => {
    const { server, session } = await start();
    const created = await createCustom(server, session);
    const response = await request(
      server,
      "PUT",
      `/api/sessions/${session.sessionId}/setup-profiles/${created.id}`,
      authOf(session),
      {},
    );
    expect(response.statusCode).toBe(400);
    expect(ApiErrorSchema.parse(json(response)).error).toBe("invalidPayload");
  });

  it("refuses changing or deleting a built-in, a duplicate name and unknown ids", async () => {
    const { server, session } = await start();
    const base = `/api/sessions/${session.sessionId}/setup-profiles`;
    const token = authOf(session);
    await createCustom(server, session, "Taken");
    const builtinPut = await request(server, "PUT", `${base}/factory`, token, { name: "x" });
    expect(ApiErrorSchema.parse(json(builtinPut))).toMatchObject({ error: "conflict" });
    expect((await request(server, "DELETE", `${base}/factory`, token)).statusCode).toBe(409);
    const duplicate = await request(server, "POST", base, token, { ...CREATE_BODY, name: "taken" });
    expect(ApiErrorSchema.parse(json(duplicate)).error).toBe("conflict");
    expect(
      ApiErrorSchema.parse(
        json(await request(server, "GET", `${base}/NotKebab?deviceId=${DEVICE}`, token)),
      ).error,
    ).toBe("invalidPayload");
    expect(
      ApiErrorSchema.parse(
        json(
          await request(server, "GET", `${base}/custom-${UNKNOWN_ID}?deviceId=${DEVICE}`, token),
        ),
      ).error,
    ).toBe("notFound");
  });

  it("answers invalidPayload with field paths for invalid content", async () => {
    const { server, session } = await start();
    const response = await request(
      server,
      "POST",
      `/api/sessions/${session.sessionId}/setup-profiles`,
      authOf(session),
      { ...CREATE_BODY, profile: { not: "a profile" } },
    );
    expect(response.statusCode).toBe(400);
    const body = ApiErrorSchema.parse(json(response));
    expect(body.error).toBe("invalidPayload");
    expect(body.message).toMatch(/general|profile/u);
  });
});

describe("setup profile authorization and limits", () => {
  function expectUnauthorized(response: LightMyRequestResponse): void {
    expect(response.statusCode).toBe(401);
    expect(ApiErrorSchema.parse(json(response)).error).toBe("unauthorized");
  }

  it("answers unauthorized for a missing or wrong token and an unknown session", async () => {
    const { server, session } = await start();
    const path = `/api/sessions/${session.sessionId}/setup-profiles?deviceId=${DEVICE}`;
    expectUnauthorized(await request(server, "GET", path, null));
    expectUnauthorized(await request(server, "GET", path, "Bearer not-a-token"));
    expectUnauthorized(
      await request(
        server,
        "GET",
        `/api/sessions/${UNKNOWN_ID}/setup-profiles?deviceId=${DEVICE}`,
        authOf(session),
      ),
    );
  });

  it("an ended session may list profiles but may not write", async () => {
    const { server, session } = await start();
    server.storage.sessions.updateStatus(session.sessionId, "ended");
    const listed = await request(
      server,
      "GET",
      `/api/sessions/${session.sessionId}/setup-profiles?deviceId=${DEVICE}`,
      authOf(session),
    );
    expect(listed.statusCode).toBe(200);
    const created = await request(
      server,
      "POST",
      `/api/sessions/${session.sessionId}/setup-profiles`,
      authOf(session),
      CREATE_BODY,
    );
    expect(ApiErrorSchema.parse(json(created)).error).toBe("sessionEnded");
  });

  it("limits each route to 60 requests per minute and IP", async () => {
    const { server, session } = await start();
    expect(SETUP_PROFILES_LIMIT).toBe(60);
    const path = `/api/sessions/${session.sessionId}/setup-profiles?deviceId=${DEVICE}`;
    let last = 200;
    for (let index = 0; index < SETUP_PROFILES_LIMIT; index += 1) {
      last = (await request(server, "GET", path, authOf(session))).statusCode;
    }
    expect(last).toBe(200);
    const limited = await request(server, "GET", path, authOf(session));
    expect(limited.statusCode).toBe(429);
    expect(ApiErrorSchema.parse(json(limited)).error).toBe("rateLimited");
    server.clock.advanceBy(RATE_LIMIT_WINDOW_MS);
    expect((await request(server, "GET", path, authOf(session))).statusCode).toBe(200);
  });
});

describe("the setup profiles of MonitorB8 (PR-09)", () => {
  const B8_BODY = {
    deviceId: "monitor-b8",
    name: "Alarm course",
    baseProfileId: "factory",
    profile: monitorB8FactoryProfile,
  };

  it("PR-09 B8-SET-004 B8-SET-041 lists factory, als-training and alarm-training as the built-ins of monitor-b8", async () => {
    const { server, session } = await start();
    const response = await request(
      server,
      "GET",
      `/api/sessions/${session.sessionId}/setup-profiles?deviceId=monitor-b8`,
      authOf(session),
    );
    expect(response.statusCode).toBe(200);
    const listed = SetupProfileListResponseSchema.parse(json(response));
    expect(listed.profiles.map((entry) => entry.id)).toEqual([
      "factory",
      "als-training",
      "alarm-training",
    ]);
    expect(listed.profiles.every((entry) => entry.builtin)).toBe(true);
    expect(listed.profiles.map((entry) => entry.builtin && entry.nameKey)).toEqual([
      "controlPanel.setupProfiles.builtin.factory",
      "controlPanel.setupProfiles.builtin.alsTraining",
      "controlPanel.setupProfiles.builtin.alarmTraining",
    ]);
  });

  it("PR-09 answers the alarm-training values of MonitorB8", async () => {
    const { server, session } = await start();
    const response = await request(
      server,
      "GET",
      `/api/sessions/${session.sessionId}/setup-profiles/alarm-training?deviceId=monitor-b8`,
      authOf(session),
    );
    expect(SetupProfileDetailResponseSchema.parse(json(response))).toMatchObject({
      id: "alarm-training",
      deviceId: "monitor-b8",
      builtin: true,
      profile: monitorB8AlarmTrainingProfile,
    });
  });

  it("PR-09 B8-SET-004 creates a custom MonitorB8 profile from factory and lists it after the built-ins", async () => {
    const { server, session } = await start();
    const base = `/api/sessions/${session.sessionId}/setup-profiles`;
    const created = await request(server, "POST", base, authOf(session), B8_BODY);
    expect(created.statusCode).toBe(201);
    expect(SetupProfileSummarySchema.parse(json(created))).toMatchObject({
      builtin: false,
      name: "Alarm course",
      baseProfileId: "factory",
    });
    const listed = SetupProfileListResponseSchema.parse(
      json(await request(server, "GET", `${base}?deviceId=monitor-b8`, authOf(session))),
    );
    expect(listed.profiles).toHaveLength(4);
    expect(listed.profiles.slice(0, 3).every((entry) => entry.builtin)).toBe(true);
  });

  it("PR-09 refuses a custom MonitorB8 profile with the values of another model", async () => {
    const { server, session } = await start();
    const response = await request(
      server,
      "POST",
      `/api/sessions/${session.sessionId}/setup-profiles`,
      authOf(session),
      { ...B8_BODY, profile: monitorL15FactoryProfile },
    );
    expect(response.statusCode).toBe(400);
    expect(ApiErrorSchema.parse(json(response)).error).toBe("invalidPayload");
  });

  it("PR-09 refuses to change or delete the built-in alarm-training with conflict", async () => {
    const { server, session } = await start();
    const path = `/api/sessions/${session.sessionId}/setup-profiles/alarm-training`;
    const token = authOf(session);
    const renamed = await request(server, "PUT", path, token, { name: "x" });
    expect(ApiErrorSchema.parse(json(renamed))).toMatchObject({ error: "conflict" });
    const removed = await request(server, "DELETE", path, token);
    expect(removed.statusCode).toBe(409);
  });
});

describe("the setup profiles of MonitorD3 (PR-09)", () => {
  const D3_BODY = {
    deviceId: "monitor-d3",
    name: "Defibrillation course",
    baseProfileId: "factory",
    profile: monitorD3FactoryProfile,
  };

  it("PR-09 D3-SET-004 lists factory, als-training and aed-training as the built-ins of monitor-d3", async () => {
    const { server, session } = await start();
    const response = await request(
      server,
      "GET",
      `/api/sessions/${session.sessionId}/setup-profiles?deviceId=monitor-d3`,
      authOf(session),
    );
    expect(response.statusCode).toBe(200);
    const listed = SetupProfileListResponseSchema.parse(json(response));
    expect(listed.profiles.map((entry) => entry.id)).toEqual([
      "factory",
      "als-training",
      "aed-training",
    ]);
    expect(listed.profiles.every((entry) => entry.builtin)).toBe(true);
    expect(listed.profiles.map((entry) => entry.builtin && entry.nameKey)).toEqual([
      "controlPanel.setupProfiles.builtin.factory",
      "controlPanel.setupProfiles.builtin.alsTraining",
      "controlPanel.setupProfiles.builtin.aedTraining",
    ]);
  });

  it("PR-09 answers the aed-training values of MonitorD3", async () => {
    const { server, session } = await start();
    const response = await request(
      server,
      "GET",
      `/api/sessions/${session.sessionId}/setup-profiles/aed-training?deviceId=monitor-d3`,
      authOf(session),
    );
    expect(SetupProfileDetailResponseSchema.parse(json(response))).toMatchObject({
      id: "aed-training",
      deviceId: "monitor-d3",
      builtin: true,
      profile: monitorD3AedTrainingProfile,
    });
  });

  it("PR-09 creates a custom MonitorD3 profile from factory and lists it after the built-ins", async () => {
    const { server, session } = await start();
    const base = `/api/sessions/${session.sessionId}/setup-profiles`;
    const created = await request(server, "POST", base, authOf(session), D3_BODY);
    expect(created.statusCode).toBe(201);
    expect(SetupProfileSummarySchema.parse(json(created))).toMatchObject({
      builtin: false,
      name: "Defibrillation course",
      baseProfileId: "factory",
    });
    const listed = SetupProfileListResponseSchema.parse(
      json(await request(server, "GET", `${base}?deviceId=monitor-d3`, authOf(session))),
    );
    expect(listed.profiles).toHaveLength(4);
    expect(listed.profiles.slice(0, 3).every((entry) => entry.builtin)).toBe(true);
  });

  it("PR-09 refuses a custom MonitorD3 profile with the values of another model", async () => {
    const { server, session } = await start();
    const response = await request(
      server,
      "POST",
      `/api/sessions/${session.sessionId}/setup-profiles`,
      authOf(session),
      { ...D3_BODY, profile: monitorB8FactoryProfile },
    );
    expect(response.statusCode).toBe(400);
    expect(ApiErrorSchema.parse(json(response)).error).toBe("invalidPayload");
  });

  it("PR-09 refuses to change or delete the built-in aed-training with conflict", async () => {
    const { server, session } = await start();
    const path = `/api/sessions/${session.sessionId}/setup-profiles/aed-training`;
    const token = authOf(session);
    const renamed = await request(server, "PUT", path, token, { name: "x" });
    expect(ApiErrorSchema.parse(json(renamed))).toMatchObject({ error: "conflict" });
    const removed = await request(server, "DELETE", path, token);
    expect(removed.statusCode).toBe(409);
  });
});
