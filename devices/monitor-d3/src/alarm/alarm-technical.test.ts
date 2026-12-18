import { describe, expect, it } from "vitest";

import { ALARM_SPECS, specOfAlarm } from "./alarm-catalogue.js";
import {
  FACTORY_ALARMS,
  activeIdsOf,
  evaluateAt,
  factsWith,
  idsOf,
  instanceIn,
} from "./alarm-facts.test-support.js";
import { withEcgLeadOffLevel, withSpo2SensorOffLevel } from "./alarm-settings-update.js";

import type { PacerAlarmId } from "../pacer/pacer-alarm-facts.js";
import type { AlarmFacts } from "./alarm-facts.js";

const MODES: readonly AlarmFacts["mode"][] = ["monitor", "manual", "pacer", "aed"];

function pacerFacts(ids: readonly PacerAlarmId[]): AlarmFacts["pacer"] {
  return ids.map((id) => ({ id, raisedAtMs: 1000 }));
}

describe("MonitorD3 technical alarms", () => {
  it("D3-ALM-070 D3-SET-218 ECG Lead Off holds for a lead-off condition of a cable ECG in Monitor, Manual Defib and Pacer mode, at the session level (factory low), class B", () => {
    for (const mode of MODES) {
      const evaluation = evaluateAt(factsWith({ mode, leadOff: "ecgRaLeadOff" }));
      expect(activeIdsOf(evaluation).includes("ecgLeadOff"), mode).toBe(mode !== "aed");
    }
    const factory = evaluateAt(factsWith({ leadOff: "ecgLeadOff" }));
    expect(instanceIn(factory, "ecgLeadOff")?.priority).toBe("low");
    expect(ALARM_SPECS.ecgLeadOff.alarmClass).toBe("B");
    const session = withEcgLeadOffLevel(FACTORY_ALARMS, "high");
    expect(
      instanceIn(evaluateAt(factsWith({ leadOff: "ecgLeadOff" }), 0, session), "ecgLeadOff")
        ?.priority,
    ).toBe("high");
    expect(idsOf(evaluateAt(factsWith({ padsSource: true, leadOff: undefined })))).not.toContain(
      "ecgLeadOff",
    );
  });

  it("D3-ALM-071 Pads/Paddles Off holds in Monitor and Manual Defib mode only, low and fixed, class B: never in Pacer or AED mode", () => {
    for (const mode of MODES) {
      const evaluation = evaluateAt(factsWith({ mode, padsSource: true, padsOff: true }));
      expect(activeIdsOf(evaluation).includes("padsPaddlesOff"), mode).toBe(
        mode === "monitor" || mode === "manual",
      );
    }
    const session = withEcgLeadOffLevel(withSpo2SensorOffLevel(FACTORY_ALARMS, "high"), "high");
    const evaluation = evaluateAt(factsWith({ padsSource: true, padsOff: true }), 0, session);
    expect(instanceIn(evaluation, "padsPaddlesOff")?.priority).toBe("low");
    expect(ALARM_SPECS.padsPaddlesOff.alarmClass).toBe("B");
  });

  it("D3-ALM-072 D3-SET-219 D3-ALM-215 SpO2 Sensor Off holds while the layout shows SpO2 and the probe is off, at the session level, class B", () => {
    const off = factsWith({ sensorOff: true, spo2: undefined, pr: undefined });
    expect(instanceIn(evaluateAt(off), "spo2SensorOff")?.priority).toBe("low");
    const session = withSpo2SensorOffLevel(FACTORY_ALARMS, "medium");
    expect(instanceIn(evaluateAt(off, 0, session), "spo2SensorOff")?.priority).toBe("medium");
    expect(idsOf(evaluateAt({ ...off, blocks: { ...off.blocks, spo2: false } }))).not.toContain(
      "spo2SensorOff",
    );
    expect(ALARM_SPECS.spo2SensorOff.alarmClass).toBe("B");
  });

  it("D3-ALM-073 D3-ALM-081 an NIBP failure holds from the end of the measurement until the next start, low and fixed, class A, one instance for every kind", () => {
    const failed = evaluateAt(factsWith({ nibpCondition: "nibpWeakSignal" }));
    expect(instanceIn(failed, "nibpFailure")).toMatchObject({ status: "active", priority: "low" });
    const replaced = evaluateAt(
      factsWith({ nibpCondition: "nibpAirLeak" }),
      5,
      FACTORY_ALARMS,
      failed.set,
    );
    expect(replaced.set.instances.filter((instance) => instance.id === "nibpFailure")).toHaveLength(
      1,
    );
    const next = evaluateAt(
      factsWith({ nibpCondition: undefined }),
      9,
      FACTORY_ALARMS,
      replaced.set,
    );
    expect(instanceIn(next, "nibpFailure")).toBeUndefined();
    expect(ALARM_SPECS.nibpFailure.alarmClass).toBe("A");
  });

  it("D3-ALM-074 OQ-2220 ECG Noise holds while the noise flag is set and the ECG is valid, in Monitor, Manual Defib and Pacer mode, low, class A", () => {
    for (const mode of MODES) {
      const evaluation = evaluateAt(factsWith({ mode, ecgNoise: true }));
      expect(activeIdsOf(evaluation).includes("ecgNoise"), mode).toBe(mode !== "aed");
    }
    expect(idsOf(evaluateAt(factsWith({ ecgNoise: true, ecgValid: false })))).not.toContain(
      "ecgNoise",
    );
    expect(instanceIn(evaluateAt(factsWith({ ecgNoise: true })), "ecgNoise")?.priority).toBe("low");
    expect(ALARM_SPECS.ecgNoise.alarmClass).toBe("A");
  });

  it("D3-ALM-075 No Battery holds while the slot is empty, low, class C", () => {
    expect(instanceIn(evaluateAt(factsWith({ noBattery: true })), "noBattery")).toMatchObject({
      status: "active",
      priority: "low",
    });
    expect(ALARM_SPECS.noBattery.alarmClass).toBe("C");
    expect(idsOf(evaluateAt(factsWith({ noBattery: false })))).toEqual([]);
  });

  it("D3-ALM-076 D3-ALM-077 OQ-2216 Low Battery and the depleted alarm are special alarms signalled as high, without a class", () => {
    const evaluation = evaluateAt(factsWith({ lowBattery: true }));
    expect(instanceIn(evaluation, "lowBattery")).toMatchObject({
      status: "active",
      priority: "high",
    });
    const depleted = evaluateAt(factsWith({ depleted: true }));
    expect(instanceIn(depleted, "batteryDepleted")?.priority).toBe("high");
    expect(ALARM_SPECS.lowBattery).toMatchObject({
      kind: "special",
      alarmClass: undefined,
      area: "tech",
    });
    expect(ALARM_SPECS.batteryDepleted).toMatchObject({
      kind: "special",
      area: "none",
      messageKeys: [],
    });
  });

  it("D3-ALM-079 AL06 technical and special alarms never latch, even with latching on: they end with their condition", () => {
    const on = evaluateAt(factsWith({ noBattery: true, lowBattery: true, sensorOff: true }));
    const latching = { ...FACTORY_ALARMS, latching: true };
    const active = evaluateAt(
      factsWith({ noBattery: true, lowBattery: true, sensorOff: true }),
      0,
      latching,
    );
    expect(activeIdsOf(active).length).toBe(activeIdsOf(on).length);
    const ended = evaluateAt(factsWith({}), 5, latching, active.set);
    expect(ended.set.instances).toEqual([]);
  });

  it("D3-ALM-080 a technical alarm and a physiological alarm of the same parameter can be active together; while the ECG is not valid no HR limit or derived alarm holds", () => {
    const together = evaluateAt(factsWith({ hr: 130, leadOff: "ecgLeadOff", ecgNoise: true }));
    expect(activeIdsOf(together)).toEqual(
      expect.arrayContaining(["hrTooHigh", "ecgLeadOff", "ecgNoise"]),
    );
    const invalid = factsWith({
      ecgValid: false,
      hr: undefined,
      leadOff: "ecgLeadOff",
      rhythm: { generatorId: "asystole", rateBpm: null },
    });
    expect(activeIdsOf(evaluateAt(invalid, 9000))).toEqual(["ecgLeadOff"]);
  });
});

