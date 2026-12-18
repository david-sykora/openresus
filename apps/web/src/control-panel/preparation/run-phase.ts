import type { InstructorSessionClient } from "../client/instructor-session-client.js";

/**
 * Whether the run has started: the setup keeps its screen but shows the choices without buttons
 * (SX-13). It is not started while the phase is `preparation` or not yet known.
 *
 * @param client - The instructor client.
 */
export function runStarted(client: InstructorSessionClient): boolean {
  const phase = client.sessionState()?.run.phase;
  return phase !== undefined && phase !== "preparation";
}
