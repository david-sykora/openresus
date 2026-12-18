import { describe, expect, expectTypeOf, it } from "vitest";

import { catalogues } from "./catalogues.generated.js";
import { I18nError } from "./errors.js";
import { createTranslator } from "./translator.js";

import type { Catalogues } from "./catalogue-types.js";
import type { TranslationKey, TranslationParams } from "./keys.generated.js";
import type { MissingTranslation, TranslateArguments, Translator } from "./translator.js";

// Keys and parameters of the fixture catalogues below. The real catalogues have
// no placeholders yet, so parameter typing is proven with this map.
interface NameParams {
  readonly name: string | number;
}

interface CountParams {
  readonly count: number;
}

// The parameters of a key without placeholders, as the generator writes them.
type NoParams = TranslationParams["common.app.name"];

interface WrongNameParams {
  readonly nme: string;
}

interface StringCountParams {
  readonly count: string;
}

interface FixtureParams {
  readonly "fx.plain": NoParams;
  readonly "fx.greeting": NameParams;
  readonly "fx.items": CountParams;
  readonly "fx.onlyEnglish": NoParams;
  readonly "fx.unknownEverywhere": NoParams;
  readonly "fx.pluralInEnglishOnly": CountParams;
}

const FIXTURES: Catalogues = {
  en: {
    fx: {
      plain: "Plain",
      greeting: "Hello {name}",
      items: { one: "{count} item", other: "{count} items" },
      onlyEnglish: "Only English",
      pluralInEnglishOnly: { one: "{count} thing", other: "{count} things" },
    },
  },
  cs: {
    fx: {
      plain: "Prostý",
      greeting: "Ahoj {name}",
      items: {
        one: "{count} položka",
        few: "{count} položky",
        many: "{count} položky",
        other: "{count} položek",
      },
      pluralInEnglishOnly: { other: "{count} věcí" },
    },
  },
};

function fixtureTranslator(
  locale: string,
  onMissing?: (event: MissingTranslation) => void,
): Translator<FixtureParams> {
  return onMissing === undefined
    ? createTranslator<FixtureParams>({ locale, catalogues: FIXTURES })
    : createTranslator<FixtureParams>({ locale, catalogues: FIXTURES, onMissing });
}

type RealCall = Parameters<Translator["t"]>;
type FixtureCall = Parameters<Translator<FixtureParams>["t"]>;

type NoParamsCall = ["common.app.name", NameParams];
type FixtureNoParamsCall = ["fx.plain", NameParams];
type GreetingWithoutParams = ["fx.greeting"];
type GreetingWithEmptyParams = ["fx.greeting", NoParams];
type GreetingWithWrongParams = ["fx.greeting", WrongNameParams];
type ItemsWithStringCount = ["fx.items", StringCountParams];
type ItemsWithoutParams = ["fx.items"];
type MixedKeyUnion = ["fx.plain" | "fx.greeting"];

type ExpectedFixtureCall =
  | ["fx.plain"]
  | ["fx.greeting", NameParams]
  | ["fx.items", CountParams]
  | ["fx.onlyEnglish"]
  | ["fx.unknownEverywhere"]
  | ["fx.pluralInEnglishOnly", CountParams];

