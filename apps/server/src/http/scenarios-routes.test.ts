import { afterEach, describe, expect, it } from "vitest";

import { ApiErrorSchema, CreateSessionResponseSchema } from "@openresus/protocol";
import type { CreateSessionResponse } from "@openresus/protocol";
import { BUILTIN_SCENARIOS, ScenarioListResponseSchema } from "@openresus/scenario-engine";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import { createTestServer } from "./fixtures.test-support.js";
import { RATE_LIMIT_WINDOW_MS, SCENARIOS_LIMIT } from "./rate-limit.js";

import type { TestServer } from "./fixtures.test-support.js";
import type { LightMyRequestResponse } from "fastify";

const OPEN: TestServer[] = [];

afterEach(async () => {
  for (const server of OPEN.splice(0)) {
    await server.close();
  }
});

function json(response: LightMyRequestResponse): unknown {
  return JSON.parse(response.body);
}

/** A test server with one session. */
interface Started {
  readonly server: TestServer;
  readonly session: CreateSessionResponse;
}

async function addSession(server: TestServer): Promise<CreateSessionResponse> {
  const response = await server.app.inject({
    method: "POST",
    url: "/api/sessions",
    payload: JSON.stringify({ allowedDevices: [FIXTURE_DEVICE_ID] }),
    headers: { "content-type": "application/json" },
  });
  return CreateSessionResponseSchema.parse(json(response));
}

async function start(): Promise<Started> {
  const server = createTestServer();
  OPEN.push(server);
  return { server, session: await addSession(server) };
}

async function get(
  server: TestServer,
  url: string,
  token: string | null,
): Promise<LightMyRequestResponse> {
  return server.app.inject({
    method: "GET",
    url,
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
  });
}

describe("GET /api/scenarios (SR-07)", () => {
  it("SR-07 lists the built-in scenarios for the instructor of any active session", async () => {
    const { server, session } = await start();

    const response = await get(server, "/api/scenarios", session.instructorToken);

    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    const list = ScenarioListResponseSchema.parse(json(response));
    expect(list.map((item) => item.id)).toEqual(BUILTIN_SCENARIOS.map((scenario) => scenario.id));
    expect(list.map((item) => item.id)).toEqual(
      expect.arrayContaining([
        "als-adult",
        "als-child",
        "post-rosc-adult",
        "tachycardia-pulse",
        "traumatic-arrest",
        "hypothermic-arrest",
      ]),
    );
    expect(list.find((item) => item.id === "als-adult")).toMatchObject({
      title: "ALS adult",
      category: "arrest",
      patientGroup: "adult",
      phaseCount: 9,
      deteriorationPhaseTitles: ["Asystole"],
    });
  });

  it("NT-10 gives every item the device actions the scenario needs, sorted", async () => {
    const { server, session } = await start();

    const list = ScenarioListResponseSchema.parse(
      json(await get(server, "/api/scenarios", session.instructorToken)),
    );

    expect(list.find((item) => item.id === "als-adult")?.deviceActions).toEqual([
      "analysisStarted",
      "defibrillate",
      "twelveLeadAcquired",
    ]);
    expect(list.find((item) => item.id === "stroke")?.deviceActions).toEqual([
      "twelveLeadAcquired",
    ]);
    expect(list.find((item) => item.id === "traumatic-arrest")?.deviceActions).toEqual([]);
    expect(list.filter((item) => item.deviceActions.length > 0).length).toBeGreaterThan(9);
  });

  it("SR-07 answers in English by default and in Czech with ?locale=cs", async () => {
    const { server, session } = await start();

    const defaulted = ScenarioListResponseSchema.parse(
      json(await get(server, "/api/scenarios", session.instructorToken)),
    );
    const cs = ScenarioListResponseSchema.parse(
      json(await get(server, "/api/scenarios?locale=cs", session.instructorToken)),
    );
    const en = ScenarioListResponseSchema.parse(
      json(await get(server, "/api/scenarios?locale=en", session.instructorToken)),
    );

    expect(en).toHaveLength(BUILTIN_SCENARIOS.length);
    expect(defaulted).toEqual(en);
    expect(en.map((item) => item.title)).toEqual(
      BUILTIN_SCENARIOS.map((scenario) => scenario.title.en),
    );
    expect(cs.map((item) => item.title)).toEqual(
      BUILTIN_SCENARIOS.map((scenario) => scenario.title.cs),
    );
    expect(en.map((item) => item.title)).toEqual(
      expect.arrayContaining(["ALS adult", "Post-ROSC care (adult)", "Hypothermic cardiac arrest"]),
    );
    expect(cs.map((item) => item.title)).toEqual(
      expect.arrayContaining(["ALS dospělý", "Péče po ROSC (dospělý)", "Zástava při hypotermii"]),
    );
  });

  it("SR-07 answers in Ukrainian with ?locale=uk", async () => {
    const { server, session } = await start();

    const uk = ScenarioListResponseSchema.parse(
      json(await get(server, "/api/scenarios?locale=uk", session.instructorToken)),
    );

    expect(uk.map((item) => item.title)).toEqual(
      BUILTIN_SCENARIOS.map((scenario) => scenario.title.uk),
    );
    expect(uk.map((item) => item.title)).toContain(BUILTIN_SCENARIOS[0]?.title.uk);
  });

  it("SR-07 refuses an unknown locale and an unknown query field with invalidPayload", async () => {
    const { server, session } = await start();

    for (const url of ["/api/scenarios?locale=de", "/api/scenarios?extra=1"]) {
      const response = await get(server, url, session.instructorToken);
      expect(response.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(json(response)).error).toBe("invalidPayload");
    }
  });

  it("SR-07 refuses a missing, a wrong and an ended session's token with unauthorized", async () => {
    const { server, session } = await start();
    server.storage.sessions.updateStatus(session.sessionId, "ended");
    const other = await addSession(server);

    for (const token of [null, "not-a-token", session.instructorToken]) {
      const response = await get(server, "/api/scenarios", token);
      expect(response.statusCode).toBe(401);
      expect(ApiErrorSchema.parse(json(response)).error).toBe("unauthorized");
    }
    expect((await get(server, "/api/scenarios", other.instructorToken)).statusCode).toBe(200);
  });

  it("SR-07 limits the scenario routes per IP address and minute", async () => {
    const { server, session } = await start();

    for (let count = 0; count < SCENARIOS_LIMIT; count += 1) {
      expect((await get(server, "/api/scenarios", session.instructorToken)).statusCode).toBe(200);
    }
    const limited = await get(server, "/api/scenarios", session.instructorToken);
    expect(limited.statusCode).toBe(429);
    server.clock.advanceBy(RATE_LIMIT_WINDOW_MS);
    expect((await get(server, "/api/scenarios", session.instructorToken)).statusCode).toBe(200);
  });
});

