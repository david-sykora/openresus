import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  click,
  dialPress,
  hold,
  powerOn,
  rotate,
  sendPatient,
} from "../machine/harness.test-support.js";
import { REALISTIC_180_MS } from "../machine/nibp-rig.test-support.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { slotCentre } from "./geometry.js";
import { monitoredScreen } from "./monitoring-screen-rig.test-support.js";
import { renderScreen } from "./screen.test-support.js";
import { NIBP_THEME, SCREEN_THEME } from "./theme.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const CUFFED: PatientOverrides = {
  attachments: { nibpCuff: true },
  vitals: { systolic: 123, diastolic: 83 },
};

function open(patient: PatientOverrides = CUFFED): MonitoredScreen {
  const screen = monitoredScreen(patient);
  click(screen.harness, "soft6");
  screen.refresh();
  return screen;
}

/** 9:32:00 local time on 2026-10-11 in the time zone of the tests (C3-NBP-010). */
const NINE_THIRTY_TWO_MS = Date.UTC(2026, 9, 11, 7, 32, 0);

/** A screen of a device that is switched on at the wall clock time `wallStartMs`. */
function screenStartingAt(wallStartMs: number): MonitoredScreen {
  const canvases = installCanvasStub();
  const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS, wallStartMs });
  sendPatient(screen.harness, monitoredPatient(CUFFED));
  powerOn(screen.harness);
  return { ...screen, canvases };
}

function interfaceOf(screen: MonitoredScreen): Element {
  return screen.byId("nibp-interface");
}

function textIn(screen: MonitoredScreen, content: string): SVGTextElement {
  const found = [...interfaceOf(screen).querySelectorAll("text")].find(
    (text) => text.textContent === content,
  );
  if (found === undefined) {
    throw new Error(`No text ${content} in the NIBP user interface`);
  }
  return found;
}

function textsIn(screen: MonitoredScreen): readonly string[] {
  return [...interfaceOf(screen).querySelectorAll("text")].map((text) => text.textContent);
}

function at(element: Element): readonly [number, number] {
  return [Number(element.getAttribute("x")), Number(element.getAttribute("y"))];
}

function softkeyTexts(screen: MonitoredScreen): readonly string[] {
  return [...screen.byId("softkey-line").querySelectorAll("text")].map((text) => text.textContent);
}

function softkeyFills(screen: MonitoredScreen): readonly (string | null)[] {
  return [...screen.byId("softkey-line").querySelectorAll("text")].map((text) =>
    text.getAttribute("fill"),
  );
}

