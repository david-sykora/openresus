import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { catalogueText } from "../catalogue.test-support.js";
import { entryOf } from "../lookup.js";
import { click, dialPress, powerOn, profileWith, rotate } from "../machine/harness.test-support.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { MAIN_MENU_ITEMS, mainMenuEntries } from "../menus/main-menu.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import {
  LIST_ROW_HEIGHT,
  LIST_ROW_PITCH,
  listMenuHeight,
  mainMenuBox,
  submenuBox,
  submenuWidth,
} from "./list-menu-layout.js";
import { renderScreen } from "./screen.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { PixelRect } from "./geometry.js";
import type { ScreenFixture, ScreenOptions } from "./screen.test-support.js";
import type { PaletteName } from "./theme.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A device in monitoring mode with the main menu open, `item` detents down and, when asked, the submenu open. */
function open(item = 0, submenu = false, options: ScreenOptions = {}): ScreenFixture {
  const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS, ...options });
  powerOn(screen.harness);
  dialPress(screen.harness);
  rotate(screen.harness, 1, item);
  if (submenu) {
    dialPress(screen.harness);
  }
  return screen;
}

function frameOf(menu: Element): PixelRect {
  const rect = menu.querySelector("rect");
  const read = (name: string): number => Number(rect?.getAttribute(name));
  return { x: read("x"), y: read("y"), width: read("width"), height: read("height") };
}

function rowsOf(menu: Element): readonly Element[] {
  return [...menu.querySelectorAll("[data-testid='list-row']")];
}

/** The row of a menu; a test that asks for a row that is not drawn fails. */
function rowAt(menu: Element, index: number): Element {
  const row = rowsOf(menu).at(index);
  if (row === undefined) {
    throw new Error(`The menu has no row ${String(index)}`);
  }
  return row;
}

function rectOf(row: Element): PixelRect {
  const rect = row.querySelector("rect");
  const read = (name: string): number => Number(rect?.getAttribute(name));
  return { x: read("x"), y: read("y"), width: read("width"), height: read("height") };
}

function textsOf(menu: Element): readonly (string | null)[] {
  return rowsOf(menu).map((row) => row.querySelector("text")?.textContent ?? null);
}

describe("C3-OPT-028 C3-SCR-061 the geometry of the main menu", () => {
  it("C3-OPT-028 C3-SCR-061 is a column x 487..639, y 44..434 with a 1 px frame", () => {
    const screen = open();
    expect(frameOf(screen.byId("main-menu"))).toEqual({ x: 487, y: 44, width: 153, height: 391 });
    expect(mainMenuBox(13)).toEqual({ x: 487, y: 44, width: 153, height: 391 });
    expect(listMenuHeight(13)).toBe(391);
    expect(LIST_ROW_PITCH).toBe(30);
    expect(LIST_ROW_HEIGHT).toBe(29);
  });

  it("C3-OPT-028 C3-SCR-061 has 13 rows x 488..638 of 29 px with a 1 px divider (pitch 30) from y 45 to y 434", () => {
    const screen = open();
    const rows = rowsOf(screen.byId("main-menu"));
    expect(rows).toHaveLength(13);
    expect(rows.map((row) => rectOf(row))).toEqual(
      Array.from({ length: 13 }, (_unused, index) => ({
        x: 488,
        y: 45 + 30 * index,
        width: 151,
        height: 29,
      })),
    );
    const last = rectOf(rowAt(screen.byId("main-menu"), 12));
    expect(last.y + last.height + 1).toBe(435);
  });

  it("C3-SCR-062 C3-OPT-027 draws the item texts in the order of the specification, regular, 14 px capitals (20 px), centred on x 563", () => {
    const screen = open();
    const menu = screen.byId("main-menu");
    expect(textsOf(menu)).toEqual([
      "Alarms",
      "Signals",
      "Printer",
      "Telemetry",
      "Short range",
      "ECG",
      "Oximetry",
      "CO2",
      "NIBP",
      "IBP",
      "Defib",
      "Patient",
      "System",
    ]);
    const text = menu.querySelector("text");
    expect(text?.getAttribute("font-size")).toBe("20");
    expect(text?.getAttribute("text-anchor")).toBe("middle");
    expect(Number(text?.getAttribute("x"))).toBeCloseTo(563.5, 1);
    expect(text?.getAttribute("y")).toBe(String(45 + 7 + 14));
  });

  it("C3-SCR-062 draws a left-pointing triangle of 8 x 8 px at x 496..503 in every row of the main menu", () => {
    const screen = open();
    const triangles = [
      ...screen.byId("main-menu").querySelectorAll("[data-symbol='menu-triangle']"),
    ];
    expect(triangles).toHaveLength(13);
    const first = triangles[0]?.getAttribute("points");
    expect(first).toBe("504,55 496,59 504,63");
    for (const [index, triangle] of triangles.entries()) {
      const points = (triangle.getAttribute("points") ?? "")
        .split(" ")
        .map((point) => point.split(",").map(Number));
      expect(Math.min(...points.map(([x]) => x ?? 0))).toBe(496);
      expect(Math.max(...points.map(([x]) => x ?? 0))).toBe(504);
      expect(
        Math.max(...points.map(([, y]) => y ?? 0)) - Math.min(...points.map(([, y]) => y ?? 0)),
      ).toBe(8);
      expect(Math.min(...points.map(([, y]) => y ?? 0))).toBe(45 + 30 * index + 10);
    }
  });

  it("C3-OPT-027 the texts come from the catalogue of the language: Czech items in a Czech session", () => {
    const screen = open(0, false, {
      setup: profileWith({ system: { language: "cs" } }),
      locale: "cs",
    });
    expect(textsOf(screen.byId("main-menu")).slice(0, 3)).toEqual([
      "Alarmy",
      "Signály",
      "Tiskárna",
    ]);
  });
});

