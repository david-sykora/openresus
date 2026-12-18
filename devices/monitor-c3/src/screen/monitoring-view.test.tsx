import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { click, powerOn, profileWith } from "../machine/harness.test-support.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import {
  PARAMETER_FIELD_IDS,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  fieldRect,
  separatorRects,
} from "./geometry.js";
import { SCREEN_SURFACE } from "./layout.js";
import { renderScreen } from "./screen.test-support.js";

import type { PixelRect } from "./geometry.js";
import type { ScreenFixture } from "./screen.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

function home(
  key: "on" | "aed" | "manual" = "on",
  options: Parameters<typeof renderScreen>[0] = {},
): ScreenFixture {
  const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS, ...options });
  powerOn(screen.harness, key);
  return screen;
}

/** The covered rows and columns of a set of rectangles, as `x..x` and `y..y` text for readable failures. */
function spans(rects: readonly PixelRect[]): readonly string[] {
  return rects.map(
    (rect) =>
      `${String(rect.x)}..${String(rect.x + rect.width - 1)} / ${String(rect.y)}..${String(rect.y + rect.height - 1)}`,
  );
}

describe("display geometry and regions", () => {
  it("C3-SCR-001 draws the screen at 640 x 480 logical px: the surface, the layers and the sub-stage input agree", () => {
    expect(SCREEN_SURFACE).toEqual({ width: 640, height: 480 });
    expect([SCREEN_WIDTH, SCREEN_HEIGHT]).toEqual([640, 480]);
    const screen = home();
    for (const id of ["screen-back", "screen-front"]) {
      expect([
        screen.byId(id).getAttribute("width"),
        screen.byId(id).getAttribute("height"),
      ]).toEqual(["640", "480"]);
    }
  });

  it("C3-SCR-003 draws, top to bottom, the status/alarm line, the parameter area, the curve area, the message line and the softkey line", () => {
    const screen = home();
    screen.harness.actor.send({ type: "msg.add", key: "notImplemented", params: {} });
    const top = (id: string): number => {
      const element = screen.byId(id);
      const rect = element.tagName === "rect" ? element : element.querySelector("rect");
      return Number(rect?.getAttribute("y"));
    };
    const parameter = Number(
      screen.byId("parameter-field").querySelector("rect")?.getAttribute("y"),
    );
    const order = [
      top("status-line"),
      parameter,
      top("curve-fill"),
      top("message-line"),
      top("softkey-line"),
    ];
    expect(order).toEqual([0, 25, 73, 406, 456]);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("C3-SCR-003 lets the curve area reach the softkey line while no message line is drawn", () => {
    const screen = home();
    expect(screen.view.container.querySelector("[data-testid='message-line']")).toBeNull();
    const fills = [...screen.view.container.querySelectorAll("[data-testid='curve-fill']")];
    const last = fills.at(-1);
    expect(Number(last?.getAttribute("y")) + Number(last?.getAttribute("height")) - 1).toBe(454);
  });

  it("C3-SCR-004 gives the regions the rows of the specification: status line 0..24, parameter row 25..70, curve area 73..454, softkey line 456..479", () => {
    const screen = home();
    const rect = (id: string): readonly number[] => {
      const element = screen.byId(id).querySelector("rect");
      return ["y", "height"].map((name) => Number(element?.getAttribute(name)));
    };
    expect(rect("status-line")).toEqual([0, 25]);
    expect(rect("parameter-field")).toEqual([25, 46]);
    expect(rect("softkey-line")).toEqual([456, 24]);
    expect(fieldRect("curve1").y).toBe(73);
    expect(fieldRect("curve4").y + fieldRect("curve4").height - 1).toBe(454);
  });

  it("C3-SCR-005 separates the fields by 2 px lines and frames the screen by 1 px lines at x 0 and x 639 from y 25 to y 455", () => {
    expect(spans(separatorRects("monitoring"))).toEqual([
      "127..128 / 25..70",
      "255..256 / 25..70",
      "383..384 / 25..70",
      "511..512 / 25..70",
      "0..639 / 71..72",
      "0..639 / 167..168",
      "0..639 / 263..264",
      "0..639 / 359..360",
      "0..639 / 455..455",
      "0..0 / 25..455",
      "639..639 / 25..455",
    ]);
    const screen = home();
    const fills = [...screen.byId("screen-back").querySelectorAll(":scope > rect")].map((rect) =>
      rect.getAttribute("fill"),
    );
    expect(fills.filter((fill) => fill === "#3A5060")).toHaveLength(11);
  });

  it("C3-SCR-006 keeps the status line, the parameter row and curve fields 1 and 2 in AED and manual mode, with a 1 px line at y 263 above the panel y 264..479", () => {
    expect(spans(separatorRects("aed"))).toEqual([
      "127..128 / 25..70",
      "255..256 / 25..70",
      "383..384 / 25..70",
      "511..512 / 25..70",
      "0..639 / 71..72",
      "0..639 / 167..168",
      "0..639 / 263..263",
      "0..0 / 25..263",
      "639..639 / 25..263",
    ]);
    const screen = home("manual");
    expect([
      screen.byId("panel").getAttribute("y"),
      screen.byId("panel").getAttribute("height"),
    ]).toEqual(["264", "216"]);
    expect(screen.view.container.querySelectorAll("[data-testid='curve-fill']")).toHaveLength(2);
    expect(screen.byId("status-line")).toBeTruthy();
    expect(screen.view.container.querySelectorAll("[data-testid='parameter-field']")).toHaveLength(
      5,
    );
  });

  it("C3-SCR-006 draws the panel and its softkey row in the panel colour of the mode with no separator between them", () => {
    const screen = home("aed");
    const rects = [...screen.byId("screen-back").querySelectorAll(":scope > rect")];
    const line = rects.filter((rect) => rect.getAttribute("y") === "455");
    expect(line).toHaveLength(0);
    expect(screen.byId("softkey-line").querySelector("rect")?.getAttribute("fill")).toBe(
      screen.byId("panel").getAttribute("fill"),
    );
  });
});

describe("the fixed monitoring view", () => {
  it("C3-SCR-076 draws the status line, five parameter fields in one row, four curve fields stacked full width and the softkey line", () => {
    const screen = home();
    expect(PARAMETER_FIELD_IDS).toHaveLength(5);
    const grid = [
      ...screen.view.container.querySelectorAll("[data-testid='parameter-field']"),
      ...screen.view.container.querySelectorAll("[data-testid='curve-fill']"),
    ].map((element) => {
      const rect = element.tagName === "rect" ? element : element.querySelector("rect");
      return ["x", "y", "width", "height"].map((name) => Number(rect?.getAttribute(name)));
    });
    expect(grid).toEqual([
      [1, 25, 126, 46],
      [129, 25, 126, 46],
      [257, 25, 126, 46],
      [385, 25, 126, 46],
      [513, 25, 126, 46],
      [1, 73, 638, 94],
      [1, 169, 638, 94],
      [1, 265, 638, 94],
      [1, 361, 638, 94],
    ]);
  });

  it("C3-SCR-077 shows Views in slot 2 of the softkey line; the notice behind it is drawn by the notice area", () => {
    const screen = home();
    const views = screen.textOf("Views");
    expect(Number(views.getAttribute("x"))).toBeCloseTo(137.14, 1);
  });

  it("C3-SCR-079 draws View 1 again at every switch-on: nothing of the previous mission stays on the screen", () => {
    const screen = home();
    screen.harness.actor.send({ type: "dial.rotate", delta: 1 });
    click(screen.harness, "on");
    click(screen.harness, "soft4");
    screen.harness.clock.advanceBy(6000);
    powerOn(screen.harness);
    const labels = [...screen.view.container.querySelectorAll("[data-testid='curve-labels']")].map(
      (group) => group.querySelector("text")?.textContent,
    );
    expect(labels).toEqual(["DEauto", "III", "Pleth", "CO2 No Sensor"]);
    expect(
      screen.view.container.querySelector("[data-field='parameter1'] rect")?.getAttribute("fill"),
    ).toBe("#000000");
  });

  it("C3-SET-030 draws the factory view whatever the profile and has no setting for the view", () => {
    const factory = home();
    const html = factory.view.container.querySelectorAll("[data-testid='curve-labels']").length;
    cleanup();
    const other = home("on", { setup: profileWith({ display: { colours: "default" } }) });
    expect(other.view.container.querySelectorAll("[data-testid='curve-labels']")).toHaveLength(
      html,
    );
    expect(Object.keys(profileWith({}))).not.toContain("view");
  });

  it("C3-SET-031 draws the curves II/DE, III, Pleth and CO2 in the order of the factory view", () => {
    const labels = [...home().view.container.querySelectorAll("[data-testid='curve-labels']")].map(
      (group) => group.querySelector("text")?.textContent,
    );
    expect(labels).toEqual(["DEauto", "III", "Pleth", "CO2 No Sensor"]);
  });

  it("C3-SET-032 draws the parameters HR, SpO2, PR, NIBP and CO2 in the order of the factory view", () => {
    const labels = [
      ...home().view.container.querySelectorAll("[data-testid='parameter-field']"),
    ].map((field) => field.querySelectorAll("text")[0]?.textContent);
    expect(labels).toEqual(["HR", "SpO2", "PR", "NIBP", "CO2"]);
  });

  it("C3-SET-033 draws the parameters in the horizontal arrangement with four lines of curves", () => {
    const rects = PARAMETER_FIELD_IDS.map((id) => fieldRect(id));
    expect(new Set(rects.map((rect) => rect.y)).size).toBe(1);
    expect(rects.map((rect) => rect.x)).toEqual(
      [...rects.map((rect) => rect.x)].sort((a, b) => a - b),
    );
    expect(home().view.container.querySelectorAll("[data-testid='curve-fill']")).toHaveLength(4);
  });
});
