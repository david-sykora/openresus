/** What is logged for a message the gateway refused (never the payload, SE-08). */
export interface RejectedMessageLog {
  /** The event name. */
  readonly event: string;
  /** The error code the sender got. */
  readonly error: string;
  /** The fixed explanation the sender got. */
  readonly reason: string;
  /** The socket's id. */
  readonly socketId: string;
  /** The sender's role, `undefined` before a join. */
  readonly role: string | undefined;
  /** The sender's session, `undefined` before a join. */
  readonly sessionId: string | undefined;
  /** Paths of the fields that failed validation (no values), at most ten. */
  readonly fields?: readonly string[];
  /** How many more field paths failed than are listed in `fields`. */
  readonly moreFields?: number;
  /** Refusals of this socket that were not logged since its previous line. */
  readonly suppressed?: number;
  /** Refusals for misuse in the current window, when they closed the socket. */
  readonly refusals?: number;
}

/** What is logged when handling a message failed unexpectedly. */
export interface GatewayFailureLog {
  /** The error. */
  readonly err: unknown;
  /** The event being handled. */
  readonly event: string;
}

/** What is logged for a device that was skipped because its model does not accept a command (never the payload, SE-08). */
export interface SkippedCommandLog {
  /** The event name. */
  readonly event: string;
  /** The `type` of the command. */
  readonly commandType: string;
  /** The device model that does not accept the command. */
  readonly deviceId: string;
  /** The skipped device instance. */
  readonly deviceInstanceId: string;
}

/** The logger the gateway writes to; a pino logger satisfies it. */
export interface GatewayLogger {
  /**
   * @param context - What was refused.
   * @param message - Fixed message text.
   */
  warn(context: RejectedMessageLog, message: string): void;

  /**
   * @param context - Which device was skipped and why.
   * @param message - Fixed message text.
   */
  debug(context: SkippedCommandLog, message: string): void;

  /**
   * @param context - What failed.
   * @param message - Fixed message text.
   */
  error(context: GatewayFailureLog, message: string): void;
}
