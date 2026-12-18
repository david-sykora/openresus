import { fireEvent } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { catalogues } from "@openresus/i18n";
import type { MessageTree } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";

import { child } from "../catalogue.test-support.js";
import { cleanupDevices, renderDevice, stubBrowser, touchAt } from "../view.test-support.js";
import fonts from "./fonts.module.css";
import {
  SCREEN_SURFACE,
  POWERING_DOWN_WINDOW,
  WELCOME_BAR,
  WELCOME_SUBTITLE,
  WELCOME_WORDMARK,
} from "./layout.js";
import styles from "./PowerScreens.module.css";
import { SCREEN_THEME } from "./theme.js";

import type { RenderedDevice } from "../view.test-support.js";

beforeEach(stubBrowser);
afterEach(cleanupDevices);

/**
 * A JSON replacer that leaves out the label of the `Battery Status` button of Monitor Setup: OQ-1323
 * keeps the button, B8-OPT-035 gives it the notice, and B8-PWR-032 still allows no other text of a
 * battery (OQ-1433).
 */
function withoutBatteryStatusButton(key: string, value: unknown): unknown {
  return key === "batteryStatus" ? undefined : value;
}

const INSTANT = {
  ...monitorB8FactoryProfile,
  simulation: { ...monitorB8FactoryProfile.simulation, startMode: "instant" },
} as const;

