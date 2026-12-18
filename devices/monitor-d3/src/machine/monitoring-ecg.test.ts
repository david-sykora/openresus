import { afterEach, describe, expect, it } from "vitest";

import { fiveWirePatient, patientWith } from "../monitoring/patient.test-support.js";
import { ecgBlockContentOf, ecgChannelOf } from "./ecg-selectors.js";
import {
  beats,
  ecgOf,
  factsOf,
  isLearningShown,
  showFiveWire,
  showPatient,
} from "./monitoring.test-support.js";
import { press, runningOn, tap, turn } from "./ui.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";
import type { ProfilePatch } from "./ui.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device in a mode on a profile with a patient on the 3-wire cable; the clock is at 4 s. */
function monitored(
  mode: "monitor" | "manual" | "pacer" | "aed" = "monitor",
  patch: ProfilePatch = {},
): MachineRig {
  const rig = runningOn(mode, patch);
  rigs.push(rig);
  showPatient(rig);
  return rig;
}

/** Waits until the first relearn is over and the HR shows: 8 s of hold with beats every second. */
function settled(rig: MachineRig): void {
  beats(rig, 12);
}

const qrsTones = (rig: MachineRig): number =>
  rig.sound.plays.filter((play) => play.id === "tone-qrs").length;

describe("MonitorD3 ECG source and relearn in the machine", () => {
  it("D3-ECG-050 EC05 a patient with a valid ECG1 source starts a relearn: Learning ECG for 15 s and no HR for the first 8 s", () => {
    const rig = monitored();
    expect(isLearningShown(rig)).toBe(true);
    expect(factsOf(rig).ecg1Valid).toBe(true);
    beats(rig, 7);
    expect(factsOf(rig).hr).toBeUndefined();
    beats(rig, 2);
    expect(factsOf(rig).hr).toBe(60);
    expect(factsOf(rig).hrValidSince).toBeGreaterThanOrEqual(12_000);
  });

  it("D3-ECG-051 EC08 Learning ECG is removed 15 s after the trigger: 14 999 ms yes, 15 000 ms no", () => {
    const rig = monitored();
    rig.advance(14_999);
    expect(isLearningShown(rig)).toBe(true);
    rig.advance(1);
    expect(isLearningShown(rig)).toBe(false);
  });

  it("D3-ECG-052 EC09 the HR comes back 8 s after the trigger with the next value of D3-ECG-041", () => {
    const rig = monitored();
    beats(rig, 7);
    expect(factsOf(rig).hr).toBeUndefined();
    rig.advance(1000);
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
    expect(factsOf(rig).hr).toBe(60);
  });

  it("D3-ECG-043 EC10 no HR after 4 s without a QRS event, and it returns with the next value", () => {
    const rig = monitored();
    settled(rig);
    expect(factsOf(rig).hr).toBe(60);
    rig.advance(3999);
    expect(factsOf(rig).hr).toBe(60);
    rig.advance(1);
    expect(factsOf(rig).hr).toBeUndefined();
    beats(rig, 3);
    expect(factsOf(rig).hr).toBe(60);
  });

  it("D3-ECG-060 D3-ECG-064 EC06 EC05 a lead off clears the HR and raises the lead-off condition; the frame the electrode is on again ends it and starts a relearn with an HR hold", () => {
    const rig = monitored();
    settled(rig);
    showPatient(rig, patientWith({ attachments: { ecgLeads: { set: "limb3", off: ["LL"] } } }));
    expect(factsOf(rig)).toMatchObject({
      ecg1Valid: false,
      hr: undefined,
      leadOff: "ecgLlLeadOff",
      padsOff: false,
    });
    rig.advance(30_000);
    expect(isLearningShown(rig)).toBe(false);
    showPatient(rig);
    expect(factsOf(rig)).toMatchObject({ ecg1Valid: true, leadOff: undefined });
    expect(isLearningShown(rig)).toBe(true);
    beats(rig, 7);
    expect(factsOf(rig).hr).toBeUndefined();
    beats(rig, 2);
    expect(factsOf(rig).hr).toBe(60);
  });

  it("D3-ECG-044 the HR comes only from ECG1: the pulse rate of the patient is not a fallback", () => {
    const rig = monitored();
    showPatient(
      rig,
      patientWith({ vitals: { hr: 75 }, attachments: { ecgLeads: { set: "none", off: [] } } }),
    );
    beats(rig, 12);
    expect(factsOf(rig)).toMatchObject({ ecg1Valid: false, hr: undefined, leadOff: "ecgLeadOff" });
  });

  it("D3-ECG-060 a device with no cable since switch-on has the lead-off condition ECG Lead Off", () => {
    const rig = runningOn("monitor");
    rigs.push(rig);
    expect(factsOf(rig).leadOff).toBe("ecgLeadOff");
    expect(factsOf(rig).ecg1Valid).toBe(false);
  });

  it("D3-ECG-063 pads off: ECG1 Pads with no pads on the patient gives the Pads/Paddles Off condition and no HR", () => {
    const rig = runningOn("manual");
    rigs.push(rig);
    showPatient(rig, patientWith());
    expect(ecgOf(rig).ecg1).toBe("pads");
    expect(factsOf(rig)).toMatchObject({
      padsOff: true,
      ecg1Valid: false,
      leadOff: undefined,
      hr: undefined,
    });
  });

  it("D3-ECG-001 D3-ECG-063 D3-ECG-064 the Pads source is valid with the pads cable plugged in and the pads on the patient: the condition ends in that frame", () => {
    const rig = runningOn("manual", {});
    rigs.push(rig);
    rig.send({ type: "server.setTherapyCable", connected: true, source: "instructor" });
    showPatient(rig, patientWith({ attachments: { pads: true } }));
    expect(factsOf(rig)).toMatchObject({ padsOff: false, ecg1Valid: true });
    rig.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
    expect(factsOf(rig)).toMatchObject({ padsOff: true, ecg1Valid: false });
    rig.send({ type: "server.setTherapyCable", connected: true, source: "instructor" });
    expect(factsOf(rig)).toMatchObject({ padsOff: false, ecg1Valid: true });
  });

  it("D3-ECG-062 a lead-off condition with ECG1 valid: V off with 5-Lead and ECG1 II keeps ECG1 running and names the electrode", () => {
    const rig = monitored("monitor", { leadSet: "fiveLead" });
    showPatient(rig, fiveWirePatient({ attachments: { ecgLeads: { set: "limb5", off: ["V"] } } }));
    expect(factsOf(rig)).toMatchObject({ ecg1Valid: true, leadOff: "ecgVLeadOff" });
  });

  it("D3-ECG-050 EC07 a category change starts a relearn without an HR hold: the HR stays", () => {
    const rig = monitored();
    settled(rig);
    rig.advance(20_000);
    beats(rig, 3);
    expect(isLearningShown(rig)).toBe(false);
    rig.send({ type: "category.set", category: "pediatric" });
    expect(isLearningShown(rig)).toBe(true);
    expect(factsOf(rig).hr).toBe(60);
  });

  it("D3-ECG-050 EC07 a shock delivered (OQ-2430) starts a relearn without an HR hold and the QRS detection goes on", () => {
    const rig = monitored();
    settled(rig);
    rig.advance(20_000);
    beats(rig, 2);
    expect(isLearningShown(rig)).toBe(false);
    rig.send({ type: "ecg.shockDelivered" });
    expect(isLearningShown(rig)).toBe(true);
    expect(factsOf(rig).hr).toBe(60);
    rig.advance(15_000);
    expect(isLearningShown(rig)).toBe(false);
  });

  it("D3-ECG-092 EC07 Relearn Arrh. starts a relearn without an HR hold", () => {
    const rig = monitored();
    settled(rig);
    rig.advance(20_000);
    beats(rig, 2);
    rig.send({ type: "ecg.relearn" });
    expect(isLearningShown(rig)).toBe(true);
    expect(factsOf(rig).hr).toBe(60);
  });

  it("D3-ECG-045 the heart is drawn for 200 ms at each QRS that drives the HR", () => {
    const rig = monitored();
    beats(rig, 1);
    expect(ecgChannelOf(rig.snapshot()).heart).toBe(true);
    rig.advance(199);
    expect(ecgChannelOf(rig.snapshot()).heart).toBe(true);
    rig.advance(1);
    expect(ecgChannelOf(rig.snapshot()).heart).toBe(false);
  });

  it("D3-ECG-045 a QRS that arrives while ECG1 is not valid draws no heart and no tone", () => {
    const rig = runningOn("monitor");
    rigs.push(rig);
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 80 });
    expect(ecgChannelOf(rig.snapshot()).heart).toBe(false);
    expect(qrsTones(rig)).toBe(0);
  });

  it("D3-ECG-040 the HR of the ECG block is the value the channel shows once a second: it changes at a whole second of the clock", () => {
    const rig = monitored();
    settled(rig);
    const before = ecgChannelOf(rig.snapshot()).hrSecond;
    rig.advance(1000);
    expect(ecgChannelOf(rig.snapshot()).hrSecond).toBe(
      before === undefined ? undefined : before + 1,
    );
  });
});

