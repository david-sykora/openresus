import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import { click, hold, profileWith } from "../machine/harness.test-support.js";
import {
  NO_ECG_CABLE,
  PADS_OFF,
  changePatient,
  detents,
  giveHr,
  setIntensity,
} from "../machine/pacer-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { PANEL, fieldRect, slotCentre, slotSpan } from "./geometry.js";
import {
  advanceScreen,
  basicScreen,
  placementScreen,
  runningScreen,
} from "./pacer-screen-rig.test-support.js";
import { PACER_THEME } from "./pacer-theme.js";
import { textWidthPx } from "./text-metrics.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";
import type { ScreenOptions } from "./screen.test-support.js";
import type { PaletteName } from "./theme.js";

beforeEach(() => {
  installCanvasStub();
});

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const PALETTES: readonly PaletteName[] = ["inverted", "default"];

/** The screen options that start the device in a palette. */
function inPalette(palette: PaletteName): ScreenOptions {
  return { setup: profileWith({ display: { colours: palette } }) };
}

function attr(element: Element | null | undefined, name: string): string | null {
  return element?.getAttribute(name) ?? null;
}

/** The `<text>` of the panel group with this content. */
function textIn(screen: MonitoredScreen, id: string, content: string): Element | undefined {
  return [...screen.byId(id).querySelectorAll("text")].find((text) => text.textContent === content);
}

function field(screen: MonitoredScreen, name: "intensity" | "frequency"): Element {
  const found = screen.view.container.querySelector(
    `[data-testid="pacer-field"][data-field="${name}"]`,
  );
  if (found === null) {
    throw new Error(`No ${name} field`);
  }
  return found;
}

/** The text of the value of a field: the digits and the unit. */
function valueText(
  screen: MonitoredScreen,
  name: "intensity" | "frequency",
): string | null | undefined {
  return field(screen, name).querySelector("[data-testid='pacer-value']")?.textContent;
}

function instruction(screen: MonitoredScreen): Element | null {
  return screen.byId("instruction-line").querySelector("text");
}

function labels(screen: MonitoredScreen): readonly Element[] {
  return [...screen.byId("softkey-line").querySelectorAll("text")];
}

function tabs(screen: MonitoredScreen): readonly Element[] {
  return [...screen.byId("softkey-line").querySelectorAll("[data-testid='softkey-tab']")];
}

describe("the pacer panel region", () => {
  it("C3-PAC-009 C3-SCR-006 draws the panel x 0..639, y 264..479 in the pacer colour of each palette, and keeps curve fields 1 and 2 above it", () => {
    for (const palette of PALETTES) {
      const screen = basicScreen(undefined, inPalette(palette));
      const panel = screen.byId("panel");
      expect(["x", "y", "width", "height", "fill"].map((name) => attr(panel, name))).toEqual([
        "0",
        "264",
        "640",
        "216",
        entryOf(SCREEN_THEME, palette).pacerFill,
      ]);
      expect(PANEL).toEqual({ x: 0, y: 264, width: 640, height: 216 });
      const fills = [...screen.view.container.querySelectorAll("[data-testid='curve-fill']")];
      expect(
        fills.map((fill) => ["x", "y", "width", "height"].map((name) => attr(fill, name))),
      ).toEqual(
        (["curve1", "curve2"] as const).map((id) =>
          [fieldRect(id).x, fieldRect(id).y, fieldRect(id).width, fieldRect(id).height].map(String),
        ),
      );
      expect(screen.byId("pacer-panel")).toBeTruthy();
      cleanup();
    }
  });

  it("C3-PAC-007 keeps the status line and the five parameter fields and shows curve fields IIauto and CO2 in the pacer view", () => {
    const screen = basicScreen();
    expect(screen.view.getAllByTestId("parameter-field")).toHaveLength(5);
    const curveLabels = [...screen.view.container.querySelectorAll("[data-testid='curve-labels']")];
    expect(curveLabels.map((group) => group.querySelector("text")?.textContent)).toEqual([
      "IIauto",
      "CO2",
    ]);
    click(screen.harness, "monitor");
    screen.refresh();
    expect(screen.view.container.querySelectorAll("[data-testid='curve-fill']")).toHaveLength(4);
    expect(screen.view.container.querySelector("[data-testid='pacer-panel']")).toBeNull();
  });

  it("C3-PAC-073 never dims the screen in pacer mode: the colours and the opacity stay as they are after a long time", () => {
    const screen = basicScreen();
    advanceScreen(screen, 50_000);
    expect(attr(screen.byId("panel"), "fill")).toBe(SCREEN_THEME.inverted.pacerFill);
    expect(
      screen.view.container.querySelector("[opacity], [style*='opacity'], [fill-opacity]"),
    ).toBeNull();
    expect(screen.byId("screen-back").querySelector("[data-testid='pacer-panel']")).not.toBeNull();
  });
});

