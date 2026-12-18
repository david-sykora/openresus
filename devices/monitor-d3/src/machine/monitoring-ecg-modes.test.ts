import { afterEach, describe, expect, it } from "vitest";

import { patientWith } from "../monitoring/patient.test-support.js";
import { createRig, withMains } from "./machine-rig.test-support.js";
import { ecgOf, factsOf, showPatient } from "./monitoring.test-support.js";
import { cursorOrder, panelOf, runningOn, tap } from "./ui.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";
import type { ProfilePatch } from "./ui.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device on a profile, in a mode. */
function running(
  mode: "monitor" | "manual" | "pacer" | "aed",
  patch: ProfilePatch = {},
): MachineRig {
  const rig = runningOn(mode, patch);
  rigs.push(rig);
  return rig;
}

/** Turns the mode knob. */
function turnTo(rig: MachineRig, position: "monitor" | "manual" | "pacer" | "aed" | "off"): void {
  rig.send({ type: "modeKnob.turn", position });
}

describe("MonitorD3 ECG1 on every path into a mode (D3-ECG-009)", () => {
  it("D3-ECG-009 EC03 switching on into Manual Defib sets ECG1 Pads at once; switching on into Monitor keeps the profile lead", () => {
    expect(ecgOf(running("manual")).ecg1).toBe("pads");
    expect(ecgOf(running("monitor")).ecg1).toBe("II");
    expect(ecgOf(running("monitor", { ecg: { ecg1Lead: "III" } })).ecg1).toBe("III");
  });

  it("D3-ECG-009 EC04 switching on into Pacer sets lead II of the cable; switching on into AED shows Pads", () => {
    const pacer = running("pacer", { ecg: { ecg1Lead: "III" } });
    expect(ecgOf(pacer)).toMatchObject({ ecg1: "II", ecg1Saved: "III" });
    expect(ecgOf(running("aed")).ecg1).toBe("pads");
  });

  it("D3-ECG-009 EC03 a mode change to Manual Defib sets Pads and the Monitor mode after it keeps Pads", () => {
    const rig = running("monitor", { ecg: { ecg1Lead: "III" } });
    turnTo(rig, "manual");
    expect(ecgOf(rig).ecg1).toBe("pads");
    turnTo(rig, "monitor");
    expect(ecgOf(rig).ecg1).toBe("pads");
  });

  it("D3-ECG-009 EC04 entering Pacer sets lead II and leaving Pacer restores the choice in force before the entry", () => {
    const rig = running("monitor", { ecg: { ecg1Lead: "III" } });
    turnTo(rig, "pacer");
    expect(ecgOf(rig).ecg1).toBe("II");
    turnTo(rig, "monitor");
    expect(ecgOf(rig)).toMatchObject({ ecg1: "III", ecg1Saved: undefined });
  });

  it("D3-ECG-009 leaving AED restores the choice before AED, also towards Pacer and Manual Defib", () => {
    const rig = running("monitor", { ecg: { ecg1Lead: "III" } });
    turnTo(rig, "aed");
    expect(ecgOf(rig).ecg1).toBe("pads");
    turnTo(rig, "monitor");
    expect(ecgOf(rig).ecg1).toBe("III");
    turnTo(rig, "aed");
    turnTo(rig, "pacer");
    expect(ecgOf(rig)).toMatchObject({ ecg1: "II", ecg1Saved: "III" });
    turnTo(rig, "aed");
    expect(ecgOf(rig)).toMatchObject({ ecg1: "pads", ecg1Saved: "III" });
    turnTo(rig, "manual");
    expect(ecgOf(rig)).toMatchObject({ ecg1: "pads", ecg1Saved: undefined });
  });

  it("D3-ECG-009 a lead chosen with the key inside Pacer mode is not restored: the choice before the entry is", () => {
    const rig = running("pacer");
    tap(rig, "lead");
    expect(ecgOf(rig).ecg1).toBe("III");
    turnTo(rig, "monitor");
    expect(ecgOf(rig).ecg1).toBe("II");
  });

  it("D3-ECG-009 PW08 PW10 a cancelled switch-off into Pacer keeps the choice before the entry: the exit of the mode restored it and the entry took it again", () => {
    const rig = running("monitor", { ecg: { ecg1Lead: "III" } });
    turnTo(rig, "pacer");
    turnTo(rig, "off");
    rig.advance(3000);
    expect(ecgOf(rig)).toMatchObject({ ecg1: "III", ecg1Saved: undefined });
    turnTo(rig, "pacer");
    expect(ecgOf(rig)).toMatchObject({ ecg1: "II", ecg1Saved: "III" });
    turnTo(rig, "monitor");
    expect(ecgOf(rig).ecg1).toBe("III");
  });

  it("D3-ECG-009 PW08 PW10 a cancelled switch-off into Manual Defib: Pads again", () => {
    const rig = running("manual");
    turnTo(rig, "off");
    rig.advance(2000);
    turnTo(rig, "manual");
    expect(ecgOf(rig).ecg1).toBe("pads");
  });

  it("D3-ECG-009 PW14 PW15 a loss of power in Pacer mode and a restart less than 60 s later keep the choice before the entry", () => {
    const rig = running("monitor", { ecg: { ecg1Lead: "III" } });
    turnTo(rig, "pacer");
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.send({ type: "server.setBattery", level: "absent", source: "instructor" });
    expect(rig.power()).toBe("noPower");
    expect(ecgOf(rig).ecg1).toBe("III");
    rig.advance(10_000);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    rig.advance(4000);
    expect(rig.power()).toBe("on");
    expect(ecgOf(rig)).toMatchObject({ ecg1: "II", ecg1Saved: "III" });
    turnTo(rig, "monitor");
    expect(ecgOf(rig).ecg1).toBe("III");
  });

  it("D3-ECG-009 D3-PWR-091 a new switch-on takes the profile again: the ECG1 choice, the saved choice and the gains start fresh", () => {
    const rig = running("pacer", { ecg: { ecg1Lead: "III" } });
    tap(rig, "gain");
    turnTo(rig, "off");
    rig.advance(12_500);
    turnTo(rig, "monitor");
    rig.advance(4000);
    expect(ecgOf(rig)).toMatchObject({ ecg1: "III", ecg1Saved: undefined, gain1: "x1" });
  });

  it("D3-ECG-009 D3-PWR-070 the access that asks first keeps Monitor mode and the ECG1 choice until it is granted; the grant enters Manual Defib with Pads", () => {
    const rig = running("monitor", { therapyAccess: "confirmed" });
    turnTo(rig, "manual");
    expect(rig.snapshot().context.dialog).toBeDefined();
    expect(ecgOf(rig).ecg1).toBe("II");
    rig.send({ type: "access.granted", mode: "manual" });
    expect(ecgOf(rig).ecg1).toBe("pads");
  });

  it("D3-ECG-009 D3-PWR-070 a turn from AED to Manual Defib with the access asking runs the exit of AED, enters Monitor mode and asks: the choice before AED is back until the grant", () => {
    const rig = running("monitor", { therapyAccess: "confirmed", ecg: { ecg1Lead: "III" } });
    turnTo(rig, "aed");
    expect(ecgOf(rig).ecg1).toBe("pads");
    turnTo(rig, "manual");
    expect(ecgOf(rig)).toMatchObject({ ecg1: "III", ecg1Saved: undefined });
    rig.send({ type: "access.granted", mode: "manual" });
    expect(ecgOf(rig).ecg1).toBe("pads");
  });

  it("D3-ECG-009 switching on with the knob at Manual Defib and the access asking: Monitor mode first, the profile lead; the grant sets Pads", () => {
    const rig = running("manual", { therapyAccess: "confirmed" });
    expect(rig.snapshot().context.dialog).toBeDefined();
    expect(ecgOf(rig).ecg1).toBe("II");
    rig.send({ type: "access.granted", mode: "manual" });
    expect(ecgOf(rig).ecg1).toBe("pads");
  });

  it("D3-ECG-050 EC03 EC04 a mode change that changes ECG1 starts a relearn with an HR hold; one that does not change it does not", () => {
    const rig = running("monitor");
    showPatient(
      rig,
      patientWith({ attachments: { pads: true, ecgLeads: { set: "limb3", off: [] } } }),
    );
    rig.send({ type: "server.setTherapyCable", connected: true, source: "instructor" });
    rig.advance(30_000);
    expect(factsOf(rig).ecg1Valid).toBe(true);
    turnTo(rig, "manual");
    expect(rig.snapshot().context.monitoring.ecg.learning).toBe(true);
    rig.advance(30_000);
    turnTo(rig, "monitor");
    expect(rig.snapshot().context.monitoring.ecg.learning).toBe(false);
  });
});

