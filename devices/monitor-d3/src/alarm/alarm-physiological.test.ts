import { describe, expect, it } from "vitest";

import {
  FACTORY_ALARMS,
  FACTORY_THRESHOLDS,
  activeIdsOf,
  evaluateAt,
  factsWith,
  idsOf,
  instanceIn,
} from "./alarm-facts.test-support.js";
import { withDesatLimit, withRowEnabled, withRowLevel } from "./alarm-settings-update.js";

import type { Evaluation } from "./alarm-evaluate.js";
import type { AlarmFacts, RhythmFacts } from "./alarm-facts.js";
import type { AlarmSettings } from "./alarm-settings.js";

function rhythm(generatorId: string, rateBpm: number | null): RhythmFacts {
  return { generatorId, rateBpm };
}

/** The alarm after an evaluation at `nowMs`, from the set of a first evaluation at 0. */
function afterStart(
  facts: AlarmFacts,
  nowMs: number,
  settings: AlarmSettings = FACTORY_ALARMS,
): Evaluation {
  const first = evaluateAt(facts, 0, settings);
  return evaluateAt(facts, nowMs, settings, first.set);
}

describe("MonitorD3 SpO2 Desat, CO2 Apnea and No Pulse", () => {
  it("D3-ALM-040 D3-SET-203 D3-ALM-043 SpO2 Desat holds strictly below the desaturation limit: 79 holds, 80 and 81 do not; the level is high and fixed", () => {
    for (const [spo2, holds] of [
      [79, true],
      [80, false],
      [81, false],
    ] as const) {
      expect(activeIdsOf(evaluateAt(factsWith({ spo2 }))).includes("spo2Desat"), String(spo2)).toBe(
        holds,
      );
    }
    const lowLevel = withRowLevel(FACTORY_ALARMS, "spo2", "medium");
    expect(
      instanceIn(evaluateAt(factsWith({ spo2: 70 }), 0, lowLevel), "spo2Desat")?.priority,
    ).toBe("high");
  });

  it("D3-ALM-040 D3-SET-203 a non-factory limit and the pediatric limit decide; the row SpO2 must be on", () => {
    const set = withDesatLimit(FACTORY_ALARMS, "adult", 85);
    expect(activeIdsOf(evaluateAt(factsWith({ spo2: 84 }), 0, set))).toContain("spo2Desat");
    expect(activeIdsOf(evaluateAt(factsWith({ spo2: 85 }), 0, set))).not.toContain("spo2Desat");
    const ped = withDesatLimit(FACTORY_ALARMS, "pediatric", 88);
    expect(
      activeIdsOf(evaluateAt(factsWith({ spo2: 87, category: "pediatric" }), 0, ped)),
    ).toContain("spo2Desat");
    expect(
      activeIdsOf(evaluateAt(factsWith({ spo2: 87, category: "adult" }), 0, ped)),
    ).not.toContain("spo2Desat");
    const off = withRowEnabled(FACTORY_ALARMS, "spo2", false);
    expect(activeIdsOf(evaluateAt(factsWith({ spo2: 60 }), 0, off))).toEqual([]);
  });

  it("D3-ALM-041 D3-ALM-043 CO2 Apnea holds while the apnea detection of 04 holds and the awRR row is on; the level is high", () => {
    const apnea = evaluateAt(factsWith({ apnea: true }));
    expect(instanceIn(apnea, "co2Apnea")).toMatchObject({ status: "active", priority: "high" });
    const off = withRowEnabled(FACTORY_ALARMS, "awrr", false);
    expect(idsOf(evaluateAt(factsWith({ apnea: true }), 0, off))).not.toContain("co2Apnea");
    const ended = evaluateAt(factsWith({ apnea: false }), 5, FACTORY_ALARMS, apnea.set);
    expect(instanceIn(ended, "co2Apnea")).toBeUndefined();
  });

  it("D3-ALM-042 D3-ALM-043 No Pulse holds with the sensor on and no pulse, at the level low, while the SpO2 row is on", () => {
    const noPulse = evaluateAt(factsWith({ noPulse: true, spo2: undefined, pr: undefined }));
    expect(instanceIn(noPulse, "noPulse")).toMatchObject({ status: "active", priority: "low" });
    const off = withRowEnabled(FACTORY_ALARMS, "spo2", false);
    expect(idsOf(evaluateAt(factsWith({ noPulse: true }), 0, off))).not.toContain("noPulse");
    const back = evaluateAt(factsWith({ noPulse: false }), 3, FACTORY_ALARMS, noPulse.set);
    expect(instanceIn(back, "noPulse")).toBeUndefined();
  });

  it("D3-ALM-215 D3-ALM-080 a mode that does not display SpO2 or CO2 raises none of the three, and a sensor that is off leaves no SpO2, PR or Desat value to hold", () => {
    const hidden = factsWith({
      spo2: 60,
      noPulse: true,
      apnea: true,
      blocks: { spo2: false, pr: false, co2: false, nibp: false },
    });
    expect(idsOf(evaluateAt(hidden))).toEqual([]);
    const sensorOff = factsWith({ spo2: undefined, pr: undefined, sensorOff: true });
    expect(activeIdsOf(evaluateAt(sensorOff))).toEqual(["spo2SensorOff"]);
  });
});

