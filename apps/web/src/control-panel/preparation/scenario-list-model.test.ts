import { describe, expect, it } from "vitest";

import { listItemOf } from "../scenario/scenario-fixtures.test-support.js";
import { missingWordsOf } from "./scenario-availability.js";
import {
  CATEGORY_ORDER,
  foldText,
  groupScenarios,
  lockOf,
  modelReasonOf,
  searchScenarios,
  splitByAvailability,
} from "./scenario-list-model.js";

const ALS = listItemOf("als-adult", {
  title: "ALS dospělý",
  summary: "Muž (62) se zhroutil při námaze.",
  deviceActions: ["analysisStarted", "defibrillate", "twelveLeadAcquired"],
});
const ROSC = listItemOf("post-rosc-adult", {
  title: "Péče po ROSC",
  summary: "Péče po obnovení oběhu.",
  category: "postRosc",
  deviceActions: ["twelveLeadAcquired"],
});
const BRADY = listItemOf("bradycardia-pacing", {
  title: "Bradykardie a stimulace",
  summary: "Pomalý puls.",
  category: "rhythm",
  deviceActions: ["pacingChanged", "syncChanged"],
});
const SEPSIS = listItemOf("sepsis", {
  title: "Sepse",
  summary: "Septický šok.",
  category: "breathing",
  deviceActions: [],
});
const ALL = [ALS, ROSC, BRADY, SEPSIS];

describe("SX-21 search", () => {
  it("SX-21 leaves every scenario for an empty or blank search", () => {
    expect(searchScenarios(ALL, "")).toEqual(ALL);
    expect(searchScenarios(ALL, "   ")).toEqual(ALL);
  });

  it("SX-21 finds a scenario by its title, ignoring case and accents", () => {
    expect(searchScenarios(ALL, "rosc").map((item) => item.id)).toEqual(["post-rosc-adult"]);
    expect(searchScenarios(ALL, "PECE po").map((item) => item.id)).toEqual(["post-rosc-adult"]);
    expect(searchScenarios(ALL, "dospely").map((item) => item.id)).toEqual(["als-adult"]);
  });

  it("SX-21 finds a scenario by its summary", () => {
    expect(searchScenarios(ALL, "namaze").map((item) => item.id)).toEqual(["als-adult"]);
    expect(searchScenarios(ALL, "SEPTICKY").map((item) => item.id)).toEqual(["sepsis"]);
  });

  it("SX-21 leaves nothing when nothing matches, and trims the search text", () => {
    expect(searchScenarios(ALL, "zzzz")).toEqual([]);
    expect(searchScenarios(ALL, "  sepse  ").map((item) => item.id)).toEqual(["sepsis"]);
  });

  it("SX-21 folds the accents and the case of a text", () => {
    expect(foldText("Zástava ŽÁDNÝ")).toBe("zastava zadny");
  });
});

describe("categories", () => {
  it("lists the categories in the order of the list and leaves out those without a scenario", () => {
    const groups = groupScenarios(ALL);
    expect(groups.map((group) => group.category)).toEqual([
      "arrest",
      "rhythm",
      "postRosc",
      "breathing",
    ]);
    expect(CATEGORY_ORDER[0]).toBe("arrest");
    expect(groups.map((group) => group.items.length)).toEqual([1, 1, 1, 1]);
  });

  it("keeps the scenarios of one category in the order of the list", () => {
    const other = listItemOf("hyperkalaemia", { title: "Hyperkalémie" });
    const groups = groupScenarios([other, ALS]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.items.map((item) => item.id)).toEqual(["hyperkalaemia", "als-adult"]);
  });

  it("groups nothing for an empty list", () => {
    expect(groupScenarios([])).toEqual([]);
  });
});

