import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { Translator } from "@openresus/i18n";
import { resolveLocalizedText } from "@openresus/protocol";
import type { ScenarioProgress, TextLocale } from "@openresus/protocol";
import type { ScenarioDefinition, ScenarioPhase } from "@openresus/scenario-engine/authoring";

import { scenarioDefinition } from "../checklist/scenario-checklist.js";
import { MAX_CARD_VITALS, phaseCardsOf, phaseSettingOf } from "./phase-cards-model.js";
import { progressOf } from "./scenario.test-support.js";

import type { PhaseCardModel } from "./phase-cards-model.js";

function translator(locale: TextLocale): Translator {
  return createTranslator({ locale, catalogues });
}

/** The built-in scenarios of version 2. */
const SECOND_VERSIONS: ReadonlySet<string> = new Set([
  "acs-stemi",
  "als-adult",
  "als-child",
  "bradycardia-pacing",
  "hypothermic-arrest",
  "motorcycle-impalement",
]);

function versionOf(id: string): number {
  return SECOND_VERSIONS.has(id) ? 2 : 1;
}

function definitionOf(id: string): ScenarioDefinition {
  const definition = scenarioDefinition(`scenario:${id}:v${String(versionOf(id))}`);
  if (definition === undefined) {
    throw new Error(`the scenario ${id} is missing`);
  }
  return definition;
}

/** A view of a built-in scenario whose phase `current` (0-based) is the current one. */
function viewOf(
  definition: ScenarioDefinition,
  current: number,
  overrides: Readonly<Record<string, unknown>> = {},
  locale: TextLocale = "cs",
): ScenarioProgress {
  const base = progressOf();
  const phases = definition.phases.map((phase, index) => ({
    id: phase.id,
    title: resolveLocalizedText(phase.title, locale),
    index,
    state: index < current ? "past" : index === current ? "current" : "future",
    deterioration: phase.deterioration ?? false,
    taskCount: phase.tasks.length,
    metCount: 0,
  }));
  const phase = definition.phases.at(current);
  return progressOf({
    ...overrides,
    scenarioId: definition.id,
    phases,
    current: {
      ...base.current,
      id: phase?.id,
      title: phases.at(current)?.title,
      deterioration: phase?.deterioration ?? false,
    },
  });
}

/** The first phase of a scenario with the vitals of another patient. */
function phaseWith(
  definition: ScenarioDefinition,
  vitals: NonNullable<ScenarioPhase["patient"]["vitals"]>,
): ScenarioPhase {
  const base = definition.phases[0];
  if (base === undefined) {
    throw new Error("the scenario has no phase");
  }
  return { ...base, patient: { rhythmId: base.patient.rhythmId, vitals } };
}

function cardsOf(
  view: ScenarioProgress,
  definition: ScenarioDefinition | undefined,
  locale: TextLocale = "cs",
): readonly PhaseCardModel[] {
  return phaseCardsOf({ t: translator(locale).t, locale, view, definition });
}

