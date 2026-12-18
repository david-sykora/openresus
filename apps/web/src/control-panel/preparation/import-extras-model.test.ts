import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { Translator } from "@openresus/i18n";
import type { ScenarioImportIssue, TextLocale } from "@openresus/protocol";

import { fallbackLanguage, languageLines, warningSentences } from "./import-extras-model.js";
import { importedDefinition } from "./import.test-support.js";

const DEFINITION = importedDefinition("import-0a1b2c3d");

function translator(locale: TextLocale): Translator {
  return createTranslator({ locale, catalogues });
}

/** The lines with the no-break spaces the list format of some languages puts after a conjunction made plain. */
function plain(lines: ReturnType<typeof languageLines>): ReturnType<typeof languageLines> {
  return {
    languages: lines.languages.replaceAll("\u00a0", " "),
    fallback: lines.fallback?.replaceAll("\u00a0", " "),
  };
}

function warning(code: string, path: string): ScenarioImportIssue {
  return { code, path, params: {} };
}

describe("SI-64 the languages of an imported file", () => {
  it("SI-64 fills a missing English from Czech, else from Ukrainian", () => {
    expect(fallbackLanguage(["cs"])).toBe("cs");
    expect(fallbackLanguage(["cs", "uk"])).toBe("cs");
    expect(fallbackLanguage(["uk"])).toBe("uk");
    expect(fallbackLanguage(["en"])).toBe("en");
    expect(fallbackLanguage(["en", "cs"])).toBe("en");
  });

  it("SI-64 says 'Languages in the file: Czech. In English and Ukrainian the texts are shown in Czech.' for a Czech-only file", () => {
    expect(plain(languageLines(translator("cs"), ["cs"]))).toEqual({
      languages: "Jazyky v souboru: čeština.",
      fallback: "V angličtině a ukrajinštině se texty ukážou česky.",
    });
  });

  it("SI-64 names only the missing languages and the language they show", () => {
    expect(plain(languageLines(translator("cs"), ["cs", "uk"])).fallback).toBe(
      "V angličtině se texty ukážou česky.",
    );
    expect(plain(languageLines(translator("cs"), ["en", "uk"])).fallback).toBe(
      "V češtině se texty ukážou anglicky.",
    );
    expect(plain(languageLines(translator("cs"), ["uk"]))).toEqual({
      languages: "Jazyky v souboru: ukrajinština.",
      fallback: "V angličtině a češtině se texty ukážou ukrajinsky.",
    });
  });

  it("SI-64 has no second line when the file has every language of the app", () => {
    expect(plain(languageLines(translator("cs"), ["en", "cs", "uk"]))).toEqual({
      languages: "Jazyky v souboru: angličtina, čeština a ukrajinština.",
      fallback: undefined,
    });
  });

  it("SI-64 SI-70 says it in English and in Ukrainian", () => {
    expect(plain(languageLines(translator("en"), ["cs"]))).toEqual({
      languages: "Languages in the file: Czech.",
      fallback: "In English and Ukrainian the texts are shown in Czech.",
    });
    expect(plain(languageLines(translator("uk"), ["en", "cs"]))).toEqual({
      languages: "Мови у файлі: англійська і чеська.",
      fallback: "Тексти українською буде показано англійською.",
    });
  });
});

describe("SI-64 the sentences of the warnings", () => {
  it("SI-64 names the number and the title of the phase of an unreachable phase", () => {
    const [sentence] = warningSentences(translator("cs").t, "cs", DEFINITION, [
      warning("unreachablePhase", "phases.1"),
    ]);
    expect(sentence).toMatch(/^Fáze 2 „.+“ není dosažitelná z první fáze\.$/u);
  });

  it("SI-64 names the phase and the number of the transition of a shadowed transition", () => {
    const [sentence] = warningSentences(translator("en").t, "en", DEFINITION, [
      warning("shadowedTransition", "phases.0.transitions.1"),
    ]);
    expect(sentence).toMatch(
      /^Phase 1 “.+”: transition 2 never applies, it comes after a transition without a condition\.$/u,
    );
  });

  it("SI-64 names the phase with a pulse that does not set all its vitals", () => {
    const [sentence] = warningSentences(translator("en").t, "en", DEFINITION, [
      warning("perfusingPhaseWithoutVitals", "phases.1.patient"),
    ]);
    expect(sentence).toMatch(
      /^Phase 2 “.+” has a pulse but does not set all its vitals: for the missing ones the monitor shows the values of a healthy adult\.$/u,
    );
  });

  it("SI-64 gives no sentence for deteriorationWithoutRecovery, an unknown code or a place the file does not have", () => {
    expect(
      warningSentences(translator("en").t, "en", DEFINITION, [
        warning("deteriorationWithoutRecovery", "phases.2"),
        warning("somethingNew", "phases.1"),
        warning("unreachablePhase", "extraTasks.0"),
        warning("shadowedTransition", "phases.0"),
      ]),
    ).toEqual([]);
  });

  it("SI-64 keeps the order of the warnings and uses an empty title for a phase beyond the file", () => {
    const sentences = warningSentences(translator("en").t, "en", DEFINITION, [
      warning("unreachablePhase", "phases.2"),
      warning("unreachablePhase", "phases.98"),
    ]);
    expect(sentences).toHaveLength(2);
    expect(sentences[0]).toMatch(/^Phase 3 “.+” cannot/u);
    expect(sentences[1]).toBe("Phase 99 “” cannot be reached from the first phase.");
  });
});
