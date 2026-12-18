import { pino, stdSerializers } from "pino";

import type { LogLevel } from "../config/config.js";
import type { DestinationStream, Logger } from "pino";

/**
 * Object paths whose values are replaced by `[Redacted]` in every log record:
 * the `authorization` header and any `token` field (SE-02, SE-08), up to three
 * levels deep. `instructorToken` is the name of the instructor token in the
 * protocol.
 */
export const REDACTED_PATHS: readonly string[] = [
  "authorization",
  "token",
  "instructorToken",
  "*.authorization",
  "*.token",
  "*.instructorToken",
  "*.*.authorization",
  "*.*.token",
  "*.*.instructorToken",
];

/** Options of {@link createLogger}. */
export interface LoggerSettings {
  /** Minimum level of records that are written. */
  readonly level: LogLevel;
  /** Where records go; standard output when omitted. */
  readonly destination?: DestinationStream;
}

function readString(source: object, key: string): string | undefined {
  const value: unknown = Reflect.get(source, key);
  return typeof value === "string" ? value : undefined;
}

/**
 * Reduces an incoming request to what is safe to log. Headers and the body
 * are never included, so credentials and user input cannot leak into logs.
 */
function serializeRequest(request: unknown): Record<string, string | undefined> | undefined {
  if (typeof request !== "object" || request === null) {
    return undefined;
  }
  return {
    method: readString(request, "method"),
    url: readString(request, "url"),
    remoteAddress: readString(request, "ip"),
  };
}

/** Reduces a reply to its status code. */
function serializeReply(reply: unknown): Record<string, unknown> | undefined {
  if (typeof reply !== "object" || reply === null) {
    return undefined;
  }
  return { statusCode: Reflect.get(reply, "statusCode") };
}

/**
 * Creates the application logger: structured JSON (pino) that logs no request
 * bodies and no headers, and redacts `authorization` and `token` fields.
 *
 * @param settings - Level and optional destination.
 * @returns The logger to pass to `createServer`.
 */
export function createLogger(settings: LoggerSettings): Logger {
  return pino(
    {
      level: settings.level,
      redact: { paths: [...REDACTED_PATHS], censor: "[Redacted]" },
      serializers: { req: serializeRequest, res: serializeReply, err: stdSerializers.err },
    },
    settings.destination,
  );
}
