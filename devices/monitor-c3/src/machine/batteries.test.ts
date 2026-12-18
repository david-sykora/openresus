import { describe, expect, it } from "vitest";

import { DEVICE_STATUS_SCHEMAS } from "@openresus/protocol";

import {
  BOOT_MS,
  click,
  inState,
  lineKeys,
  powerOn,
  profileWith,
  send,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { TEST_HOOKS } from "./hooks.test-support.js";
import { ledsOf } from "./selectors/leds.js";
import { messageLineOf } from "./selectors/message-line.js";
import { powerBlockOf } from "./selectors/power-block.js";
import { softkeyLineOf } from "./selectors/softkeys.js";
import { statusLineOf } from "./selectors/status-line.js";
import { statusOf } from "./selectors/status.js";

import type { Harness } from "./harness.test-support.js";

function setBattery(harness: Harness, slot: 1 | 2 | 3, levelPercent: number | "absent"): void {
  send(harness, { type: "server.setBattery", slot, levelPercent });
}

function setAllBatteries(harness: Harness, levelPercent: number | "absent"): void {
  for (const slot of [1, 2, 3] as const) {
    setBattery(harness, slot, levelPercent);
  }
}

function technicalKeys(harness: Harness): readonly string[] {
  return snapshotOf(harness).context.messages.technical.map(
    (entry) => `${entry.key}:${String(entry.instance)}`,
  );
}

describe("the three module batteries and mains", () => {
  it("C3-PWR-058 does not raise the charge by itself on mains: charging times are not simulated", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: { battery1: { kind: "charged", chargePercent: 10 }, mains: true },
      }),
    });
    powerOn(harness);
    harness.clock.advanceBy(2 * 3_600_000);
    expect(snapshotOf(harness).context.slots.slot1).toBe(10);
  });

  it("C3-PWR-040 C3-PWR-064 starts with the three slots and mains of the simulation group of the profile", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: {
          battery1: { kind: "absent" },
          battery2: { kind: "charged", chargePercent: 40 },
          battery3: { kind: "charged", chargePercent: 0 },
          mains: true,
        },
      }),
    });
    expect(snapshotOf(harness).context.slots).toEqual({ slot1: "absent", slot2: 40, slot3: 0 });
    expect(snapshotOf(harness).context.mains).toBe(true);
  });

  it("C3-PWR-064 PW30 applies a battery slot at once while the device is off, starting up and on, without changing the profile", () => {
    const harness = startMachine();
    setBattery(harness, 1, 55);
    expect(snapshotOf(harness).context.slots.slot1).toBe(55);
    click(harness, "on");
    harness.clock.advanceBy(5000);
    setBattery(harness, 2, 66);
    expect(snapshotOf(harness).context.slots.slot2).toBe(66);
    harness.clock.advanceBy(BOOT_MS);
    setBattery(harness, 3, 77);
    expect(snapshotOf(harness).context.slots).toEqual({ slot1: 55, slot2: 66, slot3: 77 });
    expect(snapshotOf(harness).context.setup.simulation.battery1).toEqual({
      kind: "charged",
      chargePercent: 100,
    });
    expect(snapshotOf(harness).context.setupProfileId).toBe("factory");
  });

  it("C3-PWR-041 runs on one battery with a charge, whichever slot holds it, and without exchange between the batteries", () => {
    const harness = startMachine();
    powerOn(harness);
    setBattery(harness, 1, "absent");
    setBattery(harness, 2, "absent");
    expect(inState(harness, "on")).toBe(true);
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    expect(snapshotOf(harness).context.slots).toEqual({
      slot1: "absent",
      slot2: "absent",
      slot3: 100,
    });
  });

  it("C3-PWR-050 C3-PWR-058 C3-SET-143 neither drains nor charges the batteries by itself", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: {
          battery1: { kind: "charged", chargePercent: 50 },
          battery2: { kind: "charged", chargePercent: 20 },
          mains: true,
        },
      }),
    });
    powerOn(harness);
    harness.clock.advanceBy(7_200_000);
    expect(snapshotOf(harness).context.slots).toEqual({ slot1: 50, slot2: 20, slot3: 100 });
    send(harness, { type: "server.setMains", on: false });
    harness.clock.advanceBy(7_200_000);
    expect(snapshotOf(harness).context.slots).toEqual({ slot1: 50, slot2: 20, slot3: 100 });
  });

  it("C3-PWR-051 does not switch on when a battery is inserted into a switched-off device (OQ-555)", () => {
    const harness = startMachine();
    setBattery(harness, 1, "absent");
    setBattery(harness, 1, 100);
    expect(snapshotOf(harness).value).toBe("off");
    expect(harness.actions).toEqual([]);
  });

  it("C3-PWR-055 runs the device with any battery state on mains, also with no battery", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: {
          battery1: { kind: "absent" },
          battery2: { kind: "absent" },
          battery3: { kind: "absent" },
          mains: true,
        },
      }),
    });
    powerOn(harness);
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    harness.clock.advanceBy(60_000);
    expect(inState(harness, "on")).toBe(true);
  });
});

