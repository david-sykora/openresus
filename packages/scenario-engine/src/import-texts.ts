import { TEXT_LOCALES } from "@openresus/protocol";
import type { TextLocale } from "@openresus/protocol";

import { issue } from "./issues.js";

import type { ScenarioIssue } from "./issues.js";

/** Where the texts of a scenario file are: the keys of texts, of nested maps and of lists of maps. */
interface TextShape {
  readonly texts: ReadonlySet<string>;
  readonly objects: ReadonlyMap<string, TextShape>;
  readonly lists: ReadonlyMap<string, TextShape>;
}

/** The nested parts of a {@link TextShape} as they are written down. */
interface NestedShapes {
  readonly objects?: Readonly<Record<string, TextShape>>;
  readonly lists?: Readonly<Record<string, TextShape>>;
}

function shapeOf(texts: readonly string[], nested: NestedShapes = {}): TextShape {
  return {
    texts: new Set(texts),
    objects: new Map(Object.entries(nested.objects ?? {})),
    lists: new Map(Object.entries(nested.lists ?? {})),
  };
}

const TASK_SHAPE = shapeOf(["label", "note"]);

/** Every position of a `LocalizedText` in `ScenarioFileSchema`; a test over the built-in scenarios keeps it complete. */
const SCENARIO_TEXT_SHAPE = shapeOf(["title", "summary", "briefing", "clock"], {
  objects: { patient: shapeOf(["history"]) },
  lists: {
    phases: shapeOf(["title", "description"], {
      lists: {
        tasks: TASK_SHAPE,
        transitions: shapeOf(["label"]),
        findings: shapeOf(["label", "value"]),
      },
    }),
    extraTasks: shapeOf(["title"], { lists: { tasks: TASK_SHAPE } }),
  },
});

/** A value that is a map (not a list, not `null`). */
function isMap(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The languages a text has: those with a non-empty string, in `TEXT_LOCALES` order. */
function languagesOf(text: Readonly<Record<string, unknown>>): readonly TextLocale[] {
  return TEXT_LOCALES.filter((locale) => {
    const value: unknown = Reflect.get(text, locale);
    return typeof value === "string" && value.length > 0;
  });
}

/** What the walk over a file collects. */
interface Collected {
  readonly languages: Set<TextLocale>;
  readonly withoutLanguage: string[];
}

/**
 * The English text of a text without one: the Czech one, else the Ukrainian one.
 * A text that already has an `en` key is left alone, whatever it holds (the validator judges it).
 */
function withEnglish(
  text: Readonly<Record<string, unknown>>,
  languages: readonly TextLocale[],
): Readonly<Record<string, unknown>> {
  if (Object.hasOwn(text, "en")) {
    return text;
  }
  const source = languages.find((locale) => locale !== "en");
  return source === undefined ? text : { en: Reflect.get(text, source), ...text };
}

function normalizeText(value: unknown, path: readonly string[], collected: Collected): unknown {
  if (!isMap(value)) {
    return value;
  }
  const languages = languagesOf(value);
  if (languages.length === 0) {
    collected.withoutLanguage.push(path.join("."));
    return value;
  }
  for (const locale of languages) {
    collected.languages.add(locale);
  }
  return withEnglish(value, languages);
}

function normalizeMap(
  node: Readonly<Record<string, unknown>>,
  shape: TextShape,
  path: readonly string[],
  collected: Collected,
): Readonly<Record<string, unknown>> {
  return Object.fromEntries(
    Object.entries(node).map(([key, child]): [string, unknown] => {
      const here = [...path, key];
      const objectShape = shape.objects.get(key);
      const listShape = shape.lists.get(key);
      if (shape.texts.has(key)) {
        return [key, normalizeText(child, here, collected)];
      }
      if (objectShape !== undefined && isMap(child)) {
        return [key, normalizeMap(child, objectShape, here, collected)];
      }
      if (listShape !== undefined && Array.isArray(child)) {
        const items: readonly unknown[] = child;
        return [
          key,
          items.map((item, index): unknown =>
            isMap(item) ? normalizeMap(item, listShape, [...here, String(index)], collected) : item,
          ),
        ];
      }
      return [key, child];
    }),
  );
}

/** A scenario file with every text given in English, and what was found while doing so. */
export interface NormalizedImport {
  /** The file with an `en` in every text that has some language; anything that is not a map is returned as it is. */
  readonly value: unknown;
  /** The languages that occur in the file before the normalisation, in `TEXT_LOCALES` order. */
  readonly languages: readonly TextLocale[];
  /** One `schema` problem for every text that has no language at all, at the path of the text. */
  readonly textProblems: readonly ScenarioIssue[];
}

/**
 * Gives every text of a scenario file an English text (SI-03): a text without `en` gets
 * the Czech text, else the Ukrainian one. A text that has no language at all is reported as a
 * `schema` problem at its path. Pure; the input is not changed.
 *
 * @param input - The parsed file, not yet trusted.
 * @returns The file with the English texts, the languages that occur and the problems of the texts.
 */
export function normalizeImportedTexts(input: unknown): NormalizedImport {
  const collected: Collected = { languages: new Set<TextLocale>(), withoutLanguage: [] };
  const value = isMap(input) ? normalizeMap(input, SCENARIO_TEXT_SHAPE, [], collected) : input;
  return {
    value,
    languages: TEXT_LOCALES.filter((locale) => collected.languages.has(locale)),
    textProblems: collected.withoutLanguage.map((path) =>
      issue("schema", path.split("."), { zodCode: "custom" }),
    ),
  };
}
