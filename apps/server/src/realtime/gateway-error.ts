import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link GatewayError}: `INVALID_LOG_ENTRY` means
 * the gateway built an event log entry that the protocol schema refuses, which
 * is a bug of the gateway, not a client error. `SHOCK_OUTCOME_REFUSED` means the
 * runtime refused an outcome that was checked when it was armed (a changed catalogue).
 */
export type GatewayErrorCode = "INVALID_LOG_ENTRY" | "SHOCK_OUTCOME_REFUSED";

/** The socket gateway reached a state that should be impossible. Clients are told `internal`. */
export class GatewayError extends AppError<GatewayErrorCode> {}
