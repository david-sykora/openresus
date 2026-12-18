import { describe, expect, it } from "vitest";

import type { MonitorL15Battery } from "@openresus/protocol";

import {
  BOOT_MS,
  holdOnToPowerOff,
  messageKeys,
  powerOn,
  profileWith,
  send,
  snapshotOf,
  startMachine,
  tapOn,
} from "./harness.test-support.js";

import type { BatteryLevel, WellNumber } from "./battery.js";
import type { Harness } from "./harness.test-support.js";

function charged(chargePercent: number): MonitorL15Battery {
  return { kind: "charged", chargePercent };
}

const ABSENT: MonitorL15Battery = { kind: "absent" };

/** A device that is on with the given wells, past the 3 s of the self-test message. */
function startWith(
  first: MonitorL15Battery,
  second: MonitorL15Battery,
  rate = 0,
  settleMs = 3000,
): Harness {
  const harness = startMachine({
    setup: profileWith({ simulation: { battery1: first, battery2: second } }),
    drainPercentPerMinute: rate,
  });
  powerOn(harness);
  harness.clock.advanceBy(settleMs);
  harness.tones.length = 0;
  return harness;
}

function setBattery(harness: Harness, well: WellNumber, level: BatteryLevel): void {
  send(harness, { type: "server.setBattery", well, level });
}

function paramsOf(
  harness: Harness,
  key: string,
): Readonly<Record<string, string | number>> | undefined {
  return snapshotOf(harness).context.messages.active.find((message) => message.key === key)?.params;
}

