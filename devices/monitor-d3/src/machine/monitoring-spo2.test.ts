import { afterEach, describe, expect, it } from "vitest";

import { gateOnAt } from "../monitoring/gate.js";
import { ecgBlockContentOf } from "./ecg-selectors.js";
import { measuredContentOf, plethGateOf, spo2SettingsOf } from "./measurement-selectors.js";
import { sensorPatient, showPatient, spo2FactsFor } from "./monitoring.test-support.js";
import { runningOn } from "./ui.test-support.js";

import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { MachineRig } from "./machine-rig.test-support.js";
import type { ProfilePatch } from "./ui.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device in a mode on a profile; the clock is at 4 s. */
function running(
  mode: "monitor" | "manual" | "pacer" | "aed" = "monitor",
  patch: ProfilePatch = {},
): MachineRig {
  const rig = runningOn(mode, { therapyAccess: "direct", ...patch });
  rigs.push(rig);
  return rig;
}

/** A running device with a patient whose probe is on from now. */
function probed(patch: ProfilePatch = {}, overrides: PatientOverrides = {}): MachineRig {
  const rig = running("monitor", patch);
  showPatient(rig, sensorPatient(overrides));
  return rig;
}

const pulseTones = (rig: MachineRig): number => rig.sound.pulses.length;
const qrsTones = (rig: MachineRig): number =>
  rig.sound.plays.filter((play) => play.id === "tone-qrs").length;

/** Sends a QRS at the time of the clock, then runs the 200 ms to its pleth pulse. */
function beatWithPulse(rig: MachineRig): void {
  rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
  rig.advance(200);
}

