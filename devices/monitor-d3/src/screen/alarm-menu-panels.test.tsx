import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { quietRig } from "../machine/alarm.test-support.js";
import {
  focusPanelItem,
  openMainMenu,
  press,
  pressPanelItem,
  turn,
} from "../machine/ui.test-support.js";
import {
  TABLE_CELL_HALF_WIDTH,
  TABLE_COLUMN_CENTRES,
  TABLE_HEADER_CAP_TOP,
  TABLE_LABEL_X,
  TABLE_ROW_BARS,
  cellBoxOf,
} from "../menus/para-alarm-layout.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { widthOf } from "./layout.js";
import { panelViewFor } from "./overlay-model.js";
import {
  FULL,
  allByTestId,
  boxOfRect,
  byTestId,
  numberAttribute,
  outerBoxOfStroked,
  translator,
} from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { PanelItemView, PanelView } from "./panel-view.js";

beforeEach(installCanvasStub);
afterEach(() => {
  cleanup();
  restoreCanvas();
});

function opened(position: "monitor" | "manual" = "monitor"): MachineRig {
  const rig = quietRig(position);
  openMainMenu(rig);
  press(rig);
  return rig;
}

function viewOf(rig: MachineRig, language: "en" | "cs" | "uk" = "en"): PanelView {
  const view = panelViewFor(rig.snapshot(), translator(language));
  if (view === undefined) {
    throw new Error("No panel is open");
  }
  return view;
}

function item(view: PanelView, id: string): PanelItemView {
  const found = [...view.items, ...view.footer].find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`No item ${id}`);
  }
  return found;
}

describe("MonitorD3 Alarm Setup panel geometry (D3-SCR-068, OQ-2478)", () => {
  it("D3-ALM-180 OQ-2478 the six items stand in two columns of three rows, pitch 48 px and 40 px high, left x 61..360 and right x 421..720; the footer is Previous Menu x 32..385 and Exit x 416..771", () => {
    const view = viewOf(opened());
    expect(view.title).toBe("Alarm Setup");
    const rows = [236, 284, 332];
    const left = ["almVolume", "ecgLeadOffLevel", "spo2SensorOffLevel"];
    const right = ["paraAlarm", "arrhAlarm", "arrhThreshold"];
    left.forEach((id, index) => {
      expect(item(view, id).box).toEqual({
        left: 61,
        top: rows.at(index) ?? 0,
        right: 360,
        bottom: (rows.at(index) ?? 0) + 39,
      });
    });
    right.forEach((id, index) => {
      expect(item(view, id).box).toEqual({
        left: 421,
        top: rows.at(index) ?? 0,
        right: 720,
        bottom: (rows.at(index) ?? 0) + 39,
      });
    });
    expect(item(view, "previous").box).toEqual({ left: 32, top: 388, right: 385, bottom: 419 });
    expect(item(view, "exit").box).toEqual({ left: 416, top: 388, right: 771, bottom: 419 });
    expect(view.items.map((entry) => entry.label)).toEqual([
      "Alm Volume",
      "ECGLeadOff Lev.",
      "SpO2SensorOff Lev.",
      "Para. Alarm >>",
      "Arrh. Alarm >>",
      "Arrh. Threshold >>",
    ]);
  });

  it("D3-ALM-152 D3-SCR-069 Alm Volume is drawn greyed (menuDisabledText) while alarms are off", () => {
    const rig = opened("manual");
    expect(item(viewOf(rig), "almVolume").disabled).toBe(true);
    const screen = renderRig(rig);
    const label = byTestId(byTestId(screen.root, "menu-item-almVolume"), "menu-item-label");
    expect(label.getAttribute("fill")).toBe(FULL.menuDisabledText);
    const normal = byTestId(byTestId(screen.root, "menu-item-ecgLeadOffLevel"), "menu-item-label");
    expect(normal.getAttribute("fill")).toBe(FULL.menuText);
  });

  it("D3-ALM-180 the widest cs and uk Alarm Setup labels fit their field labels: fitWidth narrows them, none is cut at the control (UI-34)", () => {
    for (const language of ["cs", "uk"] as const) {
      const rig = opened();
      const screen = renderRig(rig, language);
      for (const id of ["almVolume", "ecgLeadOffLevel", "spo2SensorOffLevel"]) {
        const label = byTestId(byTestId(screen.root, `menu-item-${id}`), "menu-item-label");
        expect(
          Number(label.getAttribute("textLength") ?? "0"),
          `${language} ${id}`,
        ).toBeLessThanOrEqual(165 - 6 - 3);
      }
      cleanup();
      rig.stop();
    }
  });
});

