import { createMemo, createRoot } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import { checklistIdOf } from "@openresus/scenario-engine/authoring";

import { importedDefinition } from "../preparation/import.test-support.js";
import {
  findScenarioDefinition,
  isScenarioChecklistId,
  scenarioChecklist,
  scenarioDefinition,
  scenarioPhaseIds,
  setImportedDefinitions,
} from "./scenario-checklist.js";

afterEach(() => {
  setImportedDefinitions([]);
});

describe("the checklist of a scenario", () => {
  it("recognises the id of a compiled checklist and nothing else", () => {
    expect(isScenarioChecklistId("scenario:als-adult:v2")).toBe(true);
    expect(isScenarioChecklistId("als-adult")).toBe(false);
    expect(isScenarioChecklistId("scenario:als-adult")).toBe(false);
    expect(isScenarioChecklistId("scenario:ALS:v1")).toBe(false);
  });

  it("compiles a built-in scenario to the checklist the server selected", () => {
    const checklist = scenarioChecklist("scenario:als-adult:v2");
    expect(checklist?.id).toBe("scenario:als-adult:v2");
    expect(checklist?.items.length).toBeGreaterThan(5);
    expect(checklist?.title.cs).toBe("ALS dospělý");
  });

  it("knows no checklist of an unknown scenario, of another version or of a built-in list", () => {
    expect(scenarioChecklist("scenario:unknown:v1")).toBeUndefined();
    expect(scenarioChecklist("scenario:als-adult:v999")).toBeUndefined();
    expect(scenarioChecklist("als-adult")).toBeUndefined();
  });

  it("SV-01 finds the file of a scenario checklist and the phases that are its first categories", () => {
    expect(scenarioDefinition("scenario:als-adult:v2")?.id).toBe("als-adult");
    expect(scenarioPhaseIds("scenario:als-adult:v2").slice(0, 2)).toEqual([
      "vf-first-cycle",
      "vf-second-cycle",
    ]);
    expect(scenarioPhaseIds("scenario:als-adult:v2")).toHaveLength(9);
  });

  it("SV-01 finds neither for a list that is no scenario, an unknown scenario or another version", () => {
    for (const id of ["als-adult", "scenario:unknown:v1", "scenario:als-adult:v7"]) {
      expect(scenarioDefinition(id)).toBeUndefined();
      expect(scenarioPhaseIds(id)).toEqual([]);
    }
  });

  it("the records of the first version of two scenarios with a second one have no definition in this build, the second version has", () => {
    for (const id of ["acs-stemi", "motorcycle-impalement"]) {
      expect(scenarioDefinition(`scenario:${id}:v1`)).toBeUndefined();
      expect(scenarioPhaseIds(`scenario:${id}:v1`)).toEqual([]);
      expect(scenarioDefinition(`scenario:${id}:v2`)?.id).toBe(id);
      expect(scenarioPhaseIds(`scenario:${id}:v2`).length).toBeGreaterThan(0);
    }
  });
});

describe("SI-68 the lookups find an imported scenario of the training", () => {
  const ID = "import-0a1b2c3d";

  it("SI-68 finds a built-in scenario first and an imported one by its id", () => {
    expect(findScenarioDefinition(ID)).toBeUndefined();
    const definition = importedDefinition(ID);
    setImportedDefinitions([definition]);
    expect(findScenarioDefinition(ID)).toBe(definition);
    expect(findScenarioDefinition("als-adult")?.id).toBe("als-adult");
    expect(findScenarioDefinition("import-ffffffff")).toBeUndefined();
  });

  it("SI-68 finds the definition, the phases and the compiled checklist of the checklist id of an import", () => {
    const definition = importedDefinition(ID);
    setImportedDefinitions([definition]);
    const checklistId = checklistIdOf(definition);
    expect(checklistId).toBe(`scenario:${ID}:v2`);
    expect(isScenarioChecklistId(checklistId)).toBe(true);
    expect(scenarioDefinition(checklistId)).toBe(definition);
    expect(scenarioPhaseIds(checklistId)).toEqual(definition.phases.map((phase) => phase.id));
    expect(scenarioChecklist(checklistId)?.id).toBe(checklistId);
  });

  it("SI-68 knows an import of another version of the file as little as a built-in one", () => {
    setImportedDefinitions([importedDefinition(ID)]);
    expect(scenarioDefinition(`scenario:${ID}:v7`)).toBeUndefined();
    expect(scenarioChecklist(`scenario:${ID}:v7`)).toBeUndefined();
  });

  it("SI-68 forgets the imports when the list is replaced, and a view that asked earlier follows", () => {
    createRoot((dispose) => {
      const seen: (string | undefined)[] = [];
      const asked = createMemo(() => scenarioDefinition(`scenario:${ID}:v2`)?.id);
      seen.push(asked());
      setImportedDefinitions([importedDefinition(ID)]);
      seen.push(asked());
      setImportedDefinitions([]);
      seen.push(asked());
      expect(seen).toEqual([undefined, ID, undefined]);
      dispose();
    });
  });
});