describe("MonitorD3 ECG block content", () => {
  /** The ECG block content with a patient. */
  function blockOf(rig: MachineRig): ReturnType<typeof ecgBlockContentOf> {
    return ecgBlockContentOf(rig.snapshot());
  }

  /** Switches Arrhythmia on through the settings. */
  function arrhythmiaOn(rig: MachineRig): void {
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        ecg: { ...ecgOf(rig), arrhythmia: true },
      },
    });
  }

  it("D3-ECG-040 D3-ECG-091 the PVCs line is absent while Arrhythmia is off and present while it is on", () => {
    const rig = monitored();
    expect(blockOf(rig).pvcs).toBeUndefined();
    arrhythmiaOn(rig);
    expect(blockOf(rig).pvcs).toBeDefined();
  });

  it("D3-ECG-046 PVCs shows 0 with a valid cable lead, no value with an invalid cable lead and no value with Pads", () => {
    const rig = monitored();
    arrhythmiaOn(rig);
    expect(blockOf(rig).pvcs).toEqual({ value: 0 });
    showPatient(rig, patientWith({ attachments: { ecgLeads: { set: "limb3", off: ["LL"] } } }));
    expect(blockOf(rig).pvcs).toEqual({ value: undefined });
    showPatient(rig);
    tap(rig, "lead");
    tap(rig, "lead");
    expect(ecgOf(rig).ecg1).toBe("pads");
    expect(blockOf(rig).pvcs).toEqual({ value: undefined });
  });

  it("D3-ECG-040 the block takes the HR and the heart from the channel", () => {
    const rig = monitored();
    beats(rig, 9);
    expect(blockOf(rig)).toMatchObject({ hr: 60, heart: true });
    rig.advance(200);
    expect(blockOf(rig).heart).toBe(false);
  });
});

