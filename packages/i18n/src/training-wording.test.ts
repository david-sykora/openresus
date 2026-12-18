import { describe, expect, it } from "vitest";

import { catalogues } from "./catalogues.generated.js";

import type { Catalogue, MessageTree } from "./catalogue-types.js";

/** One catalogue value with the locale and the dotted path of its key. */
interface CatalogueText {
  readonly locale: string;
  readonly path: string;
  readonly text: string;
}

/** A value that may keep an old word, with the reason (TW-01). */
interface AllowedText {
  readonly locale: string;
  readonly path: string;
  readonly reason: string;
}

/** A value that still says the old word, for the failure message. */
interface WordingFinding {
  readonly locale: string;
  readonly path: string;
  readonly text: string;
}

/** The catalogue of one locale. */
interface LocaleCatalogue {
  readonly locale: string;
  readonly tree: Catalogue;
}

/**
 * The old words per locale: a stem each, case-insensitive. Czech "relace"
 * and the older "sezení", English "session", Ukrainian "сесія" and "сеанс".
 */
const OLD_WORDS: ReadonlyMap<string, RegExp> = new Map([
  ["cs", /relac|sezen/iu],
  ["en", /session/iu],
  ["uk", /сесі|сеанс/iu],
]);

/**
 * Values that keep an old word on purpose. There is none: the clinical "dialysis sessions" live in
 * the scenario files, not in a catalogue. Add an entry with its reason when a catalogue needs one.
 */
const ALLOWED: readonly AllowedText[] = [];

/** A placeholder `{name}` is a key of the code (`{sessionId}`), not text that the user reads. */
const PLACEHOLDER = /\{[A-Za-z][A-Za-z0-9]*\}/gu;

function flatten(locale: string, tree: MessageTree, prefix: string): CatalogueText[] {
  const out: CatalogueText[] = [];
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    if (typeof value === "string") {
      out.push({ locale, path, text: value });
    } else {
      out.push(...flatten(locale, value, path));
    }
  }
  return out;
}

function isAllowed(entry: CatalogueText, allowed: readonly AllowedText[]): boolean {
  return allowed.some(
    (item) => item.locale === entry.locale && item.path === entry.path && item.reason !== "",
  );
}

/** Every value of the catalogues that says an old word and is not on the allow list. */
function findOldWording(
  all: readonly LocaleCatalogue[],
  allowed: readonly AllowedText[],
): WordingFinding[] {
  const findings: WordingFinding[] = [];
  for (const { locale, tree } of all) {
    const pattern = OLD_WORDS.get(locale);
    if (pattern === undefined) {
      continue;
    }
    for (const entry of flatten(locale, tree, "")) {
      if (pattern.test(entry.text.replace(PLACEHOLDER, "")) && !isAllowed(entry, allowed)) {
        findings.push({ locale, path: entry.path, text: entry.text });
      }
    }
  }
  return findings;
}

function shippedCatalogues(): LocaleCatalogue[] {
  return Object.entries(catalogues).map(([locale, tree]) => ({ locale, tree }));
}

describe("TW-01 the catalogues say training, not session", () => {
  it("TW-01 finds no value in any catalogue that says the old word", () => {
    const shipped = shippedCatalogues();
    expect(shipped.map((entry) => entry.locale).sort()).toEqual(["cs", "en", "uk"]);
    expect(findOldWording(shipped, ALLOWED)).toEqual([]);
  });

  it("TW-01 gives every allow list entry a reason and a key that exists", () => {
    const paths = new Set(
      shippedCatalogues().flatMap(({ locale, tree }) =>
        flatten(locale, tree, "").map((entry) => `${entry.locale}:${entry.path}`),
      ),
    );
    for (const item of ALLOWED) {
      expect(item.reason.length).toBeGreaterThan(0);
      expect(paths.has(`${item.locale}:${item.path}`)).toBe(true);
    }
  });

  it.each([
    ["cs", "Nová relace"],
    ["cs", "Ukončit sezení"],
    ["en", "End the Session?"],
    ["uk", "Нова сесія"],
    ["uk", "Тренувальний сеанс"],
  ])("TW-01 fails for a planted old word in %s (%s)", (locale, text) => {
    const planted: LocaleCatalogue = { locale, tree: { group: { label: text } } };
    expect(findOldWording([planted], [])).toEqual([{ locale, path: "group.label", text }]);
  });

  it("TW-01 does not read a placeholder name as text", () => {
    const planted: LocaleCatalogue = {
      locale: "en",
      tree: { group: { label: "Training {sessionId}" } },
    };
    expect(findOldWording([planted], [])).toEqual([]);
  });

  it("TW-01 accepts an old word only for an allow list entry with a reason", () => {
    const planted: LocaleCatalogue = {
      locale: "en",
      tree: { clinical: { dialysis: "Two dialysis sessions missed" } },
    };
    const entry: AllowedText = {
      locale: "en",
      path: "clinical.dialysis",
      reason: "a clinical term, not the app concept",
    };
    expect(findOldWording([planted], [entry])).toEqual([]);
    expect(findOldWording([planted], [{ ...entry, reason: "" }])).toHaveLength(1);
    expect(findOldWording([planted], [{ ...entry, locale: "cs" }])).toHaveLength(1);
  });
});