describe("MonitorD3 SpO2 and PR in the machine", () => {
  it("D3-SPO-003 D3-SPO-004 the values show when the averaging time of Sensitivity Med has passed since the probe went on: 8 999 ms none, 9 000 ms 97 and the PR", () => {
    const rig = probed();
    rig.advance(8999);
    expect(spo2FactsFor(rig)).toMatchObject({ spo2: undefined, pr: undefined });
    rig.advance(1);
    expect(spo2FactsFor(rig)).toMatchObject({ spo2: 97, pr: 60, sensorOff: false });
    expect(spo2FactsFor(rig).spo2Since).toBe(spo2FactsFor(rig).prSince);
  });

  it("D3-SPO-001 D3-SPO-002 the blocks show the displayed values of the channel: SpO2 and PR, the bar empty until the first pulse", () => {
    const rig = probed();
    expect(measuredContentOf(rig.snapshot())).toMatchObject({
      spo2: { value: undefined, barPercent: 0 },
      pr: { value: undefined },
    });
    rig.advance(9000);
    expect(measuredContentOf(rig.snapshot())).toMatchObject({
      spo2: { value: 97, barPercent: 0 },
      pr: { value: 60 },
    });
  });

  it("D3-SPO-004 the pleth row starts 2 s after the probe went on: 1 999 ms flat, 2 000 ms the pleth", () => {
    const rig = probed();
    const at = rig.clock.now();
    rig.advance(2000);
    const gate = plethGateOf(rig.snapshot());
    expect(gateOnAt(gate, at + 1999)).toBe(false);
    expect(gateOnAt(gate, at + 2000)).toBe(true);
  });

  it("D3-SPO-005 SpO2 Sensor Off is active with no probe since switch-on and again when the probe comes off; the values go at once and the pleth is flat", () => {
    const rig = running();
    expect(spo2FactsFor(rig).sensorOff).toBe(true);
    showPatient(rig, sensorPatient());
    expect(spo2FactsFor(rig).sensorOff).toBe(false);
    rig.advance(9000);
    expect(spo2FactsFor(rig).spo2).toBe(97);
    const takenOff = rig.clock.now();
    showPatient(rig, sensorPatient({ attachments: { spo2Probe: false } }));
    expect(spo2FactsFor(rig)).toMatchObject({ sensorOff: true, spo2: undefined, pr: undefined });
    expect(gateOnAt(plethGateOf(rig.snapshot()), takenOff)).toBe(false);
  });

  it("D3-SPO-006 no pulse: the pleth is flat at once and the values blank once the averaging time has passed without a pulse", () => {
    const rig = probed();
    rig.advance(9000);
    showPatient(rig, sensorPatient({ flags: { pulsePresent: false }, vitals: { spo2: null } }));
    expect(spo2FactsFor(rig)).toMatchObject({ noPulse: true, spo2: 97 });
    expect(gateOnAt(plethGateOf(rig.snapshot()), rig.clock.now())).toBe(false);
    rig.advance(8000);
    expect(spo2FactsFor(rig).spo2).toBe(97);
    rig.advance(1000);
    expect(spo2FactsFor(rig)).toMatchObject({ spo2: undefined, pr: undefined, noPulse: true });
  });

  it("D3-SPO-006 the pulse flag alone is a pulse: a null SpO2 with the flag set is still no pulse for the pleth", () => {
    const rig = probed({}, { vitals: { spo2: null } });
    expect(spo2FactsFor(rig).noPulse).toBe(true);
    expect(spo2FactsFor(rig).sensorOff).toBe(false);
  });

  it("D3-SPO-007 SpO2 Low Perf is active below a perfusion index of 0.3 %: 0.29 yes, 0.3 no; the values continue", () => {
    const low = probed({}, { vitals: { perfusionIndex: 0.29 } });
    low.advance(9000);
    expect(spo2FactsFor(low)).toMatchObject({ lowPerf: true, spo2: 97 });
    const enough = probed({}, { vitals: { perfusionIndex: 0.3 } });
    expect(spo2FactsFor(enough).lowPerf).toBe(false);
  });

  it("D3-SPO-007 Low Perf needs a pulse and a probe: no pulse, no probe and a missing perfusion index do not raise it", () => {
    expect(
      spo2FactsFor(probed({}, { flags: { pulsePresent: false }, vitals: { perfusionIndex: 0.1 } }))
        .lowPerf,
    ).toBe(false);
    const noProbe = running();
    showPatient(
      noProbe,
      sensorPatient({ attachments: { spo2Probe: false }, vitals: { perfusionIndex: 0.1 } }),
    );
    expect(spo2FactsFor(noProbe).lowPerf).toBe(false);
    expect(spo2FactsFor(probed({}, { vitals: { perfusionIndex: null } })).lowPerf).toBe(false);
  });

  it("D3-SPO-008 SpO2 Interference is active with motion and the probe on; the values continue", () => {
    const rig = probed({}, { flags: { motion: true } });
    rig.advance(9000);
    expect(spo2FactsFor(rig)).toMatchObject({ interference: true, spo2: 97 });
    const noProbe = running();
    showPatient(
      noProbe,
      sensorPatient({ attachments: { spo2Probe: false }, flags: { motion: true } }),
    );
    expect(spo2FactsFor(noProbe).interference).toBe(false);
  });

  it("D3-SPO-011 D3-SPO-012 a pleth pulse 200 ms after each QRS redraws the perfusion bar from the perfusion index; none while SpO2 has no value", () => {
    const rig = probed({}, { vitals: { perfusionIndex: 7 } });
    beatWithPulse(rig);
    expect(measuredContentOf(rig.snapshot()).spo2.barPercent).toBe(0);
    rig.advance(9000);
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
    rig.advance(199);
    expect(measuredContentOf(rig.snapshot()).spo2.barPercent).toBe(0);
    rig.advance(1);
    expect(measuredContentOf(rig.snapshot()).spo2.barPercent).toBe(7);
    showPatient(rig, sensorPatient({ vitals: { perfusionIndex: 2 } }));
    expect(measuredContentOf(rig.snapshot()).spo2.barPercent).toBe(7);
    beatWithPulse(rig);
    expect(measuredContentOf(rig.snapshot()).spo2.barPercent).toBe(2);
  });

  it("D3-SPO-012 a patient without a pulse makes no pleth pulse: the bar keeps its height and no tone plays", () => {
    const rig = probed(
      { alarmSwitches: { hr: false, pr: true } },
      { vitals: { perfusionIndex: 7 } },
    );
    rig.advance(9000);
    beatWithPulse(rig);
    expect(pulseTones(rig)).toBe(1);
    showPatient(
      rig,
      sensorPatient({ vitals: { perfusionIndex: 1 }, flags: { pulsePresent: false } }),
    );
    beatWithPulse(rig);
    expect(pulseTones(rig)).toBe(1);
    expect(measuredContentOf(rig.snapshot()).spo2.barPercent).toBe(7);
  });
});