describe("MonitorD3 ECG keys and knob edits", () => {
  it("D3-ECG-007 EC01 the lead key selects the next choice at once and starts a relearn with an HR hold", () => {
    const rig = monitored();
    settled(rig);
    rig.advance(20_000);
    beats(rig, 3);
    expect(factsOf(rig).hr).toBe(60);
    tap(rig, "lead");
    expect(ecgOf(rig).ecg1).toBe("III");
    expect(factsOf(rig).hr).toBeUndefined();
    expect(isLearningShown(rig)).toBe(true);
    tap(rig, "lead");
    expect(ecgOf(rig).ecg1).toBe("pads");
    tap(rig, "lead");
    expect(ecgOf(rig).ecg1).toBe("I");
  });

  it("D3-ECG-007 D3-CTL-030 the lead key is inactive in AED mode: nothing changes", () => {
    const rig = monitored("aed");
    tap(rig, "lead");
    expect(ecgOf(rig).ecg1).toBe("pads");
  });

  it("D3-ECG-022 D3-CTL-031 EC11 the gain key steps X 1, X 2, X 4, Auto, X 0.25 in every mode, AED included", () => {
    for (const mode of ["monitor", "manual", "pacer", "aed"] as const) {
      const rig = monitored(mode);
      const seen: string[] = [];
      for (let step = 0; step < 5; step += 1) {
        tap(rig, "gain");
        seen.push(ecgOf(rig).gain1);
      }
      expect(seen, mode).toEqual(["x2", "x4", "auto", "x0.25", "x0.5"]);
    }
  });

  it("D3-ECG-022 EC11 the gain key changes no HR and starts no relearn", () => {
    const rig = monitored();
    settled(rig);
    rig.advance(20_000);
    beats(rig, 3);
    tap(rig, "gain");
    expect(isLearningShown(rig)).toBe(false);
    expect(factsOf(rig).hr).toBe(60);
  });

  it("D3-ECG-024 Auto re-evaluates at a lead change: the gain it picked is kept in the channel for each lead", () => {
    const rig = monitored();
    tap(rig, "gain");
    tap(rig, "gain");
    tap(rig, "gain");
    expect(ecgOf(rig).gain1).toBe("auto");
    const first = ecgChannelOf(rig.snapshot()).auto1;
    expect(first?.factor).toBeGreaterThan(0);
    tap(rig, "lead");
    expect(ecgChannelOf(rig.snapshot()).auto1?.key).not.toBe(first?.key);
  });

  it("D3-ECG-008 EC02 the knob on the ECG1 lead label: a press marks it, a detent steps through the choices without wrapping, a press confirms and the relearn starts", () => {
    const rig = monitored();
    turn(rig, 2);
    expect(rig.snapshot().context.focus).toBe("ecg1Lead");
    press(rig);
    expect(rig.snapshot().context.edit).toBeDefined();
    turn(rig, 1);
    turn(rig, 5);
    press(rig);
    expect(ecgOf(rig).ecg1).toBe("pads");
    expect(rig.snapshot().context.edit).toBeUndefined();
    expect(isLearningShown(rig)).toBe(true);
  });

  it("D3-ECG-008 a press that confirms the lead in force changes nothing: no new relearn", () => {
    const rig = monitored();
    rig.advance(20_000);
    expect(isLearningShown(rig)).toBe(false);
    turn(rig, 2);
    press(rig);
    press(rig);
    expect(ecgOf(rig).ecg1).toBe("II");
    expect(isLearningShown(rig)).toBe(false);
  });

  it("D3-ECG-023 the knob on the ECG1 gain label changes that row's gain through the list without wrapping", () => {
    const rig = monitored();
    turn(rig, 3);
    expect(rig.snapshot().context.focus).toBe("ecg1Gain");
    press(rig);
    turn(rig, 3);
    press(rig);
    expect(ecgOf(rig).gain1).toBe("auto");
    press(rig);
    turn(rig, 10);
    press(rig);
    expect(ecgOf(rig).gain1).toBe("auto");
  });

  it("D3-ECG-030 D3-ECG-031 the knob on the filter label changes the cable filter among Monitor, Therapy, Diagnostic; with Pads the knob does not stop on it", () => {
    const rig = monitored();
    turn(rig, 4);
    expect(rig.snapshot().context.focus).toBe("ecg1Filter");
    press(rig);
    turn(rig, 1);
    press(rig);
    expect(ecgOf(rig)).toMatchObject({ filter: "diagnostic", notchOn: true });
    tap(rig, "lead");
    tap(rig, "lead");
    expect(ecgOf(rig).ecg1).toBe("pads");
    expect(ecgOf(rig).filter).toBe("diagnostic");
    for (let step = 0; step < 12; step += 1) {
      turn(rig, 1);
      expect(rig.snapshot().context.focus).not.toBe("ecg1Filter");
    }
  });

  it("D3-ECG-010 D3-ECG-011 the knob on the ECG2 lead label offers the cable leads except ECG1 and ECG1 set to the ECG2 lead swaps them", () => {
    const rig = runningOn("monitor", { leadSet: "fiveLead" });
    rigs.push(rig);
    showFiveWire(rig);
    turn(rig, 5);
    expect(rig.snapshot().context.focus).toBe("ecg2Lead");
    press(rig);
    turn(rig, 9);
    turn(rig, -5);
    press(rig);
    expect(ecgOf(rig)).toMatchObject({ ecg1: "II", ecg2: "I" });
    for (let step = 0; step < 7; step += 1) {
      tap(rig, "lead");
    }
    expect(ecgOf(rig)).toMatchObject({ ecg1: "I", ecg2: "II" });
  });
});

