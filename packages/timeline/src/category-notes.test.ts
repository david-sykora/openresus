import { describe, expect, it } from "vitest";

import { foldCategoryNotes } from "./category-notes.js";
import { entry, shockEntry } from "./entry-fixtures.test-support.js";

describe("foldCategoryNotes", () => {
  it("returns no notes for a log without notes", () => {
    expect(foldCategoryNotes([])).toEqual([]);
    expect(foldCategoryNotes([shockEntry(1), entry(2, "recordEvent", { text: "Note" })])).toEqual(
      [],
    );
  });

  it("keeps the latest text of each category", () => {
    const notes = foldCategoryNotes([
      entry(1, "setCategoryNote", { categoryId: "airway", text: "first" }),
      entry(2, "setCategoryNote", { categoryId: "breathing", text: "breathing" }),
      entry(3, "setCategoryNote", { categoryId: "airway", text: "second" }),
    ]);

    expect(notes).toEqual([
      { categoryId: "airway", text: "second", seq: 3 },
      { categoryId: "breathing", text: "breathing", seq: 2 },
    ]);
  });

  it("clears a note with an empty text and lets a later text set it again", () => {
    const cleared = foldCategoryNotes([
      entry(1, "setCategoryNote", { categoryId: "airway", text: "first" }),
      entry(2, "setCategoryNote", { categoryId: "airway", text: "" }),
    ]);
    const again = foldCategoryNotes([
      entry(1, "setCategoryNote", { categoryId: "airway", text: "first" }),
      entry(2, "setCategoryNote", { categoryId: "airway", text: "" }),
      entry(3, "setCategoryNote", { categoryId: "airway", text: "third" }),
    ]);

    expect(cleared).toEqual([]);
    expect(again).toEqual([{ categoryId: "airway", text: "third", seq: 3 }]);
  });

  it("folds the notes of several categories and orders the result by category id", () => {
    const notes = foldCategoryNotes([
      entry(3, "setCategoryNote", { categoryId: "team-work", text: "custom" }),
      entry(1, "setCategoryNote", { categoryId: "exposure", text: "e" }),
      entry(2, "setCategoryNote", { categoryId: "airway", text: "a" }),
    ]);

    expect(notes.map((note) => note.categoryId)).toEqual(["airway", "exposure", "team-work"]);
  });

  it("does not depend on the order the entries arrive in", () => {
    const entries = [
      entry(1, "setCategoryNote", { categoryId: "airway", text: "first" }),
      entry(2, "setCategoryNote", { categoryId: "airway", text: "second" }),
    ];

    expect(foldCategoryNotes([...entries].reverse())).toEqual(foldCategoryNotes(entries));
    expect(foldCategoryNotes([...entries].reverse())[0]?.text).toBe("second");
  });

  it("FD-05 ignores the notes logged before the latest selectChecklist entry", () => {
    const notes = foldCategoryNotes([
      entry(1, "selectChecklist", { checklistId: "scenario:als-adult:v1" }),
      entry(2, "setCategoryNote", { categoryId: "airway", text: "old list" }),
      entry(3, "setCategoryNote", { categoryId: "breathing", text: "old list too" }),
      entry(4, "selectChecklist", { checklistId: "scenario:als-adult:v1" }),
      entry(5, "setCategoryNote", { categoryId: "airway", text: "new list" }),
    ]);

    expect(notes).toEqual([{ categoryId: "airway", text: "new list", seq: 5 }]);
  });

  it("FD-05 keeps the notes of a log without a selectChecklist entry and of the list that stays selected", () => {
    expect(
      foldCategoryNotes([entry(1, "setCategoryNote", { categoryId: "airway", text: "kept" })]),
    ).toEqual([{ categoryId: "airway", text: "kept", seq: 1 }]);
    expect(
      foldCategoryNotes([
        entry(1, "selectChecklist", { checklistId: "scenario:als-adult:v1" }),
        entry(2, "setCategoryNote", { categoryId: "airway", text: "kept" }),
      ]),
    ).toEqual([{ categoryId: "airway", text: "kept", seq: 2 }]);
  });
});