describe("the left column and the value fields", () => {
  it("C3-PAC-010 OQ-819 draws Pacer, DEMAND and, in FIX, FIX in bold at x 12 with the capitals of 15 px from y 282 and y 309", () => {
    const screen = basicScreen();
    const column = screen.byId("pacer-left-column");
    const rows = [...column.querySelectorAll("text")];
    expect(rows.map((text) => text.textContent)).toEqual(["Pacer", "DEMAND"]);
    expect(rows.map((text) => [attr(text, "x"), attr(text, "y"), attr(text, "font-size")])).toEqual(
      [
        ["12", String(baselineOf(282, "message")), "21"],
        ["12", String(baselineOf(309, "message")), "21"],
      ],
    );
    expect(rows.every((text) => attr(text, "fill") === SCREEN_THEME.inverted.pacerText)).toBe(true);
    click(screen.harness, "soft4");
    click(screen.harness, "soft3");
    screen.refresh();
    expect(
      [...screen.byId("pacer-left-column").querySelectorAll("text")].map(
        (text) => text.textContent,
      ),
    ).toEqual(["Pacer", "FIX"]);
  });

  it("C3-PAC-010 OQ-819 draws the third line (OVERDRIVE) under DEMAND only while OVERDRIVE is selected", () => {
    const screen = basicScreen();
    giveHr(screen.harness, 100);
    click(screen.harness, "soft4");
    click(screen.harness, "soft5");
    screen.refresh();
    const rows = [...screen.byId("pacer-left-column").querySelectorAll("text")];
    expect(rows.map((text) => text.textContent)).toEqual(["Pacer", "DEMAND", "(OVERDRIVE)"]);
    expect(attr(rows[2], "y")).toBe(String(baselineOf(338, "message")));
    expect(
      field(screen, "frequency").querySelector("[data-testid='pacer-value']")?.textContent,
    ).toBe("90/min");
  });

  it("C3-PAC-011 C3-PAC-012 draws the labels Intensity and Frequency at x 193 and x 418 above boxes x 192..359 and x 417..605, y 302..391, with a 1 px outline", () => {
    const screen = basicScreen();
    const intensity = field(screen, "intensity");
    const frequency = field(screen, "frequency");
    expect(intensity.querySelector("text")?.textContent).toBe("Intensity");
    expect(frequency.querySelector("text")?.textContent).toBe("Frequency");
    expect(attr(intensity.querySelector("text"), "x")).toBe("193");
    expect(attr(frequency.querySelector("text"), "x")).toBe("418");
    expect(attr(intensity.querySelector("text"), "y")).toBe(String(baselineOf(278, "message")));
    const boxes = [intensity, frequency].map((entry) => entry.querySelector("rect"));
    expect(
      boxes.map((box) =>
        ["x", "y", "width", "height", "stroke-width"].map((name) => attr(box, name)),
      ),
    ).toEqual([
      ["192.5", "302.5", "167", "89", "1"],
      ["417.5", "302.5", "188", "89", "1"],
    ]);
    expect(boxes.every((box) => attr(box, "stroke") === PACER_THEME.inverted.outline)).toBe(true);
    expect(boxes.every((box) => attr(box, "fill") === "none")).toBe(true);
  });

  it("C3-PAC-011 C3-PAC-018 draws the value right-aligned, the baseline at y 371, followed without a space by the smaller unit: 0mA and 70/min", () => {
    const screen = basicScreen();
    const intensity = field(screen, "intensity").querySelector("[data-testid='pacer-value']");
    const frequency = field(screen, "frequency").querySelector("[data-testid='pacer-value']");
    expect([intensity?.textContent, frequency?.textContent]).toEqual(["0mA", "70/min"]);
    expect([attr(intensity, "x"), attr(intensity, "y"), attr(intensity, "text-anchor")]).toEqual([
      "357",
      "371",
      "end",
    ]);
    expect([attr(frequency, "x"), attr(frequency, "text-anchor")]).toEqual(["601", "end"]);
    const sizes = [...(intensity?.querySelectorAll("tspan") ?? [])].map((span) =>
      attr(span, "font-size"),
    );
    expect(sizes).toEqual(["76", "30"]);
    expect(attr(intensity, "fill")).toBe(SCREEN_THEME.inverted.pacerText);
  });

  it("C3-PAC-018 C3-PAC-020 writes the intensity at the ends of its range without a space: 10mA and 150mA", () => {
    const screen = basicScreen();
    setIntensity(screen.harness, 10);
    screen.refresh();
    expect(valueText(screen, "intensity")).toBe("10mA");
    click(screen.harness, "soft3");
    detents(screen.harness, 1, 28);
    screen.refresh();
    expect(valueText(screen, "intensity")).toBe("150mA");
  });

  it("C3-PAC-018 C3-PAC-026 writes the frequency at the ends of its range without a space: 30/min and 150/min", () => {
    const screen = basicScreen();
    click(screen.harness, "soft5");
    detents(screen.harness, -1, 8);
    screen.refresh();
    expect(valueText(screen, "frequency")).toBe("30/min");
    detents(screen.harness, 1, 24);
    screen.refresh();
    expect(valueText(screen, "frequency")).toBe("150/min");
  });

  it("C3-PAC-019 C3-PAC-025 fills the selected box with the selection colour and draws its value in the panel colour, in both palettes; the other box stays outlined", () => {
    for (const palette of PALETTES) {
      const screen = basicScreen(undefined, inPalette(palette));
      const colours = entryOf(PACER_THEME, palette);
      click(screen.harness, "soft3");
      screen.refresh();
      const box = (name: "intensity" | "frequency"): Element | null =>
        field(screen, name).querySelector("rect");
      const value = (name: "intensity" | "frequency"): Element | null =>
        field(screen, name).querySelector("[data-testid='pacer-value']");
      expect(attr(box("intensity"), "fill")).toBe(colours.selectedFill);
      expect(attr(value("intensity"), "fill")).toBe(colours.selectedValue);
      expect(attr(box("frequency"), "fill")).toBe("none");
      expect(attr(value("frequency"), "fill")).toBe(entryOf(SCREEN_THEME, palette).pacerText);
      click(screen.harness, "soft5");
      screen.refresh();
      expect(attr(box("frequency"), "fill")).toBe(colours.selectedFill);
      expect(attr(box("intensity"), "fill")).toBe("none");
      expect(field(screen, "frequency").getAttribute("data-selected")).toBe("true");
      cleanup();
    }
  });
});