describe("low and very low battery", () => {
  it("L15-PWR-021 PW02 L15-MSG-009 shows Battery 1 low with the priority 3 tone once at 15 %", () => {
    const harness = startWith(charged(50), ABSENT);
    setBattery(harness, 1, 16);
    expect(messageKeys(harness)).toEqual([]);
    setBattery(harness, 1, 15);
    expect(messageKeys(harness)).toEqual(["batteryLow"]);
    expect(paramsOf(harness, "batteryLow")).toEqual({ battery: 1 });
    expect(harness.tones).toEqual(["tone-priority3"]);
    expect(snapshotOf(harness).matches({ on: { power: { level: "low" } } })).toBe(true);
  });

  it("L15-PWR-021 PW02 keeps the low state from 15 % down to 5 % inclusive", () => {
    const harness = startWith(charged(50), ABSENT);
    setBattery(harness, 1, 5);
    expect(messageKeys(harness)).toEqual(["batteryLow"]);
    expect(snapshotOf(harness).matches({ on: { power: { level: "low" } } })).toBe(true);
    expect(harness.tones).toEqual(["tone-priority3"]);
  });

  it("L15-PWR-021 PW02 names the well in use, which is the lower-charged one", () => {
    const harness = startWith(charged(90), charged(12));
    expect(messageKeys(harness)).toEqual(["batteryLow"]);
    expect(paramsOf(harness, "batteryLow")).toEqual({ battery: 2 });
  });

  it("L15-PWR-021 PW02 announces a level once, not again for the same state", () => {
    const harness = startWith(charged(50), ABSENT);
    setBattery(harness, 1, 14);
    const first = snapshotOf(harness).context.messages.active[0]?.seq;
    setBattery(harness, 1, 13);
    setBattery(harness, 1, 12);
    expect(harness.tones).toEqual(["tone-priority3"]);
    expect(snapshotOf(harness).context.messages.active[0]?.seq).toBe(first);
  });

  it("L15-PWR-021 PW03 shows Replace battery 1 below 5 % with tone, log line and voice when both are below 5 %", () => {
    const harness = startWith(charged(50), ABSENT);
    setBattery(harness, 1, 15);
    harness.tones.length = 0;
    setBattery(harness, 1, 4.99);
    expect(messageKeys(harness)).toEqual(["replaceBattery"]);
    expect(paramsOf(harness, "replaceBattery")).toEqual({ battery: 1 });
    expect(harness.tones).toEqual(["tone-priority3"]);
    expect(harness.logs.map((log) => log.text)).toEqual(["Replace battery"]);
    expect(harness.voices).toEqual(["voice-replace-battery"]);
    expect(snapshotOf(harness).matches({ on: { power: { level: "veryLow" } } })).toBe(true);
  });

  it("L15-PWR-021 PW03 plays the replace-battery voice only when both batteries are below 5 %", () => {
    const harness = startWith(charged(50), charged(80));
    setBattery(harness, 1, 4);
    expect(harness.logs.map((log) => log.text)).toEqual(["Replace battery"]);
    expect(harness.voices).toEqual([]);
    setBattery(harness, 2, 3);
    expect(harness.voices).toEqual(["voice-replace-battery"]);
  });

  it("L15-PWR-021 PW03 plays the voice at power on when both batteries are below 5 %", () => {
    const harness = startMachine({
      setup: profileWith({ simulation: { battery1: charged(3), battery2: charged(4) } }),
    });
    powerOn(harness);
    expect(harness.voices).toEqual(["voice-replace-battery"]);
    expect(messageKeys(harness)).toContain("replaceBattery");
  });

  it("L15-PWR-021 PW02 PW03 PW05 follows the thresholds at 5 %, 4.99 %, 15 % and 15.01 %", () => {
    const harness = startWith(charged(50), ABSENT);
    const states: string[] = [];
    for (const level of [15.01, 15, 5, 4.99, 5, 15.01]) {
      setBattery(harness, 1, level);
      states.push(messageKeys(harness).join(","));
    }
    expect(states).toEqual(["", "batteryLow", "batteryLow", "replaceBattery", "batteryLow", ""]);
  });

  it("L15-PWR-021 PW05 removes the messages when the level rises above 15 %", () => {
    const harness = startWith(charged(10), ABSENT);
    expect(messageKeys(harness)).toEqual(["batteryLow"]);
    setBattery(harness, 1, 80);
    expect(messageKeys(harness)).toEqual([]);
    expect(snapshotOf(harness).matches({ on: { power: { level: "ok" } } })).toBe(true);
    expect(snapshotOf(harness).context.announcedWell).toBeUndefined();
  });

  it("L15-PWR-020 PW04 switches to the other battery with adequate charge instead of announcing replace", () => {
    const harness = startWith(charged(10), charged(12));
    expect(paramsOf(harness, "batteryLow")).toEqual({ battery: 1 });
    harness.tones.length = 0;
    setBattery(harness, 1, 4);
    expect(messageKeys(harness)).toEqual(["batteryLow"]);
    expect(paramsOf(harness, "batteryLow")).toEqual({ battery: 2 });
    expect(harness.tones).toEqual(["tone-priority3", "tone-priority3"]);
    expect(harness.logs.map((log) => log.text)).toEqual(["Replace battery"]);
    expect(snapshotOf(harness).context.inUse).toBe(2);
  });

  it("L15-PWR-020 PW04 PW05 drops the messages when the other battery is charged enough to need none", () => {
    const harness = startWith(charged(10), charged(12));
    setBattery(harness, 1, 4);
    setBattery(harness, 2, 90);
    expect(messageKeys(harness)).toEqual([]);
  });

  it("L15-PWR-020 PW01 re-selects the battery in use when a well is set", () => {
    const harness = startWith(charged(50), charged(90));
    setBattery(harness, 2, 10);
    expect(paramsOf(harness, "batteryLow")).toEqual({ battery: 2 });
    setBattery(harness, 2, "absent");
    expect(messageKeys(harness)).toEqual([]);
  });

  it("L15-PWR-021 L15-MSG-009 keeps the low battery messages while they last and removes them at power off", () => {
    const harness = startWith(charged(10), ABSENT);
    harness.clock.advanceBy(3_600_000);
    expect(messageKeys(harness)).toEqual(["batteryLow"]);
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).context.messages.active).toEqual([]);
  });
});

