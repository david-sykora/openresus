import { describe, expect, it } from "vitest";

import { ChecklistSchema } from "@openresus/protocol";

import { ABCDE_TEST_CHECKLIST } from "./abcde-test-checklist.test-support.js";
import { categoriesOf } from "./checklist-categories.js";
import { scenarioChecklist } from "./scenario-checklist.js";

const LABEL = { en: "Criterion" };

describe("categoriesOf", () => {
  it("gives the categories with their labels and the criteria in checklist order", () => {
    const categories = categoriesOf(ABCDE_TEST_CHECKLIST, "en");

    expect(categories.map((category) => `${category.letter} ${category.name}`)).toEqual([
      "A Airway",
      "B Breathing",
      "C Circulation",
      "D Disability",
      "E Exposure",
    ]);
    expect(categories.map((category) => category.criteria.length)).toEqual([3, 3, 6, 3, 2]);
    expect(categories[2]?.criteria.map((criterion) => criterion.id)).toEqual([
      "pulse-check",
      "cpr-started",
      "defibrillation",
      "vascular-access",
      "adrenaline",
      "amiodarone-300",
    ]);
  });

  it("follows the category list of the checklist, shows the label of every category and skips one without criteria", () => {
    const checklist = ChecklistSchema.parse({
      id: "scenario:custom-list:v1",
      version: 1,
      title: { en: "Custom" },
      categories: [
        { id: "disability", label: { en: "Neurology", cs: "Neurologie" } },
        { id: "team", label: { en: "Team", cs: "Tým" } },
        { id: "empty", label: { en: "Empty" } },
        { id: "scene", label: { en: "Scene", cs: "Místo zásahu" } },
      ],
      items: [
        { id: "roles", category: "team", label: LABEL },
        { id: "pupils", category: "disability", label: LABEL },
        { id: "safe", category: "scene", label: LABEL },
      ],
    });
    const categories = categoriesOf(checklist, "cs");

    expect(categories.map((category) => category.id)).toEqual(["disability", "team", "scene"]);
    expect(categories.map((category) => category.letter)).toEqual(["N", "T", "M"]);
    expect(categories.map((category) => category.name)).toEqual([
      "Neurologie",
      "Tým",
      "Místo zásahu",
    ]);
    expect(categoriesOf(checklist, "en").map((category) => category.name)).toEqual([
      "Neurology",
      "Team",
      "Scene",
    ]);
  });

  it("SV-01 gives the cards of a scenario the number of their phase and the initial of an extra group", () => {
    const checklist = scenarioChecklist("scenario:als-adult:v2");
    if (checklist === undefined) {
      throw new Error("No scenario checklist");
    }
    const categories = categoriesOf(checklist, "cs");

    expect(categories.slice(0, 3).map((category) => `${category.letter} ${category.name}`)).toEqual(
      ["1 VF – 1. cyklus", "2 VF – 2. cyklus", "3 VF po 2. výboji"],
    );
    expect(categories.at(-1)?.letter).toBe("O");
    expect(categories.at(-2)?.letter).toBe("K");
  });

  it("names the cards of a scenario and their initials in the language of the viewer", () => {
    const checklist = scenarioChecklist("scenario:als-adult:v2");
    if (checklist === undefined) {
      throw new Error("No scenario checklist");
    }
    const categories = categoriesOf(checklist, "en");

    expect(categories.slice(0, 3).map((category) => `${category.letter} ${category.name}`)).toEqual(
      ["1 VF – cycle 1", "2 VF – cycle 2", "3 VF after the 2nd shock"],
    );
    expect(categories.at(-1)?.name).toBe("Scene orientation");
    expect(categories.at(-1)?.letter).toBe("S");
    expect(categories.at(-2)?.letter).toBe("C");
  });
});