describe("remaining running time and the power block", () => {
  it("C3-PWR-042 C3-PWR-043 shows 570 min and four bars with three full batteries", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(powerBlockOf(snapshotOf(harness))).toMatchObject({
      form: "battery",
      bars: 4,
      minutes: 570,
    });
  });

  it("C3-PWR-043 PW30 recalculates the minutes at once on a battery change", () => {
    const harness = startMachine();
    powerOn(harness);
    setBattery(harness, 3, 50);
    expect(powerBlockOf(snapshotOf(harness)).minutes).toBe(Math.round(1.9 * 250));
    setBattery(harness, 1, "absent");
    expect(powerBlockOf(snapshotOf(harness)).minutes).toBe(Math.round(1.9 * 150));
  });

  it("C3-PWR-043 PW31 recalculates the remaining running time every 10 s", () => {
    const harness = startMachine();
    powerOn(harness);
    harness.events.length = 0;
    harness.clock.advanceBy(9999);
    expect(harness.events.filter((type) => type === "timer.runTime")).toHaveLength(0);
    harness.clock.advanceBy(1);
    harness.clock.advanceBy(10_000);
    harness.clock.advanceBy(10_000);
    expect(harness.events.filter((type) => type === "timer.runTime").length).toBeGreaterThanOrEqual(
      3,
    );
  });

  it("C3-PWR-044 shows no per-battery charge on the screen: the power block holds one value", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(Object.keys(powerBlockOf(snapshotOf(harness))).sort()).toEqual([
      "bars",
      "form",
      "minutes",
      "percent",
      "plugCharging",
    ]);
  });

  it("C3-PWR-056 shows the plug with the mean percent on mains and the bolt while a battery is below 100 %", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: { battery1: { kind: "charged", chargePercent: 90 }, mains: true },
      }),
    });
    powerOn(harness);
    expect(powerBlockOf(snapshotOf(harness))).toMatchObject({
      form: "mains",
      percent: 97,
      plugCharging: true,
    });
    setBattery(harness, 1, 100);
    expect(powerBlockOf(snapshotOf(harness))).toMatchObject({ percent: 100, plugCharging: false });
  });

  it("C3-PWR-057 PW29 PW43 switches the power block 4.5 s after mains comes on and 4.3 s after it goes off (OQ-572)", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "server.setMains", on: true });
    harness.clock.advanceBy(4499);
    expect(powerBlockOf(snapshotOf(harness)).form).toBe("battery");
    harness.clock.advanceBy(1);
    expect(powerBlockOf(snapshotOf(harness)).form).toBe("mains");
    send(harness, { type: "server.setMains", on: false });
    harness.clock.advanceBy(4299);
    expect(powerBlockOf(snapshotOf(harness)).form).toBe("mains");
    harness.clock.advanceBy(1);
    expect(powerBlockOf(snapshotOf(harness)).form).toBe("battery");
  });

  it("C3-PWR-057 PW29 restarts the delay when mains changes again before the block switched", () => {
    const harness = startMachine();
    powerOn(harness);
    send(harness, { type: "server.setMains", on: true });
    harness.clock.advanceBy(3000);
    send(harness, { type: "server.setMains", on: false });
    harness.clock.advanceBy(4299);
    expect(powerBlockOf(snapshotOf(harness)).form).toBe("battery");
    harness.clock.advanceBy(10_000);
    expect(powerBlockOf(snapshotOf(harness)).form).toBe("battery");
  });

  it("C3-PWR-057 C3-PWR-060 keeps following mains while the device is off", () => {
    const harness = startMachine();
    send(harness, { type: "server.setMains", on: true });
    expect(ledsOf(snapshotOf(harness)).power).toBe("green");
    harness.clock.advanceBy(4500);
    expect(snapshotOf(harness).context.powerBlockForm).toBe("mains");
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });
});

