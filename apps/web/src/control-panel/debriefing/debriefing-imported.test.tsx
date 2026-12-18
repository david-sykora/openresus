import { cleanup, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { checklistIdOf } from "@openresus/scenario-engine/authoring";

import { setImportedDefinitions } from "../checklist/scenario-checklist.js";
import { createFakeImports } from "../client/fake-instructor-client.test-support.js";
import { importedDefinition, importedEntry } from "../preparation/import.test-support.js";
import { CHECKLIST_ID } from "../scenario/view-fixtures.test-support.js";
import { renderDebriefing } from "./debriefing.test-support.js";

afterEach(() => {
  cleanup();
  setImportedDefinitions([]);
});

const ID = "import-0a1b2c3d";

/** The Debriefing of a run of the scenario imported from `my-case.yaml`. */
function importedRun(locale: "en" | "cs" = "en"): void {
  const entry = importedEntry(ID);
  setImportedDefinitions([entry.definition]);
  renderDebriefing({
    checklistId: checklistIdOf(entry.definition),
    imports: createFakeImports([entry]),
    locale,
  });
}

describe("SI-69 the debriefing marks an imported scenario", () => {
  it("SI-69 shows 'from a file · <file name>' as muted text under the heading of the checklist", () => {
    importedRun();
    const mark = screen.getByText("from a file · my-case.yaml");
    expect(mark.tagName).toBe("P");
    expect(mark.previousElementSibling?.tagName).toBe("H3");
  });

  it("SI-69 says in Czech that the scenario came from a file, with the file name", () => {
    importedRun("cs");
    expect(screen.getByText("ze souboru · my-case.yaml")).toBeTruthy();
  });

  it("SI-69 shows nothing new for a run of a built-in scenario or of none", () => {
    renderDebriefing({
      checklistId: CHECKLIST_ID,
      imports: createFakeImports([importedEntry(ID)]),
    });
    expect(screen.queryByText(/from a file/u)).toBeNull();
    cleanup();
    renderDebriefing({ imports: createFakeImports([importedEntry(ID)]) });
    expect(screen.queryByText(/from a file/u)).toBeNull();
  });

  it("SI-68 the summary of the imported scenario is built from its definition like a built-in one", () => {
    importedRun();
    expect(screen.getByText(/^met 0\/\d+ · late 0$/u)).toBeTruthy();
    expect(importedDefinition(ID).phases.length).toBeGreaterThan(1);
  });

  it("SI-69 shows no mark when the import is not known to the client (the list was not read yet)", () => {
    const entry = importedEntry(ID);
    setImportedDefinitions([entry.definition]);
    renderDebriefing({
      checklistId: checklistIdOf(entry.definition),
      imports: createFakeImports([]),
    });
    expect(screen.queryByText(/from a file/u)).toBeNull();
  });
});
