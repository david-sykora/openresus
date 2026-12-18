import { describe, expect, it } from "vitest";

import { EventLogEntrySchema } from "./event-log.js";
import { InstructorCommandSchema } from "./instructor-command.js";
import {
  AmendEventPayloadSchema,
  AnnotateEventPayloadSchema,
  CategoryNoteTextSchema,
  CriterionMarkSchema,
  MAX_CATEGORY_NOTE_LENGTH,
  MAX_ENTRY_TEXT_LENGTH,
  MarkCriterionPayloadSchema,
  RecordEventPayloadSchema,
  RetractEventPayloadSchema,
  SelectChecklistPayloadSchema,
  SetCategoryNotePayloadSchema,
  hasAmendment,
  isItemOrFreeNote,
} from "./run-record.js";

function ok(command: unknown): boolean {
  return InstructorCommandSchema.safeParse(command).success;
}

function entryOk(type: string, payload: unknown): boolean {
  return EventLogEntrySchema.safeParse({
    seq: 1,
    sessionTimeMs: 1000,
    source: "instructor",
    type,
    payload,
  }).success;
}

describe("recordEvent", () => {
  const item = { type: "recordEvent", catalogueItemId: "adrenaline" };

  it("accepts an item alone, with dose, route, text and time", () => {
    expect(ok(item)).toBe(true);
    expect(
      ok({
        ...item,
        doseText: "1 mg",
        route: "iv",
        text: "second dose",
        occurredAtMs: 61_000,
      }),
    ).toBe(true);
  });

  it("accepts a free note: a text without an item", () => {
    expect(ok({ type: "recordEvent", text: "Relative arrived" })).toBe(true);
  });

  it.each([
    [0, false],
    [1, true],
    [40, true],
    [41, false],
  ])("a dose text of %d characters is accepted: %s", (length, accepted) => {
    expect(ok({ ...item, doseText: "d".repeat(length) })).toBe(accepted);
    expect(
      RecordEventPayloadSchema.safeParse({
        catalogueItemId: "adrenaline",
        doseText: "d".repeat(length),
      }).success,
    ).toBe(accepted);
  });

  it.each([
    [0, false],
    [1, true],
    [MAX_ENTRY_TEXT_LENGTH, true],
    [MAX_ENTRY_TEXT_LENGTH + 1, false],
  ])("a text of %d characters is accepted: %s", (length, accepted) => {
    expect(ok({ type: "recordEvent", text: "t".repeat(length) })).toBe(accepted);
    expect(ok({ ...item, text: "t".repeat(length) })).toBe(accepted);
  });

  it("keeps the fields as sent: no trimming and no changes", () => {
    const parsed = InstructorCommandSchema.parse({
      ...item,
      doseText: " 0,5 mg ",
      text: "  note  ",
    });

    expect(parsed).toEqual({ ...item, doseText: " 0,5 mg ", text: "  note  " });
  });

  it("accepts the routes iv, io, im and in only", () => {
    expect(ok({ ...item, route: "iv" })).toBe(true);
    expect(ok({ ...item, route: "io" })).toBe(true);
    expect(ok({ ...item, route: "im" })).toBe(true);
    expect(ok({ ...item, route: "in" })).toBe(true);
    expect(ok({ ...item, route: "sc" })).toBe(false);
    expect(ok({ ...item, route: "IV" })).toBe(false);
    expect(ok({ ...item, route: null })).toBe(false);
  });

  it("accepts a time of 0 and rejects a negative or fractional one", () => {
    expect(ok({ ...item, occurredAtMs: 0 })).toBe(true);
    expect(ok({ ...item, occurredAtMs: -1 })).toBe(false);
    expect(ok({ ...item, occurredAtMs: 1.5 })).toBe(false);
    expect(ok({ ...item, occurredAtMs: "10" })).toBe(false);
  });

  it.each([
    ["nothing at all", { type: "recordEvent" }],
    ["only a dose", { type: "recordEvent", doseText: "1 mg" }],
    ["only a route", { type: "recordEvent", route: "iv" }],
    ["only a time", { type: "recordEvent", occurredAtMs: 5 }],
    ["a note with a dose", { type: "recordEvent", text: "note", doseText: "1 mg" }],
    ["a note with a route", { type: "recordEvent", text: "note", route: "io" }],
    ["an item that is not kebab-case", { type: "recordEvent", catalogueItemId: "Adrenaline" }],
    ["an empty item", { type: "recordEvent", catalogueItemId: "" }],
    ["an extra field", { ...item, extra: 1 }],
  ])("rejects %s", (_label, command) => {
    expect(ok(command)).toBe(false);
  });

  it("isItemOrFreeNote tells an item from a free note", () => {
    expect(isItemOrFreeNote({ text: "note" })).toBe(true);
    expect(isItemOrFreeNote({ text: "note", doseText: "1 mg" })).toBe(false);
    expect(isItemOrFreeNote({})).toBe(false);
  });

  it("the event log holds a recordEvent entry with the same rules", () => {
    expect(entryOk("recordEvent", { catalogueItemId: "adrenaline", doseText: "1 mg" })).toBe(true);
    expect(entryOk("recordEvent", { text: "note" })).toBe(true);
    expect(entryOk("recordEvent", {})).toBe(false);
    expect(entryOk("recordEvent", { text: "note", route: "iv" })).toBe(false);
  });
});

