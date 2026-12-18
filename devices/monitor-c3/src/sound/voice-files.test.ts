import { describe, expect, it } from "vitest";

import { FALLBACK_VOICE_LOCALE, VOICE_IDS, VOICE_PACKS, voiceUrl } from "./voice-files.js";

import type { VoicePack } from "./voice-files.js";

const SPEC_FILES = import.meta.glob<string>(
  "../../../../docs/devices/monitor-c3/12-messages-and-sounds.md",
  { query: "?raw", import: "default", eager: true },
);
const SOUND_FILES = import.meta.glob<string>("../../assets/sounds/voice-*.mp3", {
  query: "?url",
  import: "default",
  eager: true,
});

/** The ids of the voice table (12-messages-and-sounds, "Voice prompts"): `voice-press-analyse` and so on. */
function specVoiceIds(): readonly string[] {
  const text = Object.values(SPEC_FILES).join("");
  const section = text.slice(text.indexOf("## Voice prompts"), text.indexOf("## Tones"));
  return section.split("\n").flatMap((line) => {
    const id = /^\|\s*`(voice-[a-z-]+)`\s*\|/u.exec(line)?.[1];
    return id === undefined ? [] : [id];
  });
}

describe("MonitorC3 voice prompts", () => {
  it("C3-SND-021 has a file voice-<slug>.mp3 for every voice of the voice table", () => {
    const wanted = specVoiceIds();
    expect(wanted).toHaveLength(7);
    expect([...VOICE_IDS]).toEqual(wanted);
    const files = Object.keys(SOUND_FILES).map((path) => path.split("/").at(-1));
    expect([...files].sort()).toEqual(wanted.map((id) => `${id}.mp3`).sort());
  });

  it("C3-SND-021 lists a recording URL in the en pack for every voice", () => {
    const pack = VOICE_PACKS.get("en");
    expect(pack?.size).toBe(VOICE_IDS.length);
    for (const id of VOICE_IDS) {
      expect(pack?.get(id)?.includes(id), id).toBe(true);
      expect(pack?.get(id)?.endsWith(".mp3"), id).toBe(true);
    }
  });

  it("C3-SND-022 ships the en pack only and falls back to it for any other locale", () => {
    expect([...VOICE_PACKS.keys()]).toEqual(["en"]);
    expect(FALLBACK_VOICE_LOCALE).toBe("en");
    for (const id of VOICE_IDS) {
      expect(voiceUrl("cs", id), id).toBe(VOICE_PACKS.get("en")?.get(id));
      expect(voiceUrl("en", id), id).toBe(VOICE_PACKS.get("en")?.get(id));
      expect(voiceUrl("", id), id).toBe(VOICE_PACKS.get("en")?.get(id));
    }
  });

  it("C3-SND-022 prefers the pack of the locale and falls back per prompt", () => {
    const czech: VoicePack = new Map([["voice-press-analyse", "cs/press-analyse.mp3"]]);
    const packs = new Map<string, VoicePack>([
      ["en", new Map([["voice-perform-cpr", "en/perform-cpr.mp3"]])],
      ["cs", czech],
    ]);
    expect(voiceUrl("cs", "voice-press-analyse", packs)).toBe("cs/press-analyse.mp3");
    expect(voiceUrl("cs", "voice-perform-cpr", packs)).toBe("en/perform-cpr.mp3");
    expect(voiceUrl("en", "voice-press-analyse", packs)).toBeUndefined();
  });

  it("C3-SND-021 plays nothing for a prompt without a file: no pack has it", () => {
    expect(voiceUrl("cs", "voice-deliver-shock", new Map())).toBeUndefined();
    expect(voiceUrl("en", "voice-deliver-shock", new Map([["en", new Map()]]))).toBeUndefined();
  });
});
