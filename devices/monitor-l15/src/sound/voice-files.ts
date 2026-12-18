import analyzingUrl from "../../assets/sounds/voice-analyzing-stand-clear.mp3";
import checkPulseUrl from "../../assets/sounds/voice-check-pulse.mp3";
import connectElectrodesUrl from "../../assets/sounds/voice-connect-electrodes.mp3";
import enterManualModeUrl from "../../assets/sounds/voice-enter-manual-mode.mp3";
import ifNoPulsePushAnalyzeUrl from "../../assets/sounds/voice-if-no-pulse-push-analyze.mp3";
import ifNoPulseStartCprUrl from "../../assets/sounds/voice-if-no-pulse-start-cpr.mp3";
import motionUrl from "../../assets/sounds/voice-motion-detected.mp3";
import noShockAdvisedUrl from "../../assets/sounds/voice-no-shock-advised.mp3";
import pushAnalyzeUrl from "../../assets/sounds/voice-push-analyze.mp3";
import replaceBatteryUrl from "../../assets/sounds/voice-replace-battery.mp3";
import shockAdvisedUrl from "../../assets/sounds/voice-shock-advised.mp3";
import standClearShockUrl from "../../assets/sounds/voice-stand-clear-push-shock.mp3";
import startCprUrl from "../../assets/sounds/voice-start-cpr.mp3";
import ventilateOnceUrl from "../../assets/sounds/voice-ventilate-once.mp3";
import ventilateUrl from "../../assets/sounds/voice-ventilate.mp3";
import witnessedArrestUrl from "../../assets/sounds/voice-witnessed-arrest.mp3";

import type { VoiceId } from "../machine/effects.js";

/** The locale whose voice pack is used when the chosen locale has no recording of a prompt (L15-SND-006). */
export const FALLBACK_VOICE_LOCALE = "en";

/** The recordings of one locale; a prompt without an entry has no recording in it. */
export type VoicePack = ReadonlyMap<VoiceId, string>;

/**
 * The voice packs by locale (L15-SND-006). Only English files exist. Every
 * prompt of the voice prompt table has one ("Voice prompt files"). A prompt
 * whose file is missing in the pack of a custom pack set is played as the
 * alert tone alone (L15-SND-002).
 */
export const VOICE_PACKS: ReadonlyMap<string, VoicePack> = new Map<string, VoicePack>([
  [
    "en",
    new Map<VoiceId, string>([
      ["voice-push-analyze", pushAnalyzeUrl],
      ["voice-analyzing", analyzingUrl],
      ["voice-motion", motionUrl],
      ["voice-shock-advised", shockAdvisedUrl],
      ["voice-stand-clear-shock", standClearShockUrl],
      ["voice-no-shock-advised", noShockAdvisedUrl],
      ["voice-start-cpr", startCprUrl],
      ["voice-connect-electrodes", connectElectrodesUrl],
      ["voice-ventilate", ventilateUrl],
      ["voice-ventilate-once", ventilateOnceUrl],
      ["voice-replace-battery", replaceBatteryUrl],
      ["voice-check-pulse", checkPulseUrl],
      ["voice-if-no-pulse-start-cpr", ifNoPulseStartCprUrl],
      ["voice-if-no-pulse-push-analyze", ifNoPulsePushAnalyzeUrl],
      ["voice-witnessed-arrest", witnessedArrestUrl],
      ["voice-enter-manual-mode", enterManualModeUrl],
    ]),
  ],
  ["cs", new Map<VoiceId, string>()],
]);

/**
 * Finds the recording of a voice prompt: the pack of the locale first, then
 * the English pack (L15-SND-006).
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
