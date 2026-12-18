import type { Clock } from "@openresus/kernel";
import type { PatientSnapshot } from "@openresus/protocol";

/** A pleth pulse follows the QRS of a perfused beat by this long, in milliseconds (C3-SPO-014). */
export const PULSE_DELAY_MS = 200;

/** What the relay is made from. */
export interface PulseRelayOptions {
  /** The session clock; the delay runs on it. */
  readonly clock: Clock;
  /** The patient snapshot now; `undefined` before the first one. */
  readonly patient: () => PatientSnapshot | undefined;
  /** Called for each pleth pulse with the session time it reaches the sensor. */
  readonly onPulse: (atMs: number) => void;
}

/** A running relay. */
export interface PulseRelay {
  /** Tells the relay about a QRS complex at a session time. */
  qrs(atMs: number): void;
  /** Cancels the pulses that are waiting. */
  dispose(): void;
}

/**
 * Starts the pulse relay: a pleth pulse reaches the sensor 200 ms after the QRS of each beat that
 * perfuses, and only while the patient has a pulse; pulseless rhythms have QRS complexes or none,
 * yet no pulse (`patient.pulseBeat`, C3-SPO-014, SP11).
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
          options.onPulse(atMs + PULSE_DELAY_MS);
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
