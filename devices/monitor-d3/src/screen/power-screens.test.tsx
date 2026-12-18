import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { Translator } from "@openresus/i18n";

import {
  SCREEN_SURFACE,
  SPLASH_BAND_EDGE,
  SPLASH_WORDMARK,
  SHUTDOWN_TEXT,
  splashBandEdgeY,
  splashBandPath,
} from "./layout.js";
import { textFaceWidthOf } from "./power-text-advances.test-support.js";
import { ClosingScreen, CountdownScreen, SplashScreen } from "./PowerScreens.js";
import { Screen } from "./Screen.js";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES } from "./typography.js";

import type { PaletteId, PowerState, ScreenView } from "../machine/index.js";

afterEach(cleanup);

/** The locales of the catalogues: the texts of the power screens exist in each. */
const LOCALES = ["en", "cs", "uk"] as const;

/** The expected texts of the three power-screen keys in every locale: the shut-down line, the count at its start and the closing line. */
const TEXT_ROWS = [
  ["en", "System will shut down", "10 s", "Shutting down..."],
  ["cs", "Systém se vypne", "10 s", "Vypínání..."],
  ["uk", "Систему буде вимкнено", "10 s", "Вимкнення..."],
] as const;

function translator(locale: (typeof LOCALES)[number]): Translator {
  return createTranslator({ locale, catalogues });
}

/** The vertical centre of an element placed by its inline style, in screen px. */
function centreY(element: HTMLElement): number {
  return Number.parseFloat(element.style.top) + Number.parseFloat(element.style.height) / 2;
}

/** The horizontal centre of an element placed by its inline style, in screen px. */
function centreX(element: HTMLElement): number {
  return Number.parseFloat(element.style.left) + Number.parseFloat(element.style.width) / 2;
}

describe("MonitorD3 splash", () => {
  it("D3-PWR-011 D3-SCR-084 D3-SCR-113 the whole surface is white, the wordmark MonitorD3 is centred on (400, 99) in mid grey #7A7F86, bold, type class splashWordmark (29 px high, em 40) and 176 +-6 px wide; nothing else but the band", () => {
    const view = render(() => <SplashScreen i18n={translator("en")} />);
    const surface = view.getByTestId("splash-screen");
    expect(surface.style.backgroundColor).toBe("rgb(255, 255, 255)");
    const wordmark = view.getByTestId("splash-wordmark");
    expect(wordmark.textContent).toBe("MonitorD3");
    expect(wordmark.style.color).toBe("rgb(122, 127, 134)");
    expect(wordmark.getAttribute("data-type")).toBe("splashWordmark");
    expect(TYPE_CLASSES.splashWordmark).toEqual({ face: "text", emPx: 40, heightPx: 29 });
    expect(wordmark.style.height).toBe("40px");
    expect(centreX(wordmark)).toBe(400);
    expect(SPLASH_WORDMARK.centreY).toBe(99);
    expect(Math.abs(centreY(wordmark) - 99)).toBeLessThanOrEqual(3);
    expect(
      Math.abs(textFaceWidthOf("MonitorD3", TYPE_CLASSES.splashWordmark.emPx) - 176),
    ).toBeLessThanOrEqual(6);
    expect(surface.children).toHaveLength(2);
    expect(surface.textContent).toBe("MonitorD3");
  });

  it("D3-PWR-011 the slate-blue band #3A5A8C is one curved shape filled down to the bottom of the screen across the full width", () => {
    const view = render(() => <SplashScreen i18n={translator("en")} />);
    const band = view.getByTestId("splash-band");
    expect(band.getAttribute("width")).toBe("800");
    expect(band.getAttribute("height")).toBe("480");
    const edge = view.getByTestId("splash-band-edge");
    expect(edge.getAttribute("fill")).toBe("#3A5A8C");
    expect(edge.getAttribute("d")).toBe(splashBandPath());
    expect(splashBandPath()).toBe("M0 350 Q400.5 195 799 180 L800 180 V480 H0 Z");
  });

  it("D3-PWR-011 the upper edge of the band is the quadratic curve through (0, 350), (400, 230) and (799, 180), each within 5 px", () => {
    expect(SPLASH_BAND_EDGE).toEqual({
      start: { x: 0, y: 350 },
      control: { x: 400.5, y: 195 },
      end: { x: 799, y: 180 },
    });
    expect(Math.abs(splashBandEdgeY(0) - 350)).toBeLessThanOrEqual(5);
    expect(Math.abs(splashBandEdgeY(400) - 230)).toBeLessThanOrEqual(5);
    expect(Math.abs(splashBandEdgeY(799) - 180)).toBeLessThanOrEqual(5);
    expect(splashBandEdgeY(0)).toBeCloseTo(350, 6);
    expect(splashBandEdgeY(799)).toBeCloseTo(180, 6);
    const ys = [0, 100, 200, 300, 400, 500, 600, 700, 799].map(splashBandEdgeY);
    expect([...ys].sort((left, right) => right - left)).toEqual(ys);
  });

  it("D3-PWR-011 the only text of the splash is the wordmark, in every language", () => {
    for (const locale of LOCALES) {
      const view = render(() => <SplashScreen i18n={translator(locale)} />);
      expect(view.getByTestId("splash-screen").textContent, locale).toBe("MonitorD3");
      view.unmount();
    }
  });
});

