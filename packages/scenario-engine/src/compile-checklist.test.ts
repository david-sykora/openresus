import { describe, expect, it } from "vitest";

import { ChecklistSchema } from "@openresus/protocol";
import type { Checklist, EventLogEntry } from "@openresus/protocol";
import { evaluateChecklist, foldTimeline } from "@openresus/timeline";

import { BUILTIN_SCENARIOS } from "./builtin/scenarios.generated.js";
import { checklistIdOf, compileChecklist, toChecklistMatcher } from "./compile-checklist.js";
import { logEntry, phase, rigOf, scenarioOf, task } from "./test-fixtures.test-support.js";

function itemOf(checklist: Checklist, id: string): Checklist["items"][number] {
  const found = checklist.items.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`no item ${id}`);
  }
  return found;
}

function shock(seq: number, energyJ: number, synchronized = false): EventLogEntry {
  return logEntry(
    seq,
    "defibrillate",
    { energyJ, synchronized, shockNumber: 1, at: seq * 1000 },
    "device",
  );
}

describe("compileChecklist", () => {
  it("SC-05 names the checklist scenario:<id>:v<version> and keeps the version", () => {
    const { checklist, definition } = rigOf();

    expect(checklist.id).toBe("scenario:test-scenario:v3");
    expect(checklistIdOf(definition)).toBe("scenario:test-scenario:v3");
    expect(checklist.version).toBe(3);
    expect(checklist.title).toEqual({ en: "Test scenario", cs: "Zkušební scénář" });
    expect(ChecklistSchema.safeParse(checklist).success).toBe(true);
  });

  it("SC-05 makes the phases in order and then the extra groups the categories", () => {
    const { checklist } = rigOf();

    expect(checklist.categories.map((category) => category.id)).toEqual([
      "start",
      "second",
      "third",
      "worse",
      "done",
      "team",
    ]);
    expect(checklist.categories[0]?.label).toEqual({ en: "Phase start", cs: "Fáze start" });
    expect(checklist.categories.at(-1)?.label).toEqual({ en: "Team", cs: "Tým" });
  });

  it("SC-05 makes the tasks of the phases and then the extra tasks the items, in their category", () => {
    const { checklist } = rigOf();

    expect(checklist.items.map((item) => [item.id, item.category])).toEqual([
      ["shock-task", "start"],
      ["kg-shock", "start"],
      ["by-hand", "start"],
      ["second-a", "second"],
      ["second-b", "second"],
      ["third-a", "third"],
      ["worse-a", "worse"],
      ["roles", "team"],
    ]);
    expect(itemOf(checklist, "by-hand").label).toEqual({ en: "Task by-hand", cs: "Úkol by-hand" });
    expect(itemOf(checklist, "by-hand").matcher).toBeUndefined();
  });

  it("SC-05 turns a deadline into one from the entry of the phase of the task", () => {
    expect(itemOf(rigOf().checklist, "shock-task").deadline).toEqual({
      kind: "withinMs",
      ms: 60_000,
      from: "phaseEntry",
      phaseId: "start",
    });
    expect(itemOf(rigOf().checklist, "second-a").deadline).toBeUndefined();
  });

  it("SC-05 compiles the same scenario to the same checklist", () => {
    expect(rigOf().checklist).toEqual(rigOf().checklist);
  });
});

describe("the matchers of the compiled checklist", () => {
  it("SC-05 turns a shock with a minimum energy into entryType defibrillate with payloadAtLeast", () => {
    expect(itemOf(rigOf().checklist, "shock-task").matcher).toEqual({
      entryType: "defibrillate",
      payloadAtLeast: { energyJ: 150 },
    });
  });

  it("SC-05 multiplies a per-kilogram bound by the weight and rounds", () => {
    expect(itemOf(rigOf().checklist, "kg-shock").matcher).toEqual({
      entryType: "defibrillate",
      payloadAtLeast: { energyJ: 80 },
    });
    expect(toChecklistMatcher({ type: "defibrillate", minEnergyJPerKg: 2 }, 10.3)).toEqual({
      entryType: "defibrillate",
      payloadAtLeast: { energyJ: 21 },
    });
  });

  it("SC-05 keeps the synchronized flag as payloadEquals", () => {
    expect(
      toChecklistMatcher({ type: "defibrillate", synchronized: true, minEnergyJ: 100 }, 80),
    ).toEqual({
      entryType: "defibrillate",
      payloadEquals: { synchronized: true },
      payloadAtLeast: { energyJ: 100 },
    });
    expect(toChecklistMatcher({ type: "defibrillate", synchronized: false }, 80)).toEqual({
      entryType: "defibrillate",
      payloadEquals: { synchronized: false },
    });
    expect(toChecklistMatcher({ type: "defibrillate" }, 80)).toEqual({ entryType: "defibrillate" });
  });

  it.each([
    [
      { type: "syncChanged", on: true } as const,
      { entryType: "syncChanged", payloadEquals: { on: true } },
    ],
    [
      { type: "syncChanged", on: false } as const,
      { entryType: "syncChanged", payloadEquals: { on: false } },
    ],
    [
      { type: "pacingCaptured" } as const,
      { entryType: "pacingCaptureChanged", payloadEquals: { captured: true } },
    ],
    [{ type: "twelveLeadAcquired" } as const, { entryType: "twelveLeadAcquired" }],
    [{ type: "analysisStarted" } as const, { entryType: "analysisStarted" }],
  ])("SC-05 turns the matcher %j into %j", (matcher, expected) => {
    expect(toChecklistMatcher(matcher, 80)).toEqual(expected);
  });
});

