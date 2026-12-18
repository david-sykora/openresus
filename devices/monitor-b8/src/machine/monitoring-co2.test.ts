import { afterEach, describe, expect, it } from "vitest";

import { monitoredPatient } from "../monitoring/patient.test-support.js";
import {
  profileWith,
  setPatient,
  startMonitored,
  stopMonitoringRigs,
  viewOf,
} from "./monitoring-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

afterEach(stopMonitoringRigs);

function breathEnd(rig: MachineRig): void {
  rig.send({ type: "patient.breathEnd" });
}

describe("MonitorB8 machine: the CO2 channel", () => {
  it("B8-CO2-001 Calibrating shows for exactly 20 s after the switch-on, by the timer of the machine", () => {
    const rig = startMonitored();
    expect(viewOf(rig).co2.message).toBe("co2Calibrating");
    rig.advance(19_999);
    expect(viewOf(rig).co2.message).toBe("co2Calibrating");
    expect(viewOf(rig).capnogram.flat).toBe(true);
    breathEnd(rig);
    expect(viewOf(rig).co2.rr).toBeUndefined();
    rig.advance(1);
    expect(viewOf(rig).co2.message).toBe("apneaDeactivated");
    expect(viewOf(rig).capnogram.flat).toBe(false);
  });

  it("B8-CO2-009 B8-CO2-003 B8-CO2-004 the values appear at the end of the first complete breath: EtCO2, FiCO2 and RR from the server", () => {
    const rig = startMonitored();
    rig.advance(24_000);
    expect(viewOf(rig).co2).toMatchObject({ etco2: undefined, rr: undefined });
    breathEnd(rig);
    expect(viewOf(rig).co2).toMatchObject({ etco2: 38, fi: 0, rr: 12 });
  });

  it("B8-CO2-012 with the line attached and no breath for the apnea limit EtCO2 and RR read 0 by the timer, and return at the next breath", () => {
    const rig = startMonitored();
    rig.advance(24_000);
    breathEnd(rig);
    rig.advance(19_999);
    expect(viewOf(rig).co2.rr).toBe(12);
    rig.advance(1);
    expect(viewOf(rig).co2).toMatchObject({ etco2: 0, rr: 0 });
    expect(viewOf(rig).capnogram.flat).toBe(true);
    breathEnd(rig);
    expect(viewOf(rig).co2).toMatchObject({ etco2: 38, rr: 12 });
    expect(viewOf(rig).capnogram.flat).toBe(false);
  });

  it("B8-CO2-012 the apnea limit is the setting of the alarms", () => {
    const setup = profileWith({ alarms: { ...profileWith().alarms, apneaLimitS: 30 } });
    const rig = startMonitored(monitoredPatient(), setup);
    rig.advance(24_000);
    breathEnd(rig);
    rig.advance(29_999);
    expect(viewOf(rig).co2.rr).toBe(12);
    rig.advance(1);
    expect(viewOf(rig).co2.rr).toBe(0);
  });

  it("B8-CO2-011 Apnea deactivated goes 60 s after the first displayed RR of at least 3, by the timer: 59.999 s keep it, 60 s remove it", () => {
    const rig = startMonitored();
    rig.advance(21_000);
    breathEnd(rig);
    for (let breath = 0; breath < 5; breath += 1) {
      rig.advance(10_000);
      breathEnd(rig);
    }
    rig.advance(9999);
    expect(rig.clock.now()).toBe(80_999);
    expect(viewOf(rig).co2.message).toBe("apneaDeactivated");
    rig.advance(1);
    expect(viewOf(rig).co2.message).toBeUndefined();
  });

  it("B8-CO2-011 an apnea display disarms: the message returns and the 60 s start again at the next breath", () => {
    const rig = startMonitored();
    rig.advance(21_000);
    breathEnd(rig);
    rig.advance(20_000);
    expect(viewOf(rig).co2.rr).toBe(0);
    expect(viewOf(rig).co2.message).toBe("apneaDeactivated");
    breathEnd(rig);
    expect(rig.clock.now()).toBe(41_000);
    for (let breath = 0; breath < 5; breath += 1) {
      rig.advance(10_000);
      breathEnd(rig);
    }
    rig.advance(9999);
    expect(viewOf(rig).co2.message).toBe("apneaDeactivated");
    rig.advance(1);
    expect(rig.clock.now()).toBe(101_000);
    expect(viewOf(rig).co2.message).toBeUndefined();
  });

  it("B8-CO2-011 a respiratory rate of 2 never arms: the message stays", () => {
    const rig = startMonitored(monitoredPatient({ vitals: { rr: 2 } }));
    rig.advance(21_000);
    breathEnd(rig);
    rig.advance(300_000);
    expect(viewOf(rig).co2.message).toBe("apneaDeactivated");
  });

  it("B8-CO2-010 a line taken off after values were shown shows Check sample line in the frame of the snapshot; put back on, the next breath brings the values", () => {
    const rig = startMonitored();
    rig.advance(24_000);
    breathEnd(rig);
    setPatient(rig, monitoredPatient({ attachments: { co2Line: false } }));
    expect(viewOf(rig).co2).toMatchObject({
      etco2: undefined,
      rr: undefined,
      message: "checkSampleLine",
    });
    expect(viewOf(rig).capnogram.flat).toBe(true);
    setPatient(rig, monitoredPatient());
    expect(viewOf(rig).co2.message).toBe("apneaDeactivated");
    breathEnd(rig);
    expect(viewOf(rig).co2.rr).toBe(12);
  });

  it("B8-CO2-008 a line that was never attached gives no values and no message after the calibration", () => {
    const rig = startMonitored(monitoredPatient({ attachments: { co2Line: false } }));
    rig.advance(60_000);
    breathEnd(rig);
    expect(viewOf(rig).co2).toMatchObject({ etco2: undefined, rr: undefined, message: undefined });
  });

  it("B8-CO2-006 B8-CO2-007 Scale and CO2 Sweep Speed in the menu apply at once", () => {
    const rig = startMonitored(monitoredPatient({ vitals: { etco2: 60 } }));
    rig.advance(30_000);
    expect(viewOf(rig).capnogram.message).toBe("co2OverScale");
    rig.send({ type: "window.open", window: "co2" });
    rig.send({ type: "panel.valueSet", control: "scale", value: 1 });
    expect(viewOf(rig).capnogram.message).toBeUndefined();
    rig.send({ type: "panel.valueSet", control: "co2SweepSpeed", value: 4 });
    expect(rig.snapshot().context.settings.co2).toEqual({ scaleMaxMmHg: 75, sweepSpeedMmPerS: 50 });
  });
});
