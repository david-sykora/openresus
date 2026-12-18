import { z } from "zod";

import { readAnalytics } from "./analytics-config.js";
import { ConfigError } from "./config-error.js";
import { webRootPath } from "./web-root.js";

import type { AnalyticsConfig } from "./analytics-config.js";

/** Log levels accepted for `LOG_LEVEL` (the pino levels plus `silent`). */
export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

/** One of the accepted log levels. */
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Default of `PORT`. */
export const DEFAULT_PORT = 3000;

/** Default of `HOST`: loopback only, so a fresh install is not exposed to the network. */
export const DEFAULT_HOST = "127.0.0.1";

/** Default of `LOG_LEVEL`. */
export const DEFAULT_LOG_LEVEL: LogLevel = "info";

/** Default of `SESSION_RETENTION_DAYS`. */
export const DEFAULT_SESSION_RETENTION_DAYS = 30;

/** Default of `MAX_SESSIONS_PER_IP_PER_HOUR`. */
export const DEFAULT_MAX_SESSIONS_PER_IP_PER_HOUR = 20;

/** Default of `MAX_DEVICES_PER_SESSION` (SE-11). */
export const DEFAULT_MAX_DEVICES_PER_SESSION = 8;

/** Default of `MAX_INSTRUCTORS_PER_SESSION` (SE-11). */
export const DEFAULT_MAX_INSTRUCTORS_PER_SESSION = 4;

const MIN_PORT = 0;
const MAX_PORT = 65_535;
const WHOLE_NUMBER = /^\d+$/;
const TRUST_PROXY_VALUE = /^(?:false|\d+)$/;
const TRUST_PROXY_MESSAGE = "must be false or a positive whole number";
const HTTP_PROTOCOL = /^https?$/;

/** Process environment as the config loader sees it (the shape of `process.env`). */
export type EnvironmentVariables = Readonly<Record<string, string | undefined>>;

/** Validated server configuration. */
export interface ServerConfig {
  /** TCP port to listen on. */
  readonly port: number;
  /** Interface address to listen on. */
  readonly host: string;
  /** Path of the SQLite database file. */
  readonly dbPath: string;
  /**
   * Origins (scheme, host, port; no path) of the web app, at least one and each only once; the
   * only origins CORS and the Socket.IO handshake allow.
   */
  readonly publicOrigins: readonly string[];
  /** Minimum level of log records that are written. */
  readonly logLevel: LogLevel;
  /** Days ended sessions keep their logs and reports before they are purged. */
  readonly sessionRetentionDays: number;
  /** Most sessions one client IP address may create per hour (SE-11). */
  readonly maxSessionsPerIpPerHour: number;
  /** Most devices that may be connected to one session at the same time (SE-11). */
  readonly maxDevicesPerSession: number;
  /** Most instructor connections one session accepts at the same time (SE-11). */
  readonly maxInstructorsPerSession: number;
  /**
   * Proxies to trust for the client address (Fastify `trustProxy`): `false`
   * uses the socket address; a positive integer is the number of trusted hops
   * whose `X-Forwarded-For` entries are believed.
   */
  readonly trustProxy: false | number;
  /**
   * Absolute path of the built web app (a folder with `index.html`). When set, the server also
   * serves the web app; when absent it answers only the API and Socket.IO.
   */
  readonly webRoot?: string;
  /**
   * The optional web analytics of the operator's own instance (ADR 0034). Absent unless
   * `ANALYTICS_SCRIPT_URL` and `ANALYTICS_WEBSITE_ID` are set; the Raspberry Pi image and the
   * container image never set them.
   */
  readonly analytics?: AnalyticsConfig;
}

const wholeNumber = (): z.ZodPipe<z.ZodString, z.ZodTransform<number, string>> =>
  z
    .string({ error: "must be a whole number" })
    .regex(WHOLE_NUMBER, "must be a whole number")
    .transform(Number);

const trustProxyValue = (): z.ZodPipe<
  z.ZodPipe<z.ZodString, z.ZodTransform<number | false, string>>,
  z.ZodUnion<[z.ZodLiteral<false>, z.ZodInt]>
> =>
  z
    .string({ error: TRUST_PROXY_MESSAGE })
    .regex(TRUST_PROXY_VALUE, TRUST_PROXY_MESSAGE)
    .transform((value) => (value === "false" ? false : Number(value)))
    .pipe(z.union([z.literal(false), z.int().min(1)], { error: TRUST_PROXY_MESSAGE }));

const ORIGIN_LIST_MESSAGE = "must be one or more http or https URLs, separated by commas";

/**
 * A comma-separated list of origins: each entry (whitespace trimmed) must be an http or https
 * URL and is reduced to its origin; the list has at least one entry and no duplicates.
 */
