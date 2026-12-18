import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";

import type { ApiError } from "@openresus/protocol";

import { ScenarioError } from "../domain/scenarios/scenario-error.js";
import { SessionError } from "../domain/sessions/session-error.js";
import { SetupProfileError } from "../domain/setup-profiles/setup-profile-error.js";
import { RateLimitedError } from "./rate-limited-error.js";

import type { FastifySchemaValidationError } from "fastify";

/** HTTP status and `ApiError` body that answer a failed request. */
export interface MappedError {
  readonly statusCode: number;
  readonly body: ApiError;
}

/** Status code of the answer to a request for a route that does not exist. */
export const NOT_FOUND_STATUS_CODE = 404;

/** Body of the answer to a request for a route that does not exist. */
export const NOT_FOUND_BODY: ApiError = { error: "notFound", message: "Route not found" };

const HTTP_BAD_REQUEST = 400;
const HTTP_LAST_CLIENT_ERROR = 499;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_UNSUPPORTED_MEDIA_TYPE = 415;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_INTERNAL_SERVER_ERROR = 500;

/** Message of every client error without a more specific one. */
const GENERIC_REJECTION_MESSAGE = "The request was rejected";

/**
 * Fixed messages for request problems Fastify detects before validation. They
 * never repeat the request, because parser messages can quote the body.
 */
const FRAMEWORK_REQUEST_MESSAGES: ReadonlyMap<number, string> = new Map([
  [HTTP_BAD_REQUEST, "The request could not be parsed"],
  [HTTP_PAYLOAD_TOO_LARGE, "The request body is too large"],
  [HTTP_UNSUPPORTED_MEDIA_TYPE, "The content type is not supported"],
]);

function describeIssue(issue: FastifySchemaValidationError, context: string): string {
  const path = issue.instancePath
    .split("/")
    .filter((part) => part !== "")
    .join(".");
  const location = path === "" ? context : `${context}.${path}`;
  return `${location}: ${issue.message ?? "is invalid"}`;
}

function statusCodeOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
  const statusCode: unknown = Reflect.get(error, "statusCode");
  return typeof statusCode === "number" ? statusCode : undefined;
}

function isClientError(statusCode: number): boolean {
  return (
    Number.isInteger(statusCode) &&
    statusCode >= HTTP_BAD_REQUEST &&
    statusCode <= HTTP_LAST_CLIENT_ERROR
  );
}

function mapSetupProfileError(error: SetupProfileError): MappedError {
  switch (error.code) {
    case "NOT_FOUND":
      return {
        statusCode: HTTP_NOT_FOUND,
        body: { error: "notFound", message: "Setup profile not found" },
      };
    case "CONFLICT":
      return { statusCode: HTTP_CONFLICT, body: { error: "conflict", message: error.message } };
    case "INVALID_PAYLOAD":
      return {
        statusCode: HTTP_BAD_REQUEST,
        body: { error: "invalidPayload", message: error.message },
      };
    case "SESSION_ENDED":
      return {
        statusCode: HTTP_CONFLICT,
        body: { error: "sessionEnded", message: "The session has ended" },
      };
  }
}

function mapScenarioError(error: ScenarioError): MappedError {
  switch (error.code) {
    case "NOT_FOUND":
      return {
        statusCode: HTTP_NOT_FOUND,
        body: { error: "notFound", message: "Scenario not found" },
      };
    case "SESSION_ENDED":
      return {
        statusCode: HTTP_CONFLICT,
        body: { error: "sessionEnded", message: "The session has ended" },
      };
    case "CONFLICT":
      return { statusCode: HTTP_CONFLICT, body: { error: "conflict", message: error.message } };
  }
}

function mapSessionError(error: SessionError): MappedError {
  switch (error.code) {
    case "SESSION_NOT_FOUND":
      return {
        statusCode: HTTP_NOT_FOUND,
        body: { error: "notFound", message: "Session not found" },
      };
    case "UNAUTHORIZED":
      return {
        statusCode: HTTP_UNAUTHORIZED,
        body: { error: "unauthorized", message: "Missing or invalid instructor token" },
      };
    case "CODE_SPACE_EXHAUSTED":
      return {
        statusCode: HTTP_CONFLICT,
        body: { error: "conflict", message: "No free session code was found, try again" },
      };
  }
}

/**
 * Maps any error raised while handling a request to the uniform error answer.
 *
 * - A {@link SessionError} becomes `notFound` (404), `unauthorized` (401) or
 *   `conflict` (409) with a fixed message; the unauthorized answer is the same
 *   for a wrong token and for a session that does not exist.
 * - A {@link ScenarioError} becomes `notFound` (404), `sessionEnded` (409)
 *   or `conflict` (409, the reason of a refused scenario import as the message).
 * - A {@link RateLimitedError} becomes `rateLimited` (429).
 * - A Zod validation failure of the body, params or query is `invalidPayload`
 *   (400) and names every failing field.
 * - Any other client error (status 400 to 499, for example a malformed,
 *   oversized or wrongly typed body detected by Fastify) keeps its status and
 *   is `invalidPayload` with a fixed message that never repeats the request.
 *   The closed `ErrorCode` union has no dedicated code for them.
 * - Everything else is `internal` (500) without detail: no cause, no stack.
 *
 * @param error - Whatever was thrown by a handler, hook or the framework.
 * @returns Status code and body to send.
 */
export function mapError(error: unknown): MappedError {
  if (error instanceof SessionError) {
    return mapSessionError(error);
  }
  if (error instanceof SetupProfileError) {
    return mapSetupProfileError(error);
  }
  if (error instanceof ScenarioError) {
    return mapScenarioError(error);
  }
  if (error instanceof RateLimitedError) {
    return {
      statusCode: HTTP_TOO_MANY_REQUESTS,
      body: { error: "rateLimited", message: "Too many requests" },
    };
  }
  if (hasZodFastifySchemaValidationErrors(error)) {
    const context = error.validationContext ?? "request";
    return {
      statusCode: HTTP_BAD_REQUEST,
      body: {
        error: "invalidPayload",
        message: error.validation.map((issue) => describeIssue(issue, context)).join("; "),
      },
    };
  }
  const statusCode = statusCodeOf(error);
  if (statusCode !== undefined && isClientError(statusCode)) {
    const message = FRAMEWORK_REQUEST_MESSAGES.get(statusCode) ?? GENERIC_REJECTION_MESSAGE;
    return { statusCode, body: { error: "invalidPayload", message } };
  }
  return {
    statusCode: HTTP_INTERNAL_SERVER_ERROR,
    body: { error: "internal", message: "Internal server error" },
  };
}
