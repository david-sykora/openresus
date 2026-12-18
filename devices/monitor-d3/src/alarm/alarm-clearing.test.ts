import { describe, expect, it } from "vitest";

import { FACTORY_ALARMS, QUIET_FACTS, factsWith } from "./alarm-facts.test-support.js";
import { createAlarmSim } from "./alarm-sim.test-support.js";

import type { AlarmId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmSettings } from "./alarm-settings.js";
import type { AlarmSim } from "./alarm-sim.test-support.js";

const LATCHING: AlarmSettings = { ...FACTORY_ALARMS, latching: true };
const PERMANENT: AlarmSettings = { ...FACTORY_ALARMS, pauseTime: "permanent" };

/** Four technical alarms, one of each class, and an HR alarm: class A the NIBP failure, B the sensor, C `No Battery`, S `Low Battery`. */
const CLASSES: Partial<AlarmFacts> = {
  hr: 130,
  nibpCondition: "nibpWeakSignal",
  sensorOff: true,
  spo2: undefined,
  pr: undefined,
  noBattery: true,
  lowBattery: true,
};

function withClasses(settings: AlarmSettings = FACTORY_ALARMS): AlarmSim {
  return createAlarmSim({ settings, facts: factsWith(CLASSES) });
}

describe("MonitorD3 clearing by class: AL08 to AL10", () => {
  it.each([
    ["a pause starts", FACTORY_ALARMS, "press.pause"],
    ["off is set by a press", PERMANENT, "press.pause"],
    ["Manual Defib mode is entered", FACTORY_ALARMS, "mode.manual"],
    ["AED mode is entered", FACTORY_ALARMS, "mode.aed"],
  ] as const)(
    "D3-ALM-145 AL08 AL09 AL10 when %s the class of every presented technical alarm applies: A deactivate, B deactivate and prompt, C acknowledge, S untouched",
    (_text, settings, trigger) => {
      const sim = withClasses(settings);
      expect(sim.alarm("nibpFailure")?.status).toBe("active");
      sim.trigger(trigger);
      expect(sim.alarm("nibpFailure")).toMatchObject({
        status: "deactivated",
        presented: false,
        audible: false,
        prompt: false,
      });
      expect(sim.alarm("spo2SensorOff")).toMatchObject({
        status: "deactivated",
        presented: true,
        audible: false,
        prompt: true,
      });
      expect(sim.alarm("noBattery")).toMatchObject({
        status: "acknowledged",
        ackMark: true,
        ackSource: "state",
        presented: true,
        audible: false,
      });
      expect(sim.alarm("lowBattery")).toMatchObject({
        status: "active",
        presented: true,
        audible: true,
      });
    },
  );

  it("D3-ALM-145 D3-ALM-146 AL15 a deactivated class A or B alarm whose condition ends becomes inactive, and a later recurrence is a new alarm with full presentation in normal", () => {
    const sim = withClasses();
    sim.trigger("press.pause");
    sim.set({ nibpCondition: undefined, sensorOff: false, spo2: 97, pr: 70 });
    expect(sim.alarm("nibpFailure")).toBeUndefined();
    expect(sim.alarm("spo2SensorOff")).toBeUndefined();
    sim.trigger("press.pause");
    expect(sim.name()).toBe("normal");
    sim.set({ sensorOff: true, spo2: undefined, pr: undefined });
    expect(sim.alarm("spo2SensorOff")).toMatchObject({
      status: "active",
      presented: true,
      audible: true,
      prompt: false,
    });
  });

  it("D3-ALM-147 AL12 a class C alarm acknowledged by a pause, off or AED comes back when the state returns to normal", () => {
    for (const [first, back] of [
      ["press.pause", "press.pause"],
      ["mode.manual", "mode.monitor"],
      ["mode.aed", "mode.pacer"],
    ] as const) {
      const sim = withClasses();
      sim.trigger(first);
      expect(sim.alarm("noBattery")?.status, first).toBe("acknowledged");
      sim.trigger(back);
      expect(sim.name(), first).toBe("normal");
      expect(sim.alarm("noBattery"), first).toMatchObject({
        status: "active",
        ackMark: false,
        audible: true,
      });
    }
  });

  it("D3-ALM-147 a class C alarm acknowledged by Alarm Reset stays acknowledged through a pause and its end, until its condition ends", () => {
    const sim = withClasses();
    sim.trigger("press.reset");
    expect(sim.alarm("noBattery")).toMatchObject({ status: "acknowledged", ackSource: "reset" });
    sim.trigger("press.pause");
    sim.trigger("press.pause");
    expect(sim.alarm("noBattery")).toMatchObject({
      status: "acknowledged",
      ackSource: "reset",
      audible: false,
    });
    sim.set({ noBattery: false });
    expect(sim.alarm("noBattery")).toBeUndefined();
    sim.set({ noBattery: true });
    expect(sim.alarm("noBattery")).toMatchObject({ status: "active", audible: true });
  });

  it("D3-ALM-147 a class C alarm acknowledged by the state and one by Alarm Reset are told apart when the state returns to normal", () => {
    const sim = createAlarmSim({ facts: factsWith({ noBattery: true }) });
    sim.trigger("press.reset");
    sim.set({ mode: "pacer", pacer: [{ id: "padsCableOff", raisedAtMs: 0 }] });
    expect(sim.alarm("padsCableOff")?.status).toBe("active");
    sim.trigger("press.pause");
    expect(sim.alarm("padsCableOff")).toMatchObject({ status: "acknowledged", ackSource: "state" });
    sim.trigger("press.pause");
    expect(sim.alarm("noBattery")).toMatchObject({ status: "acknowledged", ackSource: "reset" });
    expect(sim.alarm("padsCableOff")).toMatchObject({ status: "active", ackSource: undefined });
  });

  it("D3-ALM-148 an NIBP failure cleared by a pause, off or Alarm Reset does not come back for the same failed measurement", () => {
    for (const how of ["press.pause", "mode.manual", "press.reset"] as const) {
      const sim = createAlarmSim({ facts: factsWith({ nibpCondition: "nibpTimeOut" }) });
      sim.trigger(how);
      expect(sim.alarm("nibpFailure")?.status, how).toBe("deactivated");
      sim.trigger("mode.monitor");
      sim.advance(60_000);
      expect(sim.alarm("nibpFailure")?.presented, how).toBe(false);
      sim.set({ nibpCondition: undefined });
      sim.set({ nibpCondition: "nibpAirLeak" });
      expect(sim.alarm("nibpFailure"), how).toMatchObject({ status: "active", presented: true });
    }
  });
});

