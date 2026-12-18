import type { Clock } from "@openresus/kernel";
import type { ErrorCode } from "@openresus/protocol";

import type { GatewayLogger, RejectedMessageLog } from "./gateway-logger.js";

/** Messages a device socket (or a socket that has not joined) may send per second (SE-11). */
export const DEVICE_MESSAGES_PER_SECOND = 20;

/** Messages an instructor socket may send per second (SE-11). */
export const INSTRUCTOR_MESSAGES_PER_SECOND = 40;

/**
 * Seconds of the rate a socket may send at once: an idle socket may send a burst of three times its
 * rate per second (clicks in quick succession, the time samples after a join) before the rate holds.
 */
export const MESSAGE_BURST_SECONDS = 3;

/** Refusals for misuse in {@link REFUSAL_WINDOW_MS} after which the server closes the socket. */
export const REFUSAL_LIMIT = 20;

/** Length of the window in which {@link REFUSAL_LIMIT} counts: one minute. */
export const REFUSAL_WINDOW_MS = 60_000;

/** Log lines about refusals one socket may cause per {@link REFUSAL_LOG_WINDOW_MS}. */
export const REFUSAL_LOG_LINES = 5;

/** Length of the window of {@link REFUSAL_LOG_LINES}: ten seconds. */
export const REFUSAL_LOG_WINDOW_MS = 10_000;

/** Longest event name or field path written to the log; a longer one is cut. */
export const MAX_LOGGED_TEXT_LENGTH = 64;

/** Most field paths written to the log for one refusal; the rest are only counted. */
export const MAX_LOGGED_FIELDS = 10;

/**
 * The refusals that only a broken or hostile client causes. A refusal of state does not count, and
 * neither does `rateLimited`: the rate already bounds the cost, and a client that drains its queue
 * after a reconnect may meet it and send the message again later.
 */
const MISUSE_ERRORS: ReadonlySet<string> = new Set<ErrorCode>([
  "invalidPayload",
  "unauthorized",
  "protocolMismatch",
]);

/** The socket as far as the guard needs it. */
export interface GuardedSocket {
  /** The socket's id. */
  readonly id: string;
  /** Closes the socket from the server side. */
  disconnect(close: boolean): unknown;
}

/** What the guard remembers of one socket. */
interface SocketBudget {
  /** Messages the socket may still send now. */
  tokens: number;
  /** Clock time of the last refill. */
  refilledAtMs: number;
  /** Start of the current refusal window. */
  refusalWindowAtMs: number;
  /** Refusals for misuse in the current refusal window. */
  refusals: number;
  /** Start of the current log window. */
  logWindowAtMs: number;
  /** Lines logged in the current log window. */
  logged: number;
  /** Refusals that were not logged since the last line. */
  suppressed: number;
}

function cut(text: string): string {
  return text.length > MAX_LOGGED_TEXT_LENGTH ? text.slice(0, MAX_LOGGED_TEXT_LENGTH) : text;
}

/**
 * Shortens what a refusal writes to the log: the event name and every field path are cut to
 * {@link MAX_LOGGED_TEXT_LENGTH} characters, at most {@link MAX_LOGGED_FIELDS} paths are kept and
 * the others are counted in `moreFields`.
 *
 * @param log - The refusal as the handler describes it.
 * @returns The bounded log entry.
 */
export function boundedRefusalLog(log: RejectedMessageLog): RejectedMessageLog {
  const { fields, ...rest } = log;
  const bounded: RejectedMessageLog = { ...rest, event: cut(log.event) };
  if (fields === undefined || fields.length === 0) {
    return bounded;
  }
  const kept = fields.slice(0, MAX_LOGGED_FIELDS).map(cut);
  const more = fields.length - kept.length;
  return { ...bounded, fields: kept, ...(more > 0 ? { moreFields: more } : {}) };
}

/**
 * Limits what one socket may cost the server (SE-11): a message rate per role, a bounded number
 * of log lines about refusals, and a refusal count after which the socket is closed. Time comes
 * from the injected clock. One instance serves the whole gateway; a socket's budget is forgotten
 * when it disconnects.
 */