describe("createTranslator types", () => {
  it("accepts exactly the generated translation keys", () => {
    const { t } = createTranslator({ locale: "en", catalogues });
    // Equal by extending both ways: `toEqualTypeOf` compares the members of the union pair by pair and
    // takes minutes with the size of the real catalogue.
    expectTypeOf<keyof TranslationParams>().toExtend<TranslationKey>();
    expectTypeOf<TranslationKey>().toExtend<keyof TranslationParams>();
    // The first element of every call tuple, read by index (`Parameters` infers over every member).
    expectTypeOf<TranslateArguments<TranslationParams>[0]>().toExtend<TranslationKey>();
    expectTypeOf<TranslationKey>().toExtend<TranslateArguments<TranslationParams>[0]>();
    expectTypeOf(t).toBeCallableWith("common.app.name");
    expectTypeOf(t).toBeCallableWith("common.language.cs");
  });

  it("makes a missing key a type error", () => {
    expectTypeOf<"common.missing">().not.toExtend<TranslationKey>();
    expectTypeOf<["common.missing"]>().not.toExtend<RealCall>();
    expectTypeOf<["common"]>().not.toExtend<RealCall>();
    expectTypeOf<[""]>().not.toExtend<RealCall>();
    expectTypeOf<[string]>().not.toExtend<RealCall>();
    expectTypeOf<["common.app.name"]>().toExtend<RealCall>();
  });

  it("forbids parameters for a key without placeholders", () => {
    expectTypeOf<NoParamsCall>().not.toExtend<RealCall>();
    expectTypeOf<FixtureNoParamsCall>().not.toExtend<FixtureCall>();
  });

  it("requires the parameter object exactly when a key has placeholders", () => {
    const { t } = fixtureTranslator("en");
    expectTypeOf(t).toBeCallableWith("fx.plain");
    expectTypeOf(t).toBeCallableWith("fx.greeting", { name: "Ann" });
    expectTypeOf(t).toBeCallableWith("fx.greeting", { name: 3 });
    expectTypeOf<GreetingWithoutParams>().not.toExtend<FixtureCall>();
    expectTypeOf<GreetingWithEmptyParams>().not.toExtend<FixtureCall>();
    expectTypeOf<GreetingWithWrongParams>().not.toExtend<FixtureCall>();
  });

  it("types count as a number", () => {
    const { t } = fixtureTranslator("en");
    expectTypeOf(t).toBeCallableWith("fx.items", { count: 2 });
    expectTypeOf<ItemsWithStringCount>().not.toExtend<FixtureCall>();
    expectTypeOf<ItemsWithoutParams>().not.toExtend<FixtureCall>();
  });

  it("does not accept a key union that mixes keys with and without parameters", () => {
    expectTypeOf<FixtureCall>().toEqualTypeOf<ExpectedFixtureCall>();
    expectTypeOf<MixedKeyUnion>().not.toExtend<FixtureCall>();
  });

  it("exposes the locale and the formatters", () => {
    const translator = createTranslator({ locale: "en", catalogues });
    expectTypeOf(translator.locale).toEqualTypeOf<string>();
    expectTypeOf(translator.formatNumber).returns.toEqualTypeOf<string>();
    expectTypeOf(translator.formatDateTime).parameter(0).toEqualTypeOf<Date | number>();
  });
});

describe("createTranslator t", () => {
  it("returns the text of the requested locale", () => {
    expect(fixtureTranslator("cs").t("fx.plain")).toBe("Prostý");
    expect(fixtureTranslator("en").t("fx.plain")).toBe("Plain");
  });

  it("replaces placeholders with the parameters", () => {
    expect(fixtureTranslator("cs").t("fx.greeting", { name: "Anna" })).toBe("Ahoj Anna");
    expect(fixtureTranslator("en").t("fx.greeting", { name: 7 })).toBe("Hello 7");
  });

  it("reports the locale it was created for", () => {
    expect(fixtureTranslator("cs").locale).toBe("cs");
  });

  it("selects English plural forms with Intl.PluralRules", () => {
    const { t } = fixtureTranslator("en");
    expect(t("fx.items", { count: 1 })).toBe("1 item");
    expect(t("fx.items", { count: 0 })).toBe("0 items");
    expect(t("fx.items", { count: 2 })).toBe("2 items");
  });

  it("selects the Czech plural form for 1, 2, 5 and 1.5", () => {
    const { t } = fixtureTranslator("cs");
    expect(t("fx.items", { count: 1 })).toBe("1 položka");
    expect(t("fx.items", { count: 2 })).toBe("2 položky");
    expect(t("fx.items", { count: 5 })).toBe("5 položek");
    expect(t("fx.items", { count: 1.5 })).toBe("1,5 položky");
  });

  it("selects the Czech plural form at the category boundaries", () => {
    const { t } = fixtureTranslator("cs");
    expect(t("fx.items", { count: 0 })).toBe("0 položek");
    expect(t("fx.items", { count: 4 })).toBe("4 položky");
    expect(t("fx.items", { count: 11 })).toBe("11 položek");
    expect(t("fx.items", { count: 22 })).toBe("22 položek");
  });
});