describe("the NIBP user interface", () => {
  it("C3-NBP-001 covers x 0..639, y 264..455 over curve fields 3 and 4 and leaves the parameter row and curve fields 1 and 2 as they are", () => {
    const screen = monitoredScreen(CUFFED);
    expect(screen.view.container.querySelector("[data-testid='nibp-interface']")).toBeNull();
    click(screen.harness, "soft6");
    screen.refresh();
    const area = interfaceOf(screen).querySelector("rect");
    expect(["x", "y", "width", "height"].map((name) => Number(area?.getAttribute(name)))).toEqual([
      0, 264, 640, 192,
    ]);
    expect(area?.getAttribute("fill")).toBe(NIBP_THEME.inverted.back);
    expect(screen.view.container.querySelectorAll("[data-testid='parameter-field']")).toHaveLength(
      5,
    );
    expect(screen.view.container.querySelectorAll("canvas").length).toBeGreaterThanOrEqual(2);
  });

  it("C3-NBP-001 C3-NBP-017 closes with Close and shows the labels of the monitoring mode again", () => {
    const screen = open();
    expect(softkeyTexts(screen)).toEqual([
      "Mode",
      "Initial",
      "Interv.",
      "Auto",
      "View",
      "Start",
      "Close",
    ]);
    click(screen.harness, "soft7");
    screen.refresh();
    expect(screen.view.container.querySelector("[data-testid='nibp-interface']")).toBeNull();
    expect(softkeyTexts(screen)).toEqual(["QRS/PT", "Views", "Trend", "LT-ECG", "D-ECG", "NIBP"]);
  });

  it("C3-NBP-002 places NIBP bold at x 14 with capitals at y 280..297 and mmHg at x 14, y 322..343", () => {
    const screen = open();
    expect(at(textIn(screen, "NIBP"))).toEqual([14, 297]);
    expect(textIn(screen, "NIBP").getAttribute("font-size")).toBe("24");
    expect(at(textIn(screen, "mmHg"))).toEqual([14, 338]);
  });

  it("C3-NBP-002 draws the scale outline x 110..150, y 279..399 with the labels 300, 200, 100 and 0 at x 152", () => {
    const screen = open();
    const outline = screen.byId("nibp-scale").querySelector("rect");
    expect(
      ["x", "y", "width", "height"].map((name) => Number(outline?.getAttribute(name))),
    ).toEqual([110.5, 279.5, 39, 119]);
    expect(["300", "200", "100", "0"].map((label) => at(textIn(screen, label)))).toEqual([
      [152, 284],
      [152, 324],
      [152, 364],
      [152, 404],
    ]);
    expect(screen.byId("nibp-scale").querySelectorAll("[data-testid='nibp-tick']")).toHaveLength(4);
  });

  it("C3-NBP-002 puts the arrow left of the scale at the height of the initial pressure: 0.4 px per mmHg", () => {
    const screen = open();
    const arrow = interfaceOf(screen).querySelector("[data-symbol='pointer']");
    const ys = (arrow?.getAttribute("points") ?? "")
      .split(" ")
      .map((point) => Number(point.split(",")[1]));
    const xs = (arrow?.getAttribute("points") ?? "")
      .split(" ")
      .map((point) => Number(point.split(",")[0]));
    expect((Math.min(...ys) + Math.max(...ys)) / 2).toBe(327);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([87, 105]);
    click(screen.harness, "soft2");
    rotate(screen.harness, -1, 6);
    screen.refresh();
    const moved = interfaceOf(screen).querySelector("[data-symbol='pointer']");
    const movedYs = (moved?.getAttribute("points") ?? "")
      .split(" ")
      .map((point) => Number(point.split(",")[1]));
    expect((Math.min(...movedYs) + Math.max(...movedYs)) / 2).toBe(351);
  });

  it("C3-NBP-002 before the first result shows --/-- large, (--) with three outline stars, Last: --:-- and the bottom row Adult and 180", () => {
    const screen = open();
    expect(textsIn(screen)).toEqual([
      "NIBP",
      "mmHg",
      "R-wave",
      "300",
      "200",
      "100",
      "0",
      "--/--",
      "(--)",
      "Last:",
      "--:--",
      "Adult",
      "180",
    ]);
    expect(at(textIn(screen, "--/--"))).toEqual([369, 335]);
    expect(textIn(screen, "--/--").getAttribute("font-size")).toBe("74");
    expect(at(textIn(screen, "(--)"))).toEqual([354, 366]);
    expect(at(textIn(screen, "Last:"))).toEqual([476, 398]);
    expect(
      [...interfaceOf(screen).querySelectorAll("[data-symbol='star']")].map((star) =>
        star.getAttribute("data-filled"),
      ),
    ).toEqual(["false", "false", "false"]);
    expect(at(textIn(screen, "Adult"))[0]).toBeCloseTo(slotCentre(1), 5);
    expect(at(textIn(screen, "180"))[0]).toBeCloseTo(slotCentre(2), 5);
    expect(at(textIn(screen, "180"))[1]).toBe(445);
  });

  it("C3-NBP-010 shows the result with spaces around the slash, the MAP, the stars and Last: with the hour without a leading zero", () => {
    const screen = screenStartingAt(NINE_THIRTY_TWO_MS);
    click(screen.harness, "soft6");
    click(screen.harness, "soft6");
    screen.harness.clock.advanceBy(REALISTIC_180_MS);
    screen.refresh();
    expect(textsIn(screen)).toEqual(expect.arrayContaining(["123 / 83", "(96)", "Last:", "9:32"]));
    expect(at(textIn(screen, "9:32"))).toEqual([543, 398]);
    expect(
      [...interfaceOf(screen).querySelectorAll("[data-symbol='star']")].map((star) =>
        star.getAttribute("data-filled"),
      ),
    ).toEqual(["true", "true", "true"]);
  });

  it("C3-NBP-008 draws the cuff bar from 0 upwards on the scale and nothing numeric: 0.4 px per mmHg", () => {
    const screen = open();
    expect(screen.view.container.querySelector("[data-testid='nibp-bar']")).toBeNull();
    click(screen.harness, "soft6");
    screen.harness.clock.advanceBy(2100);
    screen.refresh();
    const bar = screen.byId("nibp-bar");
    expect(Number(bar.getAttribute("data-mmhg"))).toBe(64);
    expect(Number(bar.getAttribute("height"))).toBeCloseTo(25.6, 5);
    expect(Number(bar.getAttribute("y")) + Number(bar.getAttribute("height"))).toBe(398);
    expect(bar.getAttribute("fill")).toBe(NIBP_THEME.inverted.bar);
    expect(textsIn(screen).some((text) => text.startsWith("64"))).toBe(false);
    screen.harness.clock.advanceBy(3625);
    screen.refresh();
    expect(Number(screen.byId("nibp-bar").getAttribute("data-mmhg"))).toBe(180);
    screen.harness.clock.advanceBy(15_000);
    screen.refresh();
    expect(Number(screen.byId("nibp-bar").getAttribute("data-mmhg"))).toBe(90);
    click(screen.harness, "soft6");
    screen.refresh();
    expect(screen.view.container.querySelector("[data-testid='nibp-bar']")).toBeNull();
  });

  it("C3-NBP-006 draws the initial pressure in edit in a box: white with navy digits in the light palette, black with white digits in the dark one", () => {
    const dark = open();
    click(dark.harness, "soft2");
    dark.refresh();
    expect(dark.byId("nibp-box").getAttribute("fill")).toBe(NIBP_THEME.inverted.boxFill);
    expect(textIn(dark, "180").getAttribute("fill")).toBe(NIBP_THEME.inverted.boxText);
    rotate(dark.harness, 1);
    dark.refresh();
    expect(textIn(dark, "190")).toBeDefined();
    dialPress(dark.harness);
    dark.refresh();
    expect(dark.view.container.querySelector("[data-testid='nibp-box']")).toBeNull();
    cleanup();
    const light = open();
    hold(light.harness, "monitor", 3000);
    click(light.harness, "soft2");
    light.refresh();
    expect(light.byId("nibp-box").getAttribute("fill")).toBe(NIBP_THEME.default.boxFill);
    expect(textIn(light, "180").getAttribute("fill")).toBe("#0000A5");
  });

  it("C3-NBP-014 shows the interval above Interv. and the countdown above Auto in the interval mode", () => {
    const screen = open();
    click(screen.harness, "soft4");
    screen.refresh();
    expect(at(textIn(screen, "05:00"))[0]).toBeCloseTo(slotCentre(3), 5);
    const dashes = [...interfaceOf(screen).querySelectorAll("text")].filter(
      (text) => text.textContent === "--:--",
    );
    const xs = dashes.map((text) => at(text)[0]);
    expect(xs).toHaveLength(2);
    expect(xs).toContain(543);
    expect(xs.some((x) => Math.abs(x - slotCentre(4)) < 1e-6)).toBe(true);
    click(screen.harness, "soft3");
    screen.refresh();
    expect(textsIn(screen)).toContain("10:00");
    click(screen.harness, "soft4");
    screen.refresh();
    expect(textsIn(screen)).not.toContain("10:00");
  });

  it("C3-NBP-024 draws the framed R-wave indicator at x 20..69, y 366..390 only while it is active", () => {
    const screen = open();
    const frame = screen.byId("nibp-indicator").querySelector("rect");
    expect(["x", "y", "width", "height"].map((name) => Number(frame?.getAttribute(name)))).toEqual([
      20.5, 366.5, 48, 23,
    ]);
    expect(textsIn(screen)).toContain("R-wave");
    cleanup();
    const without = open({
      ...CUFFED,
      attachments: { nibpCuff: true, ecgLeads: { set: "none", off: [] } },
    });
    expect(without.view.container.querySelector("[data-testid='nibp-indicator']")).toBeNull();
  });
});