const originList = (): z.ZodPipe<z.ZodString, z.ZodTransform<readonly string[], string>> =>
  z.string({ error: ORIGIN_LIST_MESSAGE }).transform((value, context): readonly string[] => {
    const origins = new Set<string>();
    for (const entry of value.split(",")) {
      const parsed = z.url({ protocol: HTTP_PROTOCOL }).safeParse(entry.trim());
      if (!parsed.success) {
        context.issues.push({ code: "custom", message: ORIGIN_LIST_MESSAGE, input: value });
        return z.NEVER;
      }
      origins.add(new URL(parsed.data).origin);
    }
    return [...origins];
  });

const EnvironmentSchema = z.object({
  PORT: wholeNumber().pipe(z.int().min(MIN_PORT).max(MAX_PORT)).default(DEFAULT_PORT),
  HOST: z.string().min(1).default(DEFAULT_HOST),
  OPENRESUS_DB_PATH: z.string({ error: "is required" }).min(1),
  PUBLIC_ORIGIN: originList(),
  LOG_LEVEL: z.enum(LOG_LEVELS).default(DEFAULT_LOG_LEVEL),
  SESSION_RETENTION_DAYS: wholeNumber()
    .pipe(z.int().min(1))
    .default(DEFAULT_SESSION_RETENTION_DAYS),
  MAX_SESSIONS_PER_IP_PER_HOUR: wholeNumber()
    .pipe(z.int().min(1))
    .default(DEFAULT_MAX_SESSIONS_PER_IP_PER_HOUR),
  MAX_DEVICES_PER_SESSION: wholeNumber()
    .pipe(z.int().min(1))
    .default(DEFAULT_MAX_DEVICES_PER_SESSION),
  MAX_INSTRUCTORS_PER_SESSION: wholeNumber()
    .pipe(z.int().min(1))
    .default(DEFAULT_MAX_INSTRUCTORS_PER_SESSION),
  TRUST_PROXY: trustProxyValue().default(false),
  WEB_ROOT: webRootPath().optional(),
});

function describeIssue(issue: z.core.$ZodIssue): string {
  const name = issue.path.map(String).join(".");
  return `${name}: ${issue.message}`;
}

/**
 * Reads and validates the server configuration (fail fast, SE-01).
 *
 * `PORT` (0-65535, default 3000; 0 lets the system pick a free port), `HOST` (default `127.0.0.1`),
 * `OPENRESUS_DB_PATH` (required), `PUBLIC_ORIGIN` (required, one or more http or https
 * URLs separated by commas, each reduced to its origin), `LOG_LEVEL` (default `info`),
 * `SESSION_RETENTION_DAYS` (positive whole number, default 30),
 * `MAX_SESSIONS_PER_IP_PER_HOUR` (positive whole number, default 20),
 * `MAX_DEVICES_PER_SESSION` (positive whole number, default 8),
 * `MAX_INSTRUCTORS_PER_SESSION` (positive whole number, default 4),
 * `TRUST_PROXY` (unset or `false`: off; a positive whole number: trusted proxy
 * hops) and `WEB_ROOT` (optional absolute path of the built web app: an existing directory
 * with `index.html`). `ANALYTICS_SCRIPT_URL`, `ANALYTICS_WEBSITE_ID` (both or neither) and
 * `ANALYTICS_RECORDER_URL` (optional) switch the web analytics on (AN-01). Other variables of the
 * environment are ignored.
 *
 * @param env - Environment variables, normally `process.env`.
 * @returns The validated configuration.
 * @throws {ConfigError} When any variable is invalid; lists every problem.
 */
export function loadConfig(env: EnvironmentVariables): ServerConfig {
  const result = EnvironmentSchema.safeParse(env);
  const analytics = readAnalytics(env);
  const problems = [
    ...(result.success ? [] : result.error.issues.map(describeIssue)),
    ...analytics.problems,
  ];
  if (!result.success || problems.length > 0) {
    throw new ConfigError(problems);
  }
  const parsed = result.data;
  return {
    port: parsed.PORT,
    host: parsed.HOST,
    dbPath: parsed.OPENRESUS_DB_PATH,
    publicOrigins: parsed.PUBLIC_ORIGIN,
    logLevel: parsed.LOG_LEVEL,
    sessionRetentionDays: parsed.SESSION_RETENTION_DAYS,
    maxSessionsPerIpPerHour: parsed.MAX_SESSIONS_PER_IP_PER_HOUR,
    maxDevicesPerSession: parsed.MAX_DEVICES_PER_SESSION,
    maxInstructorsPerSession: parsed.MAX_INSTRUCTORS_PER_SESSION,
    trustProxy: parsed.TRUST_PROXY,
    ...(parsed.WEB_ROOT === undefined ? {} : { webRoot: parsed.WEB_ROOT }),
    ...(analytics.analytics === undefined ? {} : { analytics: analytics.analytics }),
  };
}
