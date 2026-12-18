import { describe, expect, it } from "vitest";

import {
  AnalyticsClientConfigSchema,
  ClientConfigSchema,
  CreateSessionRequestSchema,
  CreateSessionResponseSchema,
  DEFAULT_EVENT_HISTORY_LIMIT,
  EventHistoryQuerySchema,
  EventHistoryResponseSchema,
  HealthResponseSchema,
  MAX_EVENT_HISTORY_LIMIT,
  PresetListResponseSchema,
  RhythmListResponseSchema,
} from "./rest.js";

const SESSION_ID = "123e4567-e89b-42d3-a456-426614174000";
const TOKEN = "A".repeat(43);

describe("CreateSessionRequestSchema", () => {
  it("accepts a request with one allowed device", () => {
    expect(CreateSessionRequestSchema.parse({ allowedDevices: ["monitor-l15"] })).toEqual({
      allowedDevices: ["monitor-l15"],
    });
  });

  it.each([
    ["an empty body", {}],
    ["no allowed devices", { allowedDevices: [] }],
    ["duplicate devices", { allowedDevices: ["monitor-l15", "monitor-l15"] }],
    ["an unknown device", { allowedDevices: ["monitor-x9"] }],
    ["an unknown field", { allowedDevices: ["monitor-l15"], setupProfile: "x" }],
    ["a string body", "monitor-l15"],
  ])("rejects %s", (_label, value) => {
    expect(CreateSessionRequestSchema.safeParse(value).success).toBe(false);
  });
});

describe("CreateSessionResponseSchema", () => {
  const response = { sessionId: SESSION_ID, sessionCode: "K7M2QX", instructorToken: TOKEN };

  it("accepts a response with id, code and token", () => {
    expect(CreateSessionResponseSchema.parse(response)).toEqual(response);
  });

  it.each([
    ["a missing token", { sessionId: SESSION_ID, sessionCode: "K7M2QX" }],
    ["a short token", { ...response, instructorToken: TOKEN.slice(1) }],
    ["an invalid code", { ...response, sessionCode: "K7M2Q0" }],
    ["an invalid id", { ...response, sessionId: "1" }],
    ["an unknown field", { ...response, status: "idle" }],
  ])("rejects %s", (_label, value) => {
    expect(CreateSessionResponseSchema.safeParse(value).success).toBe(false);
  });
});

describe("HealthResponseSchema", () => {
  const health = { status: "ok", protocolVersion: 2, uptimeMs: 0 };

  it("accepts liveness with zero and positive uptime", () => {
    expect(HealthResponseSchema.parse(health)).toEqual(health);
    expect(HealthResponseSchema.parse({ ...health, uptimeMs: 86_400_000 }).uptimeMs).toBe(
      86_400_000,
    );
  });

  it.each([
    ["a different status", { ...health, status: "down" }],
    ["a negative uptime", { ...health, uptimeMs: -1 }],
    ["a fractional uptime", { ...health, uptimeMs: 0.5 }],
    ["protocol version 0", { ...health, protocolVersion: 0 }],
    ["a missing protocol version", { status: "ok", uptimeMs: 0 }],
    ["an unknown field", { ...health, version: "1.0.0" }],
  ])("rejects %s", (_label, value) => {
    expect(HealthResponseSchema.safeParse(value).success).toBe(false);
  });
});

describe("ClientConfigSchema", () => {
  const analytics = {
    provider: "umami",
    scriptUrl: "https://analytics.example.org/script.js",
    websiteId: SESSION_ID,
  };

  it("accepts analytics off", () => {
    expect(ClientConfigSchema.parse({ analytics: null })).toEqual({ analytics: null });
  });

  it("accepts analytics on with and without a recorder", () => {
    expect(ClientConfigSchema.parse({ analytics })).toEqual({ analytics });
    const withRecorder = { ...analytics, recorderUrl: "https://analytics.example.org/recorder.js" };
    expect(ClientConfigSchema.parse({ analytics: withRecorder })).toEqual({
      analytics: withRecorder,
    });
    expect(AnalyticsClientConfigSchema.safeParse(withRecorder).success).toBe(true);
  });

  it.each([
    ["no analytics member", {}],
    ["an undefined analytics member", { analytics: undefined }],
    ["an unknown field", { analytics: null, other: 1 }],
    ["another provider", { analytics: { ...analytics, provider: "other" } }],
    ["a missing script address", { analytics: { provider: "umami", websiteId: SESSION_ID } }],
    ["an ftp script address", { analytics: { ...analytics, scriptUrl: "ftp://x.example/s.js" } }],
    ["a script address without a scheme", { analytics: { ...analytics, scriptUrl: "x.example" } }],
    ["a website id that is no UUID", { analytics: { ...analytics, websiteId: "site-1" } }],
    ["a recorder address that is no URL", { analytics: { ...analytics, recorderUrl: "r.js" } }],
    ["an unknown analytics field", { analytics: { ...analytics, token: "x" } }],
  ])("rejects %s", (_label, value) => {
    expect(ClientConfigSchema.safeParse(value).success).toBe(false);
  });
});