describe("createTranslator number parameters", () => {
  it("formats number parameters for the locale", () => {
    expect(fixtureTranslator("cs").t("fx.greeting", { name: 1.5 })).toBe("Ahoj 1,5");
    expect(fixtureTranslator("en").t("fx.greeting", { name: 1.5 })).toBe("Hello 1.5");
    expect(fixtureTranslator("en").t("fx.items", { count: 1234 })).toBe("1,234 items");
    expect(fixtureTranslator("cs").t("fx.items", { count: 1234 })).toBe("1\u00a0234 položek");
  });

  it("inserts string parameters as given", () => {
    expect(fixtureTranslator("cs").t("fx.greeting", { name: "1.5" })).toBe("Ahoj 1.5");
  });

  it("formats number parameters in the requested locale for fallback text", () => {
    const translator = createTranslator<FixtureParams>({
      locale: "cs",
      catalogues: { en: FIXTURES["en"] ?? {}, cs: {} },
    });
    expect(translator.t("fx.greeting", { name: 1.5 })).toBe("Hello 1,5");
  });
});

describe("createTranslator fallback", () => {
  it("falls back to English and reports the missing key", () => {
    const missing: MissingTranslation[] = [];
    const translator = fixtureTranslator("cs", (event) => missing.push(event));
    expect(translator.t("fx.onlyEnglish")).toBe("Only English");
    expect(missing).toEqual([{ key: "fx.onlyEnglish", locale: "cs" }]);
  });

  it("reports every request of a missing key", () => {
    const missing: MissingTranslation[] = [];
    const translator = fixtureTranslator("cs", (event) => missing.push(event));
    translator.t("fx.onlyEnglish");
    translator.t("fx.onlyEnglish");
    expect(missing).toHaveLength(2);
  });

  it("does not report keys the locale has", () => {
    const missing: MissingTranslation[] = [];
    fixtureTranslator("cs", (event) => missing.push(event)).t("fx.plain");
    expect(missing).toEqual([]);
  });

  it("falls back for a locale that has no catalogue at all", () => {
    const missing: MissingTranslation[] = [];
    const translator = createTranslator<FixtureParams>({
      locale: "de",
      catalogues: FIXTURES,
      onMissing: (event) => missing.push(event),
    });
    expect(translator.t("fx.greeting", { name: "Ann" })).toBe("Hello Ann");
    expect(missing).toEqual([{ key: "fx.greeting", locale: "de" }]);
  });

  it("uses the plural rules of English for the English fallback text", () => {
    const missing: MissingTranslation[] = [];
    const translator = createTranslator<FixtureParams>({
      locale: "cs",
      catalogues: { en: FIXTURES["en"] ?? {}, cs: { fx: { plain: "x" } } },
      onMissing: (event) => missing.push(event),
    });
    expect(translator.t("fx.items", { count: 1 })).toBe("1 item");
    expect(translator.t("fx.items", { count: 5 })).toBe("5 items");
    expect(missing).toHaveLength(2);
  });

  it("treats a plural category that the locale lacks as missing", () => {
    const missing: MissingTranslation[] = [];
    const translator = fixtureTranslator("cs", (event) => missing.push(event));
    expect(translator.t("fx.pluralInEnglishOnly", { count: 1 })).toBe("1 thing");
    expect(translator.t("fx.pluralInEnglishOnly", { count: 5 })).toBe("5 věcí");
    expect(missing).toEqual([{ key: "fx.pluralInEnglishOnly", locale: "cs" }]);
  });

  it("returns the key and does not throw when no locale has the text", () => {
    const missing: MissingTranslation[] = [];
    const translator = fixtureTranslator("cs", (event) => missing.push(event));
    expect(translator.t("fx.unknownEverywhere")).toBe("fx.unknownEverywhere");
    expect(missing).toEqual([{ key: "fx.unknownEverywhere", locale: "cs" }]);
  });

  it("reports a key that is missing in the fallback locale itself once", () => {
    const missing: MissingTranslation[] = [];
    const translator = fixtureTranslator("en", (event) => missing.push(event));
    expect(translator.t("fx.unknownEverywhere")).toBe("fx.unknownEverywhere");
    expect(missing).toEqual([{ key: "fx.unknownEverywhere", locale: "en" }]);
  });

  it("works without an onMissing callback", () => {
    expect(fixtureTranslator("cs").t("fx.onlyEnglish")).toBe("Only English");
  });

  it("uses the configured fallback locale", () => {
    const translator = createTranslator<FixtureParams>({
      locale: "en",
      fallbackLocale: "cs",
      catalogues: FIXTURES,
    });
    expect(translator.t("fx.plain")).toBe("Plain");
    expect(translator.t("fx.pluralInEnglishOnly", { count: 5 })).toBe("5 things");
  });

  it("never throws for locale names that are not catalogue keys", () => {
    const translator = createTranslator<FixtureParams>({
      locale: "toString",
      catalogues: FIXTURES,
    });
    expect(translator.t("fx.plain")).toBe("Plain");
  });
});

