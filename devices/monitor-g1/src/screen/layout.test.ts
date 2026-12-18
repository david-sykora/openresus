import { describe, expect, it } from "vitest";

import { LANDSCAPE_LAYOUT, PORTRAIT_LAYOUT, layoutOf } from "./layout.js";
import { regionOf } from "./regions.js";

import type { Rect, RegionName, StageLayout } from "./layout.js";

const SPEC_FILES = import.meta.glob<string>(
  "../../../../docs/devices/monitor-g1/01-stage-and-layout.md",
  { query: "?raw", import: "default", eager: true },
);
const SPEC = Object.values(SPEC_FILES).join("");

/** The rows of the layout tables of the specification: `| \`name\` | x | y | w | h | ... |`, by table letter. */
function specTables(): ReadonlyMap<string, ReadonlyMap<string, Rect>> {
  const tables = new Map<string, Map<string, Rect>>();
  let current: Map<string, Rect> | undefined;
  for (const line of SPEC.split("\n")) {
    const heading = /^Table ([LP])\d, /u.exec(line);
    if (heading?.[1] !== undefined) {
      current = tables.get(heading[1]) ?? new Map<string, Rect>();
      tables.set(heading[1], current);
    } else if (line.startsWith("## ")) {
      current = undefined;
    }
    const row =
      /^\|\s*`([A-Za-z0-9.]+)`\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|/u.exec(
        line,
      );
    if (current !== undefined && row !== null) {
      const [, name, x, y, width, height] = row;
      current.set(String(name), {
        x: Number(x),
        y: Number(y),
        width: Number(width),
        height: Number(height),
      });
    }
  }
  return tables;
}

const LAYOUTS: readonly (readonly [string, "L" | "P", StageLayout])[] = [
  ["landscape", "L", LANDSCAPE_LAYOUT],
  ["portrait", "P", PORTRAIT_LAYOUT],
];

/** The regions of the layout with their rectangle. */
function regionsOf(layout: StageLayout): readonly (readonly [string, Rect])[] {
  return Object.entries(layout.regions);
}

function contains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

function intersects(left: Rect, right: Rect): boolean {
  return (
    left.x < right.x + right.width &&
    right.x < left.x + left.width &&
    left.y < right.y + right.height &&
    right.y < left.y + left.height
  );
}

/** The touch targets of G1-STG-012. */
const TOUCH_TARGETS: readonly RegionName[] = [
  "ecg.leadPads",
  "ecg.leadII",
  "nibp.button",
  "defi.sync",
  "defi.energyDown",
  "defi.energyUp",
  "defi.charge",
  "defi.shock",
  "pace.rateDown",
  "pace.rateUp",
  "pace.curDown",
  "pace.curUp",
  "pace.button",
];

