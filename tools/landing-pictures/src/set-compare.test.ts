import { describe, expect, it } from "vitest";

import { compareSets, describePicture } from "./set-compare.js";

import type { PictureInfo } from "./picture-check.js";

function info(fileName: string, width: number, height: number, bytes = 1000): PictureInfo {
  return { fileName, bytes, width, height, alpha: false };
}

describe("compareSets", () => {
  it("two runs with the same names and dimensions agree, whatever the bytes", () => {
    const first = [info("a.webp", 10, 20, 100), info("b.webp", 30, 40, 200)];
    const second = [info("b.webp", 30, 40, 201), info("a.webp", 10, 20, 99)];
    expect(compareSets(first, second)).toEqual([]);
  });

  it("a file that is only in one run is reported with the run it is in", () => {
    expect(compareSets([info("a.webp", 1, 1)], [])).toEqual(["a.webp is only in the first set"]);
    expect(compareSets([], [info("b.webp", 1, 1)])).toEqual(["b.webp is only in the second set"]);
  });

  it("a file whose width or height differs is reported", () => {
    expect(compareSets([info("a.webp", 10, 20)], [info("a.webp", 10, 21)])).toEqual([
      "a.webp is 10 x 20 in the first set and 10 x 21 in the second",
    ]);
    expect(compareSets([info("a.webp", 10, 20)], [info("a.webp", 11, 20)])).toHaveLength(1);
  });

  it("two empty sets agree", () => {
    expect(compareSets([], [])).toEqual([]);
  });
});

describe("describePicture", () => {
  it("names the file, its size in pixels and its bytes", () => {
    expect(describePicture(info("a.webp", 10, 20, 300))).toBe("a.webp  10 x 20  300 bytes");
  });
});