describe("power loss", () => {
  it("L15-PWR-022 PW12 TOP12 turns the device off when the last capacity is used up", () => {
    const harness = startWith(charged(3), ABSENT);
    setBattery(harness, 1, 0);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    expect(harness.actions.at(-1)).toMatchObject({ type: "powerChanged", on: false });
    expect(snapshotOf(harness).context.messages.active).toEqual([]);
  });

  it("L15-PWR-022 PW12 TOP12 turns the device off when the only battery is removed or faulty", () => {
    const removed = startWith(charged(50), ABSENT);
    setBattery(removed, 1, "absent");
    expect(snapshotOf(removed).matches("off")).toBe(true);
    const faulty = startWith(charged(50), ABSENT);
    setBattery(faulty, 1, "faulty");
    expect(snapshotOf(faulty).matches("off")).toBe(true);
  });

  it("L15-PWR-022 PW12 keeps the device on while one battery has capacity left", () => {
    const harness = startWith(charged(0), charged(40));
    expect(snapshotOf(harness).matches("on")).toBe(true);
    setBattery(harness, 2, 0);
    expect(snapshotOf(harness).matches("off")).toBe(true);
  });

  it("L15-PWR-022 PW12 TOP12 keeps the device on with auxiliary power when the batteries are empty", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: { battery1: ABSENT, battery2: ABSENT, auxiliaryPower: true },
      }),
    });
    powerOn(harness);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    setBattery(harness, 1, 0);
    expect(snapshotOf(harness).matches("on")).toBe(true);
  });

  it("L15-PWR-022 PW08 PW12 turns the device off when auxiliary power is removed and no battery is left", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: { battery1: ABSENT, battery2: ABSENT, auxiliaryPower: true },
      }),
    });
    powerOn(harness);
    send(harness, { type: "server.setAux", on: false });
    expect(snapshotOf(harness).matches("off")).toBe(true);
  });

  it("L15-PWR-022 PW12 turns the device off at the end of the boot sequence when there is no power", () => {
    const harness = startMachine({
      setup: profileWith({ simulation: { battery1: ABSENT, battery2: ABSENT } }),
    });
    tapOn(harness);
    harness.clock.advanceBy(BOOT_MS - 1);
    expect(snapshotOf(harness).matches("booting")).toBe(true);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).matches("off")).toBe(true);
  });
});

describe("auxiliary power and charging", () => {
  it("L15-PWR-023 PW07 PW08 removes low-battery messages on auxiliary power and restores them without it", () => {
    const harness = startWith(charged(10), ABSENT);
    expect(messageKeys(harness)).toEqual(["batteryLow"]);
    send(harness, { type: "server.setAux", on: true });
    expect(messageKeys(harness)).toEqual([]);
    expect(snapshotOf(harness).matches({ on: { power: { supply: "aux" } } })).toBe(true);
    setBattery(harness, 1, 3);
    expect(messageKeys(harness)).toEqual([]);
    harness.tones.length = 0;
    send(harness, { type: "server.setAux", on: false });
    expect(messageKeys(harness)).toEqual(["replaceBattery"]);
    expect(snapshotOf(harness).matches({ on: { power: { supply: "battery" } } })).toBe(true);
    expect(harness.tones).toEqual(["tone-priority3"]);
  });

  it("L15-PWR-023 PW11 charges the installed batteries on auxiliary power and ends at full", () => {
    const harness = startWith(charged(60), charged(100));
    send(harness, { type: "server.setAux", on: true });
    harness.clock.advanceBy(1234);
    expect(snapshotOf(harness).matches({ on: { power: { charge: "charging" } } })).toBe(true);
    expect(snapshotOf(harness).context.chargingSinceMs).toBe(BOOT_MS + 3000);
    setBattery(harness, 1, 100);
    expect(snapshotOf(harness).matches({ on: { power: { charge: "full" } } })).toBe(true);
    expect(snapshotOf(harness).context.chargingSinceMs).toBeUndefined();
  });

  it("L15-PWR-023 PW11 does not charge without an installed battery or on battery supply", () => {
    const harness = startWith(charged(60), ABSENT);
    expect(snapshotOf(harness).matches({ on: { power: { charge: "none" } } })).toBe(true);
    send(harness, { type: "server.setAux", on: true });
    setBattery(harness, 1, "absent");
    expect(snapshotOf(harness).matches({ on: { power: { charge: "none" } } })).toBe(true);
  });

  it("L15-PWR-025 PW09 lets an unrecognised battery power the device without low-battery messages", () => {
    const harness = startWith({ kind: "unrecognised" }, ABSENT);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(messageKeys(harness)).toEqual([]);
    harness.clock.advanceBy(3_600_000);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(messageKeys(harness)).toEqual([]);
  });

  it("L15-PWR-025 PW10 shows Cannot Charge Battery X for a faulty battery on auxiliary power", () => {
    const harness = startWith(charged(50), charged(50));
    send(harness, { type: "server.setAux", on: true });
    setBattery(harness, 2, "faulty");
    expect(messageKeys(harness)).toEqual(["cannotChargeBattery"]);
    expect(paramsOf(harness, "cannotChargeBattery")).toEqual({ battery: 2 });
    expect(snapshotOf(harness).matches({ on: { power: { charge: "failed" } } })).toBe(true);
  });

  it("L15-PWR-025 PW10 shows Cannot Charge Batteries when both fail and Battery X when one recovers", () => {
    const harness = startWith(charged(50), charged(50));
    send(harness, { type: "server.setAux", on: true });
    setBattery(harness, 1, "faulty");
    expect(paramsOf(harness, "cannotChargeBattery")).toEqual({ battery: 1 });
    setBattery(harness, 2, "faulty");
    expect(messageKeys(harness)).toEqual(["cannotChargeBatteries"]);
    setBattery(harness, 1, 70);
    expect(messageKeys(harness)).toEqual(["cannotChargeBattery"]);
    expect(paramsOf(harness, "cannotChargeBattery")).toEqual({ battery: 2 });
    setBattery(harness, 2, 70);
    expect(messageKeys(harness)).toEqual([]);
  });

  it("L15-PWR-025 PW10 removes the failure message when auxiliary power goes", () => {
    const harness = startWith(charged(50), charged(50));
    send(harness, { type: "server.setAux", on: true });
    setBattery(harness, 1, "faulty");
    send(harness, { type: "server.setAux", on: false });
    expect(messageKeys(harness)).toEqual([]);
  });
});

