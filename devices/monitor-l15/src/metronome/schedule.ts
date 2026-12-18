import { z } from "zod";

/** A ratio of compressions to ventilations. */
export interface CompressionRatio {
  /** Compressions per cycle; at least 1. */
  readonly compressions: number;
  /** Ventilations per cycle; 0 for a ratio without ventilations. */
  readonly ventilations: number;
}

/** The three tocks the ventilation voice runs over: "three, two, one" (OQ-060). */
export const VOICE_TOCKS = 3;

/** The ratio text as the setup profile and the protocol have it: `C:V`, one or two digits each. */
const RatioTextSchema = z
  .string()
  .regex(/^[0-9]{1,2}:[0-9]{1,2}$/u)
  .transform((text): CompressionRatio => {
    const [compressions = "", ventilations = ""] = text.split(":");
    return {
      compressions: Math.max(1, Number(compressions)),
      ventilations: Number(ventilations),
    };
  });

/**
 * Reads a ratio text of the setup profile (L15-CPR-002).
 *
 * @param text - The ratio `C:V`, for example `30:2`.
 * @returns The compressions (at least 1) and the ventilations of one cycle.
 * @throws {z.ZodError} When the text is not `C:V` with one or two digits each.
 */
export function parseRatio(text: string): CompressionRatio {
  return RatioTextSchema.parse(text);
}

/**
 * The tock of a cycle at which the ventilation voice starts, so that it runs over the last three
 * tocks of the cycle (OQ-060, working default); a cycle of fewer than three compressions starts
 * the voice with its first tock.
 *
 * @param ratio - The ratio of the cycle.
 * @returns The number of the tock, counted from 1.
 */
export function voiceTockOf(ratio: CompressionRatio): number {
  return Math.max(1, ratio.compressions - (VOICE_TOCKS - 1));
}

/**
 * The time the compressions pause for the ventilations of a cycle (L15-CPR-003, OQ-060, working
 * default): 2 s per ventilation for the settings without airway, none with an airway.
 *
 * @param ratio - The ratio of the cycle.
 * @param noAirway - Whether the setting has no airway.
 * @param perVentilationMs - The pause per ventilation in milliseconds.
 * @returns The pause in milliseconds; 0 when the compressions do not pause.
 */
export function ventilationPauseMs(
  ratio: CompressionRatio,
  noAirway: boolean,
  perVentilationMs: number,
): number {
  return noAirway ? ratio.ventilations * perVentilationMs : 0;
}
