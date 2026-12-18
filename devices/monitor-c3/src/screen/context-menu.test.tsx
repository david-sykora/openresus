import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { dialPress, powerOn, rotate } from "../machine/harness.test-support.js";
import { TEXT } from "../machine/hooks.test-support.js";
import { NO_AREA_HOOKS } from "../menus/area-hooks.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { fieldRect } from "./geometry.js";
import { contextMenuBox, fittingWidth, menuHeight } from "./menu-layout.js";
import { renderScreen } from "./screen.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { AreaHooks } from "../menus/area-hooks.js";
import type { ContextRow } from "../menus/context-menu.js";
import type { FieldId } from "../menus/field-order.js";
import type { PixelRect } from "./geometry.js";
import type { ScreenFixture } from "./screen.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const ROWS: readonly ContextRow[] = [
  { id: "title", textKey: "device.monitorC3.curve.deAuto", kind: "notice" },
  {
    id: "speed",
    textKey: TEXT,
    kind: "value",
    valueCount: 2,
    valueIndex: 0,
    valueTextKeys: [
      "device.monitorC3.msg.metronomeChildCont",
      "device.monitorC3.msg.metronomeAdult30",
    ],
  },
  { id: "filter", textKey: "device.monitorC3.softkey.yes", kind: "action" },
  { id: "alarm", textKey: "device.monitorC3.softkey.no", kind: "action", greyed: true },
];

function menuOf(rows: readonly ContextRow[] = ROWS): AreaHooks {
  return { ...DEVICE_AREA_HOOKS, contextMenu: () => rows };
}

/** Highlights a field by detents from none and opens its menu with a jog press. */
function open(
  field: FieldId,
  hooks: AreaHooks = menuOf(),
  key: "on" | "aed" = "on",
): ScreenFixture {
  const screen = renderScreen({ hooks });
  powerOn(screen.harness, key);
  const order: readonly FieldId[] =
    key === "on"
      ? [
          "curve1",
          "curve2",
          "curve3",
          "curve4",
          "parameter1",
          "parameter2",
          "parameter3",
          "parameter4",
          "parameter5",
        ]
      : ["curve1", "curve2", "parameter1", "parameter2", "parameter3", "parameter4", "parameter5"];
  rotate(screen.harness, 1, order.indexOf(field) + 1);
  dialPress(screen.harness);
  return screen;
}

function rows(screen: ScreenFixture): readonly Element[] {
  return [...screen.byId("context-menu").querySelectorAll("[data-testid='menu-row']")];
}

function frame(screen: ScreenFixture): PixelRect {
  const rect = screen.byId("context-menu").querySelector("rect");
  const read = (name: string): number => Number(rect?.getAttribute(name));
  return { x: read("x"), y: read("y"), width: read("width"), height: read("height") };
}

describe("context menu geometry", () => {
  it("C3-SCR-050 makes a menu of n rows 24 x n + 1 px high with rows of 23 px at a pitch of 24 px, in a 1 px frame", () => {
    expect(menuHeight(3)).toBe(73);
    expect(menuHeight(5)).toBe(121);
    const screen = open("curve1");
    expect(frame(screen).height).toBe(97);
    const rects = rows(screen).map((row) => row.querySelector("rect"));
    expect(rects.map((rect) => Number(rect?.getAttribute("height")))).toEqual([23, 23, 23, 23]);
    expect(rects.map((rect) => Number(rect?.getAttribute("y")))).toEqual([82, 106, 130, 154]);
    expect(Number(rects[0]?.getAttribute("x"))).toBe(frame(screen).x + 1);
  });

  it("C3-SCR-050 fits the width to the longest row including the jog-dial symbol: PR menu 143 px, ECG curve menu 177 px (OQ-531)", () => {
    expect(fittingWidth(["PR", "Alarm OFF", "Autolimits"], false)).toBe(143);
    expect(fittingWidth(["ECG", "Auto II/DE", "25 mm/s", "x1", "20 Hz filter on"], true)).toBe(177);
    expect(fittingWidth([], false)).toBe(70);
  });

  it("C3-SCR-053 puts the top-left frame pixel at field left + 39 and field top + 9 for a parameter field and + 8 for a curve field", () => {
    expect(contextMenuBox("parameter3", 143, 3)).toEqual({ x: 296, y: 34, width: 143, height: 73 });
    expect(contextMenuBox("curve1", 177, 5)).toEqual({ x: 40, y: 81, width: 177, height: 121 });
    const screen = open("curve1");
    expect([frame(screen).x, frame(screen).y]).toEqual([
      fieldRect("curve1").x + 39,
      fieldRect("curve1").y + 8,
    ]);
  });

  it("C3-SCR-053 opens a menu that would cross x 639 to the left of the field with its right frame 8 px left of the field", () => {
    const box = contextMenuBox("parameter5", 143, 3);
    expect(box.x + box.width - 1).toBe(fieldRect("parameter5").x - 8);
    expect(box.y).toBe(34);
  });

  it("C3-SCR-053 moves a menu that would cross y 454 up until its bottom frame is at y 454", () => {
    const box = contextMenuBox("curve4", 177, 5);
    expect(box.y + box.height - 1).toBe(454);
    expect(contextMenuBox("curve3", 177, 5).y).toBe(fieldRect("curve3").y + 8);
  });

  it("C3-SCR-049 opens over the highlighted field with its first row highlighted", () => {
    const screen = open("parameter2");
    expect(rows(screen).map((row) => row.getAttribute("data-state"))).toEqual([
      "highlight",
      "normal",
      "normal",
      "normal",
    ]);
    expect(screen.view.container.querySelectorAll("[data-testid='context-menu']")).toHaveLength(1);
  });
});

