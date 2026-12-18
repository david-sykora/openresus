import { describe, expect, it } from "vitest";

import { ScenarioError } from "../domain/scenarios/scenario-error.js";
import { SessionError } from "../domain/sessions/session-error.js";
import { SetupProfileError } from "../domain/setup-profiles/setup-profile-error.js";
import { mapError, NOT_FOUND_BODY, NOT_FOUND_STATUS_CODE } from "./error-mapping.js";
import { RateLimitedError } from "./rate-limited-error.js";

function httpError(statusCode: number, message: string): Error {
  return Object.assign(new Error(message), { statusCode });
}

describe("mapError", () => {
  it("maps an unexpected error to internal (500) without its message", () => {
    expect(mapError(new Error("database password is hunter2"))).toEqual({
      statusCode: 500,
      body: { error: "internal", message: "Internal server error" },
    });
  });

  it("maps a value that is not an error to internal (500)", () => {
    expect(mapError("boom").statusCode).toBe(500);
    expect(mapError(undefined).statusCode).toBe(500);
    expect(mapError(null).statusCode).toBe(500);
  });

  it("maps a malformed request body to invalidPayload (400) with a fixed message", () => {
    const mapped = mapError(httpError(400, `Unexpected token 'x', "my secret" is not valid JSON`));
    expect(mapped).toEqual({
      statusCode: 400,
      body: { error: "invalidPayload", message: "The request could not be parsed" },
    });
  });

  it("maps an oversized body to invalidPayload with status 413", () => {
    expect(mapError(httpError(413, "Request body is too large"))).toEqual({
      statusCode: 413,
      body: { error: "invalidPayload", message: "The request body is too large" },
    });
  });

  it("maps an unsupported content type to invalidPayload with status 415", () => {
    expect(mapError(httpError(415, "Unsupported Media Type")).statusCode).toBe(415);
  });

  it("maps any other 4xx to invalidPayload with the original status and a fixed message", () => {
    for (const statusCode of [401, 403, 405, 409, 422, 429, 499]) {
      expect(mapError(httpError(statusCode, "detail that must not be echoed"))).toEqual({
        statusCode,
        body: { error: "invalidPayload", message: "The request was rejected" },
      });
    }
  });

  it("maps statuses outside 400-499 to internal (500)", () => {
    for (const statusCode of [200, 302, 399, 500, 503]) {
      expect(mapError(httpError(statusCode, "x"))).toEqual({
        statusCode: 500,
        body: { error: "internal", message: "Internal server error" },
      });
    }
  });

  it("ignores a status code that is not a number", () => {
    expect(mapError(Object.assign(new Error("x"), { statusCode: "405" })).statusCode).toBe(500);
  });

  it("answers an unknown route with notFound (404)", () => {
    expect(NOT_FOUND_STATUS_CODE).toBe(404);
    expect(NOT_FOUND_BODY.error).toBe("notFound");
  });

  it("maps a missing session to notFound (404) with a fixed message", () => {
    expect(mapError(new SessionError("SESSION_NOT_FOUND", "code ZZZZZZ is not known"))).toEqual({
      statusCode: 404,
      body: { error: "notFound", message: "Session not found" },
    });
  });

  it("maps a missing or wrong token to unauthorized (401) with a fixed message", () => {
    expect(mapError(new SessionError("UNAUTHORIZED", "token abc is wrong"))).toEqual({
      statusCode: 401,
      body: { error: "unauthorized", message: "Missing or invalid instructor token" },
    });
  });

  it("maps an exhausted code space to conflict (409)", () => {
    expect(mapError(new SessionError("CODE_SPACE_EXHAUSTED", "tried 10 times"))).toEqual({
      statusCode: 409,
      body: { error: "conflict", message: "No free session code was found, try again" },
    });
  });

  it("maps setup profile refusals to notFound, conflict, invalidPayload and sessionEnded", () => {
    expect(mapError(new SetupProfileError("NOT_FOUND", "gone"))).toEqual({
      statusCode: 404,
      body: { error: "notFound", message: "Setup profile not found" },
    });
    expect(
      mapError(new SetupProfileError("CONFLICT", "Built-in setup profiles cannot be changed")),
    ).toEqual({
      statusCode: 409,
      body: { error: "conflict", message: "Built-in setup profiles cannot be changed" },
    });
    expect(
      mapError(
        new SetupProfileError("INVALID_PAYLOAD", "general: required", ["general: required"]),
      ),
    ).toEqual({
      statusCode: 400,
      body: { error: "invalidPayload", message: "general: required" },
    });
    expect(mapError(new SetupProfileError("SESSION_ENDED", "ended"))).toEqual({
      statusCode: 409,
      body: { error: "sessionEnded", message: "The session has ended" },
    });
  });

  it("SI-01 maps the reasons of a ScenarioError: notFound, sessionEnded and conflict with the reason", () => {
    expect(mapError(new ScenarioError("NOT_FOUND", "gone"))).toEqual({
      statusCode: 404,
      body: { error: "notFound", message: "Scenario not found" },
    });
    expect(mapError(new ScenarioError("SESSION_ENDED", "ended"))).toEqual({
      statusCode: 409,
      body: { error: "sessionEnded", message: "The session has ended" },
    });
    expect(mapError(new ScenarioError("CONFLICT", "wrongPhase"))).toEqual({
      statusCode: 409,
      body: { error: "conflict", message: "wrongPhase" },
    });
  });

  it("maps a rate limited client to rateLimited (429)", () => {
    expect(mapError(new RateLimitedError())).toEqual({
      statusCode: 429,
      body: { error: "rateLimited", message: "Too many requests" },
    });
  });
});
