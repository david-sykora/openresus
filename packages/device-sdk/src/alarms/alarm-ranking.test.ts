import { describe, expect, it } from "vitest";

import { ALARM_PRIORITIES, isMoreUrgent, priorityUrgency } from "./alarm-priority.js";
import { highestPriority, rankAlarms } from "./alarm-ranking.js";

import type { RankableAlarm } from "./alarm-ranking.js";

function entry(id: string, extra: Partial<RankableAlarm>): RankableAlarm {
  return { id, priority: "medium", activeSinceMs: 0, ...extra };
}

function idsOf(entries: readonly RankableAlarm[]): readonly string[] {
  return entries.map((current) => current.id);
}

describe("rankAlarms", () => {
  it("orders by priority from high to informational", () => {
    const ranked = rankAlarms([
      entry("i", { priority: "informational" }),
      entry("l", { priority: "low" }),
      entry("h", { priority: "high" }),
      entry("m", { priority: "medium" }),
    ]);
    expect(idsOf(ranked)).toEqual(["h", "m", "l", "i"]);
  });

  it("puts the newest alarm first within one priority", () => {
    const ranked = rankAlarms([
      entry("old", { activeSinceMs: 1000 }),
      entry("new", { activeSinceMs: 3000 }),
      entry("middle", { activeSinceMs: 2000 }),
    ]);
    expect(idsOf(ranked)).toEqual(["new", "middle", "old"]);
  });

  it("orders by the kind order of the device before the age", () => {
    const entries = [
      entry("tech-new", { kind: "technical", activeSinceMs: 9000 }),
      entry("phys-old", { kind: "physiological", activeSinceMs: 1000 }),
    ];
    expect(idsOf(rankAlarms(entries, ["physiological", "technical"]))).toEqual([
      "phys-old",
      "tech-new",
    ]);
    expect(idsOf(rankAlarms(entries))).toEqual(["tech-new", "phys-old"]);
  });

  it("the priority wins over the kind order", () => {
    const ranked = rankAlarms(
      [
        entry("phys-low", { kind: "physiological", priority: "low" }),
        entry("tech-high", { kind: "technical", priority: "high" }),
      ],
      ["physiological", "technical"],
    );
    expect(idsOf(ranked)).toEqual(["tech-high", "phys-low"]);
  });

  it("a kind that is not listed comes after the listed ones", () => {
    const ranked = rankAlarms(
      [
        entry("none", {}),
        entry("other", { kind: "other" }),
        entry("phys", { kind: "physiological" }),
      ],
      ["physiological"],
    );
    expect(idsOf(ranked)).toEqual(["phys", "none", "other"]);
  });

  it("equal alarms are ordered by id", () => {
    const ranked = rankAlarms([entry("b", {}), entry("c", {}), entry("a", {})]);
    expect(idsOf(ranked)).toEqual(["a", "b", "c"]);
  });

  it("the argument is not reordered and an empty list stays empty", () => {
    const entries = [entry("b", { priority: "low" }), entry("a", { priority: "high" })];
    rankAlarms(entries);
    expect(idsOf(entries)).toEqual(["b", "a"]);
    expect(rankAlarms([])).toEqual([]);
  });
});

describe("highestPriority", () => {
  it("gives the highest priority of all entries", () => {
    expect(highestPriority([{ priority: "low" }, { priority: "medium" }])).toBe("medium");
    expect(highestPriority([{ priority: "informational" }])).toBe("informational");
  });

  it("counts only the entries the predicate accepts", () => {
    const entries = [{ priority: "high" as const }, { priority: "low" as const }];
    expect(highestPriority(entries, (current) => current.priority !== "high")).toBe("low");
  });

  it("gives undefined without an accepted entry", () => {
    expect(highestPriority([])).toBeUndefined();
    expect(highestPriority([{ priority: "high" }], () => false)).toBeUndefined();
  });
});

describe("priority helpers", () => {
  it("the urgency falls from high to informational", () => {
    expect(ALARM_PRIORITIES.map(priorityUrgency)).toEqual([3, 2, 1, 0]);
    expect(isMoreUrgent("high", "medium")).toBe(true);
    expect(isMoreUrgent("medium", "medium")).toBe(false);
    expect(isMoreUrgent("low", "medium")).toBe(false);
  });
});