describe("RhythmListResponseSchema", () => {
  const sinus = {
    id: "sinus",
    labelKey: "physiology.rhythm.sinus",
    category: "perfusing",
    defaultRateBpm: 80,
    rateRange: { minBpm: 60, maxBpm: 100 },
  };
  const asystole = {
    id: "asystole",
    labelKey: "physiology.rhythm.asystole",
    category: "nonPerfusing",
    defaultRateBpm: null,
    rateRange: null,
  };

  it("accepts the rhythms with and without a rate", () => {
    const response = { rhythms: [sinus, asystole] };

    expect(RhythmListResponseSchema.parse(response)).toEqual(response);
    expect(RhythmListResponseSchema.parse({ rhythms: [] })).toEqual({ rhythms: [] });
  });

  it("accepts the heart rate a rhythm sets, at 0 and 300, and rejects 301 and -1", () => {
    for (const [defaultHrBpm, accepted] of [
      [0, true],
      [300, true],
      [301, false],
      [-1, false],
    ] as const) {
      expect(
        RhythmListResponseSchema.safeParse({ rhythms: [{ ...sinus, defaultHrBpm }] }).success,
      ).toBe(accepted);
    }
  });

  it("accepts the bounds of the rate range", () => {
    const range = { minBpm: 0, maxBpm: 300 };

    expect(
      RhythmListResponseSchema.safeParse({ rhythms: [{ ...sinus, rateRange: range }] }).success,
    ).toBe(true);
  });

  it.each([
    ["an upper-case id", { ...sinus, id: "Sinus" }],
    ["a label key of another group", { ...sinus, labelKey: "physiology.preset.sinus" }],
    ["a label key without a namespace", { ...sinus, labelKey: "sinus" }],
    ["an unknown category", { ...sinus, category: "unknown" }],
    ["a rate above 300", { ...sinus, defaultRateBpm: 301 }],
    ["a negative rate", { ...sinus, defaultRateBpm: -1 }],
    ["a range above 300", { ...sinus, rateRange: { minBpm: 60, maxBpm: 301 } }],
    ["a range that is upside down", { ...sinus, rateRange: { minBpm: 100, maxBpm: 60 } }],
    ["a missing range", { ...sinus, rateRange: undefined }],
    ["an unknown field", { ...sinus, generator: { id: "sinus", params: {} } }],
  ])("rejects a rhythm with %s", (_label, rhythm) => {
    expect(RhythmListResponseSchema.safeParse({ rhythms: [rhythm] }).success).toBe(false);
  });

  it.each([
    ["a bare array", [sinus]],
    ["an unknown field", { rhythms: [], total: 0 }],
  ])("rejects %s as a response", (_label, value) => {
    expect(RhythmListResponseSchema.safeParse(value).success).toBe(false);
  });
});

