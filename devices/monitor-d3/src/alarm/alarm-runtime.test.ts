import { describe, expect, it } from "vitest";

import { onsetDeadline } from "./alarm-evaluate.js";
import { FACTORY_ALARMS, QUIET_FACTS, factsWith, evaluateAt } from "./alarm-facts.test-support.js";
import { FRESH_ALARMS, pauseEndOf, sameRuntime, settleAlarms } from "./alarm-runtime.js";
import { createAlarmSim } from "./alarm-sim.test-support.js";
import { INITIAL_ALARM_STATE } from "./alarm-state.js";

const ASYSTOLE = factsWith({ rhythm: { generatorId: "asystole", rateBpm: null }, hr: undefined });

describe("MonitorD3 alarm runtime: settling and the wake-up", () => {
  it("D3-ALM-009 alarms are not evaluated before the lamp test ends: the settling returns the runtime as it is", () => {
    const input = {
      facts: ASYSTOLE,
      settings: FACTORY_ALARMS,
      slice: INITIAL_ALARM_STATE,
      nowMs: 0,
    };
    expect(settleAlarms(FRESH_ALARMS, input)).toBe(FRESH_ALARMS);
  });

  it("D3-ALM-050 AL04 the wake-up is the time of the next onset delay, strictly after now; at that time the alarm is active and there is no wake-up", () => {
    const sim = createAlarmSim({ facts: ASYSTOLE });
    expect(sim.runtime().wakeAt).toBe(5000);
    sim.advance(4999);
    expect(sim.runtime().wakeAt).toBe(5000);
    sim.advance(1);
    expect(sim.alarm("asystole")?.status).toBe("active");
    expect(sim.runtime().wakeAt).toBeUndefined();
  });

  it("D3-ALM-011 an onset deadline never lies at or before the time of the evaluation, so a wake-up never repeats the instant it handles", () => {
    const first = evaluateAt(ASYSTOLE, 0);
    expect(onsetDeadline(first, 0)).toBe(5000);
    expect(onsetDeadline(first, 5000)).toBeUndefined();
    expect(onsetDeadline(first, 4999)).toBe(5000);
    const lethal = evaluateAt(
      factsWith({ rhythm: { generatorId: "fibrillation", rateBpm: 300 }, hr: undefined }),
      100,
    );
    expect(onsetDeadline(lethal, 100)).toBe(4100);
  });

  it("D3-ALM-132 D3-ALM-134 the pause end is a wake-up while time is left and none at its end", () => {
    const sim = createAlarmSim({ facts: QUIET_FACTS });
    sim.trigger("press.pause");
    expect(pauseEndOf(sim.slice(), sim.nowMs())).toBe(120_000);
    expect(sim.runtime().wakeAt).toBe(120_000);
    sim.advance(119_999);
    expect(pauseEndOf(sim.slice(), sim.nowMs())).toBe(120_000);
    sim.advance(1);
    expect(pauseEndOf(sim.slice(), sim.nowMs())).toBeUndefined();
    expect(sim.runtime().wakeAt).toBeUndefined();
    expect(pauseEndOf(INITIAL_ALARM_STATE, 0)).toBeUndefined();
  });

  it("D3-ALM-096 the time an alarm was last triggered follows its starts: a latched alarm that starts again gets the new time", () => {
    const sim = createAlarmSim({
      settings: { ...FACTORY_ALARMS, latching: true },
      facts: factsWith({ hr: 130 }),
    });
    expect(sim.runtime().triggered).toEqual([{ id: "hrTooHigh", atMs: 0 }]);
    sim.advance(500);
    sim.set({ hr: 100 });
    expect(sim.runtime().triggered).toEqual([{ id: "hrTooHigh", atMs: 0 }]);
    sim.advance(500);
    sim.set({ hr: 130 });
    expect(sim.runtime().triggered).toEqual([{ id: "hrTooHigh", atMs: 1000 }]);
    sim.set({ hr: 70 });
    sim.trigger("press.reset");
    expect(sim.runtime().triggered).toEqual([]);
  });

  it("D3-ALM-011 two runtimes are the same when every field is equal and differ in any one of them", () => {
    const sim = createAlarmSim({ facts: factsWith({ hr: 130, noBattery: true }) });
    const runtime = sim.runtime();
    expect(sameRuntime(runtime, { ...runtime })).toBe(true);
    expect(sameRuntime(runtime, { ...runtime, resetPending: true })).toBe(false);
    expect(sameRuntime(runtime, { ...runtime, wakeAt: 5 })).toBe(false);
    expect(sameRuntime(runtime, { ...runtime, running: false })).toBe(false);
    expect(
      sameRuntime(runtime, { ...runtime, ackSources: [{ id: "noBattery", source: "reset" }] }),
    ).toBe(false);
    expect(sameRuntime(runtime, { ...runtime, triggered: [] })).toBe(false);
    expect(sameRuntime(runtime, { ...runtime, set: { instances: [] } })).toBe(false);
  });
});
