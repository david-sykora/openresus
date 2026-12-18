import { describe, expect, it } from "vitest";

import type { EventLogEntry } from "@openresus/protocol";

import { entry, shockEntry, TEST_DEVICE_INSTANCE_ID } from "./entry-fixtures.test-support.js";
import { foldTimeline } from "./fold-timeline.js";

import type { TimelineItem } from "./timeline-types.js";

function item(items: readonly TimelineItem[], seq: number): TimelineItem {
  const found = items.find((candidate) => candidate.seq === seq);
  if (found === undefined) {
    throw new Error(`the timeline has no item ${String(seq)}`);
  }
  return found;
}

function seqsOf(items: readonly TimelineItem[]): readonly number[] {
  return items.map((candidate) => candidate.seq);
}

const ADRENALINE = { catalogueItemId: "adrenaline", doseText: "1 mg", route: "iv" } as const;

describe("foldTimeline", () => {
  it("returns an empty timeline for an empty log", () => {
    expect(foldTimeline([])).toEqual([]);
  });

  it("takes the effective time from occurredAtMs, atMs or the time of the entry", () => {
    const items = foldTimeline([
      entry(1, "startRun", {}),
      entry(2, "recordEvent", { ...ADRENALINE, occurredAtMs: 1500 }),
      entry(3, "recordEvent", { text: "Note" }),
      entry(4, "markCriterion", { criterionId: "head-tilt", mark: "met", atMs: 900 }),
      entry(5, "markCriterion", { criterionId: "pulse-check", mark: "met" }),
    ]);

    expect(
      items.map((candidate) => [candidate.seq, candidate.timeMs, candidate.recordedAtMs]),
    ).toEqual([
      [4, 900, 4000],
      [1, 1000, 1000],
      [2, 1500, 2000],
      [3, 3000, 3000],
      [5, 5000, 5000],
    ]);
  });

  it("tags the source: device with its instance, instructor, entry and server", () => {
    const items = foldTimeline([
      shockEntry(1),
      entry(2, "startRun", {}),
      entry(3, "recordEvent", { text: "Note" }),
      entry(4, "sessionStarted", {}, { source: "server" }),
      entry(5, "startRun", {}, { source: "device" }),
    ]);

    expect(item(items, 1).source).toEqual({
      kind: "device",
      deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
    });
    expect(item(items, 2).source).toEqual({ kind: "instructor" });
    expect(item(items, 3).source).toEqual({ kind: "entry" });
    expect(item(items, 4).source).toEqual({ kind: "server" });
    expect(item(items, 5).source).toEqual({ kind: "device", deviceInstanceId: null });
  });

  it("keeps the values of a recordEvent and null for the fields it does not give", () => {
    const items = foldTimeline([
      entry(1, "recordEvent", ADRENALINE),
      entry(2, "recordEvent", { text: "Note" }),
      shockEntry(3),
    ]);

    expect(item(items, 1).record).toEqual({
      catalogueItemId: "adrenaline",
      doseText: "1 mg",
      route: "iv",
      text: null,
    });
    expect(item(items, 2).record).toEqual({
      catalogueItemId: null,
      doseText: null,
      route: null,
      text: "Note",
    });
    expect(item(items, 3).record).toBeNull();
  });

  it("applies an amendment, marks the item edited and keeps the earlier values", () => {
    const items = foldTimeline([
      entry(1, "recordEvent", ADRENALINE),
      entry(2, "amendEvent", { targetSeq: 1, doseText: "0,5 mg" }),
    ]);

    expect(items).toHaveLength(1);
    expect(item(items, 1).record?.doseText).toBe("0,5 mg");
    expect(item(items, 1).edited).toBe(true);
    expect(item(items, 1).history).toEqual([
      {
        replacedBySeq: 2,
        timeMs: 1000,
        record: { catalogueItemId: "adrenaline", doseText: "1 mg", route: "iv", text: null },
      },
    ]);
  });

  it("applies a double amendment field by field, the later one wins", () => {
    const items = foldTimeline([
      entry(1, "recordEvent", { ...ADRENALINE, text: "first" }),
      entry(2, "amendEvent", { targetSeq: 1, doseText: "0,5 mg", text: "second" }),
      entry(3, "amendEvent", { targetSeq: 1, text: "third", occurredAtMs: 400 }),
    ]);
    const amended = item(items, 1);

    expect(amended.record).toEqual({
      catalogueItemId: "adrenaline",
      doseText: "0,5 mg",
      route: "iv",
      text: "third",
    });
    expect(amended.timeMs).toBe(400);
    expect(amended.history.map((revision) => revision.replacedBySeq)).toEqual([2, 3]);
    expect(amended.history.map((revision) => revision.record.text)).toEqual(["first", "second"]);
    expect(amended.history.map((revision) => revision.timeMs)).toEqual([1000, 1000]);
  });

  it("keeps an amended entry in the result when it is retracted", () => {
    const items = foldTimeline([
      entry(1, "recordEvent", ADRENALINE),
      entry(2, "amendEvent", { targetSeq: 1, doseText: "0,5 mg" }),
      entry(3, "retractEvent", { targetSeq: 1 }),
    ]);

    expect(seqsOf(items)).toEqual([1]);
    expect(item(items, 1).retracted).toBe(true);
    expect(item(items, 1).edited).toBe(true);
    expect(item(items, 1).record?.doseText).toBe("0,5 mg");
  });

  it("retracts a mark of a criterion but leaves the other items alone", () => {
    const items = foldTimeline([
      entry(1, "markCriterion", { criterionId: "head-tilt", mark: "met" }),
      entry(2, "markCriterion", { criterionId: "pupils", mark: "met" }),
      entry(3, "retractEvent", { targetSeq: 1 }),
    ]);

    expect(item(items, 1).retracted).toBe(true);
    expect(item(items, 2).retracted).toBe(false);
  });

  it("annotates an automatic entry and keeps the comments in the order they were written", () => {
    const items = foldTimeline([
      shockEntry(1),
      entry(2, "annotateEvent", { targetSeq: 1, text: "Too early" }, { sessionTimeMs: 7000 }),
      entry(3, "annotateEvent", { targetSeq: 1, text: "Pads placed late" }),
    ]);

    expect(seqsOf(items)).toEqual([1]);
    expect(item(items, 1).annotations).toEqual([
      { seq: 2, sessionTimeMs: 7000, text: "Too early" },
      { seq: 3, sessionTimeMs: 3000, text: "Pads placed late" },
    ]);
    expect(item(items, 1).edited).toBe(false);
  });

  it("places an entry with a corrected time before older ones", () => {
    const entries: readonly EventLogEntry[] = [
      entry(1, "recordEvent", { text: "early" }),
      entry(2, "recordEvent", { text: "late" }),
      entry(3, "recordEvent", { text: "forgotten", occurredAtMs: 500 }),
      entry(4, "recordEvent", { text: "mistimed" }),
    ];
    const corrected = [...entries, entry(5, "amendEvent", { targetSeq: 4, occurredAtMs: 100 })];

    expect(seqsOf(foldTimeline(entries))).toEqual([3, 1, 2, 4]);
    expect(seqsOf(foldTimeline(corrected))).toEqual([4, 3, 1, 2]);
  });

  it("orders items with the same time by seq", () => {
    const items = foldTimeline([
      entry(2, "recordEvent", { text: "b", occurredAtMs: 5000 }),
      entry(1, "recordEvent", { text: "a", occurredAtMs: 5000 }),
      entry(3, "startRun", {}, { sessionTimeMs: 5000 }),
    ]);

    expect(seqsOf(items)).toEqual([1, 2, 3]);
  });

  it("returns the corrections as no items of their own", () => {
    const items = foldTimeline([
      entry(1, "recordEvent", ADRENALINE),
      entry(2, "amendEvent", { targetSeq: 1, text: "x" }),
      entry(3, "annotateEvent", { targetSeq: 1, text: "y" }),
      entry(4, "retractEvent", { targetSeq: 1 }),
      entry(5, "setCategoryNote", { categoryId: "airway", text: "z" }),
      entry(6, "selectChecklist", { checklistId: "scenario:als-adult:v1" }),
    ]);

    expect(seqsOf(items)).toEqual([1, 6]);
  });

  it("ignores a correction with no valid target", () => {
    const base = entry(1, "recordEvent", ADRENALINE);
    const items = foldTimeline([
      base,
      shockEntry(2),
      entry(3, "amendEvent", { targetSeq: 99, text: "missing" }),
      entry(4, "amendEvent", { targetSeq: 2, text: "automatic entry" }),
      entry(5, "retractEvent", { targetSeq: 2 }),
      entry(6, "retractEvent", { targetSeq: 99 }),
      entry(7, "annotateEvent", { targetSeq: 99, text: "missing" }),
      entry(8, "annotateEvent", { targetSeq: 3, text: "a correction is no item" }),
      entry(9, "amendEvent", { targetSeq: 9, text: "itself" }),
      entry(10, "amendEvent", { targetSeq: 11, text: "later entry" }),
      entry(11, "recordEvent", { text: "later" }),
    ]);

    expect(item(items, 1)).toEqual(foldTimeline([base])[0]);
    expect(item(items, 2).retracted).toBe(false);
    expect(item(items, 2).edited).toBe(false);
    expect(item(items, 11).edited).toBe(false);
    expect(items.every((candidate) => candidate.annotations.length === 0)).toBe(true);
  });

  it("returns only the entry types asked for, and still applies the corrections", () => {
    const items = foldTimeline(
      [
        entry(1, "recordEvent", ADRENALINE),
        shockEntry(2),
        entry(3, "amendEvent", { targetSeq: 1, doseText: "0,5 mg" }),
        entry(4, "annotateEvent", { targetSeq: 2, text: "note" }),
      ],
      { entryTypes: new Set(["recordEvent"]) },
    );

    expect(seqsOf(items)).toEqual([1]);
    expect(item(items, 1).record?.doseText).toBe("0,5 mg");
  });

  it("never changes the entries it is given", () => {
    const entries = [
      entry(1, "recordEvent", ADRENALINE),
      entry(2, "amendEvent", { targetSeq: 1, doseText: "0,5 mg" }),
      entry(3, "retractEvent", { targetSeq: 1 }),
    ];
    const before = structuredClone(entries);
    const items = foldTimeline(entries);

    expect(entries).toEqual(before);
    expect(item(items, 1).entry).toBe(entries[0]);
    expect(item(items, 1).entry).toEqual(before[0]);
  });
});

