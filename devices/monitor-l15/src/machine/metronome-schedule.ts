import {
  isNoAirway,
  parseRatio,
  ratioOfSetting,
  ratiosAllEqual,
  ventilationPauseMs,
} from "../metronome/index.js";
import { TOCK_MS, VENTILATION_PAUSE_MS } from "./constants.js";

import type { CompressionRatio, CprSetting } from "../metronome/index.js";
import type { MachineContext } from "./context.js";

/** The ratio text of a setting in the setup profile in force. */
export function ratioTextOf(context: MachineContext, setting: CprSetting): string {
  return ratioOfSetting(context.setup.metronome, setting);
}

/** The ratio of the active setting. */
export function activeRatio(context: MachineContext): CompressionRatio {
  return parseRatio(ratioTextOf(context, context.metronome.setting));
}

/**
 * How long the compressions pause after a cycle of the active setting (L15-CPR-003).
 *
 * @param context - The machine context.
 * @returns The pause in milliseconds; 0 for a setting with an airway and for a ratio without ventilations.
 */
export function pauseAfterCycleMs(context: MachineContext): number {
  return ventilationPauseMs(
    activeRatio(context),
    isNoAirway(context.metronome.setting),
    VENTILATION_PAUSE_MS,
  );
}

/** The four ratios of the setup profile in force are equal: CPR only toggles the metronome (L15-CPR-005). */
export function cprRatiosEqual(context: MachineContext): boolean {
  return ratiosAllEqual(context.setup.metronome);
}

/** The metronome has played every tock of the cycle in progress (ME11). */
export function cycleComplete(context: MachineContext): boolean {
  return context.metronome.compressionCount >= activeRatio(context).compressions;
}

/**
 * The end of the compression cycle that a time falls in, for the rounding of a CPR interval
 * (L15-AED-023, OQ-182): the end of the last compression of the cycle in progress, or, when the
 * time falls in the pause for the ventilations, of the next cycle. Never earlier than the time.
 *
 * @param context - The machine context; the cycle in progress starts at `metronome.cycleStartedAtMs`.
 * @param atMs - The clock time in milliseconds the interval would end at.
 * @returns The clock time in milliseconds of the end of the compressions of the cycle; `atMs` when no cycle is in progress.
 */
export function nextCompressionCycleEnd(context: MachineContext, atMs: number): number {
  const { cycleStartedAtMs } = context.metronome;
  if (cycleStartedAtMs === undefined) {
    return atMs;
  }
  const compressionsMs = activeRatio(context).compressions * TOCK_MS;
  const periodMs = compressionsMs + pauseAfterCycleMs(context);
  const cycles = Math.max(0, Math.ceil((atMs - cycleStartedAtMs - compressionsMs) / periodMs));
  return cycleStartedAtMs + cycles * periodMs + compressionsMs;
}
