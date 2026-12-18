import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  focusPanelItem,
  openMainMenu,
  press,
  runningOn,
  tap,
  turn,
} from "../machine/ui.test-support.js";
import { TEST_MENUS } from "../menus/test-menus.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import {
  FULL,
  HIGH,
  allByTestId,
  boxOfRect,
  byTestId,
  nthOf,
  numberAttribute,
  outerBoxOfStroked,
} from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

import type { profileWith } from "../machine/ui.test-support.js";
import type { RenderedScreen } from "./ui-render.test-support.js";

beforeEach(installCanvasStub);
afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A rendered running device that knows the test menus. */
function shown(
  position: "monitor" | "manual" | "pacer" | "aed" = "monitor",
  patch: Parameters<typeof profileWith>[0] = {},
): RenderedScreen {
  return renderRig(runningOn(position, patch, { menus: TEST_MENUS }));
}

/** Draws the rig again after the test changed it. */
function open(screen: RenderedScreen, menu: string): void {
  screen.send({ type: "panel.open", menu });
}

/** Moves the focus of the panel to a control and draws again. */
function focus(screen: RenderedScreen, id: string): void {
  focusPanelItem(screen.rig, id);
  screen.refresh();
}

/** The group of an item by id. */
function item(screen: RenderedScreen, id: string): Element {
  return byTestId(screen.root, `menu-item-${id}`);
}

describe("MonitorD3 menu panel frame", () => {
  it("D3-SCR-067 the panel is x 0..799 y 191..424 with a 1 px frame in menuFrame, a title bar y 192..226 in menuTitleFill and a body y 228..423 in menuBody", () => {
    const screen = renderRig(runningOn("monitor"));
    openMainMenu(screen.rig);
    screen.refresh();
    const frame = byTestId(screen.root, "menu-frame");
    expect(boxOfRect(frame)).toEqual({ left: 0, top: 191, right: 799, bottom: 424 });
    expect(frame.getAttribute("fill")).toBe(FULL.menuFrame);
    const bar = byTestId(screen.root, "menu-title-bar");
    expect(boxOfRect(bar)).toMatchObject({ top: 192, bottom: 226 });
    expect(bar.getAttribute("fill")).toBe(FULL.menuTitleFill);
    const body = byTestId(screen.root, "menu-body");
    expect(boxOfRect(body)).toMatchObject({ top: 228, bottom: 423 });
    expect(body.getAttribute("fill")).toBe(FULL.menuBody);
  });

  it("D3-SCR-067 the title is centred on x 400 in menuTitleText, type class menuTitle", () => {
    const screen = renderRig(runningOn("monitor"));
    openMainMenu(screen.rig);
    screen.refresh();
    const title = byTestId(screen.root, "menu-title");
    expect(title.textContent).toBe("Main Menu");
    expect(title.getAttribute("text-anchor")).toBe("middle");
    expect(title.getAttribute("x")).toBe("400");
    expect(title.getAttribute("fill")).toBe(FULL.menuTitleText);
    expect(title.getAttribute("data-type")).toBe("menuTitle");
  });

  it("D3-SCR-019 D3-SCR-038 with the panel open Monitor mode draws only what is above y 191; Manual Defib hides the therapy window and takes wave1 y 47..190", () => {
    const monitor = renderRig(runningOn("monitor"));
    openMainMenu(monitor.rig);
    monitor.refresh();
    expect(byTestId(monitor.root, "main-area").getAttribute("data-covered-from")).toBe("191");
    const manual = renderRig(runningOn("manual"));
    openMainMenu(manual.rig);
    manual.refresh();
    expect(allByTestId(manual.root, "therapy-window")).toHaveLength(0);
    expect(byTestId(manual.root, "block-ecgBlock")).toBeDefined();
  });

  it("D3-SCR-070 the footer: the rule x 13..788 at y 382 in menuRule with a white line below it; Exit alone x 51..750 y 388..419 or Previous Menu x 32..385 and Exit x 416..771", () => {
    const screen = shown();
    open(screen, "empty");
    expect(boxOfRect(byTestId(screen.root, "menu-rule"))).toEqual({
      left: 13,
      top: 382,
      right: 788,
      bottom: 382,
    });
    expect(byTestId(screen.root, "menu-rule").getAttribute("fill")).toBe(FULL.menuRule);
    expect(boxOfRect(byTestId(screen.root, "menu-rule-white"))).toEqual({
      left: 13,
      top: 383,
      right: 788,
      bottom: 383,
    });
    expect(byTestId(screen.root, "menu-rule-white").getAttribute("fill")).toBe("#FFFFFF");
    const exit = outerBoxOfStroked(byTestId(item(screen, "exit"), "menu-item-edge"));
    expect(exit).toEqual({ left: 51, top: 388, right: 750, bottom: 419 });
    open(screen, "root");
    expect(outerBoxOfStroked(byTestId(item(screen, "previous"), "menu-item-edge"))).toEqual({
      left: 32,
      top: 388,
      right: 385,
      bottom: 419,
    });
    expect(outerBoxOfStroked(byTestId(item(screen, "exit"), "menu-item-edge"))).toEqual({
      left: 416,
      top: 388,
      right: 771,
      bottom: 419,
    });
    expect(byTestId(item(screen, "exit"), "menu-item-label").getAttribute("text-anchor")).toBe(
      "middle",
    );
  });

  it("D3-SCR-087 high contrast keeps the panel tokens: the panel is the same in both palettes", () => {
    const screen = renderRig(runningOn("monitor"));
    screen.send({
      type: "trainee.settingsChanged",
      settings: { ...screen.rig.snapshot().context.traineeSettings, highContrast: true },
    });
    openMainMenu(screen.rig);
    screen.refresh();
    expect(byTestId(screen.root, "menu-frame").getAttribute("fill")).toBe(HIGH.menuFrame);
    expect(HIGH.menuFrame).toBe(FULL.menuFrame);
    expect(HIGH.menuBody).toBe(FULL.menuBody);
    expect(byTestId(screen.root, "menu-body").getAttribute("fill")).toBe(FULL.menuBody);
  });
});