describe("MonitorG1 layout tables", () => {
  it("G1-STG-002 the landscape stage is 1280 x 720 and the portrait stage 390 x 844 px", () => {
    expect(LANDSCAPE_LAYOUT.stage).toEqual({ width: 1280, height: 720 });
    expect(PORTRAIT_LAYOUT.stage).toEqual({ width: 390, height: 844 });
    expect(layoutOf("landscape")).toBe(LANDSCAPE_LAYOUT);
    expect(layoutOf("portrait")).toBe(PORTRAIT_LAYOUT);
  });

  it.each(LAYOUTS)(
    "G1-STG-010 G1-STG-020 G1-STG-021 G1-STG-022 G1-STG-023 G1-STG-024 G1-STG-025 G1-STG-026 G1-STG-030 G1-STG-031 G1-STG-032 G1-STG-033 G1-STG-034 G1-STG-035 G1-STG-036 the %s layout is exactly the rows of the 7 layout tables of its stage in the specification",
    (_name, letter, layout) => {
      const table = specTables().get(letter);
      expect(table?.size).toBe(56);
      const regions = new Map(regionsOf(layout));
      expect(new Set(regions.keys())).toEqual(new Set(table?.keys()));
      for (const [name, rect] of table ?? []) {
        expect(regions.get(name), `${name} in ${layout.orientation}`).toEqual(rect);
      }
    },
  );

  it.each(LAYOUTS)(
    "G1-STG-011 in the %s stage every region lies inside the stage and no two regions overlap unless one contains the other",
    (_name, _letter, layout) => {
      const stage = layout.regions.stage;
      expect(stage).toEqual({ x: 0, y: 0, ...layout.stage });
      const regions = regionsOf(layout);
      for (const [name, rect] of regions) {
        expect(contains(stage, rect), `${name} is inside the stage`).toBe(true);
        expect(rect.width, `${name} has a width`).toBeGreaterThan(0);
        expect(rect.height, `${name} has a height`).toBeGreaterThan(0);
      }
      for (const [leftName, left] of regions) {
        for (const [rightName, right] of regions) {
          if (leftName < rightName && intersects(left, right)) {
            expect(
              contains(left, right) || contains(right, left),
              `${leftName} and ${rightName} overlap without containing each other`,
            ).toBe(true);
          }
        }
      }
    },
  );

  it.each(LAYOUTS)(
    "G1-STG-012 every touch target of the %s stage is at least 44 x 44 px",
    (_name, _letter, layout) => {
      for (const name of TOUCH_TARGETS) {
        const { width, height } = regionOf(layout, name);
        expect(width, `${name} width`).toBeGreaterThanOrEqual(44);
        expect(height, `${name} height`).toBeGreaterThanOrEqual(44);
      }
    },
  );

  it("G1-STG-012 the 44 px limit is tight: the narrowest targets are exactly 44 px in portrait and landscape", () => {
    expect(PORTRAIT_LAYOUT.regions["pace.rateDown"].width).toBe(44);
    expect(LANDSCAPE_LAYOUT.regions["pace.curUp"].height).toBe(44);
    expect(PORTRAIT_LAYOUT.regions["defi.energyDown"].height).toBe(44);
  });

  it.each(LAYOUTS)(
    "G1-STG-015 in the %s stage the value block of every vital row is right of its trace band, never below it",
    (_name, _letter, layout) => {
      const { regions } = layout;
      const pairs: readonly (readonly [RegionName, RegionName])[] = [
        ["ecg.trace", "ecg.number"],
        ["spo2.trace", "spo2.number"],
        ["co2.trace", "co2.number"],
      ];
      for (const [trace, value] of pairs) {
        expect(regionOf(layout, value).x, value).toBeGreaterThanOrEqual(
          regionOf(layout, trace).x + regionOf(layout, trace).width,
        );
      }
      expect(regions["nibp.number"].x).toBeGreaterThanOrEqual(
        regions["nibp.bar"].x + regions["nibp.bar"].width,
      );
      expect(regions["ecg.row"].y).toBeLessThan(regions["spo2.row"].y);
      expect(regions["spo2.row"].y).toBeLessThan(regions["co2.row"].y);
      expect(regions["co2.row"].y).toBeLessThan(regions["nibp.row"].y);
    },
  );

  it("G1-STG-017 the portrait screen stacks the four vital rows, then Defibrillation, then Pacing", () => {
    const { regions } = PORTRAIT_LAYOUT;
    expect(regions["nibp.row"].y + regions["nibp.row"].height).toBeLessThanOrEqual(
      regions["defi.block"].y,
    );
    expect(regions["defi.block"].y + regions["defi.block"].height).toBeLessThanOrEqual(
      regions["pace.block"].y,
    );
    for (const row of ["ecg.row", "spo2.row", "co2.row", "nibp.row"] as const) {
      expect(
        regionOf(PORTRAIT_LAYOUT, row).y + regionOf(PORTRAIT_LAYOUT, row).height,
      ).toBeLessThanOrEqual(regions.controlsColumn.y);
    }
  });

  it("G1-STG-017 the landscape screen has the vital rows in the left column and Defibrillation above Pacing in the right column", () => {
    const { regions } = LANDSCAPE_LAYOUT;
    expect(regions.vitalsColumn.x + regions.vitalsColumn.width).toBeLessThanOrEqual(
      regions.controlsColumn.x,
    );
    for (const row of ["ecg.row", "spo2.row", "co2.row", "nibp.row"] as const) {
      expect(contains(regions.vitalsColumn, regionOf(LANDSCAPE_LAYOUT, row)), row).toBe(true);
    }
    expect(contains(regions.controlsColumn, regions["defi.block"])).toBe(true);
    expect(contains(regions.controlsColumn, regions["pace.block"])).toBe(true);
    expect(regions["defi.block"].y + regions["defi.block"].height).toBeLessThan(
      regions["pace.block"].y,
    );
  });

  it("G1-STG-018 the landscape controls column is empty from y 530 to 708 and the portrait screen has no free area: the last block ends 8 px above the bottom edge", () => {
    const column = LANDSCAPE_LAYOUT.regions.controlsColumn;
    const pace = LANDSCAPE_LAYOUT.regions["pace.block"];
    expect(pace.y + pace.height).toBe(530);
    expect(column.y + column.height).toBe(708);
    const free: Rect = { x: column.x, y: 530, width: column.width, height: 708 - 530 };
    for (const [name, rect] of regionsOf(LANDSCAPE_LAYOUT)) {
      if (name !== "stage" && name !== "controlsColumn") {
        expect(intersects(rect, free), `${name} stays out of the free area`).toBe(false);
      }
    }
    const last = PORTRAIT_LAYOUT.regions["pace.block"];
    expect(last.y + last.height).toBe(PORTRAIT_LAYOUT.stage.height - 8);
  });

  it("G1-STG-030 nothing of the portrait screen is below y 844 or right of x 390, so it needs no scrolling", () => {
    for (const [name, rect] of regionsOf(PORTRAIT_LAYOUT)) {
      expect(rect.y + rect.height, `${name} bottom`).toBeLessThanOrEqual(844);
      expect(rect.x + rect.width, `${name} right`).toBeLessThanOrEqual(390);
    }
    expect(8 + 444 + 6 + 204 + 6 + 168 + 8).toBe(844);
    expect(PORTRAIT_LAYOUT.regions.vitalsColumn.height).toBe(444);
    expect(PORTRAIT_LAYOUT.regions["defi.block"].height).toBe(204);
    expect(PORTRAIT_LAYOUT.regions["pace.block"].height).toBe(168);
  });
});
