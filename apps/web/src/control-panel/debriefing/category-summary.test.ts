import { describe, expect, it } from "vitest";

import type { EventLogEntry } from "@openresus/protocol";

import { summarise } from "./category-summary.js";
import { contextOf, logEntry, modelOf, rowsOf } from "./debriefing-model.test-support.js";

import type { CategorySummary } from "./category-summary.js";

function summaryOf(
  categoryId: string,
  entries: readonly EventLogEntry[],
  locale: "en" | "cs" = "en",
): CategorySummary {
  const fixture = modelOf(entries);
  const category = fixture.categories.find((candidate) => candidate.id === categoryId);
  if (category === undefined) {
    throw new Error(`no category ${categoryId}`);
  }
  return summarise({
    context: contextOf(locale),
    category,
    rows: rowsOf(fixture, locale),
    evaluations: fixture.evaluations,
  });
}

const HEAD_TILT = logEntry(1, "markCriterion", { criterionId: "head-tilt", mark: "met" }, 20_000);
const INTUBATION = logEntry(2, "recordEvent", { catalogueItemId: "intubation" }, 65_000);

describe("summarise", () => {
  it("DB-03 counts the done items and the not done ones with their names, and names the latest evidence", () => {
    const summary = summaryOf("airway", [HEAD_TILT, INTUBATION]);
    expect(summary.text).toBe(
      "done 2 · not done 1 (Airway adjunct (oral / nasal)) · Supraglottic airway / intubation 0:55",
    );
    expect(summary.parts.map((part) => part.danger)).toEqual([false, false, false]);
  });

  it("DB-03 draws the not met part in the danger colour with the names of the items", () => {
    const summary = summaryOf("disability", [
      logEntry(1, "markCriterion", { criterionId: "glycaemia", mark: "notMet" }, 30_000),
    ]);
    expect(summary.text).toBe("not done 2 (GCS / AVPU, Pupils) · not met 1 (Blood glucose)");
    expect(summary.parts.map((part) => part.danger)).toEqual([false, true]);
  });

  it("DB-03 says only 'not done' with the names when nothing was done", () => {
    expect(summaryOf("exposure", [], "cs").text).toBe(
      "neprovedeno 2 (Vyšetření celého těla, Teplota změřena)",
    );
  });

  it("DB-03 has no not-done part when every item was met, and the latest met item gives the time", () => {
    const summary = summaryOf("exposure", [
      logEntry(1, "markCriterion", { criterionId: "full-body-exam", mark: "met" }, 50_000),
      logEntry(2, "markCriterion", { criterionId: "temperature-measured", mark: "met" }, 70_000),
    ]);
    expect(summary.text).toBe("done 2 · Temperature measured 1:00");
  });

  it("DB-03 shows a mark from preparation with the preparation word", () => {
    const summary = summaryOf("exposure", [
      logEntry(1, "markCriterion", { criterionId: "full-body-exam", mark: "met" }, 4000),
    ]);
    expect(summary.text).toBe(
      "done 1 · not done 1 (Temperature measured) · Full body examination preparation",
    );
  });

  it("DB-03 counts an automatic tick as done", () => {
    const summary = summaryOf("circulation", [
      logEntry(1, "setFlags", { flags: { cprInProgress: true } }, 20_000),
    ]);
    expect(summary.text.startsWith("done 1 · not done 5 (")).toBe(true);
    expect(summary.text.endsWith("CPR started 0:10")).toBe(true);
  });
});

describe("DB-02 summarise for a scenario", () => {
  function scenarioSummary(
    entries: readonly EventLogEntry[],
    locale: "en" | "cs" = "en",
    lateId = "",
  ): string {
    const fixture = modelOf(entries);
    const category = fixture.categories.find((candidate) => candidate.id === "circulation");
    if (category === undefined) {
      throw new Error("no category");
    }
    const evaluations = fixture.evaluations.map((evaluation) =>
      evaluation.criterionId === lateId ? { ...evaluation, late: true } : evaluation,
    );
    return summarise({
      context: contextOf(locale),
      category,
      rows: rowsOf(fixture, locale),
      evaluations,
      scenario: true,
    }).text;
  }

  it("DB-02 writes only the counts: done, late, not met and not done, without names", () => {
    const entries = [
      logEntry(1, "markCriterion", { criterionId: "pulse-check", mark: "met" }, 20_000),
      logEntry(2, "markCriterion", { criterionId: "cpr-started", mark: "notMet" }, 25_000),
    ];
    expect(scenarioSummary(entries)).toBe("done 1 · not met 1 · not done 4");
    expect(scenarioSummary(entries, "cs")).toBe("provedeno 1 · nesplněno 1 · neprovedeno 4");
  });

  it("DB-02 leaves out a count of 0 and marks the not met part as danger", () => {
    const fixture = modelOf([]);
    const category = fixture.categories.find((candidate) => candidate.id === "circulation");
    if (category === undefined) {
      throw new Error("no category");
    }
    const summary = summarise({
      context: contextOf(),
      category,
      rows: rowsOf(fixture),
      evaluations: fixture.evaluations,
      scenario: true,
    });
    expect(summary.text).toBe("not done 6");
    expect(summary.parts.map((part) => part.danger)).toEqual([false]);
  });

  it("DB-02 counts a late task in 'late' as well as in 'done'", () => {
    const entries = [
      logEntry(1, "markCriterion", { criterionId: "pulse-check", mark: "met" }, 20_000),
    ];
    expect(scenarioSummary(entries, "en", "pulse-check")).toBe("done 1 · late 1 · not done 5");
  });
});
