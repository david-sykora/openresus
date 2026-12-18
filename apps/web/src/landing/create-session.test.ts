import { describe, expect, it } from "vitest";

import { InstructorTokenSchema, SessionCodeSchema, SessionIdSchema } from "@openresus/protocol";

import { createRecordingSink } from "../services/analytics/recording-sink.test-support.js";
import { createRecordingLogger } from "../session/fixtures.test-support.js";
import { createSession, createSessionForAllDevices } from "./create-session.js";

import type { HttpPost } from "../services/app-services.js";

const SESSION_ID = SessionIdSchema.parse("123e4567-e89b-42d3-a456-426614174000");
const CODE = SessionCodeSchema.parse("AB3K9Q");
const TOKEN = InstructorTokenSchema.parse("A".repeat(43));

function post(status: number, body: unknown): HttpPost {
  return () => Promise.resolve({ status, json: () => Promise.resolve(body) });
}

describe("createSession", () => {
  it("validates a created session and does not log the token", async () => {
    const logger = createRecordingLogger();
    const result = await createSession(
      post(201, { sessionId: SESSION_ID, sessionCode: CODE, instructorToken: TOKEN }),
      ["monitor-l15"],
      logger,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.created.session.sessionCode).toBe(CODE);
    }
    expect(JSON.stringify(logger.entries)).not.toContain(TOKEN);
  });

  it("sends every device model it is given as allowedDevices", async () => {
    const bodies: unknown[] = [];
    const httpPost: HttpPost = (_path, options) => {
      bodies.push(options.body);
      return Promise.resolve({ status: 500, json: () => Promise.resolve({}) });
    };
    await createSession(httpPost, ["monitor-l15", "monitor-c3"], createRecordingLogger());
    expect(bodies).toEqual([{ allowedDevices: ["monitor-l15", "monitor-c3"] }]);
  });

  it("reports a rate limit and a network failure in words the caller can show", async () => {
    const logger = createRecordingLogger();
    const limited = await createSession(
      post(429, { error: "rateLimited" }),
      ["monitor-l15"],
      logger,
    );
    expect(limited).toEqual({ ok: false, error: "rateLimited" });
    const down = await createSession(
      () => Promise.reject(new Error("down")),
      ["monitor-l15"],
      logger,
    );
    expect(down).toEqual({ ok: false, error: "network" });
  });

  it("rejects an answer that is not the protocol response", async () => {
    const logger = createRecordingLogger();
    const result = await createSession(
      post(201, { sessionId: SESSION_ID }),
      ["monitor-l15"],
      logger,
    );
    expect(result).toEqual({ ok: false, error: "rejected" });
    expect(JSON.stringify(logger.entries)).not.toContain(TOKEN);
  });

  it("AE-04 tells analytics about a created training: the reference of its session, then training-created without properties", async () => {
    const analytics = createRecordingSink();
    await createSession(
      post(201, { sessionId: SESSION_ID, sessionCode: CODE, instructorToken: TOKEN }),
      ["monitor-l15"],
      createRecordingLogger(),
      analytics,
    );
    expect(analytics.calls).toEqual([
      { kind: "joinTraining", role: "instructor", sessionId: SESSION_ID },
      { kind: "track", name: "training-created", properties: undefined },
    ]);
    expect(JSON.stringify(analytics.calls)).not.toContain(TOKEN);
    expect(JSON.stringify(analytics.calls)).not.toContain(CODE);
  });

  it.each([
    ["a rate limit", post(429, { error: "rateLimited" })],
    ["a refusal", post(400, { error: "invalidPayload" })],
    ["an answer that is not a session", post(201, { sessionId: "nope" })],
    [
      "a network failure",
      (): ReturnType<HttpPost> => Promise.reject(new Error("The network is down")),
    ],
  ])("AE-04 sends nothing to analytics for %s", async (_label, httpPost) => {
    const analytics = createRecordingSink();
    const result = await createSession(
      httpPost,
      ["monitor-l15"],
      createRecordingLogger(),
      analytics,
    );
    expect(result.ok).toBe(false);
    expect(analytics.calls).toEqual([]);
  });

  it("AE-04 passes analytics on when it creates a session for every device model", async () => {
    const analytics = createRecordingSink();
    const result = await createSessionForAllDevices(
      post(201, { sessionId: SESSION_ID, sessionCode: CODE, instructorToken: TOKEN }),
      createRecordingLogger(),
      analytics,
    );
    expect(result.ok).toBe(true);
    expect(analytics.eventNames()).toEqual(["training-created"]);
  });

  it("AE-04 creates a session without analytics too", async () => {
    const result = await createSessionForAllDevices(
      post(201, { sessionId: SESSION_ID, sessionCode: CODE, instructorToken: TOKEN }),
      createRecordingLogger(),
    );
    expect(result.ok).toBe(true);
  });
});