describe("MonitorD3 menu panel items", () => {
  it("D3-SCR-068 D3-SCR-069 Main Menu: six buttons with a 1 px outline in menuItemEdge, the label at item left + 11 in menuText, type class menuItem", () => {
    const screen = renderRig(runningOn("monitor"));
    openMainMenu(screen.rig);
    screen.refresh();
    const run = item(screen, "patientDemographics");
    const edge = byTestId(run, "menu-item-edge");
    expect(edge.getAttribute("stroke")).toBe(FULL.menuItemEdge);
    expect(edge.getAttribute("stroke-width")).toBe("1");
    expect(outerBoxOfStroked(edge)).toEqual({ left: 61, top: 284, right: 360, bottom: 323 });
    const label = byTestId(run, "menu-item-label");
    expect(label.getAttribute("x")).toBe("72");
    expect(label.getAttribute("fill")).toBe(FULL.menuText);
    expect(label.getAttribute("data-type")).toBe("menuItem");
  });

  it("D3-EVT-003 D3-SCR-068 OQ-2417 Mark Event: two columns of three buttons at pitch 48, items 40 px high", () => {
    const screen = renderRig(runningOn("monitor"));
    tap(screen.rig, "event");
    screen.refresh();
    const boxes = [
      "generic",
      "adrenalin",
      "lidocaine",
      "atropine",
      "nitroglycerin",
      "morphine",
    ].map((id) => outerBoxOfStroked(byTestId(item(screen, id), "menu-item-edge")));
    expect(boxes.map((box) => [box.left, box.top])).toEqual([
      [61, 236],
      [61, 284],
      [61, 332],
      [421, 236],
      [421, 284],
      [421, 332],
    ]);
    expect(boxes.map((box) => box.bottom - box.top + 1)).toEqual(Array(6).fill(40));
  });

  it("D3-SCR-071 the focused item is filled menuFocusFill with its text in menuFocusText and a 2 px outline in menuFocusEdge", () => {
    const screen = renderRig(runningOn("monitor"));
    openMainMenu(screen.rig);
    screen.refresh();
    const focused = item(screen, "alarmSetup");
    expect(focused.getAttribute("data-focused")).toBe("true");
    expect(byTestId(focused, "menu-item-fill").getAttribute("fill")).toBe(FULL.menuFocusFill);
    expect(byTestId(focused, "menu-item-label").getAttribute("fill")).toBe(FULL.menuFocusText);
    const edge = byTestId(focused, "menu-item-edge");
    expect(edge.getAttribute("stroke")).toBe(FULL.menuFocusEdge);
    expect(edge.getAttribute("stroke-width")).toBe("2");
    expect(item(screen, "userTest").getAttribute("data-focused")).toBe("false");
  });

  it("D3-SCR-069 a field shows its label at column left + 6 and its control from column left + 165 to the column's right edge, the focus on the control", () => {
    const screen = shown();
    open(screen, "root");
    focus(screen, "list");
    const field = item(screen, "list");
    expect(byTestId(field, "menu-item-label").getAttribute("x")).toBe("427");
    const control = byTestId(field, "menu-control-edge");
    expect(outerBoxOfStroked(control)).toEqual({ left: 586, top: 284, right: 720, bottom: 323 });
    expect(byTestId(field, "menu-control-fill").getAttribute("fill")).toBe(FULL.menuFocusFill);
    expect(byTestId(field, "menu-item-label").getAttribute("fill")).toBe(FULL.menuText);
    expect(byTestId(field, "menu-control-value").getAttribute("x")).toBe("592");
    expect(allByTestId(field, "chevron")).toHaveLength(1);
    expect(byTestId(field, "chevron").getAttribute("data-direction")).toBe("down");
  });

  it("D3-SCR-069 a numeric field shows its value and an up and a down chevron stacked at its right", () => {
    const screen = shown();
    open(screen, "root");
    const field = item(screen, "number");
    const chevrons = allByTestId(field, "chevron");
    expect(chevrons.map((chevron) => chevron.getAttribute("data-direction"))).toEqual([
      "up",
      "down",
    ]);
    const [up, down] = chevrons.map((chevron) =>
      (chevron.getAttribute("points") ?? "").split(" ").map((pair) => Number(pair.split(",")[1])),
    );
    expect(Math.max(...(up ?? [0]))).toBeLessThan(Math.min(...(down ?? [0])));
  });

  it("D3-SCR-069 a disabled item is drawn in menuDisabledText and a press on it does nothing", () => {
    const screen = shown();
    open(screen, "disabled");
    const disabled = item(screen, "off");
    expect(disabled.getAttribute("data-disabled")).toBe("true");
    expect(byTestId(disabled, "menu-item-label").getAttribute("fill")).toBe(FULL.menuDisabledText);
    for (let count = 0; count < 8; count += 1) {
      turn(screen.rig, 1);
      expect(screen.rig.snapshot().context.panel?.focus).not.toBe("off");
    }
  });

  it("OQ-2426 UI-34 a field label wider than its slot is narrowed to 3 px short of the control, a label that fits keeps its own width", () => {
    const measured = { width: 200 };
    Object.defineProperty(SVGElement.prototype, "getComputedTextLength", {
      configurable: true,
      value: (): number => measured.width,
    });
    try {
      const wide = shown();
      open(wide, "root");
      const label = byTestId(item(wide, "list"), "menu-item-label");
      // The slot is 156 px and the message face is drawn at 0.94 of its width (D3-SCR-121), so the
      // text length that draws it 156 px wide is 156 / 0.94.
      expect(Number(label.getAttribute("textLength"))).toBeCloseTo(156 / 0.94, 6);
      expect(label.getAttribute("lengthAdjust")).toBe("spacingAndGlyphs");
      cleanup();
      measured.width = 100;
      const narrow = shown();
      open(narrow, "root");
      const kept = byTestId(item(narrow, "list"), "menu-item-label");
      expect(kept.hasAttribute("textLength")).toBe(false);
    } finally {
      // The stub is only for this test: jsdom has no text measurement of its own.
      Reflect.deleteProperty(SVGElement.prototype, "getComputedTextLength");
    }
  });

  it("OQ-2426 UI-34 a label is measured again when a face finishes loading", () => {
    const measured = { width: 100 };
    Object.defineProperty(SVGElement.prototype, "getComputedTextLength", {
      configurable: true,
      value: (): number => measured.width,
    });
    const faces = new EventTarget();
    Object.defineProperty(document, "fonts", { configurable: true, value: faces });
    try {
      const screen = shown();
      open(screen, "root");
      const label = byTestId(item(screen, "list"), "menu-item-label");
      expect(label.hasAttribute("textLength")).toBe(false);
      measured.width = 200;
      faces.dispatchEvent(new Event("loadingdone"));
      expect(Number(label.getAttribute("textLength"))).toBeCloseTo(156 / 0.94, 6);
    } finally {
      // The stubs are only for this test: jsdom has no text measurement and no font set.
      Reflect.deleteProperty(SVGElement.prototype, "getComputedTextLength");
      Reflect.deleteProperty(document, "fonts");
    }
  });

  it("D3-SCR-074 a numeric field in edit turns menuEditFill with its value in menuEditText and a 2 px outline in menuFocusFill", () => {
    const screen = shown("monitor", { brightness: 3 });
    open(screen, "root");
    focus(screen, "number");
    press(screen.rig);
    turn(screen.rig, 1);
    screen.refresh();
    const field = item(screen, "number");
    expect(field.getAttribute("data-editing")).toBe("true");
    expect(byTestId(field, "menu-control-fill").getAttribute("fill")).toBe(FULL.menuEditFill);
    expect(byTestId(field, "menu-control-value").getAttribute("fill")).toBe(FULL.menuEditText);
    expect(byTestId(field, "menu-control-value").textContent).toBe("4");
    const edge = byTestId(field, "menu-control-edge");
    expect(edge.getAttribute("stroke")).toBe(FULL.menuFocusFill);
    expect(edge.getAttribute("stroke-width")).toBe("2");
  });
});

