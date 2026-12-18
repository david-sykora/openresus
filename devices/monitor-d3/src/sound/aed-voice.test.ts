import { afterEach, describe, expect, it } from "vitest";
import { createActor } from "xstate";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import type { FakeClock, RecordingAudioService } from "@openresus/device-sdk";
import { createFakeWallClock } from "@openresus/kernel";
import { FACTORY_SETUP_PROFILE_ID, monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { monitorD3Machine } from "../machine/monitor-d3-machine.js";
import { cabledPatient, VENTRICULAR_FIBRILLATION } from "../monitoring/patient.test-support.js";
import { createSoundEngine } from "./sound-engine.js";
import { SILENT_SOUND_PORT } from "./sound-port.js";
import { TONES } from "./tone-table.js";
import { voiceSeamsOf } from "./voice-seams.js";

import type { MonitorD3Event } from "../machine/events.js";
import type { MachineSnapshot } from "../machine/selectors.js";
import type { SoundEngine } from "./sound-engine.js";
import type { SoundPort } from "./sound-port.js";

/** The machine on the sound engine with the voice seams of the runtime, on a fake clock. */
interface Wired {
  readonly clock: FakeClock;
  readonly audio: RecordingAudioService;
  readonly engine: SoundEngine;
  readonly send: (event: MonitorD3Event) => void;
  readonly snapshot: () => MachineSnapshot;
}

/** What a started actor offers the cleanup. */
interface Stoppable {
  readonly stop: () => void;
}

/** The actor of the machine, once started. */
interface ActorHolder {
  actor?: ReturnType<typeof createActor<typeof monitorD3Machine>>;
}

const actors: Stoppable[] = [];

afterEach(() => {
  for (const actor of actors.splice(0)) {
    actor.stop();
  }
});

/** A patient in coarse VF with the pads on. */
const SHOCKABLE = cabledPatient({
  attachments: { pads: true },
  rhythm: VENTRICULAR_FIBRILLATION,
  flags: { pulsePresent: false },
});

/** Starts the device on mains into AED mode on the real sound engine, with a patient in VF; the AED protocol has just begun (2000 ms). */
function wire(
  aed: Partial<MonitorD3SetupProfile["aed"]> = {},
  port?: (engine: SoundEngine) => SoundPort,
): Wired {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const setup: MonitorD3SetupProfile = {
    ...monitorD3FactoryProfile,
    aed: { ...monitorD3FactoryProfile.aed, ...aed },
    simulation: { ...monitorD3FactoryProfile.simulation, mains: true },
  };
  const holder: ActorHolder = {};
  const seams = voiceSeamsOf(() => {
    const context = holder.actor?.getSnapshot().context;
    if (context === undefined) {
      throw new Error("The device is not started");
    }
    return context;
  });
  const engine = createSoundEngine({ audio, clock, ...seams });
  const actor = createActor(monitorD3Machine, {
    clock,
    input: {
      clock,
      wallClock: createFakeWallClock(clock, 0),
      setupProfileId: FACTORY_SETUP_PROFILE_ID,
      setup,
      sendAction: (): void => undefined,
      sound: port === undefined ? engine : port(engine),
    },
  });
  holder.actor = actor;
  actor.start();
  actors.push(actor);
  actor.send({ type: "patient.updated", snapshot: SHOCKABLE });
  actor.send({ type: "modeKnob.turn", position: "aed" });
  clock.advanceBy(2000);
  return {
    clock,
    audio,
    engine,
    send: (event): void => {
      actor.send(event);
    },
    snapshot: () => actor.getSnapshot(),
  };
}

/** The gains of the `tone-metronome` calls. */
function metronomeGains(audio: RecordingAudioService): readonly number[] {
  return audio.calls.flatMap((call) =>
    call.type === "playTone" && call.definition.id === "tone-metronome"
      ? [call.definition.gain ?? 1]
      : [],
  );
}

/** Presses and releases the Shock key. */
function tapShock(wired: Wired): void {
  wired.send({ type: "press.shock" });
  wired.send({ type: "release.shock" });
}

/** Taps a soft key. */
function tapSoft(wired: Wired, key: "soft1" | "soft2" | "soft3"): void {
  wired.send({ type: `press.${key}` });
  wired.send({ type: `release.${key}` });
}

describe("MonitorD3 AED voice prompts on the voice queue", () => {
  it("D3-SND-025 D3-AED-105 D3-SND-027 OQ-2463 each prompt of the sequence takes its slot of the nominal length at its trigger and sends no audio; a waiting prompt of a state that ended is dropped", () => {
    const wired = wire();
    const { engine, clock, audio } = wired;
    const playing = (): unknown => engine.voiceQueue().playing;
    expect(playing()).toEqual({ id: "voice-analyzing", endsAt: 2000 + 2700 });
    clock.advanceBy(6000);
    expect(playing()).toEqual({ id: "voice-shock-advised", endsAt: 8000 + 1700 });
    clock.advanceBy(2600 + 2900 - 1);
    expect(engine.voiceQueue().playing).toBeUndefined();
    clock.advanceBy(1);
    expect(playing()).toEqual({ id: "voice-press-shock", endsAt: 13_500 + 2600 });
    clock.advanceBy(500);
    tapShock(wired);
    expect(wired.snapshot().context.therapy.aed?.phase).toBe("shockDelivered");
    clock.advanceBy(300);
    expect(engine.voiceQueue().waiting).toEqual([
      { id: "voice-shock-delivered", trigger: "shockDelivered" },
    ]);
    clock.advanceBy(900);
    expect(wired.snapshot().context.therapy.aed?.phase).toBe("cpr");
    expect(engine.voiceQueue().waiting).toEqual([
      { id: "voice-shock-delivered", trigger: "shockDelivered" },
      { id: "voice-paused-cpr", trigger: "cpr" },
    ]);
    clock.advanceBy(16_100 - clock.now());
    expect(playing()).toEqual({ id: "voice-paused-cpr", endsAt: 16_100 + 2500 });
    expect(engine.voiceQueue().waiting).toEqual([]);
    expect(audio.calls.filter((call) => call.type === "playSample")).toEqual([]);
  });

  it("D3-SND-026 prompts start in the order of their triggers: a prompt of the state that follows waits for the slot of the one before", () => {
    const wired = wire();
    const { engine, clock } = wired;
    clock.advanceBy(500);
    tapSoft(wired, "soft1");
    expect(engine.voiceQueue().playing).toEqual({ id: "voice-analyzing", endsAt: 4700 });
    expect(engine.voiceQueue().waiting).toEqual([{ id: "voice-paused-cpr", trigger: "cpr" }]);
    clock.advanceBy(4700 - clock.now());
    expect(engine.voiceQueue().playing).toEqual({ id: "voice-paused-cpr", endsAt: 4700 + 2500 });
  });

  it("D3-SND-026 a prompt whose state ended while it waited is dropped, the next one that still applies starts when the slot ended", () => {
    const wired = wire();
    const { engine, clock } = wired;
    clock.advanceBy(500);
    tapSoft(wired, "soft1");
    clock.advanceBy(500);
    tapSoft(wired, "soft1");
    expect(wired.snapshot().context.therapy.aed?.phase).toBe("analyzing");
    expect(engine.voiceQueue().waiting).toEqual([
      { id: "voice-paused-cpr", trigger: "cpr" },
      { id: "voice-analyzing", trigger: "analyzing" },
    ]);
    clock.advanceBy(4700 - clock.now());
    expect(engine.voiceQueue().playing).toEqual({ id: "voice-analyzing", endsAt: 4700 + 2700 });
    expect(engine.voiceQueue().waiting).toEqual([]);
  });

  it("D3-SND-026 D3-AED-007 leaving AED mode clears the queue and ends the slot at once", () => {
    const wired = wire();
    tapSoft(wired, "soft1");
    expect(wired.engine.voiceQueue().playing).toBeDefined();
    wired.send({ type: "modeKnob.turn", position: "monitor" });
    expect(wired.engine.voiceQueue()).toEqual({ playing: undefined, waiting: [] });
  });

  it("D3-SND-028 D3-SET-410 D3-AED-106 with aed.voicePrompts off nothing is queued and the metronome does not sound", () => {
    const wired = wire({ voicePrompts: false });
    const { engine, clock, audio } = wired;
    clock.advanceBy(6000 + 2600);
    tapSoft(wired, "soft1");
    clock.advanceBy(20_000);
    expect(engine.voiceQueue()).toEqual({ playing: undefined, waiting: [] });
    expect(metronomeGains(audio)).toEqual([]);
  });

  it("D3-AED-107 a voice prompt never delays or advances a state: the states of a scene are the same with the real queue and with a port that has none", () => {
    const timeline = (port?: (engine: SoundEngine) => SoundPort): readonly string[] => {
      const wired = wire({}, port);
      const phases: string[] = [];
      for (let step = 0; step < 400; step += 1) {
        wired.clock.advanceBy(100);
        phases.push(wired.snapshot().context.therapy.aed?.phase ?? "none");
        if (step === 120) {
          tapSoft(wired, "soft1");
        }
      }
      return phases;
    };
    const real = timeline();
    const silent = timeline(() => SILENT_SOUND_PORT);
    expect(real).toEqual(silent);
    expect(new Set(real).size).toBeGreaterThan(3);
  });
});

describe("MonitorD3 AED voice volume as the source of the metronome", () => {
  it("D3-SND-019 D3-SND-029 D3-AED-084 the metronome plays at the voice volume of the mission: the key steps it, a press of the voice-volume key changes nothing else", () => {
    const wired = wire();
    const { clock, audio } = wired;
    tapSoft(wired, "soft1");
    clock.advanceBy(3000);
    const base = TONES["tone-metronome"].gain ?? 1;
    expect(metronomeGains(audio)).toEqual([base]);
    tapSoft(wired, "soft3");
    expect(wired.snapshot().context.traineeSettings.voiceVolume).toBe("low");
    clock.advanceBy(600);
    expect(metronomeGains(audio).at(-1)).toBeCloseTo(base * 0.3, 10);
    tapSoft(wired, "soft3");
    clock.advanceBy(600);
    expect(metronomeGains(audio).at(-1)).toBeCloseTo(base * 0.6, 10);
    expect(wired.snapshot().context.therapy.aed?.phase).toBe("cpr");
  });

  it("D3-SET-411 aed.voiceVolume low is the volume at switch-on: the metronome gain is 0.3 of its own", () => {
    const wired = wire({ voiceVolume: "low" });
    tapSoft(wired, "soft1");
    wired.clock.advanceBy(3000);
    expect(metronomeGains(wired.audio)).toEqual([(TONES["tone-metronome"].gain ?? 1) * 0.3]);
  });
});
