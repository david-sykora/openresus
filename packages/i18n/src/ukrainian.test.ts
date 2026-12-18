import { describe, expect, it } from "vitest";

import { catalogues } from "./catalogues.generated.js";
import { extractPlaceholders } from "./syntax/index.js";
import { createTranslator } from "./translator.js";

import type { Catalogue, MessageTree } from "./catalogue-types.js";

/** One text of a catalogue with the dotted path of its key. */
interface FlatText {
  readonly path: string;
  readonly text: string;
}

const PLURAL_KEYS = ["zero", "one", "two", "few", "many", "other"];
const UK_PLURAL_CATEGORIES = ["few", "many", "one", "other"];
const FORBIDDEN_LETTERS = /[ыэъёЫЭЪЁ]/u;
const BAD_APOSTROPHE = /[Ѐ-ӿ]['ʼ][Ѐ-ӿ]/u;
const MIXED_WORD = /(?=[\p{L}]*[A-Za-z])(?=[\p{L}]*[Ѐ-ӿ])[\p{L}]+/u;

function isPlural(tree: MessageTree): boolean {
  const keys = Object.keys(tree);
  return keys.includes("other") && keys.every((key) => PLURAL_KEYS.includes(key));
}

function flatten(tree: MessageTree, prefix: string): FlatText[] {
  const out: FlatText[] = [];
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    if (typeof value === "string") {
      out.push({ path, text: value });
    } else {
      out.push(...flatten(value, path));
    }
  }
  return out;
}

function catalogueOf(locale: string): Catalogue {
  const entry = Object.entries(catalogues).find(([tag]) => tag === locale);
  if (entry === undefined) {
    throw new Error(`no catalogue for ${locale}`);
  }
  return entry[1];
}

function textsOf(locale: string): Map<string, string> {
  return new Map(flatten(catalogueOf(locale), "").map((entry) => [entry.path, entry.text]));
}

function pluralNodes(tree: MessageTree, prefix: string): Map<string, MessageTree> {
  const out = new Map<string, MessageTree>();
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === "string") {
      continue;
    }
    const path = prefix === "" ? key : `${prefix}.${key}`;
    if (isPlural(value)) {
      out.set(path, value);
    } else {
      for (const [inner, node] of pluralNodes(value, path)) {
        out.set(inner, node);
      }
    }
  }
  return out;
}

/** The problems of a Ukrainian text, empty when it is fine. */
function typographyProblems(text: string): string[] {
  const problems: string[] = [];
  if (FORBIDDEN_LETTERS.test(text)) {
    problems.push("forbidden letter");
  }
  if (BAD_APOSTROPHE.test(text)) {
    problems.push("apostrophe between Cyrillic letters is not U+2019");
  }
  if (MIXED_WORD.test(text)) {
    problems.push("word mixes Cyrillic and Latin letters");
  }
  return problems;
}

describe("Ukrainian catalogue", () => {
  const en = textsOf("en");
  const cs = textsOf("cs");
  const uk = textsOf("uk");

  it("has every key of English with the same placeholders", () => {
    const plain = [...en.keys()].filter((key) => !/\.(zero|one|two|few|many|other)$/u.test(key));
    for (const key of plain) {
      const text = uk.get(key);
      expect(text, key).toBeDefined();
      expect(extractPlaceholders(text ?? ""), key).toEqual(extractPlaceholders(en.get(key) ?? ""));
    }
  });

  it("gives every plural message exactly the categories Intl.PluralRules requires", () => {
    const required = [...new Intl.PluralRules("uk").resolvedOptions().pluralCategories].sort();
    expect(required).toEqual(UK_PLURAL_CATEGORIES);
    const enPlurals = pluralNodes(catalogueOf("en"), "");
    const ukPlurals = pluralNodes(catalogueOf("uk"), "");
    expect([...ukPlurals.keys()]).toEqual([...enPlurals.keys()]);
    for (const [path, node] of ukPlurals) {
      expect(Object.keys(node).sort(), path).toEqual(UK_PLURAL_CATEGORIES);
    }
  });

  it("translates every text whose Czech text is translated", () => {
    const kept: string[] = [];
    for (const [key, text] of uk) {
      const english = en.get(key);
      const czech = cs.get(key);
      if (english === undefined || czech === undefined || text !== english) {
        continue;
      }
      if (/[A-Za-z]{4,}/u.test(english) && czech !== english) {
        kept.push(key);
      }
    }
    expect(kept).toEqual([]);
  });

  it("has no forbidden letter, no wrong apostrophe and no mixed word in any text", () => {
    const failures: string[] = [];
    for (const [key, text] of uk) {
      for (const problem of typographyProblems(text)) {
        failures.push(`${key}: ${problem}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("detects the forbidden forms", () => {
    expect(typographyProblems("об'єм")).toHaveLength(1);
    expect(typographyProblems("об’єм")).toEqual([]);
    expect(typographyProblems("ёж")).toHaveLength(1);
    expect(typographyProblems("pазом")).toHaveLength(1);
    expect(typographyProblems("SpO2 і ЕКГ")).toEqual([]);
  });

  it("keeps the line feeds and the placeholders of every device text", () => {
    const failures: string[] = [];
    for (const [key, text] of uk) {
      const english = en.get(key);
      if (!key.startsWith("device.") || english === undefined) {
        continue;
      }
      if (text.split("\n").length !== english.split("\n").length) {
        failures.push(`${key}: line feeds`);
      }
      if (extractPlaceholders(text).join() !== extractPlaceholders(english).join()) {
        failures.push(`${key}: placeholders`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("names Ukrainian the same in every locale", () => {
    for (const locale of ["en", "cs", "uk"]) {
      expect(textsOf(locale).get("common.language.uk")).toBe("Українська");
    }
  });

  it("FD-10 names Ukrainian in the language choices of the four devices", () => {
    const ukrainian = { en: "Ukrainian", cs: "Ukrajinština", uk: "Українська" };
    const choiceKeys = [
      "device.monitorC3.setup.choice.language.uk",
      "device.monitorL15.setup.choice.language.uk",
      "device.monitorB8.setup.choice.language.uk",
      "device.monitorD3.setup.choices.language.uk",
    ];
    for (const [locale, expected] of Object.entries(ukrainian)) {
      const texts = textsOf(locale);
      for (const key of choiceKeys) {
        expect(texts.get(key), `${locale} ${key}`).toBe(expected);
      }
    }
  });

  it("names the three scenario languages on the landing page", () => {
    expect(textsOf("en").get("landing.steps.features.create.scenarios")).toBe(
      "Scenarios in English, Czech and Ukrainian",
    );
    expect(textsOf("cs").get("landing.steps.features.create.scenarios")).toBe(
      "Scénáře v angličtině, češtině a ukrajinštině",
    );
    expect(uk.get("landing.steps.features.create.scenarios")).toBe(
      "Сценарії англійською, чеською та українською",
    );
  });

  it("chooses the right plural form for 1, 2, 5, 11, 21, 22 and 1.5", () => {
    const translator = createTranslator({ locale: "uk", catalogues });
    const expected: [number, string][] = [
      [1, "one"],
      [2, "few"],
      [5, "many"],
      [11, "many"],
      [21, "one"],
      [22, "few"],
      [1.5, "other"],
    ];
    const rules = new Intl.PluralRules("uk");
    const texts = new Set<string>();
    for (const [count, category] of expected) {
      expect(rules.select(count)).toBe(category);
      texts.add(translator.t("controlPanel.device.list.count", { count }));
    }
    expect(texts.size).toBeGreaterThanOrEqual(4);
  });
});
