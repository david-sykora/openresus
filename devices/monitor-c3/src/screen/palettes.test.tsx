import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { click, hold, powerOn, profileWith } from "../machine/harness.test-support.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { markupOf, renderScreen } from "./screen.test-support.js";
import { faceClass } from "./ScreenText.js";
import { SCREEN_THEME } from "./theme.js";
import { TEXT_STYLES, baselineOf } from "./typography.js";

import type { ScreenFixture } from "./screen.test-support.js";
import type { ColourToken } from "./theme.js";

const SPEC_FILES = import.meta.glob<string>("../../../../docs/devices/monitor-c3/02-screen.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const SPEC = Object.values(SPEC_FILES).join("");

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

function home(options: Parameters<typeof renderScreen>[0] = {}): ScreenFixture {
  const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS, ...options });
  powerOn(screen.harness);
  return screen;
}

/** The background of the screen: the first rectangle of the layer under the curves. */
function background(screen: ScreenFixture): string | null {
  return screen.byId("screen-back").querySelector("rect")?.getAttribute("fill") ?? null;
}

/** The rows of the table of one section of 02-screen: the cells of every line that starts with the cell prefix. */
function specRows(prefix: string): readonly (readonly string[])[] {
  return SPEC.split("\n")
    .filter((line) => line.startsWith(prefix))
    .map((line) => line.split("|").map((cell) => cell.trim().replaceAll("`", "")));
}

function isToken(name: string): name is ColourToken {
  return Object.keys(SCREEN_THEME.default).includes(name);
}

/** The token of a cell of the palette table; a name that is no token fails the test. */
function tokenOf(name: string): ColourToken {
  if (!isToken(name)) {
    throw new Error(`${name} is no colour token`);
  }
  return name;
}

