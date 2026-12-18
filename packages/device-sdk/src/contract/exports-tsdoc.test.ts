import { describe, expect, it } from "vitest";

const SOURCES = import.meta.glob<string>(
  ["../**/*.ts", "../**/*.tsx", "!../**/*.test.ts", "!../**/*.test.tsx"],
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
);

const DECLARATION =
  /^export (?:declare )?(?:async )?(?:const|function|class|interface|type|enum) (\w+)/;

/** Names of exported declarations whose preceding line does not close a TSDoc comment. */
function undocumentedExports(path: string, source: string): readonly string[] {
  const lines = source.split("\n");
  const missing: string[] = [];
  lines.forEach((line, index) => {
    const name = DECLARATION.exec(line)?.[1];
    if (name === undefined) {
      return;
    }
    const previous = lines.slice(0, index).findLast((entry) => entry.trim() !== "");
    if (previous?.trim().endsWith("*/") !== true) {
      missing.push(`${path}:${String(index + 1)} ${name}`);
    }
  });
  return missing;
}

describe("public exports of the device SDK", () => {
  it("scans the source files", () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(20);
  });

  it("gives every exported declaration a TSDoc comment", () => {
    const missing = Object.entries(SOURCES).flatMap(([path, source]) =>
      undocumentedExports(path, source),
    );
    expect(missing).toEqual([]);
  });

  it("recognises a declaration without a comment", () => {
    expect(undocumentedExports("x.ts", "const a = 1;\nexport const b = 2;\n")).toEqual([
      "x.ts:2 b",
    ]);
    expect(undocumentedExports("x.ts", "/** Doc. */\nexport function f(): void {}\n")).toEqual([]);
  });
});
