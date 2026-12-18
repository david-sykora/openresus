import { describe, expect, it } from "vitest";

import { LicenseCheckError } from "./errors.js";
import { parseInventory } from "./inventory.js";

const ROOT = "/repo";

function entry(name: string, versions: readonly string[], license?: string): object {
  return {
    name,
    versions,
    paths: versions.map((version) => `${ROOT}/node_modules/.pnpm/${name}@${version}/${name}`),
    ...(license === undefined ? {} : { license }),
    author: "someone",
    homepage: "https://example.invalid",
    description: "d",
  };
}

describe("parseInventory", () => {
  it("flattens the entries to one package per version", () => {
    const text = JSON.stringify({ MIT: [entry("b", ["1.0.0", "2.0.0"], "MIT")] });
    expect(parseInventory("pnpm", text, ROOT)).toEqual([
      { name: "b", version: "1.0.0", license: "MIT", path: "node_modules/.pnpm/b@1.0.0/b" },
      { name: "b", version: "2.0.0", license: "MIT", path: "node_modules/.pnpm/b@2.0.0/b" },
    ]);
  });

  it("sorts by name and then version", () => {
    const text = JSON.stringify({
      ISC: [entry("z", ["1.0.0"], "ISC")],
      MIT: [entry("a", ["2.0.0"], "MIT"), entry("a", ["10.0.0"], "MIT")],
    });
    const names = parseInventory("pnpm", text, ROOT).map((pkg) => `${pkg.name}@${pkg.version}`);
    expect(names).toEqual(["a@10.0.0", "a@2.0.0", "z@1.0.0"]);
  });

  it("falls back to the group key when an entry has no licence field", () => {
    const text = JSON.stringify({ Unknown: [entry("a", ["1.0.0"])] });
    expect(parseInventory("pnpm", text, ROOT)[0]?.license).toBe("Unknown");
  });

  it("trims the licence string", () => {
    const text = JSON.stringify({ MIT: [entry("a", ["1.0.0"], " MIT ")] });
    expect(parseInventory("pnpm", text, ROOT)[0]?.license).toBe("MIT");
  });

  it("omits the path when paths and versions do not pair up", () => {
    const text = JSON.stringify({
      MIT: [{ name: "a", versions: ["1.0.0", "2.0.0"], paths: [`${ROOT}/x`], license: "MIT" }],
    });
    expect(parseInventory("pnpm", text, ROOT).map((pkg) => pkg.path)).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("keeps a path outside the repository as reported", () => {
    const text = JSON.stringify({
      MIT: [{ name: "a", versions: ["1.0.0"], paths: ["/elsewhere/a"], license: "MIT" }],
    });
    expect(parseInventory("pnpm", text, ROOT)[0]?.path).toBe("/elsewhere/a");
  });

  it("handles a repository root with a trailing slash", () => {
    const text = JSON.stringify({ MIT: [entry("a", ["1.0.0"], "MIT")] });
    expect(parseInventory("pnpm", text, `${ROOT}/`)[0]?.path).toBe("node_modules/.pnpm/a@1.0.0/a");
  });

  it("reports an empty licence as Unknown", () => {
    const text = JSON.stringify({ MIT: [entry("a", ["1.0.0"], "  ")] });
    expect(parseInventory("pnpm", text, ROOT)[0]?.license).toBe("Unknown");
  });

  it("accepts an empty inventory", () => {
    expect(parseInventory("pnpm", "{}", ROOT)).toEqual([]);
  });

  it.each([
    ["invalid JSON", "No licenses in packages found"],
    ["a non-object", "[]"],
    ["an entry without versions", '{"MIT":[{"name":"a","versions":[],"paths":[]}]}'],
    ["an entry without a name", '{"MIT":[{"versions":["1.0.0"],"paths":[]}]}'],
    ["an error object", '{"error":{"code":"ERR","message":"no lockfile"}}'],
  ])("rejects %s", (_description, text) => {
    expect(() => parseInventory("pnpm output", text, ROOT)).toThrow(LicenseCheckError);
  });
});
