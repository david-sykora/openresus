import { describe, expect, it } from "vitest";

import { highestPriority } from "@openresus/device-sdk/alarms";
import type { AlarmInstance } from "@openresus/device-sdk/alarms";

import { addMessage, EMPTY_MESSAGES, selectAlarmArea } from "../messages/message-model.js";
import { fixedPriorityOf } from "./alarm-catalogue.js";
import { areaEntriesOf, rankedAlarmsOf } from "./alarm-list.js";
import { IDLE_ALARMS } from "./alarm-model.js";

import type { AlarmsState } from "./alarm-model.js";

function instance(
  id: string,
  status: AlarmInstance["status"],
  priority: AlarmInstance["priority"],
  activeSinceMs: number | undefined,
): AlarmInstance {
  return { id, status, priority, conditionSinceMs: activeSinceMs ?? 0, activeSinceMs };
}

function stateOf(...instances: readonly AlarmInstance[]): AlarmsState {
  return { ...IDLE_ALARMS, running: true, set: { instances } };
}

describe("MonitorB8 ranked alarm list", () => {
  it("B8-ALM-081 the list is ordered high, medium, low, then physiological before technical within a priority, then the newest first", () => {
    const ranked = rankedAlarmsOf(
      stateOf(
        instance("checkNibp", "active", "low", 9000),
        instance("leadsOff", "active", "medium", 8000),
        instance("t1High", "active", "medium", 1000),
        instance("etco2High", "active", "medium", 5000),
        instance("tachy", "active", "high", 2000),
        instance("brady", "active", "low", 3000),
      ),
    );
    expect(ranked.map((alarm) => alarm.id)).toEqual([
      "tachy",
      "etco2High",
      "t1High",
      "leadsOff",
      "brady",
      "checkNibp",
    ]);
  });

  it("B8-ALM-081 OQ-1466 alarms of one priority and kind that became active in the same frame show in the order of their internal id", () => {
    const sameFrame = rankedAlarmsOf(
      stateOf(
        instance("nibpSysHigh", "active", "medium", 5000),
        instance("rrCo2High", "active", "medium", 5000),
        instance("nibpDiaHigh", "active", "medium", 5000),
        instance("etco2High", "active", "medium", 5000),
      ),
    );
    expect(sameFrame.map((alarm) => alarm.id)).toEqual([
      "etco2High",
      "nibpDiaHigh",
      "nibpSysHigh",
      "rrCo2High",
    ]);
    const newer = rankedAlarmsOf(
      stateOf(
        instance("nibpDiaHigh", "active", "medium", 5000),
        instance("tachy", "active", "medium", 5001),
      ),
    );
    expect(newer.map((alarm) => alarm.id)).toEqual(["tachy", "nibpDiaHigh"]);
  });

  it("B8-ALM-009 the first entry has the highest priority, and the lower alarms stay in the list", () => {
    const ranked = rankedAlarmsOf(
      stateOf(instance("t1High", "active", "medium", 1), instance("asystole", "active", "high", 2)),
    );
    expect(ranked[0]?.id).toBe("asystole");
    expect(highestPriority(ranked)).toBe("high");
    expect(ranked.map((alarm) => alarm.id)).toContain("t1High");
  });

  it("B8-ALM-093 an entry carries its priority, kind, box target and state", () => {
    const [first, second] = rankedAlarmsOf(
      stateOf(
        instance("etco2High", "acknowledged", "medium", 7),
        instance("leadsOff", "active", "low", 8),
      ),
    );
    expect(first).toEqual({
      id: "etco2High",
      priority: "medium",
      kind: "physiological",
      box: "etco2",
      status: "acknowledged",
      activeSinceMs: 7,
    });
    expect(second).toMatchObject({ kind: "technical", box: undefined, status: "active" });
  });

  it("B8-ALM-086 OQ-1465 a pending alarm is not in the list", () => {
    const ranked = rankedAlarmsOf(
      stateOf(
        instance("spo2ProbeOff", "pending", "medium", undefined),
        instance("tachy", "active", "medium", 1),
      ),
    );
    expect(ranked.map((alarm) => alarm.id)).toEqual(["tachy"]);
  });

  it("B8-ALM-001 an id that is not an alarm of the device is not in the list, and no alarm has the informational priority", () => {
    const ranked = rankedAlarmsOf(stateOf(instance("notImplemented", "active", "low", 1)));
    expect(ranked).toEqual([]);
    expect(fixedPriorityOf("informational")).toBe("low");
    expect(fixedPriorityOf("high")).toBe("high");
  });

  it("B8-ALM-085 the alarm area shows active and latched alarms in rank order and not acknowledged or deactivated ones", () => {
    const entries = areaEntriesOf(
      rankedAlarmsOf(
        stateOf(
          instance("tachy", "latched", "high", 1),
          instance("t1High", "acknowledged", "medium", 2),
          instance("leadsOff", "deactivated", "medium", 3),
          instance("etco2Low", "active", "medium", 4),
        ),
      ),
    );
    expect(entries).toEqual([
      { key: "tachy", priority: "high" },
      { key: "etco2Low", priority: "medium" },
    ]);
  });

  it("B8-ALM-205 B8-OPT-006 the Not Implemented notice is ordered after every alarm and is no alarm of the list", () => {
    const ranked = rankedAlarmsOf(
      stateOf(instance("checkNibp", "active", "low", 1), instance("tachy", "active", "high", 2)),
    );
    const notice = addMessage(EMPTY_MESSAGES, "notImplemented", 0);
    const boxes = selectAlarmArea(notice, areaEntriesOf(ranked), 0);
    expect(boxes.map((box) => [box.key, box.kind])).toEqual([
      ["tachy", "high"],
      ["checkNibp", "low"],
      ["notImplemented", "info"],
    ]);
    expect(ranked.map((alarm) => alarm.id)).not.toContain("notImplemented");
  });
});
