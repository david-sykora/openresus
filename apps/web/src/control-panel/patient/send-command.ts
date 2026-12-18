import type { InstructorCommand } from "@openresus/protocol";

import type { CommandOutcome } from "../client/instructor-session-client.js";

/** Minimal send surface used by tab controls. */
export interface InstructorCommandSender {
  send(command: InstructorCommand): Promise<CommandOutcome>;
}

/**
 * Sends a command and reports busy/refusal through callbacks.
 *
 * @param client - Instructor session client.
 * @param command - Command to send.
 * @param setBusy - Busy flag of the control.
 * @param onRefusal - Receives the error code when refused.
 */
export async function sendInstructorCommand(
  client: InstructorCommandSender,
  command: InstructorCommand,
  setBusy: (busy: boolean) => void,
  onRefusal: (error: string) => void,
): Promise<CommandOutcome> {
  setBusy(true);
  const result = await client.send(command);
  setBusy(false);
  if (!result.ok) {
    onRefusal(result.error);
  }
  return result;
}
