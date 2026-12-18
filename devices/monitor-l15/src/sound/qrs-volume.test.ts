import { describe, expect, it } from "vitest";

import { createRecordingAudioService, toneTotalDurationMs } from "@openresus/device-sdk";
import type { PlayToneCall } from "@openresus/device-sdk";

import {
  holdOnToPowerOff,
  powerOn,
  profileWith,
  send,
  snapshotOf,
} from "../machine/harness.test-support.js";
import { openAreaMenu, pressDial, turn } from "../menus/area-menu-rig.test-support.js";
import { monitoredMachine } from "../monitoring/rig.test-support.js";
import { volumesOf } from "../services.js";
import { createSoundPlayer } from "./sound-player.js";
import { gainOfStep } from "./tones.js";

import type { Harness, HarnessOptions } from "../machine/harness.test-support.js";

/** A device whose sounds go to a recording audio service through the sound player, as at run time. */
interface SoundRig {
  readonly harness: Harness;
  /** The tones the audio service was asked to play. */
  readonly tones: () => readonly PlayToneCall[];
}

function soundRig(options: HarnessOptions = {}): SoundRig {
  const harness = monitoredMachine({}, options);
  const audio = createRecordingAudioService(harness.clock);
  const player = createSoundPlayer({
    audio,
    clock: harness.clock,
    locale: () => "en",
    volumes: () => volumesOf(snapshotOf(harness)),
  });
  harness.actor.on("playTone", (effect) => {
    player.handle(effect);
  });
  return {
    harness,
    tones: () => audio.calls.filter((call): call is PlayToneCall => call.type === "playTone"),
  };
}

/** Sets the QRS volume to a step with the HR menu: a press starts the edit, the dial turns to the step, HOME leaves. */
function setVolumeInMenu(harness: Harness, step: number): void {
  openAreaMenu(harness, "hr");
  pressDial(harness);
  turn(harness, step < 0 ? -1 : 1, Math.abs(step));
  send(harness, { type: "press.home" });
}

function detectQrs(harness: Harness): void {
  send(harness, { type: "qrs.detected", at: harness.clock.now(), qrsMs: 90 });
}

describe("the QRS tone follows the QRS volume of the HR area menu", () => {
  it("L15-ECG-008 UI18 plays no tone at volume 0, the default", () => {
    const { harness, tones } = soundRig();
    detectQrs(harness);
    expect(tones()).toEqual([]);
  });

  it("L15-ECG-008 L15-SND-004 plays tone-qrs at step 1: 1397 Hz for 100 ms at a tenth of the level", () => {
    const { harness, tones } = soundRig();
    setVolumeInMenu(harness, 1);
    detectQrs(harness);
    expect(tones()).toHaveLength(1);
    const [call] = tones();
    expect(call?.definition).toMatchObject({
      id: "tone-qrs",
      segments: [{ type: "tone", startHz: 1397, endHz: 1397, durationMs: 100 }],
      gain: gainOfStep(1),
      repeat: 1,
    });
    expect(call?.definition.gain).toBeCloseTo(0.1, 10);
    expect(call === undefined ? 0 : toneTotalDurationMs(call.definition)).toBe(100);
  });

  it("L15-ECG-008 L15-SND-004 plays tone-qrs at step 10 at full level, once for each QRS", () => {
    const { harness, tones } = soundRig();
    setVolumeInMenu(harness, 10);
    detectQrs(harness);
    harness.clock.advanceBy(600);
    detectQrs(harness);
    expect(tones().map((call) => call.definition.gain)).toEqual([1, 1]);
    expect(tones().map((call) => call.definition.id)).toEqual(["tone-qrs", "tone-qrs"]);
  });

  it("L15-ECG-008 L15-SND-004 the gain of each step from 1 to 10 is the step over 10 (linear)", () => {
    for (let step = 1; step <= 10; step += 1) {
      const { harness, tones } = soundRig();
      setVolumeInMenu(harness, step);
      detectQrs(harness);
      expect(tones()[0]?.definition.gain, `step ${String(step)}`).toBeCloseTo(step / 10, 10);
    }
  });

  it("L15-ECG-008 the volume lowered to 0 in the menu silences the tone again", () => {
    const { harness, tones } = soundRig();
    setVolumeInMenu(harness, 4);
    detectQrs(harness);
    expect(tones()).toHaveLength(1);
    setVolumeInMenu(harness, -4);
    detectQrs(harness);
    expect(tones()).toHaveLength(1);
  });

  it("L15-ECG-008 the tone is silent again after a power cycle: the volume resets to 0", () => {
    const { harness, tones } = soundRig();
    setVolumeInMenu(harness, 7);
    holdOnToPowerOff(harness);
    powerOn(harness);
    detectQrs(harness);
    expect(tones().filter((call) => call.definition.id === "tone-qrs")).toEqual([]);
    expect(volumesOf(snapshotOf(harness)).qrs).toBe(0);
  });

  it("L15-SND-004 the alarm volume of the setup does not change the QRS level", () => {
    const { harness, tones } = soundRig({ setup: profileWith({ alarmVolume: 2 }) });
    setVolumeInMenu(harness, 10);
    detectQrs(harness);
    expect(volumesOf(snapshotOf(harness)).alarm).toBe(2);
    expect(tones()[0]?.definition.gain).toBe(1);
  });
});