describe("MonitorD3 pleth pulse and the other edges of the channels", () => {
  it("D3-SPO-012 D3-ECG-045 the pleth pulse of a beat comes at the moment the heart goes off: the heart still goes off 200 ms after its QRS, whichever of the two is handled first", () => {
    const rig = probed();
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
    expect(ecgBlockContentOf(rig.snapshot()).heart).toBe(true);
    rig.advance(100);
    // A snapshot replans the wake-up of the heart after the pulse was raised, so the pulse is due first.
    showPatient(rig, sensorPatient());
    rig.advance(99);
    expect(ecgBlockContentOf(rig.snapshot()).heart).toBe(true);
    rig.advance(1);
    expect(ecgBlockContentOf(rig.snapshot()).heart).toBe(false);
  });

  it("D3-CO2-004 D3-ECG-045 the end of a breath brings the other channels up to date too: a heart that goes off with it", () => {
    const rig = probed();
    rig.advance(30_000);
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
    rig.advance(200);
    expect(ecgBlockContentOf(rig.snapshot()).heart).toBe(false);
  });
});

describe("MonitorD3 pulse tone in the machine", () => {
  it("D3-ECG-072 OQ-2428 with the PR alarm on and the HR alarm off each pleth pulse plays tone-pulse at the displayed SpO2 and the QRS volume, and tone-qrs stays silent", () => {
    const rig = probed({ alarmSwitches: { hr: false, pr: true } });
    rig.advance(9000);
    beatWithPulse(rig);
    beatWithPulse(rig);
    expect(rig.sound.pulses).toEqual([
      { spo2: 97, volume: 2 },
      { spo2: 97, volume: 2 },
    ]);
    expect(qrsTones(rig)).toBe(0);
  });

  it("D3-ECG-072 the pulse of a beat comes 200 ms after its QRS: 199 ms no tone, 200 ms one tone", () => {
    const rig = probed({ alarmSwitches: { hr: false, pr: true } });
    rig.advance(9000);
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
    rig.advance(199);
    expect(pulseTones(rig)).toBe(0);
    rig.advance(1);
    expect(pulseTones(rig)).toBe(1);
  });

  it("D3-ECG-072 D3-ECG-071 with the HR and PR alarms both on only tone-qrs sounds", () => {
    const rig = probed({ alarmSwitches: { hr: true, pr: true } });
    rig.advance(9000);
    beatWithPulse(rig);
    expect(pulseTones(rig)).toBe(0);
    expect(qrsTones(rig)).toBe(1);
  });

  it("D3-ECG-072 no tone-pulse while SpO2 has no value: before the averaging time, and with the probe off", () => {
    const rig = probed({ alarmSwitches: { hr: false, pr: true } });
    beatWithPulse(rig);
    expect(pulseTones(rig)).toBe(0);
    rig.advance(9000);
    showPatient(rig, sensorPatient({ attachments: { spo2Probe: false } }));
    beatWithPulse(rig);
    expect(pulseTones(rig)).toBe(0);
  });

  it("D3-ECG-070 D3-ECG-072 QRS Volume 0 silences the pulse tone", () => {
    const rig = probed({ alarmSwitches: { hr: false, pr: true }, ecg: { qrsVolume: 0 } });
    rig.advance(9000);
    beatWithPulse(rig);
    expect(pulseTones(rig)).toBe(0);
  });

  it("D3-ECG-074 D3-ECG-072 no pulse tone in AED mode, and the volume is kept for the other modes", () => {
    const aed = running("aed", { alarmSwitches: { hr: false, pr: true } });
    showPatient(aed, sensorPatient());
    aed.advance(9000);
    beatWithPulse(aed);
    expect(pulseTones(aed)).toBe(0);
    const manual = running("manual", { alarmSwitches: { hr: false, pr: true } });
    showPatient(manual, sensorPatient());
    manual.advance(9000);
    beatWithPulse(manual);
    expect(pulseTones(manual)).toBe(1);
  });

  it("D3-SPO-012 D3-ECG-072 the pitch follows the displayed SpO2, not the server value: the tone carries the displayed value", () => {
    const rig = probed({ alarmSwitches: { hr: false, pr: true } });
    rig.advance(9000);
    showPatient(rig, sensorPatient({ vitals: { spo2: 85 } }));
    beatWithPulse(rig);
    expect(rig.sound.pulses.at(-1)).toEqual({ spo2: 97, volume: 2 });
  });
});