/** Takes one result with the given systolic pressure and diastolic 60 in the 180 mmHg measurement. */
function takeResultOf(screen: MonitoredScreen, systolic: number): void {
  sendPatient(screen.harness, monitoredPatient({ ...CUFFED, vitals: { systolic, diastolic: 60 } }));
  click(screen.harness, "soft6");
  screen.harness.clock.advanceBy(REALISTIC_180_MS + 5000);
}

describe("the trend view", () => {
  it("C3-NBP-003 leaves the rows without a result empty and keeps the left part and the bottom row (OQ-624)", () => {
    const screen = open();
    click(screen.harness, "soft5");
    screen.refresh();
    expect(screen.view.container.querySelector("[data-testid='nibp-trend']")).not.toBeNull();
    expect(screen.view.container.querySelector("[data-testid='nibp-trend-row']")).toBeNull();
    expect(interfaceOf(screen).querySelector("[data-testid='nibp-large']")).toBeNull();
    expect(textsIn(screen)).toEqual(expect.arrayContaining(["NIBP", "mmHg", "Adult", "180"]));
  });

  it("C3-NBP-003 lists the last five results newest first, the first row larger, then a separator and smaller rows", () => {
    const screen = open();
    click(screen.harness, "soft5");
    for (const systolic of [101, 102, 103]) {
      takeResultOf(screen, systolic);
    }
    screen.refresh();
    const rows = [...interfaceOf(screen).querySelectorAll("[data-testid='nibp-trend-row']")];
    const firstTexts = rows.map((row) => row.querySelector("text"));
    expect(firstTexts.map((text) => text?.textContent)).toEqual([
      "103 / 60",
      "102 / 60",
      "101 / 60",
    ]);
    expect(firstTexts.map((text) => text?.getAttribute("font-size"))).toEqual(["25", "15", "15"]);
    expect(firstTexts.map((text) => text?.getAttribute("y"))).toEqual(["301", "329", "346"]);
    expect(firstTexts.at(0)?.getAttribute("x")).toBe("244");
  });
});

