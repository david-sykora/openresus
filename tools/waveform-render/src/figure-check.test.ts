import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { figurePixelProblem, findFigureListProblems } from "./figure-check.js";
import { figureSets } from "./figure-sets.js";
import { createMemorySystem } from "./memory-system.test-support.js";
import { encodePng } from "./png-encoder.js";
import { createSystemAccess } from "./system.js";

import type { FigureSet } from "./figure-sets.js";
import type { PlannedFigure } from "./figures.js";
import type { GrayImage } from "./png-encoder.js";

/** Time allowed to draw one figure; drawing takes well below a second, more under coverage. */
const SLOW_TEST_MS = 60_000;

const FIX = "run `pnpm waveforms:figures`";

function imageOf(values: readonly number[]): GrayImage {
  return { width: values.length, height: 1, pixels: Uint8Array.from(values) };
}

function plannedOf(fileName: string, values: readonly number[]): PlannedFigure {
  return { fileName, draw: () => imageOf(values) };
}

const SET: FigureSet = {
  directory: "figures/set",
  figures: [plannedOf("a.png", [0, 255]), plannedOf("b.png", [255, 0])],
};

describe("figure folders by name", () => {
  it("accepts a folder that holds exactly the planned figures", () => {
    const system = createMemorySystem({ "figures/set/a.png": "", "figures/set/b.png": "" });

    expect(findFigureListProblems(system, [SET])).toEqual([]);
  });

  it("names a missing figure and an orphan file, but not a file of a subfolder", () => {
    const system = createMemorySystem({
      "figures/set/a.png": "",
      "figures/set/old.png": "",
      "figures/set/nested/c.png": "",
    });

    expect(findFigureListProblems(system, [SET])).toEqual([
      `figures/set/b.png: missing; ${FIX}`,
      `figures/set/old.png: not in the plan; delete it, or add it to the table of figure-sets.ts and ${FIX}`,
    ]);
  });
});

describe("figure pixels", () => {
  it("accepts a committed figure with the pixels the tool draws now", () => {
    const system = createMemorySystem({});
    system.writeFile("figures/set/a.png", encodePng(imageOf([0, 255])));

    expect(figurePixelProblem(system, "figures/set", plannedOf("a.png", [0, 255]))).toBeUndefined();
  });

  it("names a figure whose pixels differ, a missing figure and a file that is no PNG", () => {
    const system = createMemorySystem({ "figures/set/text.png": "not a picture" });
    system.writeFile("figures/set/a.png", encodePng(imageOf([0, 255])));

    expect(figurePixelProblem(system, "figures/set", plannedOf("a.png", [0, 254]))).toBe(
      `figures/set/a.png: its pixels differ from what the tool draws now; ${FIX}`,
    );
    expect(figurePixelProblem(system, "figures/set", plannedOf("none.png", [0]))).toBe(
      `figures/set/none.png: missing; ${FIX}`,
    );
    expect(figurePixelProblem(system, "figures/set", plannedOf("text.png", [0]))).toBe(
      `figures/set/text.png: not a PNG file: the signature is missing; ${FIX}`,
    );
  });
});

describe("committed figures are current", () => {
  const system = createSystemAccess(fileURLToPath(new URL("../../..", import.meta.url)));
  const sets = figureSets();

  it("has exactly the planned figures in every figure folder, no orphan and none missing", () => {
    expect(findFigureListProblems(system, sets)).toEqual([]);
  });

  it.each(
    sets.flatMap((set) =>
      set.figures.map((figure) => [`${set.directory}/${figure.fileName}`, set, figure] as const),
    ),
  )(
    "has %s with the pixels the tool draws now",
    (_path, set, figure) => {
      expect(figurePixelProblem(system, set.directory, figure)).toBeUndefined();
    },
    SLOW_TEST_MS,
  );
});
