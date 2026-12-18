import { z } from "zod";

/**
 * Closed set of error codes shared by REST error bodies and socket
 * acknowledgements.
 *
 * - `notFound`: the addressed session, report or route does not exist.
 * - `unauthorized`: missing or wrong credentials, or a sender not allowed to
 *   do this.
 * - `invalidPayload`: a request or message failed schema validation.
 * - `protocolMismatch`: the client's protocol version differs from the server's.
 * - `rateLimited`: too many requests.
 * - `sessionEnded`: the session has ended.
 * - `conflict`: the request contradicts the current state.
 * - `scenarioNeedsMonitor`: a device `session:join` of a model that cannot run the scenario of the
 *   session (MP-06).
 * - `internal`: unexpected server failure.
 */
export const ErrorCodeSchema = z.enum([
  "notFound",
  "unauthorized",
  "invalidPayload",
  "protocolMismatch",
  "rateLimited",
  "sessionEnded",
  "conflict",
  "scenarioNeedsMonitor",
  "internal",
]);

/** One of the closed set of error codes. */
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

/** Body of every REST error response: a code and an optional developer-facing message. */
export const ApiErrorSchema = z.strictObject({
  error: ErrorCodeSchema,
  message: z.string().optional(),
});

/** Body of a REST error response. */
export type ApiError = z.infer<typeof ApiErrorSchema>;

/**
 * Failure branch of every socket acknowledgement: `{ ok: false, error, message? }`.
 * Shared by all schemas built with {@link ackResultSchema}.
 */
export const AckFailureSchema = z.strictObject({
  ok: z.literal(false),
  error: ErrorCodeSchema,
  message: z.string().optional(),
});

/** Failure acknowledgement of a socket event. */
export type AckFailure = z.infer<typeof AckFailureSchema>;

/** The `ok: true` discriminator that {@link ackResultSchema} adds to a success payload. */
export interface AckSuccessMarker {
  readonly ok: z.ZodLiteral<true>;
}

/** Constraint that keeps a success payload from declaring its own `ok` field. */
export interface AckPayloadWithoutOk {
  readonly ok?: never;
}

/** Shape of the success branch built by {@link ackResultSchema} for a payload shape. */
export type AckSuccessShape<TShape extends z.ZodRawShape> = TShape & AckSuccessMarker;

/** Schema type returned by {@link ackResultSchema}. */
export type AckResultSchema<TShape extends z.ZodRawShape> = z.ZodDiscriminatedUnion<
  [z.ZodObject<AckSuccessShape<TShape>, z.core.$strict>, typeof AckFailureSchema],
  "ok"
>;

/**
 * Builds the success branch of a socket acknowledgement: the payload fields
 * flattened next to `ok: true`; unknown fields are rejected. Use it to compose
 * an acknowledgement whose success part is itself a union (see the join ack).
 *
 * @param okPayload - Object schema of the success payload (must not declare `ok`).
 * @returns A strict object schema with `ok: true` and the payload fields.
 */
export function ackSuccessSchema<TShape extends z.ZodRawShape & AckPayloadWithoutOk>(
  okPayload: z.ZodObject<TShape>,
): z.ZodObject<AckSuccessShape<TShape>, z.core.$strict> {
  return z.strictObject({ ...okPayload.shape, ok: z.literal(true) });
}

/**
 * Builds the schema of a socket acknowledgement:
 * `{ ok: true, ...payload } | { ok: false, error: ErrorCode, message?: string }`.
 *
 * The payload fields are flattened next to `ok`; unknown fields are rejected.
 *
 * @param okPayload - Object schema of the success payload (must not declare `ok`).
 * @returns A discriminated union schema over `ok`.
 */
export function ackResultSchema<TShape extends z.ZodRawShape & AckPayloadWithoutOk>(
  okPayload: z.ZodObject<TShape>,
): AckResultSchema<TShape> {
  return z.discriminatedUnion("ok", [ackSuccessSchema(okPayload), AckFailureSchema]);
}

/**
 * The message of the `conflict` refusal of a device `session:join` whose `(clientId, deviceId)` is a
 * device instance the instructor removed from the session. Clients compare it to tell this
 * refusal from the other `conflict` refusals (a full session, a second join on one socket).
 */
export const DEVICE_REMOVED_MESSAGE = "removed from the session";
