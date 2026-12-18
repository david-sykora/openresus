import type {
  EventLogEntry,
  InstructorCommand,
  SessionId,
  SessionTimeMs,
  ShockOutcome,
} from "@openresus/protocol";

import { emitShockState } from "./broadcast.js";
import { shockOutcomeAppliedEntry } from "./event-entry.js";
import { GatewayError } from "./gateway-error.js";
import { recordEntry } from "./record-entry.js";

import type { GatewayContext } from "./gateway-context.js";
import type { ActiveSession } from "./runtime-registry.js";
import type { ShockOutcomeResult } from "./session-runtime.js";
import type { JoinedDevice, JoinedInstructor } from "./socket-types.js";

/** The `setNextShockOutcome` command with the type narrowed. */
interface SetNextShockOutcomeTag {
  readonly type: "setNextShockOutcome";
}

type SetNextShockOutcomeCommand = Extract<InstructorCommand, SetNextShockOutcomeTag>;

/** The shock whose outcome is applied: the `defibrillate` entry the shock was logged as. */
interface ShockRef {
  /** `seq` of the `defibrillate` entry. */
  readonly seq: number;
  /** Session time of the shock. */
  readonly atMs: SessionTimeMs;
}

/**
 * Whether a command is `setNextShockOutcome`.
 *
 * @param command - A validated command.
 * @returns `true` for `setNextShockOutcome`.
 */
export function isShockOutcomeCommand(
  command: InstructorCommand,
): command is SetNextShockOutcomeCommand {
  return command.type === "setNextShockOutcome";
}

/**
 * Sends the instructors what the next shock applies (SO-04).
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @param session - The active session.
 */
function announceShockState(
  context: GatewayContext,
  sessionId: SessionId,
  session: ActiveSession,
): void {
  emitShockState(context, sessionId, { nextOutcome: session.shockOutcome.next() });
}

/**
 * Applies an accepted `setNextShockOutcome` command: arms or disarms, and tells the instructors.
 * Arming is always allowed, also while a scenario runs (SO-06). The runtime has checked the
 * outcome against the catalogue already.
 *
 * @param context - The gateway.
 * @param instructor - The instructor who sent the command.
 * @param command - The accepted command.
 */
export function armShockOutcome(
  context: GatewayContext,
  instructor: JoinedInstructor,
  command: SetNextShockOutcomeCommand,
): void {
  instructor.active.shockOutcome.arm(command.outcome);
  announceShockState(context, instructor.sessionId, instructor.active);
}

/**
 * Applies the outcome of a shock to the patient: the one entry point of the post-shock
 * pause, used for the outcome the instructor armed. An outcome that changes the rhythm id starts
 * with asystole and takes effect `POST_SHOCK_ISOELECTRIC_PAUSE_MS` later, on the session clock; any
 * other outcome takes effect at once. Nothing is logged here.
 *
 * @param session - The active session.
 * @param outcome - The outcome to apply.
 * @param atMs - Session time of the shock; the runtime counts the pause on the simulation time (RP-02).
 * @returns The pause length used (`isoelectricPauseMs`, 0 or 2000); when the catalogue refused the
 *   outcome, the failure, and nothing was applied.
 */
export function schedulePostShockOutcome(
  session: ActiveSession,
  outcome: ShockOutcome,
  atMs: SessionTimeMs,
): ShockOutcomeResult {
  return session.runtime.handleShockOutcome(outcome, session.simulation.fromSessionTime(atMs));
}

/**
 * Applies an outcome to the patient and logs it. This is the one place where
 * a shock outcome takes effect for a device's shock: `schedulePostShockOutcome` applies it, now or
 * after the isoelectric pause, and the entry carries the pause length. The runtime reads the
 * session clock, which does not move inside the handler of the shock, so the patient changes at
 * the session time of the shock.
 *
 * @param context - The gateway.
 * @param device - The device whose shock it is.
 * @param outcome - The outcome to apply.
 * @param shock - The shock.
 * @returns The runtime's answer; when it refused, nothing was applied or logged.
 */
function applyShockOutcome(
  context: GatewayContext,
  device: JoinedDevice,
  outcome: ShockOutcome,
  shock: ShockRef,
): ShockOutcomeResult {
  const result = schedulePostShockOutcome(device.active, outcome, shock.atMs);
  if (result.ok) {
    recordEntry(
      context,
      device,
      shockOutcomeAppliedEntry(shock.atMs, shock.seq, outcome, result.isoelectricPauseMs),
    );
  }
  return result;
}

/**
 * Lets an accepted shock consume the armed outcome: the outcome is disarmed, applied at
 * the session time of the shock (after the isoelectric pause when it changes the rhythm id)
 * and logged as `shockOutcomeApplied`, and the instructors are told the new state (SO-04). A shock
 * without an armed outcome changes nothing.
 *
 * @param context - The gateway.
 * @param device - The device that delivered the shock.
 * @param shock - The logged `defibrillate` entry.
 */
export function consumeShockOutcome(
  context: GatewayContext,
  device: JoinedDevice,
  shock: EventLogEntry,
): void {
  const outcome = device.active.shockOutcome.take();
  if (outcome === null) {
    return;
  }
  const result = applyShockOutcome(context, device, outcome, {
    seq: shock.seq,
    atMs: shock.sessionTimeMs,
  });
  if (!result.ok) {
    // The outcome was checked when it was armed, so only a changed catalogue gets here: the shock
    // stands, the outcome is dropped and the operator is told.
    context.logger.error(
      {
        err: new GatewayError(
          "SHOCK_OUTCOME_REFUSED",
          `The armed shock outcome was refused: ${result.error}`,
        ),
        event: "device:action",
      },
      "applying the shock outcome failed",
    );
  }
  announceShockState(context, device.sessionId, device.active);
}