describe("MonitorD3 Alarm Reset: AL07 and D3-ALM-160 to D3-ALM-165", () => {
  it("D3-ALM-160 OQ-2213 OQ-2476 Alarm Reset is offered in normal and audioOff outside AED mode, and not before the lamp test ends", () => {
    for (const [state, mode, offered] of [
      ["normal", "monitor", true],
      ["normal", "pacer", true],
      ["normal", "manual", true],
      ["normal", "aed", false],
      ["audioOff", "monitor", true],
      ["paused", "monitor", false],
      ["off", "manual", false],
      ["aed", "aed", false],
    ] as const) {
      const sim = createAlarmSim({
        settings: { ...FACTORY_ALARMS, audioOff: "enabled" },
        facts: factsWith({ mode: state === "normal" && mode !== "monitor" ? "monitor" : mode }),
      });
      if (state === "audioOff") {
        sim.trigger("volume.set", 0);
      } else if (state === "paused") {
        sim.trigger("press.pause");
      } else if (state === "off") {
        sim.trigger("mode.manual");
      } else if (state === "aed") {
        sim.trigger("mode.aed");
      } else if (mode !== "monitor") {
        sim.trigger(`mode.${mode}`);
        if (mode === "manual") {
          sim.trigger("sync.entered");
        }
      }
      expect(sim.presentation().resetOffered, `${state} ${mode}`).toBe(offered);
    }
    expect(createAlarmSim({ running: false }).presentation().resetOffered).toBe(false);
  });

  it("D3-ALM-161 AL07 a press acknowledges every presented active physiological alarm: it is not audible, shows the acknowledgement mark and stays presented", () => {
    const sim = createAlarmSim({ facts: factsWith({ hr: 130, spo2: 79, noPulse: false }) });
    expect(sim.alarm("hrTooHigh")).toMatchObject({ audible: true, ackMark: false });
    sim.trigger("press.reset");
    for (const id of ["hrTooHigh", "spo2Desat"] as const) {
      expect(sim.alarm(id), id).toMatchObject({
        status: "acknowledged",
        ackMark: true,
        ackSource: "reset",
        presented: true,
        audible: false,
      });
    }
    expect(sim.presentation().highestPresented).toBe("high");
    expect(sim.presentation().highestAudible).toBeUndefined();
  });

  it("D3-ALM-162 the same press applies the technical classes and removes every latched alarm", () => {
    const sim = withClasses(LATCHING);
    sim.set({ hr: 100 });
    expect(sim.alarm("hrTooHigh")?.status).toBe("latched");
    sim.trigger("press.reset");
    expect(sim.alarm("hrTooHigh")).toBeUndefined();
    expect(sim.alarm("nibpFailure")?.status).toBe("deactivated");
    expect(sim.alarm("spo2SensorOff")).toMatchObject({ status: "deactivated", prompt: true });
    expect(sim.alarm("noBattery")?.status).toBe("acknowledged");
  });

  it("D3-ALM-163 D3-ALM-101 after the press the reset symbol is pending until a new alarm becomes active; that alarm is presented and audible in full", () => {
    const sim = createAlarmSim({ facts: factsWith({ hr: 130 }) });
    expect(sim.presentation().resetPending).toBe(false);
    sim.trigger("press.reset");
    expect(sim.presentation().resetPending).toBe(true);
    sim.set({ sensorOff: true, spo2: undefined, pr: undefined });
    expect(sim.alarm("spo2SensorOff")).toMatchObject({
      status: "active",
      presented: true,
      audible: true,
    });
    expect(sim.presentation().resetPending).toBe(false);
    expect(sim.alarm("hrTooHigh")?.ackMark).toBe(true);
  });

  it("D3-ALM-164 AL11 an alarm acknowledged by Alarm Reset whose condition ends becomes inactive and never latches; a recurrence is a new alarm", () => {
    const sim = createAlarmSim({ settings: LATCHING, facts: factsWith({ hr: 121 }) });
    sim.trigger("press.reset");
    sim.set({ hr: 120 });
    expect(sim.alarm("hrTooHigh")).toBeUndefined();
    sim.advance(1000);
    sim.set({ hr: 121 });
    expect(sim.alarm("hrTooHigh")).toMatchObject({
      status: "active",
      audible: true,
      ackMark: false,
      activeSinceMs: 1000,
    });
    expect(sim.presentation().resetPending).toBe(false);
  });

  it("D3-ALM-165 OQ-2212 a press with no presented alarm changes nothing: not the instances, not the pending flag", () => {
    const quiet = createAlarmSim();
    const before = quiet.runtime();
    quiet.trigger("press.reset");
    expect(quiet.runtime()).toBe(before);
    const special = createAlarmSim({ facts: factsWith({ lowBattery: true }) });
    const withSpecial = special.runtime();
    special.trigger("press.reset");
    expect(special.runtime()).toBe(withSpecial);
    expect(special.presentation().resetPending).toBe(false);
    const alreadyAcknowledged = createAlarmSim({ facts: factsWith({ hr: 130 }) });
    alreadyAcknowledged.trigger("press.reset");
    const once = alreadyAcknowledged.runtime();
    alreadyAcknowledged.trigger("press.reset");
    expect(alreadyAcknowledged.runtime()).toBe(once);
  });

  it("D3-ALM-160 D3-ALM-161 Alarm Reset does nothing in paused, off and AED, and before the lamp test ends", () => {
    for (const trigger of ["press.pause", "mode.manual", "mode.aed"] as const) {
      const sim = withClasses();
      sim.trigger(trigger);
      const before = sim.runtime();
      sim.trigger("press.reset");
      expect(sim.runtime(), trigger).toBe(before);
    }
    const lamp = createAlarmSim({ running: false, facts: factsWith({ hr: 130 }) });
    lamp.trigger("press.reset");
    expect(lamp.runtime().set.instances).toEqual([]);
  });
});