describe("context menu look", () => {
  it("C3-SCR-055 draws rows menuRow with menuText, the highlighted row menuHighlight with menuHighlightText and the frame menuFrame, in both palettes", () => {
    const theme = SCREEN_THEME.inverted;
    const screen = open("curve1");
    expect(screen.byId("context-menu").querySelector("rect")?.getAttribute("fill")).toBe(
      theme.menuFrame,
    );
    const [first, second] = rows(screen);
    expect(first?.querySelector("rect")?.getAttribute("fill")).toBe(theme.menuHighlight);
    expect(first?.querySelector("text")?.getAttribute("fill")).toBe(theme.menuHighlightText);
    expect(second?.querySelector("rect")?.getAttribute("fill")).toBe(theme.menuRow);
    expect(second?.querySelector("text")?.getAttribute("fill")).toBe(theme.menuText);
  });

  it("C3-SCR-051 shows the jog-dial symbol at the right of a row that holds one of several values, 13 px with its right edge 5 px inside the frame", () => {
    const screen = open("curve1");
    const symbols = rows(screen).map((row) => row.querySelector("[data-symbol='jog']") !== null);
    expect(symbols).toEqual([false, true, false, false]);
    const circle = rows(screen)[1]?.querySelector("[data-symbol='jog'] circle");
    const { x, width } = frame(screen);
    expect(Number(circle?.getAttribute("cx")) + 6.5).toBe(x + width - 5);
  });

  it("C3-SCR-051 turns the row in edit menuEdit with the filled symbol and shows the value being chosen in the row", () => {
    const screen = open("curve1");
    rotate(screen.harness, 1);
    dialPress(screen.harness);
    const row = rows(screen)[1];
    expect(row?.getAttribute("data-state")).toBe("edit");
    expect(row?.querySelector("rect")?.getAttribute("fill")).toBe(SCREEN_THEME.inverted.menuEdit);
    expect(row?.querySelector("[data-symbol='jog']")?.getAttribute("data-filled")).toBe("true");
    expect(row?.querySelector("text")?.textContent).toBe("Child cont.");
    rotate(screen.harness, 1);
    expect(rows(screen)[1]?.querySelector("text")?.textContent).toBe("Adult 30:2");
  });

  it("C3-SCR-052 draws the exact row texts the owning area supplies, from the catalogue in the language of the session", () => {
    const screen = open("curve1");
    expect(rows(screen).map((row) => row.querySelector("text")?.textContent)).toEqual([
      "DEauto",
      "Child cont.",
      "Yes",
      "No",
    ]);
    const czech = renderScreen({ hooks: menuOf(), locale: "cs" });
    powerOn(czech.harness);
    rotate(czech.harness, 1);
    dialPress(czech.harness);
    expect(rows(czech).map((row) => row.querySelector("text")?.textContent)).toContain("Ano");
  });

  it("C3-SCR-101 draws greyed rows in menuTextGreyed and lets the highlight rest on them", () => {
    const screen = open("curve1");
    rotate(screen.harness, 1, 3);
    const last = rows(screen)[3];
    expect(last?.getAttribute("data-greyed")).toBe("true");
    expect(last?.getAttribute("data-state")).toBe("highlight");
    expect(last?.querySelector("text")?.getAttribute("fill")).toBe(
      SCREEN_THEME.inverted.menuTextGreyed,
    );
    expect(last?.querySelector("rect")?.getAttribute("fill")).toBe(
      SCREEN_THEME.inverted.menuHighlight,
    );
  });

  it("C3-SCR-047 keeps the field highlight fill while its context menu is open", () => {
    const screen = open("parameter1");
    const field = screen.view.container.querySelector("[data-field='parameter1'] rect");
    expect(field?.getAttribute("fill")).toBe(SCREEN_THEME.inverted.fieldHighlight);
  });

  it("C3-SCR-054 draws no menu for a field the areas gave none and no menu in AED mode before the area defines one", () => {
    const none = open("curve2", NO_AREA_HOOKS);
    expect(none.view.container.querySelector("[data-testid='context-menu']")).toBeNull();
    const aed = open("curve1", menuOf(), "aed");
    expect(aed.view.container.querySelectorAll("[data-testid='context-menu']")).toHaveLength(1);
    expect(aed.view.container.querySelectorAll("[data-testid='curve-fill']")).toHaveLength(2);
  });
});
