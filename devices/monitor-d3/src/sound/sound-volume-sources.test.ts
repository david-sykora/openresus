import { afterEach, describe, expect, it } from "vitest";
import { createActor } from "xstate";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioCall, FakeClock, RecordingAudioService } from "@openresus/device-sdk";
import { createFakeWallClock } from "@openresus/kernel";
import { FACTORY_SETUP_PROFILE_ID } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { NOT_SHOCKABLE } from "../machine/aed-rig.test-support.js";
import { manualProfile } from "../machine/manual-rig.test-support.js";
import { monitorD3Machine } from "../machine/monitor-d3-machine.js";
import { cabledPatient } from "../monitoring/patient.test-support.js";
import { chargeTimeMs } from "../therapy/charge-time.js";
import { alarmToneRequestOf } from "./alarm-tone-request.js";
import { gainOfVolume } from "./gain.js";
import { createSoundEngine } from "./sound-engine.js";
import { TONES, chargingTone } from "./tone-table.js";
import { voiceSettingsOf } from "./voice-settings.js";

import type { KeyId, MonitorD3Event } from "../machine/events.js";
import type { MachineSnapshot } from "../machine/selectors.js";
import type { SoundEngine } from "./sound-engine.js";

/**
 * Six distinct volumes that no factory profile has, one for each source of D3-SND-019: key 4,
 * QRS 3, alarm 6, reminder `Low`, charge tone `High`, voice `Low`.
 */
const SETUP = manualProfile({
  manual: { chargeToneVolume: "high" },
  aed: { voiceVolume: "low" },
});
const VOLUMES = {
  ...SETUP,
  sounds: { ...SETUP.sounds, keyVolume: 4 },
  ecg: { ...SETUP.ecg, qrsVolume: 3 },
  alarms: { ...SETUP.alarms, volume: 6, reminderVolume: "low" as const },
};

interface Wired {
  readonly clock: FakeClock;
  readonly audio: RecordingAudioService;
  readonly engine: SoundEngine;
  readonly send: (event: MonitorD3Event) => void;
  readonly snapshot: () => MachineSnapshot;
}

const wired: Wired[] = [];

afterEach(() => {
  for (const item of wired.splice(0)) {
    item.engine.stopAll();
  }
});

/** The machine on the real sound engine and a recording audio service, with the six volumes. */
function wire(): Wired {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const engine = createSoundEngine({ audio, clock, voice: () => voiceSettingsOf(VOLUMES) });
  const actor = createActor(monitorD3Machine, {
    clock,
    input: {
      clock,
      wallClock: createFakeWallClock(clock, 0),
      setupProfileId: FACTORY_SETUP_PROFILE_ID,
      setup: VOLUMES,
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
    snapshot: () => actor.getSnapshot(),
  };
  wired.push(item);
  return item;
}

/** The gains of the tones `id` that were played, oldest first. */
function gainsOf(calls: readonly AudioCall[], id: string): readonly number[] {
  return calls.flatMap((call) =>
    call.type === "playTone" && call.definition.id === id ? [call.definition.gain ?? 1] : [],
  );
}

/** The base gain of a tone of the table. */
function baseOf(id: keyof typeof TONES): number {
  return entryOf(TONES, id).gain ?? 1;
}

/** A press and a release of a key. */
function tap(item: Wired, key: KeyId): void {
  item.send({ type: `press.${key}` });
  item.send({ type: `release.${key}` });
}

describe("MonitorD3 sound: every volume source reaches its own tones (D3-SND-019)", () => {
  it("D3-SND-019 D3-SND-018 D3-SET-300 D3-ECG-070 D3-SET-454 D3-SET-411 D3-SET-215 key 4, QRS 3, alarm 6, reminder Low, charge tone High and voice Low each set the gain of their own tones and no other", () => {
    const item = wire();
    const { audio, clock, send } = item;

    // The alarm volume: tone-startup of the switch-on.
    send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(2000);
    expect(gainsOf(audio.calls, "tone-startup")).toEqual([
      baseOf("tone-startup") * gainOfVolume(6),
    ]);

    // The key volume: tone-key of a key with an effect.
    clock.advanceBy(2000);
    send({ type: "patient.updated", snapshot: cabledPatient({ attachments: { pads: true } }) });
    tap(item, "lead");
    expect(gainsOf(audio.calls, "tone-key")).toEqual([baseOf("tone-key") * gainOfVolume(4)]);

    // The QRS volume: tone-qrs of the beats that drive the heart rate.
    for (let beat = 0; beat < 6; beat += 1) {
      clock.advanceBy(500);
      send({ type: "patient.qrs", at: clock.now(), qrsMs: 80 });
    }
    const qrs = gainsOf(audio.calls, "tone-qrs");
    expect(qrs.length).toBeGreaterThan(0);
    expect(new Set(qrs)).toEqual(new Set([baseOf("tone-qrs") * gainOfVolume(3)]));

    // The alarm volume and the reminder volume of the request to the alarm tones.
    expect(alarmToneRequestOf(item.snapshot(), clock.now())).toMatchObject({
      volume: 6,
      reminderVolume: "low",
    });

    // The charge tone volume: tone-charging and tone-charge-done in Manual Defib mode.
    send({ type: "modeKnob.turn", position: "manual" });
    clock.advanceBy(300);
    send({ type: "patient.updated", snapshot: cabledPatient({ attachments: { pads: true } }) });
    audio.clearCalls();
    tap(item, "charge");
    const charging = chargingTone(chargeTimeMs(200) / 1000);
    expect(gainsOf(audio.calls, "tone-charging")).toEqual([
      (charging.gain ?? 1) * gainOfVolume("high"),
    ]);
    clock.advanceBy(chargeTimeMs(200));
    expect(gainsOf(audio.calls, "tone-charge-done")).toEqual([
      baseOf("tone-charge-done") * gainOfVolume("high"),
    ]);
    expect(gainsOf(audio.calls, "tone-key")).toEqual([baseOf("tone-key") * gainOfVolume(4)]);

    // The voice volume: tone-metronome of the CPR status of the AED mode.
    send({ type: "modeKnob.turn", position: "aed" });
    clock.advanceBy(300);
    send({
      type: "patient.updated",
      snapshot: cabledPatient({ ...NOT_SHOCKABLE, attachments: { pads: true } }),
    });
    audio.clearCalls();
    tap(item, "soft1");
    clock.advanceBy(3000);
    expect(gainsOf(audio.calls, "tone-metronome")).toEqual([
      baseOf("tone-metronome") * gainOfVolume("low"),
    ]);
    // The voice prompts of the same mission take the same level (no pack ships, so they stay silent).
    expect(voiceSettingsOf(VOLUMES).volume).toBe("low");
  });
});
