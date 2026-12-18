import type { Clock } from "@openresus/device-sdk";
import type { PatientSnapshot } from "@openresus/protocol";

/**
 * The pulse relay (L15-SPO-008): a pulse reaches the SpO2 probe a short time
 * after each QRS complex, but only while the patient has a pulse. Pulseless
 * rhythms (VF, asystole, PEA) have QRS complexes or none, yet no pulse.
 */

/** Delay from the QRS to the pulse at the finger in milliseconds (OQ-268). */
export const PULSE_DELAY_MS = 200;

/** What the relay is made from. */
export interface PulseRelayOptions {
  /** The session clock; the delay runs on it. */
  readonly clock: Clock;
  /** The patient snapshot now; `undefined` before the first one. */
  readonly patient: () => PatientSnapshot | undefined;
  /** Called for each pulse beat. */
  readonly onPulse: () => void;
}

/** A running relay. */
export interface PulseRelay {
  /** Tells the relay about a QRS complex at a session time in milliseconds. */
  qrs(atMs: number): void;
  /** Cancels the beats that are waiting. */
  dispose(): void;
}

/**
 * Starts the pulse relay.
 *
 * @param options - The clock, the patient and the callback.
 * @returns The relay.
 */
export function createPulseRelay(options: PulseRelayOptions): PulseRelay {
  const { clock } = options;
  const waiting = new Set<ReturnType<Clock["setTimeout"]>>();
  return {
    qrs(atMs: number): void {
      const delayMs = Math.max(0, atMs + PULSE_DELAY_MS - clock.now());
      const handle = clock.setTimeout(() => {
        waiting.delete(handle);
        if (options.patient()?.flags.pulsePresent === true) {
          options.onPulse();
        }
      }, delayMs);
      waiting.add(handle);
    },
    dispose(): void {
      for (const handle of waiting) {
        clock.clearTimeout(handle);
      }
      waiting.clear();
    },
  };
}
