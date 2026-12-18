import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  click,
  dialPress,
  enterManual,
  profileWith,
  rotate,
  send,
} from "../machine/harness.test-support.js";
import { applyMode } from "../machine/metronome-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { softkeyMenuBox } from "./menu-layout.js";
import { monitoredScreen } from "./monitoring-screen-rig.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { PixelRect } from "./geometry.js";
import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";
import type { ScreenOptions } from "./screen.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A device in manual mode with its panel drawn and the screen read again. */
function manualScreen(options: ScreenOptions = {}): MonitoredScreen {
  const screen = monitoredScreen({ attachments: { pads: true } }, options);
  enterManual(screen.harness);
  screen.refresh();
  return screen;
}

function menu(screen: MonitoredScreen): Element {
  return screen.byId("softkey-menu");
}

function rows(screen: MonitoredScreen): readonly Element[] {
  return [...menu(screen).querySelectorAll("[data-testid='menu-row']")];
}

function rowTexts(screen: MonitoredScreen): readonly (string | null | undefined)[] {
  return rows(screen).map((row) => row.querySelector("text")?.textContent);
}

function frame(screen: MonitoredScreen): PixelRect {
  const rect = menu(screen).querySelector("rect");
  const read = (name: string): number => Number(rect?.getAttribute(name));
  return { x: read("x"), y: read("y"), width: read("width"), height: read("height") };
}

function lineOf(screen: MonitoredScreen): string {
  return (
    [...screen.byId("therapy-panel").querySelectorAll("text")]
      .map((text) => text.textContent)
      .find((text) => text.startsWith("Metronom")) ?? ""
  );
}

describe("the metronome menu in the screen", () => {
  it("C3-SCR-057 C3-CPR-001 stands on the softkey line at x 6..150 with its bottom frame at y 455: seven rows, the top frame at y 287", () => {
    const screen = manualScreen();
    click(screen.harness, "soft1");
    expect(frame(screen)).toEqual({ x: 6, y: 287, width: 145, height: 169 });
    expect(softkeyMenuBox("metronome", 1, 120, 7)).toEqual({
      x: 6,
      y: 287,
      width: 145,
      height: 169,
    });
    expect(frame(screen).y + frame(screen).height - 1).toBe(455);
    expect(rows(screen)).toHaveLength(7);
  });

  it("C3-SCR-057 C3-CPR-001 draws the rows on a 24 px pitch", () => {
    const screen = manualScreen();
    click(screen.harness, "soft1");
    const tops = rows(screen).map((row) => Number(row.querySelector("rect")?.getAttribute("y")));
    expect(tops).toEqual([288, 312, 336, 360, 384, 408, 432]);
  });

  it("C3-CPR-001 draws Volume 10, Child cont., Child 15:2, Child 30:2, Adult cont., Adult 30:2 and Off from the top", () => {
    const screen = manualScreen();
    click(screen.harness, "soft1");
    expect(rowTexts(screen)).toEqual([
      "Volume 10",
      "Child cont.",
      "Child 15:2",
      "Child 30:2",
      "Adult cont.",
      "Adult 30:2",
      "Off",
    ]);
  });

  it("C3-CPR-001 draws the same rows in Czech", () => {
    const screen = manualScreen({ locale: "cs" });
    click(screen.harness, "soft1");
    expect(rowTexts(screen)).toEqual([
      "Hlasitost 10",
      "Dítě souvisle",
      "Dítě 15:2",
      "Dítě 30:2",
      "Dospělý souvisle",
      "Dospělý 30:2",
      "Vyp.",
    ]);
  });

  it("C3-CPR-001 C3-SCR-055 highlights Off when the metronome is off, in menuHighlight with menuHighlightText", () => {
    const theme = SCREEN_THEME.inverted;
    const screen = manualScreen();
    click(screen.harness, "soft1");
    expect(rows(screen).map((row) => row.getAttribute("data-state"))).toEqual([
      "normal",
      "normal",
      "normal",
      "normal",
      "normal",
      "normal",
      "highlight",
    ]);
    expect(rows(screen)[6]?.querySelector("rect")?.getAttribute("fill")).toBe(theme.menuHighlight);
    expect(rows(screen)[6]?.querySelector("text")?.getAttribute("fill")).toBe(
      theme.menuHighlightText,
    );
    expect(rows(screen)[0]?.querySelector("rect")?.getAttribute("fill")).toBe(theme.menuRow);
  });

  it("C3-CPR-001 highlights the running mode when the menu opens", () => {
    const screen = manualScreen();
    applyMode(screen.harness, "child15to2");
    screen.refresh();
    click(screen.harness, "soft1");
    expect(rows(screen).map((row) => row.getAttribute("data-state"))).toEqual([
      "normal",
      "normal",
      "highlight",
      "normal",
      "normal",
      "normal",
      "normal",
    ]);
  });

  it("C3-CPR-001 carries the jog-dial symbol on the row Volume <n> only, filled while the row is in edit", () => {
    const screen = manualScreen();
    click(screen.harness, "soft1");
    const symbols = rows(screen).map((row) => row.querySelector("[data-symbol='jog']") !== null);
    expect(symbols).toEqual([true, false, false, false, false, false, false]);
    rotate(screen.harness, 1);
    dialPress(screen.harness);
    expect(rows(screen)[0]?.getAttribute("data-state")).toBe("edit");
    expect(rows(screen)[0]?.querySelector("[data-symbol='jog']")?.getAttribute("data-filled")).toBe(
      "true",
    );
  });

  it("C3-CPR-006 C3-SCR-055 shows the value being edited in the row, in menuEdit, and the stored volume afterwards", () => {
    const screen = manualScreen();
    click(screen.harness, "soft1");
    rotate(screen.harness, 1);
    dialPress(screen.harness);
    rotate(screen.harness, -1, 2);
    expect(rowTexts(screen)[0]).toBe("Volume 8");
    expect(rows(screen)[0]?.querySelector("rect")?.getAttribute("fill")).toBe(
      SCREEN_THEME.inverted.menuEdit,
    );
    dialPress(screen.harness);
    click(screen.harness, "soft1");
    expect(rowTexts(screen)[0]).toBe("Volume 8");
  });

  it("C3-CPR-006 shows the volume of the setup in the row at the first opening", () => {
    const screen = manualScreen({
      setup: profileWith({ metronome: { compressionToneVolume: 3 } }),
    });
    click(screen.harness, "soft1");
    expect(rowTexts(screen)[0]).toBe("Volume 3");
  });

  it("C3-SCR-056 draws no metronome menu in monitoring mode, where softkey 1 opens the QRS menu", () => {
    const screen = monitoredScreen({});
    click(screen.harness, "soft1");
    expect(frame(screen)).toEqual({ x: 18, y: 335, width: 86, height: 121 });
  });
});

