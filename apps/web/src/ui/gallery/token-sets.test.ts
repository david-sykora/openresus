import { describe, expect, it } from "vitest";

import tokensCss from "../../styles/tokens.css?raw";
import { SWATCH_TOKENS, parseTokenSets } from "./token-sets.js";

describe("token sets of the gallery", () => {
  it("reads both colour sets from tokens.css", () => {
    const { dark, light } = parseTokenSets(tokensCss);
    expect(dark.get("--color-bg")).toBe("#111417");
    expect(light.get("--color-bg")).toBe("#f3f5f7");
    expect(dark.get("--color-selected-bg")).toBe("#263252");
    expect(light.get("--color-selected-bg")).toBe("#e3ebfb");
  });

  it("defines every swatch token in both sets", () => {
    const { dark, light } = parseTokenSets(tokensCss);
    for (const name of SWATCH_TOKENS) {
      expect(dark.has(name)).toBe(true);
      expect(light.has(name)).toBe(true);
    }
  });

  it("gives a light token the dark value when the light set does not redefine it", () => {
    const css =
      ':root {\n  --color-a: #111111;\n  --color-b: #222222;\n}\n:root[data-theme="light"] {\n  --color-a: #eeeeee;\n}\n';
    const { dark, light } = parseTokenSets(css);
    expect(dark.get("--color-a")).toBe("#111111");
    expect(light.get("--color-a")).toBe("#eeeeee");
    expect(light.get("--color-b")).toBe("#222222");
  });

  it("returns empty sets for a stylesheet without token rules", () => {
    const { dark, light } = parseTokenSets("a { color: red; }");
    expect(dark.size).toBe(0);
    expect(light.size).toBe(0);
  });
});
