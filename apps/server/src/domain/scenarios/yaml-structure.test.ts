import { describe, expect, it } from "vitest";
import { isMap, isScalar, parseDocument } from "yaml";

import { firstStructureProblem } from "./yaml-structure.js";

describe("firstStructureProblem", () => {
  it("SI-02 looks at every key of a map a fixed number of times, not once for every other key", () => {
    const keys = 2_000;
    const document = parseDocument(
      Array.from({ length: keys }, (_value, index) => `k${String(index)}: 1\n`).join(""),
      { uniqueKeys: false },
    );
    let reads = 0;
    for (const { key } of isMap(document.contents) ? document.contents.items : []) {
      const text: unknown = isScalar(key) ? key.value : undefined;
      Object.defineProperty(key, "value", {
        get: (): unknown => {
          reads += 1;
          return text;
        },
      });
    }

    expect(firstStructureProblem(document)).toBeUndefined();
    expect(reads).toBeGreaterThanOrEqual(keys);
    expect(reads).toBeLessThanOrEqual(keys * 3);
  });

  it("SI-02 finds the first problem in the order of the text, inside a key, a value or a list", () => {
    const problemOf = (source: string): unknown =>
      firstStructureProblem(parseDocument(source, { uniqueKeys: false }));

    expect(problemOf("a: 1\nb: [1, { c: 1, c: 2 }]\na: 2\n")).toEqual({
      code: "DUPLICATE_KEY",
      offset: 20,
    });
    expect(problemOf("? { c: 1, c: 2 }\n: 1\n")).toEqual({ code: "DUPLICATE_KEY", offset: 10 });
    expect(problemOf("a: &x 1\nb: *x\nb: 2\n")).toEqual({
      code: "ALIAS_NOT_ALLOWED",
      offset: 11,
    });
    expect(problemOf("")).toBeUndefined();
  });
});
