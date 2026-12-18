import { describe, expect, it } from "vitest";

import type { ElectrodeId } from "@openresus/protocol";

import { monitorViewOf, noMonitorViewOf } from "./monitor-view.js";
import { IDLE_MONITORING, withQrs } from "./monitoring-state.js";
import { monitoringAt, settingsWith, viewOf } from "./monitoring.test-support.js";
import { monitoredPatient, patientWith } from "./patient.test-support.js";

import type { MonitorView } from "./monitor-view.js";
import type { PatientOverrides } from "./patient.test-support.js";

function view(overrides: PatientOverrides = {}, untilMs = 30_000): MonitorView {
  const patient = monitoredPatient(overrides);
  return viewOf(monitoringAt(patient, untilMs), patient);
}

function leads(
  set: "none" | "limb3" | "limb5" | "twelveLead",
  ...off: readonly ElectrodeId[]
): PatientOverrides {
  return { attachments: { ecgLeads: { set, off: [...off] } } };
}

describe("MonitorB8 monitor view: the ECG rows", () => {
  it("B8-ECG-010 B8-ECG-011 the first ECG row shows ECG 1 and the second ECG 2, with the label of the lead shown", () => {
    const { ecg } = view();
    expect(ecg.map((row) => [row.lead, row.empty, row.flat, row.message])).toEqual([
      ["II", false, false, undefined],
      ["V1", false, false, undefined],
    ]);
  });

  it("B8-ECG-018 before the first valid lead every ECG row is flat without text", () => {
    const { ecg } = view(leads("none"));
    expect(ecg.map((row) => [row.flat, row.message])).toEqual([
      [true, undefined],
      [true, undefined],
    ]);
  });

  it("B8-ECG-003 with the 3-wire cable only ECG 1 has a label and a trace: the ECG 2 row is empty", () => {
    const { ecg } = view(leads("limb3"));
    expect(ecg.map((row) => row.empty)).toEqual([false, true]);
  });

  it("B8-ECG-041 an electrode off with a limb lead still valid shows the text of the first electrode on the ECG 1 row only", () => {
    const { ecg } = view(leads("limb5", "RL", "V"));
    expect(ecg[0].message).toBe("leadOffRl");
    expect(ecg[1].message).toBeUndefined();
  });

  it.each<readonly [string, "limb3" | "limb5" | "twelveLead", readonly ElectrodeId[], string]>([
    ["RA", "limb5", ["RA"], "leadOffRa"],
    ["LA", "limb5", ["LA"], "leadOffLa"],
    ["LL", "limb5", ["LL"], "leadOffLl"],
    ["V", "limb5", ["V"], "leadOffV"],
    ["V1", "twelveLead", ["V1"], "leadOffV1"],
    ["V6", "twelveLead", ["V6"], "leadOffV6"],
  ])("B8-ECG-041 B8-MSG-015 electrode %s off gives the message %s", (_name, set, off, key) => {
    expect(view(leads(set, ...off)).ecg[0].message).toBe(key);
  });

  it("B8-ECG-041 a row whose own lead is lost shows the flat line while the others run", () => {
    const { ecg } = view(leads("limb5", "V"));
    expect(ecg.map((row) => row.flat)).toEqual([false, true]);
  });

  it("B8-ECG-042 armed and no limb lead valid: Leads off on every ECG row, all rows flat", () => {
    const gone = patientWith({ ...leads("limb5", "RA", "LA") });
    const state = monitoringAt((at) => (at < 10_000 ? monitoredPatient() : gone), 10_000);
    const result = viewOf(state, gone);
    expect(result.ecg.map((row) => [row.message, row.flat])).toEqual([
      ["leadsOffWave", true],
      ["leadsOffWave", true],
    ]);
  });

  it("B8-ECG-042 the lead set changing to none after a valid lead gives Leads off", () => {
    const none = patientWith(leads("none"));
    const state = monitoringAt((at) => (at < 10_000 ? monitoredPatient() : none), 10_000);
    const result = viewOf(state, none);
    expect(result.ecg.map((row) => [row.message, row.flat])).toEqual([
      ["leadsOffWave", true],
      ["leadsOffWave", true],
    ]);
  });

  it("B8-ECG-005 the label of ECG 1 follows the fallback lead", () => {
    const patient = monitoredPatient(leads("limb3", "RA"));
    const state = monitoringAt(patient, 3000);
    expect(viewOf(state, patient).ecg[0].lead).toBe("III");
  });

  it("B8-ECG-005 B8-ECG-041 OQ-1442 Lead changed shows for 10 s when no electrode text applies; an electrode text comes first (OQ-1442)", () => {
    const first = monitoredPatient();
    const settings = settingsWith({ ecg: { ...settingsWith().ecg, ecg1Lead: "aVL" } });
    const changed = monitoredPatient({ attachments: { ecgLeads: { set: "limb3", off: [] } } });
    const state = monitoringAt((at) => (at <= 3000 ? first : changed), 5000, settings);
    expect(viewOf(state, changed, settings).ecg[0]).toMatchObject({
      lead: "II",
      message: "leadChanged",
    });
    const later = monitoringAt((at) => (at <= 3000 ? first : changed), 15_000, settings);
    expect(viewOf(later, changed, settings).ecg[0].message).toBeUndefined();
    const withElectrode = monitoredPatient({
      attachments: { ecgLeads: { set: "limb5", off: ["LL"] } },
    });
    const stateEl = monitoringAt((at) => (at <= 3000 ? first : withElectrode), 5000, settings);
    expect(viewOf(stateEl, withElectrode, settings).ecg[0]).toMatchObject({
      lead: "I",
      message: "leadOffLl",
    });
  });
});

