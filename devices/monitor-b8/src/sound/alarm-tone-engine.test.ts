import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioCall, FakeClock, RecordingAudioService } from "@openresus/device-sdk";

import { LOW_TONE_REPEAT_MS, continuousToneOf } from "./alarm-tone-engine.js";
import { createSoundEngine } from "./tone-engine.js";

import type { AlarmToneRequest } from "./alarm-tone-request.js";
import type { SoundEngine } from "./tone-engine.js";

/** The request while no alarm sounds. */
const QUIET: AlarmToneRequest = {
  highest: undefined,
  paused: false,
  lowOnsets: 0,
  lowToneRepeat: "once",
  reminderTriggers: 0,
  volumeHighMedium: 10,
  volumeLow: 5,
  reminderVolume: 10,
};

interface Rig {
  readonly clock: FakeClock;
  readonly audio: RecordingAudioService;
  readonly engine: SoundEngine;
}

const rigs: Rig[] = [];

/** An engine that plays every tone, so the reminder tone is heard in the test too. */
function start(): Rig {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const engine = createSoundEngine({ audio, clock, status: () => "verified" });
  const entry = { clock, audio, engine };
  rigs.push(entry);
  return entry;
}

afterEach(() => {
  for (const entry of rigs.splice(0)) {
    entry.engine.stopAll();
  }
});

/** What the audio service heard, as `time play|stop id gain`. */
function heard(calls: readonly AudioCall[]): readonly string[] {
  return calls.flatMap((call) => {
    switch (call.type) {
      case "playTone":
        return [`${String(call.atMs)} play ${call.definition.id} ${String(call.definition.gain)}`];
      case "stopTone":
        return [`${String(call.atMs)} stop ${call.id}`];
      case "playSample":
      case "stopSample":
      case "setVolume":
      case "unlock":
        return [];
    }
  });
}

