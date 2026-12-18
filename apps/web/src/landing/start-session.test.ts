import { describe, expect, it, vi } from "vitest";

import { createRecordingSink } from "../services/analytics/recording-sink.test-support.js";
import { findSession, startSession } from "./start-session.js";

import type { HttpGet, HttpPost } from "../services/app-services.js";
import type { SessionLogger } from "../session/session-logger.js";
import type { CreateSessionResult } from "./create-session.js";
import type { JoinSessionResult } from "./join-session.js";
import type { CreateSessionCode, JoinSessionCode } from "./start-session.js";

const SESSION_ID = "123e4567-e89b-42d3-a456-426614174000";
const TOKEN = "A".repeat(43);

/** A logger that remembers what it was told. */
interface RecordingLogger {
  readonly logger: SessionLogger;
  readonly warnings: string[];
}

function recordingLogger(): RecordingLogger {
  const warnings: string[] = [];
  return {
    warnings,
    logger: {
      warn: (message: string): void => {
        warnings.push(message);
      },
    },
  };
}

const httpPost: HttpPost = () =>
  Promise.resolve({
    status: 201,
    json: () =>
      Promise.resolve({ sessionId: SESSION_ID, sessionCode: "AB3K9Q", instructorToken: TOKEN }),
  });

describe("startSession", () => {
  it("LB-04 loads the code only when the action starts, then creates the session with the schemas", async () => {
    const { logger } = recordingLogger();
    const load = vi.fn(() => import("./create-session.js"));
    expect(load).not.toHaveBeenCalled();
    const result = await startSession({ httpPost, logger }, load);
    expect(load).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ ok: true, created: { session: { sessionId: SESSION_ID } } });
  });

  it("AE-04 hands the analytics of the services to the code that creates the session", async () => {
    const { logger } = recordingLogger();
    const analytics = createRecordingSink();
    await startSession({ httpPost, logger, analytics }, () => import("./create-session.js"));
    expect(analytics.eventNames()).toEqual(["training-created"]);
  });

  it("LB-04 SE-01 still validates the answer: an answer that is not a session is rejected", async () => {
    const { logger } = recordingLogger();
    const badPost: HttpPost = () =>
      Promise.resolve({ status: 201, json: () => Promise.resolve({ sessionId: "nope" }) });
    const result = await startSession(
      { httpPost: badPost, logger },
      () => import("./create-session.js"),
    );
    expect(result).toEqual({ ok: false, error: "rejected" });
  });

  it("LB-04 reports a code that cannot be loaded like a failed request and logs it", async () => {
    const { logger, warnings } = recordingLogger();
    const failing = (): Promise<CreateSessionCode> => Promise.reject(new Error("chunk failed"));
    const result: CreateSessionResult = await startSession({ httpPost, logger }, failing);
    expect(result).toEqual({ ok: false, error: "network" });
    expect(warnings).toEqual(["The code that creates a session could not be loaded"]);
  });

  it("LB-04 allows every device model of the protocol, all five", async () => {
    const { logger } = recordingLogger();
    const bodies: unknown[] = [];
    const recording: HttpPost = (path, options) => {
      bodies.push(options.body);
      return httpPost(path, options);
    };
    await startSession({ httpPost: recording, logger }, () => import("./create-session.js"));
    expect(bodies).toEqual([
      { allowedDevices: ["monitor-l15", "monitor-c3", "monitor-b8", "monitor-d3", "monitor-g1"] },
    ]);
  });
});

describe("findSession", () => {
  const httpGet: HttpGet = () =>
    Promise.resolve({
      status: 200,
      json: () =>
        Promise.resolve({
          allowedDevices: ["monitor-l15"],
          status: "running",
          lockedDevices: [],
        }),
    });

  it("LB-04 loads the code only when the action starts, then checks the code with the schema", async () => {
    const { logger } = recordingLogger();
    const load = vi.fn(() => import("./join-session.js"));
    expect(load).not.toHaveBeenCalled();
    const result = await findSession({ httpGet, logger }, " ab3k9q ", undefined, load);
    expect(load).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ ok: true, code: "AB3K9Q" });
  });

  it("LB-04 SE-01 does not send a code that is not a session code", async () => {
    const { logger } = recordingLogger();
    const requests: string[] = [];
    const recording: HttpGet = (path) => {
      requests.push(path);
      return httpGet(path);
    };
    const result = await findSession(
      { httpGet: recording, logger },
      "0O1I",
      undefined,
      () => import("./join-session.js"),
    );
    expect(result).toEqual({ ok: false, error: "invalidCode" });
    expect(requests).toEqual([]);
  });

  it("LB-04 reports a code that cannot be loaded like a failed request and logs it", async () => {
    const { logger, warnings } = recordingLogger();
    const failing = (): Promise<JoinSessionCode> => Promise.reject(new Error("chunk failed"));
    const result: JoinSessionResult = await findSession(
      { httpGet, logger },
      "AB3K9Q",
      undefined,
      failing,
    );
    expect(result).toEqual({ ok: false, error: "network" });
    expect(warnings).toEqual(["The code that checks a session code could not be loaded"]);
  });
});
