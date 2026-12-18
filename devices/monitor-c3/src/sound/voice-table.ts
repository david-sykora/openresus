import type { VoiceId } from "./voice-files.js";

/**
 * The length of each voice prompt in milliseconds: the length of its asset file
 * (12-messages-and-sounds, "Voice prompts").
 */
export const VOICE_LENGTHS_MS: Readonly<Record<VoiceId, number>> = {
  "voice-press-analyse": 1360,
  "voice-do-not-touch-analysing": 3410,
  "voice-deliver-shock": 1270,
  "voice-shock-performed": 1490,
  "voice-perform-cpr": 1820,
  "voice-shock-not-recommended": 1880,
  "voice-assess-heart-rhythm": 1850,
};

/**
 * Whether a prompt belongs to AED mode. Every prompt does except the manual-mode reminder
 * "Assess heart rhythm.", which is the only voice outside AED mode (C3-SND-011).
 *
 * @param id - The voice prompt.
 * @returns `true` for an AED prompt.
 */
export function isAedPrompt(id: VoiceId): boolean {
  return id !== "voice-assess-heart-rhythm";
}
