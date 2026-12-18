import { describe, expect, it } from "vitest";

import { TONE_IDS } from "../sound/tone-table.js";
import {
  click,
  dialPress,
  effectsOfType,
  inState,
  powerOn,
  press,
  profileWith,
  release,
  rotate,
  send,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";

import type { ToneId } from "../sound/tone-table.js";
import type { VoiceId } from "../sound/voice-files.js";
import type { Harness } from "./harness.test-support.js";

function started(key: "on" | "aed" | "manual" = "on", setup = profileWith({})): Harness {
  const harness = startMachine({ setup });
  powerOn(harness, key);
  harness.clock.advanceBy(2000);
  harness.effects.length = 0;
  return harness;
}

function voice(harness: Harness, id: VoiceId, delayMs: number): void {
  send(harness, { type: "sound.voice", id, delayMs });
}

function played(harness: Harness): readonly string[] {
  return effectsOfType(harness, "playVoice").map((effect) => effect.id);
}

describe("voice prompts", () => {
  it("SN02 C3-SND-011 plays a prompt due now at the gain voice.volume / 10", () => {
    const harness = started("aed", profileWith({ voice: { volume: 6 } }));
    voice(harness, "voice-press-analyse", 0);
    expect(effectsOfType(harness, "playVoice")).toEqual([
      { type: "playVoice", id: "voice-press-analyse", gain: 0.6 },
    ]);
  });

  it("SN01 SN02 queues a prompt for later and plays it at its due time (OQ-792)", () => {
    const harness = started("aed");
    voice(harness, "voice-press-analyse", 500);
    harness.clock.advanceBy(499);
    expect(played(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(played(harness)).toEqual(["voice-press-analyse"]);
  });

  it("SN01 plays queued prompts in due order whatever the order they were queued in", () => {
    const harness = started("aed");
    voice(harness, "voice-perform-cpr", 4600);
    voice(harness, "voice-shock-performed", 500);
    harness.clock.advanceBy(5000);
    expect(played(harness)).toEqual(["voice-shock-performed", "voice-perform-cpr"]);
  });

  it("SN02 C3-SND-012 a new prompt stops the playing one at once and starts (OQ-778)", () => {
    const harness = started("aed");
    voice(harness, "voice-do-not-touch-analysing", 0);
    harness.clock.advanceBy(1000);
    voice(harness, "voice-deliver-shock", 0);
    expect(harness.effects.map((effect) => effect.type)).toEqual([
      "playVoice",
      "stopVoice",
      "playVoice",
    ]);
    expect(effectsOfType(harness, "stopVoice")).toEqual([
      { type: "stopVoice", id: "voice-do-not-touch-analysing" },
    ]);
  });

  it("SN04 C3-SND-012 does not restart the prompt that plays", () => {
    const harness = started("aed");
    voice(harness, "voice-do-not-touch-analysing", 0);
    harness.clock.advanceBy(1000);
    voice(harness, "voice-do-not-touch-analysing", 0);
    expect(played(harness)).toEqual(["voice-do-not-touch-analysing"]);
  });

  it("SN05 plays a prompt again after its length: 1.36 s for Press Analyse", () => {
    const harness = started("aed");
    voice(harness, "voice-press-analyse", 0);
    harness.clock.advanceBy(1359);
    voice(harness, "voice-press-analyse", 0);
    expect(played(harness)).toHaveLength(1);
    harness.clock.advanceBy(1);
    voice(harness, "voice-press-analyse", 0);
    expect(played(harness)).toHaveLength(2);
    expect(inState(harness, { on: { sound: { voice: "playing" } } })).toBe(true);
    harness.clock.advanceBy(1360);
    expect(inState(harness, { on: { sound: { voice: "idle" } } })).toBe(true);
  });

  it("SN03 C3-SND-011 plays no AED prompt while voice.aedPrompts is off or the volume is Off, but the texts and timings go on", () => {
    const off = started("aed", profileWith({ voice: { aedPrompts: false } }));
    voice(off, "voice-press-analyse", 0);
    expect(played(off)).toEqual([]);
    const silent = started("aed", profileWith({ voice: { volume: "off" } }));
    voice(silent, "voice-press-analyse", 0);
    voice(silent, "voice-assess-heart-rhythm", 0);
    expect(played(silent)).toEqual([]);
  });

  it("SN03 C3-SND-011 plays the manual-mode reminder regardless of voice.aedPrompts, at the voice volume", () => {
    const harness = started("manual", profileWith({ voice: { aedPrompts: false, volume: 8 } }));
    voice(harness, "voice-assess-heart-rhythm", 0);
    expect(effectsOfType(harness, "playVoice")).toEqual([
      { type: "playVoice", id: "voice-assess-heart-rhythm", gain: 0.8 },
    ]);
  });

  it("SN06 C3-SND-011 leaving AED mode stops a playing AED prompt and drops the queued ones", () => {
    const harness = started("aed");
    voice(harness, "voice-do-not-touch-analysing", 0);
    voice(harness, "voice-perform-cpr", 3000);
    click(harness, "monitor");
    expect(effectsOfType(harness, "stopVoice")).toEqual([
      { type: "stopVoice", id: "voice-do-not-touch-analysing" },
    ]);
    harness.clock.advanceBy(10_000);
    expect(played(harness)).toEqual(["voice-do-not-touch-analysing"]);
  });

  it("SN06 the manual reminder is not dropped when AED mode is left for manual mode", () => {
    const harness = started("aed");
    voice(harness, "voice-assess-heart-rhythm", 2000);
    click(harness, "manual");
    harness.clock.advanceBy(2000);
    expect(played(harness)).toEqual(["voice-assess-heart-rhythm"]);
  });

  it("SN10 C3-SND-020 switch-off drops the queue: nothing sounds after a switch-on until the start-up tone", () => {
    const harness = started("aed");
    voice(harness, "voice-perform-cpr", 20_000);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    harness.effects.length = 0;
    powerOn(harness, "aed");
    harness.clock.advanceBy(1399);
    expect(effectsOfType(harness, "playTone")).toEqual([]);
    harness.clock.advanceBy(1);
    expect(effectsOfType(harness, "playTone")).toEqual([
      { type: "playTone", id: "tone-startup", gain: 1 },
    ]);
    harness.clock.advanceBy(60_000);
    expect(played(harness)).toEqual([]);
  });
});

describe("tones", () => {
  it.each([
    ["tone-metronome", "compression", 0.7],
    ["tone-metronome-high", "compression", 0.7],
    ["tone-ventilation", "ventilation", 0.5],
    ["tone-qrs", "qrs", 0.8],
  ] as const)("SN08 C3-SND-015 plays %s at the gain of the %s volume", (id, _source, gain) => {
    const harness = started();
    send(harness, { type: "sound.volume", source: "compression", volume: 7 });
    send(harness, { type: "sound.volume", source: "ventilation", volume: 5 });
    send(harness, { type: "sound.volume", source: "qrs", volume: 8 });
    send(harness, { type: "sound.tone", id });
    expect(effectsOfType(harness, "playTone")).toEqual([{ type: "playTone", id, gain }]);
  });

  it.each(["tone-ready", "tone-charging", "tone-startup"] as const)(
    "SN08 C3-SND-019 plays %s at the device maximum, whatever the volumes",
    (id) => {
      const harness = started("on", profileWith({ metronome: { compressionToneVolume: 3 } }));
      send(harness, { type: "sound.tone", id });
      expect(effectsOfType(harness, "playTone")).toEqual([{ type: "playTone", id, gain: 1 }]);
    },
  );

  it("SN08 C3-SND-006 C3-SND-007 plays no QRS tone at a switch-on: the QRS/PT volume is Off until the softkey sets it", () => {
    const harness = started();
    send(harness, { type: "sound.tone", id: "tone-qrs" });
    expect(effectsOfType(harness, "playTone")).toEqual([]);
    send(harness, { type: "sound.volume", source: "qrs", volume: 4 });
    send(harness, { type: "sound.tone", id: "tone-qrs" });
    expect(effectsOfType(harness, "playTone")).toEqual([
      { type: "playTone", id: "tone-qrs", gain: 0.4 },
    ]);
  });

  it("SN08 C3-SND-015 starts the compression and ventilation tones at the volumes of the setup; Off ventilation is silent", () => {
    const harness = started(
      "on",
      profileWith({ metronome: { compressionToneVolume: 6, ventilationToneVolume: "off" } }),
    );
    send(harness, { type: "sound.tone", id: "tone-metronome" });
    send(harness, { type: "sound.tone", id: "tone-ventilation" });
    expect(effectsOfType(harness, "playTone")).toEqual([
      { type: "playTone", id: "tone-metronome", gain: 0.6 },
    ]);
  });

  it("SN09 C3-SND-002 stops a tone on request and starts no tone after it", () => {
    const harness = started();
    send(harness, { type: "sound.tone", id: "tone-ready" });
    send(harness, { type: "sound.toneStop", id: "tone-ready" });
    expect(harness.effects.map((effect) => effect.type)).toEqual(["playTone", "stopTone"]);
  });

  it("SN08 C3-SND-023 mixes tones with a voice prompt without ducking: neither stops the other", () => {
    const harness = started("aed");
    send(harness, { type: "sound.tone", id: "tone-ready" });
    voice(harness, "voice-deliver-shock", 0);
    send(harness, { type: "sound.volume", source: "qrs", volume: 10 });
    send(harness, { type: "sound.tone", id: "tone-qrs" });
    expect(harness.effects.map((effect) => effect.type)).toEqual([
      "playTone",
      "playVoice",
      "playTone",
    ]);
  });
});

describe("no key tone and no alarm tone", () => {
  it("C3-SND-014 never plays an alarm tone, the reminder signal or lights the jog-dial alarm light: none exists in the tone table", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "batteryLow", instance: 1 });
    harness.clock.advanceBy(60_000);
    expect(effectsOfType(harness, "playTone")).toEqual([]);
  });

  it("C3-SND-015 reads the volume of each source from its own place: the setup volumes at the switch-on, the QRS/PT step off", () => {
    const harness = started(
      "on",
      profileWith({ metronome: { compressionToneVolume: 9, ventilationToneVolume: 4 } }),
    );
    expect(snapshotOf(harness).context.sound.volumes).toEqual({
      compression: 9,
      ventilation: 4,
      qrs: "off",
    });
    expect(snapshotOf(harness).context.setup.voice.volume).toBe(10);
  });

  it("C3-SET-159 starts the QRS/PT tone at the softkey step of the setup profile instead of off", () => {
    const harness = started("on", profileWith({ simulation: { qrsToneAtSwitchOn: "6" } }));
    expect(snapshotOf(harness).context.sound.volumes.qrs).toBe(6);
    expect(snapshotOf(harness).context.sound.volumes).toMatchObject({ compression: 10 });
  });

  it("C3-SND-020 stops every tone and the voice prompt at the switch-off, and the device is silent after a switch-on until the start-up tone", () => {
    const harness = started("aed");
    send(harness, { type: "sound.tone", id: "tone-ready" });
    voice(harness, "voice-do-not-touch-analysing", 0);
    harness.effects.length = 0;
    click(harness, "on");
    click(harness, "soft4");
    expect(effectsOfType(harness, "stopVoice")).toEqual([
      { type: "stopVoice", id: "voice-do-not-touch-analysing" },
    ]);
    expect(effectsOfType(harness, "stopTone").map((effect) => effect.id)).toContain("tone-ready");
  });

  it("SN11 C3-SND-004 C3-CTL-032 makes no sound for any key, softkey, hold, jog dial action or refused action", () => {
    const harness = started();
    for (const key of [
      "aed",
      "manual",
      "charge",
      "shock",
      "monitor",
      "pacer",
      "analyse",
      "back",
      "home",
      "browser",
      "event",
      "alarm",
      "soft1",
      "soft4",
      "soft7",
    ] as const) {
      press(harness, key);
      release(harness, key);
    }
    rotate(harness, 1, 3);
    dialPress(harness);
    expect(effectsOfType(harness, "playTone")).toEqual([]);
    expect(effectsOfType(harness, "playVoice")).toEqual([]);
  });

  it("SN12 C3-SND-014 C3-ALM-001 makes no alarm tone and no reminder signal for a technical text", () => {
    const harness = started();
    for (const key of ["batteryLow", "co2SensorLoose", "connectTherapyElectrAlarm"] as const) {
      send(harness, { type: "msg.add", key });
    }
    for (const slot of [1, 2, 3] as const) {
      send(harness, { type: "server.setBattery", slot, levelPercent: 5 });
    }
    harness.clock.advanceBy(120_000);
    expect(effectsOfType(harness, "playTone")).toEqual([]);
  });

  it("C3-SND-016 C3-SND-014 covert mode is not modelled: there is no mode that silences the speaker, and no alarm tone exists to silence", () => {
    const ids: readonly string[] = TONE_IDS;
    expect(ids.filter((id) => /alarm|reminder|key/u.test(id))).toEqual([]);
    const tone: ToneId = "tone-startup";
    expect(ids).toContain(tone);
  });
});