describe("the evaluation of the compiled checklist", () => {
  it("SC-05 marks a 200 J shock as met for a 150 J task and a 120 J shock as not met", () => {
    const [alsAdult] = BUILTIN_SCENARIOS;
    if (alsAdult === undefined) {
      throw new Error("no built-in scenario");
    }
    const checklist = compileChecklist(alsAdult);
    const evaluate = (energyJ: number): string | undefined =>
      evaluateChecklist(checklist, foldTimeline([shock(5, energyJ)])).find(
        (evaluation) => evaluation.criterionId === "first-shock",
      )?.state;

    expect(evaluate(200)).toBe("met");
    expect(evaluate(150)).toBe("met");
    expect(evaluate(149)).toBe("notDone");
    expect(evaluate(120)).toBe("notDone");
  });

  it("SC-05 a per-kilogram task of a 20 kg patient with 4 J/kg is met at 80 J and not at 79 J", () => {
    const { checklist } = rigOf();
    const state = (energyJ: number): string | undefined =>
      evaluateChecklist(checklist, foldTimeline([shock(2, energyJ)])).find(
        (evaluation) => evaluation.criterionId === "kg-shock",
      )?.state;

    expect(state(80)).toBe("met");
    expect(state(79)).toBe("notDone");
  });

  it("SC-05 a synchronized task is met only by a synchronised shock", () => {
    const definition = scenarioOf({
      phases: [
        phase("a", [task("sync", { auto: { type: "defibrillate", synchronized: true } })], []),
      ],
      keyTasks: [],
      extraTasks: [],
    });
    const checklist = compileChecklist(definition);
    const state = (synchronized: boolean): string | undefined =>
      evaluateChecklist(checklist, foldTimeline([shock(2, 100, synchronized)]))[0]?.state;

    expect(state(true)).toBe("met");
    expect(state(false)).toBe("notDone");
  });

  it("SC-05 a task of the capture of pacing is met by pacingCaptureChanged with captured", () => {
    const definition = scenarioOf({
      phases: [phase("a", [task("pace", { auto: { type: "pacingCaptured" } })], [])],
      keyTasks: [],
      extraTasks: [],
    });
    const checklist = compileChecklist(definition);
    const entry = (captured: boolean): EventLogEntry =>
      logEntry(
        2,
        "pacingCaptureChanged",
        { deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001", captured, mechanical: false },
        "server",
      );

    expect(evaluateChecklist(checklist, foldTimeline([entry(true)]))[0]?.state).toBe("met");
    expect(evaluateChecklist(checklist, foldTimeline([entry(false)]))[0]?.state).toBe("notDone");
  });
});

describe("the built-in als-adult", () => {
  it("compiles to the phases plus the two extra categories", () => {
    const alsAdult = BUILTIN_SCENARIOS.find((scenario) => scenario.id === "als-adult");
    if (alsAdult === undefined) {
      throw new Error("no als-adult");
    }
    const checklist = compileChecklist(alsAdult);

    expect(checklist.id).toBe("scenario:als-adult:v2");
    expect(checklist.categories.map((category) => category.id)).toEqual([
      ...alsAdult.phases.map((phase_) => phase_.id),
      "communication",
      "scene-orientation",
    ]);
    expect(
      checklist.categories.map((category) => category.label.cs ?? category.label.en).slice(-2),
    ).toEqual(["Komunikace", "Orientace na místě zásahu"]);
    expect(checklist.items.length).toBeLessThanOrEqual(160);
  });
});