describe("technical texts of the batteries", () => {
  it("C3-PWR-045 PW30 raises one Battery low per present battery below 20 % and removes it at 20 % or more", () => {
    const harness = startMachine();
    powerOn(harness);
    setBattery(harness, 1, 19);
    setBattery(harness, 3, 0);
    expect(technicalKeys(harness)).toEqual(["batteryLow:1", "batteryLow:3"]);
    setBattery(harness, 1, 20);
    expect(technicalKeys(harness)).toEqual(["batteryLow:3"]);
    setBattery(harness, 3, "absent");
    expect(technicalKeys(harness)).toEqual(["noBatteryInserted:3"]);
  });

  it("C3-PWR-046 PW30 raises No battery inserted per empty slot, also on mains, until a battery is inserted", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: { battery2: { kind: "absent" }, mains: true },
      }),
    });
    powerOn(harness);
    expect(technicalKeys(harness)).toEqual(["noBatteryInserted:2"]);
    setBattery(harness, 2, 100);
    expect(technicalKeys(harness)).toEqual([]);
  });

  it("C3-PWR-059 PW29 removes Battery low when mains comes on and raises it again when mains goes off", () => {
    const harness = startMachine();
    powerOn(harness);
    setBattery(harness, 2, 10);
    expect(technicalKeys(harness)).toEqual(["batteryLow:2"]);
    send(harness, { type: "server.setMains", on: true });
    expect(technicalKeys(harness)).toEqual([]);
    send(harness, { type: "server.setMains", on: false });
    expect(technicalKeys(harness)).toEqual(["batteryLow:2"]);
  });

  it("C3-PWR-045 C3-ALM-010 raises the texts at the end of the start-up for a battery that was low before", () => {
    const harness = startMachine({
      setup: profileWith({ simulation: { battery1: { kind: "charged", chargePercent: 5 } } }),
    });
    click(harness, "on");
    harness.clock.advanceBy(BOOT_MS - 1);
    expect(technicalKeys(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(technicalKeys(harness)).toEqual(["batteryLow:1"]);
  });

  it("C3-ALM-005 C3-ALM-009 shows the newest of the texts of equal priority with the count of all", () => {
    const harness = startMachine();
    powerOn(harness);
    setBattery(harness, 1, 5);
    setBattery(harness, 2, 6);
    setBattery(harness, 3, "absent");
    const line = statusLineOf(snapshotOf(harness));
    expect(line.technical?.entry).toMatchObject({ key: "noBatteryInserted", instance: 3 });
    expect(line.technical?.count).toBe(3);
    expect(line.technical?.marks).toBe("!!!");
  });

  it("C3-PWR-047 never shows a battery fault: only a charge or an empty slot can be set", () => {
    const harness = startMachine();
    powerOn(harness);
    for (const level of [0, 1, 19, 20, 100, "absent"] as const) {
      setAllBatteries(harness, level);
      const keys = snapshotOf(harness).context.messages.technical.map((entry) => entry.key);
      expect(keys.every((key) => key === "batteryLow" || key === "noBatteryInserted")).toBe(true);
    }
  });

  it("C3-ALM-010 removes the texts at switch-off and a switch-on starts without them (MS07)", () => {
    const harness = startMachine();
    powerOn(harness);
    setBattery(harness, 1, 5);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    expect(snapshotOf(harness).context.messages.technical).toEqual([]);
    click(harness, "on");
    harness.clock.advanceBy(BOOT_MS - 1);
    expect(snapshotOf(harness).context.messages.technical).toEqual([]);
  });
});

describe("the power-supply LED and the operating LED", () => {
  it("C3-PWR-060 follows mains and the batteries at once in every power state, off included", () => {
    const harness = startMachine();
    expect(ledsOf(snapshotOf(harness)).power).toBe("off");
    send(harness, { type: "server.setMains", on: true });
    expect(ledsOf(snapshotOf(harness)).power).toBe("green");
    setBattery(harness, 2, 93);
    expect(ledsOf(snapshotOf(harness)).power).toBe("orange");
    click(harness, "on");
    harness.clock.advanceBy(1000);
    setBattery(harness, 2, 100);
    expect(ledsOf(snapshotOf(harness)).power).toBe("green");
    send(harness, { type: "server.setMains", on: false });
    expect(ledsOf(snapshotOf(harness)).power).toBe("off");
  });

  it("C3-PWR-061 lights the operating LED while the device is on and during the shutdown image, dark while off", () => {
    const harness = startMachine();
    expect(ledsOf(snapshotOf(harness)).operating).toBe("off");
    powerOn(harness);
    expect(ledsOf(snapshotOf(harness)).operating).toBe("lit");
    click(harness, "on");
    click(harness, "soft4");
    expect(ledsOf(snapshotOf(harness)).operating).toBe("lit");
    harness.clock.advanceBy(6000);
    expect(ledsOf(snapshotOf(harness)).operating).toBe("off");
  });

  it("C3-PWR-063 keeps the jog-dial light dark after the start-up while the alarm system is deferred", () => {
    const harness = startMachine();
    powerOn(harness);
    setAllBatteries(harness, 0);
    expect(ledsOf(snapshotOf(harness)).jogdial).toBe("off");
  });
});