describe("MonitorD3 Para. Alarm table geometry (D3-ALM-217, OQ-2479)", () => {
  function table(): MachineRig {
    const rig = opened();
    pressPanelItem(rig, "paraAlarm");
    return rig;
  }

  /** The columns of the table with their centres, `On/Off` to `Low`. */
  const CENTRES = [
    ["onOff", 231],
    ["level", 343],
    ["record", 455],
    ["high", 568],
    ["low", 681],
  ] as const;

  /** The bar of each row of a page. */
  const BARS = [
    { top: 270, bottom: 300 },
    { top: 304, bottom: 334 },
  ] as const;

  it("D3-ALM-217 the layout constants: the headings at cap top 241, Parameter at x 68, the column centres 231/343/455/568/681, two bars x 64..739 of 31 px at pitch 34, cells the centre plus and minus 52 px", () => {
    expect(TABLE_HEADER_CAP_TOP).toBe(241);
    expect(TABLE_LABEL_X).toBe(68);
    expect(Object.values(TABLE_COLUMN_CENTRES)).toEqual([231, 343, 455, 568, 681]);
    expect(TABLE_CELL_HALF_WIDTH).toBe(52);
    expect(TABLE_ROW_BARS).toEqual([
      { left: 64, top: 270, right: 739, bottom: 300 },
      { left: 64, top: 304, right: 739, bottom: 334 },
    ]);
    expect(TABLE_ROW_BARS.map((bar) => bar.bottom - bar.top + 1)).toEqual([31, 31]);
    expect(TABLE_ROW_BARS[1].top - TABLE_ROW_BARS[0].top).toBe(34);
    expect(cellBoxOf(0, "onOff")).toEqual({ left: 179, top: 270, right: 282, bottom: 300 });
    expect(cellBoxOf(1, "low")).toEqual({ left: 629, top: 304, right: 732, bottom: 334 });
    expect(widthOf(cellBoxOf(0, "high"))).toBe(104);
  });

  it("D3-ALM-217 the cells of the first page lie on the row bars at the column centre plus and minus 52 px", () => {
    const view = viewOf(table());
    for (const [row, bar] of [
      ["hr", BARS[0]],
      ["pr", BARS[1]],
    ] as const) {
      for (const [column, centre] of CENTRES) {
        const cell = item(view, `${row}.${column}`);
        expect(cell.box, `${row}.${column}`).toEqual({
          left: centre - 52,
          top: bar.top,
          right: centre + 51,
          bottom: bar.bottom,
        });
        expect(cell.bare).toBe(true);
        expect((cell.box.left + cell.box.right + 1) / 2).toBe(centre);
      }
    }
  });

  it("D3-ALM-217 D3-ALM-185 the control row lies at y 342..374: one Prev/Next button x 68..269 with the arrow parts x 68..99 and x 238..269, Auto Limits x 305..498, Defaults x 538..735; the footer is Previous Menu and Exit", () => {
    const view = viewOf(table());
    expect(item(view, "pageUp")).toMatchObject({
      box: { left: 68, top: 342, right: 99, bottom: 374 },
      glyph: "up",
    });
    expect(item(view, "pageDown")).toMatchObject({
      box: { left: 238, top: 342, right: 269, bottom: 374 },
      glyph: "down",
    });
    expect(view.frames).toEqual([{ left: 68, top: 342, right: 269, bottom: 374 }]);
    expect(item(view, "autoLimits")).toMatchObject({
      box: { left: 305, top: 342, right: 498, bottom: 374 },
      centred: true,
    });
    expect(item(view, "defaults")).toMatchObject({
      box: { left: 538, top: 342, right: 735, bottom: 374 },
      centred: true,
    });
    expect(view.footer.map((entry) => entry.label)).toEqual(["Previous Menu", "Exit"]);
  });

  it("D3-ALM-217 the headings stand at cap top 241 (Parameter at x 68, the others centred on their column), the row names at x 68 and Prev/Next centred between the arrows", () => {
    const view = viewOf(table());
    expect(view.statics.map((entry) => [entry.text, entry.x, entry.anchor])).toEqual([
      ["Parameter", 68, "start"],
      ["On/Off", 231, "middle"],
      ["Level", 343, "middle"],
      ["Record", 455, "middle"],
      ["High", 568, "middle"],
      ["Low", 681, "middle"],
      ["HR", 68, "start"],
      ["PR", 68, "start"],
      ["Prev/Next", 169, "middle"],
    ]);
    expect(view.statics.slice(0, 6).map((entry) => entry.baseline)).toEqual(Array(6).fill(255));
    expect(view.statics.slice(6, 9).map((entry) => entry.baseline)).toEqual([292.5, 326.5, 365.5]);
  });

  it("D3-ALM-217 D3-ALM-188 the cells are plain texts centred on the column centres in menuText, with no drop-down box, no chevron and no spinner arrow", () => {
    const rig = table();
    focusPanelItem(rig, "pr.low");
    const screen = renderRig(rig);
    const cell = byTestId(screen.root, "menu-item-hr.high");
    expect(allByTestId(cell, "chevron")).toHaveLength(0);
    expect(allByTestId(cell, "menu-control-fill")).toHaveLength(0);
    expect(allByTestId(cell, "menu-control-edge")).toHaveLength(0);
    const value = byTestId(cell, "menu-control-value");
    expect(value.getAttribute("text-anchor")).toBe("middle");
    expect(numberAttribute(value, "x")).toBe(568);
    expect(numberAttribute(value, "y")).toBe(292.5);
    expect(value.getAttribute("fill")).toBe(FULL.menuText);
    expect(allByTestId(byTestId(screen.root, "menu-panel"), "chevron")).toHaveLength(2);
    for (const [column, centre] of CENTRES) {
      const text = byTestId(byTestId(screen.root, `menu-item-pr.${column}`), "menu-control-value");
      expect(numberAttribute(text, "x"), column).toBe(centre);
      expect(numberAttribute(text, "y"), column).toBe(326.5);
    }
  });

  it("D3-ALM-218 OQ-2490 while a cell has the focus its row bar x 64..739 is filled menuFocusFill, every text of the row is menuFocusText and the focused cell has a 1 px outline in menuFocusText on its box", () => {
    const rig = table();
    const screen = renderRig(rig);
    const bar = byTestId(screen.root, "menu-row-bar");
    expect(boxOfRect(bar)).toEqual({ left: 64, top: 270, right: 739, bottom: 300 });
    expect(bar.getAttribute("fill")).toBe(FULL.menuFocusFill);
    const edge = byTestId(byTestId(screen.root, "menu-item-hr.onOff"), "menu-control-edge");
    expect(edge.getAttribute("stroke")).toBe(FULL.menuFocusText);
    expect(edge.getAttribute("stroke-width")).toBe("1");
    expect(outerBoxOfStroked(edge)).toEqual({ left: 179, top: 270, right: 282, bottom: 300 });
    for (const [column] of CENTRES) {
      const cell = byTestId(screen.root, `menu-item-hr.${column}`);
      expect(byTestId(cell, "menu-control-value").getAttribute("fill"), column).toBe(
        FULL.menuFocusText,
      );
      expect(allByTestId(cell, "menu-control-edge")).toHaveLength(column === "onOff" ? 1 : 0);
    }
    const names = allByTestId(screen.root, "menu-static");
    expect(names.map((name) => [name.textContent, name.getAttribute("fill")])).toEqual([
      ["Parameter", FULL.menuText],
      ["On/Off", FULL.menuText],
      ["Level", FULL.menuText],
      ["Record", FULL.menuText],
      ["High", FULL.menuText],
      ["Low", FULL.menuText],
      ["HR", FULL.menuFocusText],
      ["PR", FULL.menuText],
      ["Prev/Next", FULL.menuText],
    ]);
    const second = byTestId(byTestId(screen.root, "menu-item-pr.level"), "menu-control-value");
    expect(second.getAttribute("fill")).toBe(FULL.menuText);
    focusPanelItem(rig, "pr.high");
    screen.refresh();
    expect(boxOfRect(byTestId(screen.root, "menu-row-bar"))).toEqual({
      left: 64,
      top: 304,
      right: 739,
      bottom: 334,
    });
    expect(
      byTestId(byTestId(screen.root, "menu-item-hr.level"), "menu-control-value").getAttribute(
        "fill",
      ),
    ).toBe(FULL.menuText);
    expect(
      allByTestId(screen.root, "menu-static").map(
        (name) => name.getAttribute("fill") === FULL.menuFocusText,
      ),
    ).toEqual([false, false, false, false, false, false, false, true, false]);
  });

  it("D3-ALM-218 a numeric cell in edit keeps the edit look of D3-SCR-074 on its box, the Record cell (a drop-down that shows the notice) has the row bar and the outline when focused", () => {
    const rig = table();
    pressPanelItem(rig, "hr.high");
    const screen = renderRig(rig);
    const cell = byTestId(screen.root, "menu-item-hr.high");
    expect(boxOfRect(byTestId(cell, "menu-control-fill"))).toEqual({
      left: 516,
      top: 270,
      right: 619,
      bottom: 300,
    });
    expect(byTestId(cell, "menu-control-fill").getAttribute("fill")).toBe(FULL.menuEditFill);
    expect(byTestId(cell, "menu-control-edge").getAttribute("stroke")).toBe(FULL.menuFocusFill);
    expect(byTestId(cell, "menu-control-edge").getAttribute("stroke-width")).toBe("2");
    expect(byTestId(cell, "menu-control-value").getAttribute("fill")).toBe(FULL.menuEditText);
    expect(byTestId(screen.root, "menu-row-bar").getAttribute("fill")).toBe(FULL.menuFocusFill);
    cleanup();
    const noticeRig = table();
    focusPanelItem(noticeRig, "hr.record");
    const focused = renderRig(noticeRig);
    expect(allByTestId(focused.root, "menu-row-bar")).toHaveLength(1);
    expect(
      byTestId(byTestId(focused.root, "menu-item-hr.record"), "menu-control-edge").getAttribute(
        "stroke",
      ),
    ).toBe(FULL.menuFocusText);
  });

  it("D3-ALM-218 a focused arrow part, Auto Limits or Defaults has the focus look of D3-SCR-071 on its own box and no row bar is drawn", () => {
    for (const [id, box] of [
      ["pageDown", { left: 238, top: 342, right: 269, bottom: 374 }],
      ["autoLimits", { left: 305, top: 342, right: 498, bottom: 374 }],
      ["defaults", { left: 538, top: 342, right: 735, bottom: 374 }],
    ] as const) {
      const rig = table();
      focusPanelItem(rig, id);
      const screen = renderRig(rig);
      expect(allByTestId(screen.root, "menu-row-bar"), id).toHaveLength(0);
      const focused = byTestId(screen.root, `menu-item-${id}`);
      expect(boxOfRect(byTestId(focused, "menu-item-fill")), id).toEqual(box);
      expect(byTestId(focused, "menu-item-fill").getAttribute("fill")).toBe(FULL.menuFocusFill);
      expect(byTestId(focused, "menu-item-edge").getAttribute("stroke")).toBe(FULL.menuFocusEdge);
      expect(allByTestId(screen.root, "menu-control-edge")).toHaveLength(0);
      cleanup();
    }
  });

  it("D3-ALM-217 D3-ALM-185 one Prev/Next button: a 1 px outline in menuItemEdge x 68..269 around the arrow parts, the label centred between them; Auto Limits and Defaults are 1 px outlines with their labels centred", () => {
    const screen = renderRig(table());
    const frame = byTestId(screen.root, "menu-frame-outline");
    expect(frame.getAttribute("stroke")).toBe(FULL.menuItemEdge);
    expect(frame.getAttribute("stroke-width")).toBe("1");
    expect(outerBoxOfStroked(frame)).toEqual({ left: 68, top: 342, right: 269, bottom: 374 });
    for (const [id, centre] of [
      ["autoLimits", 402],
      ["defaults", 637],
    ] as const) {
      const button = byTestId(screen.root, `menu-item-${id}`);
      expect(byTestId(button, "menu-item-edge").getAttribute("stroke")).toBe(FULL.menuItemEdge);
      expect(byTestId(button, "menu-item-edge").getAttribute("stroke-width")).toBe("1");
      const label = byTestId(button, "menu-item-label");
      expect(label.getAttribute("text-anchor")).toBe("middle");
      expect(numberAttribute(label, "x")).toBe(centre);
    }
    for (const [id, direction] of [
      ["pageUp", "up"],
      ["pageDown", "down"],
    ] as const) {
      const part = byTestId(screen.root, `menu-item-${id}`);
      expect(byTestId(part, "chevron").getAttribute("data-direction")).toBe(direction);
      expect(byTestId(part, "menu-item-edge").getAttribute("stroke")).toBe(FULL.menuItemEdge);
    }
  });

  it("D3-ALM-193 D3-ALM-217 the Desat row shows greyed texts in menuDisabledText with no chrome while the focus is elsewhere; the row bar takes the texts of the focused row", () => {
    const rig = table();
    focusPanelItem(rig, "pageDown");
    press(rig);
    const screen = renderRig(rig);
    expect(allByTestId(screen.root, "menu-row-bar")).toHaveLength(0);
    for (const column of ["onOff", "level", "high"]) {
      const cell = byTestId(screen.root, `menu-item-desat.${column}`);
      expect(byTestId(cell, "menu-control-value").getAttribute("fill"), column).toBe(
        FULL.menuDisabledText,
      );
      expect(allByTestId(cell, "menu-control-edge")).toHaveLength(0);
      expect(allByTestId(cell, "menu-control-fill")).toHaveLength(0);
    }
    focusPanelItem(rig, "desat.low");
    screen.refresh();
    expect(boxOfRect(byTestId(screen.root, "menu-row-bar"))).toMatchObject({ top: 304 });
    expect(
      byTestId(byTestId(screen.root, "menu-item-desat.onOff"), "menu-control-value").getAttribute(
        "fill",
      ),
    ).toBe(FULL.menuFocusText);
  });

  it("D3-ALM-188 each row shows its values: On or Off, the level, Off in Record, the limits as integers", () => {
    const view = viewOf(table());
    expect(
      ["onOff", "level", "record", "high", "low"].map(
        (column) => item(view, `hr.${column}`).control?.value,
      ),
    ).toEqual(["On", "Med", "Off", "120", "50"]);
    expect(
      ["onOff", "level", "record", "high", "low"].map(
        (column) => item(view, `pr.${column}`).control?.value,
      ),
    ).toEqual(["Off", "Med", "Off", "120", "50"]);
  });

  it("D3-ALM-193 the Desat row shows the SpO2 switch and High, --- in High and the desaturation limit in Low; the FiCO2 row --- in Low", () => {
    const rig = table();
    focusPanelItem(rig, "pageDown");
    press(rig);
    const view = viewOf(rig);
    expect(
      ["onOff", "level", "record", "high", "low"].map(
        (column) => item(view, `desat.${column}`).control?.value,
      ),
    ).toEqual(["On", "High", "Off", "---", "80"]);
    expect(
      ["onOff", "level", "high", "low"].map((column) => item(view, `desat.${column}`).disabled),
    ).toEqual([true, true, true, false]);
    for (let page = 0; page < 3; page += 1) {
      press(rig);
    }
    const last = viewOf(rig);
    expect(item(last, "fico2.low").control?.value).toBe("---");
    expect(item(last, "fico2.low").disabled).toBe(true);
  });

  it("D3-SCR-074 D3-ALM-189 a cell in edit takes the numeric edit look: menuEditFill with a menuFocusFill outline of 2 px, and turning changes the value", () => {
    const rig = table();
    pressPanelItem(rig, "hr.high");
    const screen = renderRig(rig);
    const cell = byTestId(screen.root, "menu-item-hr.high");
    expect(cell.getAttribute("data-editing")).toBe("true");
    expect(byTestId(cell, "menu-control-fill").getAttribute("fill")).toBe(FULL.menuEditFill);
    const edge = byTestId(cell, "menu-control-edge");
    expect(edge.getAttribute("stroke")).toBe(FULL.menuFocusFill);
    expect(allByTestId(cell, "menu-item-label")).toHaveLength(0);
    turn(rig, -1);
    screen.refresh();
    expect(
      byTestId(byTestId(screen.root, "menu-item-hr.high"), "menu-control-value").textContent,
    ).toBe("119");
  });

  it.each(["cs", "uk"] as const)(
    "D3-ALM-185 D3-ALM-217 UI-34 the %s headings, row names and values fit their column: every text is narrowed to its column width (104 px) or to the space left of the first cell (108 px)",
    (language) => {
      const rig = table();
      const view = viewOf(rig, language);
      expect(new Set(view.statics.map((entry) => entry.text)).size).toBe(9);
      expect(view.statics.map((entry) => entry.fit)).toEqual([
        108, 104, 104, 104, 104, 104, 108, 108, 132,
      ]);
      // A wide text stands in for the font metrics that jsdom lacks, so every text has to be narrowed.
      Object.defineProperty(SVGElement.prototype, "getComputedTextLength", {
        configurable: true,
        value: (): number => 1000,
      });
      try {
        const screen = renderRig(rig, language);
        const scaleOf = (text: Element): number =>
          text.getAttribute("data-face") === "message" ? 0.94 : 1;
        const statics = allByTestId(screen.root, "menu-static");
        expect(statics).toHaveLength(view.statics.length);
        statics.forEach((text, index) => {
          const limit = view.statics.at(index)?.fit ?? Number.NaN;
          expect(
            Number(text.getAttribute("textLength")) * scaleOf(text),
            `${language} ${text.textContent}`,
          ).toBeLessThanOrEqual(limit + 0.01);
        });
        for (const text of allByTestId(screen.root, "menu-control-value")) {
          const narrowed = Number(text.getAttribute("textLength")) * scaleOf(text);
          expect(narrowed, `${language} ${text.textContent}`).toBeLessThanOrEqual(100.01);
          expect(narrowed).toBeGreaterThan(0);
        }
      } finally {
        // jsdom has no measuring function, so the stub is removed and no other test sees one.
        Reflect.deleteProperty(SVGElement.prototype, "getComputedTextLength");
      }
    },
  );
});