describe("amendEvent", () => {
  const amend = { type: "amendEvent", targetSeq: 4, text: "corrected" };

  it("accepts each change alone and all together", () => {
    expect(ok({ type: "amendEvent", targetSeq: 4, occurredAtMs: 0 })).toBe(true);
    expect(ok({ type: "amendEvent", targetSeq: 4, doseText: "0,5 mg" })).toBe(true);
    expect(ok(amend)).toBe(true);
    expect(ok({ ...amend, occurredAtMs: 9, doseText: "2 mg" })).toBe(true);
  });

  it("needs at least one change", () => {
    expect(ok({ type: "amendEvent", targetSeq: 4 })).toBe(false);
    expect(hasAmendment({})).toBe(false);
    expect(hasAmendment({ occurredAtMs: 0 })).toBe(true);
    expect(entryOk("amendEvent", { targetSeq: 4 })).toBe(false);
    expect(entryOk("amendEvent", { targetSeq: 4, text: "x" })).toBe(true);
  });

  it.each([
    [0, false],
    [1, true],
    [40, true],
    [41, false],
  ])("a corrected dose of %d characters is accepted: %s", (length, accepted) => {
    expect(ok({ ...amend, doseText: "d".repeat(length) })).toBe(accepted);
  });

  it.each([
    [0, false],
    [1, true],
    [500, true],
    [501, false],
  ])("a corrected text of %d characters is accepted: %s", (length, accepted) => {
    expect(ok({ ...amend, text: "t".repeat(length) })).toBe(accepted);
  });

  it.each([
    ["a missing target", { targetSeq: undefined }],
    ["target 0", { targetSeq: 0 }],
    ["a negative target", { targetSeq: -1 }],
    ["a fractional target", { targetSeq: 1.5 }],
    ["a text target", { targetSeq: "4" }],
    ["an extra field", { extra: true }],
  ])("rejects %s", (_label, override) => {
    expect(ok({ ...amend, ...override })).toBe(false);
    expect(
      AmendEventPayloadSchema.safeParse({ ...amend, ...override, type: undefined }).success,
    ).toBe(false);
  });
});

describe("retractEvent and annotateEvent", () => {
  it("retractEvent needs exactly a target", () => {
    expect(ok({ type: "retractEvent", targetSeq: 1 })).toBe(true);
    expect(RetractEventPayloadSchema.safeParse({ targetSeq: 1 }).success).toBe(true);
    expect(ok({ type: "retractEvent" })).toBe(false);
    expect(ok({ type: "retractEvent", targetSeq: 0 })).toBe(false);
    expect(ok({ type: "retractEvent", targetSeq: 1, text: "why" })).toBe(false);
  });

  it.each([
    [0, false],
    [1, true],
    [500, true],
    [501, false],
  ])("an annotation of %d characters is accepted: %s", (length, accepted) => {
    expect(ok({ type: "annotateEvent", targetSeq: 2, text: "a".repeat(length) })).toBe(accepted);
    expect(
      AnnotateEventPayloadSchema.safeParse({ targetSeq: 2, text: "a".repeat(length) }).success,
    ).toBe(accepted);
  });

  it("annotateEvent needs a target and a text", () => {
    expect(ok({ type: "annotateEvent", text: "a" })).toBe(false);
    expect(ok({ type: "annotateEvent", targetSeq: 2 })).toBe(false);
    expect(ok({ type: "annotateEvent", targetSeq: 2, text: "a", extra: 1 })).toBe(false);
  });

  it("the event log holds the three correction entries", () => {
    expect(entryOk("retractEvent", { targetSeq: 3 })).toBe(true);
    expect(entryOk("annotateEvent", { targetSeq: 3, text: "n" })).toBe(true);
    expect(entryOk("annotateEvent", { targetSeq: 3, text: "" })).toBe(false);
  });
});

