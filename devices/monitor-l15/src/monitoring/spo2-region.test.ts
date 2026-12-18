import { describe, expect, it } from "vitest";

import { BOOT_MS, send, snapshotOf, startMachine } from "../machine/harness.test-support.js";
import { deriveLeds, ledOf } from "../machine/leds.js";
import { monitorL15Machine } from "../machine/monitor-l15-machine.js";
import {
  SPO2_TONE_PROFILE,
  monitoredMachine,
  monitoringOf,
  shownMessages,
  showPatient,
} from "./rig.test-support.js";

import type { Harness } from "../machine/harness.test-support.js";

const WARMUP_MS = 20_000;

function statusOf(harness: Harness): unknown {
  const value = snapshotOf(harness).value;
  return JSON.stringify(value);
}

describe("spo2 region", () => {
  it("L15-SPO-001 shows no SpO2 message during the 20 s warm-up and checks the sensor after it", () => {
    const harness = monitoredMachine({ attachments: { spo2Probe: false } });
    harness.clock.advanceBy(WARMUP_MS - 1);
    expect(shownMessages(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(shownMessages(harness)).toEqual(["spo2NoSensor"]);
  });

  it("L15-SPO-001 starts the warm-up when the home screen appears", () => {
    const harness = monitoredMachine();
    expect(snapshotOf(harness).context.modules.spo2AtMs).toBe(BOOT_MS + WARMUP_MS);
    expect(statusOf(harness)).toContain('"status":"warmup"');
  });

  it("L15-SPO-002 shows SpO2: No Sensor Detected while the probe is off and removes it when the probe is on", () => {
    const harness = monitoredMachine({ attachments: { spo2Probe: false } });
    harness.clock.advanceBy(WARMUP_MS);
    expect(shownMessages(harness)).toContain("spo2NoSensor");
    showPatient(harness, { attachments: { spo2Probe: true } });
    expect(shownMessages(harness)).not.toContain("spo2NoSensor");
  });

  it("L15-SPO-002 makes the area inactive 10 s after the sensor was missed and active again with the sensor", () => {
    const harness = monitoredMachine({ attachments: { spo2Probe: false } });
    harness.clock.advanceBy(WARMUP_MS + 9999);
    expect(monitoringOf(harness).spo2.inactive).toBe(false);
    harness.clock.advanceBy(1);
    expect(monitoringOf(harness).spo2.inactive).toBe(true);
    showPatient(harness, { attachments: { spo2Probe: true } });
    expect(monitoringOf(harness).spo2.inactive).toBe(false);
  });

  it("L15-SPO-002 shows SpO2: Searching for Pulse for a probe without a pulse", () => {
    const harness = monitoredMachine({ flags: { pulsePresent: false } });
    harness.clock.advanceBy(WARMUP_MS);
    expect(shownMessages(harness)).toEqual(["spo2Searching"]);
    showPatient(harness, { flags: { pulsePresent: true } });
    expect(shownMessages(harness)).toEqual([]);
  });

  it("L15-SPO-005 shows SpO2: Low Perfusion below the perfusion index threshold of 0.3 % (OQ-259)", () => {
    const harness = monitoredMachine({ vitals: { perfusionIndex: 0.2 } });
    harness.clock.advanceBy(WARMUP_MS);
    expect(shownMessages(harness)).toEqual(["spo2LowPerfusion"]);
    showPatient(harness, { vitals: { perfusionIndex: 0.3 } });
    expect(shownMessages(harness)).toEqual([]);
  });

  it("L15-SPO-005 notes the time the pulse was lost, so that the values dash after the averaging time", () => {
    const harness = monitoredMachine();
    harness.clock.advanceBy(WARMUP_MS);
    expect(monitoringOf(harness).spo2.pulseLostAtMs).toBeUndefined();
    harness.clock.advanceBy(1000);
    showPatient(harness, { flags: { pulsePresent: false } });
    expect(monitoringOf(harness).spo2.pulseLostAtMs).toBe(BOOT_MS + WARMUP_MS + 1000);
    showPatient(harness, { flags: { pulsePresent: true } });
    expect(monitoringOf(harness).spo2.pulseLostAtMs).toBeUndefined();
  });

  it("L15-SPO-006 shows COHb or MetHb for 10 s and then SpO2 again", () => {
    const harness = monitoredMachine();
    send(harness, { type: "spo2.parameter", parameter: "cohb" });
    expect(statusOf(harness)).toContain('"view":"cohb"');
    harness.clock.advanceBy(9999);
    expect(statusOf(harness)).toContain('"view":"cohb"');
    harness.clock.advanceBy(1);
    expect(statusOf(harness)).toContain('"view":"spo2"');
    send(harness, { type: "spo2.parameter", parameter: "methb" });
    expect(statusOf(harness)).toContain('"view":"methb"');
    send(harness, { type: "spo2.parameter", parameter: "spo2" });
    expect(statusOf(harness)).toContain('"view":"spo2"');
  });

  it("L15-SPO-006 sets volume, sensitivity and averaging time, which start at 5, Normal and 8 s", () => {
    const harness = monitoredMachine({}, { setup: SPO2_TONE_PROFILE });
    expect(monitoringOf(harness).spo2).toMatchObject({
      volume: 5,
      sensitivity: "normal",
      averagingS: 8,
    });
    send(harness, { type: "ui.spo2Setting", setting: "volume", value: 9 });
    send(harness, { type: "ui.spo2Setting", setting: "sensitivity", value: "high" });
    send(harness, { type: "ui.spo2Setting", setting: "averaging", value: 16 });
    expect(monitoringOf(harness).spo2).toMatchObject({
      volume: 9,
      sensitivity: "high",
      averagingS: 16,
    });
  });

  it("L15-SPO-008 plays tone-spo2-pulse for each pulse beat with the SpO2 as its value when the volume is above 0", () => {
    const harness = monitoredMachine({ vitals: { spo2: 93 } }, { setup: SPO2_TONE_PROFILE });
    harness.clock.advanceBy(WARMUP_MS);
    send(harness, { type: "pulse.beat" });
    send(harness, { type: "pulse.beat" });
    expect(harness.toneEffects.filter((effect) => effect.id === "tone-spo2-pulse")).toEqual([
      { type: "playTone", id: "tone-spo2-pulse", value: 93 },
      { type: "playTone", id: "tone-spo2-pulse", value: 93 },
    ]);
  });

  it("L15-SPO-008 plays no pulse tone with the setup option off or the volume at 0", () => {
    const harness = monitoredMachine();
    harness.clock.advanceBy(WARMUP_MS);
    send(harness, { type: "pulse.beat" });
    expect(harness.tones).not.toContain("tone-spo2-pulse");
    const other = monitoredMachine({}, { setup: SPO2_TONE_PROFILE });
    other.clock.advanceBy(WARMUP_MS);
    send(other, { type: "ui.spo2Setting", setting: "volume", value: 0 });
    send(other, { type: "pulse.beat" });
    expect(other.tones).not.toContain("tone-spo2-pulse");
  });

  it("L15-SPO-008 plays no pulse tone without a pulse", () => {
    const harness = monitoredMachine(
      { flags: { pulsePresent: false } },
      { setup: SPO2_TONE_PROFILE },
    );
    harness.clock.advanceBy(WARMUP_MS);
    send(harness, { type: "pulse.beat" });
    expect(harness.tones).not.toContain("tone-spo2-pulse");
  });

  it("L15-SPO-009 shows the COHb advisory above 10 % and removes it below", () => {
    const harness = monitoredMachine({ vitals: { cohb: 12 } });
    expect(shownMessages(harness)).toEqual(["advisoryCohb"]);
    showPatient(harness, { vitals: { cohb: 10 } });
    expect(shownMessages(harness)).toEqual([]);
  });

  it("L15-SPO-009 shows the MetHb advisory above 3 %", () => {
    const harness = monitoredMachine({ vitals: { methb: 3.5 } });
    expect(shownMessages(harness)).toEqual(["advisoryMethb"]);
  });

  it("L15-SPO-009 flashes the ALARMS LED during the advisory and lights it steady after ALARMS", () => {
    const harness = monitoredMachine({ vitals: { cohb: 12 } });
    harness.clock.advanceBy(4000);
    const flashing = ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "alarms");
    expect(flashing.flash).toBeDefined();
    send(harness, { type: "press.alarms" });
    expect(monitoringOf(harness).spo2.advisorySilenced).toBe(true);
    expect(ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "alarms")).toEqual({
      lit: true,
      flash: undefined,
    });
    expect(shownMessages(harness)).toEqual(["advisoryCohb"]);
  });

  it("L15-SPO-009 sounds the advisory again for the next advisory after ALARMS", () => {
    const harness = monitoredMachine({ vitals: { cohb: 12 } });
    send(harness, { type: "press.alarms" });
    showPatient(harness, { vitals: { cohb: 1 } });
    expect(monitoringOf(harness).spo2.advisorySilenced).toBe(false);
  });

  it("L15-SPO-009 has no ALARMS LED without an advisory", () => {
    const harness = monitoredMachine();
    expect(ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "alarms").lit).toBe(false);
  });

  it("L15-SPO-001 keeps the SpO2 region quiet before a patient is known", () => {
    const harness = startMachine({ machine: monitorL15Machine });
    send(harness, { type: "press.on" });
    send(harness, { type: "release.on" });
    harness.clock.advanceBy(BOOT_MS + WARMUP_MS + 1000);
    expect(shownMessages(harness)).toEqual([]);
  });
});
