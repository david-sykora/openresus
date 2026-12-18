import { describe, expect, it } from "vitest";

import { AED_CURVES_MS } from "../therapy/therapy-times.js";
import {
  click,
  dialPress,
  enterManual,
  rotate,
  sendPatient,
  snapshotOf,
} from "./harness.test-support.js";
import {
  monitoredPatient,
  monitoringOf,
  monitoringRig,
  qrsNow,
} from "./monitoring-rig.test-support.js";
import { channelDisplayOf } from "./selectors/channels.js";

function curves(
  harness: ReturnType<typeof monitoringRig>,
): ReturnType<typeof channelDisplayOf>["ecg"]["curves"] {
  return channelDisplayOf(snapshotOf(harness)).ecg.curves;
}

/** Changes the lead of curve field 1 to lead I in monitoring mode. */
function chooseLeadI(harness: ReturnType<typeof monitoringRig>): void {
  rotate(harness, 1);
  dialPress(harness);
  rotate(harness, 1);
  dialPress(harness);
  rotate(harness, 1, 2);
  dialPress(harness);
}

describe("the ECG curves in the modes", () => {
  it("C3-ECG-004 EC24 presets curve field 1 to Auto II/DE with the gain x1 in AED mode and brings the monitoring lead and gain back with monitoring mode", () => {
    const harness = monitoringRig({});
    chooseLeadI(harness);
    expect(monitoringOf(harness).ecg.leads.curve1).toBe("I");
    expect(curves(harness).at(0)).toMatchObject({
      lead: "I",
      labelKey: "device.monitorC3.curve.i",
    });
    click(harness, "aed");
    harness.clock.advanceBy(AED_CURVES_MS - 1);
    expect(curves(harness).at(0)).toMatchObject({ lead: "I" });
    harness.clock.advanceBy(1);
    expect(curves(harness).at(0)).toMatchObject({
      lead: "auto",
      labelKey: "device.monitorC3.curve.iiAuto",
      gain: 1,
    });
    click(harness, "monitor");
    expect(curves(harness).at(0)).toMatchObject({ lead: "I" });
  });

  it("C3-ECG-004 OQ-638 keeps the common gain for curve field 2 and shows x1 for curve field 1 in manual mode", () => {
    const harness = monitoringRig({});
    rotate(harness, 1, 1);
    dialPress(harness);
    rotate(harness, 1, 3);
    dialPress(harness);
    rotate(harness, 1, 1);
    dialPress(harness);
    expect(monitoringOf(harness).display.ecgGain).toBe(2);
    enterManual(harness);
    expect(curves(harness).map((curve) => curve.gain)).toEqual([1, 2]);
    click(harness, "monitor");
    expect(curves(harness).map((curve) => curve.gain)).toEqual([2, 2]);
  });

  it("C3-ECG-005 shows the ECG on curve field 1 only in the pacer view, where curve field 2 is the CO2 curve", () => {
    const harness = monitoringRig({});
    click(harness, "pacer");
    harness.clock.advanceBy(100);
    expect(snapshotOf(harness).context.mode).toBe("pacer");
    expect(curves(harness).map((curve) => curve.field)).toEqual(["curve1"]);
  });

  it("C3-ECG-003 C3-PAC-008 prefers lead II under the pacer view and keeps it when the pacer mode ends (OQ-639)", () => {
    const harness = monitoringRig({ attachments: { pads: true } });
    expect(monitoringOf(harness).ecg.auto).toBe("de");
    click(harness, "pacer");
    harness.clock.advanceBy(100);
    expect(monitoringOf(harness).ecg).toMatchObject({ auto: "ii", label: "ii" });
    click(harness, "monitor");
    expect(monitoringOf(harness).ecg.auto).toBe("ii");
  });

  it("C3-ECG-017 follows the lead of curve field 1 for the HR: a fixed lead in monitoring mode, Auto II/DE in AED mode", () => {
    const harness = monitoringRig({ attachments: { ecgLeads: { set: "limb5", off: ["LL"] } } });
    expect(monitoringOf(harness).ecg.upperValid).toBe(false);
    chooseLeadI(harness);
    expect(monitoringOf(harness).ecg.upperValid).toBe(true);
    click(harness, "aed");
    harness.clock.advanceBy(100);
    expect(monitoringOf(harness).ecg.upperValid).toBe(false);
    qrsNow(harness);
    expect(monitoringOf(harness).ecg.heart).toBe("off");
    click(harness, "monitor");
    expect(monitoringOf(harness).ecg.upperValid).toBe(true);
  });

  it("C3-ECG-005 shows the curve of the chest lead only with the 6-pole cable", () => {
    const harness = monitoringRig({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } });
    rotate(harness, 1, 2);
    dialPress(harness);
    rotate(harness, 1);
    dialPress(harness);
    rotate(harness, 1, 6);
    dialPress(harness);
    expect(monitoringOf(harness).ecg.leads.curve2).toBe("V2");
    expect(curves(harness).at(1)?.trace).toBe("trace");
    sendPatient(
      harness,
      monitoredPatient({ attachments: { ecgLeads: { set: "limb5", off: [] } } }),
    );
    harness.clock.advanceBy(1000);
    expect(curves(harness).at(1)?.trace).toBe("noSignal");
  });
});