describe("MonitorD3 latching: AL05, AL13, AL14", () => {
  it("D3-ALM-170 D3-SET-216 with latching No every alarm ends with its condition; with Yes an active, not acknowledged physiological alarm whose condition ends is latched with the time it was last triggered, presented and audible", () => {
    const off = createAlarmSim({ facts: factsWith({ hr: 130 }) });
    off.set({ hr: 100 });
    expect(off.alarm("hrTooHigh")).toBeUndefined();
    const sim = createAlarmSim({ settings: LATCHING, facts: factsWith({ hr: 130 }) });
    sim.advance(3000);
    sim.set({ hr: 100 });
    expect(sim.alarm("hrTooHigh")).toMatchObject({
      status: "latched",
      presented: true,
      audible: true,
      lastTriggeredMs: 0,
    });
  });

  it("D3-ALM-171 AL13 a latched alarm whose condition holds again is active again, one instance, with a new time of triggering", () => {
    const sim = createAlarmSim({ settings: LATCHING, facts: factsWith({ hr: 130 }) });
    sim.advance(1000);
    sim.set({ hr: 100 });
    sim.advance(1000);
    sim.set({ hr: 130 });
    const entries = sim.presentation().alarms.filter((entry) => entry.id === "hrTooHigh");
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ status: "active", lastTriggeredMs: 2000, audible: true });
  });

  it.each([
    ["a pause starts (AP04)", FACTORY_ALARMS, [] as const, "press.pause"],
    ["the pause ends by a press (AP05)", FACTORY_ALARMS, ["press.pause"] as const, "press.pause"],
    ["off is set by a press (AP06)", PERMANENT, [] as const, "press.pause"],
    ["Manual Defib mode is entered", FACTORY_ALARMS, [] as const, "mode.manual"],
    ["AED mode is entered", FACTORY_ALARMS, [] as const, "mode.aed"],
    ["Alarm Reset is pressed", FACTORY_ALARMS, [] as const, "press.reset"],
  ] as const)(
    "D3-ALM-172 AL14 latched alarms are removed when %s",
    (_text, base, before, trigger) => {
      const sim = createAlarmSim({
        settings: { ...base, latching: true },
        facts: factsWith({ hr: 130 }),
      });
      sim.set({ hr: 100 });
      expect(sim.alarm("hrTooHigh")?.status).toBe("latched");
      for (const first of before) {
        sim.trigger(first);
      }
      if (before.length > 0) {
        sim.set({ hr: 130 });
        sim.set({ hr: 100 });
        expect(sim.alarm("hrTooHigh")).toBeUndefined();
        return;
      }
      sim.trigger(trigger);
      expect(sim.alarm("hrTooHigh")).toBeUndefined();
    },
  );

  it("D3-ALM-173 latching applies to every physiological alarm whatever its level: limit, derived, SpO2 Desat, CO2 Apnea and No Pulse; technical and S alarms never latch", () => {
    const cases: readonly (readonly [AlarmId, Partial<AlarmFacts>, Partial<AlarmFacts>, number])[] =
      [
        ["hrTooHigh", { hr: 130 }, { hr: 100 }, 0],
        ["extremeTachy", { hr: 170 }, { hr: 100 }, 0],
        [
          "asystole",
          { rhythm: { generatorId: "asystole", rateBpm: null }, hr: undefined },
          { rhythm: { generatorId: "sinus", rateBpm: 70 }, hr: 70 },
          5000,
        ],
        ["spo2Desat", { spo2: 70 }, { spo2: 97 }, 0],
        ["co2Apnea", { apnea: true }, { apnea: false }, 0],
        [
          "noPulse",
          { noPulse: true, spo2: undefined, pr: undefined },
          { noPulse: false, spo2: 97, pr: 70 },
          0,
        ],
      ];
    for (const [id, start, end, delay] of cases) {
      const sim = createAlarmSim({ settings: LATCHING, facts: { ...QUIET_FACTS, ...start } });
      sim.advance(delay);
      expect(sim.alarm(id)?.status, id).toBe("active");
      sim.set(end);
      expect(sim.alarm(id)?.status, id).toBe("latched");
    }
    const technical = createAlarmSim({
      settings: LATCHING,
      facts: factsWith({ noBattery: true, lowBattery: true, sensorOff: true, ecgNoise: true }),
    });
    technical.set({ noBattery: false, lowBattery: false, sensorOff: false, ecgNoise: false });
    expect(technical.runtime().set.instances).toEqual([]);
  });

  it("D3-ALM-170 OQ-2474 a physiological alarm that ends while the alarms are paused, off or AED is not latched: nothing was presented", () => {
    const sim = createAlarmSim({ settings: LATCHING, facts: factsWith({ hr: 130 }) });
    sim.trigger("press.pause");
    sim.set({ hr: 100 });
    expect(sim.alarm("hrTooHigh")).toBeUndefined();
    sim.trigger("press.pause");
    expect(sim.alarm("hrTooHigh")).toBeUndefined();
  });
});
