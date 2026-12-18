import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { click, dialPress, powerOn, rotate } from "../machine/harness.test-support.js";
import { TEST_HOOKS } from "../machine/hooks.test-support.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { fittingWidth, softkeyMenuBox } from "./menu-layout.js";
import { renderScreen } from "./screen.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { AreaHooks } from "../menus/area-hooks.js";
import type { SoftkeyMenuDefinition } from "../menus/softkey-menu.js";
import type { PixelRect } from "./geometry.js";
import type { ScreenFixture } from "./screen.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const VOLUME_MENU: SoftkeyMenuDefinition = {
  id: "metronome",
  slot: 1,
  modes: ["monitoring"],
  entries: [
    {
      id: "volume",
      textKey: "device.monitorC3.msg.metronomeVolume",
      stepped: false,
      edit: { min: 3, max: 10, value: 7 },
    },
    { id: "off", textKey: "device.monitorC3.msg.metronomeMenuOff" },
  ],
  initialIndex: 1,
  appliesAtOnce: false,
  clockwiseMoves: "down",
  wraps: true,
};

const HOOKS: AreaHooks = { ...DEVICE_AREA_HOOKS, softkeyMenus: () => [VOLUME_MENU] };

function open(
  hooks: AreaHooks = { ...DEVICE_AREA_HOOKS, softkeyMenus: TEST_HOOKS.softkeyMenus },
): ScreenFixture {
  const screen = renderScreen({ hooks });
  powerOn(screen.harness);
  click(screen.harness, "soft1");
  return screen;
}

function menu(screen: ScreenFixture): Element {
  return screen.byId("softkey-menu");
}

function rows(screen: ScreenFixture): readonly Element[] {
  return [...menu(screen).querySelectorAll("[data-testid='menu-row']")];
}

function frame(screen: ScreenFixture): PixelRect {
  const rect = menu(screen).querySelector("rect");
  const read = (name: string): number => Number(rect?.getAttribute(name));
  return { x: read("x"), y: read("y"), width: read("width"), height: read("height") };
}

describe("softkey context menu look", () => {
  it("C3-SCR-057 stands on the softkey line with its bottom frame at y 455: the QRS menu at x 18..103, five rows from y 335 to 455", () => {
    const screen = open();
    expect(frame(screen)).toEqual({ x: 18, y: 335, width: 86, height: 121 });
    expect(rows(screen)).toHaveLength(5);
    expect(softkeyMenuBox("qrs", 1, 120, 5)).toEqual({ x: 18, y: 335, width: 86, height: 121 });
    expect(frame(screen).y + frame(screen).height - 1).toBe(455);
  });

  it("C3-SCR-057 stacks the entries in the order of the area from the top row to the bottom row, the bottom row being the one at the opening highlight", () => {
    const screen = open();
    expect(rows(screen).map((row) => row.getAttribute("data-state"))).toEqual([
      "normal",
      "normal",
      "normal",
      "normal",
      "highlight",
    ]);
    const tops = rows(screen).map((row) => Number(row.querySelector("rect")?.getAttribute("y")));
    expect(tops).toEqual([336, 360, 384, 408, 432]);
  });

  it("C3-SCR-057 centres a menu without a given position on its softkey slot and keeps it inside x 1..638", () => {
    const first = softkeyMenuBox("other", 1, 100, 4);
    expect(first.x).toBe(1);
    const fourth = softkeyMenuBox("other", 4, 100, 3);
    expect(fourth.x).toBe(270);
    const seventh = softkeyMenuBox("other", 7, 100, 3);
    expect(seventh.x + seventh.width - 1).toBe(638);
    expect(softkeyMenuBox("other", 2, 100, 3).y).toBe(455 - 72);
  });

  it("C3-SCR-057 fits a menu without a given position to its longest text (OQ-531)", () => {
    expect(fittingWidth(["Volume 10", "Off"], false)).toBeGreaterThan(fittingWidth(["Off"], false));
    const screen = renderScreen({ hooks: HOOKS });
    powerOn(screen.harness);
    click(screen.harness, "soft1");
    const { width } = frame(screen);
    expect(width).toBe(fittingWidth(["Volume 3", "Volume 10", "Off"], false));
  });

  it("C3-SCR-057 uses the colours of C3-SCR-055: rows menuRow with menuText, the highlighted entry menuHighlight, the frame menuFrame", () => {
    const theme = SCREEN_THEME.inverted;
    const screen = open();
    expect(menu(screen).querySelector("rect")?.getAttribute("fill")).toBe(theme.menuFrame);
    expect(rows(screen)[0]?.querySelector("rect")?.getAttribute("fill")).toBe(theme.menuRow);
    expect(rows(screen)[4]?.querySelector("rect")?.getAttribute("fill")).toBe(theme.menuHighlight);
    expect(rows(screen)[4]?.querySelector("text")?.getAttribute("fill")).toBe(
      theme.menuHighlightText,
    );
  });

  it("C3-SCR-055 draws the number row of a menu with its number and turns it menuEdit while the number is edited", () => {
    const screen = renderScreen({ hooks: HOOKS });
    powerOn(screen.harness);
    click(screen.harness, "soft1");
    expect(rows(screen).map((row) => row.querySelector("text")?.textContent)).toEqual([
      "Volume 7",
      "Off",
    ]);
    rotate(screen.harness, -1);
    dialPress(screen.harness);
    expect(rows(screen)[0]?.getAttribute("data-state")).toBe("edit");
    expect(rows(screen)[0]?.querySelector("rect")?.getAttribute("fill")).toBe(
      SCREEN_THEME.inverted.menuEdit,
    );
    rotate(screen.harness, 1);
    expect(rows(screen)[0]?.querySelector("text")?.textContent).toBe("Volume 8");
  });

  it("C3-SCR-056 draws one softkey menu at a time and none after the menu closed", () => {
    const screen = open();
    expect(screen.view.container.querySelectorAll("[data-testid='softkey-menu']")).toHaveLength(1);
    click(screen.harness, "back");
    expect(screen.view.container.querySelector("[data-testid='softkey-menu']")).toBeNull();
  });

  it("C3-SCR-058 moves the highlight of the drawn menu with a further press of the softkey and with the jog dial", () => {
    const screen = open();
    click(screen.harness, "soft1");
    expect(rows(screen).map((row) => row.getAttribute("data-state"))).toEqual([
      "normal",
      "normal",
      "normal",
      "highlight",
      "normal",
    ]);
    rotate(screen.harness, 1);
    expect(rows(screen)[2]?.getAttribute("data-state")).toBe("highlight");
  });
});