describe("palettes", () => {
  it("C3-SCR-080 draws the dark palette at every switch-on of a built-in profile and the light palette for the setup value default", () => {
    expect(background(home())).toBe("#000000");
    cleanup();
    const light = home({ setup: profileWith({ display: { colours: "default" } }) });
    expect(background(light)).toBe("#FFFFFF");
    expect(Object.keys(SCREEN_THEME)).toEqual(["inverted", "default"]);
  });

  it("C3-SCR-081 toggles the palette when Monitor has been held for 3 s, changes nothing else and does not store it", () => {
    const screen = home();
    const content = (): string => screen.byId("energy-block").textContent;
    const before = content();
    hold(screen.harness, "monitor", 3000);
    expect(background(screen)).toBe("#FFFFFF");
    expect(content()).toBe(before);
    expect(screen.view.getAllByTestId("parameter-field")).toHaveLength(5);
    hold(screen.harness, "monitor", 3000);
    expect(background(screen)).toBe("#000000");
    hold(screen.harness, "monitor", 3000);
    click(screen.harness, "on");
    click(screen.harness, "soft4");
    screen.harness.clock.advanceBy(6000);
    powerOn(screen.harness);
    expect(background(screen)).toBe("#000000");
  });

  it("C3-SCR-082 holds the Light column of the palette table of the specification", () => {
    const rows = specRows("| `").filter((cells) => isToken(cells[1] ?? ""));
    for (const cells of rows) {
      expect(entryOf(SCREEN_THEME.default, tokenOf(cells[1] ?? "")), cells[1]).toBe(cells[4]);
    }
    expect(rows).toHaveLength(Object.keys(SCREEN_THEME.default).length);
  });

  it("C3-SCR-083 holds the Dark column of the palette table of the specification: every token, both palettes", () => {
    const rows = specRows("| `").filter((cells) => /^#[0-9A-F]{6}$/u.test(cells[3] ?? ""));
    expect(rows.map((cells) => cells[1])).toEqual(Object.keys(SCREEN_THEME.inverted));
    for (const cells of rows) {
      const token = tokenOf(cells[1] ?? "");
      expect(entryOf(SCREEN_THEME.inverted, token), token).toBe(cells[3]);
      expect(entryOf(SCREEN_THEME.default, token), token).toBe(cells[4]);
    }
  });

  it("C3-SCR-084 takes the palette change into the next frame: every element is drawn in the other palette at once", () => {
    const screen = home();
    const dark = markupOf(screen.byId("screen-back"));
    hold(screen.harness, "monitor", 3000);
    const light = markupOf(screen.byId("screen-back"));
    expect(light).not.toBe(dark);
    expect(light).toContain(SCREEN_THEME.default.statusFill);
    expect(light).not.toContain(SCREEN_THEME.inverted.statusFill);
  });

  it("C3-SCR-085 simulates no brightness, dim level or AutoDim: the screen is always at full brightness", () => {
    expect(Object.keys(SCREEN_THEME.inverted).filter((key) => /bright|dim/iu.test(key))).toEqual(
      [],
    );
    const screen = home();
    screen.harness.clock.advanceBy(600_000);
    screen.refresh();
    const style = screen.view.getByTestId("monitor-c3-screen").getAttribute("style") ?? "";
    expect(style).not.toMatch(/opacity|filter/u);
    expect(monitorC3FactoryProfile.display).toEqual({ colours: "inverted" });
  });
});

describe("typography", () => {
  it("C3-SCR-086 sets status-line texts, softkey labels and menu rows in Noto Sans Regular 15 px with capitals of 11 px", () => {
    expect(TEXT_STYLES.text).toEqual({ face: "regular", sizePx: 15, heightPx: 11 });
    expect(baselineOf(6, "text")).toBe(17);
  });

  it("C3-SCR-087 sets main-menu and submenu items in Regular 20 px with capitals of 14 px", () => {
    expect(TEXT_STYLES.menuItem).toEqual({ face: "regular", sizePx: 20, heightPx: 14 });
  });

  it("C3-SCR-088 sets the message line in Bold 21 px with capitals of 15 px", () => {
    expect(TEXT_STYLES.message).toEqual({ face: "bold", sizePx: 21, heightPx: 15 });
  });

  it("C3-SCR-089 sets parameter and curve labels in Bold 13 px with capitals of 9 px", () => {
    expect(TEXT_STYLES.label).toEqual({ face: "bold", sizePx: 13, heightPx: 9 });
  });

  it("C3-SCR-090 sets units, limits, 1mV and the second line of a curve label in Regular 10 px with capitals of 7 px", () => {
    expect(TEXT_STYLES.unit).toEqual({ face: "regular", sizePx: 10, heightPx: 7 });
  });

  it("C3-SCR-091 sets the value in a parameter field in ExtraCondensed Bold 39 px with digits of 28 px", () => {
    expect(TEXT_STYLES.value).toEqual({ face: "value", sizePx: 39, heightPx: 28 });
  });

  it("C3-SCR-092 sets NIBP systolic, diastolic and MAP in ExtraCondensed Bold 19 px with digits of 14 px", () => {
    expect(TEXT_STYLES.bigValue).toEqual({ face: "value", sizePx: 19, heightPx: 14 });
  });

  it("C3-SCR-086 holds the em sizes and heights of the typography table of the specification", () => {
    const rows = specRows("| C3-SCR-08")
      .concat(specRows("| C3-SCR-09"))
      .filter((cells) => /^\d+$/u.test(cells[4] ?? ""));
    const spec = rows.map((cells) => [Number(cells[4]), Number(/^\d+/u.exec(cells[5] ?? "")?.[0])]);
    const ours = [
      TEXT_STYLES.text,
      TEXT_STYLES.menuItem,
      TEXT_STYLES.message,
      TEXT_STYLES.label,
      TEXT_STYLES.unit,
      TEXT_STYLES.value,
      TEXT_STYLES.bigValue,
    ].map((style) => [style.sizePx, style.heightPx]);
    expect(spec).toEqual(ours);
  });

  it("C3-SCR-094 draws the three text classes in three bundled faces and no other font family in the markup", () => {
    const screen = home();
    const classes = (content: string): string | null =>
      screen.textOf(content).getAttribute("class");
    const regular = classes("Pat.ID n/a");
    const bold = classes("HR");
    expect(new Set([regular, bold, faceClass("value")]).size).toBe(3);
    expect(faceClass("regular")).toBe(regular);
    expect(faceClass("bold")).toBe(bold);
    expect(markupOf(screen.view.container)).not.toMatch(/font-family/u);
  });
});

describe("rendering rules", () => {
  it("C3-SCR-096 lays the screen out in px only: the markup holds no percentage, relative or viewport unit and no media query", () => {
    const screen = home();
    const markup = markupOf(screen.view.container);
    expect(markup).not.toMatch(/\d(%|em|rem|vw|vh|vmin|vmax)["; ]/u);
    expect(markup).not.toMatch(/@media/u);
    const svg = screen.byId("screen-back");
    expect([svg.getAttribute("width"), svg.getAttribute("height")]).toEqual(["640", "480"]);
    expect(svg.getAttribute("viewBox")).toBe("0 0 640 480");
  });

  it("C3-SCR-098 renders the same pixels for the same state and clock: a pure function of the machine and the injected clock", () => {
    const first = home();
    first.harness.clock.advanceBy(1500);
    first.refresh();
    const html = markupOf(first.view.container).replace(/\s+/gu, " ");
    first.refresh();
    expect(markupOf(first.view.container).replace(/\s+/gu, " ")).toBe(html);
    cleanup();
    const second = home();
    second.harness.clock.advanceBy(1500);
    second.refresh();
    expect(markupOf(second.view.container).replace(/\s+/gu, " ")).toBe(html);
  });
});
