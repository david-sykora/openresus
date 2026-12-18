import type { ToneDefinition } from "@openresus/device-sdk";

/** The lowest SpO2 with a pitch of its own (B8-SND-011). */
const LOWEST_SPO2 = 50;
/** The highest SpO2 (B8-SND-011). */
const HIGHEST_SPO2 = 100;
/** The pitch of the pulse tone at 50 % and below, in Hz. */
const BASE_PITCH_HZ = 400;
/** The rise of the pitch per percent of SpO2, in Hz. */
const HZ_PER_PERCENT = 12;

/**
 * The pitch of the pulse tone for a saturation (B8-SND-011): `400 + 12 x (SpO2 - 50)` Hz from 50
 * to 100 %, 400 Hz below 50 % (1000 Hz at 100 %, 880 Hz at 90 %, 760 Hz at 80 %).
 *
 * @param spo2 - The displayed SpO2 in percent.
 * @returns The pitch in Hz.
 */
export function pulsePitchHz(spo2: number): number {
  const held = Math.min(Math.max(spo2, LOWEST_SPO2), HIGHEST_SPO2);
  return BASE_PITCH_HZ + HZ_PER_PERCENT * (held - LOWEST_SPO2);
}

/**
 * A tone with every burst at one pitch (B8-SND-011, B8-SND-012). Without a pitch the tone is
 * returned unchanged.
 *
 * @param tone - The tone of the tone table.
 * @param pitchHz - The pitch in Hz, or `undefined` for the pitch of the table.
 * @returns The tone to play.
 */
export function atPitch(tone: ToneDefinition, pitchHz: number | undefined): ToneDefinition {
  if (pitchHz === undefined) {
    return tone;
  }
  return {
    ...tone,
    segments: tone.segments.map((segment) =>
      segment.type === "tone" ? { ...segment, startHz: pitchHz, endHz: pitchHz } : segment,
    ),
  };
}
