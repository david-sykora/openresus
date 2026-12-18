import { cleanup, fireEvent, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { createNoteDraftMemory } from "../checklist/note-drafts.js";
import { CHECKLIST_ID, NOW_MS, marked } from "./view-fixtures.test-support.js";
import { renderView } from "./view.test-support.js";

afterEach(() => {
  cleanup();
});

/** Lets the promise of a command settle. */
async function flush(): Promise<void> {
  for (let step = 0; step < 10; step += 1) {
    await Promise.resolve();
  }
}

function typeNote(category: string, text: string): void {
  fireEvent.click(screen.getByRole("button", { name: `Note… ${category}` }));
  fireEvent.input(screen.getByLabelText(`Note: ${category}`), { target: { value: text } });
}

describe("SV-03 category notes", () => {
  it("SV-03 saves the note of a phase, shows it under the heading and clears it with an empty text", async () => {
    const view = renderView();
    fireEvent.click(screen.getByRole("button", { name: "Note… VF – 1. cyklus" }));
    const field = screen.getByLabelText<HTMLTextAreaElement>("Note: VF – 1. cyklus");
    expect(field.getAttribute("maxlength")).toBe("2000");
    const save = screen.getByRole("button", { name: "Save" });
    expect(save.hasAttribute("disabled")).toBe(true);
    fireEvent.input(field, { target: { value: " Adrenaline late " } });
    fireEvent.click(save);
    await flush();
    expect(view.fake.commands.at(-1)).toEqual({
      type: "setCategoryNote",
      categoryId: "vf-first-cycle",
      text: "Adrenaline late",
    });
    view.fake.log({
      seq: 5,
      sessionTimeMs: NOW_MS,
      source: "instructor",
      type: "setCategoryNote",
      payload: { categoryId: "vf-first-cycle", text: "Adrenaline late" },
    });
    expect(screen.getByText("Adrenaline late")).toBeTruthy();
    expect(screen.queryByLabelText("Note: VF – 1. cyklus")).toBeNull();
  });

  it("SV-03 keeps a note for a group of extra tasks too", async () => {
    const view = renderView();
    typeNote("Komunikace", "Roles late");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await flush();
    expect(view.fake.commands.at(-1)).toEqual({
      type: "setCategoryNote",
      categoryId: "communication",
      text: "Roles late",
    });
  });

  it("SV-03 keeps the text of a note the session refused and leaves Cancel to throw it away", async () => {
    const view = renderView();
    view.fake.outcome = { ok: false, error: "invalidPayload" };
    typeNote("VF – 1. cyklus", "Keep");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await flush();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Note: VF – 1. cyklus").value).toBe("Keep");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Note: VF – 1. cyklus")).toBeNull();
    expect(view.memory.categoriesOf(CHECKLIST_ID)).toEqual([]);
  });
});

describe("SV-03 the note drafts", () => {
  it("SV-03 brings the editor back with the same text when the panel is opened again", () => {
    const memory = createNoteDraftMemory();
    const first = renderView({ memory });
    typeNote("VF – 1. cyklus", "Adrenaline late");
    first.unmount();
    cleanup();
    renderView({ memory });
    expect(screen.getByLabelText<HTMLTextAreaElement>("Note: VF – 1. cyklus").value).toBe(
      "Adrenaline late",
    );
    expect(screen.queryByLabelText("Note: Komunikace")).toBeNull();
  });

  it("SV-03 does not apply a draft of another checklist and keeps the editor while entries arrive", () => {
    const memory = createNoteDraftMemory();
    memory.set("other-list", "vf-first-cycle", "Not mine");
    memory.set(CHECKLIST_ID, "komunikace", "x");
    const view = renderView({ memory });
    expect(screen.queryByLabelText("Note: VF – 1. cyklus")).toBeNull();
    typeNote("VF – 1. cyklus", "Mine");
    view.fake.log(marked(1, "start-cpr", "met", 50_000));
    expect(screen.getByLabelText<HTMLTextAreaElement>("Note: VF – 1. cyklus").value).toBe("Mine");
  });
});
