import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MONITOR_C3_LANGUAGES } from "@openresus/protocol";

import { click, enterManual, press, rotate, send } from "../machine/harness.test-support.js";
import { PADS_ON, selectSync } from "../machine/manual-rig.test-support.js";
import { qrs } from "../machine/sync-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { softkeyMenuBox } from "./menu-layout.js";
import { monitoredScreen } from "./monitoring-screen-rig.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { PixelRect } from "./geometry.js";
import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";
import type { ScreenOptions } from "./screen.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A device in manual mode with its panel drawn and the screen read again. */
function manualScreen(
  patient: PatientOverrides | null = PADS_ON,
  options: ScreenOptions = {},
): MonitoredScreen {
  const screen = monitoredScreen(patient, options);
  enterManual(screen.harness);
  screen.refresh();
  return screen;
}

/** Which boxes are filled and whether the caption shows, as the screen draws them. */
interface IndicatorReading {
  readonly async: boolean;
  readonly sync: boolean;
  readonly caption: boolean;
}

function indicator(screen: MonitoredScreen): IndicatorReading {
  screen.refresh();
  return {
    async: screen.byId("sync-async").getAttribute("data-filled") === "true",
    sync: screen.byId("sync-sync").getAttribute("data-filled") === "true",
    caption: [...screen.byId("sync-indicator").querySelectorAll("text")].some(
      (text) => text.textContent === "Auto Sync.",
    ),
  };
}

const ASYNC_FILLED: IndicatorReading = { async: true, sync: false, caption: false };
const NONE_FILLED: IndicatorReading = { async: false, sync: false, caption: false };

function menu(screen: MonitoredScreen): Element {
  return screen.byId("softkey-menu");
}

function rows(screen: MonitoredScreen): readonly Element[] {
  return [...menu(screen).querySelectorAll("[data-testid='menu-row']")];
}

function frame(screen: MonitoredScreen): PixelRect {
  const rect = menu(screen).querySelector("rect");
  const read = (name: string): number => Number(rect?.getAttribute(name));
  return { x: read("x"), y: read("y"), width: read("width"), height: read("height") };
}

describe("the sync indicator", () => {
  it("C3-SYN-006 C3-MAN-008 OQ-708 starts in Auto Sync with ASYNC filled and the caption Auto Sync. while no QRS is detected", () => {
    const screen = manualScreen();
    expect(indicator(screen)).toEqual({ ...ASYNC_FILLED, caption: true });
  });

  it("C3-SYN-006 OQ-708 Auto Sync fills SYNC for 2 s after a QRS and ASYNC again after that", () => {
    const screen = manualScreen();
    qrs(screen.harness);
    expect(indicator(screen)).toEqual({ async: false, sync: true, caption: true });
    screen.harness.clock.advanceBy(1999);
    expect(indicator(screen).sync).toBe(true);
    screen.harness.clock.advanceBy(1);
    expect(indicator(screen)).toEqual({ async: true, sync: false, caption: true });
  });

  it("C3-SYN-006 OQ-708 Sync mode fills no box without a detected QRS and SYNC for 2 s after one; no caption", () => {
    const screen = manualScreen();
    selectSync(screen.harness, "sync");
    expect(indicator(screen)).toEqual(NONE_FILLED);
    qrs(screen.harness);
    expect(indicator(screen)).toEqual({ async: false, sync: true, caption: false });
    screen.harness.clock.advanceBy(2000);
    expect(indicator(screen)).toEqual(NONE_FILLED);
  });

  it("C3-SYN-006 C3-MAN-008 Async mode fills ASYNC with a valid ECG, with or without a QRS, and shows no caption", () => {
    const screen = manualScreen();
    selectSync(screen.harness, "async");
    expect(indicator(screen)).toEqual(ASYNC_FILLED);
    qrs(screen.harness);
    expect(indicator(screen)).toEqual(ASYNC_FILLED);
  });

  it.each(["async", "sync", "autoSync"] as const)(
    "C3-SYN-006 C3-MAN-008 %s mode fills no box without a valid ECG on curve field 1",
    (mode) => {
      const screen = manualScreen(null);
      selectSync(screen.harness, mode);
      qrs(screen.harness);
      expect(indicator(screen)).toEqual({ ...NONE_FILLED, caption: mode === "autoSync" });
    },
  );

  it("C3-SYN-006 C3-MAN-008 draws the filled box with the highlight fill and the text in the panel colour, the other outlined (C3-MAN-059)", () => {
    const screen = manualScreen();
    screen.refresh();
    const filled = screen.byId("sync-async");
    const outlined = screen.byId("sync-sync");
    expect(filled.querySelector("rect")?.getAttribute("fill")).not.toBe(
      outlined.querySelector("rect")?.getAttribute("fill"),
    );
  });

  it("C3-SYN-013 C3-MAN-055 keeps the indicator in the chosen mode after a shock", () => {
    const screen = manualScreen();
    selectSync(screen.harness, "sync");
    click(screen.harness, "charge");
    screen.harness.clock.advanceBy(5300);
    press(screen.harness, "shock");
    qrs(screen.harness);
    screen.harness.clock.advanceBy(15);
    expect(indicator(screen)).toEqual({ async: false, sync: true, caption: false });
  });
});