describe("power exhaustion", () => {
  it("C3-PWR-045 PW24 PW30 shows one Battery low per module when all three slots go to 0 %, the change that starts the count included", () => {
    const harness = startMachine();
    powerOn(harness);
    setAllBatteries(harness, 0);
    expect(inState(harness, { on: { prompt: "powerDown" } })).toBe(true);
    expect(technicalKeys(harness)).toEqual(["batteryLow:1", "batteryLow:2", "batteryLow:3"]);
    expect(statusLineOf(snapshotOf(harness)).technical?.count).toBe(3);
  });

  it("C3-PWR-059 PW27 PW29 removes every Battery low in the same frame when mains comes on during the count", () => {
    const harness = startMachine();
    powerOn(harness);
    setAllBatteries(harness, 0);
    send(harness, { type: "server.setMains", on: true });
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    expect(technicalKeys(harness)).toEqual([]);
    send(harness, { type: "server.setMains", on: false });
    expect(technicalKeys(harness)).toEqual(["batteryLow:1", "batteryLow:2", "batteryLow:3"]);
  });

  it("C3-PWR-045 PW27 PW30 follows a charge during the count: the module with a charge above 20 % loses its text and the count stops", () => {
    const harness = startMachine();
    powerOn(harness);
    setAllBatteries(harness, 0);
    setBattery(harness, 2, 50);
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    expect(technicalKeys(harness)).toEqual(["batteryLow:1", "batteryLow:3"]);
  });

  it("C3-PWR-048 PW24 counts System Power-down in 10 sec down to 1 in 1 s steps, then shuts down through the shutdown image", () => {
    const harness = startMachine();
    powerOn(harness);
    setAllBatteries(harness, 0);
    expect(inState(harness, { on: { prompt: "powerDown" } })).toBe(true);
    const seen: number[] = [];
    for (let step = 0; step < 10; step += 1) {
      const params = messageLineOf(snapshotOf(harness))?.item.entry.params;
      seen.push(typeof params?.["n"] === "number" ? params["n"] : -1);
      harness.clock.advanceBy(999);
      expect(messageLineOf(snapshotOf(harness))?.item.entry.params["n"] ?? 0).toBe(10 - step);
      harness.clock.advanceBy(1);
    }
    expect(seen).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(inState(harness, "shuttingDown")).toBe(true);
    expect(harness.actions.at(-1)).toMatchObject({ type: "powerChanged", on: false });
    harness.clock.advanceBy(6000);
    expect(snapshotOf(harness).value).toBe("off");
  });

  it("C3-PWR-048 PW24 shows the count in the message line in information style with the class status", () => {
    const harness = startMachine();
    powerOn(harness);
    setAllBatteries(harness, 0);
    const line = messageLineOf(snapshotOf(harness));
    expect(line?.item).toMatchObject({
      textKey: "device.monitorC3.msg.systemPowerDown",
      style: "information",
    });
    expect(line?.item.entry.class).toBe("status");
  });

  it("C3-PWR-048 PW27 stops the count and removes the text when mains comes on or a battery gets a charge", () => {
    const harness = startMachine();
    powerOn(harness);
    setAllBatteries(harness, 0);
    harness.clock.advanceBy(3000);
    send(harness, { type: "server.setMains", on: true });
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    expect(lineKeys(harness)).toEqual([]);
    send(harness, { type: "server.setMains", on: false });
    expect(inState(harness, { on: { prompt: "powerDown" } })).toBe(true);
    setBattery(harness, 2, 1);
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    harness.clock.advanceBy(60_000);
    expect(inState(harness, "on")).toBe(true);
  });

  it("C3-PWR-048 PW24 starts the count from 10 again after it was stopped", () => {
    const harness = startMachine();
    powerOn(harness);
    setAllBatteries(harness, 0);
    harness.clock.advanceBy(5000);
    setBattery(harness, 1, 10);
    setBattery(harness, 1, 0);
    expect(messageLineOf(snapshotOf(harness))?.item.entry.params).toEqual({ n: 10 });
  });

  it("C3-PWR-048 OQ-579 PW24 starts the count when the home screen is complete if the batteries were empty at switch-on", () => {
    const harness = startMachine({
      setup: profileWith({
        simulation: {
          battery1: { kind: "charged", chargePercent: 0 },
          battery2: { kind: "absent" },
          battery3: { kind: "charged", chargePercent: 0 },
        },
      }),
    });
    click(harness, "on");
    harness.clock.advanceBy(BOOT_MS - 1);
    expect(inState(harness, "booting")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inState(harness, { on: { prompt: "powerDown" } })).toBe(true);
  });

  it("C3-PWR-048 PW24 closes an open power-off prompt when the count starts", () => {
    const harness = startMachine();
    powerOn(harness);
    click(harness, "on");
    expect(lineKeys(harness)).toEqual(["powerOff"]);
    setAllBatteries(harness, 0);
    expect(lineKeys(harness)).toEqual(["systemPowerDown"]);
  });

  it("C3-PWR-048 counts a battery at 0 % as present: a charge above 0 % in one slot prevents the count", () => {
    const harness = startMachine();
    powerOn(harness);
    setBattery(harness, 1, 0);
    setBattery(harness, 2, 0);
    setBattery(harness, 3, 0.5);
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
  });

  it("C3-PWR-048 OQ-578 gives a manual-mode request that needs the code no effect during the count", () => {
    const harness = startMachine({
      setup: profileWith({ access: { manualDefibCodeRequired: true } }),
    });
    powerOn(harness);
    setAllBatteries(harness, 0);
    click(harness, "manual");
    click(harness, "charge");
    expect(inState(harness, { on: { prompt: "powerDown", mode: "monitoring" } })).toBe(true);
    harness.clock.advanceBy(3000);
    expect(messageLineOf(snapshotOf(harness))?.item.entry.params).toEqual({ n: 7 });
  });

  it("C3-PWR-048 PW13 other keys act normally during the count and the softkeys are those of the mode", () => {
    const harness = startMachine({ hooks: TEST_HOOKS });
    powerOn(harness);
    setAllBatteries(harness, 0);
    click(harness, "aed");
    expect(inState(harness, { on: { mode: "aed", prompt: "powerDown" } })).toBe(true);
    expect(softkeyLineOf(snapshotOf(harness)).owner).toBe("mode");
  });
});

