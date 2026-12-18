import { describe, expect, it } from "vitest";

import { acknowledge, deactivate } from "@openresus/device-sdk/alarms";
import type { AlarmSetState } from "@openresus/device-sdk/alarms";
import { monitorB8FactoryProfile } from "@openresus/protocol";

import { ASYSTOLE } from "../monitoring/patient.test-support.js";
import { specOfAlarm } from "./alarm-catalogue.js";
import { definitionOfReading, inputOfReading, latchesAt } from "./alarm-reading.js";
import { withLimitSetting, withPriority } from "./alarm-settings.js";
import {
  ARMED_AT,
  alarmSettings,
  evaluated,
  idsIn,
  instanceIn,
} from "./alarm-source.test-support.js";

import type { AlarmReading } from "./alarm-reading.js";
import type { SourceParts } from "./alarm-source.test-support.js";

const HR = (hr: number): SourceParts => ({ ecg: { hr } });
const PROBE_OFF: SourceParts = {
  spo2: { probeOnAt: undefined, values: { spo2: undefined, pr: undefined } },
};
const ECG_OFF: SourceParts = {
  patient: { attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } },
};
const T = ARMED_AT;

describe("MonitorB8 alarm instance transitions of 05 (AI)", () => {
  it("AI01 B8-ALM-008 B8-ALM-086 an armed alarm with a delay of 0 s whose condition becomes true is active in that frame", () => {
    const state = evaluated(HR(150));
    expect(instanceIn(state, "tachy")).toMatchObject({ status: "active", activeSinceMs: T });
  });

  it("AI02 B8-ALM-071 an armed alarm with a delay above 0 s whose condition becomes true is pending", () => {
    expect(instanceIn(evaluated(PROBE_OFF), "spo2ProbeOff")?.status).toBe("pending");
  });

  it("AI03 B8-ALM-071 a pending alarm whose condition ends is inactive again", () => {
    const pending = evaluated(PROBE_OFF);
    expect(idsIn(evaluated({}, pending, T + 1000))).toEqual([]);
  });

  it("AI04 B8-ALM-071 a pending alarm becomes active when its delay has run out", () => {
    const pending = evaluated(PROBE_OFF);
    expect(instanceIn(evaluated(PROBE_OFF, pending, T + 5000), "spo2ProbeOff")?.status).toBe(
      "active",
    );
  });

  it("AI05 B8-ALM-144 an active physiological alarm of a latching priority whose condition ends becomes latched", () => {
    const critical = evaluated(HR(180));
    expect(instanceIn(critical, "tachy")?.priority).toBe("high");
    const latched = evaluated(HR(100), critical, T + 1);
    expect(instanceIn(latched, "tachy")).toMatchObject({ status: "latched", priority: "high" });
  });

  it("AI05 B8-ALM-144 OQ-1460 the factory latching `highOnly` latches the priority the alarm had while active, not the one of the frame it ends", () => {
    const critical = evaluated(HR(180));
    const between = evaluated(HR(160), critical, T + 1);
    expect(instanceIn(between, "tachy")?.priority).toBe("medium");
    const ended = evaluated(HR(100), between, T + 2);
    expect(idsIn(ended)).toEqual([]);
    const high = evaluated(HR(180), ended, T + 3);
    expect(instanceIn(evaluated(HR(100), high, T + 4), "tachy")?.status).toBe("latched");
  });

  it("AI06 an active alarm of a priority that does not latch ends with its condition", () => {
    const medium = evaluated(HR(150));
    expect(idsIn(evaluated(HR(100), medium, T + 1))).toEqual([]);
  });

  it("AI05 B8-ALM-146 B8-SET-229 with `alarms.latching` all every physiological alarm latches, with none no alarm", () => {
    const all = alarmSettings({ latching: "all" });
    const medium = evaluated({ ...HR(150), settings: all });
    expect(
      instanceIn(evaluated({ ...HR(100), settings: all }, medium, T + 1), "tachy")?.status,
    ).toBe("latched");
    const none = alarmSettings({ latching: "none" });
    const high = evaluated({ ...HR(180), settings: none });
    expect(idsIn(evaluated({ ...HR(100), settings: none }, high, T + 1))).toEqual([]);
  });

  it("AI13 B8-ALM-145 a latched alarm whose condition holds again is the same alarm, active again", () => {
    const latched = evaluated(HR(100), evaluated(HR(180)), T + 1);
    expect(instanceIn(latched, "tachy")?.status).toBe("latched");
    const again = evaluated(HR(155), latched, T + 2);
    expect(again.set.instances).toHaveLength(1);
    expect(instanceIn(again, "tachy")).toMatchObject({
      status: "active",
      activeSinceMs: T,
      priority: "medium",
    });
  });

  it("AI15 B8-ALM-123 a deactivated alarm whose condition ends is inactive, and a recurrence is a new alarm", () => {
    const active = evaluated(ECG_OFF);
    const deactivated = { ...active, set: deactivate(active.set, ["leadsOff"]) };
    expect(instanceIn(deactivated, "leadsOff")?.status).toBe("deactivated");
    expect(instanceIn(evaluated(ECG_OFF, deactivated, T + 1), "leadsOff")?.status).toBe(
      "deactivated",
    );
    const ended = evaluated({}, deactivated, T + 2);
    expect(idsIn(ended)).toEqual([]);
    expect(instanceIn(evaluated(ECG_OFF, ended, T + 3), "leadsOff")?.status).toBe("active");
  });

  it("AI16 B8-ALM-055 a disarming ends a pending, active, acknowledged or deactivated alarm in that frame and latches none", () => {
    const withTachy = evaluated(HR(150));
    expect(idsIn(evaluated({ ...HR(150), ...ECG_OFF }, withTachy, T + 1))).toEqual(["leadsOff"]);
    const acknowledged = { ...withTachy, set: acknowledge(withTachy.set, ["tachy"]) };
    expect(instanceIn(acknowledged, "tachy")?.status).toBe("acknowledged");
    expect(idsIn(evaluated({ ...HR(150), ...ECG_OFF }, acknowledged, T + 1))).toEqual(["leadsOff"]);
    const pending = evaluated({ patient: { rhythm: ASYSTOLE } });
    expect(instanceIn(pending, "asystole")?.status).toBe("pending");
    const gone = evaluated({ patient: { rhythm: ASYSTOLE, ...ECG_OFF.patient } }, pending, T + 1);
    expect(idsIn(gone)).toEqual(["leadsOff"]);
  });

  it("AI16 B8-ALM-055 OQ-1459 a latched alarm stays latched when its parameter is disarmed", () => {
    const latched = evaluated(HR(100), evaluated(HR(180)), T + 1);
    const disarmed = evaluated({ ...HR(100), ...ECG_OFF }, latched, T + 2);
    expect(instanceIn(disarmed, "tachy")?.status).toBe("latched");
    expect(instanceIn(disarmed, "leadsOff")?.status).toBe("active");
  });

  it("AI16 B8-ALM-055 the limits stay shown: a disarmed alarm raises nothing, also at a value beyond the critical limit", () => {
    expect(idsIn(evaluated({ ...HR(200), ...ECG_OFF }))).toEqual(["leadsOff"]);
  });

  it("AI17 B8-ALM-004 an alarm that is switched off ends in any state in the frame it is switched off", () => {
    const off = withLimitSetting(monitorB8FactoryProfile, "hr", { enabled: false });
    const active = evaluated(HR(180));
    expect(idsIn(evaluated({ ...HR(180), settings: off }, active, T + 1))).toEqual([]);
  });

  it("B8-ALM-041 B8-ALM-033 OQ-1459 while `Apnea (CO2)` is active RR (CO2) Low and EtCO2 low are not raised and an active one ends in the frame the apnea alarm starts; they return when the apnea ends", () => {
    const low: SourceParts = { co2: { values: { etco2: 28, fi: 0, rr: 6 } } };
    const lows = evaluated(low);
    expect(idsIn(lows).toSorted()).toEqual(["etco2Low", "rrCo2Low"]);
    const apnea: SourceParts = {
      co2: { apnea: true, values: { etco2: 0, fi: 0, rr: 0 } },
    };
    const started = evaluated(apnea, lows, T + 1);
    expect(idsIn(started)).toEqual(["apneaCo2"]);
    expect(instanceIn(started, "apneaCo2")).toMatchObject({ status: "active", priority: "high" });
    const ended = evaluated(low, started, T + 2);
    expect(idsIn(ended).toSorted()).toEqual(["apneaCo2", "etco2Low", "rrCo2Low"]);
    expect(instanceIn(ended, "apneaCo2")?.status).toBe("latched");
  });

  it("B8-SET-222 B8-ALM-033 OQ-1462 the priority of Apnea (CO2) is its setting: high at the factory, medium when set", () => {
    const apnea: SourceParts = { co2: { apnea: true, values: { etco2: 0, fi: 0, rr: 0 } } };
    expect(instanceIn(evaluated(apnea), "apneaCo2")?.priority).toBe("high");
    const medium = withPriority(alarmSettings(), "apneaCo2", "medium");
    expect(instanceIn(evaluated({ ...apnea, settings: medium }), "apneaCo2")?.priority).toBe(
      "medium",
    );
  });

  it("B8-ALM-074 B8-ALM-053 a temperature probe taken off raises no alarm, ends an active T1 alarm and disarms the T1 alarms", () => {
    const hot = evaluated({ temperature: { value: 40 } });
    expect(idsIn(hot)).toEqual(["t1High"]);
    const off: SourceParts = { temperature: { probeOnAt: undefined, value: undefined } };
    expect(idsIn(evaluated(off, hot, T + 1))).toEqual([]);
    expect(idsIn(evaluated(off))).toEqual([]);
  });

  it("B8-ALM-041 the high alarms of EtCO2 and RR are not superseded by the apnea alarm", () => {
    const apnea: SourceParts = { co2: { apnea: true, values: { etco2: 60, fi: 0, rr: 40 } } };
    expect(idsIn(evaluated(apnea)).toSorted()).toEqual(["apneaCo2", "etco2High", "rrCo2High"]);
  });
});

