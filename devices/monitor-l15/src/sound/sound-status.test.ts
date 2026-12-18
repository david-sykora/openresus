import { describe, expect, it } from "vitest";

import { createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioCall, PlaySampleCall, PlayToneCall } from "@openresus/device-sdk";
import { createFakeClock } from "@openresus/kernel";

import { VOICE_IDS } from "../machine/effects.js";
import { createSoundPlayer } from "./sound-player.js";
import { SOUND_STATUS, statusOfSound } from "./sound-status.js";
import { VOICE_PACKS, voiceUrl } from "./voice-files.js";

import type { ToneId, VoiceId } from "../machine/effects.js";
import type { SoundId, SoundStatus } from "./sound-status.js";
import type { ToneVolumes } from "./tones.js";

const MANIFEST = import.meta.glob<string>("../../../../docs/sounds.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

const FULL: ToneVolumes = { alarm: 10, qrs: 10, spo2: 10 };

interface ManifestRow {
  readonly id: string;
  readonly kind: string;
  readonly status: string;
}

/** The text of one `## <heading>` section of `docs/sounds.md` up to the next `## ` heading. */
function sectionOf(heading: string): string {
  const text = Object.values(MANIFEST).join("");
  const start = text.indexOf(`\n## ${heading}\n`);
  expect(start, `section ${heading}`).toBeGreaterThanOrEqual(0);
  const next = text.indexOf("\n## ", start + 1);
  return text.slice(start, next < 0 ? undefined : next);
}

/** The rows of the first table under the sub-heading `### <sub>` of a section. */
function rowsUnder(section: string, sub: string, statusCell: number): readonly ManifestRow[] {
  const start = section.indexOf(`### ${sub}`);
  expect(start, `sub-section ${sub}`).toBeGreaterThanOrEqual(0);
  const next = section.indexOf("\n### ", start + 1);
  const body = section.slice(start, next < 0 ? undefined : next);
  return body.split("\n").flatMap((line) => {
    const cells = line.split("|").map((cell) => cell.trim());
    const id = /^`([a-z0-9-]+)`$/u.exec(cells[1] ?? "")?.[1];
    const status = /^`([a-z]+)`$/u.exec(cells.at(statusCell) ?? "")?.[1];
    return id === undefined || status === undefined ? [] : [{ id, kind: cells[2] ?? "", status }];
  });
}

function manifestRows(): readonly ManifestRow[] {
  return rowsUnder(sectionOf("MonitorL15"), "Sounds in the code", 5);
}

const SOUND_IDS: ReadonlySet<string> = new Set(Object.keys(SOUND_STATUS));

function isSoundId(id: string): id is SoundId {
  return SOUND_IDS.has(id);
}

function isVoiceId(id: string): id is VoiceId {
  return VOICE_IDS.some((voice) => voice === id);
}

function allSoundIds(): readonly SoundId[] {
  return Object.keys(SOUND_STATUS).filter(isSoundId);
}

function isToneId(id: SoundId): id is ToneId {
  return !isVoiceId(id);
}

function toneIds(): readonly ToneId[] {
  return allSoundIds().filter(isToneId);
}

function voiceIds(): readonly VoiceId[] {
  return [...VOICE_IDS];
}

interface Played {
  readonly calls: readonly AudioCall[];
  readonly tones: readonly string[];
  readonly samples: readonly string[];
}

/** Plays one sound through a player with the given statuses on a fresh fake clock and reports what reached the audio service. */
function playOne(id: SoundId, status?: (id: SoundId) => SoundStatus): Played {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const player = createSoundPlayer({
    audio,
    clock,
    locale: () => "en",
    volumes: () => FULL,
    ...(status === undefined ? {} : { status }),
  });
  if (isVoiceId(id)) {
    player.handle({ type: "playVoice", id });
  } else {
    player.handle({ type: "playTone", id, value: 97 });
  }
  clock.advanceBy(5000);
  const tones = audio.calls
    .filter((call): call is PlayToneCall => call.type === "playTone")
    .map((call) => call.definition.id);
  const samples = audio.calls
    .filter((call): call is PlaySampleCall => call.type === "playSample")
    .map((call) => call.url);
  return { calls: audio.calls, tones, samples };
}

function allVerified(): SoundStatus {
  return "verified";
}

describe("L15-SND-012 manifest of MonitorL15", () => {
  it("L15-SND-012 lists every sound of the code in docs/sounds.md with the status of the typed table", () => {
    const rows = manifestRows();
    const fromDoc = Object.fromEntries(rows.map((row) => [row.id, row.status]));
    expect(rows).toHaveLength(Object.keys(SOUND_STATUS).length);
    expect(fromDoc).toEqual(SOUND_STATUS);
  });

  it("L15-SND-012 gives every voice and tone of the code a row of the right kind", () => {
    const rows = manifestRows();
    for (const row of rows) {
      expect(row.kind, row.id).toBe(row.id.startsWith("voice-") ? "voice" : "tone");
    }
    expect(rows.filter((row) => row.kind === "voice").map((row) => row.id)).toEqual(voiceIds());
    for (const id of VOICE_PACKS.get("en")?.keys() ?? []) {
      expect(statusOfSound(id), id).toBeDefined();
    }
  });

  it("L15-SND-012 lists in Recordings to deliver exactly the sounds that are not verified", () => {
    const delivered = rowsUnder(sectionOf("Recordings to deliver"), "MonitorL15", 2).map(
      (row) => row.id,
    );
    const muted = allSoundIds().filter((id) => statusOfSound(id) !== "verified");
    expect([...delivered].sort()).toEqual([...muted].sort());
  });

  it("L15-SND-012 holds the statuses: every voice prompt verified, tone-spo2-pulse unsure", () => {
    expect(voiceIds().filter((id) => statusOfSound(id) === "verified")).toEqual(voiceIds());
    expect(toneIds().filter((id) => statusOfSound(id) !== "verified")).toEqual(["tone-spo2-pulse"]);
    expect(statusOfSound("tone-metronome-tock")).toBe("verified");
    expect(statusOfSound("voice-start-cpr")).toBe("verified");
  });
});

describe("L15-SND-012 muting of MonitorL15", () => {
  it("L15-SND-012 sends no sample for a voice prompt that is not verified and no tone for an unsure tone", () => {
    for (const id of allSoundIds()) {
      const played = playOne(id);
      const heard = played.tones.some((tone) => tone === id) || played.samples.length > 0;
      expect(heard, id).toBe(statusOfSound(id) === "verified");
    }
  });

  it("L15-SND-012 never lets a sound that is not verified reach the audio service", () => {
    const verified = new Set<string>(
      allSoundIds().filter((id) => statusOfSound(id) === "verified"),
    );
    for (const id of allSoundIds()) {
      const played = playOne(id);
      for (const tone of played.tones) {
        expect(verified.has(tone), `${id} played tone ${tone}`).toBe(true);
      }
      const recordings = voiceIds()
        .filter((voice) => statusOfSound(voice) !== "verified")
        .map((voice) => voiceUrl("en", voice));
      for (const url of played.samples) {
        expect(recordings.includes(url), `${id} played ${url}`).toBe(false);
      }
    }
  });

  it("L15-SND-012 plays the recording of a verified voice prompt after the alert tone", () => {
    const played = playOne("voice-shock-advised");
    expect(played.tones).toEqual(["tone-alert"]);
    expect(played.samples).toEqual([voiceUrl("en", "voice-shock-advised")]);
  });

  it("L15-SND-012 OQ-375 keeps the alert tone of a prompt whose status is placeholder and loads no recording", () => {
    const played = playOne("voice-start-cpr", (id) =>
      id === "voice-start-cpr" ? "placeholder" : "verified",
    );
    expect(played.tones).toEqual(["tone-alert"]);
    expect(played.samples).toEqual([]);
  });

  it("L15-SND-012 keeps the timing of the other calls when a prompt is muted", () => {
    const timeline = (status?: (id: SoundId) => SoundStatus): readonly string[] => {
      const clock = createFakeClock(0);
      const audio = createRecordingAudioService(clock);
      const player = createSoundPlayer({
        audio,
        clock,
        locale: () => "en",
        volumes: () => FULL,
        ...(status === undefined ? {} : { status }),
      });
      player.handle({ type: "playVoice", id: "voice-start-cpr" });
      clock.advanceBy(200);
      player.handle({ type: "playVoice", id: "voice-ventilate" });
      clock.advanceBy(2000);
      player.handle({ type: "stopVoice" });
      return audio.calls
        .filter((call) => call.type !== "playSample")
        .map((call) => `${call.type}@${String(call.atMs)}`);
    };
    expect(timeline()).toEqual(timeline(allVerified));
  });

  it("L15-SND-012 keeps a muted prompt in its slot: a verified prompt that follows cancels its wait", () => {
    const clock = createFakeClock(0);
    const audio = createRecordingAudioService(clock);
    const player = createSoundPlayer({ audio, clock, locale: () => "en", volumes: () => FULL });
    player.handle({ type: "playVoice", id: "voice-start-cpr" });
    clock.advanceBy(100);
    player.handle({ type: "playVoice", id: "voice-shock-advised" });
    clock.advanceBy(1000);
    const samples = audio.calls.filter((call) => call.type === "playSample");
    expect(samples).toHaveLength(1);
    expect(samples[0]?.atMs).toBe(100 + 440);
  });

  it("L15-SND-012 plays an unsure tone nowhere and a verified tone as usual", () => {
    expect(playOne("tone-spo2-pulse").calls).toEqual([]);
    expect(playOne("tone-power-on").tones).toEqual(["tone-power-on"]);
    expect(playOne("tone-metronome-tock").samples).toHaveLength(1);
  });

  it("L15-SND-012 follows the status function it is given", () => {
    const allMuted = (): SoundStatus => "placeholder";
    const soundsOf = (played: Played): readonly string[] =>
      played.calls
        .filter((call) => call.type === "playTone" || call.type === "playSample")
        .map((call) => call.type);
    expect(soundsOf(playOne("tone-power-on", allMuted))).toEqual([]);
    expect(soundsOf(playOne("voice-shock-advised", allMuted))).toEqual([]);
  });
});
