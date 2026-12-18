import { describe, expect, it } from "vitest";

import { MAX_LOCALIZED_TEXT_LENGTH, TEXT_LOCALES } from "@openresus/protocol";
import type { CompleteLocalizedText } from "@openresus/protocol";

import { deepFreeze } from "./deep-freeze.js";
import { ScenarioEngineError } from "./errors.js";
import { initialState } from "./initial-state.js";
import {
  SCENARIO_ERROR_CODES,
  SCENARIO_ISSUE_CODES,
  SCENARIO_WARNING_CODES,
  issue,
} from "./issues.js";
import { reasonOf, waitingText } from "./reasons.js";
import { phase, scenarioOf, shockItem, task, transition } from "./test-fixtures.test-support.js";
import { formatDuration } from "./time-text.js";

import type { ScenarioTransition } from "./schema.js";

describe("formatDuration", () => {
  it.each([
    [0, "0:00"],
    [999, "0:00"],
    [1_000, "0:01"],
    [5_000, "0:05"],
    [59_999, "0:59"],
    [60_000, "1:00"],
    [120_000, "2:00"],
    [3_600_000, "60:00"],
    [4_530_000, "75:30"],
    [-5, "0:00"],
  ])("formats %d ms as %s", (ms, expected) => {
    expect(formatDuration(ms)).toBe(expected);
  });
});

describe("deepFreeze", () => {
  it("freezes nested objects and arrays and returns the same value", () => {
    const value = { list: [{ a: 1 }], map: { inner: { b: 2 } } };

    expect(deepFreeze(value)).toBe(value);
    expect(Object.isFrozen(value.list[0])).toBe(true);
    expect(Object.isFrozen(value.map.inner)).toBe(true);
  });

  it("leaves primitives and null alone and copes with a frozen value", () => {
    expect(deepFreeze(5)).toBe(5);
    expect(deepFreeze(null)).toBeNull();
    expect(deepFreeze(Object.freeze({ a: 1 }))).toEqual({ a: 1 });
  });
});

describe("issue", () => {
  it("joins the path with dots", () => {
    expect(issue("unknownPhase", ["phases", 2, "to"], { to: "x" })).toEqual({
      code: "unknownPhase",
      path: "phases.2.to",
      params: { to: "x" },
    });
    expect(issue("schema", [])).toEqual({ code: "schema", path: "", params: {} });
  });

  it("the errors and warnings are disjoint and make up all codes", () => {
    expect(new Set([...SCENARIO_ERROR_CODES, ...SCENARIO_WARNING_CODES]).size).toBe(
      SCENARIO_ISSUE_CODES.length,
    );
  });
});

describe("initialState of an invalid scenario", () => {
  it("throws a ScenarioEngineError for a scenario without a phase", () => {
    const empty = { ...scenarioOf(), phases: [] };

    expect(() => initialState(empty)).toThrow(ScenarioEngineError);
    try {
      initialState(empty);
    } catch (error: unknown) {
      expect(error).toMatchObject({ code: "EMPTY_SCENARIO", name: "ScenarioEngineError" });
    }
  });
});

describe("waitingText", () => {
  it.each(TEXT_LOCALES)("says what a transition waits for in %s", (locale) => {
    expect(waitingText(locale).length).toBeGreaterThan(0);
  });

  it("says it in English, Czech and Ukrainian", () => {
    expect(waitingText("en")).toBe("waiting for");
    expect(waitingText("cs")).toBe("čeká na");
    expect(waitingText("uk")).toBe("очікує на");
  });
});

