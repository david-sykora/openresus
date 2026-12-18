import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";
import type { PatientSnapshot } from "@openresus/protocol";

import { freshMonitoring } from "./channel-state.js";
import { patientWith } from "./fixtures.test-support.js";
import {
  onPulseBeat,
  onSpo2ProbeOff,
  onSpo2ProbeOn,
  onSpo2Ready,
  onSpo2Second,
  onSpo2Updated,
  startSpo2,
} from "./spo2-channel.js";

import type { TechnicalKey } from "../messages/message-keys.js";
import type { ChannelEffect } from "./channel-effects.js";
import type { Spo2Channel } from "./channel-state.js";
import type { Spo2Input } from "./spo2-channel.js";

const FRESH: Spo2Channel = freshMonitoring(monitorC3FactoryProfile).spo2;

function input(patient: PatientSnapshot | undefined): Spo2Input {
  return { patient, setup: monitorC3FactoryProfile };
}

const PROBE_ON = patientWith({ attachments: { spo2Probe: true } });

function text(key: TechnicalKey, add: boolean): ChannelEffect {
  return { kind: "message", add, key };
}

/** The oximeter measuring: the sensor on, ready, one sample taken. */
function measuring(patient: PatientSnapshot = PROBE_ON): Spo2Channel {
  const calibrating = onSpo2ProbeOn(FRESH).state;
  return onSpo2Ready(calibrating, input(patient)).state;
}

describe("the sensor is put on", () => {
  it("C3-SPO-004 SP01 shows the hourglass state, the bars and `Oxi: Calibrating` and starts the 10 s", () => {
    const result = onSpo2ProbeOn(FRESH);
    expect(result.state.phase).toBe("calibrating");
    expect(result.state.values).toEqual({ spo2: undefined, pr: undefined });
    expect(result.effects).toContainEqual(text("oxiCalibrating", true));
    expect(result.effects).toContainEqual({ kind: "timer", name: "spo2Ready", delayMs: 10_000 });
  });

  it("C3-SPO-004 starts the ready time at switch-on when the sensor is already on the patient", () => {
    expect(startSpo2(FRESH, input(PROBE_ON)).state.phase).toBe("calibrating");
    expect(startSpo2(FRESH, input(patientWith())).state.phase).toBe("noSensor");
    expect(startSpo2(FRESH, input(undefined)).state.phase).toBe("noSensor");
  });

  it("C3-SPO-004 does nothing when the sensor is already on", () => {
    const state = onSpo2ProbeOn(FRESH).state;
    expect(onSpo2ProbeOn(state)).toEqual({ state, effects: [] });
  });

  it("C3-SPO-004 SP02 starts the values after 10 s: SpO2 and PR from the first sample and the pulse-signal bar", () => {
    const result = onSpo2Ready(onSpo2ProbeOn(FRESH).state, input(PROBE_ON));
    expect(result.state).toMatchObject({
      phase: "measuring",
      seen: true,
      values: { spo2: 97, pr: 60 },
      bar: 0.4,
    });
    expect(result.effects).toContainEqual(text("oxiCalibrating", false));
    expect(result.effects).toContainEqual({ kind: "timer", name: "spo2Second", delayMs: 1000 });
  });

  it("C3-SPO-009 SP03 keeps the bars and the flat pleth when the patient has no pulse after the 10 s", () => {
    const pulseless = patientWith({
      attachments: { spo2Probe: true },
      flags: { pulsePresent: false },
    });
    const result = onSpo2Ready(onSpo2ProbeOn(FRESH).state, input(pulseless));
    expect(result.state.phase).toBe("noPulse");
    expect(result.state.values).toEqual({ spo2: undefined, pr: undefined });
    expect(result.effects).toContainEqual(text("oxiCalibrating", false));
  });

  it("C3-SPO-004 ignores the end of the ready time when the sensor is not calibrating", () => {
    expect(onSpo2Ready(FRESH, input(PROBE_ON)).effects).toEqual([]);
  });

  it("C3-SPO-009 OQ-755 starts as low perfusion at once when the perfusion index is below 0.3 %", () => {
    const low = patientWith({ attachments: { spo2Probe: true }, vitals: { perfusionIndex: 0.2 } });
    const result = onSpo2Ready(onSpo2ProbeOn(FRESH).state, input(low));
    expect(result.state.phase).toBe("lowPerfusion");
    expect(result.effects).toContainEqual(text("oxiLowPerfusion", true));
  });
});