describe("MonitorB8 alarm tones", () => {
  it("B8-SND-005 B8-SND-020 a high priority plays tone-alarm-high continuously at alarms.volumeHighMedium, a medium one tone-alarm-medium", () => {
    const high = start();
    high.engine.setAlarmTones({ ...QUIET, highest: "high", volumeHighMedium: 7 });
    expect(heard(high.audio.calls)).toEqual(["0 play tone-alarm-high 0.7"]);
    const medium = start();
    medium.engine.setAlarmTones({ ...QUIET, highest: "medium", volumeHighMedium: 3 });
    expect(heard(medium.audio.calls)).toEqual(["0 play tone-alarm-medium 0.3"]);
    expect(continuousToneOf({ ...QUIET, highest: "low" })).toBeUndefined();
    expect(continuousToneOf(QUIET)).toBeUndefined();
  });

  it("B8-SND-004 B8-SND-005 OQ-1365 a change of the highest priority stops the old tone and starts the new one at its pass start; the same priority staying does not restart", () => {
    const { audio, engine, clock } = start();
    engine.setAlarmTones({ ...QUIET, highest: "medium" });
    clock.advanceBy(1000);
    engine.setAlarmTones({ ...QUIET, highest: "medium" });
    engine.setAlarmTones({ ...QUIET, highest: "medium", lowOnsets: 2 });
    expect(heard(audio.calls)).toEqual(["0 play tone-alarm-medium 1"]);
    engine.setAlarmTones({ ...QUIET, highest: "high" });
    expect(heard(audio.calls)).toEqual([
      "0 play tone-alarm-medium 1",
      "1000 stop tone-alarm-medium",
      "1000 play tone-alarm-high 1",
    ]);
  });

  it("B8-SND-007 when the highest ends and a lower medium stays, its tone starts at its pass start; a remaining low does not replay", () => {
    const { audio, engine, clock } = start();
    engine.setAlarmTones({ ...QUIET, highest: "high" });
    clock.advanceBy(500);
    engine.setAlarmTones({ ...QUIET, highest: "medium" });
    expect(heard(audio.calls).slice(1)).toEqual([
      "500 stop tone-alarm-high",
      "500 play tone-alarm-medium 1",
    ]);
    audio.clearCalls();
    engine.setAlarmTones({ ...QUIET, highest: "low", lowOnsets: 0 });
    expect(heard(audio.calls)).toEqual(["500 stop tone-alarm-medium"]);
  });

  it("B8-SND-006 OQ-1343 a low-priority onset plays one pass of tone-alarm-low at alarms.volumeLow and nothing repeats it with once", () => {
    const { audio, engine, clock } = start();
    engine.setAlarmTones({ ...QUIET, highest: "low", lowOnsets: 1, volumeLow: 4 });
    expect(heard(audio.calls)).toEqual(["0 play tone-alarm-low 0.4"]);
    clock.advanceBy(LOW_TONE_REPEAT_MS * 4);
    engine.setAlarmTones({ ...QUIET, highest: "low", lowOnsets: 1, volumeLow: 4 });
    expect(heard(audio.calls)).toHaveLength(1);
  });

  it("B8-SND-006 OQ-1422 with every25s the low tone repeats every 25 s from its pass start while low stays the highest, tested at 24.999 s and 25 s", () => {
    const { audio, engine, clock } = start();
    const request: AlarmToneRequest = {
      ...QUIET,
      highest: "low",
      lowOnsets: 1,
      lowToneRepeat: "every25s",
    };
    engine.setAlarmTones(request);
    clock.advanceBy(LOW_TONE_REPEAT_MS - 1);
    expect(heard(audio.calls)).toEqual(["0 play tone-alarm-low 0.5"]);
    clock.advanceBy(1);
    expect(heard(audio.calls)).toEqual([
      "0 play tone-alarm-low 0.5",
      "25000 play tone-alarm-low 0.5",
    ]);
    clock.advanceBy(LOW_TONE_REPEAT_MS);
    expect(heard(audio.calls)).toHaveLength(3);
  });

  it("B8-SND-006 OQ-1422 the repeat stops when the low priority is no longer the highest and is not resumed after the interruption", () => {
    const { audio, engine, clock } = start();
    const low: AlarmToneRequest = {
      ...QUIET,
      highest: "low",
      lowOnsets: 1,
      lowToneRepeat: "every25s",
    };
    engine.setAlarmTones(low);
    clock.advanceBy(10_000);
    engine.setAlarmTones({ ...low, highest: "high" });
    clock.advanceBy(10_000);
    engine.setAlarmTones(low);
    clock.advanceBy(100_000);
    expect(heard(audio.calls).filter((line) => line.includes("tone-alarm-low"))).toEqual([
      "0 play tone-alarm-low 0.5",
    ]);
  });

  it("B8-SND-006 a low onset while a higher tone sounds plays nothing, and a low onset restarts the repeat from its own pass", () => {
    const { audio, engine, clock } = start();
    engine.setAlarmTones({ ...QUIET, highest: "high", lowOnsets: 1 });
    expect(heard(audio.calls)).toEqual(["0 play tone-alarm-high 1"]);
    engine.setAlarmTones({ ...QUIET, highest: "low", lowOnsets: 1, lowToneRepeat: "every25s" });
    clock.advanceBy(10_000);
    engine.setAlarmTones({ ...QUIET, highest: "low", lowOnsets: 2, lowToneRepeat: "every25s" });
    clock.advanceBy(24_999);
    expect(heard(audio.calls).filter((line) => line.includes("play tone-alarm-low"))).toEqual([
      "10000 play tone-alarm-low 0.5",
    ]);
    clock.advanceBy(1);
    expect(heard(audio.calls).filter((line) => line.includes("play tone-alarm-low"))).toHaveLength(
      2,
    );
  });

  it("B8-SND-006 changing alarms.lowToneRepeat to once stops a running repeat", () => {
    const { audio, engine, clock } = start();
    const low: AlarmToneRequest = {
      ...QUIET,
      highest: "low",
      lowOnsets: 1,
      lowToneRepeat: "every25s",
    };
    engine.setAlarmTones(low);
    engine.setAlarmTones({ ...low, lowToneRepeat: "once" });
    clock.advanceBy(100_000);
    expect(heard(audio.calls)).toHaveLength(1);
  });

  it("B8-SND-008 a pause stops the alarm tone at once, no alarm tone starts while it lasts and the onsets during it play nothing", () => {
    const { audio, engine, clock } = start();
    engine.setAlarmTones({ ...QUIET, highest: "high" });
    clock.advanceBy(300);
    engine.setAlarmTones({ ...QUIET, highest: "high", paused: true });
    engine.setAlarmTones({ ...QUIET, highest: "medium", paused: true });
    engine.setAlarmTones({ ...QUIET, highest: "low", paused: true, lowOnsets: 1 });
    expect(heard(audio.calls)).toEqual(["0 play tone-alarm-high 1", "300 stop tone-alarm-high"]);
    engine.setAlarmTones({ ...QUIET, highest: "low", lowOnsets: 1 });
    expect(heard(audio.calls)).toHaveLength(2);
  });

  it("B8-SND-008 the pause does not touch the beat, pulse, NIBP and touch tones", () => {
    const { audio, engine } = start();
    engine.setAlarmTones({ ...QUIET, highest: "high", paused: true });
    engine.playBeat({ volume: 5, spo2: 90, variablePitch: false });
    engine.playPulse(5, 90);
    engine.playNibpDone(5);
    engine.handle({ type: "playTone", id: "tone-touch", gain: 1 });
    expect(heard(audio.calls).map((line) => line.split(" ")[2])).toEqual([
      "tone-beat",
      "tone-pulse",
      "tone-nibp-done",
      "tone-touch",
    ]);
  });

  it("B8-SND-009 B8-SND-020 B8-SET-303 every reminder trigger plays one pass of tone-alarm-reminder at sounds.reminderVolume, also during a pause", () => {
    const { audio, engine } = start();
    engine.setAlarmTones({ ...QUIET, reminderTriggers: 1, reminderVolume: 6, paused: true });
    engine.setAlarmTones({ ...QUIET, reminderTriggers: 1, reminderVolume: 6 });
    engine.setAlarmTones({ ...QUIET, reminderTriggers: 2, reminderVolume: 2 });
    expect(heard(audio.calls)).toEqual([
      "0 play tone-alarm-reminder 0.6",
      "0 play tone-alarm-reminder 0.2",
    ]);
  });

  it("B8-SND-004 B8-SND-018 stopAll forgets the alarm tones: the same request starts the tone again, and a running repeat is gone", () => {
    const { audio, engine, clock } = start();
    const low: AlarmToneRequest = {
      ...QUIET,
      highest: "low",
      lowOnsets: 1,
      lowToneRepeat: "every25s",
    };
    engine.setAlarmTones({ ...QUIET, highest: "high" });
    engine.setAlarmTones(low);
    engine.stopAll();
    audio.clearCalls();
    clock.advanceBy(100_000);
    expect(heard(audio.calls)).toEqual([]);
    engine.setAlarmTones({ ...QUIET, highest: "high" });
    expect(heard(audio.calls)).toEqual(["100000 play tone-alarm-high 1"]);
  });

  it("B8-SND-005 B8-SND-020 OQ-1423 a running continuous tone keeps the gain it started with when the volume changes; the new volume counts when a tone starts", () => {
    const { audio, engine, clock } = start();
    engine.setAlarmTones({ ...QUIET, highest: "high", volumeHighMedium: 4 });
    clock.advanceBy(500);
    engine.setAlarmTones({ ...QUIET, highest: "high", volumeHighMedium: 9 });
    expect(heard(audio.calls)).toEqual(["0 play tone-alarm-high 0.4"]);
    engine.setAlarmTones({ ...QUIET, highest: "medium", volumeHighMedium: 9 });
    expect(heard(audio.calls).slice(1)).toEqual([
      "500 stop tone-alarm-high",
      "500 play tone-alarm-medium 0.9",
    ]);
  });
});