describe("the softkeys of the user interface", () => {
  it("C3-NBP-004 C3-NBP-031 draws Auto inverted in a box while the interval mode is selected: black box with white text in the dark palette", () => {
    const screen = open();
    expect(screen.view.container.querySelector("[data-testid='softkey-box']")).toBeNull();
    click(screen.harness, "soft4");
    screen.refresh();
    const box = screen.byId("softkey-box");
    expect(box.getAttribute("fill")).toBe(NIBP_THEME.inverted.boxFill);
    expect(softkeyFills(screen).at(3)).toBe(NIBP_THEME.inverted.boxText);
    expect(softkeyFills(screen).at(0)).toBe(SCREEN_THEME.inverted.softkeyText);
  });

  it("C3-NBP-004 C3-NBP-031 draws Auto as a white box with navy text in the light palette", () => {
    const screen = open();
    hold(screen.harness, "monitor", 3000);
    click(screen.harness, "soft4");
    screen.refresh();
    expect(screen.byId("softkey-box").getAttribute("fill")).toBe("#FFFFFF");
    expect(softkeyFills(screen).at(3)).toBe("#0000A5");
  });

  it("C3-NBP-004 C3-NBP-031 draws the greyed labels in #C5C2C5 in the light palette and #B8DCEC in the dark palette while the interface is open", () => {
    const dark = open();
    expect(softkeyFills(dark).at(2)).toBe("#B8DCEC");
    expect(softkeyFills(dark).at(0)).toBe(SCREEN_THEME.inverted.softkeyText);
    cleanup();
    const light = open();
    hold(light.harness, "monitor", 3000);
    light.refresh();
    expect(softkeyFills(light).at(2)).toBe("#C5C2C5");
  });

  it("C3-NBP-031 holds the colours of the specification: background, texts, scale outline and cuff bar in both palettes", () => {
    expect(NIBP_THEME.default).toMatchObject({
      back: "#0000A5",
      text: "#FFFFFF",
      scale: "#3A3D3A",
      bar: "#F7F7F7",
      greyed: "#C5C2C5",
    });
    expect(NIBP_THEME.inverted).toMatchObject({
      back: "#40B0E8",
      text: "#002850",
      scale: "#002850",
      bar: "#002850",
      greyed: "#B8DCEC",
      boxFill: "#000000",
      boxText: "#FFFFFF",
    });
  });

  it("C3-NBP-004 Start reads Stop while a measurement runs and Start is greyed in the lockout", () => {
    const screen = open();
    click(screen.harness, "soft6");
    screen.refresh();
    expect(softkeyTexts(screen).at(5)).toBe("Stop");
    screen.harness.clock.advanceBy(REALISTIC_180_MS);
    screen.refresh();
    expect(softkeyTexts(screen).at(5)).toBe("Start");
    expect(softkeyFills(screen).at(5)).toBe(NIBP_THEME.inverted.greyed);
    screen.harness.clock.advanceBy(5000);
    screen.refresh();
    expect(softkeyFills(screen).at(5)).toBe(SCREEN_THEME.inverted.softkeyText);
  });

  it("C3-NBP-001 no softkey context menu opens while the user interface is open (UI24)", () => {
    const screen = open();
    click(screen.harness, "soft1");
    screen.refresh();
    expect(screen.view.container.querySelector("[data-testid='softkey-menu']")).toBeNull();
    expect(screen.harness.actor.getSnapshot().context.ui.softkeyMenu).toBeUndefined();
  });
});
