import { describe, expect, it } from "vitest";

import { loadDenylist, parseDenylist } from "./denylist.js";

describe("parseDenylist", () => {
  it("splits lines and commas, trims, lower-cases and drops comments and duplicates", () => {
    expect(parseDenylist("# comment\nAcme\n\n  acme  \nWidget Co, gizmo\n")).toEqual([
      "acme",
      "widget co",
      "gizmo",
    ]);
  });

  it("returns an empty list for blank input", () => {
    expect(parseDenylist(" \n\n# only comments\n")).toEqual([]);
  });
});

describe("loadDenylist", () => {
  it("prefers the environment value over the local file", () => {
    const terms = loadDenylist({ envValue: "alpha", readLocalFile: () => "beta" });
    expect(terms).toEqual(["alpha"]);
  });

  it("falls back to the local file when the environment value is missing", () => {
    const terms = loadDenylist({ envValue: undefined, readLocalFile: () => "beta\ngamma" });
    expect(terms).toEqual(["beta", "gamma"]);
  });

  it("an empty or blank environment value counts as not set", () => {
    expect(loadDenylist({ envValue: "", readLocalFile: () => "beta" })).toEqual(["beta"]);
    expect(loadDenylist({ envValue: " \n ", readLocalFile: () => "beta" })).toEqual(["beta"]);
    expect(loadDenylist({ envValue: "", readLocalFile: () => undefined })).toEqual([]);
  });

  it("returns no term when no source provides one; the CLI decides what that means", () => {
    expect(loadDenylist({ envValue: undefined, readLocalFile: () => undefined })).toEqual([]);
    expect(loadDenylist({ envValue: "# nothing", readLocalFile: () => "x" })).toEqual([]);
  });
});
