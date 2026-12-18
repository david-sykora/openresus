import { describe, expect, it } from "vitest";

import {
  BOOT_MS,
  powerOn,
  send,
  snapshotOf,
  startMachine,
} from "../machine/harness.test-support.js";
import { monitorL15Machine } from "../machine/monitor-l15-machine.js";
import { monitoredMachine, monitoringOf, shownMessages, showPatient } from "./rig.test-support.js";

import type { Harness } from "../machine/harness.test-support.js";

const LINE = { attachments: { co2Line: true } } as const;
const INIT_MS = 18_000;

function breath(harness: Harness, peakMmHg = 40): void {
  send(harness, { type: "co2.breath", startedAtMs: harness.clock.now(), peakMmHg });
}

function counterOf(harness: Harness): string | number | undefined {
  return snapshotOf(harness).context.messages.active.find((entry) => entry.key === "alarmNoBreath")
    ?.params["counter"];
}

describe("co2 region", () => {
  it("L15-CO2-001 shows no CO2 message until a sampling line is attached", () => {
    const harness = monitoredMachine();
    harness.clock.advanceBy(60_000);
    expect(shownMessages(harness)).toEqual([]);
    expect(snapshotOf(harness).context.modules.co2AtMs).toBeUndefined();
  });

  it("L15-CO2-001 shows CO2 Initializing for 18 s after the line is attached", () => {
    const harness = monitoredMachine();
    showPatient(harness, LINE);
    expect(shownMessages(harness)).toEqual(["co2Initializing"]);
    expect(snapshotOf(harness).context.modules.co2AtMs).toBe(harness.clock.now() + INIT_MS);
    harness.clock.advanceBy(INIT_MS - 1);
    expect(shownMessages(harness)).toEqual(["co2Initializing"]);
    harness.clock.advanceBy(1);
    expect(shownMessages(harness)).toEqual([]);
    expect(JSON.stringify(snapshotOf(harness).value)).toContain('"co2":{"ready":"zeroLine"}');
  });

  it("L15-CO2-001 OQ-224 starts the 18 s when the home screen appears for a line that is attached at power on", () => {
    const harness = startMachine();
    send(harness, { type: "press.on" });
    send(harness, { type: "release.on" });
    showPatient(harness, LINE);
    expect(shownMessages(harness)).toEqual([]);
    harness.clock.advanceBy(BOOT_MS - 1);
    expect(shownMessages(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(shownMessages(harness)).toContain("co2Initializing");
    expect(snapshotOf(harness).context.modules.co2AtMs).toBe(BOOT_MS + INIT_MS);
    harness.clock.advanceBy(INIT_MS);
    expect(shownMessages(harness)).not.toContain("co2Initializing");
  });

  it("L15-CO2-001 does not start the CO2 module without a patient", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(snapshotOf(harness).value).toMatchObject({ on: { co2: "noLine" } });
  });

  it("L15-CO2-005 shows CO2 Line Off when the line is removed and starts the 18 s again when it is back", () => {
    const harness = monitoredMachine(LINE);
    harness.clock.advanceBy(INIT_MS);
    showPatient(harness, { attachments: { co2Line: false } });
    expect(shownMessages(harness)).toEqual(["co2LineOff"]);
    harness.clock.advanceBy(5000);
    showPatient(harness, LINE);
    expect(shownMessages(harness)).toEqual(["co2Initializing"]);
    harness.clock.advanceBy(INIT_MS);
    expect(shownMessages(harness)).toEqual([]);
  });

  it("L15-CO2-005 shows CO2 Line Off when the line is removed during the initialisation", () => {
    const harness = monitoredMachine(LINE);
    harness.clock.advanceBy(5000);
    showPatient(harness, { attachments: { co2Line: false } });
    expect(shownMessages(harness)).toEqual(["co2LineOff"]);
  });

  it("L15-CO2-002 records the detected breaths of the line", () => {
    const harness = monitoredMachine(LINE);
    harness.clock.advanceBy(INIT_MS);
    breath(harness, 38);
    harness.clock.advanceBy(3000);
    breath(harness, 41);
    expect(monitoringOf(harness).co2.breaths.map((entry) => entry.peakMmHg)).toEqual([38, 41]);
    expect(JSON.stringify(snapshotOf(harness).value)).toContain('"co2":{"ready":"monitoring"}');
  });

  it("L15-CO2-003 sets the scale of the CO2 area, Autoscale at power on", () => {
    const harness = monitoredMachine(LINE);
    expect(monitoringOf(harness).co2.scale).toBe("autoscale");
    send(harness, { type: "ui.co2Scale", scale: 50 });
    expect(monitoringOf(harness).co2.scale).toBe(50);
  });

  it("L15-CO2-004 shows Alarm Apnea 0:30 after 30 s without a breath and its counter runs", () => {
    const harness = monitoredMachine(LINE);
    harness.clock.advanceBy(INIT_MS + 29_999);
    expect(shownMessages(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(shownMessages(harness)).toEqual(["alarmNoBreath"]);
    expect(counterOf(harness)).toBe("0:30");
    harness.clock.advanceBy(1000);
    expect(counterOf(harness)).toBe("0:31");
    harness.clock.advanceBy(30_000);
    expect(counterOf(harness)).toBe("1:01");
  });

  it("L15-CO2-004 keeps the message in its place while the counter runs", () => {
    const harness = monitoredMachine(LINE);
    harness.clock.advanceBy(INIT_MS + 30_000);
    const seq = snapshotOf(harness).context.messages.active.find(
      (entry) => entry.key === "alarmNoBreath",
    )?.seq;
    harness.clock.advanceBy(5000);
    const later = snapshotOf(harness).context.messages.active.find(
      (entry) => entry.key === "alarmNoBreath",
    )?.seq;
    expect(later).toBe(seq);
  });

  it("L15-CO2-004 removes the message with the next breath and starts the 30 s again", () => {
    const harness = monitoredMachine(LINE);
    harness.clock.advanceBy(INIT_MS + 40_000);
    breath(harness);
    expect(shownMessages(harness)).toEqual([]);
    harness.clock.advanceBy(29_999);
    expect(shownMessages(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(shownMessages(harness)).toEqual(["alarmNoBreath"]);
  });

  it("L15-CO2-004 stops the no-breath alarm when the line is removed", () => {
    const harness = monitoredMachine(LINE);
    harness.clock.advanceBy(INIT_MS + 31_000);
    showPatient(harness, { attachments: { co2Line: false } });
    expect(shownMessages(harness)).toEqual(["co2LineOff"]);
    harness.clock.advanceBy(60_000);
    expect(shownMessages(harness)).toEqual(["co2LineOff"]);
  });

  it("L15-CO2-007 OQ-022 does no autozero unless the setup enables it", () => {
    const harness = monitoredMachine(LINE);
    harness.clock.advanceBy(INIT_MS);
    breath(harness);
    harness.clock.advanceBy(3_600_000);
    expect(shownMessages(harness)).not.toContain("co2Autozero");
  });

  it("L15-CO2-007 shows CO2 Autozero for 2 s every 60 min once a breath was seen", () => {
    const machine = monitorL15Machine.provide({ guards: { autozeroEnabled: () => true } });
    const harness = monitoredMachine(LINE, { machine });
    harness.clock.advanceBy(INIT_MS);
    breath(harness);
    harness.clock.advanceBy(3_600_000 - 1);
    expect(shownMessages(harness)).not.toContain("co2Autozero");
    harness.clock.advanceBy(1);
    expect(shownMessages(harness)).toContain("co2Autozero");
    harness.clock.advanceBy(2000);
    expect(shownMessages(harness)).not.toContain("co2Autozero");
  });

  it("L15-CO2-001 forgets the CO2 state at power off", () => {
    const harness = monitoredMachine(LINE);
    send(harness, { type: "press.on" });
    harness.clock.advanceBy(2000);
    send(harness, { type: "release.on" });
    expect(snapshotOf(harness).context.modules.co2AtMs).toBeUndefined();
    expect(snapshotOf(harness).value).toBe("off");
  });
});