describe("the instruction line of the pacer panel", () => {
  it("C3-PAC-013 draws the divider at y 406 from x 4 to x 636 in the outline colour and the instruction centred at x 320 with its capitals from y 423", () => {
    for (const palette of PALETTES) {
      const screen = basicScreen(undefined, inPalette(palette));
      const divider = screen.byId("instruction-divider");
      expect(["x", "y", "width", "height", "fill"].map((name) => attr(divider, name))).toEqual([
        "4",
        "406",
        "633",
        "1",
        entryOf(PACER_THEME, palette).outline,
      ]);
      const text = instruction(screen);
      expect(text?.textContent).toBe("Select intensity/frequency");
      expect([attr(text, "x"), attr(text, "y"), attr(text, "text-anchor")]).toEqual([
        "320",
        String(baselineOf(423, "message")),
        "middle",
      ]);
      expect(attr(text, "fill")).toBe(entryOf(SCREEN_THEME, palette).pacerText);
      cleanup();
    }
  });

  it("C3-PAC-013 OQ-818 puts the jog-dial symbol of about 30 px at x 207..237 before Select intensity, 3 px left of the centred text, and none before a prompt", () => {
    const screen = basicScreen();
    click(screen.harness, "soft3");
    screen.refresh();
    const symbol = screen.byId("instruction-line").querySelector("[data-symbol='jog']");
    const circle = symbol?.querySelector("circle");
    const left = Number(attr(circle, "cx")) - Number(attr(circle, "r")) - 0.5;
    expect(Number(attr(circle, "r")) * 2 + 1).toBe(30);
    expect(Math.abs(left - 207)).toBeLessThanOrEqual(3);
    expect(Math.abs(left + 30 - 237)).toBeLessThanOrEqual(3);
    const textLeft = 320 - (textWidthPx("Select intensity", 21) * 1.07) / 2;
    expect(left + 30 + 3).toBeCloseTo(textLeft, 5);
    expect(Number(attr(symbol?.querySelector("circle:nth-of-type(2)") ?? null, "r"))).toBeCloseTo(
      (2 * 30) / 13,
      5,
    );
    expect(attr(circle, "stroke")).toBe(SCREEN_THEME.inverted.pacerText);
    detents(screen.harness, 1);
    click(screen.harness, "soft7");
    click(screen.harness, "soft6");
    screen.refresh();
    expect(instruction(screen)?.textContent).toBe("Pause pacing?");
    expect(screen.byId("instruction-line").querySelector("[data-symbol='jog']")).toBeNull();
  });
});

