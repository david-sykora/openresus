import { describe, expect, it } from "vitest";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioCall } from "@openresus/device-sdk";

import { SOUND_STATUS, statusOfSound } from "./sound-status.js";
import { createSoundEngine } from "./tone-engine.js";
import { TONE_IDS } from "./tone-table.js";
import { VOICE_IDS, VOICE_PACKS } from "./voice-files.js";

import type { SoundId, SoundStatus } from "./sound-status.js";
import type { ToneId } from "./tone-table.js";
import type { VoiceId } from "./voice-files.js";

const MANIFEST = import.meta.glob<string>("../../../../docs/sounds.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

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

/** The rows of the tables under the sub-heading `### <sub>` of a section; the status is in cell `statusCell`. */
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

const SOUND_IDS: ReadonlySet<string> = new Set(Object.keys(SOUND_STATUS));

function isSoundId(id: string): id is SoundId {
  return SOUND_IDS.has(id);
}

function allSoundIds(): readonly SoundId[] {
  return Object.keys(SOUND_STATUS).filter(isSoundId);
}

function isVoiceId(id: SoundId): id is VoiceId {
  return VOICE_IDS.some((voice) => voice === id);
}

function allVerified(): SoundStatus {
  return "verified";
}

/** Plays one sound through the engine with the given statuses and returns what reached the audio service. */
function playOne(id: SoundId, status?: (id: SoundId) => SoundStatus): readonly AudioCall[] {
  const audio = createRecordingAudioService(createFakeClock(0));
  const engine = createSoundEngine({
    audio,
    locale: () => "en",
    ...(status === undefined ? {} : { status }),
  });
  if (isVoiceId(id)) {
    engine.handle({ type: "playVoice", id, gain: 1 });
  } else {
    engine.handle({ type: "playTone", id, gain: 1 });
  }
  return audio.calls;
}

describe("FD-01 manifest of MonitorC3", () => {
  it("FD-01 lists every sound of the code in docs/sounds.md with the status of the typed table", () => {
    const rows = rowsUnder(sectionOf("MonitorC3"), "Sounds in the code", 5);
    expect(rows).toHaveLength(Object.keys(SOUND_STATUS).length);
    expect(Object.fromEntries(rows.map((row) => [row.id, row.status]))).toEqual(SOUND_STATUS);
    for (const row of rows) {
      expect(row.kind, row.id).toBe(row.id.startsWith("voice-") ? "voice" : "tone");
    }
    expect(rows.filter((row) => row.kind === "voice").map((row) => row.id)).toEqual([...VOICE_IDS]);
    expect(rows.filter((row) => row.kind === "tone").map((row) => row.id)).toEqual([...TONE_IDS]);
  });

  it("FD-01 lists the deferred and unused tones without an id in the code, marked not played", () => {
    const rows = rowsUnder(sectionOf("MonitorC3"), "Deferred and unused", 5);
    expect(rows.map((row) => row.id)).toEqual([
      "tone-key",
      "tone-alarm-high",
      "tone-alarm-medium",
      "tone-alarm-low",
      "tone-reminder",
    ]);
    for (const row of rows) {
      expect(isSoundId(row.id), row.id).toBe(false);
      expect(row.status, row.id).toBe("verified");
    }
    expect(sectionOf("MonitorC3")).toContain("not played (deferred)");
  });

  it("FD-01 lists in Recordings to deliver exactly the sounds that are not verified", () => {
    const delivered = rowsUnder(sectionOf("Recordings to deliver"), "MonitorC3", 2).map(
      (row) => row.id,
    );
    const muted = allSoundIds().filter((id) => statusOfSound(id) !== "verified");
    expect([...delivered].sort()).toEqual([...muted].sort());
  });

  it("FD-01 holds the statuses: every voice prompt verified, tone-startup unsure", () => {
    expect(VOICE_IDS.map((id) => statusOfSound(id))).toEqual(VOICE_IDS.map(() => "verified"));
    expect(TONE_IDS.filter((id) => statusOfSound(id) !== "verified")).toEqual(["tone-startup"]);
    expect(statusOfSound("tone-startup")).toBe("unsure");
    expect(statusOfSound("tone-ready")).toBe("verified");
  });
});

describe("FD-02 muting of MonitorC3", () => {
  it("C3-SND-024 sends nothing to the audio service for a sound that is not verified", () => {
    for (const id of allSoundIds()) {
      const heard = playOne(id).some(
        (call) => call.type === "playTone" || call.type === "playSample",
      );
      const hasRecording = !isVoiceId(id) || VOICE_PACKS.get("en")?.has(id) === true;
      expect(heard, id).toBe(statusOfSound(id) === "verified" && hasRecording);
    }
  });

  it("C3-SND-024 plays the verified tones at the gain of the machine", () => {
    const toneIds: readonly ToneId[] = TONE_IDS.filter((id) => statusOfSound(id) === "verified");
    expect(toneIds).toHaveLength(TONE_IDS.length - 1);
    for (const id of toneIds) {
      expect(
        playOne(id).map((call) => call.type),
        id,
      ).toEqual(["playTone"]);
    }
  });

  it("C3-SND-024 still stops a muted tone and a muted prompt without error", () => {
    const audio = createRecordingAudioService(createFakeClock(0));
    const engine = createSoundEngine({ audio, locale: () => "en" });
    engine.handle({ type: "stopTone", id: "tone-startup" });
    engine.handle({ type: "stopVoice", id: "voice-perform-cpr" });
    expect(audio.calls.map((call) => call.type)).toEqual(["stopTone", "stopSample"]);
  });

  it("FD-02 follows the status function it is given", () => {
    expect(playOne("voice-press-analyse", allVerified).map((call) => call.type)).toEqual([
      "playSample",
    ]);
    expect(playOne("tone-startup", allVerified).map((call) => call.type)).toEqual(["playTone"]);
    expect(playOne("tone-ready", () => "placeholder")).toEqual([]);
  });
});
