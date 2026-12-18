import { describe, expect, it } from "vitest";

import { MonitorB8SetupProfileSchema, monitorB8FactoryProfile } from "@openresus/protocol";

import { specOf } from "../messages/message-catalogue.js";
import {
  ALARM_CATALOGUE,
  ALARM_IDS,
  ALARM_KIND_ORDER,
  isAlarmId,
  specOfAlarm,
} from "./alarm-catalogue.js";
import { basicPriorityOf } from "./alarm-reading.js";

import type { AlarmId, AlarmKind, BoxTarget, PrioritySource } from "./alarm-catalogue.js";

type Row = readonly [AlarmId, AlarmKind, BoxTarget | undefined, string];

/** The alarms of the tables of 05 with their kind, box target and priority source (field or fixed). */
const ROWS: readonly Row[] = [
  ["tachy", "physiological", "hr", "field:tachy"],
  ["brady", "physiological", "hr", "field:brady"],
  ["spo2High", "physiological", "spo2", "field:spo2High"],
  ["spo2Low", "physiological", "spo2", "field:spo2Low"],
  ["prHigh", "physiological", "pr", "field:tachy"],
  ["prLow", "physiological", "pr", "field:brady"],
  ["nibpSysHigh", "physiological", "nibp", "field:nibp"],
  ["nibpSysLow", "physiological", "nibp", "field:nibp"],
  ["nibpDiaHigh", "physiological", "nibp", "field:nibp"],
  ["nibpDiaLow", "physiological", "nibp", "field:nibp"],
  ["nibpMeanHigh", "physiological", "nibp", "field:nibp"],
  ["nibpMeanLow", "physiological", "nibp", "field:nibp"],
  ["etco2High", "physiological", "etco2", "field:co2"],
  ["etco2Low", "physiological", "etco2", "field:co2"],
  ["rrCo2High", "physiological", "rr", "field:rrCo2"],
  ["rrCo2Low", "physiological", "rr", "field:rrCo2"],
  ["apneaCo2", "physiological", "rr", "field:apneaCo2"],
  ["t1High", "physiological", "t1", "field:temperature"],
  ["t1Low", "physiological", "t1", "field:temperature"],
  ["asystole", "physiological", "hr", "fixed:high"],
  ["vfibVtach", "physiological", "hr", "fixed:high"],
  ["vtach", "physiological", "hr", "field:vTach"],
  ["leadsOff", "technical", undefined, "field:leadsOff"],
  ["spo2ProbeOff", "technical", undefined, "field:spo2ProbeOff"],
  ["noSpo2Pulse", "technical", undefined, "fixed:medium"],
  ["checkSampleLine", "technical", undefined, "fixed:medium"],
  ["checkNibp", "technical", undefined, "fixed:low"],
  ["nibpAirLeakageAlarm", "technical", undefined, "fixed:low"],
  ["nibpCuffOcclusion", "technical", undefined, "fixed:low"],
  ["nibpCuffLooseAlarm", "technical", undefined, "fixed:low"],
];

function describeSource(source: PrioritySource): string {
  return source.kind === "field" ? `field:${source.field}` : `fixed:${source.priority}`;
}

describe("MonitorB8 alarm catalogue", () => {
  it("B8-ALM-001 every alarm text of the tables of 05 is in the catalogue with its kind, box target and priority source", () => {
    expect(ALARM_CATALOGUE.map((spec) => spec.id)).toEqual(ROWS.map(([id]) => id));
    for (const [id, kind, box, source] of ROWS) {
      const spec = specOfAlarm(id);
      expect([spec.kind, spec.box, describeSource(spec.priority)]).toEqual([kind, box, source]);
    }
  });

  it("B8-ALM-001 every alarm is a physiological or technical message of the alarm area in the message catalogue (12) that its alarm owns", () => {
    for (const spec of ALARM_CATALOGUE) {
      const message = specOf(spec.id);
      expect(message?.places).toContain("alarm");
      expect(message?.kind).toBe(spec.kind === "physiological" ? "phys" : "tech");
      expect(message?.lifetime.type).toBe(spec.id === "checkSampleLine" ? "while" : "alarm");
    }
  });

  it("B8-ALM-093 only a physiological alarm gets an alarm box (B8-ALM-095: technical alarms do not change the windows)", () => {
    for (const spec of ALARM_CATALOGUE) {
      expect(spec.box === undefined).toBe(spec.kind === "technical");
    }
  });

  it("B8-ALM-081 the kind order puts physiological alarms before technical ones", () => {
    expect(ALARM_KIND_ORDER).toEqual(["physiological", "technical"]);
  });

  it("B8-ALM-062 B8-ALM-071 only the derived arrhythmia alarms and `SpO2 probe off` wait 5 s", () => {
    const delayed = ALARM_CATALOGUE.filter((spec) => spec.onsetDelayMs > 0);
    expect(delayed.map((spec) => [spec.id, spec.onsetDelayMs])).toEqual([
      ["asystole", 5000],
      ["vfibVtach", 5000],
      ["vtach", 5000],
      ["spo2ProbeOff", 5000],
    ]);
  });

  it("B8-ALM-011 the priorities are fixed: high, medium or low; `Escalating` is no value of the priority fields", () => {
    for (const spec of ALARM_CATALOGUE) {
      expect(["high", "medium", "low"]).toContain(
        basicPriorityOf(spec, monitorB8FactoryProfile.alarms),
      );
    }
    const escalating = {
      ...monitorB8FactoryProfile,
      alarms: {
        ...monitorB8FactoryProfile.alarms,
        priority: { ...monitorB8FactoryProfile.alarms.priority, tachy: "escalating" },
      },
    };
    expect(MonitorB8SetupProfileSchema.safeParse(escalating).success).toBe(false);
  });

  it("B8-ALM-020 B8-ALM-037 the factory priorities of the profile are those of 05 (OQ-1224, OQ-1223)", () => {
    const priorities = ALARM_CATALOGUE.map((spec) => [
      spec.id,
      basicPriorityOf(spec, monitorB8FactoryProfile.alarms),
    ]);
    expect(Object.fromEntries(priorities)).toMatchObject({
      tachy: "medium",
      brady: "medium",
      vtach: "high",
      asystole: "high",
      vfibVtach: "high",
      apneaCo2: "high",
      leadsOff: "medium",
      spo2ProbeOff: "medium",
      noSpo2Pulse: "medium",
      checkSampleLine: "medium",
      checkNibp: "low",
    });
  });

  it("B8-ALM-001 the ids are unique and isAlarmId tells an alarm from any other string", () => {
    expect(new Set(ALARM_IDS).size).toBe(ALARM_IDS.length);
    expect(isAlarmId("tachy")).toBe(true);
    expect(isAlarmId("notImplemented")).toBe(false);
    expect(isAlarmId("")).toBe(false);
  });
});