describe("MonitorD3 QRS tone", () => {
  it("D3-ECG-071 D3-SND-014 tone-qrs plays once per QRS that drives the HR at QRS Volume 2", () => {
    const rig = monitored();
    beats(rig, 5);
    expect(qrsTones(rig)).toBe(5);
    expect(
      rig.sound.plays.filter((play) => play.id === "tone-qrs").map((play) => play.volume),
    ).toEqual([2, 2, 2, 2, 2]);
  });

  it("D3-ECG-070 QRS Volume 0 plays no tone, and a change applies from the next beat", () => {
    const rig = monitored("monitor", { ecg: { qrsVolume: 0 } });
    beats(rig, 3);
    expect(qrsTones(rig)).toBe(0);
    const loud = monitored("monitor", { ecg: { qrsVolume: 7 } });
    beats(loud, 2);
    expect(
      loud.sound.plays.filter((play) => play.id === "tone-qrs").map((play) => play.volume),
    ).toEqual([7, 7]);
  });

  it("D3-ECG-071 the HR alarm off and the PR alarm on: no QRS tone; both off: the QRS tone", () => {
    const quiet = monitored("monitor", { alarmSwitches: { hr: false, pr: true } });
    beats(quiet, 3);
    expect(qrsTones(quiet)).toBe(0);
    const both = monitored("monitor", { alarmSwitches: { hr: false, pr: false } });
    beats(both, 3);
    expect(qrsTones(both)).toBe(3);
  });

  it("D3-ECG-074 no QRS tone in AED mode; the volume is kept for the other modes", () => {
    const aed = monitored("aed");
    withPads(aed);
    beats(aed, 3);
    expect(qrsTones(aed)).toBe(0);
    for (const mode of ["monitor", "manual", "pacer"] as const) {
      const rig = monitored(mode);
      withPads(rig);
      beats(rig, 1);
      expect(qrsTones(rig), mode).toBe(1);
    }
  });

  it("D3-ECG-071 a QRS from a source that is not valid plays no tone", () => {
    const rig = monitored();
    showPatient(rig, patientWith({ attachments: { ecgLeads: { set: "none", off: [] } } }));
    beats(rig, 3);
    expect(qrsTones(rig)).toBe(0);
  });

  it("D3-ECG-082 Paced changes no trace and no HR; it only starts a relearn", () => {
    const rig = monitored();
    settled(rig);
    rig.advance(20_000);
    beats(rig, 3);
    const trace = ecgChannelOf(rig.snapshot()).trace1;
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        ecg: { ...ecgOf(rig), paced: true },
      },
    });
    expect(ecgChannelOf(rig.snapshot()).trace1).toBe(trace);
    expect(factsOf(rig)).toMatchObject({ hr: 60, paced: true });
    expect(isLearningShown(rig)).toBe(true);
  });
});

/** The pads cable plugged in and the pads on the patient, with the cable on: every ECG source is valid. */
function withPads(rig: MachineRig): void {
  rig.send({ type: "server.setTherapyCable", connected: true, source: "instructor" });
  showPatient(
    rig,
    patientWith({ attachments: { pads: true, ecgLeads: { set: "limb3", off: [] } } }),
  );
}