describe("PresetListResponseSchema", () => {
  const normal = { id: "normal", labelKey: "physiology.preset.normal" };

  it("accepts a list of presets", () => {
    expect(PresetListResponseSchema.parse({ presets: [normal] })).toEqual({ presets: [normal] });
    expect(PresetListResponseSchema.parse({ presets: [] })).toEqual({ presets: [] });
  });

  it.each([
    ["a label key of another group", { ...normal, labelKey: "physiology.rhythm.normal" }],
    ["an invalid id", { ...normal, id: "Normal" }],
    ["a missing label key", { id: "normal" }],
    ["an unknown field", { ...normal, rateBpm: 80 }],
    ["an invalid rhythm id", { ...normal, rhythmId: "Sinus" }],
  ])("rejects a preset with %s", (_label, preset) => {
    expect(PresetListResponseSchema.safeParse({ presets: [preset] }).success).toBe(false);
  });

  it("accepts the rhythm a preset switches to and keeps it", () => {
    const withRhythm = { ...normal, rhythmId: "sinus" };
    expect(PresetListResponseSchema.parse({ presets: [withRhythm] })).toEqual({
      presets: [withRhythm],
    });
  });

  it("rejects a bare array as a response", () => {
    expect(PresetListResponseSchema.safeParse([normal]).success).toBe(false);
  });

  it("accepts the vitals a preset moves to and keeps them", () => {
    const withVitals = { ...normal, vitals: { hr: 80, spo2: 98, systolic: 120, diastolic: 80 } };
    expect(PresetListResponseSchema.parse({ presets: [withVitals] })).toEqual({
      presets: [withVitals],
    });
  });

  it("accepts the signed vital steps of a preset, at the bounds of -300 and 300", () => {
    const trend = {
      id: "worsening",
      labelKey: "physiology.preset.worsening",
      vitals: {},
      vitalSteps: { hr: 5, systolic: -5, diastolic: -5, rr: 2 },
    };
    expect(PresetListResponseSchema.parse({ presets: [trend] }).presets[0]).toEqual(trend);
    for (const hr of [-300, 300]) {
      expect(
        PresetListResponseSchema.safeParse({ presets: [{ ...trend, vitalSteps: { hr } }] }).success,
      ).toBe(true);
    }
  });

  it.each([
    ["a step below -300", { ...normal, vitalSteps: { hr: -301 } }],
    ["a step above 300", { ...normal, vitalSteps: { hr: 301 } }],
    ["an unknown step", { ...normal, vitalSteps: { pulse: 5 } }],
    ["a vital above its range", { ...normal, vitals: { spo2: 101 } }],
    ["an unknown vital", { ...normal, vitals: { pulse: 5 } }],
  ])("rejects a preset with %s", (_label, preset) => {
    expect(PresetListResponseSchema.safeParse({ presets: [preset] }).success).toBe(false);
  });
});

describe("EventHistoryQuerySchema", () => {
  it("defaults afterSeq to 0 and limit to 200", () => {
    expect(DEFAULT_EVENT_HISTORY_LIMIT).toBe(200);
    expect(MAX_EVENT_HISTORY_LIMIT).toBe(500);
    expect(EventHistoryQuerySchema.parse({})).toEqual({ afterSeq: 0, limit: 200 });
  });

  it("reads both values from plain decimal text", () => {
    expect(EventHistoryQuerySchema.parse({ afterSeq: "17", limit: "50" })).toEqual({
      afterSeq: 17,
      limit: 50,
    });
  });

  it.each([
    ["0", false],
    ["1", true],
    ["500", true],
    ["501", false],
  ])("limit %s is accepted: %s", (limit, accepted) => {
    expect(EventHistoryQuerySchema.safeParse({ limit }).success).toBe(accepted);
  });

  it.each([
    ["0", true],
    ["9007199254740991", true],
    ["9007199254740992", false],
  ])("afterSeq %s is accepted: %s", (afterSeq, accepted) => {
    expect(EventHistoryQuerySchema.safeParse({ afterSeq }).success).toBe(accepted);
  });

  it.each([
    ["a negative afterSeq", { afterSeq: "-1" }],
    ["a fractional afterSeq", { afterSeq: "1.5" }],
    ["an empty afterSeq", { afterSeq: "" }],
    ["a hexadecimal limit", { limit: "0x10" }],
    ["a limit with a sign", { limit: "+5" }],
    ["a limit with spaces", { limit: " 5" }],
    ["a numeric limit", { limit: 5 }],
    ["an unknown field", { cursor: "1" }],
  ])("rejects %s", (_label, query) => {
    expect(EventHistoryQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe("EventHistoryResponseSchema", () => {
  const entry = {
    seq: 1,
    sessionTimeMs: 0,
    source: "server",
    type: "sessionStarted",
    payload: {},
  };

  it("accepts entries with a next position, and none at the end", () => {
    expect(EventHistoryResponseSchema.parse({ entries: [entry], nextAfterSeq: 1 })).toEqual({
      entries: [entry],
      nextAfterSeq: 1,
    });
    expect(EventHistoryResponseSchema.safeParse({ entries: [], nextAfterSeq: null }).success).toBe(
      true,
    );
  });

  it.each([
    ["a missing nextAfterSeq", { entries: [] }],
    ["a negative nextAfterSeq", { entries: [], nextAfterSeq: -1 }],
    ["an invalid entry", { entries: [{ ...entry, type: "nope" }], nextAfterSeq: null }],
    ["an unknown field", { entries: [], nextAfterSeq: null, total: 0 }],
  ])("rejects %s", (_label, value) => {
    expect(EventHistoryResponseSchema.safeParse(value).success).toBe(false);
  });
});
