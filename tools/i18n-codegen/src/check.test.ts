import { describe, expect, it } from "vitest";

import { flattenTree, mergeEntries } from "./catalogue.js";
import { checkCatalogues } from "./check.js";
import { CATALOGUES_FILE } from "./generate-catalogues.js";
import { KEYS_FILE } from "./generate.js";
import { LOCALES_DIR } from "./load.js";

import type { MergedCatalogue } from "./catalogue.js";
import type { CheckInput } from "./check.js";
import type { CatalogueTree } from "./schema.js";

function catalogue(locale: string, tree: CatalogueTree): MergedCatalogue {
  return mergeEntries([flattenTree(`${LOCALES_DIR}/${locale}/common.json`, ["common"], tree)]);
}

const EN_TREE: CatalogueTree = {
  title: "Title",
  greeting: "Hello {name}",
  items: { one: "{count} item", other: "{count} items" },
};

const CS_TREE: CatalogueTree = {
  title: "Titulek",
  greeting: "Ahoj {name}",
  items: {
    one: "{count} položka",
    few: "{count} položky",
    many: "{count} položky",
    other: "{count} položek",
  },
};

function without(tree: CatalogueTree, key: string): CatalogueTree {
  return Object.fromEntries(Object.entries(tree).filter(([name]) => name !== key));
}

function input(cs: CatalogueTree, overrides: Partial<CheckInput> = {}): CheckInput {
  return {
    loaded: {
      files: [],
      locales: new Map([
        ["en", catalogue("en", EN_TREE)],
        ["cs", catalogue("cs", cs)],
      ]),
      problems: [],
    },
    generated: [{ path: KEYS_FILE, expected: "generated", actual: "generated" }],
    ...overrides,
  };
}

function messages(checkInput: CheckInput): readonly string[] {
  return checkCatalogues(checkInput).map((problem) => `${problem.path}: ${problem.message}`);
}

describe("checkCatalogues", () => {
  it("reports nothing for complete, consistent catalogues", () => {
    expect(checkCatalogues(input(CS_TREE))).toEqual([]);
  });

  it("reports a key missing from a locale at the file where it belongs", () => {
    expect(messages(input(without(CS_TREE, "title")))).toEqual([
      `${LOCALES_DIR}/cs/common.json: common.title: missing translation`,
    ]);
  });

  it("reports an extra key that English does not have", () => {
    expect(messages(input({ ...CS_TREE, bonus: "x" }))).toEqual([
      `${LOCALES_DIR}/cs/common.json: common.bonus: extra key, it does not exist in en`,
    ]);
  });

  it("reports placeholders that differ from English", () => {
    expect(messages(input({ ...CS_TREE, greeting: "Ahoj {jmeno}" }))).toEqual([
      `${LOCALES_DIR}/cs/common.json: common.greeting: placeholders {jmeno} differ from en ({name})`,
    ]);
  });

  it("reports a missing placeholder as none", () => {
    expect(messages(input({ ...CS_TREE, greeting: "Ahoj" }))[0]).toContain(
      "placeholders none differ from en ({name})",
    );
  });

  it("reports a plural message that lacks a category Czech requires", () => {
    const items = { one: "{count} položka", many: "{count} položky", other: "{count} položek" };
    expect(messages(input({ ...CS_TREE, items }))).toEqual([
      `${LOCALES_DIR}/cs/common.json: common.items: plural message lacks the category "few" that Intl.PluralRules requires for "cs"`,
    ]);
  });

  it("reports a plural category that Intl.PluralRules never selects for the locale", () => {
    const items = {
      one: "{count} položka",
      few: "{count} položky",
      many: "{count} položky",
      other: "{count} položek",
      two: "{count} položky",
    };
    expect(messages(input({ ...CS_TREE, items }))).toEqual([
      `${LOCALES_DIR}/cs/common.json: common.items: plural category "two" is never selected by Intl.PluralRules for "cs"`,
    ]);
  });

  it("reports unused plural categories in the reference locale too", () => {
    const result = checkCatalogues({
      loaded: {
        files: [],
        locales: new Map([["en", catalogue("en", { items: { one: "a", few: "b", other: "c" } })]]),
        problems: [],
      },
      generated: [],
    });
    expect(result.map((problem) => problem.message)).toEqual([
      'common.items: plural category "few" is never selected by Intl.PluralRules for "en"',
    ]);
  });

  it("reports a text where English has a plural message and the reverse", () => {
    const asText = messages(input({ ...CS_TREE, items: "položky" }));
    expect(asText).toEqual([
      `${LOCALES_DIR}/cs/common.json: common.items: is a text but en has a plural message`,
    ]);
    const asPlural = messages(
      input({ ...CS_TREE, title: { one: "a", few: "b", many: "c", other: "d" } }),
    );
    expect(asPlural.join("\n")).toContain("is a plural message but en has a text");
  });

  it("reports a stale generated file", () => {
    expect(
      messages(
        input(CS_TREE, { generated: [{ path: KEYS_FILE, expected: "new", actual: "old" }] }),
      ),
    ).toEqual([`${KEYS_FILE}: is stale; run "pnpm i18n:gen"`]);
  });

  it("reports every stale generated file", () => {
    const stale = input(CS_TREE, {
      generated: [
        { path: KEYS_FILE, expected: "new", actual: "old" },
        { path: CATALOGUES_FILE, expected: "new", actual: "old" },
      ],
    });
    expect(messages(stale)).toEqual([
      `${KEYS_FILE}: is stale; run "pnpm i18n:gen"`,
      `${CATALOGUES_FILE}: is stale; run "pnpm i18n:gen"`,
    ]);
  });

  it("reports a missing generated file", () => {
    expect(
      messages(
        input(CS_TREE, { generated: [{ path: KEYS_FILE, expected: "new", actual: undefined }] }),
      ),
    ).toEqual([`${KEYS_FILE}: is missing; run "pnpm i18n:gen"`]);
  });

  it("skips the freshness check when the expected source cannot be computed", () => {
    expect(
      checkCatalogues(
        input(CS_TREE, {
          generated: [{ path: KEYS_FILE, expected: undefined, actual: undefined }],
        }),
      ),
    ).toEqual([]);
  });

  it("reports a missing reference locale", () => {
    const result = checkCatalogues({
      loaded: {
        files: [],
        locales: new Map([["cs", catalogue("cs", CS_TREE)]]),
        problems: [],
      },
      generated: [],
    });
    expect(result.map((problem) => problem.message)).toEqual([
      'reference locale "en" has no catalogue files',
    ]);
  });

  it("passes layout problems and file problems on", () => {
    const broken = { path: "x.json", message: "broken" };
    const result = checkCatalogues({
      loaded: {
        files: [],
        locales: new Map([
          ["en", { entries: new Map(), problems: [{ path: "y.json", message: "bad" }] }],
        ]),
        problems: [broken],
      },
      generated: [],
    });
    expect(result).toEqual([broken, { path: "y.json", message: "bad" }]);
  });

  it("checks plural categories of the reference locale too", () => {
    const result = checkCatalogues({
      loaded: {
        files: [],
        locales: new Map([["en", catalogue("en", { items: { other: "{count} items" } })]]),
        problems: [],
      },
      generated: [],
    });
    expect(result.map((problem) => problem.message)).toEqual([
      'common.items: plural message lacks the category "one" that Intl.PluralRules requires for "en"',
    ]);
  });
});
