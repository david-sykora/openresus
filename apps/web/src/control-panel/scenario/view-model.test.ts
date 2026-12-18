import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { CriterionIdSchema } from "@openresus/protocol";
import { findBuiltinScenario } from "@openresus/scenario-engine";

import { scenarioChecklist } from "../checklist/scenario-checklist.js";
import { taskNotesOf, transitionConditionsOf } from "./task-marks.js";
import { CHECKLIST_ID, viewOf } from "./view-fixtures.test-support.js";
import { cardCountsOf, viewCardsOf, visibleCriteria } from "./view-model.js";

import type { RowModel } from "../checklist/row-model.js";

const { t } = createTranslator({ locale: "cs", catalogues });
const DEFINITION = findBuiltinScenario("als-adult");
const CHECKLIST = scenarioChecklist(CHECKLIST_ID);

/** A row of a state, for the functions that only read the state and the lateness. */
function rowOf(state: RowModel["state"], late?: string): RowModel {
  return {
    id: CriterionIdSchema.parse("start-cpr"),
    name: "x",
    state,
    action: "mark",
    accessibleName: "x",
    line: "",
    badge: undefined,
    deadline: undefined,
    late,
    evidence: undefined,
  };
}

describe("SV-01 the cards of the view", () => {
  it("DB-05 puts the current phase first, then the past phases in order, then the extra groups", () => {
    const view = viewOf({ phaseId: "rosc" });
    const cards = viewCardsOf(view, CHECKLIST);
    expect(cards.current.title).toBe("ROSC");
    expect(cards.current.letter).toBe("6");
    expect(cards.current.kind).toBe("current");
    expect(cards.past.map((card) => card.title)).toEqual([
      "VF – 1. cyklus",
      "VF – 2. cyklus",
      "VF po 2. výboji",
      "VF po 3. výboji",
      "Refrakterní VF",
    ]);
    expect(cards.past.map((card) => card.letter)).toEqual(["1", "2", "3", "4", "5"]);
    expect(cards.extra.map((card) => `${card.letter} ${card.title}`)).toEqual([
      "K Komunikace",
      "O Orientace na místě zásahu",
    ]);
  });

  it("DB-05 gives every card the tasks of its category and a category for its note", () => {
    const cards = viewCardsOf(viewOf({ phaseId: "rosc" }), CHECKLIST);
    expect(cards.current.criteria.map((criterion) => criterion.id)).toEqual([
      "confirm-rosc",
      "abcde",
      "raise-pressure",
    ]);
    expect(cards.current.categoryId).toBe("rosc");
    expect(cards.extra[0]?.criteria).toHaveLength(3);
  });

  it("DB-05 keeps the cards of a scenario this build lacks, with no tasks", () => {
    const empty = viewCardsOf(viewOf({ phaseId: "rosc" }), undefined);
    expect(empty.current.criteria).toEqual([]);
    expect(empty.current.categoryId).toBe("rosc");
    expect(empty.past).toHaveLength(5);
  });

  it("DB-05 has no past card in the first phase", () => {
    expect(viewCardsOf(viewOf(), CHECKLIST).past).toEqual([]);
  });
});

describe("SV-01 the counts and the rows a card shows", () => {
  const card = viewCardsOf(viewOf({ phaseId: "rosc" }), CHECKLIST).past[0];
  if (card === undefined) {
    throw new Error("no past card");
  }

  /** The rows of the four tasks of the card, in the given states, in the order of the card. */
  function rowsInStates(...rows: readonly RowModel[]): ReadonlyMap<string, RowModel> {
    return new Map(
      card?.criteria.map((criterion, index) => [criterion.id, rows.at(index) ?? rowOf("notDone")]),
    );
  }

  it("DB-05 counts the met rows of a card", () => {
    const rows = rowsInStates(rowOf("met"), rowOf("notMet"), rowOf("notDone"), rowOf("met"));
    expect(cardCountsOf(card, rows)).toEqual({ met: 2, total: 4 });
  });

  it("DB-05 hides the tasks met on time of a past card until all are asked for", () => {
    const rows = rowsInStates(
      rowOf("met"),
      rowOf("met", "late by 0:10"),
      rowOf("notMet"),
      rowOf("notDone"),
    );
    expect(visibleCriteria(card, rows, false).map((criterion) => criterion.id)).toEqual(
      card.criteria.slice(1).map((criterion) => criterion.id),
    );
    expect(visibleCriteria(card, rows, true)).toHaveLength(4);
  });

  it("DB-05 shows every task of the current and of an extra card", () => {
    const cards = viewCardsOf(viewOf({ phaseId: "rosc" }), CHECKLIST);
    const rows = new Map<string, RowModel>(
      cards.current.criteria.map((criterion) => [criterion.id, rowOf("met")]),
    );
    expect(visibleCriteria(cards.current, rows, false)).toHaveLength(3);
    expect(visibleCriteria(cards.extra[0] ?? cards.current, new Map(), false)).toHaveLength(3);
  });
});

describe("SV-03 the notes and the conditions of the tasks", () => {
  it("SV-03 takes the yellow notes from the scenario file", () => {
    const notes = taskNotesOf(DEFINITION, "cs");
    expect(notes.get("raise-pressure")).toBe(
      "Po podání tekutin nebo léků zvyšte tlak ručně v kartě pacienta.",
    );
    expect(notes.get("pad-position")).toBe("Instruktor rozhodne, kdy se rytmus změní.");
    expect(notes.get("start-cpr")).toBeUndefined();
    expect(taskNotesOf(undefined, "cs").size).toBe(0);
    expect(taskNotesOf(DEFINITION, "en").get("pad-position")).toBe(
      "The instructor decides when the rhythm changes.",
    );
  });

  it("SV-03 marks the tasks a task transition waits for with the target phase", () => {
    const marks = transitionConditionsOf(t, viewOf({ phaseId: "rosc" }), DEFINITION);
    expect([...marks.keys()]).toEqual(["confirm-rosc", "abcde", "raise-pressure"]);
    expect(marks.get("abcde")).toBe("podmínka přechodu do Po ROSC");
  });

  it("SV-03 marks no task in a phase without a task transition or for an unknown scenario", () => {
    expect(transitionConditionsOf(t, viewOf(), DEFINITION).size).toBe(0);
    expect(transitionConditionsOf(t, viewOf({ phaseId: "rosc" }), undefined).size).toBe(0);
  });
});

describe("DB-01 plural forms of the course", () => {
  const cs = createTranslator({ locale: "cs", catalogues }).t;
  const en = createTranslator({ locale: "en", catalogues }).t;

  it("DB-01 writes the phases and the branches of the course in the plural of the language", () => {
    const key = "controlPanel.debriefing.timeline.course";
    expect([1, 3, 5].map((count) => cs(`${key}.phaseCount`, { count }))).toEqual([
      "1 fáze",
      "3 fáze",
      "5 fází",
    ]);
    expect([1, 3, 5].map((count) => cs(`${key}.branchCount`, { count }))).toEqual([
      "1 odbočka",
      "3 odbočky",
      "5 odboček",
    ]);
    expect(en(`${key}.branchCount`, { count: 1 })).toBe("1 branch");
    expect(en(`${key}.phaseCount`, { count: 3 })).toBe("3 phases");
  });
});
