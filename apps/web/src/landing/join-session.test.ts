import { describe, expect, it } from "vitest";

import { publicInfoBody } from "../device-host/services.test-support.js";
import { createRecordingLogger } from "../session/fixtures.test-support.js";
import { lookupSessionCode } from "./join-session.js";

import type { HttpGet } from "../services/app-services.js";

function get(status: number, body: unknown): HttpGet {
  return () => Promise.resolve({ status, json: () => Promise.resolve(body) });
}

describe("lookupSessionCode", () => {
  it("accepts a running session after trimming and upper-casing the code", async () => {
    const result = await lookupSessionCode(
      get(200, publicInfoBody()),
      " ab3k9q ",
      createRecordingLogger(),
    );
    expect(result).toEqual({ ok: true, code: "AB3K9Q" });
  });

  it("does not ask the server for a code it cannot be", async () => {
    let called = false;
    const httpGet: HttpGet = () => {
      called = true;
      return Promise.resolve({ status: 200, json: () => Promise.resolve({}) });
    };
    const result = await lookupSessionCode(httpGet, "nope", createRecordingLogger());
    expect(result).toEqual({ ok: false, error: "invalidCode" });
    expect(called).toBe(false);
  });

  it("reports an unknown session and an ended session", async () => {
    const logger = createRecordingLogger();
    const missing = await lookupSessionCode(get(404, { error: "notFound" }), "AB3K9Q", logger);
    expect(missing).toEqual({ ok: false, error: "notFound" });
    const ended = await lookupSessionCode(get(200, publicInfoBody("ended")), "AB3K9Q", logger);
    expect(ended).toEqual({ ok: false, error: "ended" });
  });

  it("reports a rejected code, a rate limit and an unusable answer", async () => {
    const logger = createRecordingLogger();
    const rejected = await lookupSessionCode(
      get(400, { error: "invalidPayload" }),
      "AB3K9Q",
      logger,
    );
    expect(rejected).toEqual({ ok: false, error: "invalidCode" });
    const limited = await lookupSessionCode(get(429, { error: "rateLimited" }), "AB3K9Q", logger);
    expect(limited).toEqual({ ok: false, error: "rateLimited" });
    const unusable = await lookupSessionCode(get(200, { status: "running" }), "AB3K9Q", logger);
    expect(unusable).toEqual({ ok: false, error: "network" });
  });

  it("LN-30 looks up the code of a device link, ignores its device id and reports the code before the request", async () => {
    const events: string[] = [];
    const paths: string[] = [];
    const httpGet: HttpGet = (path) => {
      events.push("request");
      paths.push(path);
      return Promise.resolve({ status: 200, json: () => Promise.resolve(publicInfoBody()) });
    };
    const result = await lookupSessionCode(
      httpGet,
      "HTTP://10.42.0.1/D/AB3K9Q/MONITOR-B8/",
      createRecordingLogger(),
      (code) => {
        events.push(`code ${code}`);
      },
    );
    expect(result).toEqual({ ok: true, code: "AB3K9Q" });
    expect(events).toEqual(["code AB3K9Q", "request"]);
    expect(paths).toHaveLength(1);
    expect(paths[0]).toContain("AB3K9Q");
    expect(paths[0]).not.toContain("MONITOR");
  });

  it("LN-30 does not report a bare code, whatever its case or spaces", async () => {
    const reported: string[] = [];
    const logger = createRecordingLogger();
    await lookupSessionCode(get(200, publicInfoBody()), " ab3k9q ", logger, (code) => {
      reported.push(code);
    });
    expect(reported).toEqual([]);
  });

  it("LN-30 reports the code of a link also when the lookup then fails, and sends nothing for a link without a code", async () => {
    const reported: string[] = [];
    const logger = createRecordingLogger();
    const onCode = (code: string): void => {
      reported.push(code);
    };
    const missing = await lookupSessionCode(
      get(404, { error: "notFound" }),
      "http://h/d/AB3K9Q",
      logger,
      onCode,
    );
    expect(missing).toEqual({ ok: false, error: "notFound" });
    const ended = await lookupSessionCode(
      get(200, publicInfoBody("ended")),
      "http://h/d/AB3K9Q",
      logger,
      onCode,
    );
    expect(ended).toEqual({ ok: false, error: "ended" });
    expect(reported).toEqual(["AB3K9Q", "AB3K9Q"]);
    let called = false;
    const httpGet: HttpGet = () => {
      called = true;
      return Promise.resolve({ status: 200, json: () => Promise.resolve({}) });
    };
    const invalid = await lookupSessionCode(httpGet, "http://h/d/AB3K9", logger, onCode);
    expect(invalid).toEqual({ ok: false, error: "invalidCode" });
    expect(called).toBe(false);
    expect(reported).toHaveLength(2);
  });
});
