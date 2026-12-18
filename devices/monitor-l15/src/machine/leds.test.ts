import { describe, expect, it } from "vitest";

import type { MonitorL15Battery } from "@openresus/protocol";

import { CONTROL_IDS } from "./events.js";
import {
  BOOT_MS,
  holdOnToPowerOff,
  powerOn,
  profileWith,
  send,
  snapshotOf,
  startMachine,
  tapOn,
} from "./harness.test-support.js";
import { LED_IDS, deriveLeds, deriveLedsFromInputs, ledOf } from "./leds.js";

import type { Harness } from "./harness.test-support.js";
import type { LedId, LedInputs, LedStates } from "./leds.js";

const KEY_LEDS: readonly LedId[] = ["shock", "analyze", "cpr", "sync", "pacer", "nibp", "alarms"];
const STATUS_LEDS: readonly LedId[] = ["service", "auxiliary", "charging"];

const RUNNING: LedInputs = {
  power: "on",
  headersFrame: false,
  lampTest: false,
  serviceFault: false,
  auxConnected: false,
  charge: "none",
  chargingSinceMs: 0,
  charged: false,
  chargedAtMs: 0,
  analyze: "idle",
  analyzeSinceMs: 0,
  metronomeRunning: false,
  syncOn: false,
  syncSensedAtMs: undefined,
  pacerOn: false,
  pacerPulseAtMs: undefined,
  nibpMeasuring: false,
  alarms: "none",
};

function lit(leds: LedStates, ids: readonly LedId[]): readonly boolean[] {
  return ids.map((id) => ledOf(leds, id).lit);
}

function ledsNow(harness: Harness): LedStates {
  return deriveLeds(snapshotOf(harness), harness.clock.now());
}

function litAt(inputs: LedInputs, id: LedId, nowMs: number): boolean {
  return ledOf(deriveLedsFromInputs(inputs, nowMs), id).lit;
}

function expectSteadyWhileOn(id: LedId, on: Partial<LedInputs>): void {
  expect(ledOf(deriveLedsFromInputs({ ...RUNNING, ...on }, 777), id)).toEqual({
    lit: true,
    flash: undefined,
  });
  expect(ledOf(deriveLedsFromInputs(RUNNING, 777), id).lit).toBe(false);
}

describe("power and boot LEDs", () => {
  it("L15-CTL-080 TOP01 TOP09 lights the ON LED from ON until the device goes off", () => {
    const harness = startMachine();
    expect(ledsNow(harness).on.lit).toBe(false);
    tapOn(harness);
    expect(ledsNow(harness).on).toEqual({ lit: true, flash: undefined });
    harness.clock.advanceBy(BOOT_MS);
    expect(ledsNow(harness).on.lit).toBe(true);
    holdOnToPowerOff(harness);
    expect(ledsNow(harness).on.lit).toBe(false);
  });

  it("L15-CTL-088 TOP01 TOP05 lights all key LEDs for 1.1 s and then switches them off", () => {
    const harness = startMachine();
    expect(lit(ledsNow(harness), KEY_LEDS)).toEqual(KEY_LEDS.map(() => false));
    tapOn(harness);
    expect(lit(ledsNow(harness), KEY_LEDS)).toEqual(KEY_LEDS.map(() => true));
    harness.clock.advanceBy(1099);
    expect(lit(ledsNow(harness), KEY_LEDS)).toEqual(KEY_LEDS.map(() => true));
    harness.clock.advanceBy(1);
    expect(lit(ledsNow(harness), KEY_LEDS)).toEqual(KEY_LEDS.map(() => false));
    expect(ledsNow(harness).on.lit).toBe(true);
  });

  it("L15-CTL-088 L15-CTL-010 TOP04 lights the status LEDs with the service LED for the 1.0 s header frame", () => {
    const harness = startMachine();
    tapOn(harness);
    harness.clock.advanceBy(6999);
    expect(lit(ledsNow(harness), STATUS_LEDS)).toEqual([false, false, false]);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).matches({ booting: "headers" })).toBe(true);
    expect(lit(ledsNow(harness), STATUS_LEDS)).toEqual([true, true, true]);
    expect(lit(ledsNow(harness), KEY_LEDS)).toEqual(KEY_LEDS.map(() => false));
    harness.clock.advanceBy(999);
    expect(lit(ledsNow(harness), STATUS_LEDS)).toEqual([true, true, true]);
    harness.clock.advanceBy(1);
    expect(lit(ledsNow(harness), STATUS_LEDS)).toEqual([false, false, false]);
  });

  it("L15-CTL-088 TOP01 lights the key LEDs again at a power on within 30 s", () => {
    const harness = startMachine();
    powerOn(harness);
    holdOnToPowerOff(harness);
    tapOn(harness);
    expect(lit(ledsNow(harness), KEY_LEDS)).toEqual(KEY_LEDS.map(() => true));
  });
});