describe("the sensor comes off", () => {
  it("C3-SPO-009 SP05 shows nothing when the sensor comes off before a valid reading", () => {
    const calibrating = onSpo2ProbeOn(FRESH).state;
    const result = onSpo2ProbeOff(calibrating);
    expect(result.state.phase).toBe("noSensor");
    expect(result.effects).toContainEqual(text("oxiCalibrating", false));
    expect(result.effects).not.toContainEqual(text("oxiSensorLoose", true));
  });

  it("C3-SPO-009 SP04 shows `Oxi sensor loose`, the bars and an empty bar when the sensor comes off after a valid reading", () => {
    const result = onSpo2ProbeOff(measuring());
    expect(result.state).toMatchObject({
      phase: "loose",
      values: { spo2: undefined, pr: undefined },
      bar: 0,
      window: [],
    });
    expect(result.effects).toContainEqual(text("oxiSensorLoose", true));
    expect(result.effects).toContainEqual({
      kind: "timer",
      name: "spo2Second",
      delayMs: undefined,
    });
  });

  it("C3-SPO-009 SP06 removes `Oxi sensor loose` and calibrates again when the sensor is put back on", () => {
    const loose = onSpo2ProbeOff(measuring()).state;
    const result = onSpo2ProbeOn(loose);
    expect(result.state.phase).toBe("calibrating");
    expect(result.effects).toContainEqual(text("oxiSensorLoose", false));
    expect(result.effects).toContainEqual(text("oxiCalibrating", true));
  });

  it("C3-SPO-009 ignores a sensor that comes off while none was on", () => {
    expect(onSpo2ProbeOff(FRESH).effects).toEqual([]);
    const loose = onSpo2ProbeOff(measuring()).state;
    expect(onSpo2ProbeOff(loose).effects).toEqual([]);
  });

  it("C3-SPO-009 OQ-755 shows `Oxi sensor loose` when the sensor comes off while it calibrates again after a reading", () => {
    const calibratingAgain = onSpo2ProbeOn(onSpo2ProbeOff(measuring()).state).state;
    expect(onSpo2ProbeOff(calibratingAgain).state.phase).toBe("loose");
  });
});

describe("the values", () => {
  it("C3-SPO-006 SP12 redraws SpO2 and PR once per second from the mean of the averaging time", () => {
    let state = measuring(
      patientWith({ attachments: { spo2Probe: true }, vitals: { spo2: 90, hr: 60 } }),
    );
    for (const spo2 of [92, 94, 96]) {
      state = onSpo2Second(
        state,
        input(patientWith({ attachments: { spo2Probe: true }, vitals: { spo2, hr: 60 } })),
      ).state;
    }
    expect(state.values.spo2).toBe(93);
    expect(state.window).toHaveLength(4);
  });

  it("C3-SPO-006 keeps the last 8 seconds with the factory averaging", () => {
    let state = measuring();
    for (let second = 0; second < 12; second += 1) {
      state = onSpo2Second(state, input(PROBE_ON)).state;
    }
    expect(state.window).toHaveLength(8);
  });

  it("C3-SPO-001 redraws the pulse-signal bar with the perfusion index of the second", () => {
    const state = measuring();
    const next = onSpo2Second(
      state,
      input(patientWith({ attachments: { spo2Probe: true }, vitals: { perfusionIndex: 7 } })),
    );
    expect(next.state.bar).toBe(0.7);
  });

  it("C3-SPO-004 does not sample before the oximeter is ready or after the sensor came off", () => {
    expect(onSpo2Second(FRESH, input(PROBE_ON)).effects).toEqual([]);
    expect(onSpo2Second(onSpo2ProbeOn(FRESH).state, input(PROBE_ON)).effects).toEqual([]);
    expect(onSpo2Second(measuring(), input(undefined)).state.window).toHaveLength(1);
  });
});