describe("MonitorD3 suppressions between alarms", () => {
  it("D3-ALM-033 OQ-2221 while CO2 Apnea is active awRR Too Low and EtCO2 Too Low are not raised, and an active or acknowledged one ends in the frame the apnea alarm starts", () => {
    const low = factsWith({ awrr: 2, etco2: 5 });
    const first = evaluateAt(low);
    expect(activeIdsOf(first)).toEqual(expect.arrayContaining(["awrrTooLow", "etco2TooLow"]));
    const apnea = evaluateAt({ ...low, apnea: true }, 1, FACTORY_ALARMS, first.set);
    expect(activeIdsOf(apnea)).toEqual(["co2Apnea"]);
    const fresh = evaluateAt({ ...low, apnea: true }, 0);
    expect(activeIdsOf(fresh)).toEqual(["co2Apnea"]);
  });

  it("D3-ALM-034 OQ-2202 while SpO2 Desat is active SpO2 Too Low is not raised, and an active one ends in the frame SpO2 Desat starts", () => {
    const first = evaluateAt(factsWith({ spo2: 85 }));
    expect(activeIdsOf(first)).toEqual(["spo2TooLow"]);
    const desat = evaluateAt(factsWith({ spo2: 79 }), 1, FACTORY_ALARMS, first.set);
    expect(activeIdsOf(desat)).toEqual(["spo2Desat"]);
    const lifted = evaluateAt(factsWith({ spo2: 85 }), 2, FACTORY_ALARMS, desat.set);
    expect(activeIdsOf(lifted)).toEqual(["spo2TooLow"]);
  });

  it("D3-ALM-216 OQ-2169 with NIBP Simul on and a measurement running the SpO2 alarms keep their state: none starts or ends; at the end they are evaluated at once", () => {
    const running = (facts: Partial<AlarmFacts>): AlarmFacts =>
      factsWith({ spo2Held: true, ...facts });
    const started = evaluateAt(factsWith({ spo2: 85 }));
    const during = evaluateAt(running({ spo2: 95 }), 5, FACTORY_ALARMS, started.set);
    expect(activeIdsOf(during)).toEqual(["spo2TooLow"]);
    const none = evaluateAt(running({ spo2: 85 }), 5);
    expect(activeIdsOf(none)).toEqual([]);
    const ended = evaluateAt(factsWith({ spo2: 95 }), 6, FACTORY_ALARMS, during.set);
    expect(activeIdsOf(ended)).toEqual([]);
    const off = evaluateAt(factsWith({ spo2: 85, spo2Held: false }), 5, FACTORY_ALARMS);
    expect(activeIdsOf(off)).toEqual(["spo2TooLow"]);
  });
});

