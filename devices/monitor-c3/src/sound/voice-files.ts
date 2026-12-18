import assessHeartRhythmUrl from "../../assets/sounds/voice-assess-heart-rhythm.mp3";
import deliverShockUrl from "../../assets/sounds/voice-deliver-shock.mp3";
import doNotTouchAnalysingUrl from "../../assets/sounds/voice-do-not-touch-analysing.mp3";
import performCprUrl from "../../assets/sounds/voice-perform-cpr.mp3";
import pressAnalyseUrl from "../../assets/sounds/voice-press-analyse.mp3";
import shockNotRecommendedUrl from "../../assets/sounds/voice-shock-not-recommended.mp3";
import shockPerformedUrl from "../../assets/sounds/voice-shock-performed.mp3";

/** The voice prompts of MonitorC3, by the ids of the voice table (12-messages-and-sounds). */
export const VOICE_IDS = [
  "voice-press-analyse",
  "voice-do-not-touch-analysing",
  "voice-deliver-shock",
  "voice-shock-performed",
  "voice-perform-cpr",
  "voice-shock-not-recommended",
  "voice-assess-heart-rhythm",
] as const;

/** One voice prompt. */
export type VoiceId = (typeof VOICE_IDS)[number];

/** The locale whose voice pack is used when the chosen locale has no recording of a prompt (C3-SND-022). */
export const FALLBACK_VOICE_LOCALE = "en";

/** The recordings of one locale; a prompt without an entry has no recording in it. */
export type VoicePack = ReadonlyMap<VoiceId, string>;

/**
 * The voice packs by locale (C3-SND-022). Only English files exist. Every prompt of the voice table
 * has one (C3-SND-021).
 */
export const VOICE_PACKS: ReadonlyMap<string, VoicePack> = new Map<string, VoicePack>([
  [
    "en",
    new Map<VoiceId, string>([
      ["voice-press-analyse", pressAnalyseUrl],
      ["voice-do-not-touch-analysing", doNotTouchAnalysingUrl],
      ["voice-deliver-shock", deliverShockUrl],
      ["voice-shock-performed", shockPerformedUrl],
      ["voice-perform-cpr", performCprUrl],
      ["voice-shock-not-recommended", shockNotRecommendedUrl],
      ["voice-assess-heart-rhythm", assessHeartRhythmUrl],
    ]),
  ],
]);

/**
 * Finds the recording of a voice prompt: the pack of the locale first, then the English pack
 * (C3-SND-022). A prompt that no pack has plays nothing (C3-SND-021).
 *
 * @param locale - The locale of the device, for example `cs`.
 * @param id - The voice prompt.
 * @param packs - The voice packs; defaults to {@link VOICE_PACKS}.
 * @returns The URL of the recording, or `undefined` when no pack has one.
 */
export function voiceUrl(
  locale: string,
  id: VoiceId,
  packs: ReadonlyMap<string, VoicePack> = VOICE_PACKS,
): string | undefined {
  return packs.get(locale)?.get(id) ?? packs.get(FALLBACK_VOICE_LOCALE)?.get(id);
}
