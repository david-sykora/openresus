import { afterEach, describe, expect, it } from "vitest";

import { monitoredPatient } from "../monitoring/patient.test-support.js";
import {
  profileWith,
  setPatient,
  startMonitored,
  stopMonitoringRigs,
  viewOf,
} from "./monitoring-rig.test-support.js";

afterEach(stopMonitoringRigs);

describe("MonitorB8 machine: the SpO2 channel", () => {
  it("B8-SPO-003 B8-SPO-002 the values appear 8 s after the switch-on with the probe on, by the timers of the machine; the pleth runs from 2 s", () => {
    const rig = startMonitored();
    rig.advance(1999);
    expect(viewOf(rig).pleth.flat).toBe(true);
    rig.advance(1);
    expect(viewOf(rig).pleth.flat).toBe(false);
    rig.advance(5999);
    expect(viewOf(rig).spo2.value).toBeUndefined();
    rig.advance(1);
    expect(viewOf(rig).spo2).toMatchObject({ value: 97, pr: 60, stars: 3 });
  });

  it("B8-SPO-003 a probe put on later counts 8 s from the snapshot that shows it", () => {
    const rig = startMonitored(monitoredPatient({ attachments: { spo2Probe: false } }));
    rig.advance(10_000);
    expect(viewOf(rig).spo2.value).toBeUndefined();
    setPatient(rig, monitoredPatient());
    rig.advance(7999);
    expect(viewOf(rig).spo2.value).toBeUndefined();
    rig.advance(1);
    expect(viewOf(rig).spo2.value).toBe(97);
  });

  it("B8-SPO-011 a probe taken off after a value clears it and shows Probe off in the frame of the snapshot", () => {
    const rig = startMonitored();
    rig.advance(10_000);
    setPatient(rig, monitoredPatient({ attachments: { spo2Probe: false } }));
    expect(viewOf(rig).spo2).toMatchObject({
      value: undefined,
      pr: undefined,
      stars: 0,
      message: "probeOff",
    });
    expect(viewOf(rig).pleth.flat).toBe(true);
    setPatient(rig, monitoredPatient());
    expect(viewOf(rig).spo2.message).toBeUndefined();
  });

  it("B8-SPO-012 B8-SPO-013 B8-SPO-014 the window messages follow the flags in the frame of the snapshot", () => {
    const rig = startMonitored();
    rig.advance(10_000);
    setPatient(rig, monitoredPatient({ flags: { pulsePresent: false } }));
    expect(viewOf(rig).spo2.message).toBe("noPulse");
    expect(viewOf(rig).pleth.flat).toBe(true);
    setPatient(rig, monitoredPatient({ vitals: { perfusionIndex: 0.2 } }));
    expect(viewOf(rig).spo2.message).toBe("lowPerfusion");
    setPatient(rig, monitoredPatient({ flags: { motion: true } }));
    expect(viewOf(rig)).toMatchObject({ spo2: { message: "spo2Artifact", stars: 1 } });
  });

  it("B8-SPO-024 a change of Averaging in the menu applies to the next 1 s sample", () => {
    const rig = startMonitored();
    rig.advance(12_000);
    setPatient(rig, monitoredPatient({ vitals: { spo2: 80 } }));
    rig.advance(500);
    expect(viewOf(rig).spo2.value).toBe(97);
    rig.send({ type: "window.open", window: "spo2" });
    rig.send({ type: "panel.valueSet", control: "averaging", value: 0 });
    expect(rig.snapshot().context.settings.spo2.averagingS).toBe(2);
    expect(viewOf(rig).spo2.value).toBe(97);
    rig.advance(500);
    expect(viewOf(rig).spo2.value).toBe(Math.round((97 + 80) / 2 + 0.01));
  });

  it("B8-SPO-023 Show Pulse Rate in the menu changes the settings in force at once", () => {
    const rig = startMonitored();
    rig.send({ type: "window.open", window: "spo2" });
    rig.send({ type: "panel.valueSet", control: "showPulseRate", value: 0 });
    expect(rig.snapshot().context.settings.spo2.showPulseRate).toBe(false);
  });

  it("B8-SPO-010 a probe that is not on since switch-on gives no value, no message and a flat pleth", () => {
    const rig = startMonitored(
      monitoredPatient({ attachments: { spo2Probe: false } }),
      profileWith(),
    );
    rig.advance(30_000);
    expect(viewOf(rig).spo2).toMatchObject({ value: undefined, message: undefined, stars: 0 });
    expect(viewOf(rig).pleth.flat).toBe(true);
  });
});