describe("the softkey line of the pacer panel", () => {
  it("C3-PAC-015 C3-PAC-016 draws Intens. and Freq. as filled tabs of the slot width and 20 px height with the label in the tab label colour, Mode plain, in the inactive panel", () => {
    for (const palette of PALETTES) {
      const screen = basicScreen(undefined, inPalette(palette));
      const colours = entryOf(PACER_THEME, palette);
      expect(labels(screen).map((text) => text.textContent)).toEqual(["Intens.", "Mode", "Freq."]);
      expect(
        tabs(screen).map((tab) =>
          ["x", "y", "width", "height", "fill"].map((name) => attr(tab, name)),
        ),
      ).toEqual(
        ([3, 5] as const).map((slot) => [
          String(slotSpan(slot).x),
          "457",
          String(slotSpan(slot).width),
          "20",
          colours.tabFill,
        ]),
      );
      expect(labels(screen).map((text) => attr(text, "fill"))).toEqual([
        colours.tabLabel,
        colours.label,
        colours.tabLabel,
      ]);
      expect(attr(screen.byId("softkey-line").querySelector("rect"), "fill")).toBe(
        entryOf(SCREEN_THEME, palette).pacerFill,
      );
      cleanup();
    }
  });

  it("C3-PAC-017 draws the running panel Pacing with the tabs on Intens. and Freq. and the plain labels Mode, Pause and Off", () => {
    const screen = runningScreen();
    const colours = PACER_THEME.inverted;
    expect(instruction(screen)?.textContent).toBe("Pacing");
    expect(labels(screen).map((text) => text.textContent)).toEqual([
      "Intens.",
      "Mode",
      "Freq.",
      "Pause",
      "Off",
    ]);
    expect(tabs(screen)).toHaveLength(2);
    expect(labels(screen).map((text) => attr(text, "x"))).toEqual(
      ([3, 4, 5, 6, 7] as const).map((slot) => String(slotCentre(slot))),
    );
    expect(labels(screen).map((text) => attr(text, "fill"))).toEqual([
      colours.tabLabel,
      colours.label,
      colours.tabLabel,
      colours.label,
      colours.label,
    ]);
  });

  it("C3-PAC-015 C3-PAC-019 draws all labels plain during a field selection, the label of the selected field greyed, and OK in slot 7", () => {
    for (const palette of PALETTES) {
      const screen = runningScreen(undefined, inPalette(palette));
      const colours = entryOf(PACER_THEME, palette);
      click(screen.harness, "soft3");
      screen.refresh();
      expect(instruction(screen)?.textContent).toBe("Select intensity");
      expect(tabs(screen)).toHaveLength(0);
      expect(labels(screen).map((text) => text.textContent)).toEqual([
        "Intens.",
        "Mode",
        "Freq.",
        "OK",
      ]);
      expect(labels(screen).map((text) => attr(text, "fill"))).toEqual([
        colours.labelGreyed,
        colours.label,
        colours.label,
        colours.label,
      ]);
      click(screen.harness, "soft5");
      screen.refresh();
      expect(labels(screen).map((text) => attr(text, "fill"))).toEqual([
        colours.label,
        colours.label,
        colours.labelGreyed,
        colours.label,
      ]);
      cleanup();
    }
  });

  it("C3-PAC-029 draws the mode selection Select mode with plain labels FIX, DEMAND and OVR, the current mode and OVR greyed", () => {
    const screen = basicScreen();
    click(screen.harness, "soft4");
    screen.refresh();
    const colours = PACER_THEME.inverted;
    expect(instruction(screen)?.textContent).toBe("Select mode");
    expect(labels(screen).map((text) => text.textContent)).toEqual(["FIX", "DEMAND", "OVR"]);
    expect(tabs(screen)).toHaveLength(0);
    expect(labels(screen).map((text) => attr(text, "fill"))).toEqual([
      colours.label,
      colours.labelGreyed,
      colours.labelGreyed,
    ]);
  });

  it("C3-PAC-015 C3-PAC-050 draws the paused panel with Continue pacing as a tab wider than its slot, centred on slot 4, and a plain Off", () => {
    const screen = runningScreen();
    click(screen.harness, "soft6");
    click(screen.harness, "soft3");
    screen.refresh();
    const colours = PACER_THEME.inverted;
    expect(instruction(screen)?.textContent).toBe("Pause");
    expect(labels(screen).map((text) => text.textContent)).toEqual(["Continue pacing", "Off"]);
    const [tab] = tabs(screen);
    const width = Number(attr(tab, "width"));
    expect(width).toBeGreaterThan(slotSpan(4).width);
    expect(Math.abs(width - 126)).toBeLessThanOrEqual(3);
    expect(Number(attr(tab, "x")) + width / 2).toBeCloseTo(slotCentre(4), 5);
    expect(attr(tab, "fill")).toBe(colours.tabFill);
    expect(attr(labels(screen)[0] ?? null, "fill")).toBe(colours.tabLabel);
    expect(attr(labels(screen)[1] ?? null, "fill")).toBe(colours.label);
  });

  it("C3-PAC-066 C3-PAC-058 draws the circuit-open and the ECG-loss panels with their instruction and the tabs of their softkeys", () => {
    const open = runningScreen();
    changePatient(open.harness, PADS_OFF);
    open.refresh();
    expect(instruction(open)?.textContent).toBe("Circuit open - Check pacer electrodes");
    expect(tabs(open)).toHaveLength(2);
    cleanup();
    const lost = runningScreen();
    changePatient(lost.harness, NO_ECG_CABLE);
    lost.refresh();
    expect(instruction(lost)?.textContent).toBe("Switch pacer to FIX mode?");
    advanceScreen(lost, 10_000);
    expect(instruction(lost)?.textContent).toBe("No ECG cable in DEMAND mode");
    expect(labels(lost).map((text) => text.textContent)).toEqual(["Continue pacing", "Off"]);
    expect(tabs(lost)).toHaveLength(1);
  });

  it("C3-PAC-014 leaves softkeys 1 and 2 empty in every pacer state: no label and no tab in the first two slots", () => {
    const screen = placementScreen();
    const states: readonly (() => void)[] = [
      (): void => undefined,
      (): void => {
        click(screen.harness, "soft4");
      },
      (): void => {
        click(screen.harness, "soft3");
      },
      (): void => {
        detents(screen.harness, 1);
        click(screen.harness, "soft4");
      },
      (): void => {
        click(screen.harness, "back");
        click(screen.harness, "soft6");
      },
      (): void => {
        click(screen.harness, "soft3");
        click(screen.harness, "soft3");
      },
    ];
    for (const enter of states) {
      enter();
      screen.refresh();
      const firstTwo = ([1, 2] as const).map((slot) => String(slotCentre(slot)));
      expect(
        labels(screen).filter((text) => firstTwo.includes(attr(text, "x") ?? "")),
      ).toHaveLength(0);
      expect(tabs(screen).filter((tab) => Number(attr(tab, "x")) < slotSpan(3).x)).toHaveLength(0);
    }
  });

  it("C3-PAC-082 draws a prompt in the instruction line with the plain answers Yes and No, the left column and the values staying", () => {
    for (const palette of PALETTES) {
      const screen = runningScreen(undefined, inPalette(palette));
      const colours = entryOf(PACER_THEME, palette);
      click(screen.harness, "soft7");
      screen.refresh();
      expect(instruction(screen)?.textContent).toBe("Switch off pacer?");
      expect(labels(screen).map((text) => text.textContent)).toEqual(["Yes", "No"]);
      expect(tabs(screen)).toHaveLength(0);
      expect(labels(screen).map((text) => attr(text, "fill"))).toEqual([
        colours.label,
        colours.label,
      ]);
      expect(
        [...screen.byId("pacer-left-column").querySelectorAll("text")].map(
          (text) => text.textContent,
        ),
      ).toEqual(["Pacer", "DEMAND"]);
      expect(
        field(screen, "intensity").querySelector("[data-testid='pacer-value']")?.textContent,
      ).toBe("10mA");
      click(screen.harness, "soft5");
      screen.refresh();
      expect(instruction(screen)?.textContent).toBe("Pacing");
      expect(tabs(screen)).toHaveLength(2);
      cleanup();
    }
  });

  it("C3-PAC-082 draws the defibrillation form of the prompt with OK in slot 4 and Cancel in slot 7", () => {
    const screen = runningScreen();
    click(screen.harness, "manual");
    screen.refresh();
    expect(instruction(screen)?.textContent).toBe("Switch off pacer?");
    expect(labels(screen).map((text) => text.textContent)).toEqual(["OK", "Cancel"]);
    expect(labels(screen).map((text) => attr(text, "x"))).toEqual(
      ([4, 7] as const).map((slot) => String(slotCentre(slot))),
    );
  });
});

