import { WaveformError } from "../waveform-error.js";
import { CHEST_LEADS } from "./ecg-lead.js";
import { scaleVector } from "./heart-vector.js";
import { timeOfSample } from "./sample-grid.js";
import { addChestShape, addShape } from "./vector-buffer.js";

import type { ChestLead } from "./ecg-lead.js";
import type { HeartVector } from "./heart-vector.js";
import type { SampleGrid } from "./sample-grid.js";
import type { VectorBuffer } from "./vector-buffer.js";

/**
 * The near-field term of a signal (ADR 0019): millivolts per unit of the signal that one
 * chest lead gets on top of its projection. A lead without an entry gets nothing.
 */
export type ChestShares = Readonly<Partial<Record<ChestLead, number>>>;

/**
 * A signal of the heart that is not made of beats: its length is a function of
 * session time and its direction is fixed, so every lead sees the same signal
 * projected on its own lead vector. A rhythm draws one signal (the baseline wander) or several,
 * the components of VF, flutter and atrial fibrillation, each along its own vector.
 */
export interface DipoleSignal {
  /** Direction and size of the signal as a heart vector (millivolts per millivolt of the signal; a component of VF, flutter or AF is not of length 1). */
  readonly vector: HeartVector;
  /**
   * Near-field term (ADR 0019): a share of the signal added to single chest leads only, for the
   * part of a pattern that one dipole cannot produce. Limb leads never get one.
   */
  readonly nearField?: ChestShares;
  /**
   * Length of the signal.
   *
   * @param timeMs - Session time in milliseconds.
   * @returns The length in millivolts (may be negative).
   */
  valueAt(timeMs: number): number;
}

const CHEST_LEAD_SET: ReadonlySet<string> = new Set<string>(CHEST_LEADS);

function isChestLead(name: string): name is ChestLead {
  return CHEST_LEAD_SET.has(name);
}

/** The near-field term of a signal as chest lead and share pairs; a name that is not a chest lead is refused at run time. */
function chestSharesOf(signal: DipoleSignal): readonly (readonly [ChestLead, number])[] {
  return Object.entries(signal.nearField ?? {}).map(([name, share]) => {
    if (!isChestLead(name)) {
      throw new WaveformError(
        "INVALID_GENERATOR_PARAMS",
        `A near-field term belongs to a chest lead, not to ${name}`,
      );
    }
    return [name, share] as const;
  });
}

/**
 * Adds a signal to the heart vector over a window. The signal is evaluated once per
 * sample whatever the number of leads that read the buffer; its near-field term reuses
 * those values.
 *
 * @param buffer - The heart vector over the window; the signal is added to it.
 * @param grid - Times of the samples.
 * @param signal - The signal.
 * @param gain - Factor of the signal, 1 when omitted.
 * @throws {WaveformError} `INVALID_GENERATOR_PARAMS` when the near-field term names a lead
 *   that is not a chest lead (checked before the signal is evaluated).
 */
export function addDipoleSignal(
  buffer: VectorBuffer,
  grid: SampleGrid,
  signal: DipoleSignal,
  gain = 1,
): void {
  const shares = chestSharesOf(signal);
  const values = Float64Array.from({ length: grid.count }, (_, index) =>
    signal.valueAt(timeOfSample(grid, index)),
  );
  addShape(buffer, 0, values, scaleVector(signal.vector, gain));
  for (const [lead, share] of shares) {
    addChestShape(buffer, lead, 0, values, gain * share);
  }
}
