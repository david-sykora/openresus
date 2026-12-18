import { describe, expect, it } from "vitest";

import {
  FRONT_TEXT,
  boxOf,
  centreOf,
  elementById,
  extentOfData,
  numberAttribute,
  parseSvg,
  pathCommands,
  pathExtent,
} from "./art.test-support.js";
import { LAMP_LENS_PATH } from "./front-panel/geometry.js";

import type { Box } from "./art.test-support.js";

const FRONT = parseSvg(FRONT_TEXT);

/** The groups of the art in drawing order (D3-CTL-001). */
const GROUP_IDS = [
  "housing",
  "alarm-lamp",
  "glass",
  "left-keys",
  "status-window",
  "soft-keys",
  "key-row",
  "nav-knob",
  "therapy-column",
];

/** The shapes of the group `housing` in drawing order (D3-CTL-009). */
const HOUSING_IDS: readonly string[] = [
  "housing-body",
  "housing-crease",
  "base-skirt",
  "grille-slot-1",
  "grille-slot-2",
  "grille-slot-3",
  "grille-slot-4",
  "grille-slot-5",
  "grille-slot-6",
  "front-panel",
];

/** The tolerance of the structure rows of D3-CTL-008 and D3-CTL-009 in art units. */
const STRUCTURE_TOLERANCE_UNITS = 1;

/** Largest size of the art file in bytes: under 90 kB. */
const MAX_ART_BYTES = 90_000;

/** The labels of D3-CTL-004 with the id of the path of each. */
const LABELS: readonly (readonly [string, string])[] = [
  ["label-nibp", "NIBP"],
  ["label-alarm-pause", "Alarm Pause"],
  ["label-event", "Event"],
  ["label-menu", "Menu"],
  ["label-monitor", "Monitor"],
  ["label-off", "Off"],
  ["label-pacer", "Pacer"],
  ["label-aed", "AED"],
  ["label-1", "1"],
  ["label-manual-defib", "Manual Defib"],
  ["label-energy-select", "Energy Select"],
  ["label-minus", "-"],
  ["label-plus", "+"],
  ["label-2", "2"],
  ["label-charge", "Charge"],
  ["label-3", "3"],
  ["label-shock", "Shock"],
];

/** The fills D3-CTL-003 names, by the id of the element that carries each. */
const NAMED_FILLS: readonly (readonly [string, string])[] = [
  ["housing-body", "#D3D6D8"],
  ["front-panel", "#475769"],
  ["key-strip", "#46576A"],
  ["nav-knob-recess", "#46576A"],
  ["left-key-tab", "#D3D6D8"],
  ["key-lead", "#A5BCCE"],
  ["key-gain", "#A5BCCE"],
  ["key-nibp", "#99B4C6"],
  ["key-alarm-pause", "#BCC5CA"],
  ["key-event", "#99B4C6"],
  ["key-menu", "#99B4C6"],
  ["key-soft1", "#99B4C6"],
  ["key-soft2", "#99B4C6"],
  ["key-soft3", "#99B4C6"],
  ["nav-knob-body", "#97B5C5"],
  ["nav-knob-dial", "#A9C2D0"],
  ["status-window-body", "#1E2328"],
  ["therapy-frame", "#FFFFFF"],
  ["tile-mode", "#475769"],
  ["tile-charge", "#475769"],
  ["tile-shock", "#475769"],
  ["tile-mode-light", "#DDE1E3"],
  ["tile-mode-strip", "#DDE1E3"],
  ["tile-mode-band", "#4B9AF6"],
  ["label-manual-block", "#4B9AF6"],
  ["mode-knob-ring", "#E8ECEE"],
  ["mode-knob-cap", "#6F95A8"],
  ["mode-knob-bar", "#9DBFCC"],
  ["mode-knob-dot", "#F28C28"],
  ["energy-surround", "#E8ECEE"],
  ["key-energy-down", "#9DB6CA"],
  ["key-energy-up", "#9DB6CA"],
  ["key-charge-bezel", "#E8ECEE"],
  ["key-charge", "#DCDB6E"],
  ["key-shock-ring", "#E8ECEE"],
  ["key-shock", "#EE6C1B"],
];

/** The angle of each detent mark in degrees clockwise from 12 o'clock (D3-CTL-004, 01 "Mode knob"). */
const DETENT_ANGLES: readonly (readonly [string, number])[] = [
  ["manual", 270],
  ["monitor", 315],
  ["off", 0],
  ["pacer", 45],
  ["aed", 90],
];

/** The labels of tile 1 that a detent mark must not touch. */
const TILE_ONE_LABELS: readonly string[] = [
  "label-monitor",
  "label-off",
  "label-pacer",
  "label-aed",
  "label-1",
  "label-manual-defib",
  "label-energy-select",
];

/** The shapes of the art that draw something (every descendant of a group except the group itself). */
function shapes(): readonly Element[] {
  return [...FRONT.querySelectorAll("rect, ellipse, path")].filter(
    (shape) => shape.closest("defs") === null,
  );
}

/** The group that a shape belongs to. */
function groupOf(shape: Element): string | undefined {
  return shape.parentElement?.id;
}

/** The fill of an element by id. */
function fillOf(id: string): string | null {
  return elementById(FRONT, id).getAttribute("fill");
}

/** An attribute of an element by id. */
function attributeOf(id: string, name: string): string | null {
  return elementById(FRONT, id).getAttribute(name);
}

/** A grey colour has nearly equal red, green and blue values. */
const GREY_SPREAD = 24;

