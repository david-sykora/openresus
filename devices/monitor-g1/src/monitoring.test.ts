import { describe, expect, it } from "vitest";

import type { EcgLeads, PatientSnapshot } from "@openresus/protocol";

import {
  capnogramAvailable,
  ecgSourceAvailable,
  leadIiSourceAvailable,
  padsSourceAvailable,
  plethAvailable,
  readingsOf,
  sourcesOf,
} from "./machine/index.js";
import { startMachine } from "./machine.test-support.js";
import { monitoredPatient, patientWith } from "./patient.test-support.js";

import type { PatientOverrides } from "./patient.test-support.js";

/** A machine that has the snapshot of a patient. */
function machineWith(overrides?: PatientOverrides): ReturnType<typeof startMachine> {
  const started = startMachine();
  started.actor.send({ type: "patient.updated", snapshot: monitoredPatient(overrides) });
  return started;
}

describe("MonitorG1 lead choice", () => {
  it("G1-ECG-001 G1-ECG-002 the lead is Pads at the start, a press chooses that source at once and a press on the pressed button changes nothing", () => {
    const { actor, actions } = machineWith();
    expect(actor.getSnapshot().context.ecgSource).toBe("pads");
    actor.send({ type: "lead.select", source: "ii" });
    expect(actor.getSnapshot().context.ecgSource).toBe("ii");
    const before = actor.getSnapshot().context;
    actor.send({ type: "lead.select", source: "ii" });
    expect(actor.getSnapshot().context).toBe(before);
    actor.send({ type: "lead.select", source: "pads" });
    expect(actor.getSnapshot().context.ecgSource).toBe("pads");
    // G1-PLT-015: the lead choice is local and sends nothing.
    expect(actions.map((action) => action.type)).toEqual(["powerChanged"]);
  });

  it("G1-ECG-002 the choice is kept while the snapshots change and the chosen source becomes available or not, and every start begins at Pads", () => {
    const { actor } = machineWith();
    actor.send({ type: "lead.select", source: "ii" });
    actor.send({ type: "patient.updated", snapshot: patientWith() });
    actor.send({ type: "patient.updated", snapshot: monitoredPatient() });
    expect(actor.getSnapshot().context.ecgSource).toBe("ii");
    expect(startMachine().actor.getSnapshot().context.ecgSource).toBe("pads");
  });
});

describe("MonitorG1 sources", () => {
  it("G1-ECG-003 G1-PLT-002 Pads is available while the pads are attached and nothing is available before the first snapshot", () => {
    expect(padsSourceAvailable(patientWith({ attachments: { pads: true } }))).toBe(true);
    expect(padsSourceAvailable(patientWith())).toBe(false);
    expect(padsSourceAvailable(undefined)).toBe(false);
    expect(ecgSourceAvailable(undefined, "pads")).toBe(false);
    expect(ecgSourceAvailable(undefined, "ii")).toBe(false);
    expect(plethAvailable(undefined)).toBe(false);
    expect(capnogramAvailable(undefined)).toBe(false);
    expect(sourcesOf(startMachine().actor.getSnapshot().context)).toEqual({
      ecg: false,
      pleth: false,
      capnogram: false,
    });
  });

  it("G1-ECG-003 OQ-2531 II needs the ECG cable and the electrodes RA and LL; the other electrodes and the pads do not matter", () => {
    const cable = (ecgLeads: EcgLeads): PatientSnapshot =>
      patientWith({ attachments: { ecgLeads, pads: true } });
    expect(leadIiSourceAvailable(undefined)).toBe(false);
    expect(leadIiSourceAvailable(cable({ set: "none", off: [] }))).toBe(false);
    expect(leadIiSourceAvailable(cable({ set: "limb3", off: [] }))).toBe(true);
    expect(leadIiSourceAvailable(cable({ set: "limb5", off: [] }))).toBe(true);
    expect(leadIiSourceAvailable(cable({ set: "twelveLead", off: [] }))).toBe(true);
    expect(leadIiSourceAvailable(cable({ set: "limb3", off: ["RA"] }))).toBe(false);
    expect(leadIiSourceAvailable(cable({ set: "limb3", off: ["LL"] }))).toBe(false);
    expect(leadIiSourceAvailable(cable({ set: "limb5", off: ["LA", "RL", "V"] }))).toBe(true);
  });
});

