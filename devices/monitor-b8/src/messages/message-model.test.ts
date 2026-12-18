import { describe, expect, it } from "vitest";

import {
  EMPTY_MESSAGES,
  MAX_AREA_BOXES,
  addMessage,
  messagesOfPlace,
  removeMessage,
  selectAlarmArea,
} from "./message-model.js";

import type { AlarmAreaEntry } from "./message-model.js";

const FIVE_ALARMS: readonly AlarmAreaEntry[] = [
  { key: "asystole", priority: "high" },
  { key: "tachy", priority: "medium" },
  { key: "spo2Low", priority: "medium" },
  { key: "t1High", priority: "low" },
  { key: "leadsOff", priority: "low" },
];

describe("MonitorB8 message model", () => {
  it("B8-MSG-010 selection is a pure function of the state, the alarm entries and the clock: the same inputs give the same boxes", () => {
    const state = addMessage(EMPTY_MESSAGES, "notImplemented", 100);
    expect(selectAlarmArea(state, [], 200)).toEqual(selectAlarmArea(state, [], 200));
    expect(state).toEqual(addMessage(EMPTY_MESSAGES, "notImplemented", 100));
  });

  it("B8-MSG-002 B8-MSG-003 the alarm entries come first in the order of the alarm system, then the informational messages", () => {
    const state = addMessage(EMPTY_MESSAGES, "notImplemented", 0);
    const boxes = selectAlarmArea(state, FIVE_ALARMS.slice(0, 2), 0);
    expect(boxes.map((box) => [box.key, box.kind])).toEqual([
      ["asystole", "high"],
      ["tachy", "medium"],
      ["notImplemented", "info"],
    ]);
    expect(boxes.map((box) => box.textKey)).toEqual([
      "device.monitorB8.msg.asystole",
      "device.monitorB8.msg.tachy",
      "device.monitorB8.msg.notImplemented",
    ]);
  });

  it("B8-MSG-002 B8-OPT-006 shows at most five boxes: with five alarms the notice is hidden, and appears when a box becomes free", () => {
    expect(MAX_AREA_BOXES).toBe(5);
    const state = addMessage(EMPTY_MESSAGES, "notImplemented", 0);
    expect(selectAlarmArea(state, FIVE_ALARMS, 1000).map((box) => box.key)).toEqual(
      FIVE_ALARMS.map((alarm) => alarm.key),
    );
    expect(selectAlarmArea(state, FIVE_ALARMS.slice(1), 1000).map((box) => box.key)).toEqual([
      "tachy",
      "spo2Low",
      "t1High",
      "leadsOff",
      "notImplemented",
    ]);
  });

  it("B8-OPT-006 B8-MSG-005 a hidden notice runs on: it is gone at its 3.0 s although a box frees up later", () => {
    const state = addMessage(EMPTY_MESSAGES, "notImplemented", 0);
    expect(selectAlarmArea(state, FIVE_ALARMS.slice(1), 2999)).toHaveLength(5);
    expect(selectAlarmArea(state, FIVE_ALARMS.slice(1), 3000).map((box) => box.key)).toEqual([
      "tachy",
      "spo2Low",
      "t1High",
      "leadsOff",
    ]);
  });

  it("B8-MSG-005 a timed message ends at its duration, a duration of the caller overrides the catalogue, a while message has no end", () => {
    const timed = addMessage(EMPTY_MESSAGES, "leadChanged", 1000);
    expect(timed.entries[0]?.expiresAt).toBe(11_000);
    expect(addMessage(EMPTY_MESSAGES, "leadChanged", 1000, 500).entries[0]?.expiresAt).toBe(1500);
    expect(addMessage(EMPTY_MESSAGES, "probeOff", 1000).entries[0]?.expiresAt).toBeUndefined();
    expect(messagesOfPlace(timed, "wave", 10_999)).toHaveLength(1);
    expect(messagesOfPlace(timed, "wave", 11_000)).toHaveLength(0);
  });

  it("B8-OPT-004 adding a message again replaces it, makes it the newest and restarts its time", () => {
    const first = addMessage(EMPTY_MESSAGES, "notImplemented", 0);
    const second = addMessage(first, "notImplemented", 2000);
    expect(second.entries).toHaveLength(1);
    expect(second.entries[0]?.expiresAt).toBe(5000);
    expect(second.counter).toBe(2);
  });

  it("B8-MSG-004 informational messages never latch: a message of the alarm area that is not an alarm is removed at once", () => {
    const state = addMessage(EMPTY_MESSAGES, "notImplemented", 0);
    expect(removeMessage(state, "notImplemented").entries).toEqual([]);
    expect(removeMessage(state, "leadsOff").entries).toHaveLength(1);
  });

  it("B8-MSG-001 B8-MSG-006 B8-MSG-007 keeps the messages of the four places apart: a message of two places is in both", () => {
    let state = addMessage(EMPTY_MESSAGES, "checkSampleLine", 0);
    state = addMessage(state, "leadsOffWave", 0);
    state = addMessage(state, "l12CableOff", 0);
    state = addMessage(state, "probeOff", 0);
    expect(messagesOfPlace(state, "alarm", 0).map((entry) => entry.key)).toEqual([
      "checkSampleLine",
    ]);
    expect(messagesOfPlace(state, "param", 0).map((entry) => entry.key)).toEqual([
      "probeOff",
      "checkSampleLine",
    ]);
    expect(messagesOfPlace(state, "wave", 0).map((entry) => entry.key)).toEqual(["leadsOffWave"]);
    expect(messagesOfPlace(state, "lead12", 0).map((entry) => entry.key)).toEqual(["l12CableOff"]);
  });

  it("B8-MSG-004 the alarm area shows an alarm-area message that is no informational one only when the alarm system lists it", () => {
    const state = addMessage(EMPTY_MESSAGES, "checkSampleLine", 0);
    expect(selectAlarmArea(state, [], 0)).toEqual([]);
  });

  it("B8-MSG-017 B8-MSG-005 a message that lasts until the next NIBP start has no end of its own: it stays until its owner removes it", () => {
    const state = addMessage(EMPTY_MESSAGES, "nibpAirLeakage", 1000);
    expect(state.entries[0]?.expiresAt).toBeUndefined();
    expect(messagesOfPlace(state, "param", 3_600_000)).toHaveLength(1);
    expect(removeMessage(state, "nibpAirLeakage").entries).toEqual([]);
  });
});