describe("MonitorD3 pacer alarms", () => {
  it.each([
    ["padsCableOff", "padsCableOff"],
    ["padsOff", "padsOff"],
    ["pacerStoppedAbnormally", "pacerStoppedAbnormally"],
  ] as const)(
    "D3-ALM-085 D3-ALM-086 D3-ALM-088 the fact %s raises the alarm %s: high, fixed, class C, in Pacer mode only",
    (fact, id) => {
      const facts = factsWith({ mode: "pacer", pacer: pacerFacts([fact]) });
      expect(instanceIn(evaluateAt(facts), id)).toMatchObject({
        status: "active",
        priority: "high",
      });
      expect(specOfAlarm(id).alarmClass).toBe("C");
      expect(idsOf(evaluateAt({ ...facts, mode: "monitor" }))).not.toContain(id);
      expect(idsOf(evaluateAt({ ...facts, pacer: [] }))).not.toContain(id);
    },
  );

  it("D3-ALM-086 D3-ALM-088 pads off while pacing gives Pads Off and Pacer Stopped Abnormally together; when the pads are on again only the second stays until pacing starts", () => {
    const both = evaluateAt(
      factsWith({ mode: "pacer", pacer: pacerFacts(["padsOff", "pacerStoppedAbnormally"]) }),
    );
    expect(activeIdsOf(both)).toEqual(["padsOff", "pacerStoppedAbnormally"]);
    const padsOn = evaluateAt(
      factsWith({ mode: "pacer", pacer: pacerFacts(["pacerStoppedAbnormally"]) }),
      5,
      FACTORY_ALARMS,
      both.set,
    );
    expect(activeIdsOf(padsOn)).toEqual(["pacerStoppedAbnormally"]);
    const started = evaluateAt(
      factsWith({ mode: "pacer", pacer: [] }),
      9,
      FACTORY_ALARMS,
      padsOn.set,
    );
    expect(started.set.instances).toEqual([]);
  });

  it("D3-ALM-087 D3-ALM-089 the pacer ECG Lead Off replaces the lead-off alarm in the same instance, high and class C; otherwise D3-ALM-070 applies in Pacer mode", () => {
    const pacerLead = factsWith({
      mode: "pacer",
      leadOff: "ecgLaLeadOff",
      pacer: pacerFacts(["pacerEcgLeadOff"]),
    });
    const replaced = evaluateAt(pacerLead);
    expect(replaced.set.instances.filter((instance) => instance.id === "ecgLeadOff")).toHaveLength(
      1,
    );
    expect(instanceIn(replaced, "ecgLeadOff")?.priority).toBe("high");
    const plain = evaluateAt(factsWith({ mode: "pacer", leadOff: "ecgLaLeadOff" }));
    expect(instanceIn(plain, "ecgLeadOff")?.priority).toBe("low");
    const back = evaluateAt(
      factsWith({ mode: "pacer", leadOff: "ecgLaLeadOff" }),
      5,
      FACTORY_ALARMS,
      replaced.set,
    );
    expect(instanceIn(back, "ecgLeadOff")).toMatchObject({ status: "active", priority: "low" });
  });

  it("D3-ALM-089 Pads/Paddles Off is never raised in Pacer mode", () => {
    const facts = factsWith({ mode: "pacer", padsSource: true, padsOff: true });
    expect(idsOf(evaluateAt(facts))).not.toContain("padsPaddlesOff");
  });
});
