import { describe, expect, it } from "vitest";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { createSoundEngine } from "./sound-engine.js";
import {
  FACTORY_VOICE_SETTINGS,
  SHIPPED_VOICE_PACKS,
  voicePackOf,
  voiceSettingsOf,
} from "./voice-settings.js";
import { VOICE_IDS } from "./voice-table.js";

import type { VoiceLanguage } from "./voice-settings.js";

const LANGUAGES: readonly VoiceLanguage[] = ["en", "cs", "uk"];

/** The factory profile with another language and AED setup. */
function profileWith(
  language: VoiceLanguage,
  aed: Partial<MonitorD3SetupProfile["aed"]> = {},
): MonitorD3SetupProfile {
  return {
    ...monitorD3FactoryProfile,
    general: { ...monitorD3FactoryProfile.general, language },
    aed: { ...monitorD3FactoryProfile.aed, ...aed },
  };
}

describe("MonitorD3 voice settings and voice pack", () => {
  it("D3-SND-028 reads the voice prompts and the voice volume of the AED setup: factory on and High", () => {
    expect(voiceSettingsOf(monitorD3FactoryProfile)).toEqual(FACTORY_VOICE_SETTINGS);
    expect(FACTORY_VOICE_SETTINGS).toEqual({ prompts: true, volume: "high", pack: undefined });
    expect(voiceSettingsOf(profileWith("en", { voicePrompts: false, voiceVolume: "low" }))).toEqual(
      {
        prompts: false,
        volume: "low",
      },
    );
  });

  it("D3-SND-028 no voice pack ships: no language has one", () => {
    expect(SHIPPED_VOICE_PACKS).toEqual([]);
    for (const language of LANGUAGES) {
      expect(voicePackOf(language), language).toBeUndefined();
      expect(voiceSettingsOf(profileWith(language)).pack, language).toBeUndefined();
    }
  });

  it("D3-SND-028 the voice pack follows general.language with a fallback to English", () => {
    expect(voicePackOf("cs", ["en", "cs"])).toBe("cs");
    expect(voicePackOf("uk", ["en", "cs"])).toBe("en");
    expect(voicePackOf("en", ["en"])).toBe("en");
    expect(voicePackOf("uk", ["cs"])).toBeUndefined();
  });

  it.each(LANGUAGES)(
    "D3-SET-007 D3-SET-069 D3-SND-028 voice prompts are silent in %s: the slot is kept, nothing reaches the audio service",
    (language) => {
      const clock = createFakeClock(0);
      const audio = createRecordingAudioService(clock);
      const profile = profileWith(language);
      const engine = createSoundEngine({ audio, clock, voice: () => voiceSettingsOf(profile) });
      for (const id of VOICE_IDS) {
        engine.speak({ id, trigger: "aed" });
      }
      expect(engine.voiceQueue().playing?.id).toBe("voice-connect-cable");
      expect(engine.voiceQueue().waiting).toHaveLength(10);
      clock.advanceBy(120_000);
      expect(engine.voiceQueue().playing).toBeUndefined();
      expect(audio.calls).toEqual([]);
    },
  );

  it("D3-SET-069 general.language selects only the voice pack besides the screen language: with the prompts off no slot is planned in any language", () => {
    for (const language of LANGUAGES) {
      const clock = createFakeClock(0);
      const profile = profileWith(language, { voicePrompts: false });
      const engine = createSoundEngine({
        audio: createRecordingAudioService(clock),
        clock,
        voice: () => voiceSettingsOf(profile),
      });
      engine.speak({ id: "voice-apply-pads", trigger: "aed" });
      expect(engine.voiceQueue().playing, language).toBeUndefined();
    }
  });
});