describe("battery drain", () => {
  it("L15-PWR-024 PW06 lowers the battery in use at every 10 s tick of the clock", () => {
    const harness = startWith(charged(80), charged(20), 6, 0);
    harness.clock.advanceBy(9999);
    expect(snapshotOf(harness).context.wells.well2).toEqual(charged(20));
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).context.wells).toEqual({ well1: charged(80), well2: charged(19) });
    harness.clock.advanceBy(10_000);
    expect(snapshotOf(harness).context.wells.well2).toEqual(charged(18));
  });

  it("L15-PWR-024 PW06 does not drain by default", () => {
    const harness = startWith(charged(80), charged(20));
    harness.clock.advanceBy(3_600_000);
    expect(snapshotOf(harness).context.wells).toEqual({ well1: charged(80), well2: charged(20) });
  });

  it("L15-PWR-024 PW06 reaches the low and replace messages and then power loss by drain alone", () => {
    const harness = startWith(charged(16), ABSENT, 6, 3000);
    harness.clock.advanceBy(7000);
    expect(messageKeys(harness)).toEqual(["batteryLow"]);
    harness.clock.advanceBy(100_000);
    expect(messageKeys(harness)).toEqual(["batteryLow"]);
    expect(snapshotOf(harness).context.wells.well1).toEqual(charged(5));
    harness.clock.advanceBy(10_000);
    expect(messageKeys(harness)).toEqual(["replaceBattery"]);
    harness.clock.advanceBy(30_000);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    harness.clock.advanceBy(10_000);
    expect(snapshotOf(harness).matches("off")).toBe(true);
  });

  it("L15-PWR-024 PW07 PW08 does not drain on auxiliary power and counts from the return to battery supply", () => {
    const harness = startWith(charged(50), ABSENT, 6, 0);
    send(harness, { type: "server.setAux", on: true });
    harness.clock.advanceBy(60_000);
    expect(snapshotOf(harness).context.wells.well1).toEqual(charged(50));
    send(harness, { type: "server.setAux", on: false });
    harness.clock.advanceBy(10_000);
    expect(snapshotOf(harness).context.wells.well1).toEqual(charged(49));
  });

  it("L15-PWR-024 PW01 lets the instructor set the level directly during a drain", () => {
    const harness = startWith(charged(50), ABSENT, 6, 0);
    harness.clock.advanceBy(10_000);
    setBattery(harness, 1, 90);
    harness.clock.advanceBy(10_000);
    expect(snapshotOf(harness).context.wells.well1).toEqual(charged(89));
  });
});

describe("power off with batteries", () => {
  it("L15-PWR-020 TOP16 keeps the wells and auxiliary power across power off and updates them while off", () => {
    const harness = startWith(charged(50), charged(60));
    holdOnToPowerOff(harness);
    setBattery(harness, 1, 20);
    send(harness, { type: "server.setAux", on: true });
    expect(snapshotOf(harness).context.wells).toEqual({ well1: charged(20), well2: charged(60) });
    expect(snapshotOf(harness).context.auxConnected).toBe(true);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    expect(messageKeys(harness)).toEqual([]);
  });
});
