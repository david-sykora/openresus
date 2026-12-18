import type { Translator } from "@openresus/i18n";
import { TEXT_LOCALES, resolveLocalizedText } from "@openresus/protocol";
import type { ScenarioImportIssue, TextLocale } from "@openresus/protocol";
import type { ScenarioDefinition } from "@openresus/scenario-engine/authoring";

import { positionsOf } from "./import-problem-text.js";

/** Translates one key. */
type Translate = Translator["t"];

/** The two lines about the languages of an imported file under the preview (SI-64). */
export interface LanguageLines {
  /** "Languages in the file: Czech." */
  readonly languages: string;
  /** "In English and Ukrainian the texts are shown in Czech."; `undefined` when the file has every language of the app. */
  readonly fallback: string | undefined;
}

/** The names of the languages in the three forms the sentences use: nominative, "in" and "as" (SI-64). */
const NAME_KEYS = {
  name: {
    en: "controlPanel.preparation.scenario.import.language.name.en",
    cs: "controlPanel.preparation.scenario.import.language.name.cs",
    uk: "controlPanel.preparation.scenario.import.language.name.uk",
  },
  in: {
    en: "controlPanel.preparation.scenario.import.language.in.en",
    cs: "controlPanel.preparation.scenario.import.language.in.cs",
    uk: "controlPanel.preparation.scenario.import.language.in.uk",
  },
  as: {
    en: "controlPanel.preparation.scenario.import.language.as.en",
    cs: "controlPanel.preparation.scenario.import.language.as.cs",
    uk: "controlPanel.preparation.scenario.import.language.as.uk",
  },
} as const;

/** The name of a language in a grammatical form of the language of the page (SI-64). */
function languageName(t: Translate, form: keyof typeof NAME_KEYS, locale: TextLocale): string {
  const { [form]: keys } = NAME_KEYS;
  const { [locale]: key } = keys;
  return t(key);
}

/** The language that the missing ones show: a missing `en` is filled from `cs`, else `uk`. */
export function fallbackLanguage(languages: readonly TextLocale[]): TextLocale {
  if (languages.includes("en")) {
    return "en";
  }
  return languages.includes("cs") ? "cs" : "uk";
}

/** A list of language names joined by the conjunction of the language of the page. */
function joined(locale: string, names: readonly string[]): string {
  return new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(names);
}

/**
 * The lines "Languages in the file: <languages>." and, when a language of the app is not among
 * them, "In <those languages> the texts are shown in <language of the filled en>." (SI-64).
 *
 * @param translator - The page translator.
 * @param languages - The languages that occur in the file, in `TEXT_LOCALES` order.
 */
export function languageLines(
  translator: Translator,
  languages: readonly TextLocale[],
): LanguageLines {
  const { t } = translator;
  const missing = TEXT_LOCALES.filter((locale) => !languages.includes(locale));
  return {
    languages: t("controlPanel.preparation.scenario.import.languages", {
      languages: joined(
        translator.locale,
        languages.map((locale) => languageName(t, "name", locale)),
      ),
    }),
    fallback:
      missing.length === 0
        ? undefined
        : t("controlPanel.preparation.scenario.import.fallback", {
            languages: joined(
              translator.locale,
              missing.map((locale) => languageName(t, "in", locale)),
            ),
            fallback: languageName(t, "as", fallbackLanguage(languages)),
          }),
  };
}

/** What a warning sentence needs of the file: the title of the phase, in the language of the page. */
function phaseTitle(
  definition: ScenarioDefinition,
  phaseNumber: number,
  locale: TextLocale,
): string {
  const phase = definition.phases[phaseNumber - 1];
  return phase === undefined ? "" : resolveLocalizedText(phase.title, locale);
}

/**
 * One sentence per warning the instructor sees (SI-64): `unreachablePhase`, `shadowedTransition` and
 * `perfusingPhaseWithoutVitals` with the number and the title of the phase;
 * `deteriorationWithoutRecovery` is never shown, and a code or a place the file does not have gives
 * no sentence.
 *
 * @param t - The page translator.
 * @param locale - The language of the page, for the title of the phase.
 * @param definition - The imported scenario.
 * @param warnings - The warnings of the import.
 */
export function warningSentences(
  t: Translate,
  locale: TextLocale,
  definition: ScenarioDefinition,
  warnings: readonly ScenarioImportIssue[],
): readonly string[] {
  return warnings.flatMap((warning): readonly string[] => {
    const { phase, transition } = positionsOf(warning.path);
    if (phase === undefined) {
      return [];
    }
    const title = phaseTitle(definition, phase, locale);
    if (warning.code === "unreachablePhase") {
      return [
        t("controlPanel.preparation.scenario.import.warnings.unreachablePhase", {
          n: phase,
          title,
        }),
      ];
    }
    if (warning.code === "perfusingPhaseWithoutVitals") {
      return [
        t("controlPanel.preparation.scenario.import.warnings.perfusingPhaseWithoutVitals", {
          n: phase,
          title,
        }),
      ];
    }
    return warning.code === "shadowedTransition" && transition !== undefined
      ? [
          t("controlPanel.preparation.scenario.import.warnings.shadowedTransition", {
            n: phase,
            title,
            m: transition,
          }),
        ]
      : [];
  });
}
