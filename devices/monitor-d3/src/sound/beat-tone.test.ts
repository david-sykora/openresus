import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioCall } from "@openresus/device-sdk";
import { monitorD3FactoryProfile } from "@openresus/protocol";

import { pulseToneVolumeOf, qrsToneVolumeOf } from "../monitoring/beat-tone.js";
import { initialEcgSettings } from "../monitoring/ecg-settings.js";
import { createSoundEngine } from "./sound-engine.js";
import { QRS_HZ, TONES, pulsePitchHz } from "./tone-table.js";

import type { SoundEngine } from "./sound-engine.js";

const engines: SoundEngine[] = [];

afterEach(() => {
  for (const engine of engines.splice(0)) {
    engine.stopAll();
  }
});

/** The engine and the calls it made on the recording audio service. */
interface StartedEngine {
  readonly engine: SoundEngine;
  readonly calls: () => readonly AudioCall[];
}

/** The engine on a recording audio service. */
function start(): StartedEngine {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const engine = createSoundEngine({ audio, clock });
  engines.push(engine);
  return { engine, calls: () => audio.calls };
}

describe("MonitorD3 QRS tone and its pitch", () => {
  it("D3-ECG-073 D3-SND-014 tone-qrs keeps its fixed pitch of 652.3 Hz: the table gives no pitch law and a QRS plays the same tone at every QRS volume", () => {
    expect(QRS_HZ).toBe(652.3);
    const { engine, calls } = start();
    for (const volume of [1, 5, 10]) {
      engine.play("tone-qrs", volume);
    }
    const tones = calls().flatMap((call) => (call.type === "playTone" ? [call.definition] : []));
    expect(tones).toHaveLength(3);
    for (const tone of tones) {
      expect(tone.id).toBe("tone-qrs");
      const [first] = tone.segments;
      expect(first).toMatchObject({ type: "tone", startHz: QRS_HZ, endHz: QRS_HZ });
      expect(tone).toEqual({ ...TONES["tone-qrs"], gain: tone.gain });
    }
  });

  it("D3-ECG-073 the request of tone-qrs carries no SpO2: the volume is the QRS volume only, whatever the SpO2 value; the pulse tone has its own pitch (OQ-2431)", () => {
    const settings = initialEcgSettings(monitorD3FactoryProfile);
    expect(qrsToneVolumeOf(true, "monitor", settings, { hr: true, pr: false })).toBe(2);
    expect(Object.keys(settings)).not.toContain("spo2");
  });

  it("D3-ECG-070 D3-SND-019 the QRS volume 1 to 10 sets the loudness of tone-qrs: a higher volume plays louder, volume 10 the loudest", () => {
    const { engine, calls } = start();
    engine.play("tone-qrs", 1);
    engine.play("tone-qrs", 10);
    const gains = calls().flatMap((call) =>
      call.type === "playTone" ? [call.definition.gain] : [],
    );
    expect(gains).toHaveLength(2);
    expect(gains[1]).toBeGreaterThan(gains[0] ?? 0);
  });
});

const SETTINGS = initialEcgSettings(monitorD3FactoryProfile);

describe("MonitorD3 pulse tone: when it plays", () => {
  it.each([
    ["the PR alarm on and the HR alarm off", { hr: false, pr: true }, 2],
    ["both alarms on: only tone-qrs", { hr: true, pr: true }, undefined],
    ["both alarms off: only tone-qrs", { hr: false, pr: false }, undefined],
    ["the HR alarm on and the PR alarm off: only tone-qrs", { hr: true, pr: false }, undefined],
  ] as const)("D3-ECG-072 OQ-2428 with %s the pulse tone volume is %s", (_name, alarms, volume) => {
    expect(pulseToneVolumeOf(97, "monitor", SETTINGS, alarms)).toBe(volume);
  });

  it("D3-ECG-072 the pulse tone and tone-qrs exclude each other for every setting of the two alarm switches", () => {
    for (const hr of [false, true]) {
      for (const pr of [false, true]) {
        const alarms = { hr, pr };
        const qrs = qrsToneVolumeOf(true, "monitor", SETTINGS, alarms);
        const pulse = pulseToneVolumeOf(97, "monitor", SETTINGS, alarms);
        expect(
          [qrs, pulse].filter((volume) => volume !== undefined).length,
          `${String(hr)} ${String(pr)}`,
        ).toBe(1);
      }
    }
  });

  it("D3-ECG-072 D3-SPO-012 no pulse tone without a displayed SpO2 value", () => {
    expect(
      pulseToneVolumeOf(undefined, "monitor", SETTINGS, { hr: false, pr: true }),
    ).toBeUndefined();
    expect(pulseToneVolumeOf(0, "monitor", SETTINGS, { hr: false, pr: true })).toBe(2);
  });

  it("D3-ECG-070 D3-ECG-072 QRS Volume 0 is off and the volume 1 to 10 is the one of the tone", () => {
    for (const volume of [1, 2, 10]) {
      expect(
        pulseToneVolumeOf(
          97,
          "monitor",
          { ...SETTINGS, qrsVolume: volume },
          { hr: false, pr: true },
        ),
      ).toBe(volume);
    }
    expect(
      pulseToneVolumeOf(97, "monitor", { ...SETTINGS, qrsVolume: 0 }, { hr: false, pr: true }),
    ).toBeUndefined();
  });

  it.each(["monitor", "manual", "pacer"] as const)(
    "D3-ECG-074 the pulse tone plays in %s mode and never in AED mode",
    (mode) => {
      expect(pulseToneVolumeOf(97, mode, SETTINGS, { hr: false, pr: true })).toBe(2);
      expect(pulseToneVolumeOf(97, "aed", SETTINGS, { hr: false, pr: true })).toBeUndefined();
    },
  );
});

describe("MonitorD3 pulse tone: pitch and status", () => {
  it.each([100, 97, 90, 50, 1] as const)(
    "D3-SND-015 OQ-2431 with SpO2 %s the pitch is 652.3 x (1 - (100 - SpO2) / 100) Hz",
    (spo2) => {
      expect(pulsePitchHz(spo2)).toBeCloseTo(652.3 * (1 - (100 - spo2) / 100), 2);
      const clock = createFakeClock(0);
      const audio = createRecordingAudioService(clock);
      const engine = createSoundEngine({ audio, clock, status: () => "verified" });
      engines.push(engine);
      engine.playPulse(spo2, 2);
      const [call] = audio.calls;
      const [first] = call?.type === "playTone" ? call.definition.segments : [];
      expect(first).toMatchObject({ startHz: pulsePitchHz(spo2) });
    },
  );

  it("D3-SND-015 OQ-2431 tone-pulse is unsure and silent: the engine sends nothing to the audio service, whatever the SpO2 and volume", () => {
    const { engine, calls } = start();
    engine.playPulse(97, 10);
    engine.playPulse(100, 1);
    expect(calls()).toEqual([]);
  });

  it("D3-SND-019 D3-ECG-070 the pulse tone is as loud as the QRS volume sets: a higher volume plays louder", () => {
    const clock = createFakeClock(0);
    const audio = createRecordingAudioService(clock);
    const engine = createSoundEngine({ audio, clock, status: () => "verified" });
    engines.push(engine);
    engine.playPulse(97, 1);
    engine.playPulse(97, 10);
    const gains = audio.calls.flatMap((call) =>
      call.type === "playTone" ? [call.definition.gain] : [],
    );
    expect(gains).toHaveLength(2);
    expect(gains[1]).toBeGreaterThan(gains[0] ?? 0);
  });
});
