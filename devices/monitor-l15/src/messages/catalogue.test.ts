import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { MessageTree } from "@openresus/i18n";

import { MESSAGE_CATALOGUE, messageSpec } from "./catalogue.js";
import { formatCounter } from "./format-counter.js";

function messageGroup(locale: string): MessageTree {
  const root = Object.entries(catalogues).find(([tag]) => tag === locale)?.[1];
  const device = Object.entries(root ?? {}).find(([name]) => name === "device")?.[1];
  const monitor = Object.entries(typeof device === "object" ? device : {}).find(
    ([name]) => name === "monitorL15",
  )?.[1];
  const group = Object.entries(typeof monitor === "object" ? monitor : {}).find(
    ([name]) => name === "msg",
  )?.[1];
  if (typeof group !== "object") {
    throw new Error(`No message group in ${locale}`);
  }
  return group;
}

describe("message catalogue data", () => {
  it("L15-MSG-004 L15-MSG-001 has a class and a row for exactly the keys of the i18n catalogue", () => {
    const catalogueKeys = Object.keys(MESSAGE_CATALOGUE).sort();
    expect(catalogueKeys).toEqual(Object.keys(messageGroup("en")).sort());
    expect(catalogueKeys).toEqual(Object.keys(messageGroup("cs")).sort());
  });

  it("L15-MSG-001 L15-MSG-007 reads the class and the row of a message", () => {
    expect(messageSpec("pacingStopped")).toEqual({ class: "alarm", row: "lower" });
    expect(messageSpec("syncMode")).toEqual({ class: "status", row: "status" });
    expect(messageSpec("pushShock")).toEqual({ class: "prompt", row: "panel" });
    expect(messageSpec("transmissionCompleted")).toEqual({ class: "info", row: "lower" });
  });
});

describe("message number formats", () => {
  const english = createTranslator({ locale: "en", catalogues });

  it("L15-MSG-008 formats counters as m:ss", () => {
    expect(formatCounter(30)).toBe("0:30");
    expect(formatCounter(39)).toBe("0:39");
    expect(formatCounter(0)).toBe("0:00");
    expect(formatCounter(59.9)).toBe("0:59");
    expect(formatCounter(60)).toBe("1:00");
    expect(formatCounter(112)).toBe("1:52");
    expect(formatCounter(721)).toBe("12:01");
    expect(formatCounter(-5)).toBe("0:00");
  });

  it("L15-MSG-008 writes the counter into the apnea alarm text", () => {
    expect(english.t("device.monitorL15.msg.alarmNoBreath", { counter: formatCounter(30) })).toBe(
      "Alarm Apnea 0:30",
    );
  });

  it("L15-MSG-008 puts no space before J in prompts and one space in the energy dialog", () => {
    expect(english.t("device.monitorL15.msg.chargingTo", { energy: 200 })).toBe("Charging to 200J");
    expect(english.t("device.monitorL15.msg.availableEnergy", { energy: 200 })).toBe(
      "200J Available",
    );
    expect(english.t("device.monitorL15.msg.energyValue", { energy: 200 })).toBe("200 J");
  });

  it("L15-MSG-008 puts one space before the pacing units", () => {
    expect(
      english.t("device.monitorL15.msg.pacerLine", { mode: "Demand", rate: 60, current: 0 }),
    ).toBe("Demand 60 PPM 0 mA");
    expect(
      english.t("device.monitorL15.msg.pacerLine", { mode: "Non-Demand", rate: 80, current: 70 }),
    ).toBe("Non-Demand 80 PPM 70 mA");
  });

  it("L15-MSG-009 names the battery well in the battery messages", () => {
    expect(english.t("device.monitorL15.msg.batteryLow", { battery: 1 })).toBe("Battery 1 low");
    expect(english.t("device.monitorL15.msg.replaceBattery", { battery: 2 })).toBe(
      "Replace battery 2",
    );
    expect(english.t("device.monitorL15.msg.cannotChargeBattery", { battery: 1 })).toBe(
      "Cannot Charge Battery 1",
    );
  });
});

describe("message casing", () => {
  const english = createTranslator({ locale: "en", catalogues });

  it("L15-MSG-006 renders the catalogue text as written, in mixed case with the control names in their own spelling", () => {
    expect(english.t("device.monitorL15.msg.pushAnalyze")).toBe("Push ANALYZE");
    expect(english.t("device.monitorL15.msg.pushShock")).toBe("Push SHOCK button!");
    expect(english.t("device.monitorL15.msg.toCancelPushSpeedDial")).toBe(
      "To cancel, push Speed Dial",
    );
    expect(english.t("device.monitorL15.msg.energyDelivered")).toBe("Energy delivered");
  });
});
