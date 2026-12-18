import { afterEach, describe, expect, it } from "vitest";

import { createPatientCatalogue } from "@openresus/physiology";
import {
  ApiErrorSchema,
  PresetListResponseSchema,
  RhythmListResponseSchema,
} from "@openresus/protocol";

import { createTestServer } from "./fixtures.test-support.js";
import { CATALOGUE_LIMIT, RATE_LIMIT_WINDOW_MS } from "./rate-limit.js";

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

async function get(
  server: TestServer,
  url: string,
  client: string = FIRST_CLIENT,
): Promise<LightMyRequestResponse> {
  return server.app.inject({ method: "GET", url, remoteAddress: client });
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

describe("GET /api/rhythms", () => {
  it("lists the selectable rhythms of the catalogue in catalogue order", async () => {
    const server = startServer();

    const response = await get(server, "/api/rhythms");

    expect(response.statusCode).toBe(200);
    const { rhythms } = RhythmListResponseSchema.parse(JSON.parse(response.body));
    const expected = createPatientCatalogue().rhythms.filter((rhythm) => rhythm.selectable);
    expect(rhythms.map((rhythm) => rhythm.id)).toEqual(expected.map((rhythm) => rhythm.id));
    expect(rhythms.length).toBeGreaterThanOrEqual(20);
  });

  it("does not offer the generated paced rhythm", async () => {
    const server = startServer();

    const { rhythms } = RhythmListResponseSchema.parse(
      JSON.parse((await get(server, "/api/rhythms")).body),
    );

    expect(rhythms.map((rhythm) => rhythm.id)).not.toContain("paced");
  });

  it("describes each rhythm with its label key, category, default rate and rate range", async () => {
    const server = startServer();

    const { rhythms } = RhythmListResponseSchema.parse(
      JSON.parse((await get(server, "/api/rhythms")).body),
    );

    expect(rhythms.find((rhythm) => rhythm.id === "sinus")).toEqual({
      id: "sinus",
      labelKey: "physiology.rhythm.sinus",
      category: "perfusing",
      defaultRateBpm: 80,
      rateRange: { minBpm: 60, maxBpm: 100 },
      defaultHrBpm: 80,
    });
    expect(rhythms.find((rhythm) => rhythm.id === "asystole")).toMatchObject({
      category: "nonPerfusing",
      defaultRateBpm: null,
      rateRange: null,
    });
  });

  it("sends the heart rate a rhythm sets: the rate when perfusing, 0 when not, 80 for PEA", async () => {
    const server = startServer();

    const { rhythms } = RhythmListResponseSchema.parse(
      JSON.parse((await get(server, "/api/rhythms")).body),
    );

    const hrOf = (id: string): number | undefined =>
      rhythms.find((rhythm) => rhythm.id === id)?.defaultHrBpm;
    expect(hrOf("sinus-tachycardia")).toBe(120);
    expect(hrOf("vf-coarse")).toBe(0);
    expect(hrOf("vt-pulseless")).toBe(0);
    expect(hrOf("asystole")).toBe(0);
    expect(hrOf("pea")).toBe(80);
  });

  it("is public: it needs no token", async () => {
    const server = startServer();

    expect((await get(server, "/api/rhythms")).statusCode).toBe(200);
  });

  it("allows 30 requests per minute and IP and rejects the 31st with rateLimited", async () => {
    const server = startServer();
    expect(CATALOGUE_LIMIT).toBe(30);

    const statuses = await repeat(30, () => get(server, "/api/rhythms"));
    const rejected = await get(server, "/api/rhythms");

    expect(statuses).toEqual(Array.from({ length: 30 }, () => 200));
    expect(rejected.statusCode).toBe(429);
    expect(ApiErrorSchema.parse(JSON.parse(rejected.body)).error).toBe("rateLimited");
    expect((await get(server, "/api/rhythms", SECOND_CLIENT)).statusCode).toBe(200);
  });

  it("allows requests again when the minute is over", async () => {
    const server = startServer();
    await repeat(31, () => get(server, "/api/rhythms"));

    server.clock.advanceBy(RATE_LIMIT_WINDOW_MS - 1);
    expect((await get(server, "/api/rhythms")).statusCode).toBe(429);
    server.clock.advanceBy(1);

    expect((await get(server, "/api/rhythms")).statusCode).toBe(200);
  });
});

describe("GET /api/presets", () => {
  it("lists the presets of the catalogue in catalogue order with their label keys", async () => {
    const server = startServer();

    const response = await get(server, "/api/presets");

    expect(response.statusCode).toBe(200);
    const { presets } = PresetListResponseSchema.parse(JSON.parse(response.body));
    expect(presets).toEqual(
      createPatientCatalogue().presets.map((preset) => ({
        id: preset.id,
        labelKey: preset.labelKey,
        ...(preset.rhythmId === undefined ? {} : { rhythmId: preset.rhythmId }),
        vitals: preset.vitals,
        ...(preset.vitalSteps === undefined ? {} : { vitalSteps: preset.vitalSteps }),
      })),
    );
    expect(presets.map((preset) => preset.id)).toContain("normal");
  });

  it("sends the rhythm a preset switches to, so the timeline shows it after the preset", async () => {
    const server = startServer();

    const response = await get(server, "/api/presets");

    const { presets } = PresetListResponseSchema.parse(JSON.parse(response.body));
    const rhythmOf = (id: string): string | undefined =>
      presets.find((preset) => preset.id === id)?.rhythmId;
    expect(rhythmOf("normal")).toBe("sinus");
    expect(rhythmOf("vf")).toBe("vf");
    const keeping = createPatientCatalogue().presets.filter(
      (preset) => preset.rhythmId === undefined,
    );
    for (const preset of keeping) {
      expect(rhythmOf(preset.id)).toBeUndefined();
    }
  });

  it("sends the vitals of the preset normal, which the control panel shows as default vitals", async () => {
    const server = startServer();

    const response = await get(server, "/api/presets");

    const { presets } = PresetListResponseSchema.parse(JSON.parse(response.body));
    expect(presets.find((preset) => preset.id === "normal")?.vitals).toEqual({
      hr: 80,
      spo2: 98,
      systolic: 120,
      diastolic: 80,
      etco2: 38,
      rr: 16,
    });
  });

  it("RP-07 sends the vitals of normal and rosc, which setHemodynamics applies as stable and unstable", async () => {
    const server = startServer();

    const response = await get(server, "/api/presets");

    const { presets } = PresetListResponseSchema.parse(JSON.parse(response.body));
    expect(presets.find((preset) => preset.id === "normal")?.vitals).toEqual({
      hr: 80,
      spo2: 98,
      systolic: 120,
      diastolic: 80,
      etco2: 38,
      rr: 16,
    });
    expect(presets.find((preset) => preset.id === "rosc")?.vitals).toEqual({
      hr: 100,
      spo2: 92,
      systolic: 90,
      diastolic: 60,
      etco2: 35,
      rr: 20,
    });
  });

  it("sends the vital steps of the trend presets and none for the other presets", async () => {
    const server = startServer();

    const response = await get(server, "/api/presets");

    const { presets } = PresetListResponseSchema.parse(JSON.parse(response.body));
    expect(presets.find((preset) => preset.id === "worsening")?.vitalSteps).toEqual({
      hr: 5,
      systolic: -5,
      diastolic: -5,
      rr: 2,
    });
    expect(presets.find((preset) => preset.id === "improving")?.vitalSteps).toEqual({
      hr: -5,
      systolic: 5,
      diastolic: 5,
      rr: -2,
    });
    expect(presets.find((preset) => preset.id === "normal")).not.toHaveProperty("vitalSteps");
  });

  it("allows 30 requests per minute and IP and rejects the 31st with rateLimited", async () => {
    const server = startServer();

    const statuses = await repeat(30, () => get(server, "/api/presets"));
    const rejected = await get(server, "/api/presets");

    expect(statuses).toEqual(Array.from({ length: 30 }, () => 200));
    expect(rejected.statusCode).toBe(429);
    expect(ApiErrorSchema.parse(JSON.parse(rejected.body)).error).toBe("rateLimited");
  });
});