describe("the status", () => {
  it("C3-PWR-065 OQ-524 reports the slots and mains at all times and the mode only while the device is on", () => {
    const harness = startMachine();
    expect(statusOf(snapshotOf(harness))).toEqual({
      powered: false,
      setupProfileId: "factory",
      batteries: { slot1: 100, slot2: 100, slot3: 100 },
      mains: false,
    });
    click(harness, "aed");
    expect(statusOf(snapshotOf(harness))).toMatchObject({ powered: true });
    expect(statusOf(snapshotOf(harness)).mode).toBeUndefined();
    harness.clock.advanceBy(17_000);
    expect(statusOf(snapshotOf(harness))).toMatchObject({ powered: true, mode: "aed" });
    setBattery(harness, 1, "absent");
    send(harness, { type: "server.setMains", on: true });
    expect(statusOf(snapshotOf(harness))).toMatchObject({
      batteries: { slot1: "absent", slot2: 100, slot3: 100 },
      mains: true,
    });
  });

  it("C3-PWR-065 reports a status the protocol schema accepts in every power state", () => {
    const harness = startMachine();
    const accepted = (): boolean =>
      DEVICE_STATUS_SCHEMAS["monitor-c3"].safeParse(statusOf(snapshotOf(harness))).success;
    expect(accepted()).toBe(true);
    click(harness, "on");
    expect(accepted()).toBe(true);
    harness.clock.advanceBy(BOOT_MS);
    expect(accepted()).toBe(true);
    click(harness, "on");
    click(harness, "soft4");
    expect(accepted()).toBe(true);
    harness.clock.advanceBy(6000);
    expect(accepted()).toBe(true);
  });
});