describe("service, auxiliary and charging LEDs", () => {
  it("L15-CTL-010 TOP07 keeps the service LED lit after a failed self-test", () => {
    const harness = startMachine({
      setup: profileWith({ simulation: { selfTestResult: "fail" } }),
    });
    powerOn(harness);
    expect(ledsNow(harness).service).toEqual({ lit: true, flash: undefined });
    harness.clock.advanceBy(60_000);
    expect(ledsNow(harness).service.lit).toBe(true);
  });

  it("L15-CTL-010 TOP06 keeps the service LED off after a passed self-test", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(ledsNow(harness).service.lit).toBe(false);
    harness.clock.advanceBy(60_000);
    expect(ledsNow(harness).service.lit).toBe(false);
  });

  it("L15-CTL-011 TOP16 lights the auxiliary LED on auxiliary power, also with the device off", () => {
    const harness = startMachine();
    expect(ledsNow(harness).auxiliary.lit).toBe(false);
    send(harness, { type: "server.setAux", on: true });
    expect(ledsNow(harness).auxiliary).toEqual({ lit: true, flash: undefined });
    powerOn(harness);
    expect(ledsNow(harness).auxiliary.lit).toBe(true);
    holdOnToPowerOff(harness);
    expect(ledsNow(harness).auxiliary.lit).toBe(true);
    send(harness, { type: "server.setAux", on: false });
    expect(ledsNow(harness).auxiliary.lit).toBe(false);
  });

  it("L15-CTL-089 PW07 PW08 keeps the auxiliary LED dark on battery power and lights it steadily on auxiliary power", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(ledsNow(harness).auxiliary).toEqual({ lit: false, flash: undefined });
    send(harness, { type: "server.setAux", on: true });
    expect(ledsNow(harness).auxiliary).toEqual({ lit: true, flash: undefined });
    send(harness, { type: "server.setAux", on: false });
    expect(ledsNow(harness).auxiliary).toEqual({ lit: false, flash: undefined });
  });

  it("L15-CTL-012 L15-CTL-090 PW11 flashes the charging LED 0.5 s on and 0.5 s off from the start of charging", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: {
          battery1: { kind: "charged", chargePercent: 50 },
          battery2: { kind: "absent" },
          auxiliaryPower: true,
        },
      }),
    });
    powerOn(harness);
    const started = snapshotOf(harness).context.chargingSinceMs ?? -1;
    expect(started).toBe(BOOT_MS);
    const at = (offsetMs: number): boolean =>
      deriveLeds(snapshotOf(harness), started + offsetMs).charging.lit;
    expect([at(0), at(499), at(500), at(999), at(1000), at(1499), at(1500)]).toEqual([
      true,
      true,
      false,
      false,
      true,
      true,
      false,
    ]);
    expect(ledsNow(harness).charging.flash).toEqual({
      onMs: 500,
      offMs: 500,
      startedAtMs: started,
    });
  });

  it("L15-CTL-090 PW11 lights the charging LED steadily when all installed batteries are full", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: {
          battery1: { kind: "charged", chargePercent: 100 },
          battery2: { kind: "absent" },
          auxiliaryPower: true,
        },
      }),
    });
    powerOn(harness);
    expect(ledsNow(harness).charging).toEqual({ lit: true, flash: undefined });
  });

  it("L15-CTL-090 PW10 PW11 keeps the charging LED dark with no battery, on a charge failure and on battery supply", () => {
    const none = startMachine({
      setup: profileWith({
        simulation: {
          battery1: { kind: "absent" },
          battery2: { kind: "absent" },
          auxiliaryPower: true,
        },
      }),
    });
    powerOn(none);
    expect(ledsNow(none).charging.lit).toBe(false);
    const faulty: MonitorL15Battery = { kind: "faulty" };
    const failed = startMachine({
      setup: profileWith({
        simulation: {
          battery1: faulty,
          battery2: { kind: "charged", chargePercent: 40 },
          auxiliaryPower: true,
        },
      }),
    });
    powerOn(failed);
    expect(ledsNow(failed).charging.lit).toBe(false);
    const battery = startMachine({
      setup: profileWith({
        simulation: { battery1: { kind: "charged", chargePercent: 40 }, auxiliaryPower: false },
      }),
    });
    powerOn(battery);
    expect(ledsNow(battery).charging.lit).toBe(false);
  });

  it("L15-CTL-090 TOP16 shows the charging LED also while the device is off", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: { battery1: { kind: "charged", chargePercent: 50 }, auxiliaryPower: true },
      }),
    });
    expect(ledsNow(harness).charging.flash?.onMs).toBe(500);
    expect(ledsNow(harness).charging.lit).toBe(true);
  });
});