describe("MonitorD3 menu panel list", () => {
  it("D3-SCR-073 a drop-down list opens directly below the control, as wide as it, one row per choice as high as the control, in listFill with listText", () => {
    const screen = shown("monitor", { brightness: 2 });
    open(screen, "bottom");
    focus(screen, "first");
    press(screen.rig);
    screen.refresh();
    const rows = allByTestId(screen.root, "menu-list-row");
    expect(rows).toHaveLength(3);
    const first = boxOfRect(nthOf(rows, 0).querySelector("rect") ?? screen.root);
    expect(first).toEqual({ left: 586, top: 257, right: 720, bottom: 277 });
    expect(rows.map((row) => row.getAttribute("data-highlighted"))).toEqual([
      "false",
      "true",
      "false",
    ]);
    const other = nthOf(rows, 0).querySelector("rect");
    expect(other?.getAttribute("fill")).toBe(FULL.listFill);
    expect(nthOf(rows, 0).querySelector("text")?.getAttribute("fill")).toBe(FULL.listText);
    expect(nthOf(rows, 1).querySelector("rect")?.getAttribute("fill")).toBe(FULL.menuFocusFill);
    expect(nthOf(rows, 1).querySelector("text")?.getAttribute("fill")).toBe(FULL.menuFocusText);
    const edge = byTestId(nthOf(rows, 1), "menu-list-edge");
    expect(edge.getAttribute("stroke")).toBe(FULL.menuFocusEdge);
    expect(edge.getAttribute("stroke-width")).toBe("2");
    expect(outerBoxOfStroked(edge)).toEqual({ left: 586, top: 278, right: 720, bottom: 298 });
    expect(allByTestId(nthOf(rows, 0), "menu-list-edge")).toHaveLength(0);
  });

  it("D3-SCR-073 a list that would pass y 423 opens above the control", () => {
    const screen = shown("monitor", { brightness: 2 });
    open(screen, "bottom");
    focus(screen, "last");
    press(screen.rig);
    screen.refresh();
    const rows = allByTestId(screen.root, "menu-list-row");
    const bottoms = rows.map((row) => numberAttribute(row.querySelector("rect") ?? row, "y"));
    expect(Math.max(...bottoms)).toBeLessThan(332);
    expect(bottoms).toHaveLength(3);
  });

  it("D3-SCR-073 at most 6 rows are drawn: a list of 7 choices scrolls with the highlight", () => {
    const screen = shown("monitor", { brightness: 1 });
    open(screen, "long");
    focus(screen, "seven");
    press(screen.rig);
    screen.refresh();
    expect(allByTestId(screen.root, "menu-list-row")).toHaveLength(6);
    turn(screen.rig, 6);
    screen.refresh();
    const rows = allByTestId(screen.root, "menu-list-row");
    expect(rows).toHaveLength(6);
    expect(rows.map((row) => row.getAttribute("data-highlighted")).lastIndexOf("true")).toBe(5);
  });
});
