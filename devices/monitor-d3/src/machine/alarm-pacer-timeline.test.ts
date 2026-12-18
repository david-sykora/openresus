import { afterEach, describe, expect, it } from "vitest";

import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";

import { ASYSTOLE } from "../monitoring/patient.test-support.js";
import { alarmIdsOf, alarmOf, presentationOf } from "./alarm.test-support.js";
import { tapKey } from "./manual-rig.test-support.js";
import {
  factIdsOf,
  pacerOf,
  pacerRig,
  showPatient,
  startPacing,
} from "./pacer-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  rigs.splice(0).forEach((rig) => {
    rig.stop();
  });
});

function made(options: Parameters<typeof pacerRig>[0] = {}): MachineRig {
  const rig = pacerRig(options);
  rigs.push(rig);
  return rig;
}

/** The ids of the presented alarms without the sensor alarm: the cabled test patient has no SpO2 probe. */
function pacerIdsOf(rig: MachineRig): readonly string[] {
  return alarmIdsOf(rig).filter((id) => id !== "spo2SensorOff");
}

function cable(rig: MachineRig, connected: boolean): void {
  rig.send({ type: "server.setTherapyCable", connected, source: "instructor" });
}

describe("MonitorD3 alarm time line: Pacer mode", () => {
  it("D3-ALM-086 D3-ALM-088 D3-PAC-048 D3-PAC-049 pads off while pacing gives Pads Off and Pacer Stopped Abnormally, high, class C; pads on ends Pads Off, Start Pacing ends Pacer Stopped Abnormally", () => {
    const rig = made();
    startPacing(rig);
    showPatient(rig, { attachments: { pads: false } });
    expect(alarmIdsOf(rig)).toEqual(expect.arrayContaining(["padsOff", "pacerStoppedAbnormally"]));
    expect(alarmOf(rig, "padsOff")).toMatchObject({
      priority: "high",
      alarmClass: "C",
      presented: true,
      audible: true,
      messageKey: "padsOff",
    });
    expect(alarmOf(rig, "pacerStoppedAbnormally")).toMatchObject({
      priority: "high",
      alarmClass: "C",
      audible: true,
    });
    expect(alarmIdsOf(rig)).not.toContain("padsPaddlesOff");
    showPatient(rig, { attachments: { pads: true } });
    expect(alarmOf(rig, "padsOff")).toBeUndefined();
    expect(alarmOf(rig, "pacerStoppedAbnormally")).toBeDefined();
    startPacing(rig);
    expect(alarmOf(rig, "pacerStoppedAbnormally")).toBeUndefined();
    expect(pacerOf(rig).running).toBe(true);
  });

  it("D3-ALM-085 D3-PAC-047 D3-PAC-049 a cable unplugged while pacing gives Pads Cable Off, high and class C, until the cable is plugged in", () => {
    const rig = made();
    startPacing(rig);
    cable(rig, false);
    expect(alarmOf(rig, "padsCableOff")).toMatchObject({
      priority: "high",
      alarmClass: "C",
      audible: true,
      presented: true,
    });
    cable(rig, true);
    expect(alarmOf(rig, "padsCableOff")).toBeUndefined();
  });

  it("D3-ALM-085 D3-ALM-086 D3-PAC-050 a cable unplugged or pads off while pacing is stopped raises nothing", () => {
    const rig = made();
    cable(rig, false);
    expect(pacerIdsOf(rig)).toEqual([]);
    cable(rig, true);
    showPatient(rig, { attachments: { pads: false } });
    expect(pacerIdsOf(rig)).toEqual([]);
  });

  it("D3-ALM-087 D3-ALM-089 D3-PAC-045 the cable ECG lost in Demand Mode while pacing gives ECG Lead Off in the pacer form: high, class C, the electrode text; the cable ECG back ends it", () => {
    const rig = made();
    startPacing(rig);
    showPatient(rig, { attachments: { pads: true, ecgLeads: { set: "limb3", off: ["LL"] } } });
    expect(factIdsOf(rig)).toEqual(["pacerEcgLeadOff"]);
    expect(alarmOf(rig, "ecgLeadOff")).toMatchObject({
      priority: "high",
      alarmClass: "C",
      messageKey: "ecgLlLeadOff",
      audible: true,
    });
    showPatient(rig, { attachments: { pads: true, ecgLeads: { set: "limb3", off: [] } } });
    expect(alarmOf(rig, "ecgLeadOff")).toBeUndefined();
  });

  it("D3-ALM-089 while the pacer ECG Lead Off does not hold, ECG Lead Off of D3-ALM-070 applies in Pacer mode at the session level; the pacer form replaces it in the same instance", () => {
    const rig = made({ pacer: { defaultMode: "fixed" } });
    startPacing(rig);
    showPatient(rig, {
      attachments: { pads: true, ecgLeads: { set: "limb3", off: ["RA", "LL"] } },
    });
    expect(factIdsOf(rig)).toEqual([]);
    expect(alarmOf(rig, "ecgLeadOff")).toMatchObject({
      priority: "low",
      alarmClass: "B",
      messageKey: "ecgLeadOff",
    });
    const demand = made();
    showPatient(demand, {
      attachments: { pads: true, ecgLeads: { set: "limb3", off: ["RA", "LL"] } },
    });
    expect(alarmOf(demand, "ecgLeadOff")).toMatchObject({ priority: "low", alarmClass: "B" });
    startPacing(demand);
    expect(alarmOf(demand, "ecgLeadOff")).toMatchObject({ priority: "low", alarmClass: "B" });
  });

  it("D3-ALM-085 D3-ALM-086 D3-ALM-087 D3-ALM-088 a leave of Pacer mode ends every pacer alarm", () => {
    const rig = made();
    startPacing(rig);
    showPatient(rig, { attachments: { pads: false } });
    expect(alarmIdsOf(rig)).toContain("padsOff");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(alarmIdsOf(rig)).not.toContain("padsOff");
    expect(alarmIdsOf(rig)).not.toContain("pacerStoppedAbnormally");
  });

  it("D3-ALM-145 D3-ALM-147 D3-PAC-049 the pacer alarms are class C: Alarm Reset acknowledges them and they stay until the cause ends", () => {
    const rig = made();
    startPacing(rig);
    cable(rig, false);
    tapKey(rig, "soft3");
    expect(alarmOf(rig, "padsCableOff")).toMatchObject({
      status: "acknowledged",
      ackMark: true,
      ackSource: "reset",
      audible: false,
    });
    cable(rig, true);
    expect(alarmOf(rig, "padsCableOff")).toBeUndefined();
  });

  it("D3-ALM-057 D3-PAC-043 in Pacer mode only Asystole, V-Fib/V-Tach and V-Tach are derived: a slow ventricular rhythm raises no Vent. Brady and a fast one no Extreme Tachy", () => {
    const slow = made({ patient: { rhythm: ventricular(30) } });
    slow.advance(10_000);
    expect(pacerIdsOf(slow)).toEqual([]);
    const fast = made({ patient: { rhythm: ventricular(200) } });
    fast.advance(10_000);
    expect(pacerIdsOf(fast)).toEqual(["vTach"]);
    expect(presentationOf(fast).state).toBe("normal");
  });

  it("D3-ALM-050 D3-PAC-042 OQ-2483 while pacing captures over an asystole rhythm there is no Asystole alarm, no red lamp and no tone; the onset delay starts when capture is lost", () => {
    const rig = made({ patient: { rhythm: ASYSTOLE, flags: { pacingCaptured: true } } });
    rig.advance(20_000);
    expect(alarmOf(rig, "asystole")).toBeUndefined();
    expect(presentationOf(rig)).toMatchObject({ state: "normal" });
    expect(pacerIdsOf(rig)).toEqual([]);
    expect(presentationOf(rig).alarms.filter((alarm) => alarm.priority === "high")).toEqual([]);
    showPatient(rig, { rhythm: ASYSTOLE, flags: { pacingCaptured: false } });
    rig.advance(4999);
    expect(alarmOf(rig, "asystole")).toBeUndefined();
    rig.advance(1);
    expect(alarmOf(rig, "asystole")).toMatchObject({ status: "active", priority: "high" });
  });

  it("D3-ALM-050 D3-PAC-042 OQ-2483 capture lost exactly when the delay would be due does not raise Asystole at once: it follows after the full delay; capture back ends it in that frame", () => {
    const rig = made({ patient: { rhythm: ASYSTOLE, flags: { pacingCaptured: true } } });
    rig.advance(5000);
    expect(alarmOf(rig, "asystole")).toBeUndefined();
    showPatient(rig, { rhythm: ASYSTOLE, flags: { pacingCaptured: false } });
    expect(alarmOf(rig, "asystole")).toBeUndefined();
    rig.advance(4999);
    expect(alarmOf(rig, "asystole")).toBeUndefined();
    rig.advance(1);
    expect(alarmOf(rig, "asystole")).toMatchObject({ status: "active" });
    showPatient(rig, { rhythm: ASYSTOLE, flags: { pacingCaptured: true } });
    expect(alarmOf(rig, "asystole")).toBeUndefined();
    showPatient(rig, { rhythm: ASYSTOLE, flags: { pacingCaptured: false } });
    rig.advance(4999);
    expect(alarmOf(rig, "asystole")).toBeUndefined();
  });
});

/** A ventricular rhythm at a rate. */
function ventricular(rateBpm: number): PatientRhythm {
  return PatientRhythmSchema.parse({
    id: "vt",
    category: "nonPerfusing",
    generator: { id: "ventricular", params: {} },
    rateBpm,
    amplitudeMv: 1,
    seed: 1_234_567_893,
    startedAtMs: 0,
    shockAdvisory: { peakToPeakMv: 1, rateBpm, qrsMs: 140, pulseless: true },
  });
}