describe("the metronome line of the panel", () => {
  it("C3-MAN-007 draws Metronome: off while the metronome is off", () => {
    expect(lineOf(manualScreen())).toBe("Metronome: off");
  });

  it.each([
    ["adult30to2", "Metronome: Adult 30:2"],
    ["adultContinuous", "Metronome: Adult cont."],
    ["child30to2", "Metronome: Child 30:2"],
    ["child15to2", "Metronome: Child 15:2"],
    ["childContinuous", "Metronome: Child cont."],
  ] as const)("C3-MAN-007 draws %s as `%s`", (mode, text) => {
    const screen = manualScreen();
    applyMode(screen.harness, mode);
    screen.refresh();
    expect(lineOf(screen)).toBe(text);
  });

  it("C3-MAN-007 C3-CPR-022 keeps the line with the mode while the metronome pauses at ready and shows the mode applied during the pause", () => {
    const screen = manualScreen();
    applyMode(screen.harness, "adult30to2");
    click(screen.harness, "charge");
    screen.harness.clock.advanceBy(5300);
    screen.refresh();
    expect(lineOf(screen)).toBe("Metronome: Adult 30:2");
    applyMode(screen.harness, "child15to2");
    screen.refresh();
    expect(lineOf(screen)).toBe("Metronome: Child 15:2");
  });

  it("C3-MAN-007 draws Metronome: off again when the metronome is switched off", () => {
    const screen = manualScreen();
    applyMode(screen.harness, "adult30to2");
    applyMode(screen.harness, "off");
    screen.refresh();
    expect(lineOf(screen)).toBe("Metronome: off");
  });

  it("C3-MAN-007 draws the line in Czech", () => {
    const screen = manualScreen({ locale: "cs" });
    expect(lineOf(screen)).toBe("Metronom: vypnut");
    applyMode(screen.harness, "child30to2");
    screen.refresh();
    expect(lineOf(screen)).toBe("Metronom: Dítě 30:2");
  });

  it("C3-MAN-007 C3-PWR-027 draws Metronome: off in the next panel after a pacer entry", () => {
    const screen = manualScreen();
    applyMode(screen.harness, "adult30to2");
    click(screen.harness, "pacer");
    click(screen.harness, "pacer");
    send(screen.harness, { type: "press.manual" });
    send(screen.harness, { type: "release.manual" });
    screen.harness.clock.advanceBy(1500);
    screen.refresh();
    expect(lineOf(screen)).toBe("Metronome: off");
  });
});