describe("the palettes and the switch to the manual panel", () => {
  it("C3-PAC-083 repaints the panel in the other palette at the hold of Monitor without changing a value or the state", () => {
    const screen = runningScreen();
    const before = textIn(screen, "pacer-panel", "Pacer");
    expect(attr(screen.byId("panel"), "fill")).toBe(SCREEN_THEME.inverted.pacerFill);
    hold(screen.harness, "monitor", 3000);
    screen.refresh();
    expect(attr(screen.byId("panel"), "fill")).toBe(SCREEN_THEME.default.pacerFill);
    expect(attr(screen.byId("pacer-left-column").querySelector("text"), "fill")).toBe(
      SCREEN_THEME.default.pacerText,
    );
    expect(before?.textContent).toBe("Pacer");
    expect(instruction(screen)?.textContent).toBe("Pacing");
    expect(tabs(screen).map((tab) => attr(tab, "fill"))).toEqual([
      PACER_THEME.default.tabFill,
      PACER_THEME.default.tabFill,
    ]);
    expect(
      field(screen, "intensity").querySelector("[data-testid='pacer-value']")?.textContent,
    ).toBe("10mA");
  });

  it("C3-PAC-081 OQ-807 keeps the pacer panel drawn as it was while the manual panel switches in after the Manual key", () => {
    const screen = basicScreen();
    click(screen.harness, "manual");
    advanceScreen(screen, 1000);
    expect(screen.byId("pacer-panel")).toBeTruthy();
    expect(instruction(screen)?.textContent).toBe("Select intensity/frequency");
    advanceScreen(screen, 600);
    expect(screen.view.container.querySelector("[data-testid='pacer-panel']")).toBeNull();
    expect(screen.byId("therapy-panel")).toBeTruthy();
  });

  it("C3-PAC-003 C3-PAC-076 draws the instruction Recommended electrode placement and only OK in slot 4 while the picture is open", () => {
    const screen = placementScreen();
    expect(instruction(screen)?.textContent).toBe("Recommended electrode placement");
    expect(labels(screen).map((text) => text.textContent)).toEqual(["OK"]);
    expect(tabs(screen)).toHaveLength(0);
    expect(attr(labels(screen)[0] ?? null, "x")).toBe(String(slotCentre(4)));
  });
});