describe("low perfusion and no pulse", () => {
  it("C3-SPO-009 SP07 SP08 shows `Oxi: Low perfusion` below a perfusion index of 0.3 % and removes it above", () => {
    const low = patientWith({ attachments: { spo2Probe: true }, vitals: { perfusionIndex: 0.1 } });
    const down = onSpo2Updated(measuring(), input(low));
    expect(down.state.phase).toBe("lowPerfusion");
    expect(down.effects).toEqual([text("oxiLowPerfusion", true)]);
    const up = onSpo2Updated(down.state, input(PROBE_ON));
    expect(up.state.phase).toBe("measuring");
    expect(up.effects).toEqual([text("oxiLowPerfusion", false)]);
    expect(onSpo2Updated(down.state, input(low)).effects).toEqual([]);
  });

  it("C3-SPO-009 SP09 SP10 gives the flat pleth without a pulse and the values again when the pulse returns", () => {
    const pulseless = patientWith({
      attachments: { spo2Probe: true },
      flags: { pulsePresent: false },
    });
    const lost = onSpo2Updated(measuring(), input(pulseless));
    expect(lost.state.phase).toBe("noPulse");
    expect(lost.state.bar).toBe(0);
    expect(onSpo2Updated(lost.state, input(pulseless)).effects).toEqual([]);
    const back = onSpo2Updated(lost.state, input(PROBE_ON));
    expect(back.state.phase).toBe("measuring");
    expect(back.effects).toContainEqual({ kind: "timer", name: "spo2Second", delayMs: 1000 });
  });

  it("C3-SPO-009 SP09 removes `Oxi: Low perfusion` when the pulse is lost during low perfusion", () => {
    const low = patientWith({ attachments: { spo2Probe: true }, vitals: { perfusionIndex: 0.1 } });
    const pulseless = patientWith({
      attachments: { spo2Probe: true },
      flags: { pulsePresent: false },
    });
    const lowState = onSpo2Updated(measuring(), input(low)).state;
    const lost = onSpo2Updated(lowState, input(pulseless));
    expect(lost.state.phase).toBe("noPulse");
    expect(lost.effects).toEqual([text("oxiLowPerfusion", false)]);
  });

  it("C3-SPO-009 shows the bars after the averaging time without a pulse, not at once", () => {
    let state = measuring();
    const pulseless = patientWith({
      attachments: { spo2Probe: true },
      flags: { pulsePresent: false },
    });
    state = onSpo2Updated(state, input(pulseless)).state;
    for (let second = 1; second <= 8; second += 1) {
      state = onSpo2Second(state, input(pulseless)).state;
      expect(state.values.spo2 !== undefined, `second ${String(second)}`).toBe(second < 8);
    }
  });

  it("C3-SPO-009 ignores a snapshot while the sensor is off or calibrating", () => {
    expect(onSpo2Updated(FRESH, input(PROBE_ON)).effects).toEqual([]);
    expect(onSpo2Updated(onSpo2ProbeOn(FRESH).state, input(PROBE_ON)).effects).toEqual([]);
    expect(onSpo2Updated(measuring(), input(undefined)).effects).toEqual([]);
  });
});

describe("the pulse as source", () => {
  const pulse = {
    ...input(PROBE_ON),
    ecgDrivesHr: false,
    qrsVolume: 6,
    toneAllowed: true,
  } as const;

  it("C3-SPO-010 SP11 lights the heart symbol in the SpO2 colour and sounds one tone per pulse while no valid ECG drives the HR", () => {
    const result = onPulseBeat(measuring(), pulse);
    expect(result.effects).toEqual([{ kind: "heart", symbol: "spo2" }, { kind: "tone" }]);
  });

  it("C3-SPO-010 gives neither symbol nor tone while a valid ECG drives the HR", () => {
    expect(onPulseBeat(measuring(), { ...pulse, ecgDrivesHr: true }).effects).toEqual([]);
  });

  it("C3-ECG-022 C3-ECG-034 sounds no pulse tone at volume Off or while the metronome runs but keeps the symbol", () => {
    expect(onPulseBeat(measuring(), { ...pulse, qrsVolume: "off" }).effects).toEqual([
      { kind: "heart", symbol: "spo2" },
    ]);
    expect(onPulseBeat(measuring(), { ...pulse, toneAllowed: false }).effects).toEqual([
      { kind: "heart", symbol: "spo2" },
    ]);
  });

  it("C3-SPO-010 gives nothing while the oximeter is not measuring", () => {
    expect(onPulseBeat(FRESH, pulse).effects).toEqual([]);
    expect(onPulseBeat(onSpo2ProbeOn(FRESH).state, pulse).effects).toEqual([]);
  });

  it("C3-ECG-022 OQ-588 follows the SpO2 value with the Dynamic pulse tone", () => {
    const dynamic = {
      ...monitorC3FactoryProfile,
      qrsPulseTone: { ...monitorC3FactoryProfile.qrsPulseTone, dynamic: true },
    };
    const result = onPulseBeat(measuring(), { ...pulse, setup: dynamic });
    expect(result.effects).toContainEqual({ kind: "tone", pitchHz: 400 + ((97 - 50) / 50) * 600 });
  });
});