describe("reasonOf", () => {
  function reason(
    source: Record<string, unknown>,
    item?: Parameters<typeof reasonOf>[0]["item"],
  ): CompleteLocalizedText {
    const scenario = scenarioOf({
      phases: [phase("a", [task("t1"), task("t2")], [source]), phase("b", [], [])],
      keyTasks: [],
      extraTasks: [],
    });
    const first = scenario.phases[0]?.transitions[0];
    if (first === undefined) {
      throw new Error("no transition");
    }
    return reasonOf({ definition: scenario, transition: first, item, phaseTaskCount: 2 });
  }

  it.each([
    [
      transition("monitor", "b", { type: "syncChanged", on: true }),
      "Synchronisation switched on",
      "Synchronizace zapnuta",
      "Синхронізацію ввімкнено",
    ],
    [
      transition("monitor", "b", { type: "syncChanged", on: false }),
      "Synchronisation switched off",
      "Synchronizace vypnuta",
      "Синхронізацію вимкнено",
    ],
    [
      transition("monitor", "b", { type: "pacingCaptured" }),
      "Pacing captured",
      "Stimulace zachytila",
      "Стимуляція із захопленням",
    ],
    [
      transition("monitor", "b", { type: "twelveLeadAcquired" }),
      "12-lead ECG acquired",
      "Pořízeno 12svodové EKG",
      "Записано ЕКГ у 12 відведеннях",
    ],
    [
      transition("monitor", "b", { type: "analysisStarted" }),
      "Rhythm analysis started",
      "Spuštěna analýza rytmu",
      "Запущено аналіз ритму",
    ],
    [
      transition("monitor", "b", { type: "defibrillate", synchronized: true }),
      "Synchronised shock",
      "Synchronizovaný výboj",
      "Синхронізований розряд",
    ],
    [
      transition("monitor", "b", { type: "defibrillate", minEnergyJPerKg: 4 }),
      "Shock, condition ≥ 80 J",
      "Výboj, podmínka ≥ 80 J",
      "Розряд, умова ≥ 80 Дж",
    ],
    [
      transition("task", "b", { tasks: "all" }),
      "phase tasks completed (2/2)",
      "úkoly fáze splněny (2/2)",
      "завдання фази виконано (2/2)",
    ],
    [
      transition("task", "b", { tasks: ["t1", "t2"] }),
      "completed: Task t1, Task t2",
      "splněno: Úkol t1, Úkol t2",
      "виконано: Task t1, Task t2",
    ],
    [
      transition("task", "b", { tasks: ["t1"], needs: ["t2"] }),
      "completed: Task t1 · requires: Task t2",
      "splněno: Úkol t1 · vyžaduje: Úkol t2",
      "виконано: Task t1 · потребує: Task t2",
    ],
    [
      transition("patient", "b", { vital: "systolic", above: 180, forMs: 90_000 }),
      "systolic pressure above 180 mmHg for 1:30",
      "systolický tlak nad 180 mmHg po dobu 1:30",
      "систолічний тиск вище 180 мм рт. ст. протягом 1:30",
    ],
    [
      transition("patient", "b", { vital: "spo2", below: 80, forMs: 10_000 }),
      "SpO2 below 80% for 0:10",
      "SpO2 pod 80 % po dobu 0:10",
      "SpO2 нижче 80 % протягом 0:10",
    ],
    [
      transition("patient", "b", { vital: "temperatureC", below: 35.5, forMs: 60_000 }),
      "temperature below 35.5 °C for 1:00",
      "teplota pod 35,5 °C po dobu 1:00",
      "температура нижче 35,5 °C протягом 1:00",
    ],
    [
      transition("time", "b", { afterMs: 300_000 }),
      "5:00 elapsed in the phase",
      "ve fázi uplynulo 5:00",
      "у фазі минуло 5:00",
    ],
    [
      transition("instructor", "b", undefined),
      "started by the instructor",
      "spustil instruktor",
      "запустив інструктор",
    ],
  ])("builds the reason of %j in every language", (source, english, czech, ukrainian) => {
    expect(reason(source)).toEqual({ en: english, cs: czech, uk: ukrainian });
  });

  it("gives the energy of the shock that made a monitor condition hold", () => {
    expect(
      reason(
        transition("monitor", "b", { type: "defibrillate", minEnergyJ: 150 }),
        shockItem(3, 200),
      ),
    ).toEqual({
      en: "Shock 200 J, condition ≥ 150 J",
      cs: "Výboj 200 J, podmínka ≥ 150 J",
      uk: "Розряд 200 Дж, умова ≥ 150 Дж",
    });
    expect(
      reason(
        transition("monitor", "b", { type: "defibrillate", minEnergyJ: 100, synchronized: true }),
        shockItem(3, 120, true),
      ),
    ).toEqual({
      en: "Synchronised shock 120 J, condition ≥ 100 J",
      cs: "Synchronizovaný výboj 120 J, podmínka ≥ 100 J",
      uk: "Синхронізований розряд 120 Дж, умова ≥ 100 Дж",
    });
  });

  it("writes the unit of an energy as J in English and Czech and as Дж in Ukrainian", () => {
    const text = reason(
      transition("monitor", "b", { type: "defibrillate", minEnergyJ: 150 }),
      shockItem(3, 200),
    );

    expect(text.en).toContain("200 J");
    expect(text.cs).toContain("200 J");
    expect(text.uk).toContain("200 Дж");
    expect(text.uk).not.toContain(" J");
  });

  it("the reason has every language of TEXT_LOCALES", () => {
    const text = reason(transition("instructor", "b", undefined));

    expect(Object.keys(text).toSorted()).toEqual([...TEXT_LOCALES].toSorted());
  });

  it("cuts a reason longer than 200 characters with an ellipsis in each language", () => {
    const long = "x".repeat(190);
    const scenario = scenarioOf({
      phases: [
        phase(
          "a",
          [task("t1", { label: { en: long } }), task("t2", { label: { en: long } })],
          [transition("task", "b", { tasks: ["t1", "t2"] })],
        ),
        phase("b", [], []),
      ],
      keyTasks: [],
      extraTasks: [],
    });
    const first: ScenarioTransition | undefined = scenario.phases[0]?.transitions[0];
    if (first === undefined) {
      throw new Error("no transition");
    }
    const text = reasonOf({
      definition: scenario,
      transition: first,
      item: undefined,
      phaseTaskCount: 2,
    });

    expect(text.en).toHaveLength(MAX_LOCALIZED_TEXT_LENGTH);
    expect(text.en.endsWith("…")).toBe(true);
    expect(text.cs).toHaveLength(MAX_LOCALIZED_TEXT_LENGTH);
    expect(text.cs.endsWith("…")).toBe(true);
    expect(text.uk).toHaveLength(MAX_LOCALIZED_TEXT_LENGTH);
    expect(text.uk.endsWith("…")).toBe(true);
  });

  it("a reason of exactly 200 characters is not cut", () => {
    const label = "x".repeat(189);
    const scenario = scenarioOf({
      phases: [
        phase(
          "a",
          [task("t1", { label: { en: label } })],
          [transition("task", "b", { tasks: ["t1"] })],
        ),
        phase("b", [], []),
      ],
      keyTasks: [],
      extraTasks: [],
    });
    const first: ScenarioTransition | undefined = scenario.phases[0]?.transitions[0];
    if (first === undefined) {
      throw new Error("no transition");
    }
    const text = reasonOf({
      definition: scenario,
      transition: first,
      item: undefined,
      phaseTaskCount: 1,
    });

    expect(text.en).toBe(`completed: ${label}`);
    expect(text.en).toHaveLength(MAX_LOCALIZED_TEXT_LENGTH);
  });
});
