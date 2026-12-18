import { describe, expect, it } from "vitest";

import { flattenCatalogue } from "./flatten.js";

describe("flattenCatalogue", () => {
  it("joins namespace and nested path with dots", () => {
    const flat = flattenCatalogue({ common: { app: { name: "OpenResus" } }, top: "x" });
    expect([...flat.keys()]).toEqual(["common.app.name", "top"]);
    expect(flat.get("common.app.name")).toBe("OpenResus");
  });

  it("reads an object of plural categories with other as one plural message", () => {
    const flat = flattenCatalogue({ items: { one: "{count} item", other: "{count} items" } });
    expect([...flat.keys()]).toEqual(["items"]);
    expect(flat.get("items")).toEqual(
      new Map([
        ["one", "{count} item"],
        ["other", "{count} items"],
      ]),
    );
  });

  it("treats an object without other as a group, not a plural message", () => {
    expect([...flattenCatalogue({ items: { one: "a" } }).keys()]).toEqual(["items.one"]);
  });

  it("treats an object that mixes categories with other keys as a group", () => {
    const flat = flattenCatalogue({ items: { other: "a", note: "b" } });
    expect([...flat.keys()]).toEqual(["items.other", "items.note"]);
  });

  it("treats an object with a nested group under a category name as a group", () => {
    const flat = flattenCatalogue({ items: { other: "a", one: { deep: "b" } } });
    expect([...flat.keys()]).toEqual(["items.other", "items.one.deep"]);
  });

  it("returns nothing for an empty catalogue", () => {
    expect(flattenCatalogue({}).size).toBe(0);
  });
});