describe("GET /api/scenarios/:id (SR-07)", () => {
  it("SR-07 returns the scenario with every text in one language", async () => {
    const { server, session } = await start();

    const response = await get(
      server,
      "/api/scenarios/als-child?locale=cs",
      session.instructorToken,
    );

    expect(response.statusCode).toBe(200);
    const body = json(response);
    expect(body).toMatchObject({
      id: "als-child",
      title: "ALS dítě",
      patientGroup: "child",
      clock: "od kolapsu",
      transitionMode: "auto",
    });
    expect(JSON.stringify(body)).toContain("4 J/kg");
  });

  it("SR-07 returns the scenario in Ukrainian with ?locale=uk", async () => {
    const { server, session } = await start();

    const response = await get(
      server,
      "/api/scenarios/als-child?locale=uk",
      session.instructorToken,
    );

    expect(response.statusCode).toBe(200);
    expect(json(response)).toMatchObject({
      id: "als-child",
      title: "ALS у дитини",
      clock: "від моменту колапсу",
    });
  });

  it("SR-07 returns the scenario in English by default", async () => {
    const { server, session } = await start();

    const response = await get(server, "/api/scenarios/als-child", session.instructorToken);

    expect(json(response)).toMatchObject({
      id: "als-child",
      title: "ALS child",
      clock: "since the collapse",
    });
  });

  it("SR-07 answers 404 notFound for an unknown id", async () => {
    const { server, session } = await start();

    const response = await get(server, "/api/scenarios/no-such-scenario", session.instructorToken);

    expect(response.statusCode).toBe(404);
    expect(ApiErrorSchema.parse(json(response))).toMatchObject({ error: "notFound" });
  });

  it("SR-07 refuses a malformed id with invalidPayload and a missing token with unauthorized", async () => {
    const { server, session } = await start();

    expect(
      (await get(server, "/api/scenarios/Not%20An%20Id", session.instructorToken)).statusCode,
    ).toBe(400);
    expect((await get(server, "/api/scenarios/als-adult", null)).statusCode).toBe(401);
  });
});
