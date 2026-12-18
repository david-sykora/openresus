import { z } from "zod";

import { E2eConfigError } from "./e2e-config-error.js";

/** Environment variables as `process.env` has them. */
export type OptionSource = Readonly<Record<string, string | undefined>>;

/** Highest TCP port. */
const MAX_PORT = 65_535;

/** A TCP port as text; 0 lets the operating system pick a free one. */
const PortSchema = z
  .string({ error: "is required" })
  .regex(/^\d+$/u, "must be a whole number")
  .transform(Number)
  .pipe(z.int().min(0).max(MAX_PORT));

const ServerEnvironmentSchema = z.object({
  E2E_HOST: z.string({ error: "is required" }).min(1),
  E2E_API_PORT: PortSchema,
  E2E_CONTROL_PORT: PortSchema,
  E2E_PUBLIC_ORIGIN: z.url({ error: "must be a URL" }),
});

const PreviewEnvironmentSchema = z.object({
  E2E_HOST: z.string({ error: "is required" }).min(1),
  E2E_PREVIEW_PORT: PortSchema,
  E2E_API_ORIGIN: z.url({ error: "must be a URL" }),
});

/** What the session server of the end-to-end setup listens on and answers as. */
export interface ServerOptions {
  /** Interface address of both listeners. */
  readonly host: string;
  /** Port of REST and Socket.IO; 0 picks a free port. */
  readonly apiPort: number;
  /** Port of the clock control; 0 picks a free port. */
  readonly controlPort: number;
  /** `PUBLIC_ORIGIN` of the server: the origin the browser sees. */
  readonly publicOrigin: string;
}

/** What the preview server of the end-to-end setup listens on and forwards to. */
export interface PreviewOptions {
  /** Interface address of the listener. */
  readonly host: string;
  /** Port of the preview; 0 picks a free port. */
  readonly port: number;
  /** Origin of the session server that `/api` and `/socket.io` are forwarded to. */
  readonly apiOrigin: string;
}

function describeIssues(error: z.ZodError): string {
  return error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`).join("; ");
}

/**
 * Reads and validates the options of the session server process.
 *
 * @throws {E2eConfigError} When a value is missing or invalid; the message names the variable.
 */
export function parseServerOptions(source: OptionSource): ServerOptions {
  const result = ServerEnvironmentSchema.safeParse(source);
  if (!result.success) {
    throw new E2eConfigError(`Invalid session server options: ${describeIssues(result.error)}.`);
  }
  return {
    host: result.data.E2E_HOST,
    apiPort: result.data.E2E_API_PORT,
    controlPort: result.data.E2E_CONTROL_PORT,
    publicOrigin: result.data.E2E_PUBLIC_ORIGIN,
  };
}

/**
 * Reads and validates the options of the preview server process.
 *
 * @throws {E2eConfigError} When a value is missing or invalid; the message names the variable.
 */
export function parsePreviewOptions(source: OptionSource): PreviewOptions {
  const result = PreviewEnvironmentSchema.safeParse(source);
  if (!result.success) {
    throw new E2eConfigError(`Invalid preview server options: ${describeIssues(result.error)}.`);
  }
  return {
    host: result.data.E2E_HOST,
    port: result.data.E2E_PREVIEW_PORT,
    apiOrigin: result.data.E2E_API_ORIGIN,
  };
}
