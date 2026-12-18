import { describe, expect, it } from "vitest";

import { click, dialPress, rotate, send, sendPatient, snapshotOf } from "./harness.test-support.js";
import {
  monitoredPatient,
  monitoringOf,
  monitoringRig,
  patientWith,
  qrsNow,
  technicalKeys,
  toneGains,
} from "./monitoring-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

function messages(harness: Harness): readonly string[] {
  return technicalKeys(harness).filter((key) => key !== "ecgElectrodeLoose");
}

describe("the SpO2 channel", () => {
  it("C3-SPO-004 SP01 shows `Oxi: Calibrating` and the bars for 10 s after the sensor was put on, then the values", () => {
    const harness = monitoringRig({ attachments: { spo2Probe: false } });
    expect(messages(harness)).toEqual([]);
    sendPatient(harness, monitoredPatient());
    expect(messages(harness)).toContain("oxiCalibrating");
    expect(monitoringOf(harness).spo2).toMatchObject({
      phase: "calibrating",
      values: { spo2: undefined },
    });
    harness.clock.advanceBy(9999);
    expect(monitoringOf(harness).spo2.phase).toBe("calibrating");
    harness.clock.advanceBy(1);
    expect(messages(harness)).not.toContain("oxiCalibrating");
    expect(monitoringOf(harness).spo2).toMatchObject({
      phase: "measuring",
      seen: true,
      values: { spo2: 97, pr: 60 },
    });
  });

  it("C3-SPO-004 starts the ready time at switch-on when the sensor is already on the patient", () => {
    const harness = monitoringRig({});
    expect(monitoringOf(harness).spo2.phase).toBe("calibrating");
    expect(messages(harness)).toContain("oxiCalibrating");
  });

  it("C3-SPO-006 C3-SPO-014 redraws SpO2 and PR once per second as the mean over the averaging time", () => {
    const harness = monitoringRig({});
    harness.clock.advanceBy(10_000);
    sendPatient(harness, monitoredPatient({ vitals: { spo2: 89, hr: 90 } }));
    harness.clock.advanceBy(1000);
    expect(monitoringOf(harness).spo2.values.spo2).toBe(Math.round((97 + 89) / 2));
    harness.clock.advanceBy(7000);
    expect(monitoringOf(harness).spo2.values).toEqual({ spo2: 89, pr: 90 });
  });

  it("C3-SPO-009 SP04 shows `Oxi sensor loose` after a valid reading and removes it when the sensor is back (SP06)", () => {
    const harness = monitoringRig({});
    harness.clock.advanceBy(10_000);
    sendPatient(harness, monitoredPatient({ attachments: { spo2Probe: false } }));
    expect(messages(harness)).toContain("oxiSensorLoose");
    expect(monitoringOf(harness).spo2.values).toEqual({ spo2: undefined, pr: undefined });
    sendPatient(harness, monitoredPatient());
    expect(messages(harness)).not.toContain("oxiSensorLoose");
    expect(messages(harness)).toContain("oxiCalibrating");
  });

  it("C3-SPO-009 SP05 shows no text when the sensor comes off before a valid reading", () => {
    const harness = monitoringRig({});
    harness.clock.advanceBy(4000);
    sendPatient(harness, monitoredPatient({ attachments: { spo2Probe: false } }));
    expect(messages(harness)).toEqual([]);
    expect(monitoringOf(harness).spo2.phase).toBe("noSensor");
  });

  it("C3-SPO-009 SP07 SP08 shows `Oxi: Low perfusion` below 0.3 % and keeps the values", () => {
    const harness = monitoringRig({});
    harness.clock.advanceBy(10_000);
    sendPatient(harness, monitoredPatient({ vitals: { perfusionIndex: 0.2 } }));
    expect(messages(harness)).toContain("oxiLowPerfusion");
    harness.clock.advanceBy(1000);
    expect(monitoringOf(harness).spo2.values.spo2).toBe(97);
    sendPatient(harness, monitoredPatient());
    expect(messages(harness)).not.toContain("oxiLowPerfusion");
  });

  it("C3-SPO-010 SP11 flashes the heart symbol in the SpO2 colour and sounds the pulse tone while no valid ECG drives the HR", () => {
    const harness = monitoringRig({ attachments: { ecgLeads: { set: "none", off: [] } } });
    harness.clock.advanceBy(10_000);
    click(harness, "soft1");
    click(harness, "soft1");
    send(harness, { type: "patient.pulseBeat", at: harness.clock.now() });
    expect(monitoringOf(harness).ecg.heart).toBe("spo2");
    expect(toneGains(harness)).toEqual([0.4]);
    harness.clock.advanceBy(200);
    expect(monitoringOf(harness).ecg.heart).toBe("off");
  });

  it("C3-SPO-010 gives the pulse neither heart nor tone while a valid ECG drives the HR", () => {
    const harness = monitoringRig({});
    harness.clock.advanceBy(10_000);
    click(harness, "soft1");
    click(harness, "soft1");
    send(harness, { type: "patient.pulseBeat", at: harness.clock.now() });
    expect(monitoringOf(harness).ecg.heart).toBe("off");
    expect(toneGains(harness)).toEqual([]);
    qrsNow(harness);
    expect(toneGains(harness)).toEqual([0.4]);
  });

  it("C3-SPO-007 C3-SPO-008 C3-ECG-033 MO13 shows the Not Implemented notice on the first row and on Fast averaging and Sens. Normal and keeps the menu open", () => {
    const harness = monitoringRig({});
    rotate(harness, 1, 6);
    dialPress(harness);
    const notices = (): number => harness.events.filter((type) => type === "notice.show").length;
    dialPress(harness);
    expect(notices()).toBe(1);
    rotate(harness, 1);
    dialPress(harness);
    expect(notices()).toBe(2);
    rotate(harness, 1);
    dialPress(harness);
    expect(notices()).toBe(3);
    expect(snapshotOf(harness).context.ui.menu).toBeDefined();
    rotate(harness, 1);
    dialPress(harness);
    expect(notices()).toBe(3);
  });

  it("C3-SPO-013 SP13 sets the sweep of the pleth with the sweep row and closes the menu", () => {
    const harness = monitoringRig({});
    rotate(harness, 1, 3);
    dialPress(harness);
    rotate(harness, 1);
    dialPress(harness);
    rotate(harness, 1);
    dialPress(harness);
    expect(monitoringOf(harness).display.plethSpeed).toBe(50);
    expect(monitoringOf(harness).display.ecgSpeed).toBe(25);
    expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
  });
});

