import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { click, powerOn, profileWith } from "../machine/harness.test-support.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { renderScreen } from "./screen.test-support.js";
import { FIXED_COLOURS, SCREEN_THEME } from "./theme.js";

import type { ScreenFixture } from "./screen.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** The times of the draw after the On/Off key (C3-PWR-010) in ms after the key press. */
const AT = {
  splash: 3400,
  blank: 7600,
  softkeyLine: 11_700,
  softkeyLabels: 12_200,
  curveArea: 14_700,
  curveLabels: 15_500,
  parameterArea: 19_700,
  statusLine: 20_900,
  complete: 21_100,
} as const;

function starting(options: Parameters<typeof renderScreen>[0] = {}): ScreenFixture {
  const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS, ...options });
  click(screen.harness, "on");
  return screen;
}

function advanceTo(screen: ScreenFixture, ms: number): void {
  screen.harness.clock.advanceBy(ms - screen.harness.clock.now());
}

function count(screen: ScreenFixture, id: string): number {
  return screen.view.container.querySelectorAll(`[data-testid="${id}"]`).length;
}

function name(screen: ScreenFixture): string | null {
  return screen.view.getByTestId("monitor-c3-screen").getAttribute("data-screen");
}

describe("start-up screens", () => {
  it("C3-PWR-010 keeps the screen dark until +3.4 s, then shows the splash screen, the blank white screen from +7.6 s and the draw from +11.7 s", () => {
    const screen = starting();
    advanceTo(screen, AT.splash - 1);
    expect(name(screen)).toBe("dark");
    expect(screen.view.container.querySelector("svg")).toBeNull();
    advanceTo(screen, AT.splash);
    expect(name(screen)).toBe("splash");
    advanceTo(screen, AT.blank - 1);
    expect(name(screen)).toBe("splash");
    advanceTo(screen, AT.blank);
    expect(name(screen)).toBe("blank");
    expect(screen.view.container.querySelector("rect")?.getAttribute("fill")).toBe("#FFFFFF");
    expect(screen.texts()).toHaveLength(0);
    advanceTo(screen, AT.softkeyLine);
    expect(name(screen)).toBe("drawing");
  });

  it("C3-PWR-010 OQ-534 draws the monitoring view in stages: softkey line, its labels, curve area, curve labels and traces, parameter area, status line", () => {
    const screen = starting();
    advanceTo(screen, AT.softkeyLine);
    expect(count(screen, "softkey-line")).toBe(1);
    expect(screen.texts()).toHaveLength(0);
    expect([
      count(screen, "curve-fill"),
      count(screen, "parameter-field"),
      count(screen, "status-line"),
    ]).toEqual([0, 0, 0]);
    expect(screen.byId("screen-back").querySelector("rect")?.getAttribute("fill")).toBe("#FFFFFF");
    advanceTo(screen, AT.softkeyLabels);
    expect(screen.texts().map((text) => text.textContent)).toContain("QRS/PT");
    advanceTo(screen, AT.curveArea);
    expect([
      count(screen, "curve-fill"),
      count(screen, "curve-labels"),
      screen.view.container.querySelectorAll("canvas").length,
    ]).toEqual([4, 0, 0]);
    advanceTo(screen, AT.curveLabels);
    expect([
      count(screen, "curve-labels"),
      screen.view.container.querySelectorAll("canvas").length,
    ]).toEqual([4, 4]);
    expect(count(screen, "parameter-field")).toBe(0);
    advanceTo(screen, AT.parameterArea);
    expect([count(screen, "parameter-field"), count(screen, "status-line")]).toEqual([5, 0]);
    advanceTo(screen, AT.statusLine);
    expect(count(screen, "status-line")).toBe(1);
    advanceTo(screen, AT.complete);
    expect(name(screen)).toBe("home");
    expect(screen.byId("screen-back").querySelector("rect")?.getAttribute("fill")).toBe("#000000");
  });

  it("C3-PWR-010 ends the draw in the palette of the setup profile, here the light palette", () => {
    const screen = starting({ setup: profileWith({ display: { colours: "default" } }) });
    advanceTo(screen, AT.curveArea);
    const fills = [...screen.view.container.querySelectorAll("[data-testid='curve-fill']")].map(
      (fill) => fill.getAttribute("fill"),
    );
    expect(fills).toEqual(Array<string>(4).fill(SCREEN_THEME.default.background));
    advanceTo(screen, AT.complete);
    expect(screen.byId("softkey-line").querySelector("rect")?.getAttribute("fill")).toBe(
      SCREEN_THEME.default.softkeyFill,
    );
  });

  it("C3-PWR-010 skips the blank screen after a start with the AED key and draws every later phase 4.1 s earlier", () => {
    const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS });
    click(screen.harness, "aed");
    advanceTo(screen, AT.blank);
    expect(name(screen)).toBe("drawing");
    advanceTo(screen, AT.complete - 4100);
    expect(name(screen)).toBe("home");
    expect(count(screen, "panel")).toBe(1);
  });

  it("C3-PWR-011 OQ-530 draws the splash screen white in both palettes: the wordmark, three round red module symbols, three grey status lines and an hourglass", () => {
    for (const colours of ["inverted", "default"] as const) {
      const screen = starting({ setup: profileWith({ display: { colours } }) });
      advanceTo(screen, AT.splash);
      expect(screen.byId("splash").querySelector("rect")?.getAttribute("fill")).toBe(
        FIXED_COLOURS.white,
      );
      expect(screen.texts().map((text) => text.textContent)).toEqual([
        "MonitorC3",
        "Starting System",
        "Monitor mode",
        "Performing Self-Test...",
      ]);
      expect(count(screen, "module-symbol")).toBe(3);
      expect(screen.byId("status-lines").querySelector("[data-symbol='hourglass']")).not.toBeNull();
      cleanup();
    }
  });

  it("C3-PWR-011 names the start mode on the second line after a start with the AED or Manual key and draws no copyright line", () => {
    const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS });
    click(screen.harness, "manual");
    advanceTo(screen, AT.splash);
    expect(screen.texts().map((text) => text.textContent)).toContain("Manual mode");
    expect(screen.texts().some((text) => /copyright|©/iu.test(text.textContent))).toBe(false);
  });

  it("C3-PWR-011 translates the status lines", () => {
    const screen = starting({ locale: "cs" });
    advanceTo(screen, AT.splash);
    const czech = createTranslator({ locale: "cs", catalogues });
    expect(screen.texts().map((text) => text.textContent)).toContain(
      czech.t("device.monitorC3.msg.splashSelfTest"),
    );
  });
});

describe("shutdown image", () => {
  it("C3-PWR-026 OQ-530 draws grey #CCCCCC, the wordmark centred and Shutdown... with an hourglass bottom left, and nothing else", () => {
    const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS });
    powerOn(screen.harness);
    click(screen.harness, "on");
    click(screen.harness, "soft4");
    expect(name(screen)).toBe("shutdown");
    expect(screen.byId("shutdown").querySelector("rect")?.getAttribute("fill")).toBe("#CCCCCC");
    expect(screen.texts().map((text) => text.textContent)).toEqual(["MonitorC3", "Shutdown..."]);
    expect(screen.byId("status-lines").querySelector("[data-symbol='hourglass']")).not.toBeNull();
    expect(count(screen, "module-symbol")).toBe(0);
    screen.harness.clock.advanceBy(6000);
    expect(name(screen)).toBe("dark");
  });
});
