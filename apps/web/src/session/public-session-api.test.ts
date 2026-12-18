import { describe, expect, it } from "vitest";

import { createTestServices, publicInfoBody } from "../device-host/services.test-support.js";
import { createRecordingLogger, TEST_SESSION_CODE } from "./fixtures.test-support.js";
import { fetchPublicSessionInfo } from "./public-session-api.js";

import type { HttpBehaviour } from "../device-host/services.test-support.js";
import type { RecordingLogger } from "./fixtures.test-support.js";
import type { PublicInfoResult } from "./public-session-api.js";

interface Lookup {
  readonly result: PublicInfoResult;
  readonly logger: RecordingLogger;
  readonly requests: readonly string[];
}

async function lookup(http: HttpBehaviour): Promise<Lookup> {
  const { services, requests } = createTestServices({ http });
  const logger = createRecordingLogger();
  const result = await fetchPublicSessionInfo(services.httpGet, TEST_SESSION_CODE, logger);
  return { result, logger, requests };
}

describe("public session information", () => {
  it("reads the allowed devices of a running session from the public endpoint", async () => {
    const { result, requests, logger } = await lookup({ status: 200, body: publicInfoBody() });
    expect(result).toEqual({
      ok: true,
      info: { allowedDevices: ["monitor-l15"], status: "running", lockedDevices: [] },
    });
    expect(requests).toEqual(["/api/sessions/AB3K9Q/public"]);
    expect(logger.entries).toEqual([]);
  });

  it("reports an ended session", async () => {
    const { result } = await lookup({ status: 200, body: publicInfoBody("ended") });
    expect(result).toEqual({ ok: false, error: "sessionEnded" });
  });

  it.each([
    [404, "notFound", "notFound"],
    [400, "invalidPayload", "invalidCode"],
    [429, "rateLimited", "rateLimited"],
    [500, "internal", "unavailable"],
    [409, "conflict", "unavailable"],
  ])("maps the answer %i with %s to %s", async (status, code, expected) => {
    const { result } = await lookup({ status, body: { error: code } });
    expect(result).toEqual({ ok: false, error: expected });
  });

  it("drops an error body that does not match the schema and logs it without the body", async () => {
    const { result, logger } = await lookup({ status: 404, body: { error: "secret", extra: 1 } });
    expect(result).toEqual({ ok: false, error: "unavailable" });
    expect(logger.entries).toHaveLength(1);
    expect(JSON.stringify(logger.entries)).not.toContain("secret");
  });

  it("drops a success body that does not match the schema", async () => {
    const { result, logger } = await lookup({ status: 200, body: { allowedDevices: [] } });
    expect(result).toEqual({ ok: false, error: "unavailable" });
    expect(logger.entries.map((entry) => entry.message)).toEqual(["Dropped an invalid payload"]);
  });

  it("reports a network failure and a body that is not JSON as unavailable", async () => {
    for (const behaviour of ["networkFailure", "notJson"] as const) {
      const { result, logger } = await lookup(behaviour);
      expect(result).toEqual({ ok: false, error: "unavailable" });
      expect(logger.entries).toEqual([
        {
          message: "The public session request failed",
          fields: { path: "/api/sessions/AB3K9Q/public" },
        },
      ]);
    }
  });
});
