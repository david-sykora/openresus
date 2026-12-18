import { EventLogEntrySchema } from "@openresus/protocol";
import type {
  ChecklistId,
  DeviceAction,
  DeviceInstanceId,
  EventLogEntry,
  InstructorCommand,
  SessionTimeMs,
  ShockOutcome,
} from "@openresus/protocol";

import { GatewayError } from "./gateway-error.js";

import type { PacingCapture } from "./session-runtime.js";

/** What every event log entry the gateway writes has in common. */
export interface EntryOrigin {
  /** Server session time at which the message was received. */
  readonly sessionTimeMs: SessionTimeMs;
  /** The device instance the entry concerns, if any. */
  readonly deviceInstanceId?: DeviceInstanceId;
}

/**
 * Builds and validates an entry of the event log.
 *
 * @param origin - Time and device instance.
 * @param source - Who wrote it.
 * @param type - The entry type.
 * @param payload - The payload.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 * @throws {GatewayError} `INVALID_LOG_ENTRY` when the entry is not valid (a bug).
 */
export function buildEntry(
  origin: EntryOrigin,
  source: "device" | "instructor" | "server",
  type: string,
  payload: object,
): EventLogEntry {
  const result = EventLogEntrySchema.safeParse({
    // Storage assigns the real sequence number when the entry is appended.
    seq: 0,
    sessionTimeMs: origin.sessionTimeMs,
    source,
    type,
    ...(origin.deviceInstanceId === undefined ? {} : { deviceInstanceId: origin.deviceInstanceId }),
    payload,
  });
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new GatewayError("INVALID_LOG_ENTRY", `Invalid ${type} log entry (fields: ${fields})`);
  }
  return result.data;
}

/**
 * Log entry of an accepted device action: the action's fields are the payload.
 *
 * @param origin - Time and sending device instance.
 * @param action - The validated action.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 * @throws {GatewayError} `INVALID_LOG_ENTRY` when the entry is not valid (a bug).
 */
export function deviceActionEntry(origin: EntryOrigin, action: DeviceAction): EventLogEntry {
  const { type, ...payload } = action;
  return buildEntry(origin, "device", type, payload);
}

/**
 * Log entry of an accepted instructor command: the command's fields are the payload. Four commands
 * are logged under the entry of what they did: `pauseRun` as `runPaused`,
 * `resumeRun` as `runResumed`, `recordAnalysis` as `rhythmAnalysed` (source `instructor`) and
 * `setHemodynamics` as `hemodynamicsChanged` with the value only (RP-03, RP-04, RP-05).
 *
 * @param origin - Time of the command.
 * @param command - The validated command.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 * @throws {GatewayError} `INVALID_LOG_ENTRY` when the entry is not valid (a bug).
 */
export function instructorCommandEntry(
  origin: EntryOrigin,
  command: InstructorCommand,
): EventLogEntry {
  if (command.type === "pauseRun") {
    return buildEntry(origin, "instructor", "runPaused", {});
  }
  if (command.type === "resumeRun") {
    return buildEntry(origin, "instructor", "runResumed", {});
  }
  if (command.type === "recordAnalysis") {
    return rhythmAnalysedByInstructorEntry(origin);
  }
  if (command.type === "setHemodynamics") {
    return buildEntry(origin, "instructor", "hemodynamicsChanged", { value: command.value });
  }
  const { type, ...payload } = command;
  return buildEntry(origin, "instructor", type, payload);
}

/**
 * Log entry of the checklist of the run: the compiled checklist of a selected scenario, or
 * `null` when the scenario is taken back. It has the source `instructor`, because the instructor's
 * `selectScenario` caused it; no client sends `selectChecklist` itself.
 *
 * @param origin - Time of the `selectScenario` command.
 * @param checklistId - The compiled checklist, or `null` for none.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 * @throws {GatewayError} `INVALID_LOG_ENTRY` when the entry is not valid (a bug).
 */
