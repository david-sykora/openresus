import { describe, expect, it } from "vitest";

import { TEXT_LOCALES, resolveLocalizedText } from "@openresus/protocol";
import type { TextLocale } from "@openresus/protocol";

import { findBuiltinScenario } from "./builtin/find-scenario.js";
import { BUILTIN_SCENARIOS } from "./builtin/scenarios.generated.js";
import { checklistIdOf } from "./compile-checklist.js";
import { scenarioTexts } from "./scenario-texts.test-support.js";

import type { ScenarioDefinition } from "./schema.js";

/** What each language writes for the place of the 12-lead pattern and of the NIBP failure. */
const ISCHEMIA_PLACE: ReadonlyMap<TextLocale, string> = new Map([
  ["en", "rhythm › Advanced › Myocardial ischemia"],
  ["cs", "rytmus › Pokročilé › Ischemie myokardu"],
  ["uk", "ритм › Додатково › Ішемія міокарда"],
]);

const NIBP_PLACE: ReadonlyMap<TextLocale, string> = new Map([
  ["en", "NIBP channel › Advanced"],
  ["cs", "kanálu TK › Pokročilé"],
  ["uk", "каналі АТ › Додатково"],
]);

/** Words of the removed views and cards that no built-in text may use as a place. */
const REMOVED_PLACES: readonly RegExp[] = [
  /patient view/iu,
  /device card/iu,
  /ischemia card/iu,
  /pohled Pacient/iu,
  /karta Ischemie/iu,
  /kartě přístroje/iu,
  /вигляд Пацієнт/iu,
  /картка Ішемія/iu,
  /картці приладу/iu,
];

function scenarioOf(id: string): ScenarioDefinition {
  const found = findBuiltinScenario(id);
  if (found === undefined) {
    throw new Error(`no built-in scenario ${id}`);
  }
  return found;
}

function noteOf(id: string, taskId: string): ReadonlyMap<TextLocale, string> {
  const task = scenarioOf(id)
    .phases.flatMap((phase) => phase.tasks)
    .find((candidate) => candidate.id === taskId);
  const note = task?.note;
  if (note === undefined) {
    throw new Error(`no note on ${id} ${taskId}`);
  }
  return new Map(TEXT_LOCALES.map((locale) => [locale, resolveLocalizedText(note, locale)]));
}

describe("the instructor notes name the places of the run screen", () => {
  it("the 12-lead note of acs-stemi names rhythm, Advanced and Myocardial ischemia in en, cs and uk", () => {
    const note = noteOf("acs-stemi", "twelve-lead");

    for (const locale of TEXT_LOCALES) {
      expect(note.get(locale)).toContain(ISCHEMIA_PLACE.get(locale));
    }
  });

  it("acs-stemi is at version 2 and its checklist id follows", () => {
    const scenario = scenarioOf("acs-stemi");

    expect(scenario.version).toBe(2);
    expect(checklistIdOf(scenario)).toBe("scenario:acs-stemi:v2");
  });

  it("the NIBP note of motorcycle-impalement names the NIBP channel and its Advanced in en, cs and uk", () => {
    const note = noteOf("motorcycle-impalement", "nibp-failed");

    for (const locale of TEXT_LOCALES) {
      expect(note.get(locale)).toContain(NIBP_PLACE.get(locale));
    }
  });

  it("motorcycle-impalement is at version 2 and its checklist id follows", () => {
    const scenario = scenarioOf("motorcycle-impalement");

    expect(scenario.version).toBe(2);
    expect(checklistIdOf(scenario)).toBe("scenario:motorcycle-impalement:v2");
  });

  it("SC-OQ-51 the paced phases of bradycardia-pacing show the recovered pressure only while pacing captures", () => {
    const paced = scenarioOf("bradycardia-pacing").phases.filter(
      (phase) => phase.patient.pacedVitals !== undefined,
    );

    expect(paced.map((phase) => phase.id)).toEqual(["pacing-capture", "stabilised", "handover"]);
    expect(paced.map((phase) => phase.patient.pacedVitals)).toEqual([
      { systolic: 104, diastolic: 62, spo2: 96 },
      { systolic: 112, diastolic: 68, spo2: 97 },
      { systolic: 118, diastolic: 70, spo2: 97 },
    ]);
    for (const phase of paced) {
      expect(phase.patient.vitals).toMatchObject({ systolic: 72, diastolic: 40, spo2: 93 });
    }
  });

  it("no text of any built-in scenario names a removed view or card as a place", () => {
    const found = BUILTIN_SCENARIOS.flatMap((scenario) =>
      scenarioTexts(scenario).flatMap(({ path, text }) =>
        TEXT_LOCALES.flatMap((locale) => {
          const resolved = resolveLocalizedText(text, locale);
          return REMOVED_PLACES.some((pattern) => pattern.test(resolved))
            ? [`${scenario.id}: ${path} (${locale})`]
            : [];
        }),
      ),
    );

    expect(found).toEqual([]);
  });

  it("only the scenarios with changed phases, tasks, transitions or notes left version 1", () => {
    const changed = BUILTIN_SCENARIOS.filter((scenario) => scenario.version !== 1).map(
      (scenario) => scenario.id,
    );

    expect(changed).toEqual([
      "acs-stemi",
      "acute-dyspnoea",
      "als-adult",
      "als-child",
      "arrest-pregnancy",
      "bradycardia-pacing",
      "head-injury",
      "hypothermic-arrest",
      "motorcycle-impalement",
      "poisoning",
      "post-rosc-adult",
      "post-rosc-child",
      "seizure-hypoglycaemia",
      "sepsis",
      "sick-child-abcde",
      "stroke",
      "tachycardia-pulse",
    ]);
  });
});