describe("foldTimeline of the ECG pathology change (PX-07)", () => {
  const PATHOLOGY = { preset: "stemiInferiorRca", stMm: 2, stage: "acute" } as const;

  it("PX-07 folds setEcgPathology into an instructor item at the written session time", () => {
    const changed = entry(2, "setEcgPathology", PATHOLOGY);

    const items = foldTimeline([entry(1, "startRun", {}), changed, entry(3, "endRun", {})]);

    const found = item(items, 2);
    expect(found.source).toEqual({ kind: "instructor" });
    expect(found.timeMs).toBe(2000);
    expect(found.recordedAtMs).toBe(2000);
    expect(found.record).toBeNull();
    expect(found.retracted).toBe(false);
    expect(found.entry).toBe(changed);
  });

  it("PX-07 keeps every change in time order", () => {
    const items = foldTimeline([
      entry(5, "setEcgPathology", { preset: "none", stMm: null, stage: null }),
      entry(2, "setEcgPathology", PATHOLOGY),
    ]);

    expect(seqsOf(items)).toEqual([2, 5]);
  });

  it("PX-07 returns a change when the entry types are filtered for it, and not otherwise", () => {
    const log = [entry(1, "startRun", {}), entry(2, "setEcgPathology", PATHOLOGY)];

    expect(
      seqsOf(foldTimeline(log, { entryTypes: new Set(["setEcgPathology"] as const) })),
    ).toEqual([2]);
    expect(seqsOf(foldTimeline(log, { entryTypes: new Set(["startRun"] as const) }))).toEqual([1]);
  });

  it("PX-07 lets an instructor annotate the change but neither amend nor retract it", () => {
    const items = foldTimeline([
      entry(1, "setEcgPathology", PATHOLOGY),
      entry(2, "annotateEvent", { targetSeq: 1, text: "Chest pain started" }),
      entry(3, "retractEvent", { targetSeq: 1 }),
      entry(4, "amendEvent", { targetSeq: 1, occurredAtMs: 500 }),
    ]);

    const found = item(items, 1);
    expect(found.annotations.map((annotation) => annotation.text)).toEqual(["Chest pain started"]);
    expect(found.retracted).toBe(false);
    expect(found.timeMs).toBe(1000);
  });
});

