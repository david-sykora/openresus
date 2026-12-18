/** A command the session accepted. */
export interface CommandAccepted {
  readonly ok: true;
}

/** A command that was not sent or that the session refused. */
export interface CommandRefused {
  readonly ok: false;
  /** An error code of the server, or a local code when the command was not sent. */
  readonly error: string;
  /**
   * The fixed text of the server's refusal; for a command of the scenario it is the reason of the
   * table in `protocol.md` (`wrongPhase`, `notPending`, `scenarioEnded`, ...). Absent when the
   * command was not sent or the server gave none.
   */
  readonly message?: string;
}

/** Result of one instructor command. */
export type CommandOutcome = CommandAccepted | CommandRefused;

/** An acknowledgement of `instructor:command` that accepted the command. */
interface AckAccepted {
  readonly ok: true;
}

/** An acknowledgement that refused it, or a local failure of the request (which has no text). */
interface AckRefused {
  readonly ok: false;
  readonly error: string;
  readonly message?: string | undefined;
}

/**
 * The outcome of a command from its acknowledgement or from the local failure of the request.
 *
 * @param ack - What `requestWithAck` returned.
 * @returns Accepted, or refused with the error code and, when the server gave one, its text.
 */
export function outcomeOf(ack: AckAccepted | AckRefused): CommandOutcome {
  if (ack.ok) {
    return { ok: true };
  }
  return {
    ok: false,
    error: ack.error,
    ...(ack.message === undefined ? {} : { message: ack.message }),
  };
}