describe("selectChecklist entry", () => {
  it("the server-written entry takes a compiled checklist id and null", () => {
    expect(SelectChecklistPayloadSchema.parse({ checklistId: "scenario:als-adult:v1" })).toEqual({
      checklistId: "scenario:als-adult:v1",
    });
    expect(SelectChecklistPayloadSchema.parse({ checklistId: null })).toEqual({
      checklistId: null,
    });
  });

  it.each([
    ["a missing id", {}],
    ["an id that is not of a compiled scenario", { checklistId: "als-adult" }],
    ["an empty id", { checklistId: "" }],
    ["a number", { checklistId: 3 }],
    ["an extra field", { checklistId: null, extra: 1 }],
  ])("rejects %s", (_label, payload) => {
    expect(SelectChecklistPayloadSchema.safeParse(payload).success).toBe(false);
  });
});

describe("markCriterion", () => {
  const mark = { type: "markCriterion", criterionId: "head-tilt", mark: "met" };

  it.each(["met", "notMet", "clear"])("accepts the mark %s", (value) => {
    expect(ok({ ...mark, mark: value })).toBe(true);
    expect(CriterionMarkSchema.safeParse(value).success).toBe(true);
  });

  it("accepts atMs of 0 and rejects a negative, fractional or text one", () => {
    expect(ok({ ...mark, atMs: 0 })).toBe(true);
    expect(ok({ ...mark, atMs: 90_000 })).toBe(true);
    expect(ok({ ...mark, atMs: -1 })).toBe(false);
    expect(ok({ ...mark, atMs: 0.5 })).toBe(false);
    expect(ok({ ...mark, atMs: "1" })).toBe(false);
  });

  it.each([
    ["an unknown mark", { mark: "partly" }],
    ["a missing mark", { mark: undefined }],
    ["a missing criterion", { criterionId: undefined }],
    ["a criterion that is not kebab-case", { criterionId: "Head Tilt" }],
    ["an extra field", { points: 3 }],
  ])("rejects %s", (_label, override) => {
    expect(ok({ ...mark, ...override })).toBe(false);
    expect(
      MarkCriterionPayloadSchema.safeParse({ ...mark, ...override, type: undefined }).success,
    ).toBe(false);
  });
});

describe("setCategoryNote", () => {
  const note = { type: "setCategoryNote", categoryId: "airway", text: "Slow" };

  it.each([
    [0, true],
    [1, true],
    [MAX_CATEGORY_NOTE_LENGTH, true],
    [MAX_CATEGORY_NOTE_LENGTH + 1, false],
  ])("a note of %d characters is accepted: %s", (length, accepted) => {
    expect(ok({ ...note, text: "n".repeat(length) })).toBe(accepted);
    expect(CategoryNoteTextSchema.safeParse("n".repeat(length)).success).toBe(accepted);
  });

  it("the note is 2000 characters at most, in the payload too", () => {
    expect(MAX_CATEGORY_NOTE_LENGTH).toBe(2000);
    expect(
      SetCategoryNotePayloadSchema.safeParse({ categoryId: "airway", text: "n".repeat(2001) })
        .success,
    ).toBe(false);
  });

  it.each([
    ["a missing category", { categoryId: undefined }],
    ["a category that is not kebab-case", { categoryId: "Airway" }],
    ["a missing text", { text: undefined }],
    ["a number as text", { text: 5 }],
    ["an extra field", { extra: 1 }],
  ])("rejects %s", (_label, override) => {
    expect(ok({ ...note, ...override })).toBe(false);
  });

  it("the event log holds the three checklist entries", () => {
    expect(entryOk("selectChecklist", { checklistId: "scenario:als-adult:v1" })).toBe(true);
    expect(entryOk("markCriterion", { criterionId: "head-tilt", mark: "clear" })).toBe(true);
    expect(entryOk("setCategoryNote", { categoryId: "airway", text: "" })).toBe(true);
    expect(entryOk("setCategoryNote", { categoryId: "airway", text: "n".repeat(2001) })).toBe(
      false,
    );
  });
});
