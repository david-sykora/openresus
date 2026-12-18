import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { ChecklistItemSchema, CriterionIdSchema } from "@openresus/protocol";
import type { CriterionEvaluation } from "@openresus/timeline";

import { rowOf } from "./row-model.js";

import type { RowContext } from "./row-model.js";

const { t } = createTranslator({ locale: "en", catalogues });

const CRITERION = ChecklistItemSchema.parse({
  id: "adrenaline",
  category: "circulation",
  label: { en: "Adrenaline", cs: "Adrenalin" },
  deadline: { kind: "withinMs", ms: 60_000, from: "runStart" },
});

function context(nowMs: number, startedAtMs: number | null = 40_000): RowContext {
  return {
    t,
    locale: "en",
    startedAtMs,
    nowMs,
    devices: [],
    modelNameOf: () => "MonitorL15",
    itemsBySeq: new Map(),
  };
}

function evaluation(overrides: Partial<CriterionEvaluation> = {}): CriterionEvaluation {
  return {
    criterionId: CriterionIdSchema.parse("adrenaline"),
    state: "notDone",
    atMs: null,
    source: null,
    evidenceSeq: null,
    autoPending: false,
    late: false,
    lateByMs: null,
    ...overrides,
  };
}

describe("rowOf: deadline", () => {
  it("shows a time limit as a note while it has not passed", () => {
    const row = rowOf(context(100_000), CRITERION, evaluation());

    expect(row.deadline).toEqual({ text: "within 1 min", overdue: false });
  });

  it("shows overdue in the warn state once the limit passed while the item is not done", () => {
    expect(rowOf(context(100_000), CRITERION, evaluation()).deadline?.overdue).toBe(false);
    const late = rowOf(context(100_001), CRITERION, evaluation());

    expect(late.deadline).toEqual({ text: "overdue", overdue: true });
    expect(late.state).toBe("notDone");
    expect(late.action).toBe("mark");
  });

  it("does not count paused time towards a limit: a 60 s limit passes after 60 s of run time", () => {
    // Run started at 40 s and was paused from 60 s to 120 s, so 60 s of run time is reached at 160 s.
    const paused = (nowMs: number): RowContext => ({
      ...context(nowMs),
      pauses: [{ startMs: 60_000, endMs: 120_000 }],
    });
    expect(rowOf(paused(160_000), CRITERION, evaluation()).deadline?.overdue).toBe(false);
    expect(rowOf(paused(160_001), CRITERION, evaluation()).deadline?.overdue).toBe(true);
    // During an open pause the run time stands still.
    const open = { ...context(900_000), pauses: [{ startMs: 60_000, endMs: null }] };
    expect(rowOf(open, CRITERION, evaluation()).deadline?.overdue).toBe(false);
  });

  it("shows nothing else when the limit passed: a met or not met item keeps its note", () => {
    const met = rowOf(
      context(500_000),
      CRITERION,
      evaluation({ state: "met", atMs: 200_000, source: "manual" }),
    );
    const notMet = rowOf(
      context(500_000),
      CRITERION,
      evaluation({ state: "notMet", atMs: 200_000, source: "manual" }),
    );

    expect(met.deadline).toEqual({ text: "within 1 min", overdue: false });
    expect(notMet.deadline?.overdue).toBe(false);
  });

  it("does not call a limit passed in preparation, where the run has not started", () => {
    expect(rowOf(context(9_000_000, null), CRITERION, evaluation()).deadline?.overdue).toBe(false);
  });

  it.each([
    [30_000, "within 30 s"],
    [60_000, "within 1 min"],
    [180_000, "within 3 min"],
    [90_000, "within 1:30"],
  ])("writes a time limit of %d ms as %s", (ms, text) => {
    const criterion = ChecklistItemSchema.parse({
      ...CRITERION,
      deadline: { kind: "withinMs", ms, from: "runStart" },
    });

    expect(rowOf(context(50_000), criterion, evaluation()).deadline?.text).toBe(text);
  });
});

describe("rowOf: names", () => {
  it("puts the state in the accessible name for every state", () => {
    const names = [
      evaluation(),
      evaluation({ state: "notMet", atMs: 50_000, source: "manual" }),
      evaluation({ state: "met", atMs: 50_000, source: "manual" }),
      evaluation({ state: "met", atMs: 20_000, source: "manual" }),
      evaluation({ state: "met", atMs: 50_000, source: "auto", evidenceSeq: 9, autoPending: true }),
      evaluation({ state: "met", atMs: 20_000, source: "auto", evidenceSeq: 9, autoPending: true }),
      evaluation({ state: "met", atMs: 50_000, source: "manual", evidenceSeq: 9 }),
      evaluation({ state: "met", atMs: 20_000, source: "manual", evidenceSeq: 9 }),
    ].map((entry) => rowOf(context(100_000), CRITERION, entry).accessibleName);

    expect(names).toEqual([
      "Adrenaline, not done",
      "Adrenaline, not met",
      "Adrenaline, met at 0:10",
      "Adrenaline, met in preparation",
      "Adrenaline, met automatically at 0:10",
      "Adrenaline, met automatically in preparation",
      "Adrenaline, met automatically, confirmed at 0:10",
      "Adrenaline, met automatically, confirmed in preparation",
    ]);
  });
});

describe("rowOf: the deadline from the entry of a phase", () => {
  const FROM_PHASE = ChecklistItemSchema.parse({
    id: "adrenaline",
    category: "rosc",
    label: { en: "Adrenaline", cs: "Adrenalin" },
    deadline: { kind: "withinMs", ms: 120_000, from: "phaseEntry", phaseId: "rosc" },
  });

  it("SV-03 shows no time limit note for a deadline from the entry of a phase, which the row cannot count", () => {
    const row = rowOf(context(900_000), FROM_PHASE, evaluation());

    expect(row.deadline).toBeUndefined();
    expect(row.name).toBe("Adrenaline");
  });

  it("SV-03 says how late a task was met, in run time", () => {
    const row = rowOf(
      context(900_000),
      FROM_PHASE,
      evaluation({ state: "met", atMs: 200_000, source: "manual", late: true, lateByMs: 65_000 }),
    );

    expect(row.late).toBe("late by 1:05");
  });

  it("SV-03 says nothing about lateness for a task met on time or not late", () => {
    expect(
      rowOf(context(900_000), FROM_PHASE, evaluation({ state: "met", atMs: 100_000 })).late,
    ).toBeUndefined();
    expect(rowOf(context(900_000), FROM_PHASE, evaluation()).late).toBeUndefined();
  });
});
