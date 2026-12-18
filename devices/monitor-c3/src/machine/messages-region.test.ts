import { describe, expect, it } from "vitest";

import { MONITOR_C3_SETUP_PROFILES } from "@openresus/protocol";

import { catalogueText } from "../catalogue.test-support.js";
import {
  BOOT_MS,
  click,
  lineKeys,
  powerOn,
  send,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { messageLineOf } from "./selectors/message-line.js";
import { statusLineOf } from "./selectors/status-line.js";

import type { Harness } from "./harness.test-support.js";

function started(key: "on" | "aed" | "manual" = "on"): Harness {
  const harness = startMachine();
  powerOn(harness, key);
  return harness;
}

function technical(harness: Harness): readonly string[] {
  return snapshotOf(harness).context.messages.technical.map((entry) => entry.key);
}

describe("technical texts", () => {
  it("C3-MSG-001 has separate text places: a technical text in the status/alarm line and a prompt in the message line at the same time", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "co2SensorLoose" });
    click(harness, "on");
    expect(statusLineOf(snapshotOf(harness)).technical?.entry.key).toBe("co2SensorLoose");
    expect(messageLineOf(snapshotOf(harness))?.item.entry.key).toBe("powerOff");
  });

  it("MS01 C3-ALM-010 adds a technical text with its sequence number and shows it in the status/alarm line in the same frame", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "co2SensorLoose" });
    expect(technical(harness)).toEqual(["co2SensorLoose"]);
    expect(statusLineOf(snapshotOf(harness)).technical?.entry.key).toBe("co2SensorLoose");
    expect(snapshotOf(harness).context.messages.technical[0]?.seq).toBe(1);
  });

  it("MS02 C3-ALM-009 replaces the parameters of an active text and makes it the newest again", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "ecgElectrodeLoose", params: { x: "R" } });
    send(harness, { type: "msg.add", key: "ecgElectrodesLoose" });
    send(harness, { type: "msg.add", key: "ecgElectrodeLoose", params: { x: "L" } });
    expect(statusLineOf(snapshotOf(harness)).technical?.entry).toMatchObject({
      key: "ecgElectrodeLoose",
      params: { x: "L" },
    });
    expect(technical(harness)).toHaveLength(2);
  });

  it("MS03 C3-ALM-010 removes a text in the frame its condition ends and the next one appears at once", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "oxiCalibrating" });
    send(harness, { type: "msg.add", key: "co2SensorLoose" });
    expect(statusLineOf(snapshotOf(harness)).technical?.count).toBe(2);
    send(harness, { type: "msg.remove", key: "co2SensorLoose" });
    expect(statusLineOf(snapshotOf(harness)).technical?.entry.key).toBe("oxiCalibrating");
    send(harness, { type: "msg.remove", key: "oxiCalibrating" });
    expect(statusLineOf(snapshotOf(harness)).technical).toBeUndefined();
  });

  it("C3-ALM-005 C3-MSG-001 shows the patient label and the time block in the status/alarm line while no text is active", () => {
    const harness = started();
    const line = statusLineOf(snapshotOf(harness));
    expect(line.technical).toBeUndefined();
    expect(line.patientLabelKey).toBe("device.monitorC3.msg.patIdNa");
    expect(catalogueText("en", line.patientLabelKey)).toBe("Pat.ID n/a");
  });

  it("C3-ALM-005 C3-MSG-008 is visual only: a technical text makes no tone and no voice", () => {
    const harness = started();
    harness.clock.advanceBy(5000);
    harness.effects.length = 0;
    send(harness, { type: "msg.add", key: "connectTherapyElectrAlarm" });
    send(harness, { type: "msg.add", key: "co2SensorLoose" });
    expect(harness.effects).toEqual([]);
  });

  it("C3-ALM-010 removes no text by a key: the Alarm key, Event and Back leave the texts", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "co2SensorLoose" });
    for (const key of ["alarm", "event", "back", "home", "browser"] as const) {
      click(harness, key);
    }
    expect(technical(harness)).toEqual(["co2SensorLoose"]);
  });

  it("C3-MSG-010 C3-ALM-010 MS07 removes every text at switch-off, and a switch-on starts without any", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "co2SensorLoose" });
    send(harness, { type: "msg.add", key: "powerOff" });
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    expect(snapshotOf(harness).context.messages).toEqual({ technical: [], line: [], counter: 0 });
    click(harness, "on");
    harness.clock.advanceBy(BOOT_MS - 1);
    expect(technical(harness)).toEqual([]);
    expect(messageLineOf(snapshotOf(harness))).toBeUndefined();
  });
});