function isGrey(colour: string | null): boolean {
  const hex = (colour ?? "").replace("#", "");
  const channels = [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  return Math.max(...channels) - Math.min(...channels) <= GREY_SPREAD;
}

/** A value of the art against its target, in art units (a row of the "Art geometry" table). */
function within(actual: number, expected: number, tolerance: number, label: string): void {
  expect(
    Math.abs(actual - expected),
    `${label}: ${String(actual)} vs ${String(expected)}`,
  ).toBeLessThanOrEqual(tolerance);
}

/** The box of a shape of the art as x, y, width and height. */
function frameOf(id: string): readonly [number, number, number, number] {
  const box = boxOf(elementById(FRONT, id));
  return [box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY];
}

describe("MonitorD3 device art", () => {
  it("D3-CTL-001 draws the nine groups (the housing and the eight element groups) in this order, each with its neutral id", () => {
    const root = FRONT.documentElement;
    expect(root.getAttribute("viewBox")).toBe("0 0 1000 830");
    const groups = [...root.children].filter((child) => child.tagName === "g");
    expect(groups.map((group) => group.id)).toEqual(GROUP_IDS);
    expect(
      [...root.children].filter((child) => child.tagName !== "g").map((c) => c.tagName),
    ).toEqual(["defs"]);
  });

  it("D3-CTL-001 draws the alarm lamp at the top centre, the glass, the lead key above the gain key at the left edge of the glass", () => {
    const lens = boxOf(elementById(FRONT, "alarm-lamp-lens"));
    within((lens.minX + lens.maxX) / 2, 500, 1, "lens centre x");
    expect(lens.minY).toBe(0);
    const glass = boxOf(elementById(FRONT, "glass-body"));
    const lead = boxOf(elementById(FRONT, "key-lead"));
    const gain = boxOf(elementById(FRONT, "key-gain"));
    expect(lead.maxX).toBeLessThan(glass.minX);
    expect(gain.maxX).toBeLessThan(glass.minX);
    expect(lead.maxY).toBeLessThan(gain.minY);
    expect(lead.minY).toBeGreaterThanOrEqual(glass.minY);
    expect(gain.maxY).toBeLessThanOrEqual(glass.maxY);
  });

  it("D3-CTL-001 draws the status window with four indicator glyphs under the glass at the left", () => {
    const window = boxOf(elementById(FRONT, "status-window-body"));
    const glass = boxOf(elementById(FRONT, "glass-body"));
    expect(window.minY).toBeGreaterThan(glass.maxY);
    expect(window.minX).toBeLessThan((glass.minX + glass.maxX) / 2);
    const glyphs = [...elementById(FRONT, "status-window").querySelectorAll("path")];
    expect(glyphs.map((glyph) => glyph.id)).toEqual([
      "glyph-ac",
      "glyph-battery",
      "glyph-service",
      "glyph-ok",
    ]);
  });

  it("D3-CTL-001 draws three soft keys under the glass at the right, each with a thin tick line up towards its label slot", () => {
    const glass = boxOf(elementById(FRONT, "glass-body"));
    for (const number of [1, 2, 3]) {
      const key = elementById(FRONT, `key-soft${String(number)}`);
      const tick = elementById(FRONT, `soft${String(number)}-tick`);
      const keyBox = boxOf(key);
      const tickBox = boxOf(tick);
      expect(keyBox.minY, key.id).toBeGreaterThan(glass.maxY);
      expect(tickBox.minY, tick.id).toBeLessThan(keyBox.minY);
      expect(tickBox.maxY, tick.id).toBeLessThanOrEqual(keyBox.minY);
      expect((tickBox.minX + tickBox.maxX) / 2, tick.id).toBe((keyBox.minX + keyBox.maxX) / 2);
      expect(Number(tick.getAttribute("stroke-width")), tick.id).toBeLessThanOrEqual(3);
    }
  });

  it("D3-CTL-001 draws the key row, the navigation knob right of it and the therapy column with three tiles", () => {
    const keys = ["key-nibp", "key-alarm-pause", "key-event", "key-menu"].map((id) =>
      boxOf(elementById(FRONT, id)),
    );
    const sortedByX = [...keys].sort((left, right) => left.minX - right.minX);
    expect(sortedByX).toEqual(keys);
    const knob = boxOf(elementById(FRONT, "nav-knob-body"));
    const lastKey = keys.at(-1);
    expect(knob.minX).toBeGreaterThan(lastKey?.maxX ?? Number.POSITIVE_INFINITY);
    const frame = boxOf(elementById(FRONT, "therapy-frame"));
    expect(frame.minX).toBeGreaterThan(knob.maxX);
    const tiles = ["tile-mode", "tile-charge", "tile-shock"].map((id) =>
      boxOf(elementById(FRONT, id)),
    );
    for (const tile of tiles) {
      expect(tile.minX).toBeGreaterThan(frame.minX);
      expect(tile.maxX).toBeLessThan(frame.maxX);
      expect(tile.minY).toBeGreaterThan(frame.minY);
      expect(tile.maxY).toBeLessThan(frame.maxY);
    }
    expect(tiles[0]?.maxY).toBeLessThan(tiles[1]?.minY ?? 0);
    expect(tiles[1]?.maxY).toBeLessThan(tiles[2]?.minY ?? 0);
  });

  it("D3-CTL-001 D3-CTL-008 one dark field encloses the glass, the controls under it and the therapy column", () => {
    const field = boxOf(elementById(FRONT, "front-panel"));
    const enclosed = [
      "screen-module",
      "glass-body",
      "status-window-body",
      "key-soft1",
      "key-soft3",
      "key-strip",
      "key-nibp",
      "key-menu",
      "nav-knob-recess",
      "nav-knob-body",
      "therapy-frame",
    ];
    for (const id of enclosed) {
      const box = boxOf(elementById(FRONT, id));
      expect(box.minX, id).toBeGreaterThanOrEqual(field.minX);
      expect(box.maxX, id).toBeLessThanOrEqual(field.maxX);
      expect(box.minY, id).toBeGreaterThanOrEqual(field.minY);
      expect(box.maxY, id).toBeLessThanOrEqual(field.maxY);
    }
    // The two small keys sit on the light tab of the housing, which reaches over the left edge of the field (D3-CTL-015).
    const tab = boxOf(elementById(FRONT, "left-key-tab"));
    expect(tab.minX).toBeLessThan(field.minX);
    expect(tab.maxX).toBeGreaterThan(field.minX);
    for (const id of ["key-lead", "key-gain"]) {
      const key = boxOf(elementById(FRONT, id));
      expect(key.minX, id).toBeGreaterThanOrEqual(tab.minX);
      expect(key.maxX, id).toBeLessThanOrEqual(tab.maxX);
      expect(key.minY, id).toBeGreaterThanOrEqual(tab.minY);
      expect(key.maxY, id).toBeLessThanOrEqual(tab.maxY);
    }
  });

  it("D3-CTL-001 holds no label text, font, raster, filter, metadata or embedded data", () => {
    expect(
      FRONT.querySelectorAll("text, tspan, image, filter, style, metadata, title, desc, use"),
    ).toHaveLength(0);
    expect(FRONT_TEXT).not.toMatch(/font-|data:|base64|<script|xlink:href|href=/u);
    expect(FRONT_TEXT).not.toMatch(/var\(|currentColor|class=|style=/u);
    expect(new TextEncoder().encode(FRONT_TEXT).length).toBeLessThan(MAX_ART_BYTES);
  });

  it("D3-CTL-002 draws nothing outside the nine groups and no part that the specification leaves out", () => {
    for (const shape of shapes()) {
      expect(GROUP_IDS, shape.id).toContain(groupOf(shape));
    }
    const ids = shapes().map((shape) => shape.id);
    for (const part of [
      "handle",
      "paddle",
      "microphone",
      "connector",
      "port",
      "recorder",
      "logo",
      "badge",
      "name",
    ]) {
      expect(
        ids.filter((id) => id.includes(part)),
        part,
      ).toEqual([]);
    }
    const texts = shapes().flatMap((shape) => shape.getAttribute("data-text") ?? []);
    expect([...texts].sort()).toEqual(LABELS.map(([, text]) => text).sort());
  });

  it("D3-CTL-002 D3-CTL-009 keeps the bezel area at the top of the housing plain apart from the alarm lamp lens; the housing group holds exactly the shell, the crease, the skirt, the six grille slots and the field", () => {
    const housing = [...elementById(FRONT, "housing").querySelectorAll("*")].map(
      (shape) => shape.id,
    );
    expect(housing).toEqual(HOUSING_IDS);
    const lamp = [...elementById(FRONT, "alarm-lamp").querySelectorAll("*")].map(
      (shape) => shape.id,
    );
    expect(lamp).toEqual(["alarm-lamp-lens"]);
  });

  it.each(NAMED_FILLS)("D3-CTL-003 fills %s with %s", (id, fill) => {
    expect(fillOf(id)).toBe(fill);
  });

  it("D3-CTL-003 D3-CTL-074 draws the Alarm Pause cap #BCC5CA with a 2-unit rim #D9BBA6 and no separate ring, the therapy column framed in white", () => {
    expect(FRONT.getElementById("alarm-pause-ring")).toBeNull();
    expect(attributeOf("key-alarm-pause", "stroke")).toBe("#D9BBA6");
    expect(attributeOf("key-alarm-pause", "stroke-width")).toBe("2");
    for (const id of ["key-nibp", "key-event", "key-menu"]) {
      expect(attributeOf(id, "stroke"), id).toBeNull();
    }
    expect(fillOf("therapy-frame")).toBe("#FFFFFF");
  });

  it.each(LABELS)(
    "D3-CTL-004 draws the label %s as an outline path with the data-text %s",
    (id, text) => {
      const label = elementById(FRONT, id);
      expect(label.tagName).toBe("path");
      expect(label.getAttribute("data-text")).toBe(text);
      expect(label.getAttribute("d")?.startsWith("M")).toBe(true);
      expect(label.getAttribute("d")).toMatch(/Z$/u);
    },
  );

  it("D3-CTL-004 prints the key row labels, AED, the 1, Manual Defib, Energy Select, 2, Charge, 3 and Shock in white, Monitor, Off and Pacer dark #26313C and the energy key signs dark", () => {
    for (const id of [
      "label-nibp",
      "label-alarm-pause",
      "label-event",
      "label-menu",
      "label-aed",
      "label-1",
      "label-manual-defib",
      "label-energy-select",
      "label-2",
      "label-charge",
      "label-3",
      "label-shock",
    ]) {
      expect(fillOf(id), id).toBe("#FFFFFF");
    }
    for (const id of ["label-monitor", "label-off", "label-pacer"]) {
      expect(fillOf(id), id).toBe("#26313C");
    }
    for (const id of ["label-minus", "label-plus"]) {
      expect(isGrey(fillOf(id)), id).toBe(true);
      expect(fillOf(id), id).toBe("#26313C");
    }
  });

  it("D3-CTL-004 D3-CTL-015 draws tile 1 as a light zone over the whole width down to y 173, a full-width blue band 173..229, the blue block at the left down to y 302 and a light strip at the right under the band, with no pill behind a label", () => {
    expect(frameOf("tile-mode-light")).toEqual([694, 93, 235, 80]);
    expect(frameOf("tile-mode-band")).toEqual([694, 173, 235, 56]);
    expect(frameOf("label-manual-block")).toEqual([694, 173, 81, 129]);
    expect(frameOf("tile-mode-strip")).toEqual([775, 229, 154, 15]);
    expect(FRONT.querySelectorAll('[id$="-band"][id^="label-"]')).toHaveLength(0);
    const block = boxOf(elementById(FRONT, "label-manual-block"));
    const one = boxOf(elementById(FRONT, "label-1"));
    const text = boxOf(elementById(FRONT, "label-manual-defib"));
    for (const box of [one, text]) {
      expect(box.minX).toBeGreaterThanOrEqual(block.minX);
      expect(box.maxX).toBeLessThanOrEqual(block.maxX);
      expect(box.minY).toBeGreaterThanOrEqual(block.minY);
      expect(box.maxY).toBeLessThanOrEqual(block.maxY);
    }
  });

  it.each(DETENT_ANGLES)(
    "D3-CTL-004 draws an orange detent mark for %s at %i degrees on the ring of the mode knob (r 62 to 70, stroke 5)",
    (position, angle) => {
      const mark = elementById(FRONT, `detent-${position}`);
      expect(mark.getAttribute("stroke")).toBe("#F28C28");
      expect(mark.getAttribute("stroke-width")).toBe("5");
      expect(mark.getAttribute("data-angle")).toBe(String(angle));
      const knob = centreOf(elementById(FRONT, "mode-knob-cap"));
      const middle = centreOf(mark);
      const measured = (Math.atan2(middle.x - knob.x, knob.y - middle.y) * 180) / Math.PI;
      expect((measured + 360) % 360).toBeCloseTo(angle, 0);
      within(Math.hypot(middle.x - knob.x, middle.y - knob.y), 66, 1, `${position} radius`);
      const [from, to] = [...(mark.getAttribute("d") ?? "").matchAll(/-?\d+\.?\d*/gu)]
        .map((match) => Number(match[0]))
        .reduce<number[][]>((pairs, value, at) => {
          if (at % 2 === 0) {
            pairs.push([value]);
          } else {
            pairs.at(-1)?.push(value);
          }
          return pairs;
        }, []);
      within(Math.hypot((from?.[0] ?? 0) - knob.x, (from?.[1] ?? 0) - knob.y), 62, 0.1, "inner");
      within(Math.hypot((to?.[0] ?? 0) - knob.x, (to?.[1] ?? 0) - knob.y), 70, 0.1, "outer");
    },
  );

  it.each(DETENT_ANGLES)(
    "D3-CTL-004 the detent mark for %s, with its round caps, touches no label of tile 1",
    (position) => {
      const mark = boxOf(elementById(FRONT, `detent-${position}`));
      const reach = Number(attributeOf(`detent-${position}`, "stroke-width")) / 2;
      for (const id of TILE_ONE_LABELS) {
        const label = boxOf(elementById(FRONT, id));
        const apartX = Math.max(label.minX - (mark.maxX + reach), mark.minX - reach - label.maxX);
        const apartY = Math.max(label.minY - (mark.maxY + reach), mark.minY - reach - label.maxY);
        expect(Math.max(apartX, apartY), `${position} against ${id}`).toBeGreaterThan(0);
      }
    },
  );

  it("D3-CTL-004 centres each label of tile 1 on its point within 2 units: Monitor 731, 115, Off 811, 103, Pacer 902, 113, AED 907, 191, the 1 on 714, 205", () => {
    const targets: readonly (readonly [string, number, number])[] = [
      ["label-monitor", 731, 115],
      ["label-off", 811, 103],
      ["label-pacer", 902, 113],
      ["label-aed", 907, 191],
      ["label-1", 714, 205],
    ];
    for (const [id, x, y] of targets) {
      const centre = centreOf(elementById(FRONT, id));
      within(centre.x, x, 2, `${id} x`);
      within(centre.y, y, 2, `${id} y`);
    }
  });

  it("D3-CTL-004 sizes the outlines to the table: the cap of AED 13, of the 1 about 50, of the 2 and 3 about 45 (within 4)", () => {
    const heights: readonly (readonly [string, number, number])[] = [
      ["label-aed", 13, 2],
      ["label-1", 50, 4],
      ["label-2", 45, 4],
      ["label-3", 45, 4],
    ];
    for (const [id, cap, tolerance] of heights) {
      const box = boxOf(elementById(FRONT, id));
      within(box.maxY - box.minY, cap, tolerance, `${id} height`);
    }
  });

  it("D3-CTL-004 draws Manual Defib horizontally in two lines, white, left edge x 700, baselines 268 and 290", () => {
    const label = elementById(FRONT, "label-manual-defib");
    const letters = (label.getAttribute("d") ?? "")
      .split(/(?=M)/u)
      .map((data) => extentOfData(data));
    const first = letters.filter((box) => box.maxY < 272);
    const second = letters.filter((box) => box.maxY >= 272);
    expect(first.length).toBeGreaterThan(0);
    expect(second.length).toBeGreaterThan(0);
    for (const [line, baseline] of [
      [first, 268],
      [second, 290],
    ] as const) {
      within(Math.min(...line.map((box) => box.minX)), 700, 1, "left edge");
      within(Math.max(...line.map((box) => box.maxY)), baseline, 1, "baseline");
    }
    const box = boxOf(label);
    expect(box.maxX - box.minX).toBeGreaterThan(box.maxY - box.minY);
    within(box.minY, 268 - 12, 2, "cap top of the first line");
  });

  it("D3-CTL-004 draws Energy Select 112 wide (within 4) centred on 848, 285, with the signs - and + as 16 x 2.5 bars centred on 822, 332 and 880, 332", () => {
    const select = boxOf(elementById(FRONT, "label-energy-select"));
    within(select.maxX - select.minX, 112, 4, "Energy Select width");
    within((select.minX + select.maxX) / 2, 848, 2, "Energy Select x");
    within(centreOf(elementById(FRONT, "label-energy-select")).y, 285, 6, "Energy Select y");
    const minus = boxOf(elementById(FRONT, "label-minus"));
    expect([minus.maxX - minus.minX, minus.maxY - minus.minY]).toEqual([16, 2.5]);
    expect(centreOf(elementById(FRONT, "label-minus"))).toEqual({ x: 822, y: 332 });
    const plus = boxOf(elementById(FRONT, "label-plus"));
    expect([plus.maxX - plus.minX, plus.maxY - plus.minY]).toEqual([16, 16]);
    expect(centreOf(elementById(FRONT, "label-plus"))).toEqual({ x: 880, y: 332 });
    const bars = (elementById(FRONT, "label-plus").getAttribute("d") ?? "")
      .split(/(?=M)/u)
      .map((data) => extentOfData(data));
    expect(
      bars.map((bar) =>
        [bar.maxX - bar.minX, bar.maxY - bar.minY].sort((left, right) => left - right),
      ),
    ).toEqual([
      [2.5, 16],
      [2.5, 16],
    ]);
  });

  it("D3-CTL-004 draws 2 Charge left of the Charge key and 3 Shock left of the Shock key: the 2 and 3 at x 704..725 on the baselines 471 and 600, Charge 58 wide from x 739, Shock 47 wide from x 740 (within 4)", () => {
    const rows: readonly (readonly [string, number, number, number, number])[] = [
      ["label-2", 704, 21, 471, 2],
      ["label-3", 704, 21, 600, 2],
      ["label-charge", 739, 58, 467, 6],
      ["label-shock", 740, 47, 598, 6],
    ];
    for (const [id, left, width, baseline, baselineTolerance] of rows) {
      const box = boxOf(elementById(FRONT, id));
      within(box.minX, left, 4, `${id} left`);
      within(box.maxX - box.minX, width, 4, `${id} width`);
      within(box.maxY, baseline, baselineTolerance, `${id} baseline`);
    }
    for (const [number, name, key] of [
      ["label-2", "label-charge", "key-charge-bezel"],
      ["label-3", "label-shock", "key-shock-ring"],
    ] as const) {
      expect(boxOf(elementById(FRONT, number)).maxX, number).toBeLessThan(
        boxOf(elementById(FRONT, name)).minX,
      );
      expect(boxOf(elementById(FRONT, name)).maxX, name).toBeLessThan(
        boxOf(elementById(FRONT, key)).minX,
      );
    }
  });

  it("D3-CTL-004 centres the key row labels over their caps at y 557 within 1 unit, above the cap", () => {
    for (const [label, cap] of [
      ["label-nibp", "key-nibp"],
      ["label-alarm-pause", "key-alarm-pause"],
      ["label-event", "key-event"],
      ["label-menu", "key-menu"],
    ] as const) {
      const centre = centreOf(elementById(FRONT, label));
      within(centre.x, centreOf(elementById(FRONT, cap)).x, 1, `${label} x`);
      within(centre.y, 557, 1, `${label} y`);
      expect(boxOf(elementById(FRONT, label)).maxY, label).toBeLessThan(
        boxOf(elementById(FRONT, cap)).minY,
      );
    }
  });

  it("D3-CTL-005 draws the key symbols as line paths: lead, gain, NIBP, Alarm Pause, Event, Menu and a chevron on each soft key", () => {
    const symbols = [
      "glyph-lead",
      "glyph-gain",
      "glyph-nibp",
      "glyph-alarm-pause",
      "glyph-event",
      "glyph-menu",
      "glyph-soft1",
      "glyph-soft2",
      "glyph-soft3",
    ];
    for (const id of symbols) {
      const glyph = elementById(FRONT, id);
      expect(glyph.tagName, id).toBe("path");
      expect(glyph.getAttribute("fill"), id).toBe("none");
      expect(Number(glyph.getAttribute("stroke-width")), id).toBeGreaterThan(0);
      expect(glyph.getAttribute("data-text"), id).toBeNull();
    }
    expect(elementById(FRONT, "glyph-soft1").getAttribute("d")).toMatch(/^M[^M]*$/u);
    expect(elementById(FRONT, "glyph-lead").getAttribute("d")?.match(/M/gu)).toHaveLength(3);
  });

  it("D3-CTL-005 draws the gain symbol as a square pulse and the lead symbol as the glyph I II", () => {
    const gain = elementById(FRONT, "glyph-gain").getAttribute("d") ?? "";
    expect(gain).toBe("M39 209.5L45 209.5L45 196.5L59 196.5L59 209.5L65 209.5");
    const lead = boxOf(elementById(FRONT, "glyph-lead"));
    expect(lead.maxX - lead.minX).toBeGreaterThan(15);
  });

  it("D3-CTL-005 centres every symbol on its cap within 1 unit and draws each soft-key chevron 16 units wide with the stroke 3", () => {
    const pairs: readonly (readonly [string, string])[] = [
      ["glyph-lead", "key-lead"],
      ["glyph-gain", "key-gain"],
      ["glyph-nibp", "key-nibp"],
      ["glyph-alarm-pause", "key-alarm-pause"],
      ["glyph-event", "key-event"],
      ["glyph-menu", "key-menu"],
      ["glyph-soft1", "key-soft1"],
      ["glyph-soft2", "key-soft2"],
      ["glyph-soft3", "key-soft3"],
      ["glyph-shock", "key-shock"],
    ];
    for (const [glyph, cap] of pairs) {
      const symbol = centreOf(elementById(FRONT, glyph));
      const key = centreOf(elementById(FRONT, cap));
      within(symbol.x, key.x, 1, `${glyph} x`);
      within(symbol.y, key.y, 1, `${glyph} y`);
    }
    for (const number of [1, 2, 3]) {
      const chevron = elementById(FRONT, `glyph-soft${String(number)}`);
      const box = boxOf(chevron);
      expect(box.maxX - box.minX).toBe(16);
      expect(chevron.getAttribute("stroke-width")).toBe("3");
    }
  });

  it("D3-CTL-005 draws the Shock key symbol as a black lightning bolt of about 15 x 36 units inside the 37-unit face", () => {
    const bolt = elementById(FRONT, "glyph-shock");
    expect(bolt.getAttribute("fill")).toBe("#000000");
    const box = boxOf(bolt);
    within(box.maxX - box.minX, 15, 1, "bolt width");
    within(box.maxY - box.minY, 36, 1, "bolt height");
    const key = boxOf(elementById(FRONT, "key-shock"));
    expect(box.minX).toBeGreaterThan(key.minX);
    expect(box.maxX).toBeLessThan(key.maxX);
    expect(box.minY).toBeGreaterThan(key.minY);
    expect(box.maxY).toBeLessThan(key.maxY);
    expect(bolt.getAttribute("d")?.match(/L/gu)).toHaveLength(5);
  });

  it("D3-CTL-006 draws every indicator unlit: the lamp lens off-white, the status window glyphs grey", () => {
    expect(fillOf("alarm-lamp-lens")).toBe("#E6E8E9");
    for (const id of ["glyph-ac", "glyph-battery", "glyph-service", "glyph-ok"]) {
      const glyph = elementById(FRONT, id);
      expect(glyph.getAttribute("fill"), id).toBe("none");
      expect(isGrey(glyph.getAttribute("stroke")), id).toBe(true);
    }
  });

  it("D3-CTL-006 draws the glass black", () => {
    expect(fillOf("glass-body")).toBe("#000000");
  });

  it("D3-CTL-006 draws the mode knob at off: the white ring r 69, the cap r 59 (#6F95A8, edge #557A8C 2), the bar 22 x 114 vertical and the orange dot r 4 at 12 o'clock, all around 810, 185", () => {
    const ring = elementById(FRONT, "mode-knob-ring");
    expect(ring.tagName).toBe("ellipse");
    expect([
      numberAttribute(ring, "rx"),
      numberAttribute(ring, "cx"),
      numberAttribute(ring, "cy"),
    ]).toEqual([69, 810, 185]);
    const cap = elementById(FRONT, "mode-knob-cap");
    expect(cap.tagName).toBe("ellipse");
    expect(numberAttribute(cap, "rx")).toBe(59);
    expect(numberAttribute(cap, "ry")).toBe(59);
    expect(numberAttribute(cap, "cx")).toBe(810);
    expect(numberAttribute(cap, "cy")).toBe(185);
    expect(cap.getAttribute("stroke")).toBe("#557A8C");
    expect(cap.getAttribute("stroke-width")).toBe("2");
    const bar = elementById(FRONT, "mode-knob-bar");
    expect(frameOf("mode-knob-bar")).toEqual([799, 128, 22, 114]);
    expect(numberAttribute(bar, "rx")).toBe(11);
    const dot = elementById(FRONT, "mode-knob-dot");
    expect([
      numberAttribute(dot, "rx"),
      numberAttribute(dot, "cx"),
      numberAttribute(dot, "cy"),
    ]).toEqual([4, 810, 139]);
    for (const gone of ["mode-knob-grip", "mode-knob-pointer", "mode-knob-hub"]) {
      expect(FRONT.getElementById(gone), gone).toBeNull();
    }
  });

  it("D3-CTL-007 has no palette dependency: no style, class, custom property or gradient on a control, only fixed colours", () => {
    const fills = shapes().map((shape) => shape.getAttribute("fill") ?? "none");
    for (const fill of fills) {
      expect(fill, fill).toMatch(/^(none|#[0-9A-F]{6}|url\(#housing-crease-gradient\))$/u);
    }
    expect(FRONT.querySelectorAll("linearGradient, radialGradient")).toHaveLength(1);
  });
});

/** A row of the surround tables of D3-CTL-015 and D3-CTL-016: the art id and its box in art units. */
interface ZoneRow {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The surrounds of D3-CTL-015 (each value within 1 unit). */
const SURROUND_ROWS: readonly ZoneRow[] = [
  { id: "key-strip", x: 111, y: 538, width: 419, height: 87 },
  { id: "nav-knob-recess", x: 530, y: 527, width: 120, height: 120 },
  { id: "left-key-tab", x: 0, y: 105, width: 90, height: 124 },
  { id: "energy-surround", x: 788, y: 301, width: 119, height: 62 },
  { id: "key-charge-bezel", x: 810, y: 405, width: 84, height: 84 },
  { id: "key-charge", x: 815, y: 410, width: 74, height: 74 },
  { id: "key-shock-ring", x: 808, y: 528, width: 92, height: 92 },
  { id: "key-shock", x: 817, y: 537, width: 74, height: 74 },
  { id: "mode-knob-ring", x: 741, y: 116, width: 138, height: 138 },
  { id: "tile-mode-light", x: 694, y: 93, width: 235, height: 80 },
  { id: "tile-mode-band", x: 694, y: 173, width: 235, height: 56 },
  { id: "label-manual-block", x: 694, y: 173, width: 81, height: 129 },
  { id: "tile-mode-strip", x: 775, y: 229, width: 154, height: 15 },
  { id: "screen-module", x: 95, y: 85, width: 585, height: 427 },
  { id: "glass-bevel", x: 107, y: 89, width: 569, height: 331 },
  { id: "nav-knob-body", x: 543.5, y: 540.5, width: 93, height: 93 },
  { id: "key-nibp", x: 133, y: 569, width: 70, height: 34 },
  { id: "key-alarm-pause", x: 235, y: 569, width: 70, height: 34 },
  { id: "key-event", x: 335, y: 569, width: 70, height: 34 },
  { id: "key-menu", x: 436, y: 569, width: 70, height: 34 },
  { id: "key-lead", x: 24, y: 111, width: 56, height: 44 },
  { id: "key-gain", x: 24, y: 181, width: 56, height: 44 },
];

describe("MonitorD3 device art: the surrounds and the screen module", () => {
  it.each(SURROUND_ROWS)(
    "D3-CTL-015 D3-CTL-016 draws $id at x $x, y $y, $width x $height units within 1 unit",
    (row) => {
      const [x, y, width, height] = frameOf(row.id);
      within(x, row.x, 1, `${row.id} x`);
      within(y, row.y, 1, `${row.id} y`);
      within(width, row.width, 1, `${row.id} width`);
      within(height, row.height, 1, `${row.id} height`);
    },
  );

  it("D3-CTL-015 rounds the surrounds as listed: the strip rx 10, the energy surround rx 31, the Charge bezel rx 10 with the face rx 7, the tab corners r 12 at the right, the light zone corners r 10 at the top, the blue block r 6 at the bottom right", () => {
    for (const [id, radius] of [
      ["key-strip", 10],
      ["energy-surround", 31],
      ["key-charge-bezel", 10],
      ["key-charge", 7],
    ] as const) {
      expect(numberAttribute(elementById(FRONT, id), "rx"), id).toBe(radius);
    }
    const radii = (id: string): readonly number[] =>
      pathCommands(elementById(FRONT, id))
        .filter((command) => command.command === "A")
        .map((command) => command.values[0] ?? Number.NaN);
    expect(radii("left-key-tab")).toEqual([12, 12]);
    expect(radii("tile-mode-light")).toEqual([10, 10]);
    expect(radii("label-manual-block")).toEqual([6]);
  });

  it("D3-CTL-015 draws the key strip with the darker 1.5-unit top edge #39475A and lets the navigation knob recess r 60 around 590, 587 touch the strip", () => {
    const edge = elementById(FRONT, "key-strip-edge");
    expect(edge.getAttribute("stroke")).toBe("#39475A");
    expect(edge.getAttribute("stroke-width")).toBe("1.5");
    const strip = boxOf(elementById(FRONT, "key-strip"));
    within(boxOf(edge).minY, strip.minY, 1, "edge on the top of the strip");
    const recess = boxOf(elementById(FRONT, "nav-knob-recess"));
    expect(centreOf(elementById(FRONT, "nav-knob-recess"))).toEqual({ x: 590, y: 587 });
    within(recess.minX, strip.maxX, 1, "recess touches the strip");
    for (const id of ["nav-knob-body", "nav-knob-dial"]) {
      expect(centreOf(elementById(FRONT, id)), id).toEqual({ x: 590, y: 587 });
    }
    expect(fillOf("key-strip")).toBe(fillOf("nav-knob-recess"));
    expect(FRONT.getElementById("nav-knob-notch")).toBeNull();
  });

  it("D3-CTL-015 draws the white double pill, the Charge bezel and the Shock ring in one white #E8ECEE, the faces with their edges", () => {
    for (const id of ["energy-surround", "key-charge-bezel", "key-shock-ring", "mode-knob-ring"]) {
      expect(fillOf(id), id).toBe("#E8ECEE");
    }
    expect([
      attributeOf("key-charge", "stroke"),
      attributeOf("key-charge", "stroke-width"),
    ]).toEqual(["#BCBA52", "1"]);
    expect([attributeOf("key-shock", "stroke"), attributeOf("key-shock", "stroke-width")]).toEqual([
      "#C45812",
      "2",
    ]);
    for (const id of ["key-energy-down", "key-energy-up"]) {
      const radii = pathCommands(elementById(FRONT, id))
        .filter((command) => command.command === "A")
        .map((command) => command.values[0]);
      expect(
        radii.sort((left, right) => (left ?? 0) - (right ?? 0)),
        id,
      ).toEqual([4, 4, 23, 23]);
    }
  });

  it("D3-CTL-016 draws the screen module without a fill and with the edge #39475A 1, a lighter lower edge 1.5 units #5E6E80 along y 511 between the corners, and the bevel #39475A under the glass", () => {
    const module = elementById(FRONT, "screen-module");
    expect([
      module.getAttribute("fill"),
      module.getAttribute("stroke"),
      module.getAttribute("stroke-width"),
      numberAttribute(module, "rx"),
    ]).toEqual(["none", "#39475A", "1", 12]);
    const edge = elementById(FRONT, "screen-module-edge");
    expect([edge.getAttribute("stroke"), edge.getAttribute("stroke-width")]).toEqual([
      "#5E6E80",
      "1.5",
    ]);
    const edgeBox = boxOf(edge);
    within(edgeBox.minY, 511, 1, "lower edge y");
    expect(edgeBox.minY).toBe(edgeBox.maxY);
    expect(edgeBox.minX).toBeGreaterThanOrEqual(95 + 12 - 1);
    expect(edgeBox.maxX).toBeLessThanOrEqual(680 - 12 + 1);
    const bevel = elementById(FRONT, "glass-bevel");
    expect(bevel.getAttribute("fill")).toBe("#39475A");
    expect(numberAttribute(bevel, "rx")).toBe(8);
    const ids = [...elementById(FRONT, "glass").querySelectorAll("*")].map((shape) => shape.id);
    expect(ids).toEqual(["screen-module", "screen-module-edge", "glass-bevel", "glass-body"]);
  });

  it("D3-CTL-016 leaves 15 units of bevel above the glass and 7 at the sides and below", () => {
    const glass = boxOf(elementById(FRONT, "glass-body"));
    const bevel = boxOf(elementById(FRONT, "glass-bevel"));
    within(glass.minY - bevel.minY, 15, 1, "above");
    within(glass.minX - bevel.minX, 7, 1, "left");
    within(bevel.maxX - glass.maxX, 7, 1, "right");
    within(bevel.maxY - glass.maxY, 7, 1, "below");
  });

  it("D3-CTL-016 draws each soft-key tick as a vertical line at the key centre x from y 423 to y 453, stroke 3, round caps, #CFDBE6, starting 10 units below the glass", () => {
    const glass = boxOf(elementById(FRONT, "glass-body"));
    for (const [number, x] of [
      [1, 470],
      [2, 550],
      [3, 630],
    ] as const) {
      const tick = elementById(FRONT, `soft${String(number)}-tick`);
      const box = boxOf(tick);
      expect([box.minX, box.maxX]).toEqual([x, x]);
      expect([box.minY, box.maxY]).toEqual([423, 453]);
      expect(box.minY - glass.maxY).toBe(10);
      expect([
        tick.getAttribute("stroke"),
        tick.getAttribute("stroke-width"),
        tick.getAttribute("stroke-linecap"),
      ]).toEqual(["#CFDBE6", "3", "round"]);
    }
  });

  it("D3-CTL-070 draws the lamp lens as the path LAMP_LENS_PATH x 428..572, y 0..29, off-white #E6E8E9 with the edge #BFC5C9 2, centred on x 500 within 1 unit (14.4 % of the housing width) and flush with the housing top", () => {
    const lens = elementById(FRONT, "alarm-lamp-lens");
    expect(lens.tagName).toBe("path");
    expect(lens.getAttribute("d")).toBe(LAMP_LENS_PATH);
    expect([
      lens.getAttribute("fill"),
      lens.getAttribute("stroke"),
      lens.getAttribute("stroke-width"),
    ]).toEqual(["#E6E8E9", "#BFC5C9", "2"]);
    const box = boxOf(lens);
    expect([box.minX, box.maxX, box.minY, box.maxY]).toEqual([428, 572, 0, 29]);
    within((box.minX + box.maxX) / 2, 500, 1, "centre x");
    within((box.maxX - box.minX) / 10, 14.4, 0.1, "share of the housing width in percent");
    expect(pathCommands(lens).map((command) => command.command)).toEqual([
      "M",
      "L",
      "L",
      "Q",
      "L",
      "Q",
      "Z",
    ]);
  });

  it("D3-CTL-071 draws the status window x 136, y 465, 167 x 39, rx 6, #1E2328, its centre y 484.5 equal to the soft-key centre y within 1 unit, with the four glyphs inside it", () => {
    const window = elementById(FRONT, "status-window-body");
    expect(frameOf("status-window-body")).toEqual([136, 465, 167, 39]);
    expect(numberAttribute(window, "rx")).toBe(6);
    expect(window.getAttribute("fill")).toBe("#1E2328");
    const centreY = centreOf(window).y;
    expect(centreY).toBe(484.5);
    within(centreY, centreOf(elementById(FRONT, "key-soft1")).y, 1, "window against soft key");
    const body = boxOf(window);
    for (const id of ["glyph-ac", "glyph-battery", "glyph-service", "glyph-ok"]) {
      const glyph = boxOf(elementById(FRONT, id));
      expect(glyph.minX, id).toBeGreaterThan(body.minX);
      expect(glyph.maxX, id).toBeLessThan(body.maxX);
      expect(glyph.minY, id).toBeGreaterThan(body.minY);
      expect(glyph.maxY, id).toBeLessThan(body.maxY);
    }
    expect(attributeOf("glyph-service", "d")).toBe("M231 477L245 491M245 477L231 491");
    expect(attributeOf("glyph-ok", "d")).toBe("M271 484L277 490L288 478");
  });
});

/** A row of the structure table of D3-CTL-008: the art id and its box in art units. */
interface StructureRow {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rx: number;
}

/** The rows of "Art geometry" of 01 for the field, the therapy column and the glass. */
const STRUCTURE_ROWS: readonly StructureRow[] = [
  { id: "front-panel", x: 52, y: 65, width: 896, height: 594, rx: 15 },
  { id: "therapy-frame", x: 689, y: 88, width: 245, height: 557, rx: 12 },
  { id: "tile-mode", x: 694, y: 93, width: 235, height: 286, rx: 10 },
  { id: "tile-charge", x: 694, y: 390, width: 235, height: 114, rx: 10 },
  { id: "tile-shock", x: 694, y: 516, width: 235, height: 124, rx: 10 },
  { id: "glass-body", x: 114, y: 104, width: 555, height: 309, rx: 4 },
];

function near(actual: number, expected: number, label: string): void {
  expect(
    Math.abs(actual - expected),
    `${label}: ${String(actual)} vs ${String(expected)}`,
  ).toBeLessThanOrEqual(STRUCTURE_TOLERANCE_UNITS);
}

describe("MonitorD3 device art: the front structure", () => {
  it.each(STRUCTURE_ROWS)(
    "D3-CTL-008 draws $id at x $x, y $y, $width x $height units with the corner radius $rx within 1 unit",
    (row) => {
      const element = elementById(FRONT, row.id);
      const box = boxOf(element);
      near(box.minX, row.x, `${row.id} x`);
      near(box.minY, row.y, `${row.id} y`);
      near(box.maxX - box.minX, row.width, `${row.id} width`);
      near(box.maxY - box.minY, row.height, `${row.id} height`);
      near(numberAttribute(element, "rx"), row.rx, `${row.id} rx`);
    },
  );

  it("D3-CTL-008 draws the field in #475769 with the edge #39475A 2, the glass black with the edge #2A3541 2, the frame white and the tiles in the field colour", () => {
    const field = elementById(FRONT, "front-panel");
    expect(field.getAttribute("fill")).toBe("#475769");
    expect(field.getAttribute("stroke")).toBe("#39475A");
    expect(field.getAttribute("stroke-width")).toBe("2");
    const glass = elementById(FRONT, "glass-body");
    expect(glass.getAttribute("fill")).toBe("#000000");
    expect(glass.getAttribute("stroke")).toBe("#2A3541");
    expect(glass.getAttribute("stroke-width")).toBe("2");
    expect(fillOf("therapy-frame")).toBe("#FFFFFF");
    for (const id of ["tile-mode", "tile-charge", "tile-shock"]) {
      expect(fillOf(id), id).toBe("#475769");
    }
  });

  it("D3-CTL-008 gives the field symmetric bezels of 52 units and centres it on x 500", () => {
    const field = boxOf(elementById(FRONT, "front-panel"));
    near(field.minX, 52, "left bezel");
    near(1000 - field.maxX, 52, "right bezel");
    expect(Math.abs(field.minX - (1000 - field.maxX))).toBeLessThanOrEqual(
      STRUCTURE_TOLERANCE_UNITS,
    );
    near((field.minX + field.maxX) / 2, 500, "field centre");
  });

  it("D3-CTL-008 lays the therapy frame inside the field: 14 units from its right edge, 23 below its top and 14 above its bottom", () => {
    const field = boxOf(elementById(FRONT, "front-panel"));
    const frame = boxOf(elementById(FRONT, "therapy-frame"));
    near(field.maxX - frame.maxX, 14, "right of the frame");
    near(frame.minY - field.minY, 23, "above the frame");
    near(field.maxY - frame.maxY, 14, "below the frame");
  });

  it("D3-CTL-008 leaves 20 units of the field between the glass (right edge 669) and the therapy frame (689)", () => {
    const glass = boxOf(elementById(FRONT, "glass-body"));
    const frame = boxOf(elementById(FRONT, "therapy-frame"));
    near(glass.maxX, 669, "glass right edge");
    near(frame.minX, 689, "frame left edge");
    near(frame.minX - glass.maxX, 20, "gap between glass and frame");
  });

  it("D3-CTL-008 gives the three tiles the heights 286 : 114 : 124, tile 3 taller than tile 2, in a column of one width", () => {
    const tiles = ["tile-mode", "tile-charge", "tile-shock"].map((id) =>
      boxOf(elementById(FRONT, id)),
    );
    const heights = tiles.map((tile) => tile.maxY - tile.minY);
    expect(heights).toEqual([286, 114, 124]);
    expect(heights[2]).toBeGreaterThan(heights[1] ?? Number.POSITIVE_INFINITY);
    for (const tile of tiles) {
      expect(tile.minX).toBe(694);
      expect(tile.maxX).toBe(929);
    }
  });

  it("D3-CTL-008 keeps the controls of the therapy column inside their tiles", () => {
    const inside: readonly (readonly [string, string])[] = [
      ["mode-knob-ring", "tile-mode"],
      ["mode-knob-cap", "tile-mode"],
      ["tile-mode-light", "tile-mode"],
      ["tile-mode-band", "tile-mode"],
      ["label-manual-block", "tile-mode"],
      ["tile-mode-strip", "tile-mode"],
      ["label-monitor", "tile-mode"],
      ["label-off", "tile-mode"],
      ["label-pacer", "tile-mode"],
      ["label-aed", "tile-mode"],
      ["label-1", "tile-mode"],
      ["label-manual-defib", "tile-mode"],
      ["energy-surround", "tile-mode"],
      ["key-energy-down", "tile-mode"],
      ["key-energy-up", "tile-mode"],
      ["label-energy-select", "tile-mode"],
      ["label-2", "tile-charge"],
      ["label-charge", "tile-charge"],
      ["key-charge-bezel", "tile-charge"],
      ["key-charge", "tile-charge"],
      ["label-3", "tile-shock"],
      ["label-shock", "tile-shock"],
      ["key-shock-ring", "tile-shock"],
      ["key-shock", "tile-shock"],
      ["glyph-shock", "tile-shock"],
    ];
    for (const [id, tileId] of inside) {
      const box = boxOf(elementById(FRONT, id));
      const tile = boxOf(elementById(FRONT, tileId));
      expect(box.minX, id).toBeGreaterThanOrEqual(tile.minX);
      expect(box.maxX, id).toBeLessThanOrEqual(tile.maxX);
      expect(box.minY, id).toBeGreaterThanOrEqual(tile.minY);
      expect(box.maxY, id).toBeLessThanOrEqual(tile.maxY);
    }
  });

  it("D3-CTL-008 centres the knob ring, cap and bar on 810, 185 and keeps the label zones clear of the cap", () => {
    for (const id of ["mode-knob-ring", "mode-knob-cap", "mode-knob-bar"]) {
      const centre = centreOf(elementById(FRONT, id));
      expect(centre, id).toEqual({ x: 810, y: 185 });
    }
    const block = boxOf(elementById(FRONT, "label-manual-block"));
    expect(block.maxX).toBeLessThanOrEqual(775);
    for (const id of ["label-monitor", "label-off", "label-pacer"]) {
      const box = boxOf(elementById(FRONT, id));
      const nearestX = Math.min(Math.max(810, box.minX), box.maxX);
      const nearestY = Math.min(Math.max(185, box.minY), box.maxY);
      expect(Math.hypot(nearestX - 810, nearestY - 185), id).toBeGreaterThanOrEqual(59);
    }
  });
});

/** The corner radii of a shape that is a path of lines and arcs: the radius of every arc in order. */
function arcRadii(id: string): readonly number[] {
  return pathCommands(elementById(FRONT, id))
    .filter((command) => command.command === "A")
    .map((command) => command.values[0] ?? Number.NaN);
}

/** The extent of a path of lines and arcs of the art, by its id. */
function extentById(id: string): Box {
  return pathExtent(elementById(FRONT, id));
}

/** The length of the chord of the stadium x 690..836, y 742..785 (end radius 21.5) at height y. */
function stadiumChord(y: number): number {
  const half = Math.sqrt(21.5 ** 2 - (y - 763.5) ** 2);
  return 836 - 690 - 2 * (21.5 - half);
}

describe("MonitorD3 device art: the lower housing", () => {
  it("D3-CTL-009 draws the upper shell x 0..1000, y 0..745 with the top corners r 18 and the lower corners r 25 in the housing colour", () => {
    const extent = extentById("housing-body");
    expect(extent).toEqual({ minX: 0, maxX: 1000, minY: 0, maxY: 745 });
    expect(arcRadii("housing-body")).toEqual([18, 25, 25, 18]);
    expect(fillOf("housing-body")).toBe("#D3D6D8");
  });

  it("D3-CTL-009 draws the crease y 728..745 with the lower corners of the shell, shaded from the housing colour to #9C9DA2 at y 740 by one linear gradient without a filter", () => {
    const crease = elementById(FRONT, "housing-crease");
    const extent = extentById("housing-crease");
    near(extent.minY, 728, "crease top");
    expect(extent.maxY).toBe(745);
    expect(arcRadii("housing-crease")).toEqual([25, 25]);
    expect(crease.getAttribute("fill")).toBe("url(#housing-crease-gradient)");
    const gradients = FRONT.querySelectorAll("linearGradient");
    expect(gradients).toHaveLength(1);
    const stops = [...FRONT.querySelectorAll("linearGradient stop")].map((stop) => ({
      offset: Number(stop.getAttribute("offset")),
      colour: stop.getAttribute("stop-color"),
    }));
    expect(stops[0]).toEqual({ offset: 0, colour: "#D3D6D8" });
    const darkest = stops.find((stop) => stop.colour === "#9C9DA2");
    near(728 + (darkest?.offset ?? Number.NaN) * (745 - 728), 740, "darkest crease");
    expect(FRONT.querySelectorAll("filter")).toHaveLength(0);
  });

  it("D3-CTL-009 hangs the base skirt x 25..975, y 745..830 with the lower corners r 12 in #BBBCC1 below the shell", () => {
    const extent = extentById("base-skirt");
    expect(extent).toEqual({ minX: 25, maxX: 975, minY: 745, maxY: 830 });
    expect(arcRadii("base-skirt")).toEqual([12, 12]);
    expect(fillOf("base-skirt")).toBe("#BBBCC1");
  });

  it("D3-CTL-009 draws the grille as six slots 4 units high with fully rounded ends in #55585D", () => {
    for (let number = 1; number <= 6; number += 1) {
      const slot = elementById(FRONT, `grille-slot-${String(number)}`);
      expect(slot.tagName).toBe("rect");
      expect(numberAttribute(slot, "height")).toBe(4);
      expect(numberAttribute(slot, "rx")).toBe(2);
      expect(slot.getAttribute("fill")).toBe("#55585D");
    }
    expect(FRONT.querySelectorAll('[id^="grille-slot-"]')).toHaveLength(6);
  });

  it("D3-CTL-009 centres the slots on y 746.5, 753.5, 760.5, 767.5, 774.5 and 781.5 and gives each the length of the chord of the stadium 690..836 x 742..785 at its centre y", () => {
    const centres = [746.5, 753.5, 760.5, 767.5, 774.5, 781.5];
    centres.forEach((centreY, index) => {
      const id = `grille-slot-${String(index + 1)}`;
      const box = boxOf(elementById(FRONT, id));
      near((box.minY + box.maxY) / 2, centreY, `${id} centre y`);
      near(box.maxX - box.minX, stadiumChord(centreY), `${id} length`);
      near((box.minX + box.maxX) / 2, 763, `${id} centre x`);
      expect(box.minX, id).toBeGreaterThanOrEqual(690 - STRUCTURE_TOLERANCE_UNITS);
      expect(box.maxX, id).toBeLessThanOrEqual(836 + STRUCTURE_TOLERANCE_UNITS);
    });
  });

  it("D3-CTL-009 ends the dark field at y 659, above the crease", () => {
    const field = boxOf(elementById(FRONT, "front-panel"));
    near(field.maxY, 659, "field bottom");
    expect(field.maxY).toBeLessThan(extentById("housing-crease").minY);
  });
});
