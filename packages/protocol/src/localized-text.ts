import { z } from "zod";

/** Longest text of a {@link LocalizedTextSchema} in one language, in characters. */
export const MAX_LOCALIZED_TEXT_LENGTH = 200;

/**
 * The languages a {@link LocalizedText} can hold, English first. English is the primary language of
 * every text; a new language is one entry here and one optional key of {@link LocalizedTextSchema}.
 */
export const TEXT_LOCALES = ["en", "cs", "uk"] as const;

/** A language a {@link LocalizedText} is resolved to. */
export type TextLocale = (typeof TEXT_LOCALES)[number];

/** A language of {@link TEXT_LOCALES}; anything else is refused. */
export const TextLocaleSchema = z.enum(TEXT_LOCALES);

/**
 * A short text in the languages the product knows: English is always there, every other language
 * is optional and falls back to English (ADR 0022). Used for the labels of a generalised checklist
 * and for the texts of a scenario file.
 */
export const LocalizedTextSchema = z.strictObject({
  /** The English text, 1 to 200 characters; the primary text and the fallback of every language. */
  en: z.string().min(1).max(MAX_LOCALIZED_TEXT_LENGTH),
  /** The Czech text, 1 to 200 characters; the English text is shown when absent. */
  cs: z.string().min(1).max(MAX_LOCALIZED_TEXT_LENGTH).optional(),
  /** The Ukrainian text, 1 to 200 characters; the English text (not the Czech one) is shown when absent. */
  uk: z.string().min(1).max(MAX_LOCALIZED_TEXT_LENGTH).optional(),
});

/** A text in English with the optional translations. */
export type LocalizedText = z.infer<typeof LocalizedTextSchema>;

/** A text that has every language of {@link TEXT_LOCALES}, as the built-in scenarios and the engine's words do. */
export type CompleteLocalizedText = Readonly<Record<TextLocale, string>>;

/**
 * Resolves a localized text to one language.
 *
 * @param text - The text.
 * @param locale - The wanted language.
 * @returns The text in that language, else the English one.
 */
export function resolveLocalizedText(text: LocalizedText, locale: TextLocale): string {
  switch (locale) {
    case "en":
      return text.en;
    case "cs":
      return text.cs ?? text.en;
    case "uk":
      return text.uk ?? text.en;
    default: {
      const unexpected: never = locale;
      return unexpected;
    }
  }
}