describe("MonitorD3 switch-off screens", () => {
  it.each(TEXT_ROWS)(
    "D3-PWR-020 D3-SCR-084 the countdown is black with System will shut down at about y 203 and the count at about y 245, white and bold, nothing else: %s",
    (locale, shutdownText, countText) => {
      const view = render(() => <CountdownScreen count={10} i18n={translator(locale)} />);
      const surface = view.getByTestId("countdown-screen");
      expect(surface.style.backgroundColor).toBe("rgb(0, 0, 0)");
      const text = view.getByTestId("shutdown-text");
      const count = view.getByTestId("shutdown-count");
      expect(text.textContent).toBe(shutdownText);
      expect(count.textContent).toBe(countText);
      expect(centreX(text)).toBe(400);
      expect(centreX(count)).toBe(400);
      expect(Math.abs(centreY(text) - 203)).toBeLessThanOrEqual(4);
      expect(Math.abs(centreY(count) - 245)).toBeLessThanOrEqual(4);
      expect(text.getAttribute("data-type")).toBe("shutdownText");
      expect(count.getAttribute("data-type")).toBe("shutdownCount");
      expect(TYPE_CLASSES.shutdownText).toEqual({ face: "text", emPx: 24, heightPx: 17 });
      expect(SHUTDOWN_TEXT.typeClass).toBe("shutdownText");
      expect(TYPE_CLASSES.shutdownCount).toEqual({ face: "text", emPx: 36, heightPx: 26 });
      for (const element of [text, count]) {
        expect(element.style.color).toBe("rgb(255, 255, 255)");
      }
      expect(surface.children).toHaveLength(2);
    },
  );

  it.each(TEXT_ROWS)(
    "D3-PWR-020 D3-PWR-023 D3-SCR-114 the switch-off texts in %s are cap 17 and em 24 wide: System will shut down about 217 +-10 px in English, every text inside the 800 px surface",
    (locale, shutdownText, _countText, closingText) => {
      const emPx = TYPE_CLASSES.shutdownText.emPx;
      if (locale === "en") {
        expect(Math.abs(textFaceWidthOf(shutdownText, emPx) - 217)).toBeLessThanOrEqual(10);
      }
      for (const text of [shutdownText, closingText]) {
        expect(textFaceWidthOf(text, emPx), `${locale} ${text}`).toBeLessThan(SCREEN_SURFACE.width);
      }
      const view = render(() => <CountdownScreen count={10} i18n={translator(locale)} />);
      expect(view.getByTestId("shutdown-text").style.height).toBe("24px");
      expect(view.getByTestId("shutdown-text").style.lineHeight).toBe("24px");
    },
  );

  it("D3-PWR-020 the count shows at each second from 10 s to 1 s", () => {
    for (let count = 10; count >= 1; count -= 1) {
      const view = render(() => <CountdownScreen count={count} i18n={translator("en")} />);
      expect(view.getByTestId("shutdown-count").textContent).toBe(`${String(count)} s`);
      view.unmount();
    }
  });

  it.each(TEXT_ROWS)(
    "D3-PWR-023 D3-SCR-084 the closing screen is black with only Shutting down... centred at about y 240, white and bold: %s",
    (locale, _shutdownText, _countText, closingText) => {
      const view = render(() => <ClosingScreen i18n={translator(locale)} />);
      const surface = view.getByTestId("closing-screen");
      expect(surface.style.backgroundColor).toBe("rgb(0, 0, 0)");
      const text = view.getByTestId("closing-text");
      expect(text.textContent).toBe(closingText);
      expect(centreX(text)).toBe(400);
      expect(Math.abs(centreY(text) - 240)).toBeLessThanOrEqual(4);
      expect(text.style.color).toBe("rgb(255, 255, 255)");
      expect(text.getAttribute("data-type")).toBe("shutdownText");
      expect(surface.children).toHaveLength(1);
    },
  );
});

