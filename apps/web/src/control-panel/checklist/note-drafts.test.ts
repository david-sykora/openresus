import { describe, expect, it } from "vitest";

import { NO_NOTE_DRAFTS, createNoteDraftMemory } from "./note-drafts.js";

describe("note draft memory", () => {
  it("keeps a draft for the category of the checklist it was written in and for no other", () => {
    const memory = createNoteDraftMemory();
    memory.set("als-adult", "circulation", "late adrenaline");

    expect(memory.get("als-adult", "circulation")).toBe("late adrenaline");
    expect(memory.get("als-adult", "airway")).toBeUndefined();
    expect(memory.get("other-list", "circulation")).toBeUndefined();
    expect(memory.categoriesOf("als-adult")).toEqual(["circulation"]);
    expect(memory.categoriesOf("other-list")).toEqual([]);
  });

  it("forgets one draft when it is set to undefined and keeps the others", () => {
    const memory = createNoteDraftMemory();
    memory.set("als-adult", "airway", "a");
    memory.set("als-adult", "circulation", "c");
    memory.set("als-adult", "airway", undefined);

    expect(memory.get("als-adult", "airway")).toBeUndefined();
    expect(memory.get("als-adult", "circulation")).toBe("c");
    expect(memory.categoriesOf("als-adult")).toEqual(["circulation"]);
  });

  it("replaces a draft and keeps an empty text as a draft", () => {
    const memory = createNoteDraftMemory();
    memory.set("als-adult", "airway", "first");
    memory.set("als-adult", "airway", "");

    expect(memory.get("als-adult", "airway")).toBe("");
    expect(memory.categoriesOf("als-adult")).toEqual(["airway"]);
  });

  it("clears the drafts of one checklist only", () => {
    const memory = createNoteDraftMemory();
    memory.set("als-adult", "airway", "a");
    memory.set("other-list", "airway", "o");
    memory.clear("als-adult");

    expect(memory.get("als-adult", "airway")).toBeUndefined();
    expect(memory.get("other-list", "airway")).toBe("o");
  });

  it("has a memory for a tab outside the run screen that keeps nothing", () => {
    NO_NOTE_DRAFTS.set("als-adult", "airway", "a");

    expect(NO_NOTE_DRAFTS.get("als-adult", "airway")).toBeUndefined();
    expect(NO_NOTE_DRAFTS.categoriesOf("als-adult")).toEqual([]);
    NO_NOTE_DRAFTS.clear("als-adult");
  });
});
