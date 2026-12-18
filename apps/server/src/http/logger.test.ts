import { describe, expect, it } from "vitest";

import { createLogger } from "./logger.js";

import type { LogLevel } from "../config/config.js";

interface CapturedLogger {
  readonly logger: ReturnType<typeof createLogger>;
  readonly records: () => readonly Record<string, unknown>[];
}

function capture(level: LogLevel): CapturedLogger {
  const lines: string[] = [];
  const logger = createLogger({
    level,
    destination: {
      write: (line: string): void => {
        lines.push(line);
      },
    },
  });
  return {
    logger,
    records: () =>
      lines.map((line): Record<string, unknown> => {
        const parsed: unknown = JSON.parse(line);
        if (typeof parsed !== "object" || parsed === null) {
          throw new Error("log line is not an object");
        }
        return Object.fromEntries(Object.entries(parsed));
      }),
  };
}

describe("createLogger", () => {
  it("writes structured JSON records", () => {
    const { logger, records } = capture("info");
    logger.info({ answer: 42 }, "hello");
    expect(records()).toEqual([expect.objectContaining({ msg: "hello", answer: 42, level: 30 })]);
  });

  it("honours the configured level", () => {
    const { logger, records } = capture("warn");
    logger.info("dropped");
    logger.warn("kept");
    expect(records().map((record) => record["msg"])).toEqual(["kept"]);
  });

  it("redacts the authorization header", () => {
    const { logger, records } = capture("info");
    logger.info({ headers: { authorization: "Bearer secret-value" } }, "headers");
    logger.info({ authorization: "Bearer secret-value" }, "top level");
    expect(JSON.stringify(records())).not.toContain("secret-value");
    expect(records()[0]).toEqual(
      expect.objectContaining({ headers: { authorization: "[Redacted]" } }),
    );
  });

  it("redacts token fields at every supported depth", () => {
    const { logger, records } = capture("info");
    logger.info({ token: "secret-1" }, "a");
    logger.info({ session: { token: "secret-2" } }, "b");
    logger.info({ a: { b: { token: "secret-3" } } }, "c");
    logger.info({ session: { instructorToken: "secret-4" } }, "d");
    const written = JSON.stringify(records());
    for (const secret of ["secret-1", "secret-2", "secret-3", "secret-4"]) {
      expect(written).not.toContain(secret);
    }
    expect(written).toContain("[Redacted]");
  });

  it("logs a request as method, url and address only", () => {
    const { logger, records } = capture("info");
    logger.info(
      {
        req: {
          method: "POST",
          url: "/api/sessions",
          ip: "127.0.0.1",
          body: { name: "private" },
          headers: { authorization: "Bearer secret-value" },
        },
      },
      "incoming request",
    );
    expect(records()[0]).toEqual(
      expect.objectContaining({
        req: { method: "POST", url: "/api/sessions", remoteAddress: "127.0.0.1" },
      }),
    );
    expect(JSON.stringify(records())).not.toContain("private");
    expect(JSON.stringify(records())).not.toContain("secret-value");
  });

  it("logs a reply as its status code only", () => {
    const { logger, records } = capture("info");
    logger.info({ res: { statusCode: 404, body: "hidden" } }, "request completed");
    expect(records()[0]).toEqual(expect.objectContaining({ res: { statusCode: 404 } }));
  });

  it("leaves values that are not objects out of the request and reply fields", () => {
    const { logger, records } = capture("info");
    logger.info({ req: "text", res: null }, "odd");
    expect(records()[0]).not.toHaveProperty("req");
    expect(records()[0]).not.toHaveProperty("res");
  });

  it("serializes errors with their message", () => {
    const { logger, records } = capture("info");
    logger.error({ err: new Error("boom") }, "failed");
    expect(records()[0]).toHaveProperty("err.message", "boom");
  });
});
