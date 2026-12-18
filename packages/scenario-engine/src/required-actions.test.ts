import { describe, expect, it } from "vitest";

import { findBuiltinScenario } from "./builtin/find-scenario.js";
import {
  lockedDevicesOf,
  matcherAction,
  requiredDeviceActions,
  unsupportedActions,
} from "./required-actions.js";
import { phase, scenarioOf, task, transition } from "./test-fixtures.test-support.js";

import type { AutoMatcher } from "./schema.js";

const NO_EXTRA_TASKS: readonly unknown[] = [];

/** A scenario of two phases with the given tasks, transitions and extra tasks, no key tasks. */
function scenarioWith(
  tasks: readonly Record<string, unknown>[],
  transitions: readonly Record<string, unknown>[],
  extraTasks: readonly unknown[] = NO_EXTRA_TASKS,
): ReturnType<typeof scenarioOf> {
  return scenarioOf({
    keyTasks: [],
    phases: [phase("first", tasks, transitions), phase("last", [], [])],
    extraTasks,
  });
}

const INSTRUCTOR_TRANSITION = transition("instructor", "last", undefined);

describe("matcherAction (NT-10)", () => {
  it.each<[AutoMatcher, string]>([
    [{ type: "defibrillate" }, "defibrillate"],
    [{ type: "defibrillate", minEnergyJ: 150, synchronized: true }, "defibrillate"],
    [{ type: "syncChanged", on: true }, "syncChanged"],
    [{ type: "pacingCaptured" }, "pacingChanged"],
    [{ type: "twelveLeadAcquired" }, "twelveLeadAcquired"],
    [{ type: "analysisStarted" }, "analysisStarted"],
  ])("NT-10 the matcher %j is the device action %s", (matcher, action) => {
    expect(matcherAction(matcher)).toBe(action);
  });
});

describe("requiredDeviceActions (NT-10)", () => {
  it("NT-10 a scenario without matchers needs no action", () => {
    expect(requiredDeviceActions(scenarioWith([task("plain")], [INSTRUCTOR_TRANSITION]))).toEqual(
      [],
    );
  });

  it("NT-10 the actions of the tasks of a phase are listed once, sorted", () => {
    const definition = scenarioWith(
      [
        task("shock-a", { auto: { type: "defibrillate", minEnergyJ: 150 } }),
        task("lead", { auto: { type: "twelveLeadAcquired" } }),
        task("shock-b", { auto: { type: "defibrillate", minEnergyJPerKg: 4 } }),
      ],
      [INSTRUCTOR_TRANSITION],
    );

    expect(requiredDeviceActions(definition)).toEqual(["defibrillate", "twelveLeadAcquired"]);
  });

  it("NT-10 an extra task with a matcher counts, and the capture of pacing is pacingChanged", () => {
    const definition = scenarioWith(
      [task("plain")],
      [INSTRUCTOR_TRANSITION],
      [
        {
          id: "team",
          title: { en: "Team", cs: "Tým" },
          tasks: [task("pace", { auto: { type: "pacingCaptured" } })],
        },
      ],
    );

    expect(requiredDeviceActions(definition)).toEqual(["pacingChanged"]);
  });

  it("NT-10 a monitor transition counts, a task, time or instructor transition does not", () => {
    const definition = scenarioWith(
      [task("plain")],
      [
        transition("monitor", "last", { type: "syncChanged", on: true }),
        transition("time", "last", { afterMs: 1_000 }),
        transition("task", "last", { tasks: "all" }),
        INSTRUCTOR_TRANSITION,
      ],
    );

    expect(requiredDeviceActions(definition)).toEqual(["syncChanged"]);
  });

  it("NT-10 the test scenario waits for a shock only", () => {
    expect(requiredDeviceActions(scenarioOf())).toEqual(["defibrillate"]);
  });
});