describe("createTranslator formatters", () => {
  it("formats numbers for the locale", () => {
    const value = 1234567.89;
    expect(createTranslator({ locale: "en", catalogues }).formatNumber(value)).toBe("1,234,567.89");
    expect(createTranslator({ locale: "cs", catalogues }).formatNumber(1.5)).toBe("1,5");
  });

  it("passes number format options to Intl.NumberFormat", () => {
    const translator = createTranslator({ locale: "en", catalogues });
    expect(translator.formatNumber(0.256, { style: "percent" })).toBe("26%");
    expect(translator.formatNumber(1.5, { minimumFractionDigits: 2 })).toBe("1.50");
  });

  it("formats dates and timestamps for the locale", () => {
    const options: Intl.DateTimeFormatOptions = { timeZone: "UTC", dateStyle: "medium" };
    const timestamp = Date.UTC(2026, 0, 31, 12, 0, 0);
    const en = createTranslator({ locale: "en", catalogues });
    const cs = createTranslator({ locale: "cs", catalogues });
    expect(en.formatDateTime(timestamp, options)).toBe("Jan 31, 2026");
    expect(en.formatDateTime(new Date(timestamp), options)).toBe("Jan 31, 2026");
    expect(cs.formatDateTime(timestamp, options)).toBe("31. 1. 2026");
  });

  it("rejects a date or timestamp that is not a finite time", () => {
    const translator = createTranslator({ locale: "en", catalogues });
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, new Date(Number.NaN)]) {
      expect(() => translator.formatDateTime(value)).toThrow(I18nError);
    }
    try {
      translator.formatDateTime(Number.NaN);
    } catch (error: unknown) {
      // Asserting the machine-readable code of the expected failure.
      expect(error).toMatchObject({ code: "INVALID_DATE" });
    }
  });
});

describe("createTranslator locale validation", () => {
  it("rejects a malformed locale with an I18nError", () => {
    expect(() => createTranslator({ locale: "not a locale", catalogues })).toThrow(I18nError);
    try {
      createTranslator({ locale: "not a locale", catalogues });
    } catch (error: unknown) {
      // Asserting the machine-readable code of the expected failure.
      expect(error).toMatchObject({ code: "INVALID_LOCALE" });
    }
  });

  it("rejects a malformed fallback locale with an I18nError", () => {
    expect(() => createTranslator({ locale: "en", fallbackLocale: "", catalogues })).toThrow(
      I18nError,
    );
  });
});
