import { describe, expect, it } from "vitest";

import { FACTORY_ALARMS, factsWith } from "./alarm-facts.test-support.js";
import { NO_PRESENTATION } from "./alarm-presentation.js";
import { createAlarmSim } from "./alarm-sim.test-support.js";

import type { NibpConditionKey } from "../nibp/nibp-model.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmSim } from "./alarm-sim.test-support.js";
import type { AlarmStateName } from "./alarm-state.js";

const ALL_STATES: readonly AlarmStateName[] = ["normal", "audioOff", "paused", "off", "aed"];

function inState(name: AlarmStateName, facts: Partial<AlarmFacts> = {}): AlarmSim {
  const sim = createAlarmSim({
    settings: { ...FACTORY_ALARMS, audioOff: "enabled" },
    facts: factsWith(facts),
  });
  switch (name) {
    case "audioOff":
      sim.trigger("volume.set", 0);
      break;
    case "paused":
      sim.trigger("press.pause");
      break;
    case "off":
      sim.trigger("mode.manual");
      break;
    case "aed":
      sim.trigger("mode.aed");
      break;
    case "normal":
      break;
  }
  return sim;
}

describe("MonitorD3 alarm presentation selector", () => {
  it("D3-ALM-001 a physiological alarm is in the physiological list only and a technical alarm in the technical list only", () => {
    const sim = createAlarmSim({
      facts: factsWith({ hr: 130, sensorOff: true, spo2: undefined, pr: undefined }),
    });
    expect(sim.alarm("hrTooHigh")).toMatchObject({
      kind: "phys",
      inPhysArea: true,
      messageKey: "hrTooHigh",
    });
    expect(sim.alarm("spo2SensorOff")).toMatchObject({
      kind: "tech",
      inPhysArea: false,
      messageKey: "spo2SensorOff",
    });
  });

  it("D3-ALM-002 each alarm has its level, class and the row of its parameter in the selector", () => {
    const sim = createAlarmSim({
      facts: factsWith({ hr: 130, noBattery: true, lowBattery: true }),
    });
    expect(sim.alarm("hrTooHigh")).toMatchObject({
      priority: "medium",
      alarmClass: undefined,
      row: "hr",
    });
    expect(sim.alarm("noBattery")).toMatchObject({
      priority: "low",
      alarmClass: "C",
      row: undefined,
    });
    expect(sim.alarm("lowBattery")).toMatchObject({
      kind: "special",
      priority: "high",
      alarmClass: undefined,
    });
  });

  it("D3-ALM-008 D3-ALM-091 with several presented alarms the selector gives the highest level and every alarm ranked by level, then the newest first", () => {
    const sim = createAlarmSim({ facts: factsWith({ hr: 130 }) });
    sim.advance(1000);
    sim.set({ noBattery: true });
    sim.advance(1000);
    sim.set({ spo2: 79 });
    sim.advance(1000);
    sim.set({ ecgNoise: true });
    const presentation = sim.presentation();
    expect(presentation.alarms.map((entry) => entry.id)).toEqual([
      "spo2Desat",
      "hrTooHigh",
      "ecgNoise",
      "noBattery",
    ]);
    expect(presentation.highestPresented).toBe("high");
    expect(presentation.highestAudible).toBe("high");
    sim.set({ spo2: 97 });
    expect(sim.presentation().highestPresented).toBe("medium");
  });

  it("D3-ALM-065 D3-ALM-066 while an exclusive alarm is presented the other non-exclusive high physiological alarms leave the area, their flags unchanged; medium and low stay", () => {
    const sim = createAlarmSim({
      facts: factsWith({ hr: 170, spo2: 79, apnea: true, noPulse: false, etco2: 38, awrr: 40 }),
    });
    const desat = sim.alarm("spo2Desat");
    expect(desat).toMatchObject({ exclusive: true, inPhysArea: true });
    expect(sim.alarm("extremeTachy")).toMatchObject({
      inPhysArea: false,
      presented: true,
      audible: true,
      priority: "high",
    });
    expect(sim.alarm("co2Apnea")).toMatchObject({
      inPhysArea: false,
      presented: true,
      audible: true,
    });
    expect(sim.alarm("hrTooHigh")).toMatchObject({ inPhysArea: true });
    expect(sim.alarm("awrrTooHigh")).toMatchObject({ inPhysArea: true });
    sim.set({ spo2: 97 });
    expect(sim.alarm("extremeTachy")?.inPhysArea).toBe(true);
    expect(sim.alarm("co2Apnea")?.inPhysArea).toBe(true);
  });

  it("D3-ALM-067 two presented exclusive alarms are both in the area list", () => {
    const sim = createAlarmSim({
      facts: factsWith({
        spo2: 79,
        rhythm: { generatorId: "fibrillation", rateBpm: 300 },
        hr: undefined,
      }),
    });
    sim.advance(4000);
    sim.settle();
    expect(sim.alarm("spo2Desat")?.inPhysArea).toBe(true);
    expect(sim.alarm("vFibVTach")?.inPhysArea).toBe(true);
  });

  it.each(ALL_STATES)(
    "D3-ALM-078 D3-ALM-076 D3-ALM-077 in the state %s an S alarm is presented and audible while its condition holds at the volume ALARM_S_VOLUME, and no key clears it",
    (state) => {
      const sim = inState(state, { lowBattery: true });
      expect(sim.alarm("lowBattery"), state).toMatchObject({
        presented: true,
        audible: true,
        volume: 10,
        kind: "special",
      });
      sim.trigger("press.reset");
      sim.trigger("press.pause");
      sim.trigger("press.pause");
      expect(sim.alarm("lowBattery")?.status).toBe("active");
      sim.set({ lowBattery: false });
      expect(sim.alarm("lowBattery")).toBeUndefined();
    },
  );

  it("D3-ALM-077 the depleted alarm is presented and audible in Monitor, Manual Defib and Pacer mode and in the other states, but has no lamp or tone share in AED mode", () => {
    for (const mode of ["monitor", "manual", "pacer"] as const) {
      const sim = createAlarmSim({ facts: factsWith({ mode, depleted: true }) });
      expect(sim.alarm("batteryDepleted"), mode).toMatchObject({
        presented: true,
        audible: true,
        messageKey: undefined,
      });
    }
    const aed = createAlarmSim({ facts: factsWith({ mode: "aed", depleted: true }) });
    aed.trigger("mode.aed");
    expect(aed.alarm("batteryDepleted")).toMatchObject({ presented: false, audible: false });
  });

  it("D3-ALM-138 D3-AED-029 D3-AED-100 D3-AED-102 in AED mode no physiological alarm is presented or audible, Pads/Paddles Off is not raised, the other technical alarms are presented by class and silent, S unchanged", () => {
    const sim = createAlarmSim({
      facts: factsWith({
        hr: 150,
        padsSource: true,
        padsOff: true,
        sensorOff: true,
        spo2: undefined,
        pr: undefined,
        noBattery: true,
        lowBattery: true,
      }),
    });
    expect(sim.alarm("padsPaddlesOff")).toMatchObject({ presented: true, audible: true });
    sim.trigger("mode.aed");
    expect(sim.name()).toBe("aed");
    expect(sim.alarm("padsPaddlesOff")).toBeUndefined();
    expect(sim.alarm("hrTooHigh")).toMatchObject({
      presented: false,
      audible: false,
      inPhysArea: false,
    });
    expect(sim.alarm("noBattery")).toMatchObject({
      presented: true,
      audible: false,
      ackMark: true,
    });
    expect(sim.alarm("spo2SensorOff")).toMatchObject({
      prompt: true,
      presented: true,
      audible: false,
    });
    expect(sim.alarm("lowBattery")).toMatchObject({ presented: true, audible: true });
    expect(sim.presentation()).toMatchObject({ resetOffered: false, pause: { running: false } });
  });

  it("D3-ALM-094 D3-ALM-095 a cleared class B alarm is a prompt without audio; an alarm acknowledged by Alarm Reset or a class C alarm acknowledged by the pause shows the mark", () => {
    const sim = createAlarmSim({
      facts: factsWith({
        hr: 130,
        sensorOff: true,
        spo2: undefined,
        pr: undefined,
        noBattery: true,
      }),
    });
    sim.trigger("press.reset");
    expect(sim.alarm("spo2SensorOff")).toMatchObject({
      prompt: true,
      presented: true,
      audible: false,
      ackMark: false,
    });
    expect(sim.alarm("hrTooHigh")).toMatchObject({ ackMark: true, ackSource: "reset" });
    expect(sim.alarm("noBattery")).toMatchObject({ ackMark: true, ackSource: "reset" });
    const paused = createAlarmSim({ facts: factsWith({ noBattery: true }) });
    paused.trigger("press.pause");
    expect(paused.alarm("noBattery")).toMatchObject({ ackMark: true, ackSource: "state" });
  });

  it("D3-ALM-070 D3-MSG-019 the lead-off text follows the electrodes: one named electrode gives its text, no cable, RL or two or more electrodes the general text", () => {
    for (const [leadOff, key] of [
      ["ecgRaLeadOff", "ecgRaLeadOff"],
      ["ecgLaLeadOff", "ecgLaLeadOff"],
      ["ecgLlLeadOff", "ecgLlLeadOff"],
      ["ecgVLeadOff", "ecgVLeadOff"],
      ["ecgLeadOff", "ecgLeadOff"],
    ] as const) {
      const sim = createAlarmSim({ facts: factsWith({ leadOff }) });
      expect(sim.alarm("ecgLeadOff")?.messageKey, leadOff).toBe(key);
    }
  });

  it("D3-ALM-073 OQ-2471 the NIBP failure text follows the condition of 04 for every kind and for the cuff off", () => {
    const keys: readonly NibpConditionKey[] = [
      "nibpWeakSignal",
      "nibpExcessiveMotion",
      "nibpTimeOut",
      "nibpResetForErr",
      "nibpAirLeak",
      "nibpLooseCuff",
      "nibpMeasureFailed",
    ];
    for (const key of keys) {
      const sim = createAlarmSim({ facts: factsWith({ nibpCondition: key }) });
      expect(sim.alarm("nibpFailure")).toMatchObject({
        messageKey: key,
        priority: "low",
        alarmClass: "A",
      });
    }
  });

  it("D3-ALM-087 D3-ALM-089 the pacer ECG Lead Off shows the electrode text of D3-ALM-070 at class C and level high", () => {
    const sim = createAlarmSim({
      facts: factsWith({
        mode: "pacer",
        leadOff: "ecgLlLeadOff",
        pacer: [{ id: "pacerEcgLeadOff", raisedAtMs: 0 }],
      }),
    });
    expect(sim.alarm("ecgLeadOff")).toMatchObject({
      messageKey: "ecgLlLeadOff",
      priority: "high",
      alarmClass: "C",
    });
    sim.set({ pacer: [] });
    expect(sim.alarm("ecgLeadOff")).toMatchObject({ priority: "low", alarmClass: "B" });
  });

  it("D3-ALM-009 D3-ALM-211 before the lamp test ends and after the switch-off nothing is presented or audible", () => {
    const sim = createAlarmSim({ running: false, facts: factsWith({ hr: 150, lowBattery: true }) });
    expect(sim.presentation()).toEqual(NO_PRESENTATION);
    const running = createAlarmSim({ facts: factsWith({ hr: 150, lowBattery: true }) });
    running.trigger("power.off");
    expect(running.presentation()).toEqual(NO_PRESENTATION);
  });

  it("D3-ALM-131 D3-ALM-136 normal presents and sounds every enabled alarm by its kind; off presents and sounds like paused without an end", () => {
    const normal = inState("normal", { hr: 130, ecgNoise: true });
    expect(normal.alarm("hrTooHigh")).toMatchObject({ presented: true, audible: true });
    expect(normal.alarm("ecgNoise")).toMatchObject({ presented: true, audible: true });
    const off = inState("off", { hr: 130 });
    const paused = inState("paused", { hr: 130 });
    for (const sim of [off, paused]) {
      sim.set({ ecgNoise: true });
      expect(sim.alarm("hrTooHigh")).toMatchObject({ presented: false, audible: false });
      expect(sim.alarm("ecgNoise")).toMatchObject({ presented: true, audible: false });
    }
    off.advance(24 * 3_600_000);
    expect(off.name()).toBe("off");
    expect(off.presentation().pause).toEqual({ running: false, remainingMs: 0 });
  });
});
