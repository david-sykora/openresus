import { afterEach, describe, expect, it } from "vitest";
import { createActor } from "xstate";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioCall, FakeClock, RecordingAudioService } from "@openresus/device-sdk";
import { createFakeWallClock } from "@openresus/kernel";
import { FACTORY_SETUP_PROFILE_ID } from "@openresus/protocol";

import { manualProfile } from "../machine/manual-rig.test-support.js";
import { monitorD3Machine } from "../machine/monitor-d3-machine.js";
import { createSoundEngine } from "./sound-engine.js";
import { voiceSettingsOf } from "./voice-settings.js";

import type { MonitorD3Event } from "../machine/events.js";
import type { ManualProfileOptions } from "../machine/manual-rig.test-support.js";
import type { SoundEngine } from "./sound-engine.js";

/** The real sound engine on a recording audio service, driven by the machine. */
interface ToneRig {
  readonly clock: FakeClock;
  readonly audio: RecordingAudioService;
  readonly engine: SoundEngine;
  readonly send: (event: MonitorD3Event) => void;
}

const rigs: ToneRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.engine.stopAll();
  }
});

/** A device in a mode, past the lamp test, whose sounds go through the real engine. */
function start(position: "manual" | "aed", options: ManualProfileOptions = {}): ToneRig {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const setup = manualProfile(options);
  const engine = createSoundEngine({ audio, clock, voice: () => voiceSettingsOf(setup) });
  const actor = createActor(monitorD3Machine, {
    clock,
    input: {
      clock,
      wallClock: createFakeWallClock(clock, 0),
      setupProfileId: FACTORY_SETUP_PROFILE_ID,
      setup,
      sound: engine,
      sendAction: (): void => undefined,
    },
  });
  actor.start();
  actor.send({ type: "modeKnob.turn", position });
  clock.advanceBy(4000);
  audio.clearCalls();
  const rig = {
    clock,
    audio,
    engine,
    send: (event: MonitorD3Event): void => {
      actor.send(event);
    },
  };
  rigs.push(rig);
  return rig;
}

/** The tones played and stopped as `play <id> <gain>` and `stop <id>`. */
function heard(calls: readonly AudioCall[]): readonly string[] {
  return calls
    .flatMap((call) => {
      if (call.type === "playTone") {
        return [`play ${call.definition.id} ${(call.definition.gain ?? 1).toFixed(3)}`];
      }
      return call.type === "stopTone" ? [`stop ${call.id}`] : [];
    })
    .filter((line) => !line.includes("tone-key"));
}

/** A key press and release. */
function tap(rig: ToneRig, key: "charge" | "shock" | "energyUp"): void {
  rig.send({ type: `press.${key}` });
  rig.send({ type: `release.${key}` });
}

describe("MonitorD3 charge tones and the metronome through the sound engine", () => {
  it.each([
    ["high", 1.0],
    ["med", 0.6],
    ["low", 0.3],
  ] as const)(
    "D3-SET-454 D3-SND-018 D3-SND-019 tone-charging and tone-charge-done play at the charge-tone volume %s",
    (volume, factor) => {
      const rig = start("manual", { manual: { chargeToneVolume: volume } });
      tap(rig, "charge");
      rig.clock.advanceBy(2900);
      expect(heard(rig.audio.calls)).toEqual([
        `play tone-charging ${factor.toFixed(3)}`,
        "stop tone-charging",
        `play tone-charge-done ${(0.49 * factor).toFixed(3)}`,
      ]);
    },
  );

  it("D3-SND-006 D3-MAN-030 tone-charging sweeps for the charge time of the energy: 2900 ms at 200 J, 1240 ms at 100 J, 5200 ms at 360 J", () => {
    for (const [energy, ms] of [
      [200, 2900],
      [100, 1240],
      [360, 5200],
    ] as const) {
      const rig = start("manual", { manual: { defaultEnergyAdu: energy === 100 ? 100 : energy } });
      tap(rig, "charge");
      const call = rig.audio.calls.find(
        (entry) => entry.type === "playTone" && entry.definition.id === "tone-charging",
      );
      const segment = call?.type === "playTone" ? call.definition.segments[0] : undefined;
      expect(segment).toMatchObject({ type: "tone", durationMs: ms });
    }
  });

  it("D3-SND-006 an early end stops tone-charging at once: an energy step while charging", () => {
    const rig = start("manual");
    tap(rig, "charge");
    rig.clock.advanceBy(1000);
    tap(rig, "energyUp");
    expect(heard(rig.audio.calls).filter((line) => line.startsWith("stop"))).toEqual([
      "stop tone-charging",
    ]);
  });

  it("D3-SND-007 D3-SND-008 tone-charge-done repeats from charge done until the charge ends; the shock stops it and plays no tone of its own", () => {
    const rig = start("manual");
    tap(rig, "charge");
    rig.clock.advanceBy(2900);
    rig.audio.clearCalls();
    rig.clock.advanceBy(10_000);
    expect(rig.audio.calls).toEqual([]);
    tap(rig, "shock");
    expect(heard(rig.audio.calls)).toEqual(["stop tone-charge-done"]);
  });

  it("D3-SND-019 D3-CPR-007 the metronome beat plays at the voice volume of the AED mode, not at the key or charge-tone volume", () => {
    const rig = start("aed", { aed: { voiceVolume: "low" }, manual: { chargeToneVolume: "high" } });
    rig.send({ type: "metronome.start" });
    const [beat] = heard(rig.audio.calls);
    expect(beat).toBe(`play tone-metronome ${(0.61 * 0.3).toFixed(3)}`);
  });

  it("D3-SND-017 D3-CPR-001 the metronome beat is sent only while the AED voice prompts are on", () => {
    const rig = start("aed", { aed: { voicePrompts: false } });
    rig.send({ type: "metronome.start" });
    expect(rig.audio.calls).toEqual([]);
  });

  it("D3-CPR-005 voice-ventilate is planned silent: it sends nothing to the audio service", () => {
    const rig = start("aed");
    rig.send({ type: "metronome.start" });
    rig.clock.advanceBy(29 * 545);
    expect(heard(rig.audio.calls).every((line) => line.includes("tone-metronome"))).toBe(true);
    expect(rig.engine.voiceQueue().playing?.id).toBe("voice-ventilate");
  });

  it("D3-CPR-009 the stop drops the queued voice-ventilate and no beat follows", () => {
    const rig = start("aed");
    rig.send({ type: "metronome.start" });
    rig.clock.advanceBy(29 * 545);
    rig.send({ type: "metronome.stop" });
    rig.audio.clearCalls();
    rig.clock.advanceBy(20_000);
    expect(rig.audio.calls).toEqual([]);
  });
});
