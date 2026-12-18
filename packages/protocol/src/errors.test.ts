import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import {
  AckFailureSchema,
  ApiErrorSchema,
  ErrorCodeSchema,
  ackResultSchema,
  DEVICE_REMOVED_MESSAGE,
  ackSuccessSchema,
} from "./errors.js";

import type { AckFailure, ApiError, ErrorCode } from "./errors.js";

const ERROR_CODES = [
  "notFound",
  "unauthorized",
  "invalidPayload",
  "protocolMismatch",
  "rateLimited",
  "sessionEnded",
  "conflict",
  "scenarioNeedsMonitor",
  "internal",
] as const;

interface SuccessMarker {
  readonly ok: true;
}

const EchoSchema = z.strictObject({ value: z.string(), count: z.int().optional() });
const EchoAckSchema = ackResultSchema(EchoSchema);

describe("ErrorCodeSchema", () => {
  it("is exactly the closed set from protocol.md", () => {
    expect(ErrorCodeSchema.options).toEqual(ERROR_CODES);
  });

  it("MP-06 has the scenarioNeedsMonitor code for the join of a model that cannot run the scenario", () => {
    expect(ErrorCodeSchema.parse("scenarioNeedsMonitor")).toBe("scenarioNeedsMonitor");
  });

  it.each(ERROR_CODES)("accepts %s", (code) => {
    expect(ErrorCodeSchema.parse(code)).toBe(code);
  });

  it.each(["", "NotFound", "forbidden", "ok", 404, null, undefined])("rejects %s", (value) => {
    expect(ErrorCodeSchema.safeParse(value).success).toBe(false);
  });

  it("ErrorCode is the inferred union without the Schema suffix", () => {
    expectTypeOf<ErrorCode>().toEqualTypeOf<(typeof ERROR_CODES)[number]>();
  });
});

describe("ApiErrorSchema", () => {
  it("accepts an error without a message", () => {
    expect(ApiErrorSchema.parse({ error: "notFound" })).toEqual({ error: "notFound" });
  });

  it("accepts an error with a message", () => {
    const body: ApiError = { error: "rateLimited", message: "slow down" };

    expect(ApiErrorSchema.parse(body)).toEqual(body);
  });

  it.each([
    ["an unknown error code", { error: "teapot" }],
    ["a missing error code", { message: "x" }],
    ["a non-string message", { error: "internal", message: 5 }],
    ["an unknown field", { error: "internal", stack: "..." }],
    ["a null body", null],
    ["a string body", "notFound"],
  ])("rejects %s", (_label, value) => {
    expect(ApiErrorSchema.safeParse(value).success).toBe(false);
  });
});

describe("AckFailureSchema", () => {
  it("accepts a failure with and without a message", () => {
    expect(AckFailureSchema.parse({ ok: false, error: "unauthorized" })).toEqual({
      ok: false,
      error: "unauthorized",
    });
    expect(AckFailureSchema.parse({ ok: false, error: "conflict", message: "busy" })).toEqual({
      ok: false,
      error: "conflict",
      message: "busy",
    });
  });

  it.each([
    ["ok true", { ok: true, error: "conflict" }],
    ["a missing error", { ok: false }],
    ["an unknown field", { ok: false, error: "conflict", extra: 1 }],
  ])("rejects %s", (_label, value) => {
    expect(AckFailureSchema.safeParse(value).success).toBe(false);
  });

  it("AckFailure is the inferred failure type", () => {
    expectTypeOf<AckFailure["ok"]>().toEqualTypeOf<false>();
  });
});

describe("ackResultSchema", () => {
  it("accepts the success branch with the flattened payload", () => {
    expect(EchoAckSchema.parse({ ok: true, value: "a" })).toEqual({ ok: true, value: "a" });
    expect(EchoAckSchema.parse({ ok: true, value: "a", count: 2 })).toEqual({
      ok: true,
      value: "a",
      count: 2,
    });
  });

  it("accepts the failure branch", () => {
    expect(EchoAckSchema.parse({ ok: false, error: "sessionEnded", message: "bye" })).toEqual({
      ok: false,
      error: "sessionEnded",
      message: "bye",
    });
  });

  it.each([
    ["a success without payload fields", { ok: true }],
    ["a success with a wrong payload field", { ok: true, value: 1 }],
    ["a success with an unknown field", { ok: true, value: "a", extra: 1 }],
    ["a success carrying an error code", { ok: true, value: "a", error: "internal" }],
    ["a failure with an unknown error code", { ok: false, error: "nope" }],
    ["a failure with payload fields", { ok: false, error: "internal", value: "a" }],
    ["a missing ok", { value: "a" }],
    ["a non-boolean ok", { ok: "true", value: "a" }],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(EchoAckSchema.safeParse(value).success).toBe(false);
  });

  it("builds independent schemas for different payloads", () => {
    const other = ackResultSchema(z.strictObject({ flag: z.boolean() }));

    expect(other.safeParse({ ok: true, flag: true }).success).toBe(true);
    expect(other.safeParse({ ok: true, value: "a" }).success).toBe(false);
    expect(EchoAckSchema.safeParse({ ok: true, flag: true }).success).toBe(false);
  });

  it("the inferred type is the union of success and failure", () => {
    type Result = z.infer<typeof EchoAckSchema>;

    expectTypeOf<Extract<Result, SuccessMarker>["value"]>().toEqualTypeOf<string>();
    expectTypeOf<Extract<Result, AckFailure>["error"]>().toEqualTypeOf<ErrorCode>();
  });

  it("a payload shape that declares ok is a compile error (its ok is overridden at runtime)", () => {
    // @ts-expect-error -- a success payload must not declare its own ok field
    expect(() => ackResultSchema(z.strictObject({ ok: z.string() }))).not.toThrow();
  });
});

describe("ackSuccessSchema", () => {
  const EchoSuccessSchema = ackSuccessSchema(EchoSchema);

  it("accepts ok true with the flattened payload", () => {
    expect(EchoSuccessSchema.parse({ ok: true, value: "a" })).toEqual({ ok: true, value: "a" });
  });

  it.each([
    ["ok false", { ok: false, value: "a" }],
    ["a missing ok", { value: "a" }],
    ["a wrong payload field", { ok: true, value: 1 }],
    ["an unknown field", { ok: true, value: "a", extra: 1 }],
    ["a failure body", { ok: false, error: "internal" }],
  ])("rejects %s", (_label, value) => {
    expect(EchoSuccessSchema.safeParse(value).success).toBe(false);
  });
});

describe("DEVICE_REMOVED_MESSAGE", () => {
  it("is the fixed text of the refusal of a removed device", () => {
    expect(DEVICE_REMOVED_MESSAGE).toBe("removed from the session");
  });

  it("fits the failure acknowledgement with the conflict code", () => {
    const failure = { ok: false, error: "conflict", message: DEVICE_REMOVED_MESSAGE };
    expect(AckFailureSchema.safeParse(failure).success).toBe(true);
  });
});