describe("MonitorD3 derived arrhythmia alarms", () => {
  it("D3-ALM-050 AL02 AL04 Asystole needs a valid ECG and the generator asystole: pending at delay - 1 ms, active at the delay; the delay of D3-SET-110 decides", () => {
    const facts = factsWith({ rhythm: rhythm("asystole", null), hr: undefined });
    expect(instanceIn(afterStart(facts, 4999), "asystole")?.status).toBe("pending");
    expect(instanceIn(afterStart(facts, 5000), "asystole")).toMatchObject({
      status: "active",
      priority: "high",
    });
    const quick = { ...facts, thresholds: { ...FACTORY_THRESHOLDS, asystoleDelayS: 3 } };
    expect(instanceIn(afterStart(quick, 2999), "asystole")?.status).toBe("pending");
    expect(instanceIn(afterStart(quick, 3000), "asystole")?.status).toBe("active");
  });

  it("D3-ALM-051 V-Fib/V-Tach: fibrillation and polymorphic-vt after 4 s; with the source Pads also a ventricular rhythm above the V-Tach rate", () => {
    for (const generator of ["fibrillation", "polymorphic-vt"]) {
      const facts = factsWith({ rhythm: rhythm(generator, 300), hr: undefined });
      expect(instanceIn(afterStart(facts, 3999), "vFibVTach")?.status, generator).toBe("pending");
      expect(instanceIn(afterStart(facts, 4000), "vFibVTach")?.status, generator).toBe("active");
    }
    const pads = factsWith({
      padsSource: true,
      mode: "manual",
      rhythm: rhythm("ventricular", 131),
      hr: undefined,
    });
    expect(activeIdsOf(afterStart(pads, 4000))).toEqual(["vFibVTach"]);
    const slowPads = { ...pads, rhythm: rhythm("ventricular", 130) };
    expect(activeIdsOf(afterStart(slowPads, 4000))).toEqual([]);
  });

  it("D3-ALM-052 V-Tach: a cable lead, ventricular above the rate (130 holds nothing, 131 holds; a non-factory 100 and 101), after 4 s", () => {
    const at = (rate: number, thresholds = FACTORY_THRESHOLDS): AlarmFacts =>
      factsWith({ rhythm: rhythm("ventricular", rate), hr: undefined, thresholds });
    expect(activeIdsOf(afterStart(at(130), 4000))).toEqual([]);
    expect(instanceIn(afterStart(at(131), 3999), "vTach")?.status).toBe("pending");
    expect(activeIdsOf(afterStart(at(131), 4000))).toEqual(["vTach"]);
    const low = { ...FACTORY_THRESHOLDS, vtachRateBpm: 100 };
    expect(activeIdsOf(afterStart(at(100, low), 4000))).toEqual([]);
    expect(activeIdsOf(afterStart(at(101, low), 4000))).toEqual(["vTach"]);
  });

  it("D3-ALM-053 Vent. Brady: a cable lead outside Pacer mode, ventricular below the rate (40 holds nothing, 39 holds; non-factory 50 and 49), after 4 s", () => {
    const at = (
      rate: number,
      thresholds = FACTORY_THRESHOLDS,
      mode: AlarmFacts["mode"] = "monitor",
    ): AlarmFacts =>
      factsWith({ rhythm: rhythm("ventricular", rate), hr: undefined, thresholds, mode });
    expect(activeIdsOf(afterStart(at(40), 4000))).toEqual([]);
    expect(instanceIn(afterStart(at(39), 3999), "ventBrady")?.status).toBe("pending");
    expect(activeIdsOf(afterStart(at(39), 4000))).toEqual(["ventBrady"]);
    const high = { ...FACTORY_THRESHOLDS, vbrdRateBpm: 50 };
    expect(activeIdsOf(afterStart(at(50, high), 4000))).toEqual([]);
    expect(activeIdsOf(afterStart(at(49, high), 4000))).toEqual(["ventBrady"]);
    expect(activeIdsOf(afterStart(at(39, FACTORY_THRESHOLDS, "pacer"), 4000))).toEqual([]);
  });

  it("D3-ALM-054 D3-ALM-055 OQ-2201 Extreme Tachy and Extreme Brady hold on the displayed HR strictly beyond the limit of the category, with no onset delay", () => {
    const hr = (
      value: number,
      thresholds = FACTORY_THRESHOLDS,
      extra: Partial<AlarmFacts> = {},
    ): AlarmFacts => factsWith({ hr: value, thresholds, ...extra });
    expect(activeIdsOf(evaluateAt(hr(160))).includes("extremeTachy")).toBe(false);
    expect(activeIdsOf(evaluateAt(hr(161)))).toContain("extremeTachy");
    expect(activeIdsOf(evaluateAt(hr(35))).includes("extremeBrady")).toBe(false);
    expect(activeIdsOf(evaluateAt(hr(34)))).toContain("extremeBrady");
    const ped = { ...FACTORY_THRESHOLDS, extremeTachyBpm: 180, extremeBradyBpm: 50 };
    expect(activeIdsOf(evaluateAt(hr(180, ped))).includes("extremeTachy")).toBe(false);
    expect(activeIdsOf(evaluateAt(hr(181, ped)))).toContain("extremeTachy");
    expect(activeIdsOf(evaluateAt(hr(49, ped)))).toContain("extremeBrady");
    expect(instanceIn(evaluateAt(hr(200)), "extremeTachy")?.activeSinceMs).toBe(0);
    expect(idsOf(evaluateAt(hr(200, FACTORY_THRESHOLDS, { mode: "pacer" })))).not.toContain(
      "extremeTachy",
    );
    expect(
      idsOf(evaluateAt(hr(200, FACTORY_THRESHOLDS, { padsSource: true, mode: "manual" }))),
    ).not.toContain("extremeTachy");
    expect(idsOf(evaluateAt(hr(200, FACTORY_THRESHOLDS, { ecgValid: false })))).not.toContain(
      "extremeTachy",
    );
  });

  it("D3-ALM-056 the derived alarms are always on and always high: no row switch and no level change touches them", () => {
    let settings = FACTORY_ALARMS;
    for (const row of [
      "hr",
      "pr",
      "spo2",
      "nibpSys",
      "nibpMean",
      "nibpDia",
      "etco2",
      "fico2",
      "awrr",
    ] as const) {
      settings = withRowEnabled(settings, row, false);
    }
    const facts = factsWith({ rhythm: rhythm("fibrillation", 300), hr: undefined });
    const evaluation = afterStart(facts, 4000, settings);
    expect(instanceIn(evaluation, "vFibVTach")).toMatchObject({
      status: "active",
      priority: "high",
    });
  });

  it("D3-ALM-057 with the source Pads only Asystole and V-Fib/V-Tach are derived; in Pacer mode only Asystole, V-Fib/V-Tach and V-Tach", () => {
    const ventricularFast = rhythm("ventricular", 200);
    const pads = factsWith({
      padsSource: true,
      mode: "manual",
      rhythm: ventricularFast,
      hr: undefined,
    });
    expect(activeIdsOf(afterStart(pads, 4000))).toEqual(["vFibVTach"]);
    const pacer = factsWith({ mode: "pacer", rhythm: ventricularFast, hr: undefined });
    expect(activeIdsOf(afterStart(pacer, 4000))).toEqual(["vTach"]);
    const pacerSlow = factsWith({
      mode: "pacer",
      rhythm: rhythm("ventricular", 30),
      hr: undefined,
    });
    expect(activeIdsOf(afterStart(pacerSlow, 4000))).toEqual([]);
    const asystolePads = factsWith({
      padsSource: true,
      mode: "manual",
      rhythm: rhythm("asystole", null),
      hr: undefined,
    });
    expect(activeIdsOf(afterStart(asystolePads, 5000))).toEqual(["asystole"]);
  });

  it("D3-ALM-058 OQ-2200 only the generator and the rate are read: every other generator raises no derived alarm", () => {
    for (const generator of [
      "sinus",
      "atrial-fibrillation",
      "junctional",
      "torsades",
      "idioventricular",
    ]) {
      const facts = factsWith({ rhythm: rhythm(generator, 150), hr: 70 });
      expect(activeIdsOf(afterStart(facts, 10_000)), generator).toEqual([]);
    }
    const noRate = factsWith({ rhythm: rhythm("ventricular", null), hr: undefined });
    expect(activeIdsOf(afterStart(noRate, 10_000))).toEqual([]);
    expect(activeIdsOf(afterStart(factsWith({ rhythm: undefined }), 10_000))).toEqual([]);
  });

  it("D3-ALM-050 D3-PAC-042 OQ-2483 Asystole does not hold while the pacer captures: nothing pending at any time; when capture is lost exactly at the due time the delay starts then", () => {
    const captured = factsWith({
      rhythm: rhythm("asystole", null),
      hr: 60,
      pacingCaptured: true,
    });
    expect(instanceIn(afterStart(captured, 5000), "asystole")).toBeUndefined();
    expect(instanceIn(afterStart(captured, 60_000), "asystole")).toBeUndefined();
    const first = evaluateAt(captured, 0);
    const held = evaluateAt(captured, 5000, FACTORY_ALARMS, first.set);
    const lost = evaluateAt({ ...captured, pacingCaptured: false }, 5000, FACTORY_ALARMS, held.set);
    expect(instanceIn(lost, "asystole")).toMatchObject({
      status: "pending",
      conditionSinceMs: 5000,
    });
    const due = evaluateAt(
      { ...captured, pacingCaptured: false },
      10_000,
      FACTORY_ALARMS,
      lost.set,
    );
    expect(instanceIn(due, "asystole")?.status).toBe("active");
    const regained = evaluateAt(captured, 10_001, FACTORY_ALARMS, due.set);
    expect(instanceIn(regained, "asystole")).toBeUndefined();
  });

  it("D3-ALM-059 D3-ALM-080 AL03 the onset delay restarts when the rhythm changes class or the ECG becomes invalid, and a derived alarm ends in the frame its condition stops holding", () => {
    const asystole = factsWith({ rhythm: rhythm("asystole", null), hr: undefined });
    const first = evaluateAt(asystole, 0);
    const midway = evaluateAt({ ...asystole, ecgValid: false }, 3000, FACTORY_ALARMS, first.set);
    expect(instanceIn(midway, "asystole")).toBeUndefined();
    const again = evaluateAt(asystole, 4000, FACTORY_ALARMS, midway.set);
    expect(instanceIn(again, "asystole")).toMatchObject({
      status: "pending",
      conditionSinceMs: 4000,
    });
    expect(
      instanceIn(evaluateAt(asystole, 8999, FACTORY_ALARMS, again.set), "asystole")?.status,
    ).toBe("pending");
    const active = evaluateAt(asystole, 9000, FACTORY_ALARMS, again.set);
    expect(instanceIn(active, "asystole")?.status).toBe("active");
    const fibrillation = factsWith({ rhythm: rhythm("fibrillation", 300), hr: undefined });
    const changed = evaluateAt(fibrillation, 9001, FACTORY_ALARMS, active.set);
    expect(instanceIn(changed, "asystole")).toBeUndefined();
    expect(instanceIn(changed, "vFibVTach")).toMatchObject({
      status: "pending",
      conditionSinceMs: 9001,
    });
  });

  it("D3-ALM-060 OQ-2201 while a lethal alarm is active Extreme Tachy and Extreme Brady are not raised, and an active one of them ends", () => {
    const fast = factsWith({ hr: 170, rhythm: rhythm("sinus", 170) });
    const first = evaluateAt(fast);
    expect(activeIdsOf(first)).toContain("extremeTachy");
    const vtach = factsWith({ hr: 170, rhythm: rhythm("ventricular", 170) });
    const pending = evaluateAt(vtach, 1, FACTORY_ALARMS, first.set);
    expect(activeIdsOf(pending)).toContain("extremeTachy");
    const active = evaluateAt(vtach, 4001, FACTORY_ALARMS, pending.set);
    expect(activeIdsOf(active)).toContain("vTach");
    expect(activeIdsOf(active)).not.toContain("extremeTachy");
  });
});