/** Presses the on/standby button the way a pointer does. */
function pressPower(device: RenderedDevice): void {
  const button = device.view.container.querySelector('[data-element-id="power_button"]');
  expect(button).not.toBeNull();
  if (button !== null) {
    fireEvent.pointerDown(button, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(button, { pointerId: 1, button: 0 });
  }
}

/** The state of the screen the e2e tests read. */
function screenOf(device: RenderedDevice): HTMLElement {
  return device.view.getByTestId("monitor-b8-screen");
}

/** The width of the filled part of the progress bar, in px. */
function fillWidth(device: RenderedDevice): number {
  return Number.parseFloat(device.view.getByTestId("welcome-bar-fill").style.width);
}

describe("MonitorB8 welcome screen", () => {
  it("B8-PWR-011 OQ-1105 is white, with the thin light grey wordmark MonitorB8 centred on the screen and Critical Care smaller and grey 88 px below its centre", () => {
    const device = renderDevice();
    pressPower(device);
    device.host.clock.advanceBy(1000);
    expect(screenOf(device).getAttribute("data-screen")).toBe("welcome");
    expect(screenOf(device).style.backgroundColor).toBe("rgb(255, 255, 255)");
    const wordmark = device.view.getByTestId("welcome-wordmark");
    const subtitle = device.view.getByTestId("welcome-subtitle");
    expect(wordmark.textContent).toBe("MonitorB8");
    expect(subtitle.textContent).toBe("Critical Care");
    expect(wordmark.style.color).toBe("rgb(154, 154, 154)");
    expect(subtitle.style.color).toBe("rgb(154, 154, 154)");
    expect(wordmark.getAttribute("data-face")).toBe("message");
    expect(wordmark.className).toContain(fonts["message"] ?? "missing");
    expect(subtitle.className).toBe(styles["subtitle"]);
    expect(wordmark.style.fontSize).toBe("70px");
    expect(wordmark.style.top).toBe("452px");
    const centreY = WELCOME_WORDMARK.top + WELCOME_WORDMARK.height / 2;
    expect(centreY).toBe(512);
    expect(centreY / SCREEN_SURFACE.height).toBeGreaterThan(0.49);
    expect(centreY / SCREEN_SURFACE.height).toBeLessThan(0.51);
    expect(WELCOME_SUBTITLE.top + WELCOME_SUBTITLE.height / 2 - centreY).toBe(88);
    expect(WELCOME_SUBTITLE.top).toBeGreaterThan(
      WELCOME_WORDMARK.top + WELCOME_WORDMARK.height - 1,
    );
    expect(Number.parseFloat(subtitle.style.fontSize)).toBeLessThan(
      Number.parseFloat(wordmark.style.fontSize),
    );
  });

  it("B8-PWR-011 shows no picture, no other name and no copyright line: only the two texts and the bar", () => {
    const device = renderDevice();
    pressPower(device);
    device.host.clock.advanceBy(1000);
    const welcome = device.view.getByTestId("welcome-screen");
    expect(welcome.querySelectorAll("img, svg, canvas")).toHaveLength(0);
    expect(welcome.textContent).toBe("MonitorB8Critical Care");
    expect(screenOf(device).textContent).toBe("MonitorB8Critical Care");
  });

  it("B8-PWR-012 OQ-1105 the progress bar is 480 x 8 px, centred under the texts, outlined in mid grey", () => {
    const device = renderDevice();
    pressPower(device);
    device.host.clock.advanceBy(1000);
    const bar = device.view.getByTestId("welcome-bar");
    expect(WELCOME_BAR.width).toBe(480);
    expect(WELCOME_BAR.height).toBe(8);
    expect(bar.style.width).toBe("480px");
    expect(bar.style.height).toBe("8px");
    expect(WELCOME_BAR.left + WELCOME_BAR.width / 2).toBe(SCREEN_SURFACE.width / 2);
    expect(WELCOME_BAR.top).toBeGreaterThan(WELCOME_SUBTITLE.top + WELCOME_SUBTITLE.height);
    expect(WELCOME_BAR.top + WELCOME_BAR.height / 2).toBe(682);
    expect(WELCOME_BAR.top).toBe(678);
    expect(bar.style.borderColor).toBe("rgb(128, 128, 128)");
  });

  it("B8-PWR-012 OQ-1105 the bar fills blue from the left in proportion to the elapsed part of +1 s to +81 s, empty at the start and full at the end", () => {
    const device = renderDevice();
    pressPower(device);
    device.host.clock.advanceBy(1000);
    expect(fillWidth(device)).toBe(0);
    expect(device.view.getByTestId("welcome-bar-fill").style.backgroundColor).toBe(
      "rgb(46, 111, 208)",
    );
    device.host.clock.advanceBy(40_000);
    expect(fillWidth(device)).toBe(239);
    device.host.clock.advanceBy(20_000);
    expect(fillWidth(device)).toBe(358.5);
    device.host.clock.advanceBy(19_900);
    expect(fillWidth(device)).toBeCloseTo(477.0, 0);
    device.host.clock.advanceBy(100);
    expect(screenOf(device).getAttribute("data-screen")).toBe("main");
    expect(device.view.queryByTestId("welcome-bar")).toBeNull();
  });

  it("B8-PWR-012 the bar moves with the injected clock only: a paused clock freezes it", () => {
    const device = renderDevice();
    pressPower(device);
    device.host.clock.advanceBy(21_000);
    const before = fillWidth(device);
    expect(before).toBe(119.5);
    expect(fillWidth(device)).toBe(before);
  });

  it("B8-SET-008 B8-SET-010 MD-15 the welcome screen follows the language: Czech and Ukrainian texts", () => {
    for (const [locale, subtitle] of [
      ["cs", "Kritická péče"],
      ["uk", "Інтенсивна терапія"],
    ] as const) {
      const device = renderDevice({ locale });
      pressPower(device);
      device.host.clock.advanceBy(1000);
      expect(device.view.getByTestId("welcome-subtitle").textContent, locale).toBe(subtitle);
      cleanupDevices();
      stubBrowser();
    }
  });
});

describe("MonitorB8 dark and black screens", () => {
  it("B8-CTL-003 the screen is black in noPower, standby, the black phase and powerFail", () => {
    const noPower = renderDevice({
      setup: {
        ...monitorB8FactoryProfile,
        simulation: { ...monitorB8FactoryProfile.simulation, mains: false },
      },
    });
    expect(screenOf(noPower).getAttribute("data-power-state")).toBe("noPower");
    expect(screenOf(noPower).style.backgroundColor).toBe("rgb(0, 0, 0)");
    expect(screenOf(noPower).textContent).toBe("");
    cleanupDevices();
    stubBrowser();
    const device = renderDevice();
    expect(screenOf(device).getAttribute("data-power-state")).toBe("standby");
    expect(screenOf(device).style.backgroundColor).toBe("rgb(0, 0, 0)");
    pressPower(device);
    device.host.clock.advanceBy(999);
    expect(screenOf(device).getAttribute("data-power-state")).toBe("starting");
    expect(screenOf(device).getAttribute("data-screen")).toBe("dark");
    expect(screenOf(device).style.backgroundColor).toBe("rgb(0, 0, 0)");
    expect(screenOf(device).textContent).toBe("");
    device.host.emit({ type: "setAuxPower", on: false });
    expect(screenOf(device).getAttribute("data-power-state")).toBe("powerFail");
    expect(screenOf(device).style.backgroundColor).toBe("rgb(0, 0, 0)");
    expect(screenOf(device).textContent).toBe("");
  });

  it("B8-PWR-017 B8-CTL-003 the normal screen shows the regions on a black background, complete from the first frame, and nothing before the start-up ends", () => {
    const device = renderDevice({ setup: INSTANT });
    expect(screenOf(device).querySelector("[data-testid='main-screen']")).toBeNull();
    pressPower(device);
    expect(screenOf(device).getAttribute("data-screen")).toBe("main");
    expect(screenOf(device).style.backgroundColor).toBe("rgb(0, 0, 0)");
    const main = screenOf(device).querySelector("[data-testid='main-screen']");
    expect(main).not.toBeNull();
    expect(main?.querySelectorAll("[data-window]")).toHaveLength(5);
    expect(screenOf(device).querySelectorAll("[data-testid='sweep-canvas']")).toHaveLength(4);
  });

  it("B8-PWR-032 OQ-1433 no battery text or symbol appears in any state, and no text of the device catalogue in any language names a battery except the Monitor Setup button of B8-OPT-035", () => {
    const device = renderDevice();
    const names: string[] = [];
    const record = (): void => {
      names.push(device.view.container.textContent);
    };
    record();
    pressPower(device);
    record();
    device.host.clock.advanceBy(1000);
    record();
    device.host.clock.advanceBy(80_000);
    record();
    pressPower(device);
    record();
    expect(names.join(" ").toLowerCase()).not.toMatch(/batter|baterie|батаре|акумулятор/u);
    expect(device.view.container.querySelectorAll("[data-led-id*='batter']")).toHaveLength(0);
    for (const [locale, catalogue] of Object.entries(catalogues)) {
      const group = ["device", "monitorB8"].reduce<string | MessageTree | undefined>(
        child,
        catalogue,
      );
      const texts = JSON.stringify(group, withoutBatteryStatusButton).toLowerCase();
      expect(texts, locale).not.toMatch(/batter|baterie|батаре|акумулятор/u);
    }
  });
});

describe("MonitorB8 Powering Down window", () => {
  it("B8-PWR-021 is 480 x 140 px, centred on the 1280 x 1024 screen, with the title Powering Down in the title bar and an empty body", () => {
    const device = renderDevice({ setup: INSTANT });
    pressPower(device);
    expect(device.view.queryByTestId("powering-down-window")).toBeNull();
    pressPower(device);
    const window = device.view.getByTestId("powering-down-window");
    expect(POWERING_DOWN_WINDOW).toEqual({ left: 400, top: 442, width: 480, height: 140 });
    expect(window.style.left).toBe("400px");
    expect(window.style.top).toBe("442px");
    expect(window.style.width).toBe("480px");
    expect(window.style.height).toBe("140px");
    expect(window.style.backgroundColor).toBe("rgb(47, 75, 130)");
    expect(window.textContent).toBe("Powering Down");
    const [title] = Array.from(window.children);
    expect(title).toBeInstanceOf(HTMLElement);
    if (title instanceof HTMLElement) {
      expect(title.style.backgroundColor).toBe("rgb(53, 81, 136)");
    }
    expect(SCREEN_THEME.menuText).toBe("#FFFFFF");
    expect(screenOf(device).getAttribute("data-power-state")).toBe("poweringDown");
  });

  it("B8-PWR-021 is not focusable: nothing inside it takes focus or input", () => {
    const device = renderDevice({ setup: INSTANT });
    pressPower(device);
    pressPower(device);
    const window = device.view.getByTestId("powering-down-window");
    expect(window.querySelectorAll("button, a, input, [tabindex]")).toHaveLength(0);
  });

  it("B8-PWR-020 an open menu stays drawn under the Powering Down window: the panel and the window are both in the screen, the window after the panel in the drawing order, and the panel stays after the window ends", () => {
    const device = renderDevice({ setup: INSTANT });
    pressPower(device);
    touchAt(device, 268, 988);
    expect(device.view.getByTestId("menu-panel").getAttribute("data-menu")).toBe("monitorSetup");
    pressPower(device);
    const panel = device.view.getByTestId("menu-panel");
    const window = device.view.getByTestId("powering-down-window");
    expect(screenOf(device).getAttribute("data-power-state")).toBe("poweringDown");
    expect(panel.compareDocumentPosition(window) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    device.host.clock.advanceBy(10_000);
    expect(device.view.queryByTestId("powering-down-window")).toBeNull();
    expect(device.view.getByTestId("menu-panel").getAttribute("data-menu")).toBe("monitorSetup");
  });

  it("B8-PWR-023 the window goes after 10 s and the screen is the normal one again", () => {
    const device = renderDevice({ setup: INSTANT });
    pressPower(device);
    pressPower(device);
    device.host.clock.advanceBy(9999);
    expect(device.view.queryByTestId("powering-down-window")).not.toBeNull();
    device.host.clock.advanceBy(1);
    expect(device.view.queryByTestId("powering-down-window")).toBeNull();
    expect(screenOf(device).getAttribute("data-power-state")).toBe("on");
  });

  it("B8-PWR-022 B8-PWR-025 the second press switches off at once: the screen is black without a shutdown screen", () => {
    const device = renderDevice({ setup: INSTANT });
    pressPower(device);
    pressPower(device);
    pressPower(device);
    expect(screenOf(device).getAttribute("data-power-state")).toBe("standby");
    expect(screenOf(device).textContent).toBe("");
    expect(device.view.queryByTestId("powering-down-window")).toBeNull();
    expect(screenOf(device).style.backgroundColor).toBe("rgb(0, 0, 0)");
  });

  it("B8-PWR-021 the window is drawn in Czech and Ukrainian too", () => {
    for (const [locale, title] of [
      ["cs", "Vypínání"],
      ["uk", "Вимкнення"],
    ] as const) {
      const device = renderDevice({ setup: INSTANT, locale });
      pressPower(device);
      pressPower(device);
      expect(device.view.getByTestId("powering-down-window").textContent, locale).toBe(title);
      cleanupDevices();
      stubBrowser();
    }
  });
});