describe("MonitorB8 monitor view: the HR window", () => {
  it("B8-ECG-020 B8-ECG-024 the source label is ECG while the ECG is valid with AUTO", () => {
    const { hr } = view({}, 4000);
    expect(hr.source).toBe("ecg");
    expect(hr.value).toBeUndefined();
  });

  it("B8-ECG-025 the setting Pleth uses only the pulse rate and the setting ECG only the ECG", () => {
    const patient = monitoredPatient();
    const pleth = settingsWith({ ecg: { ...settingsWith().ecg, primaryHrSource: "pleth" } });
    const state = monitoringAt(patient, 12_000, pleth);
    expect(viewOf(state, patient, pleth).hr).toMatchObject({ source: "pleth", value: 60 });
    const ecg = settingsWith({ ecg: { ...settingsWith().ecg, primaryHrSource: "ecg" } });
    const noEcg = monitoredPatient(leads("none"));
    expect(viewOf(monitoringAt(noEcg, 12_000, ecg), noEcg, ecg).hr).toMatchObject({
      source: "ecg",
      value: undefined,
    });
  });

  it("B8-ECG-027 OQ-1443 the heart of the beat source shows in the HR window while ECG beats come and in the SpO2 window for pleth beats", () => {
    const patient = monitoredPatient();
    const ecgState = withQrs(monitoringAt(patient, 12_000), 11_500);
    expect(viewOf(ecgState, patient).hr.heart).toBe(true);
    expect(viewOf(ecgState, patient).spo2.heart).toBe(false);
    const silent = monitoringAt(patient, 12_000);
    expect(viewOf(silent, patient).hr.heart).toBe(false);
    const pleth = settingsWith({ ecg: { ...settingsWith().ecg, beatSource: "pleth" } });
    const plethState = monitoringAt(patient, 12_000, pleth);
    expect(viewOf(plethState, patient, pleth).spo2.heart).toBe(true);
    expect(viewOf(plethState, patient, pleth).hr.heart).toBe(false);
  });
});

describe("MonitorB8 monitor view: the windows and rows of the other sensors", () => {
  it("B8-SPO-001 B8-SPO-004 the SpO2 window shows value, pulse rate and asterisks 8 s after the probe is on", () => {
    expect(view({}, 7000).spo2).toMatchObject({ value: undefined, stars: 0 });
    expect(view({}, 8000).spo2).toMatchObject({ value: 97, pr: 60, stars: 3 });
  });

  it("B8-SPO-006 the pleth row is flat for 2 s after the probe is put on and runs afterwards", () => {
    expect(view({}, 1000).pleth.flat).toBe(true);
    expect(view({}, 2000).pleth.flat).toBe(false);
    expect(view({ flags: { pulsePresent: false } }, 5000).pleth.flat).toBe(true);
  });

  it("B8-CO2-006 OQ-1445 Over scale shows while the plateau is above the scale and the capnogram runs", () => {
    expect(view({ vitals: { etco2: 55 } }, 30_000).capnogram.message).toBe("co2OverScale");
    expect(view({ vitals: { etco2: 50 } }, 30_000).capnogram.message).toBeUndefined();
    expect(view({ vitals: { etco2: 55 } }, 10_000).capnogram.message).toBeUndefined();
    const wide = settingsWith({ co2: { ...settingsWith().co2, scaleMaxMmHg: 75 } });
    const patient = monitoredPatient({ vitals: { etco2: 55 } });
    expect(
      viewOf(monitoringAt(patient, 30_000, wide), patient, wide).capnogram.message,
    ).toBeUndefined();
  });

  it("B8-CO2-001 the capnogram is flat and Calibrating shows for 20 s", () => {
    const result = view({}, 19_000);
    expect(result.capnogram.flat).toBe(true);
    expect(result.co2.message).toBe("co2Calibrating");
    expect(view({}, 21_000).capnogram.flat).toBe(false);
  });

  it("B8-TMP-005 Measurement Off shows Off in the value field and no message; On restores the value and the messages", () => {
    const patient = monitoredPatient();
    const off = settingsWith({ temperature: { measurement: false, label: "T1" } });
    const state = monitoringAt(patient, 5000, off);
    expect(viewOf(state, patient, off).temperature).toEqual({
      value: 36.8,
      off: true,
      message: undefined,
    });
    expect(viewOf(state, patient).temperature).toEqual({
      value: 36.8,
      off: false,
      message: undefined,
    });
    const removed = monitoredPatient({ attachments: { tempProbe: false } });
    const gone = monitoringAt((at) => (at < 5000 ? patient : removed), 6000, off);
    expect(viewOf(gone, removed, off).temperature.message).toBeUndefined();
    expect(viewOf(gone, removed).temperature.message).toBe("noTempSensor");
  });

  it("B8-SCR-095 a monitor that has measured nothing shows no value, flat lines and no text", () => {
    const quiet = noMonitorViewOf(settingsWith());
    expect(quiet.hr.value).toBeUndefined();
    expect(quiet.ecg.map((row) => row.flat)).toEqual([true, true]);
    expect(
      monitorViewOf({ state: IDLE_MONITORING, settings: settingsWith(), patient: undefined })
        .capnogram.flat,
    ).toBe(true);
  });
});