describe("MonitorB8 alarm readings", () => {
  const reading = (gate: AlarmReading["gate"]): AlarmReading => ({
    id: "tachy",
    condition: true,
    priority: "medium",
    gate,
  });
  const empty: AlarmSetState = { instances: [] };
  const latched: AlarmSetState = {
    instances: [
      { id: "tachy", status: "latched", priority: "high", conditionSinceMs: 0, activeSinceMs: 0 },
    ],
  };

  it("AI16 AI17 an `on` reading is enabled with its condition, an `off` one is disabled, a `blocked` one has no condition and is enabled only while latched", () => {
    expect(inputOfReading(reading("on"), empty)).toMatchObject({ condition: true, enabled: true });
    expect(inputOfReading(reading("off"), latched)).toMatchObject({
      condition: false,
      enabled: false,
    });
    expect(inputOfReading(reading("blocked"), empty)).toMatchObject({
      condition: false,
      enabled: false,
    });
    expect(inputOfReading(reading("blocked"), latched)).toMatchObject({
      condition: false,
      enabled: true,
    });
  });

  it("B8-ALM-144 B8-ALM-146 B8-ALM-076 which alarms latch for each setting of `alarms.latching`", () => {
    const tachy = specOfAlarm("tachy");
    const leadsOff = specOfAlarm("leadsOff");
    expect([
      latchesAt("highOnly", tachy, "high"),
      latchesAt("highOnly", tachy, "medium"),
      latchesAt("all", tachy, "low"),
      latchesAt("none", tachy, "high"),
      latchesAt("highOnly", leadsOff, "high"),
      latchesAt("all", leadsOff, "high"),
    ]).toEqual([true, false, true, false, false, false]);
  });

  it("B8-ALM-144 OQ-1460 the definition of an alarm that is active uses the priority it had, a new alarm the priority of its reading", () => {
    const ended: AlarmReading = { ...reading("on"), condition: false };
    expect(definitionOfReading(ended, latched, "highOnly")).toEqual({
      id: "tachy",
      onsetDelayMs: 0,
      latches: true,
    });
    expect(definitionOfReading(ended, empty, "highOnly").latches).toBe(false);
    expect(definitionOfReading(reading("on"), latched, "highOnly").latches).toBe(false);
    expect(inputOfReading(ended, latched).priority).toBe("high");
    expect(inputOfReading(reading("on"), latched).priority).toBe("medium");
    expect(inputOfReading({ ...reading("blocked"), condition: false }, latched).priority).toBe(
      "high",
    );
  });
});