describe("the lock of a scenario", () => {
  it("locks nothing while no monitor is connected", () => {
    expect(splitByAvailability(ALL, []).locked).toEqual([]);
    expect(lockOf(ALS, [])).toBeUndefined();
  });

  it("locks the scenarios no connected MonitorB8 can run, in the order of the list", () => {
    const split = splitByAvailability(ALL, ["monitor-b8"]);
    expect(split.locked.map((lock) => lock.item.id)).toEqual(["als-adult", "bradycardia-pacing"]);
    expect(split.available.map((item) => item.id)).toEqual(["post-rosc-adult", "sepsis"]);
  });

  it("names what is missing and which model lacks it", () => {
    const lock = lockOf(ALS, ["monitor-b8"]);
    expect(lock?.missing).toEqual(["analysisStarted", "defibrillate"]);
    expect(lock?.shortfalls).toEqual([
      { deviceId: "monitor-b8", missing: ["analysisStarted", "defibrillate"] },
    ]);
  });

  it("locks the 12-lead scenarios for a MonitorD3 and none for a MonitorL15", () => {
    expect(splitByAvailability(ALL, ["monitor-d3"]).locked.map((lock) => lock.item.id)).toEqual([
      "als-adult",
      "post-rosc-adult",
    ]);
    expect(splitByAvailability(ALL, ["monitor-l15"]).locked).toEqual([]);
  });

  it("keeps a scenario available when one of two connected monitors can run it", () => {
    expect(lockOf(ALS, ["monitor-b8", "monitor-l15"])).toBeUndefined();
    expect(splitByAvailability(ALL, ["monitor-b8", "monitor-d3"]).locked).toEqual([]);
  });

  it("lists one shortfall per connected model when the scenario is locked for all of them", () => {
    const shockAndLead = listItemOf("shock-and-lead", {
      deviceActions: ["defibrillate", "twelveLeadAcquired"],
    });
    expect(lockOf(shockAndLead, ["monitor-b8", "monitor-d3"])).toBeUndefined();
    const lock = lockOf(ALS, ["monitor-b8", "monitor-b8"]);
    expect(lock?.shortfalls.map((entry) => entry.deviceId)).toEqual(["monitor-b8", "monitor-b8"]);
    expect(lockOf(ROSC, ["monitor-d3"])?.shortfalls).toEqual([
      { deviceId: "monitor-d3", missing: ["twelveLeadAcquired"] },
    ]);
  });
});

describe("SX-64 the reason of a model", () => {
  it("SX-64 says the words of every locked scenario as one list when they all lack the same words", () => {
    const split = splitByAvailability(ALL, ["monitor-d3"]);
    expect(modelReasonOf(split.locked, "monitor-d3")).toEqual({
      deviceId: "monitor-d3",
      missing: ["twelveLeadAcquired"],
      same: true,
    });
  });

  it("SX-64 gives the union of the words, not a shared list, when the locked scenarios differ on the model", () => {
    const reason = modelReasonOf(splitByAvailability(ALL, ["monitor-b8"]).locked, "monitor-b8");
    expect(reason.same).toBe(false);
    expect(reason.missing.length).toBeGreaterThan(1);
    expect(missingWordsOf(reason.missing)).toEqual(["shock", "sync", "pacing", "analysis"]);
  });

  it("SX-64 counts the same words as one reason even when two actions name the same word", () => {
    const a = listItemOf("a", { deviceActions: ["defibrillate"] });
    const b = listItemOf("b", { deviceActions: ["defibrillate"] });
    expect(modelReasonOf(splitByAvailability([a, b], ["monitor-b8"]).locked, "monitor-b8")).toEqual(
      {
        deviceId: "monitor-b8",
        missing: ["defibrillate"],
        same: true,
      },
    );
  });

  it("SX-64 takes the words of each connected model for itself: a model that lacks more says more", () => {
    const lead = listItemOf("lead", { deviceActions: ["analysisStarted", "twelveLeadAcquired"] });
    const locked = splitByAvailability([lead], ["monitor-b8", "monitor-g1"]).locked;
    expect(modelReasonOf(locked, "monitor-b8").missing).toEqual(["analysisStarted"]);
    expect(modelReasonOf(locked, "monitor-g1").missing).toEqual([
      "analysisStarted",
      "twelveLeadAcquired",
    ]);
  });

  it("SX-64 has nothing to say for an empty group or a model that is not connected", () => {
    expect(modelReasonOf([], "monitor-b8")).toEqual({
      deviceId: "monitor-b8",
      missing: [],
      same: false,
    });
    const locked = splitByAvailability(ALL, ["monitor-b8"]).locked;
    expect(modelReasonOf(locked, "monitor-d3").missing).toEqual([]);
  });
});