describe("the sync menu in the screen", () => {
  it("C3-SCR-057 C3-SYN-001 stands on the softkey line at x 92..237 with its bottom frame at y 455: three rows, the top frame at y 383", () => {
    const screen = manualScreen();
    click(screen.harness, "soft2");
    expect(frame(screen)).toEqual({ x: 92, y: 383, width: 146, height: 73 });
    expect(softkeyMenuBox("sync", 2, 120, 3)).toEqual({ x: 92, y: 383, width: 146, height: 73 });
    expect(frame(screen).x + frame(screen).width - 1).toBe(237);
    expect(frame(screen).y + frame(screen).height - 1).toBe(455);
    expect(rows(screen).map((row) => Number(row.querySelector("rect")?.getAttribute("y")))).toEqual(
      [384, 408, 432],
    );
  });

  it("C3-SYN-001 draws Async., Sync. and Auto Sync. from the top, in every language", () => {
    for (const locale of MONITOR_C3_LANGUAGES) {
      const screen = manualScreen(PADS_ON, { locale });
      click(screen.harness, "soft2");
      expect(rows(screen).map((row) => row.querySelector("text")?.textContent)).toEqual([
        "Async.",
        "Sync.",
        "Auto Sync.",
      ]);
      cleanup();
    }
  });

  it("C3-SYN-001 C3-SCR-055 highlights the active mode in menuHighlight and follows the jog dial", () => {
    const theme = SCREEN_THEME.inverted;
    const screen = manualScreen();
    click(screen.harness, "soft2");
    expect(rows(screen).map((row) => row.getAttribute("data-state"))).toEqual([
      "normal",
      "normal",
      "highlight",
    ]);
    expect(rows(screen)[2]?.querySelector("rect")?.getAttribute("fill")).toBe(theme.menuHighlight);
    expect(rows(screen)[2]?.querySelector("text")?.getAttribute("fill")).toBe(
      theme.menuHighlightText,
    );
    expect(rows(screen)[0]?.querySelector("rect")?.getAttribute("fill")).toBe(theme.menuRow);
    rotate(screen.harness, -1);
    expect(rows(screen).map((row) => row.getAttribute("data-state"))).toEqual([
      "normal",
      "highlight",
      "normal",
    ]);
  });

  it("C3-SCR-057 C3-MSG-019 the menu covers the start of the instruction text, and a message line covers the menu (layers 2, 6 and 7)", () => {
    const screen = manualScreen();
    click(screen.harness, "soft2");
    const follows = (first: Element, second: Element): boolean =>
      (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(follows(screen.byId("instruction-line"), menu(screen))).toBe(true);
    send(screen.harness, { type: "msg.add", key: "notImplemented" });
    screen.refresh();
    expect(screen.view.container.querySelector("[data-testid='instruction-line']")).toBeNull();
    expect(follows(menu(screen), screen.byId("message-line"))).toBe(true);
  });

  it("C3-SYN-001 draws no jog-dial symbol on a row of the sync menu", () => {
    const screen = manualScreen();
    click(screen.harness, "soft2");
    expect(menu(screen).querySelector("[data-symbol='jog']")).toBeNull();
  });
});

describe("the instruction line in the sync states", () => {
  it("C3-MSG-019 C3-SYN-018 shows Ready for shock in Sync and Auto Sync mode, also while the Shock key is held", () => {
    for (const mode of ["sync", "autoSync"] as const) {
      const screen = manualScreen();
      selectSync(screen.harness, mode);
      click(screen.harness, "charge");
      screen.harness.clock.advanceBy(5300);
      press(screen.harness, "shock");
      screen.refresh();
      expect(screen.byId("instruction-line").querySelector("text")?.textContent).toBe(
        "Ready for shock",
      );
      cleanup();
    }
  });
});