describe("MonitorD3 SpO2 settings in the machine", () => {
  it("D3-SET-130 D3-SET-131 D3-SET-132 a non-factory profile starts the settings at switch-on", () => {
    const rig = running("monitor", {
      spo2: { sweepMmPerS: 12.5, sensitivity: "high", nibpSimul: true },
    });
    expect(spo2SettingsOf(rig.snapshot())).toEqual({
      sweepMmPerS: 12.5,
      sensitivity: "high",
      nibpSimul: true,
    });
    expect(spo2FactsFor(rig).nibpSimul).toBe(true);
  });

  it("D3-SPO-021 D3-SET-131 with Sensitivity High from the profile the values show after 7 s, 6 999 ms none", () => {
    const rig = probed({ spo2: { sensitivity: "high" } });
    rig.advance(6999);
    expect(spo2FactsFor(rig).spo2).toBeUndefined();
    rig.advance(1);
    expect(spo2FactsFor(rig).spo2).toBe(97);
  });

  it("D3-PWR-091 D3-SET-130 a menu change lasts until switch-off: the next switch-on starts with the profile value again", () => {
    const rig = running("monitor", { spo2: { sensitivity: "high" } });
    const settings = rig.snapshot().context.traineeSettings;
    rig.send({
      type: "trainee.settingsChanged",
      settings: { ...settings, spo2: { ...settings.spo2, sensitivity: "low", sweepMmPerS: 12.5 } },
    });
    expect(spo2SettingsOf(rig.snapshot())).toMatchObject({ sensitivity: "low", sweepMmPerS: 12.5 });
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(11_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    expect(spo2SettingsOf(rig.snapshot())).toMatchObject({ sensitivity: "high", sweepMmPerS: 25 });
  });

  it("D3-ECG-248 SpO2 keeps measuring while its block is not shown: Manual Defib without an auxiliary row, and the values are there when it is shown again", () => {
    const rig = running("manual", { monitorPara: "off" });
    showPatient(rig, sensorPatient());
    rig.advance(9000);
    expect(rig.snapshot().context.mode).toBe("manual");
    expect(spo2FactsFor(rig)).toMatchObject({ spo2: 97, pr: 60 });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(measuredContentOf(rig.snapshot()).spo2.value).toBe(97);
  });

  it("D3-ECG-248 a mode change keeps the channels: the averaging does not start again", () => {
    const rig = probed();
    rig.advance(9000);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(spo2FactsFor(rig).spo2).toBe(97);
    rig.advance(1000);
    expect(spo2FactsFor(rig).spo2).toBe(97);
  });
});