describe("the CO2 channel", () => {
  it("C3-CO2-001 shows `No Sensor` until a sensor has been on and nothing else", () => {
    const harness = monitoringRig();
    expect(monitoringOf(harness).co2.phase).toBe("noSensor");
    expect(messages(harness)).toEqual([]);
  });

  it("C3-CO2-002 CO01 CO02 is ready 5 s after the sensor was put on and shows the value at the end of an exhalation", () => {
    const harness = monitoringRig();
    sendPatient(harness, patientWith({ attachments: { co2Line: true } }));
    expect(monitoringOf(harness).co2.phase).toBe("starting");
    harness.clock.advanceBy(4999);
    expect(monitoringOf(harness).co2.phase).toBe("starting");
    harness.clock.advanceBy(1);
    expect(monitoringOf(harness).co2).toMatchObject({
      phase: "measuring",
      seen: true,
      value: undefined,
    });
    send(harness, { type: "patient.breathEnd" });
    expect(monitoringOf(harness).co2.value).toBe(38);
  });

  it("C3-CO2-003 CO06 updates the value at the end of each exhalation and at least every 10 s", () => {
    const harness = monitoringRig({});
    harness.clock.advanceBy(5000);
    harness.clock.advanceBy(9999);
    expect(monitoringOf(harness).co2.value).toBeUndefined();
    harness.clock.advanceBy(1);
    expect(monitoringOf(harness).co2.value).toBe(38);
    sendPatient(harness, monitoredPatient({ vitals: { etco2: 45 } }));
    expect(monitoringOf(harness).co2.value).toBe(38);
    send(harness, { type: "patient.breathEnd" });
    expect(monitoringOf(harness).co2.value).toBe(45);
  });

  it("C3-CO2-009 CO03 CO05 shows `CO2 sensor loose` after the sensor was ready and removes it when the sensor is back", () => {
    const harness = monitoringRig({});
    harness.clock.advanceBy(6000);
    sendPatient(harness, monitoredPatient({ attachments: { co2Line: false } }));
    expect(messages(harness)).toContain("co2SensorLoose");
    expect(monitoringOf(harness).co2).toMatchObject({ phase: "loose", value: undefined });
    sendPatient(harness, monitoredPatient());
    expect(messages(harness)).not.toContain("co2SensorLoose");
    expect(monitoringOf(harness).co2.phase).toBe("starting");
  });

  it("C3-CO2-009 CO04 goes back to `No Sensor` when the sensor comes off before it was ready", () => {
    const harness = monitoringRig({});
    harness.clock.advanceBy(2000);
    sendPatient(harness, monitoredPatient({ attachments: { co2Line: false } }));
    expect(monitoringOf(harness).co2.phase).toBe("noSensor");
    expect(messages(harness)).not.toContain("co2SensorLoose");
  });

  function openCo2Menu(field: "curve4" | "parameter5"): Harness {
    const harness = monitoringRig({});
    rotate(harness, 1, field === "curve4" ? 4 : 9);
    dialPress(harness);
    return harness;
  }

  it("C3-CO2-008 CO07 changes the unit at once and keeps the position of the scale", () => {
    const harness = openCo2Menu("curve4");
    rotate(harness, 1, 3);
    dialPress(harness);
    rotate(harness, 1, 1);
    dialPress(harness);
    expect(monitoringOf(harness).display.co2Scale).toBe(1);
    dialPress(harness);
    rotate(harness, 1);
    dialPress(harness);
    rotate(harness, 1);
    dialPress(harness);
    expect(monitoringOf(harness).display.co2Unit).toBe("kPa");
    expect(monitoringOf(harness).display.co2Scale).toBe(1);
  });

  it("C3-CO2-007 CO08 sets the scale and the sweep with the rows of the CO2 curve menu and closes the menu", () => {
    const harness = openCo2Menu("curve4");
    rotate(harness, 1, 2);
    dialPress(harness);
    rotate(harness, 1, 2);
    dialPress(harness);
    expect(monitoringOf(harness).display.co2Speed).toBe(25);
    expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
    dialPress(harness);
    rotate(harness, 1, 3);
    dialPress(harness);
    rotate(harness, 1, 2);
    dialPress(harness);
    expect(monitoringOf(harness).display.co2Scale).toBe(2);
  });

  it("C3-CO2-013 sets the unit and the scale in the CO2 parameter menu", () => {
    const harness = openCo2Menu("parameter5");
    rotate(harness, 1, 1);
    dialPress(harness);
    rotate(harness, 1);
    dialPress(harness);
    expect(monitoringOf(harness).display.co2Unit).toBe("kPa");
    dialPress(harness);
    rotate(harness, 1, 2);
    dialPress(harness);
    rotate(harness, 1, 1);
    dialPress(harness);
    expect(monitoringOf(harness).display.co2Scale).toBe(1);
  });

  it("C3-CO2-007 does not let the ECG rows or the pleth rows change the CO2 settings", () => {
    const harness = monitoringRig({});
    rotate(harness, 1, 3);
    dialPress(harness);
    rotate(harness, 1);
    dialPress(harness);
    rotate(harness, 1);
    dialPress(harness);
    expect(monitoringOf(harness).display.co2Speed).toBe(6.25);
    expect(monitoringOf(harness).display.ecgSpeed).toBe(25);
  });
});
