import { afterEach, describe, expect, it } from "vitest";

import { monitoredPatient } from "../monitoring/patient.test-support.js";
import {
  setPatient,
  startMonitored,
  stopMonitoringRigs,
  viewOf,
} from "./monitoring-rig.test-support.js";

afterEach(stopMonitoringRigs);

describe("MonitorB8 machine: the temperature channel", () => {
  it("B8-TMP-002 the value appears 1 s after the probe is on and is redrawn once per second", () => {
    const rig = startMonitored(monitoredPatient({ vitals: { temperatureC: 36.84 } }));
    rig.advance(999);
    expect(viewOf(rig).temperature.value).toBeUndefined();
    rig.advance(1);
    expect(viewOf(rig).temperature.value).toBe(36.84);
    setPatient(rig, monitoredPatient({ vitals: { temperatureC: 37.5 } }));
    rig.advance(500);
    expect(viewOf(rig).temperature.value).toBe(36.84);
    rig.advance(500);
    expect(viewOf(rig).temperature.value).toBe(37.5);
  });

  it("B8-TMP-003 a probe that was not on since switch-on gives no value and no message", () => {
    const rig = startMonitored(monitoredPatient({ attachments: { tempProbe: false } }));
    rig.advance(20_000);
    expect(viewOf(rig).temperature).toEqual({ value: undefined, off: false, message: undefined });
  });

  it("B8-TMP-004 a probe taken off after a value shows No sensor detected in the frame of the snapshot", () => {
    const rig = startMonitored();
    rig.advance(3000);
    setPatient(rig, monitoredPatient({ attachments: { tempProbe: false } }));
    expect(viewOf(rig).temperature).toEqual({
      value: undefined,
      off: false,
      message: "noTempSensor",
    });
  });

  it("B8-TMP-005 B8-TMP-007 Measurement and Label in the menu apply at once", () => {
    const rig = startMonitored();
    rig.advance(3000);
    rig.send({ type: "window.open", window: "temp" });
    rig.send({ type: "panel.valueSet", control: "measurement", value: 1 });
    expect(viewOf(rig).temperature.off).toBe(true);
    rig.send({ type: "panel.valueSet", control: "measurement", value: 0 });
    expect(viewOf(rig).temperature.off).toBe(false);
    expect(viewOf(rig).temperature.value).toBe(36.8);
    rig.send({ type: "panel.valueSet", control: "label", value: 4 });
    expect(rig.snapshot().context.settings.temperature.label).toBe("Rect");
  });
});
