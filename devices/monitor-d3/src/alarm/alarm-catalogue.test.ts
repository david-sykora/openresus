import { describe, expect, it } from "vitest";

import { catalogueText } from "../catalogue.test-support.js";
import { specOf } from "../messages/message-catalogue.js";
import {
  ALARM_CATALOGUE,
  ALARM_S_VOLUME,
  LETHAL_ONSET_MS,
  LIMIT_ALARMS,
  PARA_ROW_IDS,
  isAlarmId,
  specOfAlarm,
} from "./alarm-catalogue.js";

const LOCALES = ["en", "cs", "uk"] as const;

/** The alarm texts of 05 with the row of its table: id, kind, level source, class, area, parameter row, onset delay. */
const EXPECTED: readonly (readonly [
  string,
  string,
  string,
  string | undefined,
  string,
  string | undefined,
  string,
])[] = [
  ["hrTooHigh", "phys", "row:hr", undefined, "phys", "hr", "none"],
  ["hrTooLow", "phys", "row:hr", undefined, "phys", "hr", "none"],
  ["prTooHigh", "phys", "row:pr", undefined, "phys", "pr", "none"],
  ["prTooLow", "phys", "row:pr", undefined, "phys", "pr", "none"],
  ["spo2TooHigh", "phys", "row:spo2", undefined, "phys", "spo2", "none"],
  ["spo2TooLow", "phys", "row:spo2", undefined, "phys", "spo2", "none"],
  ["nibpSysTooHigh", "phys", "row:nibpSys", undefined, "phys", "nibpSys", "none"],
  ["nibpSysTooLow", "phys", "row:nibpSys", undefined, "phys", "nibpSys", "none"],
  ["nibpMeanTooHigh", "phys", "row:nibpMean", undefined, "phys", "nibpMean", "none"],
  ["nibpMeanTooLow", "phys", "row:nibpMean", undefined, "phys", "nibpMean", "none"],
  ["nibpDiaTooHigh", "phys", "row:nibpDia", undefined, "phys", "nibpDia", "none"],
  ["nibpDiaTooLow", "phys", "row:nibpDia", undefined, "phys", "nibpDia", "none"],
  ["etco2TooHigh", "phys", "row:etco2", undefined, "phys", "etco2", "none"],
  ["etco2TooLow", "phys", "row:etco2", undefined, "phys", "etco2", "none"],
  ["fico2TooHigh", "phys", "row:fico2", undefined, "phys", "fico2", "none"],
  ["awrrTooHigh", "phys", "row:awrr", undefined, "phys", "awrr", "none"],
  ["awrrTooLow", "phys", "row:awrr", undefined, "phys", "awrr", "none"],
  ["spo2Desat", "phys", "fixed:high", undefined, "phys", undefined, "none"],
  ["co2Apnea", "phys", "fixed:high", undefined, "phys", undefined, "none"],
  ["noPulse", "phys", "fixed:low", undefined, "phys", undefined, "none"],
  ["asystole", "phys", "fixed:high", undefined, "phys", undefined, "asystole"],
  ["vFibVTach", "phys", "fixed:high", undefined, "phys", undefined, "lethal"],
  ["vTach", "phys", "fixed:high", undefined, "phys", undefined, "lethal"],
  ["ventBrady", "phys", "fixed:high", undefined, "phys", undefined, "lethal"],
  ["extremeTachy", "phys", "fixed:high", undefined, "phys", undefined, "none"],
  ["extremeBrady", "phys", "fixed:high", undefined, "phys", undefined, "none"],
  ["ecgLeadOff", "tech", "ecgLeadOff", "B", "tech", undefined, "none"],
  ["padsPaddlesOff", "tech", "fixed:low", "B", "tech", undefined, "none"],
  ["spo2SensorOff", "tech", "spo2SensorOff", "B", "tech", undefined, "none"],
  ["nibpFailure", "tech", "fixed:low", "A", "tech", undefined, "none"],
  ["ecgNoise", "tech", "fixed:low", "A", "tech", undefined, "none"],
  ["noBattery", "tech", "fixed:low", "C", "tech", undefined, "none"],
  ["lowBattery", "special", "fixed:high", undefined, "tech", undefined, "none"],
  ["batteryDepleted", "special", "fixed:high", undefined, "none", undefined, "none"],
  ["padsCableOff", "tech", "fixed:high", "C", "tech", undefined, "none"],
  ["padsOff", "tech", "fixed:high", "C", "tech", undefined, "none"],
  ["pacerStoppedAbnormally", "tech", "fixed:high", "C", "tech", undefined, "none"],
];