describe("C3-OPT-029 C3-OPT-038 the highlight and the colours", () => {
  it("C3-OPT-026 C3-OPT-029 highlights Alarms when the menu opens and follows the jog dial, wrapping", () => {
    const screen = open();
    const highlighted = (): number[] =>
      rowsOf(screen.byId("main-menu")).flatMap((row, index) =>
        row.getAttribute("data-state") === "highlight" ? [index] : [],
      );
    expect(highlighted()).toEqual([0]);
    rotate(screen.harness, 1, 3);
    expect(highlighted()).toEqual([3]);
    rotate(screen.harness, -1, 4);
    expect(highlighted()).toEqual([12]);
  });

  it.each([
    ["default", "#DEDBDE", "#000000", "#FFA600", "#C5C2C5", "#000000"],
    ["inverted", "#3A5870", "#FFFFFF", "#FFA600", "#C0C8D0", "#FFFFFF"],
  ] as const)(
    "C3-OPT-038 C3-SCR-067 the %s palette has the tokens rows %s, text %s, highlight %s, frame %s, triangles %s",
    (palette: PaletteName, row, text, highlight, frame, arrow) => {
      const theme = entryOf(SCREEN_THEME, palette);
      expect([
        theme.menuRow,
        theme.menuText,
        theme.menuHighlight,
        theme.menuFrame,
        theme.menuArrow,
      ]).toEqual([row, text, highlight, frame, arrow]);
    },
  );

  it.each(["default", "inverted"] as const)(
    "C3-OPT-038 C3-SCR-067 draws the %s palette: frame, rows, highlighted row and triangles in the tokens",
    (palette: PaletteName) => {
      const screen = open(1, false, { setup: profileWith({ display: { colours: palette } }) });
      const theme = entryOf(SCREEN_THEME, palette);
      const menu = screen.byId("main-menu");
      expect(menu.querySelector("rect")?.getAttribute("fill")).toBe(theme.menuFrame);
      const [plain, marked] = [rowAt(menu, 0), rowAt(menu, 1)];
      expect(marked.querySelector("rect")?.getAttribute("fill")).toBe(theme.menuHighlight);
      expect(marked.querySelector("text")?.getAttribute("fill")).toBe(theme.menuHighlightText);
      expect(plain.querySelector("rect")?.getAttribute("fill")).toBe(theme.menuRow);
      expect(plain.querySelector("text")?.getAttribute("fill")).toBe(theme.menuText);
      expect(plain.querySelector("[data-symbol='menu-triangle']")?.getAttribute("fill")).toBe(
        theme.menuArrow,
      );
    },
  );
});