describe("LEDs of later regions", () => {
  it("L15-CTL-081 flashes SHOCK 0.57 s on and 0.47 s off while a charge is present", () => {
    const inputs: LedInputs = { ...RUNNING, charged: true };
    expect(litAt(inputs, "shock", 0)).toBe(true);
    expect(litAt(inputs, "shock", 569)).toBe(true);
    expect(litAt(inputs, "shock", 570)).toBe(false);
    expect(litAt(inputs, "shock", 1039)).toBe(false);
    expect(litAt(inputs, "shock", 1040)).toBe(true);
    expect(litAt(RUNNING, "shock", 0)).toBe(false);
  });

  it("L15-CTL-082 flashes ANALYZE 0.2 s on and 0.2 s off for the push prompt and lights it while analysing", () => {
    const push: LedInputs = { ...RUNNING, analyze: "pushAnalyze" };
    expect([
      litAt(push, "analyze", 0),
      litAt(push, "analyze", 199),
      litAt(push, "analyze", 200),
    ]).toEqual([true, true, false]);
    expect(litAt(push, "analyze", 400)).toBe(true);
    const analysing: LedInputs = { ...RUNNING, analyze: "analyzing" };
    expect(deriveLedsFromInputs(analysing, 123).analyze).toEqual({ lit: true, flash: undefined });
    expect(litAt(RUNNING, "analyze", 0)).toBe(false);
  });

  it("L15-CTL-083 lights CPR steadily while the metronome runs", () => {
    expectSteadyWhileOn("cpr", { metronomeRunning: true });
  });

  it("L15-CTL-084 lights SYNC steadily while Sync mode is on", () => {
    expectSteadyWhileOn("sync", { syncOn: true });
  });

  it("L15-CTL-084 L15-SYN-003 OQ-001 takes SYNC off for 100 ms from each sensed QRS while Sync is on", () => {
    const inputs: LedInputs = { ...RUNNING, syncOn: true, syncSensedAtMs: 1000 };
    expect([
      litAt(inputs, "sync", 999),
      litAt(inputs, "sync", 1000),
      litAt(inputs, "sync", 1099),
      litAt(inputs, "sync", 1100),
    ]).toEqual([true, false, false, true]);
  });

  it("L15-CTL-084 L15-AED-028 keeps SYNC off when Sync is off, whatever was sensed", () => {
    const inputs: LedInputs = { ...RUNNING, syncOn: false, syncSensedAtMs: 1000 };
    expect(litAt(inputs, "sync", 1200)).toBe(false);
    expect(litAt(inputs, "sync", 1000)).toBe(false);
  });

  it("L15-CTL-085 lights PACER steadily while the pacer is on", () => {
    expectSteadyWhileOn("pacer", { pacerOn: true });
  });

  it("L15-CTL-085 L15-PAC-013 takes PACER off for 80 ms from each delivered pulse while the pacer is on", () => {
    const inputs: LedInputs = { ...RUNNING, pacerOn: true, pacerPulseAtMs: 5000 };
    expect([
      litAt(inputs, "pacer", 4999),
      litAt(inputs, "pacer", 5000),
      litAt(inputs, "pacer", 5079),
      litAt(inputs, "pacer", 5080),
    ]).toEqual([true, false, false, true]);
  });

  it("L15-CTL-085 keeps PACER dark when the pacer is off, whatever pulse came last", () => {
    const inputs: LedInputs = { ...RUNNING, pacerOn: false, pacerPulseAtMs: 5000 };
    expect(litAt(inputs, "pacer", 5200)).toBe(false);
    expect(litAt(inputs, "pacer", 5000)).toBe(false);
  });

  it("L15-CTL-086 lights NIBP steadily while a measurement runs", () => {
    expectSteadyWhileOn("nibp", { nibpMeasuring: true });
  });

  it("L15-CTL-087 flashes ALARMS at 2 Hz with 50 % duty during an advisory and lights it after ALARMS (input of the alarm system)", () => {
    const advisory: LedInputs = { ...RUNNING, alarms: "advisory" };
    expect([
      litAt(advisory, "alarms", 0),
      litAt(advisory, "alarms", 249),
      litAt(advisory, "alarms", 250),
      litAt(advisory, "alarms", 500),
    ]).toEqual([true, true, false, true]);
    const silenced: LedInputs = { ...RUNNING, alarms: "silenced" };
    expect(deriveLedsFromInputs(silenced, 5).alarms).toEqual({ lit: true, flash: undefined });
    expect(litAt(RUNNING, "alarms", 0)).toBe(false);
  });

  it("L15-CTL-091 has no LED for the 12-LEAD, TRANSMIT, EVENT SUMMARY, PRINT, OPTIONS, EVENT, HOME SCREEN, LEAD, SIZE, CHARGE, ENERGY SELECT, RATE, CURRENT and PAUSE keys", () => {
    const withoutLed = [
      "twelveLead",
      "transmit",
      "eventSummary",
      "print",
      "options",
      "event",
      "home",
      "lead",
      "size",
      "charge",
      "energyUp",
      "energyDown",
      "rateUp",
      "rateDown",
      "currentUp",
      "currentDown",
      "pause",
    ] as const;
    const ledIds: readonly string[] = LED_IDS;
    for (const control of withoutLed) {
      expect(CONTROL_IDS).toContain(control);
      expect(ledIds, control).not.toContain(control);
    }
    expect([...LED_IDS].sort()).toEqual(
      [
        "on",
        "shock",
        "analyze",
        "cpr",
        "sync",
        "pacer",
        "nibp",
        "alarms",
        "service",
        "auxiliary",
        "charging",
      ].sort(),
    );
  });

  it("L15-CTL-092 follows a change of state in the same frame", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(ledsNow(harness).auxiliary.lit).toBe(false);
    send(harness, { type: "server.setAux", on: true });
    expect(ledsNow(harness).auxiliary.lit).toBe(true);
    expect(litAt({ ...RUNNING, charged: true }, "shock", 0)).toBe(true);
    expect(litAt({ ...RUNNING, charged: false }, "shock", 0)).toBe(false);
  });

  it("L15-CTL-093 keeps every key LED off in the states the shell implements", () => {
    const harness = startMachine();
    powerOn(harness);
    harness.clock.advanceBy(10_000);
    expect(lit(ledsNow(harness), KEY_LEDS)).toEqual(KEY_LEDS.map(() => false));
  });
});