describe("unsupportedActions (NT-10, MP-04)", () => {
  const definition = scenarioWith(
    [
      task("lead", { auto: { type: "twelveLeadAcquired" } }),
      task("analysis", { auto: { type: "analysisStarted" } }),
      task("pace", { auto: { type: "pacingCaptured" } }),
    ],
    [transition("monitor", "last", { type: "defibrillate", minEnergyJ: 150 })],
  );

  it("MP-04 an empty set of models restricts nothing", () => {
    expect(unsupportedActions(definition, [])).toEqual([]);
  });

  it("MP-04 a model with therapy has no unsupported action", () => {
    expect(unsupportedActions(definition, ["monitor-l15"])).toEqual([]);
    expect(unsupportedActions(definition, ["monitor-c3"])).toEqual([]);
  });

  it("MP-04 a model without therapy lacks everything but the 12-lead record", () => {
    expect(unsupportedActions(definition, ["monitor-b8"])).toEqual([
      "analysisStarted",
      "defibrillate",
      "pacingChanged",
    ]);
  });

  it("MP-04 two models of which one can run the scenario lack nothing", () => {
    expect(unsupportedActions(definition, ["monitor-b8", "monitor-l15"])).toEqual([]);
    expect(unsupportedActions(definition, ["monitor-l15", "monitor-b8"])).toEqual([]);
  });

  it("MP-04 two models that cannot run it lack what neither can send", () => {
    expect(unsupportedActions(definition, ["monitor-b8", "monitor-b8"])).toEqual([
      "analysisStarted",
      "defibrillate",
      "pacingChanged",
    ]);
  });

  it("MP-04 an action another model can send is not missing from the set", () => {
    const pacing = scenarioWith(
      [task("pace", { auto: { type: "pacingCaptured" } })],
      [INSTRUCTOR_TRANSITION],
    );

    expect(unsupportedActions(pacing, ["monitor-b8", "monitor-d3"])).toEqual([]);
  });

  it("a MonitorG1 lacks the analysis and the 12-lead record, and nothing else", () => {
    expect(unsupportedActions(definition, ["monitor-g1"])).toEqual([
      "analysisStarted",
      "twelveLeadAcquired",
    ]);
    expect(unsupportedActions(definition, ["monitor-g1", "monitor-l15"])).toEqual([]);
  });

  it("NT-10 a scenario that needs only the 12-lead record has no unsupported action in any model", () => {
    const leadOnly = scenarioWith(
      [task("lead", { auto: { type: "twelveLeadAcquired" } })],
      [INSTRUCTOR_TRANSITION],
    );

    expect(unsupportedActions(leadOnly, ["monitor-b8"])).toEqual([]);
  });
});

describe("lockedDevicesOf (MP-06, MP-07)", () => {
  function builtin(id: string): NonNullable<ReturnType<typeof findBuiltinScenario>> {
    const found = findBuiltinScenario(id);
    if (found === undefined) {
      throw new Error(`no built-in scenario ${id}`);
    }
    return found;
  }

  it("MP-07 lists a MonitorB8 for als-adult with the missing actions in the order shock, analysis", () => {
    expect(
      lockedDevicesOf(builtin("als-adult"), ["monitor-l15", "monitor-b8", "monitor-c3"]),
    ).toEqual([{ deviceId: "monitor-b8", missingActions: ["defibrillate", "analysisStarted"] }]);
  });

  it("MP-07 lists a MonitorG1 for als-adult and stroke with what it lacks, but not for anaphylaxis", () => {
    expect(lockedDevicesOf(builtin("als-adult"), ["monitor-g1"])).toEqual([
      { deviceId: "monitor-g1", missingActions: ["analysisStarted", "twelveLeadAcquired"] },
    ]);
    expect(lockedDevicesOf(builtin("stroke"), ["monitor-g1"])).toEqual([
      { deviceId: "monitor-g1", missingActions: ["twelveLeadAcquired"] },
    ]);
    expect(lockedDevicesOf(builtin("anaphylaxis"), ["monitor-g1"])).toEqual([]);
  });

  it("MP-07 keeps the order of the models it was given", () => {
    const locked = lockedDevicesOf(builtin("als-adult"), ["monitor-d3", "monitor-b8"]).map(
      (device) => device.deviceId,
    );

    expect(locked).toEqual(["monitor-d3", "monitor-b8"]);
  });

  it("MP-07 a scenario that needs no therapy locks no model", () => {
    expect(lockedDevicesOf(builtin("stroke"), ["monitor-b8"])).toEqual([]);
  });

  it("MP-07 an empty list of models locks nothing", () => {
    expect(lockedDevicesOf(builtin("als-adult"), [])).toEqual([]);
  });
});