describe("C3-OPT-030 C3-SCR-064 the submenu", () => {
  it("C3-OPT-030 puts the right frame at x 486, the top row level with the selected item, the first entry highlighted, the main menu visible with its item highlighted", () => {
    const screen = open(3, true);
    const main = screen.byId("main-menu");
    const sub = screen.byId("sub-menu");
    const frame = frameOf(sub);
    expect(frame.x + frame.width - 1).toBe(486);
    expect(frame.y).toBe(44 + 30 * 3);
    expect(rectOf(rowAt(sub, 0)).y).toBe(rectOf(rowAt(main, 3)).y);
    expect(frame.height).toBe(30 * 8 + 1);
    expect(rowsOf(sub).map((row) => row.getAttribute("data-state"))).toEqual([
      "highlight",
      ...Array.from({ length: 7 }, () => "normal"),
    ]);
    expect(rowsOf(main)[3]?.getAttribute("data-state")).toBe("highlight");
    expect(rowsOf(main)).toHaveLength(13);
  });

  it("C3-OPT-030 OQ-772 fits the width to the longest entry: the Telemetry submenu is about 198 px wide", () => {
    const screen = open(3, true);
    expect(frameOf(screen.byId("sub-menu")).width).toBe(198);
    const texts = mainMenuEntries("telemetry").map(
      (entry) => catalogueText("en", entry.textKey) ?? "",
    );
    expect(submenuWidth(texts)).toBe(198);
    expect(submenuWidth([])).toBe(55);
  });

  it("C3-SCR-064 draws the entries with the rows of the main menu (29 px, pitch 30), centred text and no triangles", () => {
    const screen = open(1, true);
    const sub = screen.byId("sub-menu");
    expect(sub.querySelectorAll("[data-symbol='menu-triangle']")).toHaveLength(0);
    expect(textsOf(sub)).toEqual(["Curves", "Parameters", "Views", "Edit Views", "Record"]);
    const frame = frameOf(sub);
    const rows = rowsOf(sub).map((row) => rectOf(row));
    expect(rows.map((row) => row.height)).toEqual([29, 29, 29, 29, 29]);
    expect(rows.map((row) => row.y - frame.y)).toEqual([1, 31, 61, 91, 121]);
    const text = sub.querySelector("text");
    expect(Number(text?.getAttribute("x"))).toBe(frame.x + frame.width / 2);
  });

  it("C3-OPT-030 moves a submenu up when it would cross y 454: the bottom frame is at y 454", () => {
    const main = mainMenuBox(13);
    expect(submenuBox(main, 10, 3, 100).y).toBe(344);
    const moved = submenuBox(main, 9, 5, 100);
    expect(moved.y + moved.height - 1).toBe(454);
    expect(submenuBox(main, 9, 4, 100).y).toBe(314);
    const screen = open(12, true);
    const frame = frameOf(screen.byId("sub-menu"));
    expect(frame.y + frame.height - 1).toBe(454);
    expect(frame.y).toBe(454 - 180);
  });

  it("C3-OPT-030 C3-OPT-031 C3-SCR-065 every submenu lies inside the screen: its frame is at x 1 or more, y 44 or more and ends at y 454 at the latest", () => {
    const main = mainMenuBox(MAIN_MENU_ITEMS.length);
    for (const [index, item] of MAIN_MENU_ITEMS.entries()) {
      const entries = mainMenuEntries(item.id);
      const texts = entries.map((entry) => catalogueText("en", entry.textKey) ?? "");
      const frame = submenuBox(main, index, entries.length, submenuWidth(texts));
      expect(frame.x).toBeGreaterThanOrEqual(1);
      expect(frame.y).toBeGreaterThanOrEqual(44);
      expect(frame.y + frame.height - 1).toBeLessThanOrEqual(454);
      expect(frame.x + frame.width - 1).toBe(486);
    }
  });

  it.each([0, 6, 12])(
    "C3-OPT-030 C3-OPT-031 C3-SCR-065 the submenu of item %s shows its entries in the order of the tree",
    (index) => {
      const screen = open(index, true);
      const id = MAIN_MENU_ITEMS.at(index)?.id ?? "";
      expect(textsOf(screen.byId("sub-menu"))).toEqual(
        mainMenuEntries(id).map((entry) => catalogueText("en", entry.textKey) ?? null),
      );
    },
  );

  it("C3-SCR-066 the submenu stays open on a press of an entry, with the entry highlighted", () => {
    const screen = open(0, true);
    rotate(screen.harness, 1);
    dialPress(screen.harness);
    const rows = rowsOf(screen.byId("sub-menu"));
    expect(rows[1]?.getAttribute("data-state")).toBe("highlight");
  });
});

describe("C3-OPT-039 C3-OPT-040 the screen under the menu", () => {
  it("C3-OPT-039 the curves keep running and the softkey line keeps the monitoring labels while the menus are open", () => {
    const screen = open(2, true);
    expect(screen.view.container.querySelectorAll("canvas").length).toBeGreaterThanOrEqual(4);
    const labels = [...screen.byId("softkey-line").querySelectorAll("text")].map(
      (text) => text.textContent,
    );
    expect(labels).toEqual(
      expect.arrayContaining(["QRS/PT", "Views", "Trend", "LT-ECG", "D-ECG", "NIBP"]),
    );
  });

  it("C3-OPT-040 only one menu is drawn: the main menu replaces the context menu and the softkey menu, and Back removes it", () => {
    const screen = open();
    expect(screen.view.container.querySelector("[data-testid='context-menu']")).toBeNull();
    expect(screen.view.container.querySelector("[data-testid='softkey-menu']")).toBeNull();
    click(screen.harness, "back");
    expect(screen.view.container.querySelector("[data-testid='main-menu']")).toBeNull();
    expect(screen.view.container.querySelector("[data-testid='sub-menu']")).toBeNull();
  });
});