export class SocketGuard {
  private readonly budgets = new Map<string, SocketBudget>();

  /**
   * @param clock - Time source of the rates and windows.
   * @param logger - Where refusals are logged.
   */
  constructor(
    private readonly clock: Clock,
    private readonly logger: GatewayLogger,
  ) {}

  /**
   * Counts one message of a socket against its rate.
   *
   * @param socketId - The sending socket.
   * @param perSecond - The rate of the sender's role.
   * @returns `true` when the message may be handled, `false` when it is over the rate.
   */
  takeMessage(socketId: string, perSecond: number): boolean {
    const budget = this.budgetOf(socketId, perSecond);
    const nowMs = this.clock.now();
    const refill = ((nowMs - budget.refilledAtMs) / 1000) * perSecond;
    budget.tokens = Math.min(perSecond * MESSAGE_BURST_SECONDS, budget.tokens + refill);
    budget.refilledAtMs = nowMs;
    if (budget.tokens < 1) {
      return false;
    }
    budget.tokens -= 1;
    return true;
  }

  /**
   * Handles a refused message: logs it within the log budget of the socket (bounded, see
   * {@link boundedRefusalLog}), sends the answer, and closes the socket when its refusals for
   * misuse went over {@link REFUSAL_LIMIT} in the current window.
   *
   * @param socket - The sending socket.
   * @param log - What is logged about the refusal.
   * @param message - Fixed message text of the log line.
   * @param answer - Sends the refusal to the client; it runs before the socket may be closed.
   */
  refuse(
    socket: GuardedSocket,
    log: RejectedMessageLog,
    message: string,
    answer: () => void,
  ): void {
    const budget = this.budgetOf(socket.id, DEVICE_MESSAGES_PER_SECOND);
    const nowMs = this.clock.now();
    this.logWithinBudget(budget, nowMs, log, message);
    answer();
    if (!MISUSE_ERRORS.has(log.error)) {
      return;
    }
    if (nowMs - budget.refusalWindowAtMs >= REFUSAL_WINDOW_MS) {
      budget.refusalWindowAtMs = nowMs;
      budget.refusals = 0;
    }
    budget.refusals += 1;
    if (budget.refusals > REFUSAL_LIMIT) {
      this.logger.warn(
        { ...boundedRefusalLog(log), refusals: budget.refusals },
        "socket closed after repeated refusals",
      );
      this.budgets.delete(socket.id);
      socket.disconnect(true);
    }
  }

  /**
   * Forgets a socket.
   *
   * @param socketId - The socket that disconnected.
   */
  forget(socketId: string): void {
    this.budgets.delete(socketId);
  }

  private logWithinBudget(
    budget: SocketBudget,
    nowMs: number,
    log: RejectedMessageLog,
    message: string,
  ): void {
    if (nowMs - budget.logWindowAtMs >= REFUSAL_LOG_WINDOW_MS) {
      budget.logWindowAtMs = nowMs;
      budget.logged = 0;
    }
    if (budget.logged >= REFUSAL_LOG_LINES) {
      budget.suppressed += 1;
      return;
    }
    budget.logged += 1;
    const suppressed = budget.suppressed;
    budget.suppressed = 0;
    this.logger.warn(
      { ...boundedRefusalLog(log), ...(suppressed > 0 ? { suppressed } : {}) },
      message,
    );
  }

  private budgetOf(socketId: string, perSecond: number): SocketBudget {
    const known = this.budgets.get(socketId);
    if (known !== undefined) {
      return known;
    }
    const nowMs = this.clock.now();
    const budget: SocketBudget = {
      tokens: perSecond * MESSAGE_BURST_SECONDS,
      refilledAtMs: nowMs,
      refusalWindowAtMs: nowMs,
      refusals: 0,
      logWindowAtMs: nowMs,
      logged: 0,
      suppressed: 0,
    };
    this.budgets.set(socketId, budget);
    return budget;
  }
}
