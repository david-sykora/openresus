import type { DeviceInstanceId, EventLogEntry, PatientSnapshot } from "@openresus/protocol";

import type { PacingCapture, PacingCaptureChange } from "../realtime/session-runtime.js";

/**
 * Follows whether the pacing captures the patient. "Mechanical" is defined as captured
 * with a pulse: `flags.pacingCaptured` and `flags.pulsePresent`. The tracker starts from no
 * capture, or from the values the event log ends with, and reports a change only when
 * one of the two values differs from the values it saw last.
 */
export class PacingCaptureTracker {
  private captured: boolean;
  private mechanical: boolean;
  private device: DeviceInstanceId | undefined;

  /**
   * @param initial - The capture the event log ends with; none when absent (no pacing).
   */
  constructor(initial?: PacingCapture) {
    this.captured = initial?.captured ?? false;
    this.mechanical = initial?.mechanical ?? false;
    this.device = initial?.deviceInstanceId;
  }

  /**
   * Remembers the device whose `pacingChanged` was applied, as the one the next change belongs to.
   *
   * @param deviceInstanceId - The device instance that sent the action.
   */
  noteDevice(deviceInstanceId: DeviceInstanceId): void {
    this.device = deviceInstanceId;
  }

  /**
   * Compares a published snapshot with the values seen last and keeps the new values.
   *
   * @param snapshot - The snapshot that was just published.
   * @returns The change at the snapshot's session time; `undefined` when nothing changed, and
   *   also when no device is known (no `pacingChanged` was applied since the log held a capture,
   *   so the change cannot be attributed to a device).
   */
  observe(snapshot: PatientSnapshot): PacingCaptureChange | undefined {
    const captured = snapshot.flags.pacingCaptured;
    const mechanical = captured && snapshot.flags.pulsePresent;
    if (captured === this.captured && mechanical === this.mechanical) {
      return undefined;
    }
    this.captured = captured;
    this.mechanical = mechanical;
    if (this.device === undefined) {
      return undefined;
    }
    return {
      deviceInstanceId: this.device,
      captured,
      mechanical,
      sessionTimeMs: snapshot.sessionTimeMs,
    };
  }
}

/**
 * Rebuilds the capture from what the event log still knows: the newest
 * `pacingCaptureChanged` entry. Only changes are logged, so the newest entry holds the values
 * the capture had at the end of the log.
 *
 * @param entry - The newest `pacingCaptureChanged` entry (see `latestEntryOfType`); any other entry or `undefined` means none.
 * @returns The capture and the device it belongs to; `undefined` when the log holds none.
 */
export function rebuildPacingCapture(entry: EventLogEntry | undefined): PacingCapture | undefined {
  if (entry?.type !== "pacingCaptureChanged") {
    return undefined;
  }
  return entry.payload;
}