export function checklistSelectedEntry(
  origin: EntryOrigin,
  checklistId: ChecklistId | null,
): EventLogEntry {
  return buildEntry(origin, "instructor", "selectChecklist", { checklistId });
}

/**
 * Log entry of a rhythm analysis the instructor recorded: `recordAnalysis`, and `restartCycle`
 * besides its own entry (RP-04).
 *
 * @param origin - Time of the command.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 * @throws {GatewayError} `INVALID_LOG_ENTRY` when the entry is not valid (a bug).
 */
export function rhythmAnalysedByInstructorEntry(origin: EntryOrigin): EventLogEntry {
  return buildEntry(origin, "instructor", "rhythmAnalysed", { source: "instructor" });
}

/**
 * Log entry of a rhythm analysis a monitor reported: the start of an analysis or a delivered shock
 * (RP-04). Its device instance is the monitor's, in the entry and in the payload.
 *
 * @param origin - Time and sending device instance.
 * @param deviceInstanceId - The monitor that reported it.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 * @throws {GatewayError} `INVALID_LOG_ENTRY` when the entry is not valid (a bug).
 */
export function rhythmAnalysedByDeviceEntry(
  origin: EntryOrigin,
  deviceInstanceId: DeviceInstanceId,
): EventLogEntry {
  return buildEntry({ ...origin, deviceInstanceId }, "device", "rhythmAnalysed", {
    source: "device",
    deviceInstanceId,
  });
}

/**
 * Log entry of a session that the server ended (expiry).
 *
 * @param sessionTimeMs - Session time of the end.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 * @throws {GatewayError} `INVALID_LOG_ENTRY` when the entry is not valid (a bug).
 */
export function sessionEndedEntry(sessionTimeMs: SessionTimeMs): EventLogEntry {
  return buildEntry({ sessionTimeMs }, "server", "sessionEnded", {});
}

/**
 * Log entry of a session that started: its first accepted join.
 *
 * @param sessionTimeMs - Session time of the start.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 * @throws {GatewayError} `INVALID_LOG_ENTRY` when the entry is not valid (a bug).
 */
export function sessionStartedEntry(sessionTimeMs: SessionTimeMs): EventLogEntry {
  return buildEntry({ sessionTimeMs }, "server", "sessionStarted", {});
}

/**
 * Log entry of the outcome a shock applied, armed in advance by the instructor.
 *
 * @param sessionTimeMs - Session time of the shock.
 * @param shockSeq - `seq` of the `defibrillate` entry of the shock.
 * @param outcome - The outcome that was applied.
 * @param isoelectricPauseMs - Length of the isoelectric pause the shock caused; the entry has
 *   no pause field when it is 0.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 * @throws {GatewayError} `INVALID_LOG_ENTRY` when the entry is not valid (a bug).
 */
export function shockOutcomeAppliedEntry(
  sessionTimeMs: SessionTimeMs,
  shockSeq: number,
  outcome: ShockOutcome,
  isoelectricPauseMs = 0,
): EventLogEntry {
  return buildEntry({ sessionTimeMs }, "server", "shockOutcomeApplied", {
    shockSeq,
    outcome,
    via: "preset",
    ...(isoelectricPauseMs > 0 ? { isoelectricPauseMs } : {}),
  });
}

/**
 * Log entry of a change of the pacing capture of a device. The payload carries the device; the
 * entry itself has no device instance, like the other entries the server writes.
 *
 * @param sessionTimeMs - Session time of the snapshot that showed the change.
 * @param capture - The device and the capture after the change.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 * @throws {GatewayError} `INVALID_LOG_ENTRY` when the entry is not valid (a bug).
 */
export function pacingCaptureChangedEntry(
  sessionTimeMs: SessionTimeMs,
  capture: PacingCapture,
): EventLogEntry {
  const { deviceInstanceId, captured, mechanical } = capture;
  return buildEntry({ sessionTimeMs }, "server", "pacingCaptureChanged", {
    deviceInstanceId,
    captured,
    mechanical,
  });
}
