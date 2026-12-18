import type { ToneDefinition } from "@openresus/device-sdk";

/**
 * A tone with every burst at one pitch: the `Dynamic` QRS/pulse tone follows the SpO2 value
 * (C3-ECG-022, OQ-588). Without a pitch the tone is returned unchanged.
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
