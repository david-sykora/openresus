import { afterEach, describe, expect, it } from "vitest";
import { createActor } from "xstate";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioCall, FakeClock, RecordingAudioService } from "@openresus/device-sdk";
import { createFakeWallClock } from "@openresus/kernel";
import { FACTORY_SETUP_PROFILE_ID, monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { monitorD3Machine } from "../machine/monitor-d3-machine.js";
import { createSoundEngine } from "./sound-engine.js";

import type { MonitorD3Event } from "../machine/events.js";
import type { SoundEngine } from "./sound-engine.js";

/** The machine with the sound engine behind its port, on a fake clock and a recording audio service. */
interface Wired {
  readonly clock: FakeClock;
  readonly audio: RecordingAudioService;
  readonly engine: SoundEngine;
  readonly send: (event: MonitorD3Event) => void;
}

/** What a started actor offers the cleanup. */
interface Stoppable {
  readonly stop: () => void;
}

const actors: Stoppable[] = [];

afterEach(() => {
  for (const actor of actors.splice(0)) {
    actor.stop();
  }
});

/** Starts the device on mains with the factory profile, or with another profile. */
function wire(setup: MonitorD3SetupProfile = monitorD3FactoryProfile): Wired {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const engine = createSoundEngine({ audio, clock });
  const actor = createActor(monitorD3Machine, {
    clock,
    input: {
      clock,
      wallClock: createFakeWallClock(clock, 0),
      setupProfileId: FACTORY_SETUP_PROFILE_ID,
      setup: { ...setup, simulation: { ...setup.simulation, mains: true } },
      sendAction: (): void => undefined,
      sound: engine,
    },
  });
  actor.start();
  actors.push(actor);
  return {
    clock,
    audio,
    engine,
    send: (event): void => {
      actor.send(event);
    },
  };
}

/** The calls of one kind as text. */
function summary(calls: readonly AudioCall[]): readonly string[] {
  return calls.map((call) => {
    switch (call.type) {
      case "playTone":
        return `${String(call.atMs)} play ${call.definition.id} ${String(call.definition.gain)}`;
      case "stopTone":
        return `${String(call.atMs)} stop ${call.id}`;
      case "unlock":
      case "playSample":
      case "stopSample":
      case "setVolume":
        return `${String(call.atMs)} ${call.type}`;
    }
  });
}

describe("MonitorD3 machine on the sound engine", () => {
  it("D3-SND-005 plays tone-startup once when the main screen appears, at the alarm volume of the profile, and no sound before it", () => {
    const { audio, clock, send } = wire();
    send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(1999);
    expect(audio.calls).toEqual([]);
    clock.advanceBy(1);
    expect(summary(audio.calls)).toEqual([`2000 play tone-startup ${String(0.36 * 0.2)}`]);
    clock.advanceBy(10_000);
    expect(audio.calls).toHaveLength(1);
  });

  it("D3-SND-005 D3-SND-019 tone-startup plays at the alarm volume of the profile in force: 10 gives the own gain of the tone", () => {
    const loud = {
      ...monitorD3FactoryProfile,
      alarms: { ...monitorD3FactoryProfile.alarms, volume: 10 },
    };
    const { audio, clock, send } = wire(loud);
    send({ type: "modeKnob.turn", position: "aed" });
    clock.advanceBy(2000);
    expect(summary(audio.calls)).toEqual(["2000 play tone-startup 0.36"]);
  });

  it("D3-SND-022 the end of the switch-off delay stops every tone and voice slot at once", () => {
    const { audio, clock, engine, send } = wire();
    send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(3000);
    engine.play("tone-charge-done", "med");
    audio.clearCalls();
    send({ type: "modeKnob.turn", position: "off" });
    clock.advanceBy(9000);
    engine.speak({ id: "voice-analyzing", trigger: "aed" });
    engine.speak({ id: "voice-no-shock", trigger: "aed" });
    clock.advanceBy(999);
    expect(audio.calls).toEqual([]);
    expect(engine.voiceQueue().playing).toBeDefined();
    clock.advanceBy(1);
    const stopped = audio.calls.flatMap((call) => (call.type === "stopTone" ? [call.id] : []));
    expect(stopped).toContain("tone-charge-done");
    expect(audio.calls.every((call) => call.atMs === 13_000)).toBe(true);
    expect(engine.voiceQueue()).toEqual({ playing: undefined, waiting: [] });
  });

  it("D3-SND-022 a loss of all power stops every tone and voice slot at once", () => {
    const { audio, clock, engine, send } = wire();
    send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(3000);
    engine.play("tone-charge-done", "med");
    engine.speak({ id: "voice-analyzing", trigger: "aed" });
    audio.clearCalls();
    send({ type: "server.setMains", on: false, source: "instructor" });
    send({ type: "server.setBattery", level: "absent", source: "instructor" });
    expect(
      audio.calls.some((call) => call.type === "stopTone" && call.id === "tone-charge-done"),
    ).toBe(true);
    expect(engine.voiceQueue()).toEqual({ playing: undefined, waiting: [] });
  });

  it("D3-SND-022 after a switch-off the device is silent until tone-startup of the next switch-on", () => {
    const { audio, clock, send } = wire();
    send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(13_000);
    send({ type: "modeKnob.turn", position: "off" });
    clock.advanceBy(30_000);
    audio.clearCalls();
    send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(1999);
    expect(audio.calls).toEqual([]);
    clock.advanceBy(1);
    expect(
      audio.calls.map((call) => (call.type === "playTone" ? call.definition.id : "?")),
    ).toEqual(["tone-startup"]);
  });
});