function levelSourceText(level: ReturnType<typeof specOfAlarm>["level"]): string {
  switch (level.source) {
    case "row":
      return `row:${level.row}`;
    case "fixed":
      return `fixed:${level.level}`;
    case "ecgLeadOff":
    case "spo2SensorOff":
      return level.source;
  }
}

describe("MonitorD3 alarm catalogue", () => {
  it("D3-ALM-001 D3-ALM-002 D3-ALM-011 every alarm of 05 is in the catalogue with its kind, level source, class, area, parameter row and onset delay", () => {
    expect(ALARM_CATALOGUE.map((spec) => spec.id)).toEqual(EXPECTED.map((row) => row[0]));
    for (const [id, kind, level, alarmClass, area, row, onset] of EXPECTED) {
      const spec = ALARM_CATALOGUE.find((candidate) => candidate.id === id);
      expect(spec, id).toMatchObject({ id, kind, alarmClass, area, row, onset });
      expect(spec === undefined ? "" : levelSourceText(spec.level), id).toBe(level);
    }
  });

  it("D3-ALM-002 a physiological alarm is never special and only technical alarms have a class; the derived alarms are always high", () => {
    for (const spec of ALARM_CATALOGUE) {
      expect(spec.alarmClass !== undefined, spec.id).toBe(spec.kind === "tech");
    }
    for (const id of [
      "asystole",
      "vFibVTach",
      "vTach",
      "ventBrady",
      "extremeTachy",
      "extremeBrady",
    ] as const) {
      expect(specOfAlarm(id).level).toEqual({ source: "fixed", level: "high" });
    }
    expect(LETHAL_ONSET_MS).toBe(4000);
    expect(ALARM_S_VOLUME).toBe(10);
  });

  it("D3-ALM-065 the exclusive alarms are Asystole, V-Fib/V-Tach, V-Tach, Vent. Brady and SpO2 Desat", () => {
    expect(ALARM_CATALOGUE.filter((spec) => spec.exclusive).map((spec) => spec.id)).toEqual([
      "spo2Desat",
      "asystole",
      "vFibVTach",
      "vTach",
      "ventBrady",
    ]);
  });

  it("D3-MSG-008 D3-MSG-020 every text of every alarm is a key of the message catalogue with the lifetime per 05 and the place of its area, and exists in en, cs and uk", () => {
    for (const spec of ALARM_CATALOGUE) {
      for (const key of spec.messageKeys) {
        const message = specOf(key);
        expect(message, key).toBeDefined();
        expect(message?.lifetime, key).toEqual({ type: "alarm" });
        expect(message?.place, key).toBe(spec.area === "phys" ? "physAlarmArea" : "techAlarmArea");
        for (const locale of LOCALES) {
          expect(
            catalogueText(locale, `device.monitorD3.msg.${key}`)?.length ?? 0,
            `${locale} ${key}`,
          ).toBeGreaterThan(0);
        }
      }
    }
    expect(specOfAlarm("batteryDepleted").messageKeys).toEqual([]);
  });

  it("D3-MSG-020 the limit alarms are the nine rows with a Too High and a Too Low text, FiCO2 only high; every row is a parameter row", () => {
    expect(LIMIT_ALARMS).toHaveLength(17);
    expect(new Set(LIMIT_ALARMS.map((ref) => ref.row))).toEqual(new Set(PARA_ROW_IDS));
    expect(LIMIT_ALARMS.filter((ref) => ref.row === "fico2")).toHaveLength(1);
    for (const ref of LIMIT_ALARMS) {
      expect(specOfAlarm(ref.id)).toMatchObject({ row: ref.row, messageKeys: [ref.id] });
    }
  });

  it("D3-ALM-070 D3-ALM-073 the lead-off alarm and the NIBP failure alarm each have one instance with the five and the seven texts of 05", () => {
    expect(specOfAlarm("ecgLeadOff").messageKeys).toHaveLength(5);
    expect(specOfAlarm("nibpFailure").messageKeys).toHaveLength(7);
    expect(isAlarmId("nibpFailure")).toBe(true);
    expect(isAlarmId("unknown")).toBe(false);
  });
});