describe("MonitorD3 screen surface", () => {
  /** The screen in a view and palette. */
  function screen(
    view: ScreenView,
    palette: PaletteId,
    powerState: PowerState,
    powered = true,
  ): ReturnType<typeof render> {
    return render(() => (
      <Screen
        view={view}
        powerState={powerState}
        powered={powered}
        palette={palette}
        brightness={10}
        countdown={7}
        i18n={translator("en")}
      />
    ));
  }

  it("D3-PWR-064 the screen is black and empty in off and noPower, in both palettes", () => {
    for (const [state, palette] of [
      ["off", "fullColour"],
      ["off", "highContrast"],
      ["noPower", "fullColour"],
    ] as const) {
      const view = screen("dark", palette, state, false);
      const element = view.getByTestId("monitor-d3-screen");
      expect(element.style.backgroundColor, `${state} ${palette}`).toBe("rgb(0, 0, 0)");
      expect(element.children).toHaveLength(0);
      expect(element.getAttribute("data-screen")).toBe("dark");
      view.unmount();
    }
  });

  it("D3-SET-020 D3-PWR-092 while on the whole surface is the background token of the palette in force: #000000 in full colour, #FFFFFF in high contrast", () => {
    expect(SCREEN_THEME.palettes.fullColour.background).toBe("#000000");
    expect(SCREEN_THEME.palettes.highContrast.background).toBe("#FFFFFF");
    const full = screen("main", "fullColour", "on");
    expect(full.getByTestId("monitor-d3-screen").style.backgroundColor).toBe("rgb(0, 0, 0)");
    full.unmount();
    const high = screen("main", "highContrast", "on");
    expect(high.getByTestId("monitor-d3-screen").style.backgroundColor).toBe("rgb(255, 255, 255)");
    expect(high.getByTestId("monitor-d3-screen").getAttribute("data-palette")).toBe("highContrast");
  });

  it("D3-SCR-084 D3-PWR-011 the splash and the switch-off screens keep their fixed colours in high contrast", () => {
    const splash = screen("splash", "highContrast", "starting");
    expect(splash.getByTestId("splash-screen").style.backgroundColor).toBe("rgb(255, 255, 255)");
    splash.unmount();
    const count = screen("countdown", "highContrast", "shuttingDown");
    expect(count.getByTestId("countdown-screen").style.backgroundColor).toBe("rgb(0, 0, 0)");
    expect(count.getByTestId("shutdown-count").textContent).toBe("7 s");
    count.unmount();
    const closing = screen("closing", "highContrast", "shuttingDown", false);
    expect(closing.getByTestId("closing-screen").style.backgroundColor).toBe("rgb(0, 0, 0)");
  });

  it("D3-SET-012 the profile name is never drawn: no screen view shows it", () => {
    for (const [view, state] of [
      ["dark", "off"],
      ["splash", "starting"],
      ["main", "on"],
      ["countdown", "shuttingDown"],
      ["closing", "shuttingDown"],
    ] as const) {
      const rendered = screen(view, "fullColour", state);
      expect(rendered.getByTestId("monitor-d3-screen").textContent).not.toContain("Factory");
      expect(rendered.getByTestId("monitor-d3-screen").textContent).not.toContain("ALS Training");
      rendered.unmount();
    }
  });

  it("D3-PWR-094 the screen says whether the device is powered and in which power state, for the page", () => {
    const view = screen("countdown", "fullColour", "shuttingDown", true);
    const element = view.getByTestId("monitor-d3-screen");
    expect([
      element.getAttribute("data-powered"),
      element.getAttribute("data-power-state"),
    ]).toEqual(["true", "shuttingDown"]);
  });
});