describe("MX-12 line 1, line 2 and the tag of a card", () => {
  const als = definitionOf("als-adult");

  it("MX-12 writes the heading '<n> · <title>' and '✓ · <title>' for a past phase", () => {
    const cards = cardsOf(viewOf(als, 5), als);
    expect(cards.map((card) => card.heading)).toEqual([
      "✓ · VF – 1. cyklus",
      "✓ · VF – 2. cyklus",
      "✓ · VF po 2. výboji",
      "✓ · VF po 3. výboji",
      "✓ · Refrakterní VF",
      "6 · ROSC",
      "7 · Po ROSC",
      "8 · Předání",
      "9 · Asystolie",
    ]);
  });

  it("MX-12 names the rhythm and up to two vitals of the phase on line 2", () => {
    const cards = cardsOf(viewOf(als, 5), als);
    expect(cards[5]?.sets).toBe("Sinusový rytmus · TF 100 · TK 90/60");
    expect(cards[0]?.sets).toBe("Fibrilace komor (hrubá)");
    expect(cards[5]?.sets?.split(" · ")).toHaveLength(1 + MAX_CARD_VITALS);
  });

  it("MX-12 takes the first transition of the file that leads into the phase and is not the instructor's for the tag", () => {
    const cards = cardsOf(viewOf(als, 0), als);
    expect(cards[0]?.tag).toBeUndefined();
    expect(cards[1]?.tag).toEqual({
      label: "První výboj",
      auto: true,
      text: "AUTO První výboj",
    });
    expect(cards[3]?.tag?.label).toBe(cards[3]?.tag?.text.replace("AUTO ", ""));
  });

  it("MX-12 says the label without the word AUTO in the mode ask", () => {
    const cards = cardsOf(viewOf(als, 0, { mode: "ask" }), als);
    expect(cards[1]?.tag).toEqual({ label: "První výboj", auto: false, text: "První výboj" });
  });

  it("MX-12 writes the English and the Ukrainian texts with the language of the scenario file", () => {
    const english = cardsOf(viewOf(als, 0, {}, "en"), als, "en");
    expect(english[1]?.tag?.text).toBe("AUTO First shock");
    expect(english[5]?.sets).toBe("Sinus rhythm · HR 100 · NIBP 90/60");
    const ukrainian = cardsOf(viewOf(als, 0, {}, "uk"), als, "uk");
    expect(ukrainian[1]?.tag?.text).toBe("АВТО Перший розряд");
    expect(ukrainian[5]?.sets).toContain("ЧСС 100 · АТ 90/60");
  });

  it("MX-12 shows only the title of a phase when the scenario file is unknown", () => {
    const cards = cardsOf(progressOf(), undefined);
    expect(cards.map((card) => [card.sets, card.tag])).toEqual([
      [undefined, undefined],
      [undefined, undefined],
      [undefined, undefined],
      [undefined, undefined],
    ]);
    expect(cards[1]?.heading).toBe("2 · VF – 2. cyklus");
    expect(cards[1]?.accessibleName).toBe("2. VF – 2. cyklus");
  });

  it("MX-12 names a rate and a pressure of another scenario, skipping the vitals the phase does not set", () => {
    const acs = definitionOf("acs-stemi");
    const cards = cardsOf(viewOf(acs, 0), acs);
    expect(cards[0]?.sets).toBe("Sinusový rytmus · TF 92 · TK 150/90");
  });

  it("MX-12 uses the first listed vitals when more than two are set and the pressure without a diastolic value", () => {
    const phase = phaseWith(als, { systolic: 80, spo2: 91, etco2: 30, rr: 12 });
    const { t } = translator("en");
    expect(phaseSettingOf(t, phase)).toBe("Ventricular fibrillation (coarse) · NIBP 80 · SpO2 91");
  });

  it("MX-12 falls back to the other vitals when the heart rate and the pressure are missing", () => {
    const phase = phaseWith(als, { etco2: 30, rr: 12, temperatureC: 36.8 });
    const { t } = translator("en");
    expect(phaseSettingOf(t, phase)).toBe("Ventricular fibrillation (coarse) · EtCO2 30 · RR 12");
  });
});

describe("MX-13 the states of a card", () => {
  const als = definitionOf("als-adult");

  it("MX-13 marks past, current and future phases and keeps their order", () => {
    const cards = cardsOf(viewOf(als, 2), als);
    expect(cards.map((card) => card.state)).toEqual([
      "past",
      "past",
      "current",
      "future",
      "future",
      "future",
      "future",
      "future",
      "future",
    ]);
    expect(cards.map((card) => card.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("MX-13 puts the word 'deterioration' on a deterioration phase and nowhere else", () => {
    const cards = cardsOf(viewOf(als, 0), als);
    expect(cards.filter((card) => card.flag !== undefined).map((card) => card.title)).toEqual([
      "Asystolie",
    ]);
    expect(cards[8]?.flag).toBe("zhoršení");
    expect(cards[8]?.deterioration).toBe(true);
    expect(cards[8]?.accessibleName).toContain("zhoršení");
  });

  it("MX-13 names the state of a past phase for a screen reader", () => {
    const cards = cardsOf(viewOf(als, 1), als);
    expect(cards[0]?.accessibleName).toBe("1. VF – 1. cyklus, prošlá, Fibrilace komor (hrubá)");
    expect(cards[1]?.accessibleName).toBe(
      "2. VF – 2. cyklus, Fibrilace komor (hrubá), AUTO První výboj",
    );
  });
});
