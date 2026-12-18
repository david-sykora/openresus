import { describe, expect, it } from "vitest";

import { TEXT_LOCALES, resolveLocalizedText } from "@openresus/protocol";
import type { LocalizedText, TextLocale } from "@openresus/protocol";

import { findBuiltinScenario } from "./builtin/find-scenario.js";
import { BUILTIN_SCENARIOS } from "./builtin/scenarios.generated.js";
import { scenarioTexts } from "./scenario-texts.test-support.js";

import type { ScenarioDefinition, ScenarioTask } from "./schema.js";

/** The words of one text in each language. */
type Wording = ReadonlyMap<TextLocale, readonly string[]>;

function scenarioOf(id: string): ScenarioDefinition {
  const found = findBuiltinScenario(id);
  if (found === undefined) {
    throw new Error(`no built-in scenario ${id}`);
  }
  return found;
}

function taskOf(id: string, taskId: string): ScenarioTask {
  const task = scenarioOf(id)
    .phases.flatMap((phase) => phase.tasks)
    .find((candidate) => candidate.id === taskId);
  if (task === undefined) {
    throw new Error(`no task ${taskId} in ${id}`);
  }
  return task;
}

function noteOf(id: string, taskId: string): LocalizedText {
  const note = taskOf(id, taskId).note;
  if (note === undefined) {
    throw new Error(`no note on ${id} ${taskId}`);
  }
  return note;
}

function phaseDescriptionOf(id: string, phaseId: string): LocalizedText {
  const phase = scenarioOf(id).phases.find((candidate) => candidate.id === phaseId);
  if (phase === undefined) {
    throw new Error(`no phase ${phaseId} in ${id}`);
  }
  return phase.description;
}

/** The words of `wording` that the text leaves out, as `locale: word`. */
function missing(text: LocalizedText, wording: Wording): readonly string[] {
  return TEXT_LOCALES.flatMap((locale) => {
    const resolved = resolveLocalizedText(text, locale);
    return (wording.get(locale) ?? [])
      .filter((word) => !resolved.includes(word))
      .map((word) => `${locale}: ${word}`);
  });
}

/** What each language writes when a note asks the instructor to tell the team. */
const TELL_THE_TEAM: Wording = new Map([
  ["en", ["tell the team"]],
  ["cs", ["řekněte"]],
  ["uk", ["скажіть команді"]],
]);

describe("the clinical texts of the built-in scenarios", () => {
  it("tachycardia-pulse gives amiodarone after 3 failed synchronised shocks, 300 mg over 10 to 20 minutes", () => {
    const wording: Wording = new Map([
      ["en", ["After 3 failed synchronised shocks", "300 mg IV over 10 to 20 minutes"]],
      [
        "cs",
        ["Po 3 neúspěšných synchronizovaných výbojích", "300 mg intravenózně během 10 až 20 minut"],
      ],
      ["uk", ["Після 3 невдалих синхронізованих розрядів", "300 мг в/в протягом 10–20 хвилин"]],
    ]);

    expect(missing(taskOf("tachycardia-pulse", "amiodarone-option").label, wording)).toEqual([]);
  });

  it("child-trauma splints the femur without a traction splint while a pelvic injury is not excluded", () => {
    const wording: Wording = new Map([
      ["en", ["Vacuum splint", "no traction splint", "pelvic injury"]],
      ["cs", ["Vakuová dlaha", "trakční dlaha ne", "poranění pánve"]],
      ["uk", ["Вакуумна шина", "без тракційної шини", "травму таза"]],
    ]);

    expect(missing(taskOf("child-trauma", "femur-splint").label, wording)).toEqual([]);
  });

  it("traumatic-arrest keeps 80 to 90 mmHg only without a suspected brain injury and asks for 110 mmHg here", () => {
    const wording: Wording = new Map([
      ["en", ["80 to 90 mmHg only without a suspected brain injury", "at least 110 mmHg"]],
      ["cs", ["80 až 90 mmHg jen bez podezření na poranění mozku", "alespoň 110 mmHg"]],
      ["uk", ["80–90 мм рт. ст. лише без підозри на травму мозку", "щонайменше 110 мм рт. ст."]],
    ]);

    expect(missing(taskOf("traumatic-arrest", "permissive-hypotension").label, wording)).toEqual(
      [],
    );
  });

  it("traumatic-arrest names the dose and the window of tranexamic acid", () => {
    const wording: Wording = new Map([
      ["en", ["1 g IV or IO within 3 hours of the injury"]],
      ["cs", ["1 g intravenózně nebo intraoseálně do 3 hodin od úrazu"]],
      ["uk", ["1 г в/в або в/к у межах 3 годин від травми"]],
    ]);

    expect(missing(taskOf("traumatic-arrest", "tranexamic-acid").label, wording)).toEqual([]);
  });

  it("stroke scores the awake patient without speech as GCS 11 (E4 V1 M6)", () => {
    const wording: Wording = new Map([
      ["en", ["GCS 11 (E4 V1 M6)"]],
      ["cs", ["GCS 11 (E4 V1 M6)"]],
      ["uk", ["ШКГ 11 (E4 V1 M6)"]],
    ]);

    expect(missing(phaseDescriptionOf("stroke", "recognition"), wording)).toEqual([]);
  });

  it.each([
    ["hyperkalaemia", "twelve-lead"],
    ["hyperkalaemia", "calcium"],
    ["acute-dyspnoea", "twelve-lead"],
  ])(
    "%s: the note of %s says the trace does not show the change and asks the instructor to tell the team",
    (scenarioId, taskId) => {
      expect(missing(noteOf(scenarioId, taskId), TELL_THE_TEAM)).toEqual([]);
    },
  );

  it("no Czech text calls a rhythm šokovatelný; the glossary word is defibrilovatelný", () => {
    const found = BUILTIN_SCENARIOS.flatMap((scenario) =>
      scenarioTexts(scenario)
        .filter(({ text }) => /šokovateln/iu.test(resolveLocalizedText(text, "cs")))
        .map(({ path }) => `${scenario.id}: ${path}`),
    );

    expect(found).toEqual([]);
  });
});
