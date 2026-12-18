import { InstructorCommandSchema, SOCKET_EVENTS } from "@openresus/protocol";
import type { InstructorCommand } from "@openresus/protocol";

import { requestWithAck } from "../../session/ack-request.js";
import { parseOrDrop } from "../../session/payload-validation.js";
import { outcomeOf } from "./command-outcome.js";

import type { AnalyticsSink } from "../../services/analytics/analytics-sink.js";
import type { RequestBase } from "../../session/message-transport.js";
import type { SessionLogger } from "../../session/session-logger.js";
import type { CommandOutcome, CommandRefused } from "./command-outcome.js";

/** What {@link sendInstructorCommand} needs. */
export interface SendCommandInput {
  /** The panel is joined to the session; a command is not sent otherwise. */
  readonly joined: boolean;
  readonly base: RequestBase;
  readonly logger: SessionLogger;
  /** Told, before the result is returned, about a command that was not accepted (MX-84). */
  readonly onRefused: (command: InstructorCommand, outcome: CommandRefused) => void;
  /** Receives a copy of every command that passed its schema (AE-02); nothing is reported when absent. */
  readonly analytics?: AnalyticsSink | undefined;
}

/**
 * Sends one `instructor:command` and waits for its acknowledgement: `unavailable` while the
 * panel is not joined, `invalidPayload` for a command that does not match its schema, else the
 * outcome the server gave or the local failure of the request. A command that passed its schema is
 * also reported to analytics, named `instructor:<type>` (AE-02); one that is not sent is not.
 *
 * @param input - The link state, the request base and the logger.
 * @param command - The command.
 */
export async function sendInstructorCommand(
  input: SendCommandInput,
  command: InstructorCommand,
): Promise<CommandOutcome> {
  if (!input.joined) {
    return notAccepted(input, command, { ok: false, error: "unavailable" });
  }
  const valid = parseOrDrop(InstructorCommandSchema, command, input.logger, "instructor:command");
  if (valid === undefined) {
    return notAccepted(input, command, { ok: false, error: "invalidPayload" });
  }
  input.analytics?.forward("instructor", valid);
  const ack = await requestWithAck({
    ...input.base,
    event: "instructor:command",
    payload: valid,
    ackSchema: SOCKET_EVENTS.clientToServer["instructor:command"].ack,
  });
  const outcome = outcomeOf(ack);
  return outcome.ok ? outcome : notAccepted(input, command, outcome);
}

/** Tells the listener and returns the outcome, without a step of its own: the answer arrives as early as before. */
function notAccepted(
  input: SendCommandInput,
  command: InstructorCommand,
  outcome: CommandRefused,
): CommandRefused {
  input.onRefused(command, outcome);
  return outcome;
}