describe("message-line items", () => {
  it("MS04 C3-MSG-005 adds an item with its class; a timed item ends after the catalogue time of 3 s (OQ-776)", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "notImplemented" });
    expect(lineKeys(harness)).toEqual(["notImplemented"]);
    harness.clock.advanceBy(2999);
    expect(lineKeys(harness)).toEqual(["notImplemented"]);
    harness.clock.advanceBy(1);
    expect(lineKeys(harness)).toEqual([]);
    expect(messageLineOf(snapshotOf(harness))).toBeUndefined();
  });

  it("MS04 C3-MSG-005 gives a timed item the duration of the event when it names one", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "notImplemented", durationMs: 500 });
    harness.clock.advanceBy(499);
    expect(lineKeys(harness)).toEqual(["notImplemented"]);
    harness.clock.advanceBy(1);
    expect(lineKeys(harness)).toEqual([]);
  });

  it("MS04 restarts the time of a timed item that is added again: the old time does not end it", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "notImplemented" });
    harness.clock.advanceBy(2000);
    send(harness, { type: "msg.add", key: "notImplemented" });
    harness.clock.advanceBy(2999);
    expect(lineKeys(harness)).toEqual(["notImplemented"]);
    harness.clock.advanceBy(1);
    expect(lineKeys(harness)).toEqual([]);
  });

  it("MS05 C3-MSG-005 an item that lasts while its state holds has no timer and ends with msg.remove", () => {
    const harness = started();
    const timers = harness.clock.pendingTimerCount();
    send(harness, { type: "msg.add", key: "enterCode" });
    expect(harness.clock.pendingTimerCount()).toBe(timers);
    harness.clock.advanceBy(3_600_000);
    expect(lineKeys(harness)).toEqual(["enterCode"]);
    send(harness, { type: "msg.remove", key: "enterCode" });
    expect(lineKeys(harness)).toEqual([]);
  });

  it("MS05 C3-MSG-017 removing a timed item stops its timer; a hidden timed item that ran out is not shown later", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "notImplemented" });
    send(harness, { type: "msg.add", key: "systemPowerDown", params: { n: 9 } });
    harness.clock.advanceBy(3500);
    send(harness, { type: "msg.remove", key: "systemPowerDown" });
    expect(messageLineOf(snapshotOf(harness))).toBeUndefined();
    send(harness, { type: "msg.add", key: "notImplemented" });
    send(harness, { type: "msg.remove", key: "notImplemented" });
    harness.clock.advanceBy(10_000);
    expect(lineKeys(harness)).toEqual([]);
  });

  it("C3-MSG-017 shows the prompt over the countdown over a notice, and the newest within a class", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "notImplemented" });
    expect(messageLineOf(snapshotOf(harness))?.item.entry.key).toBe("notImplemented");
    send(harness, { type: "msg.add", key: "systemPowerDown", params: { n: 5 } });
    expect(messageLineOf(snapshotOf(harness))?.item.entry.key).toBe("systemPowerDown");
    send(harness, { type: "msg.add", key: "powerOff" });
    expect(messageLineOf(snapshotOf(harness))?.item.entry.key).toBe("powerOff");
  });

  it("C3-MSG-003 C3-MSG-018 draws the same message line in every mode: the item does not depend on the mode", () => {
    for (const key of ["on", "aed", "manual"] as const) {
      const harness = started(key);
      click(harness, "on");
      expect(messageLineOf(snapshotOf(harness))?.item.textKey).toBe(
        "device.monitorC3.msg.powerOff",
      );
    }
  });

  it("C3-MSG-018 the message line is drawn only while it has content", () => {
    const harness = started();
    expect(messageLineOf(snapshotOf(harness))).toBeUndefined();
    click(harness, "on");
    expect(messageLineOf(snapshotOf(harness))).toBeDefined();
    click(harness, "soft7");
    expect(messageLineOf(snapshotOf(harness))).toBeUndefined();
  });

  it("C3-MSG-021 shows no message during the start-up sequence and the shutdown image", () => {
    const harness = startMachine();
    click(harness, "on");
    harness.clock.advanceBy(10_000);
    expect(messageLineOf(snapshotOf(harness))).toBeUndefined();
    expect(statusLineOf(snapshotOf(harness)).technical).toBeUndefined();
    harness.clock.advanceBy(BOOT_MS);
    click(harness, "on");
    click(harness, "soft4");
    expect(messageLineOf(snapshotOf(harness))).toBeUndefined();
  });

  it("C3-MSG-004 shows one text per line: a second item hides the first, it does not stack", () => {
    const harness = started();
    send(harness, { type: "msg.add", key: "powerOff" });
    send(harness, { type: "msg.add", key: "codeInvalid" });
    expect(messageLineOf(snapshotOf(harness))?.item.entry.key).toBe("codeInvalid");
  });
});

describe("the texts of the catalogue", () => {
  it("MS08 C3-MSG-014 takes the texts from the catalogue of the language of the setup in force: another language waits for the next switch-on", () => {
    const harness = started();
    const czech = {
      ...(MONITOR_C3_SETUP_PROFILES["factory"] ?? snapshotOf(harness).context.setup),
      system: { language: "cs" },
    } as const;
    send(harness, {
      type: "setup.changed",
      profileId: snapshotOf(harness).context.setupProfileId,
      profile: czech,
    });
    expect(snapshotOf(harness).context.setup.system.language).toBe("en");
    expect(catalogueText("en", "device.monitorC3.msg.powerOff")).toBe("Power off?");
    expect(catalogueText("cs", "device.monitorC3.msg.powerOff")).toBeTruthy();
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    click(harness, "on");
    expect(snapshotOf(harness).context.setup.system.language).toBe("cs");
  });

  it("C3-MSG-007 keeps the jog-dial symbol out of the texts: the catalogue holds the text only", () => {
    for (const key of [
      "device.monitorC3.msg.pressAnalyse",
      "device.monitorC3.msg.performCpr",
      "device.monitorC3.msg.charging",
      "device.monitorC3.msg.selectIntensity",
    ] as const) {
      expect(catalogueText("en", key)).not.toMatch(/[◉●○⊙]/u);
    }
  });
});