describe("foldTimeline of the checklist entries", () => {
  it("a mark folds at its stated time and a checklist selection as an entry of the instructor", () => {
    const items = foldTimeline([
      entry(1, "selectChecklist", { checklistId: "scenario:als-adult:v1" }),
      entry(2, "markCriterion", { criterionId: "head-tilt", mark: "met", atMs: 500 }),
    ]);

    expect(seqsOf(items)).toEqual([2, 1]);
    expect(item(items, 2).timeMs).toBe(500);
    expect(item(items, 1).source).toEqual({ kind: "instructor" });
  });
});

describe("foldTimeline of the scenario entries", () => {
  const SCENARIO_ENTRIES: readonly (readonly [string, Readonly<Record<string, unknown>>])[] = [
    [
      "scenarioSelected",
      { scenarioId: "als-adult", checklistId: "scenario:als-adult:v1", scenarioMs: 0 },
    ],
    [
      "scenarioPhaseEntered",
      { fromPhaseId: null, toPhaseId: "vf-first-cycle", cause: "start", scenarioMs: 0 },
    ],
    [
      "scenarioTransitionProposed",
      {
        transitionIndex: 0,
        source: "time",
        reason: { en: "2:00 in the phase" },
        mode: "ask",
        scenarioMs: 1,
      },
    ],
    ["scenarioTransitionDismissed", { transitionIndex: 0, cause: "rejected", scenarioMs: 2 }],
    ["scenarioModeChanged", { mode: "ask", scenarioMs: 3 }],
    ["scenarioPatientOverridden", { command: "applyPreset", scenarioMs: 4 }],
    ["scenarioPatientReapplied", { scenarioMs: 5 }],
    ["scenarioEnded", { cause: "finished", scenarioMs: 6 }],
  ];

  it.each(SCENARIO_ENTRIES)("folds %s into a server item", (type, payload) => {
    const [folded] = foldTimeline([entry(4, type, payload, { source: "server" })]);

    expect(folded).toMatchObject({
      seq: 4,
      source: { kind: "server" },
      timeMs: 4000,
      record: null,
    });
    expect(folded?.entry.type).toBe(type);
  });

  it("the fold of a record without scenario entries is unchanged by them being possible", () => {
    const common: readonly EventLogEntry[] = [
      entry(1, "startRun", {}),
      shockEntry(2),
      entry(3, "recordEvent", ADRENALINE),
    ];
    const scenario = SCENARIO_ENTRIES.map(([type, payload], index) =>
      entry(10 + index, type, payload, { source: "server" }),
    );

    expect(foldTimeline([...common, ...scenario]).filter((i) => i.seq < 10)).toEqual(
      foldTimeline(common),
    );
  });

  it("lets an instructor annotate a scenario item but not retract it", () => {
    const items = foldTimeline([
      entry(1, "scenarioEnded", { cause: "stopped", scenarioMs: 9 }, { source: "server" }),
      entry(2, "annotateEvent", { targetSeq: 1, text: "ended early" }),
      entry(3, "retractEvent", { targetSeq: 1 }),
    ]);

    expect(item(items, 1).annotations.map((a) => a.text)).toEqual(["ended early"]);
    expect(item(items, 1).retracted).toBe(false);
  });
});
