import { afterEach, describe, expect, it } from "vitest";
import { createActor } from "xstate";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioCall, FakeClock, RecordingAudioService } from "@openresus/device-sdk";
import { createFakeWallClock } from "@openresus/kernel";
import { FACTORY_SETUP_PROFILE_ID } from "@openresus/protocol";

import { manualProfile } from "../machine/manual-rig.test-support.js";
import { monitorD3Machine } from "../machine/monitor-d3-machine.js";
import { cabledPatient } from "../monitoring/patient.test-support.js";
import { createSoundEngine } from "./sound-engine.js";
import { voiceSettingsOf } from "./voice-settings.js";

import type { KeyId, MonitorD3Event } from "../machine/events.js";
import type { SoundEngine } from "./sound-engine.js";

const SETUP = manualProfile();

interface Wired {
  readonly clock: FakeClock;
  readonly audio: RecordingAudioService;
  readonly engine: SoundEngine;
  readonly send: (event: MonitorD3Event) => void;
}

const wired: Wired[] = [];

afterEach(() => {
  for (const item of wired.splice(0)) {
    item.engine.stopAll();
  }
});

/** The machine on the real sound engine and a recording audio service. */
function wire(): Wired {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const engine = createSoundEngine({ audio, clock, voice: () => voiceSettingsOf(SETUP) });
  const actor = createActor(monitorD3Machine, {
    clock,
    input: {
      clock,
      wallClock: createFakeWallClock(clock, 0),
      setupProfileId: FACTORY_SETUP_PROFILE_ID,
      setup: SETUP,
      sound: engine,
      sendAction: (): void => undefined,
    },
  });
  actor.start();
  const item: Wired = {
    clock,
    audio,
    engine,
    send: (event): void => {
      actor.send(event);
    },
  };
  wired.push(item);
  return item;
}

/** The ids of the tones that were started, in order. */
function startedTones(calls: readonly AudioCall[]): readonly string[] {
  return calls.flatMap((call) => (call.type === "playTone" ? [call.definition.id] : []));
}

/** A press and a release of a key. */
function tap(item: Wired, key: KeyId): void {
  item.send({ type: `press.${key}` });
  item.send({ type: `release.${key}` });
}

/** The pads and the cable of a patient. */
const PADS = cabledPatient({ attachments: { pads: true, nibpCuff: true } });

describe("MonitorD3 sound: what stays silent (D3-SND-021)", () => {
  it("D3-SND-021 D3-MSG-013 D3-OPT-030 D3-NBP-010 D3-SYN-004 D3-PAC-053 D3-EVT-004 D3-PWR-020 the notice, the menus, a NIBP start and stop, sync, pacing, a mark and the switch-off countdown play no tone of their own: the tones are the start-up and the key tone of a key with an effect", () => {
    const item = wire();
    const { audio, clock, send } = item;
    send({ type: "modeKnob.turn", position: "manual" });
    clock.advanceBy(4000);
    send({ type: "patient.updated", snapshot: PADS });
    expect(startedTones(audio.calls)).toEqual(["tone-startup"]);
    audio.clearCalls();

    // The Not Implemented notice and its end after 3.0 s.
    send({ type: "notice.show" });
    clock.advanceBy(3500);
    expect(audio.calls).toEqual([]);

    // Opening, navigating, closing a menu: nothing beyond the key tone of a knob step.
    send({ type: "panel.open", menu: "main" });
    for (let detent = 0; detent < 4; detent += 1) {
      send({ type: "navKnob.rotateCw" });
    }
    send({ type: "navKnob.rotateCcw" });
    clock.advanceBy(1000);
    expect(startedTones(audio.calls).every((id) => id === "tone-key")).toBe(true);
    tap(item, "menu");
    audio.clearCalls();

    // A NIBP start and stop: only the key tone of the key.
    tap(item, "nibp");
    clock.advanceBy(10_000);
    tap(item, "nibp");
    clock.advanceBy(2000);
    expect(new Set(startedTones(audio.calls))).toEqual(new Set(["tone-key"]));
    audio.clearCalls();

    // Sync on and off and the event mark.
    send({ type: "sync.enter" });
    send({ type: "sync.confirm" });
    clock.advanceBy(2000);
    send({ type: "sync.exit" });
    tap(item, "event");
    send({ type: "navKnob.press" });
    clock.advanceBy(6000);
    expect(new Set(startedTones(audio.calls))).toEqual(new Set(["tone-key"]));
    audio.clearCalls();

    // Pacing: no pulse tone.
    send({ type: "modeKnob.turn", position: "pacer" });
    clock.advanceBy(500);
    send({ type: "patient.updated", snapshot: PADS });
    audio.clearCalls();
    tap(item, "soft1");
    clock.advanceBy(20_000);
    expect(new Set(startedTones(audio.calls))).toEqual(new Set(["tone-key"]));
    audio.clearCalls();

    // The switch-off countdown: nothing starts during the ten seconds.
    send({ type: "modeKnob.turn", position: "off" });
    clock.advanceBy(9999);
    expect(startedTones(audio.calls)).toEqual([]);
    expect(audio.calls.every((call) => call.type !== "playSample")).toBe(true);
  });
});
