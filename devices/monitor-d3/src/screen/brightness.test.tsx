import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  press,
  pressPanelItem,
  openMainMenu,
  runningOn,
  turn,
} from "../machine/ui.test-support.js";
import { BrightnessOverlay, overlayOpacityOf } from "./BrightnessOverlay.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { Screen } from "./Screen.js";
import { translator } from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

import type { PaletteId, PowerState, ScreenView } from "../machine/index.js";

beforeEach(installCanvasStub);
afterEach(() => {
  cleanup();
  restoreCanvas();
});

describe("MonitorD3 brightness overlay", () => {
  it.each([
    [1, 0.35],
    [2, 0.3],
    [7, 0.05],
    [8, 0],
    [9, 0],
    [10, 0],
  ])("D3-SCR-079 D3-SCR-088 the level %s draws a black overlay of opacity %s", (level, opacity) => {
    expect(overlayOpacityOf(level)).toBeCloseTo(opacity, 10);
    const overlay = render(() => <BrightnessOverlay level={level} />).getByTestId(
      "brightness-overlay",
    );
    expect(Number(overlay.style.opacity)).toBeCloseTo(opacity, 10);
    expect([
      overlay.style.left,
      overlay.style.top,
      overlay.style.width,
      overlay.style.height,
    ]).toEqual(["", "", "800px", "480px"]);
    expect(overlay.getAttribute("data-level")).toBe(String(level));
  });

  it("D3-SCR-079 the overlay never goes below 0: level 11 and beyond is full brightness", () => {
    expect(overlayOpacityOf(11)).toBe(0);
  });

  function screen(
    view: ScreenView,
    palette: PaletteId,
    state: PowerState,
    level: number,
  ): ReturnType<typeof render> {
    return render(() => (
      <Screen
        view={view}
        powerState={state}
        powered
        palette={palette}
        brightness={level}
        countdown={7}
        i18n={translator()}
      />
    ));
  }

  it.each([
    ["splash", "starting"],
    ["countdown", "shuttingDown"],
    ["closing", "shuttingDown"],
  ] as const)(
    "D3-SCR-088 the overlay lies over the %s screen too, in both palettes",
    (view, state) => {
      for (const palette of ["fullColour", "highContrast"] as const) {
        const rendered = screen(view, palette, state, 1);
        expect(Number(rendered.getByTestId("brightness-overlay").style.opacity)).toBeCloseTo(
          0.35,
          10,
        );
        rendered.unmount();
      }
    },
  );

  it("D3-SCR-088 the overlay is the last element of the surface, so it covers every other element, in both palettes", () => {
    for (const palette of ["fullColour", "highContrast"] as const) {
      const rendered = screen("splash", palette, "starting", 8);
      const surface = rendered.getByTestId("monitor-d3-screen");
      expect(surface.lastElementChild?.getAttribute("data-testid")).toBe("brightness-overlay");
      rendered.unmount();
    }
  });

  it("D3-SCR-088 a dark screen (off, no power) has no overlay: nothing is drawn", () => {
    const rendered = screen("dark", "fullColour", "off", 1);
    expect(rendered.queryByTestId("brightness-overlay")).toBeNull();
  });
});

describe("MonitorD3 brightness from the Others panel", () => {
  it("D3-SCR-079 D3-OPT-038 the overlay lies over the panel too and changes at each applied value: level 10 none, level 1 opacity 0.35", () => {
    const screen = renderRig(runningOn("monitor"));
    openMainMenu(screen.rig);
    pressPanelItem(screen.rig, "others");
    pressPanelItem(screen.rig, "brightness");
    screen.refresh();
    const overlay = (): HTMLElement =>
      screen.root.querySelector<HTMLElement>('[data-testid="brightness-overlay"]') ?? screen.root;
    expect(Number(overlay().style.opacity)).toBe(0);
    turn(screen.rig, 2);
    screen.refresh();
    expect(Number(overlay().style.opacity)).toBeCloseTo(0, 10);
    turn(screen.rig, -9);
    screen.refresh();
    expect(Number(overlay().style.opacity)).toBeCloseTo(0.35, 10);
    expect(screen.root.querySelector('[data-testid="menu-panel"]')).not.toBeNull();
    press(screen.rig);
    screen.refresh();
    expect(overlay().getAttribute("data-level")).toBe("1");
    const children = [...screen.root.children];
    expect(children.indexOf(overlay())).toBe(children.length - 1);
  });
});