describe("MonitorG1 pleth and capnogram availability", () => {
  it("G1-SPO-001 OQ-2531 the pleth needs the probe, a pulse and an spo2 value; a probe without a pulse is not a flat trace but a missing source", () => {
    expect(plethAvailable(monitoredPatient())).toBe(true);
    expect(plethAvailable(monitoredPatient({ attachments: { spo2Probe: false } }))).toBe(false);
    expect(plethAvailable(monitoredPatient({ flags: { pulsePresent: false } }))).toBe(false);
    expect(plethAvailable(monitoredPatient({ vitals: { spo2: null } }))).toBe(false);
    expect(plethAvailable(monitoredPatient({ vitals: { spo2: 0 } }))).toBe(true);
  });

  it("G1-CO2-001 the capnogram is available while the sampling line is attached, whatever the vitals are", () => {
    expect(capnogramAvailable(monitoredPatient())).toBe(true);
    expect(capnogramAvailable(monitoredPatient({ vitals: { etco2: null, rr: null } }))).toBe(true);
    expect(capnogramAvailable(monitoredPatient({ attachments: { co2Line: false } }))).toBe(false);
  });

  it("G1-ECG-003 the sources follow the chosen lead: the pads alone make Pads available and II missing, the cable alone the reverse", () => {
    const { actor } = machineWith({
      attachments: { ecgLeads: { set: "none", off: [] } },
    });
    expect(sourcesOf(actor.getSnapshot().context).ecg).toBe(true);
    actor.send({ type: "lead.select", source: "ii" });
    expect(sourcesOf(actor.getSnapshot().context).ecg).toBe(false);
    actor.send({
      type: "patient.updated",
      snapshot: monitoredPatient({ attachments: { pads: false } }),
    });
    expect(sourcesOf(actor.getSnapshot().context).ecg).toBe(true);
    actor.send({ type: "lead.select", source: "pads" });
    expect(sourcesOf(actor.getSnapshot().context).ecg).toBe(false);
  });
});

describe("MonitorG1 readings", () => {
  it("G1-ECG-007 G1-SPO-003 G1-SPO-004 G1-CO2-003 G1-CO2-004 with every source available each number is the vital of the snapshot: HR and PR the heart rate, RR the respiration rate", () => {
    const { actor } = machineWith({ vitals: { hr: 91, spo2: 94, etco2: 33, rr: 14 } });
    expect(readingsOf(actor.getSnapshot().context)).toEqual({
      hr: 91,
      spo2: 94,
      pulse: 91,
      etco2: 33,
      rr: 14,
    });
  });

  it("G1-ECG-007 G1-PLT-002 HR is missing without the chosen source, with a null hr and before the first snapshot; asystole shows 0", () => {
    const { actor } = machineWith({ vitals: { hr: 0 } });
    expect(readingsOf(actor.getSnapshot().context).hr).toBe(0);
    actor.send({ type: "lead.select", source: "ii" });
    expect(readingsOf(actor.getSnapshot().context).hr).toBe(0);
    actor.send({
      type: "patient.updated",
      snapshot: monitoredPatient({ attachments: { ecgLeads: { set: "none", off: [] } } }),
    });
    expect(readingsOf(actor.getSnapshot().context).hr).toBeUndefined();
    actor.send({ type: "patient.updated", snapshot: monitoredPatient({ vitals: { hr: null } }) });
    expect(readingsOf(actor.getSnapshot().context).hr).toBeUndefined();
    expect(readingsOf(startMachine().actor.getSnapshot().context)).toEqual({
      hr: undefined,
      spo2: undefined,
      pulse: undefined,
      etco2: undefined,
      rr: undefined,
    });
  });

  it("G1-SPO-003 G1-SPO-004 OQ-2532 SpO2 and PR are missing without the probe or without a pulse; the heart rate of the ECG stays", () => {
    const withoutProbe = machineWith({ attachments: { spo2Probe: false } });
    expect(readingsOf(withoutProbe.actor.getSnapshot().context)).toMatchObject({
      hr: 80,
      spo2: undefined,
      pulse: undefined,
      etco2: 38,
      rr: 16,
    });
    const withoutPulse = machineWith({ flags: { pulsePresent: false }, vitals: { hr: 0 } });
    expect(readingsOf(withoutPulse.actor.getSnapshot().context)).toMatchObject({
      hr: 0,
      spo2: undefined,
      pulse: undefined,
    });
  });

  it("G1-SPO-004 PR is missing when hr is null even though the pleth is available", () => {
    const { actor } = machineWith({ vitals: { hr: null } });
    expect(readingsOf(actor.getSnapshot().context)).toMatchObject({
      spo2: 98,
      pulse: undefined,
    });
  });

  it("G1-CO2-003 G1-CO2-004 EtCO2 and RR are missing without the sampling line or with a null vital; 0 is a value", () => {
    const withoutLine = machineWith({ attachments: { co2Line: false } });
    expect(readingsOf(withoutLine.actor.getSnapshot().context)).toMatchObject({
      etco2: undefined,
      rr: undefined,
      spo2: 98,
    });
    const zero = machineWith({ vitals: { etco2: 0, rr: 0 } });
    expect(readingsOf(zero.actor.getSnapshot().context)).toMatchObject({ etco2: 0, rr: 0 });
    const nulls = machineWith({ vitals: { etco2: null, rr: null } });
    expect(readingsOf(nulls.actor.getSnapshot().context)).toMatchObject({
      etco2: undefined,
      rr: undefined,
    });
  });

  it("G1-ECG-007 no averaging, no hold and no smoothing: every new snapshot replaces the numbers at once", () => {
    const { actor } = machineWith({ vitals: { hr: 60 } });
    expect(readingsOf(actor.getSnapshot().context).hr).toBe(60);
    actor.send({ type: "patient.updated", snapshot: monitoredPatient({ vitals: { hr: 180 } }) });
    expect(readingsOf(actor.getSnapshot().context).hr).toBe(180);
    actor.send({ type: "patient.updated", snapshot: monitoredPatient({ vitals: { hr: 40 } }) });
    expect(readingsOf(actor.getSnapshot().context).hr).toBe(40);
  });
});
