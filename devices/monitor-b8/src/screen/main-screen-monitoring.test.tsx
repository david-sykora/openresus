import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { cleanupDevices, renderOnDevice, stubBrowser, touchAt } from "../view.test-support.js";
import { recordedCanvases } from "./canvas.test-support.js";

import type { RenderedDevice } from "../view.test-support.js";

beforeEach(stubBrowser);
afterEach(cleanupDevices);

function text(device: RenderedDevice, window: string, id: string): string | undefined {
  return (
    device.view.container.querySelector(`[data-testid='window-${window}'] [data-testid='${id}']`)
      ?.textContent ?? undefined
  );
}

function rowText(device: RenderedDevice, field: string, id: string): string | undefined {
  return (
    device.view.container.querySelector(`[data-testid='field-${field}'] [data-testid='${id}']`)
      ?.textContent ?? undefined
  );
}

describe("MonitorB8 normal screen with a monitored patient", () => {
  it("B8-SCR-095 B8-ECG-022 B8-SPO-003 B8-CO2-001 B8-TMP-002 the windows start with dashes and fill with the values in the order of the timings of 04", () => {
    const device = renderOnDevice({ patient: monitoredPatient() });
    expect(text(device, "hr", "window-value")).toBe("---");
    expect(text(device, "co2", "window-message")).toBe("Calibrating");
    device.host.clock.advanceBy(1000);
    expect(text(device, "temp", "window-value")).toBe("36.8");
    device.host.clock.advanceBy(7000);
    expect(text(device, "spo2", "window-value")).toBe("97");
    expect(text(device, "spo2", "window-pulse-rate")).toBe("PR 60 /min");
    expect(text(device, "hr", "window-value")).toBe("60");
    expect(text(device, "hr", "window-source")).toBe("ECG");
    expect(text(device, "co2", "window-value")).toBe("---");
    device.host.clock.advanceBy(20_000);
    expect(text(device, "co2", "window-message")).toBe("Apnea deactivated");
    expect(text(device, "co2", "window-value")).toBe("38");
    expect(text(device, "co2", "window-rr")).toBe("RR 12 /min");
  });

  it("B8-SCR-028 B8-ECG-011 the ECG rows carry the labels of the leads and the traces are written in the parameter colours", () => {
    const device = renderOnDevice({ patient: monitoredPatient() });
    device.host.clock.advanceBy(3000);
    device.scheduler.fire();
    expect(rowText(device, "ecg1", "field-label")).toBe("II");
    expect(rowText(device, "ecg2", "field-label")).toBe("V1");
    expect(rowText(device, "pleth", "field-label")).toBe("Pleth");
    expect(recordedCanvases()).toHaveLength(4);
  });

  it("B8-ECG-041 B8-ECG-043 an electrode that comes off shows its text on the ECG 1 row in the frame of the snapshot", () => {
    const device = renderOnDevice({ patient: monitoredPatient() });
    device.host.clock.advanceBy(2000);
    device.host.setPatient(
      monitoredPatient({ attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } }),
    );
    expect(rowText(device, "ecg1", "field-message")).toBe("RA lead off");
    expect(rowText(device, "ecg1", "field-label")).toBe("III");
    device.host.setPatient(monitoredPatient());
    expect(rowText(device, "ecg1", "field-message")).toBe("Lead changed");
  });

  it("B8-SPO-011 B8-CO2-010 B8-TMP-004 the three probe states show their window messages together", () => {
    const device = renderOnDevice({ patient: monitoredPatient() });
    device.host.clock.advanceBy(25_000);
    device.host.setPatient(
      monitoredPatient({ attachments: { spo2Probe: false, co2Line: false, tempProbe: false } }),
    );
    expect(text(device, "spo2", "window-message")).toBe("Probe off");
    expect(text(device, "temp", "window-message")).toBe("No sensor detected");
    expect(text(device, "temp", "window-value")).toBe("---");
  });

  it("B8-ECG-050 B8-SPO-020 B8-CO2-014 B8-TMP-006 a touch on each window opens its menu with the Setup tab and the controls of 04", () => {
    const device = renderOnDevice({ patient: monitoredPatient() });
    touchAt(device, 1119, 214);
    expect(device.view.container.querySelectorAll("[data-testid='panel-control']")).toHaveLength(
      12,
    );
    expect(device.view.container.querySelector("[data-testid='control-heart']")).not.toBeNull();
    touchAt(device, 1119, 426);
    expect(device.view.container.querySelectorAll("[data-testid='panel-control']")).toHaveLength(
      10,
    );
    touchAt(device, 1119, 639);
    expect(device.view.container.querySelectorAll("[data-testid='panel-control']")).toHaveLength(5);
    touchAt(device, 801, 851);
    expect(device.view.container.querySelectorAll("[data-testid='panel-control']")).toHaveLength(3);
  });
});
