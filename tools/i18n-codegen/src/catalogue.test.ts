import { describe, expect, it } from "vitest";

import { entryPlaceholders, flattenTree, mergeEntries } from "./catalogue.js";

import type { CatalogueEntry } from "./catalogue.js";

const PATH = "packages/i18n/locales/en/common.json";

function entriesOf(tree: Parameters<typeof flattenTree>[2], namespace = ["common"]): string[] {
  return flattenTree(PATH, namespace, tree).entries.map((entry) => entry.key);
}

describe("flattenTree", () => {
  it("prefixes keys with the namespace and joins nested paths with dots", () => {
    expect(entriesOf({ app: { name: "OpenResus" }, top: "x" })).toEqual([
      "common.app.name",
      "common.top",
    ]);
  });

  it("uses every namespace segment for nested namespaces", () => {
    expect(entriesOf({ a: "x" }, ["device", "monitorL15"])).toEqual(["device.monitorL15.a"]);
  });

  it("turns an object of plural categories into one plural entry", () => {
    const result = flattenTree(PATH, ["common"], {
      items: { one: "{count} item", other: "{count} items" },
    });
    expect(result.problems).toEqual([]);
    expect(result.entries).toEqual([
      {
        kind: "plural",
        key: "common.items",
        path: PATH,
        messages: new Map([
          ["one", "{count} item"],
          ["other", "{count} items"],
        ]),
      },
    ]);
  });

  it("reports a plural message without other", () => {
    const result = flattenTree(PATH, ["common"], { items: { one: "x" } });
    expect(result.entries).toEqual([]);
    expect(result.problems).toEqual([
      { path: PATH, message: 'common.items: a plural message needs the category "other"' },
    ]);
  });

  it("reports plural categories mixed with other keys", () => {
    const result = flattenTree(PATH, ["common"], { items: { other: "x", note: "y" } });
    expect(result.problems.map((problem) => problem.message)).toEqual([
      'common.items: "note" is not a plural category, so it cannot be mixed with them',
    ]);
  });

  it("reports a plural category that is not a text", () => {
    const result = flattenTree(PATH, ["common"], { items: { other: "x", one: { deep: "y" } } });
    expect(result.problems.map((problem) => problem.message)).toEqual([
      'common.items: plural category "one" must be a text',
    ]);
  });

  it("reports invalid message syntax in texts and in plural categories", () => {
    const result = flattenTree(PATH, ["common"], {
      a: "bad { brace",
      items: { other: "bad } brace" },
    });
    expect(result.problems.map((problem) => problem.message.split(":")[0])).toEqual([
      "common.a",
      "common.items.other",
    ]);
  });

  it("accepts an empty group", () => {
    expect(flattenTree(PATH, ["common"], { empty: {} })).toEqual({ entries: [], problems: [] });
  });
});

function text(key: string, value: string, path = PATH): CatalogueEntry {
  return { kind: "text", key, path, text: value };
}

describe("entryPlaceholders", () => {
  it("lists the placeholders of a text", () => {
    expect(entryPlaceholders(text("a", "{b} {a}"))).toEqual(["a", "b"]);
  });

  it("adds count to every plural message and merges all categories", () => {
    const entry: CatalogueEntry = {
      kind: "plural",
      key: "a",
      path: PATH,
      messages: new Map([
        ["one", "one {name}"],
        ["other", "many"],
      ]),
    };
    expect(entryPlaceholders(entry)).toEqual(["count", "name"]);
  });
});

describe("mergeEntries", () => {
  it("merges the entries of several files", () => {
    const merged = mergeEntries([
      { entries: [text("a.x", "1")], problems: [] },
      { entries: [text("b.y", "2", "other.json")], problems: [] },
    ]);
    expect([...merged.entries.keys()]).toEqual(["a.x", "b.y"]);
    expect(merged.problems).toEqual([]);
  });

  it("passes the problems of the files on", () => {
    const problem = { path: PATH, message: "broken" };
    expect(mergeEntries([{ entries: [], problems: [problem] }]).problems).toEqual([problem]);
  });

  it("reports a key defined in two files", () => {
    const merged = mergeEntries([
      { entries: [text("a.x", "1", "one.json")], problems: [] },
      { entries: [text("a.x", "2", "two.json")], problems: [] },
    ]);
    expect(merged.problems).toEqual([
      { path: "two.json", message: "a.x: key is already defined in one.json" },
    ]);
  });

  it("reports a key that is both a message and a group", () => {
    const merged = mergeEntries([
      { entries: [text("a.b", "1", "one.json")], problems: [] },
      { entries: [text("a.b.c", "2", "two.json")], problems: [] },
    ]);
    expect(merged.problems).toEqual([
      {
        path: "one.json",
        message: "a.b: key is a message and also a group (a.b.c in two.json)",
      },
    ]);
  });
});