describe("MonitorD3 ECG menus in AED mode (D3-ECG-105)", () => {
  it("D3-ECG-105 OQ-2189 in AED mode the menus do not open and the focus does not stop on the parameter blocks", () => {
    const rig = running("aed");
    tap(rig, "menu");
    expect(panelOf(rig)).toBeUndefined();
    expect(cursorOrder(rig).some((id) => id.endsWith("Block"))).toBe(false);
    expect(cursorOrder(rig)).toEqual(["ecg1Gain", "category"]);
  });
});

describe("MonitorD3 ECG at switch-on from the profile (D3-SET-100 to D3-SET-116)", () => {
  it("D3-SET-100 D3-SET-101 D3-SET-102 D3-SET-103 D3-SET-104 a non-factory profile gives Lead Set, the leads, the gain and the sweep at every switch-on", () => {
    const rig = running("monitor", {
      ecg: { leadSet: "fiveLead", ecg1Lead: "aVR", ecg2Lead: "III", gain: "x4", sweepMmPerS: 50 },
    });
    expect(ecgOf(rig)).toMatchObject({
      leadSet: "fiveLead",
      ecg1: "aVR",
      ecg2: "III",
      gain1: "x4",
      gain2: "x1",
      sweepMmPerS: 50,
    });
  });

  it("D3-SET-105 D3-SET-106 D3-SET-107 D3-SET-108 D3-SET-109 a non-factory profile gives the bandwidth, the QRS volume, Paced and Arrhythmia", () => {
    const rig = running("monitor", {
      ecg: { bandwidth: "monitor", qrsVolume: 9, paced: true, arrhythmia: true },
    });
    expect(ecgOf(rig)).toMatchObject({
      filter: "monitor",
      qrsVolume: 9,
      paced: true,
      arrhythmia: true,
    });
  });

  it("D3-SET-110 D3-SET-111 D3-SET-112 D3-SET-113 D3-SET-114 D3-SET-115 D3-SET-116 a non-factory profile gives the thresholds, and the category in force decides which extreme is used", () => {
    const rig = running("monitor", {
      ecg: {
        asystoleDelayS: 8,
        vtachRateBpm: 150,
        vbrdRateBpm: 30,
        extremeTachyAduBpm: 200,
        extremeTachyPedBpm: 220,
        extremeBradyAduBpm: 25,
        extremeBradyPedBpm: 60,
      },
    });
    expect(factsOf(rig).thresholds).toEqual({
      asystoleDelayS: 8,
      vtachRateBpm: 150,
      vbrdRateBpm: 30,
      extremeTachyBpm: 200,
      extremeBradyBpm: 25,
    });
    rig.send({ type: "category.set", category: "pediatric" });
    expect(factsOf(rig).thresholds).toMatchObject({ extremeTachyBpm: 220, extremeBradyBpm: 60 });
  });

  it("D3-PWR-091 D3-SET-003 an ECG change in a menu or with a key lasts until switch-off; the profile is never written", () => {
    const rig = running("monitor");
    const profile = rig.snapshot().context.profile;
    tap(rig, "gain");
    tap(rig, "lead");
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...rig.snapshot().context.traineeSettings,
        ecg: { ...ecgOf(rig), sweepMmPerS: 50, qrsVolume: 5, arrhythmia: true },
      },
    });
    expect(ecgOf(rig)).toMatchObject({
      gain1: "x2",
      ecg1: "III",
      sweepMmPerS: 50,
      qrsVolume: 5,
      arrhythmia: true,
    });
    expect(rig.snapshot().context.profile).toBe(profile);
    turnTo(rig, "aed");
    turnTo(rig, "monitor");
    expect(ecgOf(rig)).toMatchObject({ gain1: "x2", sweepMmPerS: 50 });
    turnTo(rig, "off");
    rig.advance(12_500);
    turnTo(rig, "monitor");
    expect(ecgOf(rig)).toMatchObject({
      gain1: "x1",
      ecg1: "II",
      sweepMmPerS: 25,
      qrsVolume: 2,
      arrhythmia: false,
    });
  });

  it("D3-PWR-034 a restart less than 60 s after a loss of power keeps the ECG settings in force (they are trainee settings)", () => {
    const rig = running("monitor");
    tap(rig, "gain");
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.send({ type: "server.setBattery", level: "absent", source: "instructor" });
    rig.advance(5000);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    rig.advance(4000);
    expect(ecgOf(rig).gain1).toBe("x2");
  });

  it("D3-ECG-009 a device that never switched on holds the profile's settings as its initial ones", () => {
    const rig = createRig({ setup: withMains(true) });
    rigs.push(rig);
    expect(ecgOf(rig)).toMatchObject({ ecg1: "II", gain1: "x1", leadSet: "threeLead" });
  });
});
