import type { DoseUnit, EventDose, TextLocale } from "@openresus/protocol";

/** How one language writes a dose. */
interface DoseWords {
  /** The decimal separator. */
  readonly decimal: string;
  /** The units as the language writes them. */
  readonly units: Readonly<Record<DoseUnit, string>>;
  /** The percent sign after a number: `8.4%` in English, `8,4 %` in Czech. */
  readonly percent: string;
}

const DOSE_WORDS: Readonly<Record<TextLocale, DoseWords>> = {
  en: { decimal: ".", units: { mg: "mg", g: "g", µg: "µg", ml: "ml" }, percent: "%" },
  cs: { decimal: ",", units: { mg: "mg", g: "g", µg: "µg", ml: "ml" }, percent: " %" },
  uk: { decimal: ",", units: { mg: "мг", g: "г", µg: "мкг", ml: "мл" }, percent: " %" },
};

function wordsOf(locale: TextLocale): DoseWords {
  switch (locale) {
    case "en":
      return DOSE_WORDS.en;
    case "cs":
      return DOSE_WORDS.cs;
    case "uk":
      return DOSE_WORDS.uk;
    default: {
      const unexpected: never = locale;
      return unexpected;
    }
  }
}

function numberText(value: number, words: DoseWords): string {
  return String(value).replace(".", words.decimal);
}

/**
 * Writes a catalogue dose in a language: `0.5 mg` and `50 ml 8.4%` in English, `0,5 mg` and
 * `50 ml 8,4 %` in Czech, `0,5 мг` in Ukrainian. The route of the dose is not part of the text.
 *
 * @param dose - The dose.
 * @param locale - The language.
 * @returns The dose as that language writes it.
 */
export function formatDose(dose: EventDose, locale: TextLocale): string {
  const words = wordsOf(locale);
  const amount = `${numberText(dose.amount, words)} ${words.units[dose.unit]}`;
  const { concentrationPercent } = dose;
  return concentrationPercent === undefined
    ? amount
    : `${amount} ${numberText(concentrationPercent, words)}${words.percent}`;
}

/**
 * The dose text a `recordEvent` of a catalogue dose stores: the English form, which
 * {@link localizeDoseText} writes again in the language of every viewer.
 *
 * @param dose - The dose.
 * @returns The stored text, for example `0.5 mg`.
 */
export function doseTextOf(dose: EventDose): string {
  return formatDose(dose, "en");
}

/** The units a stored dose text may name, in any language this module writes. */
const UNIT_BY_TEXT: ReadonlyMap<string, DoseUnit> = new Map<string, DoseUnit>([
  ["mg", "mg"],
  ["g", "g"],
  ["µg", "µg"],
  ["ml", "ml"],
  ["мг", "mg"],
  ["г", "g"],
  ["мкг", "µg"],
  ["мл", "ml"],
]);

/** A number with either decimal separator: digits, at most one separator, digits after it. */
const NUMBER_PATTERN = /^\d{1,5}[.,]?\d{0,3}$/u;

function parseNumber(text: string): number | undefined {
  if (!NUMBER_PATTERN.test(text) || text.endsWith(".") || text.endsWith(",")) {
    return undefined;
  }
  return Number(text.replace(",", "."));
}

/** The strength of a solution after the unit: `8.4%`, `8,4 %` or none. */
function parseStrength(parts: readonly string[]): number | null | undefined {
  if (parts.length === 0) {
    return null;
  }
  const joined = parts.join("");
  if (parts.length > 2 || !joined.endsWith("%")) {
    return undefined;
  }
  return parseNumber(joined.slice(0, -1));
}

/** The languages whose way of writing a dose a stored text is checked against. */
const DOSE_LOCALES: readonly TextLocale[] = ["en", "cs", "uk"];

/**
 * Reads a dose text as a number and a unit, if it is one: `0.5 mg`, `0,5 mg`, `50 ml 8,4 %`.
 * Only a text that {@link formatDose} writes in one of the languages counts, so that `1,000 ml`
 * (a thousands separator) or `0.50 mg` is never read as a different dose.
 *
 * @param text - A stored dose text.
 * @returns The dose, or `undefined` for any other text (a dose typed in words, for example).
 */
export function parseDoseText(text: string): EventDose | undefined {
  const written = text.trim().replaceAll("μ", "µ");
  const [amountText = "", unitText = "", ...rest] = written.split(" ");
  const amount = parseNumber(amountText);
  const unit = UNIT_BY_TEXT.get(unitText);
  const strength = parseStrength(rest);
  if (amount === undefined || amount <= 0 || unit === undefined || strength === undefined) {
    return undefined;
  }
  const dose: EventDose =
    strength === null ? { amount, unit } : { amount, unit, concentrationPercent: strength };
  return DOSE_LOCALES.some((locale) => formatDose(dose, locale) === written) ? dose : undefined;
}

/**
 * Writes a stored dose text in the language of the viewer when it is a number and a unit; any
 * other text (typed by the instructor) stays as it was written.
 *
 * @param text - The stored dose text.
 * @param locale - The language of the viewer.
 * @returns The dose in that language, or the text unchanged.
 */
export function localizeDoseText(text: string, locale: TextLocale): string {
  const dose = parseDoseText(text);
  return dose === undefined ? text : formatDose(dose, locale);
}
