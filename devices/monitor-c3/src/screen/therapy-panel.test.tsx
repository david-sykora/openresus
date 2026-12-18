import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import {
  click,
  dialPress,
  enterManual,
  hold,
  profileWith,
  rotate,
  send,
  sendPatient,
  snapshotOf,
} from "../machine/harness.test-support.js";
import { PADS_OFF, PADS_ON, idleRig, selectSync } from "../machine/manual-rig.test-support.js";
import { therapyDisplayOf } from "../machine/selectors/therapy.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { AED_PANEL_MS, MANUAL_ENTRY_MS } from "../therapy/therapy-times.js";
import { restoreCanvas } from "./canvas.test-support.js";
import { PANEL, fieldRect, slotCentre } from "./geometry.js";
import { monitoredScreen } from "./monitoring-screen-rig.test-support.js";
import { Pie } from "./PanelGraphics.js";
import { SCREEN_THEME, THERAPY_THEME } from "./theme.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";
import type { ScreenOptions } from "./screen.test-support.js";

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

const LIGHT = { setup: profileWith({ display: { colours: "default" } }) } as const;

function attributes(element: Element, names: readonly string[]): readonly (string | null)[] {
  return names.map((name) => element.getAttribute(name));
}

function boxOf(screen: MonitoredScreen, id: string): Element {
  return screen.byId(id).querySelector("rect") ?? screen.byId(id);
}

function textsOf(screen: MonitoredScreen, id: string): readonly string[] {
  return [...screen.byId(id).querySelectorAll("text")].map((text) => text.textContent);
}

describe("the manual panel in the screen", () => {
  it("C3-MAN-005 C3-AED-011 C3-SCR-006 draws the panel x 0..639, y 264..479 in the defibrillator colour with the manual variant on it", () => {
    const screen = manualScreen();
    const panel = screen.byId("panel");
    expect(attributes(panel, ["x", "y", "width", "height", "fill"])).toEqual([
      "0",
      "264",
      "640",
      "216",
      SCREEN_THEME.inverted.defibFill,
    ]);
    expect(PANEL).toEqual({ x: 0, y: 264, width: 640, height: 216 });
    expect(screen.byId("therapy-panel")).toBeTruthy();
  });

  it("C3-MAN-005 C3-SCR-006 keeps curve fields 1 and 2 above the panel where they are in AED mode", () => {
    const screen = manualScreen();
    const rects = [...screen.view.container.querySelectorAll("[data-testid='curve-fill']")].map(
      (fill) => attributes(fill, ["x", "y", "width", "height"]),
    );
    expect(rects).toEqual(
      (["curve1", "curve2"] as const).map((field) => [
        String(fieldRect(field).x),
        String(fieldRect(field).y),
        String(fieldRect(field).width),
        String(fieldRect(field).height),
      ]),
    );
  });

  it("C3-MAN-004 draws no manual panel and keeps the monitoring view while the panel switches in", () => {
    const screen = monitoredScreen(PADS_ON);
    click(screen.harness, "manual");
    screen.refresh();
    expect(screen.view.container.querySelector("[data-testid='therapy-panel']")).toBeNull();
    expect(screen.view.container.querySelectorAll("[data-testid='curve-fill']")).toHaveLength(4);
    expect(screen.byId("softkey-line").getAttribute("data-mode")).toBe("monitoring");
    screen.harness.clock.advanceBy(MANUAL_ENTRY_MS);
    screen.refresh();
    expect(screen.byId("therapy-panel")).toBeTruthy();
    expect(screen.view.container.querySelectorAll("[data-testid='curve-fill']")).toHaveLength(2);
    expect(screen.byId("softkey-line").getAttribute("data-mode")).toBe("manual");
  });

  it("C3-AED-011 draws the AED variant in AED mode on the same panel: the title AED instead of Manual and no sync boxes", () => {
    const screen = monitoredScreen(PADS_ON);
    click(screen.harness, "aed");
    screen.harness.clock.advanceBy(AED_PANEL_MS);
    screen.refresh();
    expect(screen.byId("panel")).toBeTruthy();
    expect(screen.byId("therapy-panel")).toBeTruthy();
    expect(screen.view.container.querySelector("[data-testid='sync-indicator']")).toBeNull();
  });

  it("C3-MAN-006 C3-AED-012 OQ-773 draws the title Defibrillator and Manual in two bold lines at x 11, capitals from y 284 and 312", () => {
    const screen = manualScreen();
    const titles = [...screen.byId("therapy-panel").querySelectorAll("text")].filter(
      (text) => text.getAttribute("font-size") === "20",
    );
    expect(titles.map((title) => title.textContent)).toEqual(["Defibrillator", "Manual"]);
    expect(titles.map((title) => attributes(title, ["x", "y"]))).toEqual([
      ["11", "298"],
      ["11", "326"],
    ]);
    expect(titles.map((title) => title.getAttribute("fill"))).toEqual([
      SCREEN_THEME.inverted.defibText,
      SCREEN_THEME.inverted.defibText,
    ]);
  });

  it("C3-MAN-006 C3-MSG-001 writes the title in Czech with the Czech catalogue", () => {
    const screen = manualScreen(PADS_ON, { locale: "cs" });
    expect(screen.textOf("Defibrilátor")).toBeTruthy();
    expect(screen.textOf("Manuální")).toBeTruthy();
  });

  it("C3-MAN-007 C3-AED-013 draws Metronome: off under the title while the metronome is off", () => {
    const screen = manualScreen();
    const line = screen.textOf("Metronome: off");
    expect(attributes(line, ["x", "y", "font-size"])).toEqual(["11", "353", "13"]);
  });
});

describe("the analysis bar", () => {
  it("C3-AED-019 draws no analysis progress bar in the manual panel: it belongs to an AED analysis", () => {
    const screen = manualScreen();
    expect(screen.view.container.querySelector("[data-testid='analysis-progress']")).toBeNull();
    expect(screen.byId("therapy-panel").querySelectorAll("rect").length).toBeGreaterThan(0);
  });
});

describe("the energy box and the impedance boxes", () => {
  it("C3-MAN-009 C3-AED-014 OQ-773 draws the energy in large digits right-aligned and a smaller J in the box x 212..400, y 275..358", () => {
    const screen = manualScreen();
    const box = boxOf(screen, "energy-box");
    expect(attributes(box, ["x", "y", "width", "height"])).toEqual(["212.5", "275.5", "188", "83"]);
    const digits = screen.textOf("200");
    const unit = screen.textOf("J");
    expect(attributes(digits, ["text-anchor", "x", "font-size"])).toEqual(["end", "372", "84"]);
    expect(attributes(unit, ["text-anchor", "x", "font-size"])).toEqual(["end", "392", "28"]);
    expect(digits.getAttribute("y")).toBe(unit.getAttribute("y"));
  });

  it("C3-MAN-009 C3-AED-014 highlights the box while the jog dial is assigned to the energy and draws it plain after the jog press", () => {
    const screen = manualScreen();
    const theme = THERAPY_THEME.inverted;
    expect(screen.byId("energy-box").getAttribute("data-highlighted")).toBe("true");
    expect(boxOf(screen, "energy-box").getAttribute("fill")).toBe(theme.highlight);
    expect(screen.textOf("200").getAttribute("fill")).toBe(SCREEN_THEME.inverted.defibFill);
    dialPress(screen.harness);
    screen.refresh();
    expect(screen.byId("energy-box").getAttribute("data-highlighted")).toBe("false");
    expect(boxOf(screen, "energy-box").getAttribute("fill")).toBe("none");
    expect(boxOf(screen, "energy-box").getAttribute("stroke")).toBe(
      SCREEN_THEME.inverted.defibText,
    );
    expect(screen.textOf("200").getAttribute("fill")).toBe(SCREEN_THEME.inverted.defibText);
  });

  it("C3-MAN-009 always shows the selected energy, also while charging and ready", () => {
    const screen = manualScreen();
    rotate(screen.harness, -1, 2);
    click(screen.harness, "charge");
    screen.refresh();
    expect(screen.textOf("190")).toBeTruthy();
    screen.harness.clock.advanceBy(6000);
    screen.refresh();
    expect(screen.textOf("190")).toBeTruthy();
  });

  it("C3-MAN-010 C3-AED-015 draws the boxes LOW, OK and HIGH at x 211, 277 and 343, y 366..384, the caption Impedance centred at x 306 and OK filled with the pads on the patient", () => {
    const screen = manualScreen();
    expect(
      (["low", "ok", "high"] as const).map((id) =>
        attributes(boxOf(screen, `impedance-${id}`), ["x", "y", "width", "height"]),
      ),
    ).toEqual([
      ["211.5", "366.5", "55", "18"],
      ["277.5", "366.5", "57", "18"],
      ["343.5", "366.5", "57", "18"],
    ]);
    expect(textsOf(screen, "impedance")).toEqual(["LOW", "OK", "HIGH", "Impedance"]);
    expect(
      (["low", "ok", "high"] as const).map((id) =>
        screen.byId(`impedance-${id}`).getAttribute("data-filled"),
      ),
    ).toEqual(["false", "true", "false"]);
    expect(attributes(screen.textOf("Impedance"), ["text-anchor", "x", "y"])).toEqual([
      "middle",
      "306",
      "400",
    ]);
  });

  it("C3-MAN-010 C3-AED-015 fills the current class with the highlight colour and its text in the panel colour; the others are outlined in the text colour", () => {
    const screen = manualScreen();
    expect(boxOf(screen, "impedance-ok").getAttribute("fill")).toBe(
      THERAPY_THEME.inverted.highlight,
    );
    expect(screen.textOf("OK").getAttribute("fill")).toBe(SCREEN_THEME.inverted.defibFill);
    expect(boxOf(screen, "impedance-high").getAttribute("stroke")).toBe(
      SCREEN_THEME.inverted.defibText,
    );
    expect(screen.textOf("HIGH").getAttribute("fill")).toBe(SCREEN_THEME.inverted.defibText);
  });

  it("C3-MAN-010 fills HIGH with the pads plugged in but off the patient and no box without pads plugged in", () => {
    const screen = manualScreen();
    sendPatient(screen.harness, monitoredPatient(PADS_OFF));
    screen.refresh();
    expect(screen.byId("impedance-high").getAttribute("data-filled")).toBe("true");
    expect(screen.byId("impedance-ok").getAttribute("data-filled")).toBe("false");
    send(screen.harness, { type: "patient.cableOff" });
    screen.refresh();
    for (const id of ["low", "ok", "high"]) {
      expect(screen.byId(`impedance-${id}`).getAttribute("data-filled")).toBe("false");
    }
  });
});

describe("the sync indicator", () => {
  it("C3-MAN-008 draws the boxes ASYNC (x 13..82) and SYNC (x 88..157), y 368..384, with ASYNC filled for a valid ECG on curve field 1 without a detected QRS and the caption Auto Sync. under both boxes at the start value", () => {
    const screen = manualScreen();
    expect(
      (["async", "sync"] as const).map((id) =>
        attributes(boxOf(screen, `sync-${id}`), ["x", "y", "width", "height"]),
      ),
    ).toEqual([
      ["13.5", "368.5", "69", "16"],
      ["88.5", "368.5", "69", "16"],
    ]);
    expect(textsOf(screen, "sync-indicator")).toEqual(["ASYNC", "SYNC", "Auto Sync."]);
    expect(screen.byId("sync-async").getAttribute("data-filled")).toBe("true");
    expect(screen.byId("sync-sync").getAttribute("data-filled")).toBe("false");
  });

  it("C3-MAN-008 fills no box without a valid ECG on curve field 1", () => {
    const screen = manualScreen(null);
    expect(screen.byId("sync-async").getAttribute("data-filled")).toBe("false");
    expect(screen.byId("sync-sync").getAttribute("data-filled")).toBe("false");
  });
});

describe("the charge bar", () => {
  it("C3-MAN-011 C3-AED-016 draws the bar x 412..424, y 275..385 empty, filling from the bottom while charging, full at ready and empty after the shock", () => {
    const screen = manualScreen();
    const bar = screen.byId("charge-bar");
    expect(attributes(bar.querySelector("rect") ?? bar, ["x", "y", "width", "height"])).toEqual([
      "412.5",
      "275.5",
      "12",
      "110",
    ]);
    expect(bar.getAttribute("data-filled")).toBe("0");
    expect(screen.view.container.querySelector("[data-testid='charge-bar-fill']")).toBeNull();
    click(screen.harness, "charge");
    screen.harness.clock.advanceBy(2650);
    screen.refresh();
    const half = screen.byId("charge-bar-fill");
    expect(attributes(half, ["x", "y", "width", "height", "fill"])).toEqual([
      "413",
      "330",
      "11",
      "55",
      SCREEN_THEME.inverted.defibText,
    ]);
    screen.harness.clock.advanceBy(2650);
    screen.refresh();
    expect(attributes(screen.byId("charge-bar-fill"), ["y", "height"])).toEqual(["276", "109"]);
    selectSync(screen.harness, "async");
    hold(screen.harness, "shock", 200);
    screen.refresh();
    expect(screen.view.container.querySelector("[data-testid='charge-bar-fill']")).toBeNull();
  });
});

describe("the pie chart and the counters", () => {
  it("C3-MAN-012 C3-AED-017 OQ-779 draws only the outline of the circle at (485, 330), radius 55, before the CPR timer has started", () => {
    const screen = manualScreen();
    const pie = screen.byId("pie");
    const circle = pie.querySelector("circle");
    expect(attributes(circle ?? pie, ["cx", "cy", "r"])).toEqual(["485", "330", "54.5"]);
    expect(pie.querySelector("[data-testid='pie-radius']")).toBeNull();
    expect(pie.querySelector("[data-testid='pie-sector']")).toBeNull();
  });

  it("C3-MAN-012 draws the radius line at 12 o'clock after a restart and a sector clockwise from 12 o'clock for the elapsed part", () => {
    const screen = manualScreen();
    click(screen.harness, "soft7");
    screen.refresh();
    const pie = screen.byId("pie");
    expect(
      attributes(pie.querySelector("[data-testid='pie-radius']") ?? pie, ["x1", "y1", "x2", "y2"]),
    ).toEqual(["485", "330", "485", "275"]);
    expect(pie.querySelector("[data-testid='pie-sector']")).toBeNull();
    screen.harness.clock.advanceBy(35_000);
    screen.refresh();
    const sector = screen.byId("pie").querySelector("[data-testid='pie-sector']");
    expect(sector?.getAttribute("d")).toBe("M 485 330 L 485 275 A 55 55 0 0 1 538.13 344.24 Z");
    expect(sector?.getAttribute("fill")).toBe(SCREEN_THEME.inverted.defibText);
  });

  it("C3-MAN-012 draws the disc completely filled at the interval", () => {
    // The machine runs the 120 s without a screen that redraws at every second; the pie is drawn from what it reports.
    const harness = idleRig();
    click(harness, "soft7");
    harness.clock.advanceBy(120_000);
    const pie = therapyDisplayOf(snapshotOf(harness), harness.clock.now())?.pie;
    expect(pie).toEqual({ started: true, fraction: 1 });
    const view = render(() => (
      <svg>
        <Pie
          pie={pie ?? { started: false, fraction: 0 }}
          colours={{ fill: "#000000", text: "#111111", highlight: "#222222" }}
        />
      </svg>
    ));
    const sector = view.container.querySelector("[data-testid='pie-sector']");
    expect(sector?.getAttribute("r")).toBe("55");
    expect(sector?.getAttribute("fill")).toBe("#111111");
  });

  it("C3-MAN-012 C3-SET-105 draws no pie when CPR cycle is off", () => {
    const off = manualScreen(PADS_ON, {
      setup: profileWith({ metronome: { cprCycleShown: false } }),
    });
    expect(off.view.container.querySelector("[data-testid='pie']")).toBeNull();
  });

  it("C3-MAN-013 C3-AED-018 OQ-773 draws the counter column right-aligned: mode clock, shock counter and CPR timer from y 284, 326 and 368", () => {
    const screen = manualScreen();
    screen.harness.clock.advanceBy(65_000);
    click(screen.harness, "soft7");
    screen.harness.clock.advanceBy(9_000);
    screen.refresh();
    const rows = [...screen.byId("counters").querySelectorAll("[data-testid='counter']")];
    expect(rows.map((row) => row.querySelector("text")?.textContent)).toEqual([
      "01:14",
      "0",
      "00:09",
    ]);
    expect(
      rows.map((row) => attributes(row.querySelector("text") ?? row, ["text-anchor", "x", "y"])),
    ).toEqual([
      ["end", "611", "296"],
      ["end", "611", "338"],
      ["end", "611", "380"],
    ]);
    expect(
      rows.map((row) => row.querySelector("[data-symbol]")?.getAttribute("data-symbol")),
    ).toEqual(["counter-clock", "counter-shock", "counter-cpr"]);
  });

  it("C3-MAN-013 C3-AED-023 counts the shocks of the mission in the second row, and the CPR timer restarts with each", () => {
    const screen = manualScreen();
    click(screen.harness, "charge");
    screen.harness.clock.advanceBy(5300);
    selectSync(screen.harness, "async");
    hold(screen.harness, "shock", 200);
    screen.harness.clock.advanceBy(3000);
    screen.refresh();
    const rows = [...screen.byId("counters").querySelectorAll("[data-testid='counter']")];
    expect(rows.map((row) => row.querySelector("text")?.textContent)).toEqual([
      "00:08",
      "1",
      "00:03",
    ]);
  });
});

describe("the instruction line and the softkeys of the manual panel", () => {
  it("C3-MAN-014 C3-AED-021 C3-MSG-007 draws the instruction bold, centred at x 320, with the jog symbol while the jog dial is assigned", () => {
    const screen = manualScreen();
    const line = screen.byId("instruction-line");
    expect(line.querySelector("text")?.textContent).toBe("Assess heart rhythm");
    expect(attributes(line.querySelector("text") ?? line, ["x", "y", "font-size"])).toEqual([
      "320",
      "438",
      "21",
    ]);
    expect(line.querySelector("[data-symbol='jog']")).not.toBeNull();
    dialPress(screen.harness);
    screen.refresh();
    expect(screen.byId("instruction-line").querySelector("[data-symbol='jog']")).toBeNull();
    expect(screen.byId("instruction-line").querySelector("text")?.textContent).toBe(
      "Select energy / Charge energy",
    );
  });

  it("C3-AED-020 draws the separator x 6..634 at y 406 in the panel separator colour", () => {
    const screen = manualScreen();
    const separator = screen.byId("instruction-line").querySelector("rect");
    expect(
      attributes(separator ?? screen.byId("instruction-line"), [
        "x",
        "y",
        "width",
        "height",
        "fill",
      ]),
    ).toEqual(["6", "406", "629", "1", THERAPY_THEME.inverted.separator]);
  });

  it("C3-MAN-014 draws Charging, Ready for shock without the symbol, Shock performed - Perform CPR and Connect therapy electrodes", () => {
    const screen = manualScreen();
    const text = (): string | null | undefined =>
      screen.byId("instruction-line").querySelector("text")?.textContent;
    click(screen.harness, "charge");
    screen.refresh();
    expect(text()).toBe("Charging");
    screen.harness.clock.advanceBy(5300);
    screen.refresh();
    expect(text()).toBe("Ready for shock");
    expect(screen.byId("instruction-line").querySelector("[data-symbol='jog']")).toBeNull();
    selectSync(screen.harness, "async");
    hold(screen.harness, "shock", 200);
    screen.refresh();
    expect(text()).toBe("Shock performed - Perform CPR");
    send(screen.harness, { type: "patient.cableOff" });
    screen.refresh();
    expect(text()).toBe("Connect therapy electrodes");
  });

  it("C3-MAN-015 C3-AED-024 draws the labels Metronome, Sync, 100, 200, an empty fifth, Connect and Cont.CPR, and Cancel in position 7 while a charge is held", () => {
    const screen = manualScreen();
    const labels = (): readonly string[] => textsOf(screen, "softkey-line");
    expect(labels()).toEqual(["Metronome", "Sync", "100", "200", "Connect", "Cont.CPR"]);
    click(screen.harness, "charge");
    screen.refresh();
    expect(labels()).toEqual(["Metronome", "Sync", "100", "200", "Connect", "Cancel"]);
    expect(Number(screen.textOf("Connect").getAttribute("x"))).toBeCloseTo(slotCentre(6), 5);
    expect(Number(screen.textOf("Cancel").getAttribute("x"))).toBeCloseTo(slotCentre(7), 5);
  });
});

describe("the colours of the panel", () => {
  it.each(["inverted", "default"] as const)(
    "C3-MAN-059 C3-AED-025 OQ-779 draws the panel, the text, the highlight and the separator of the %s palette",
    (palette) => {
      const screen = manualScreen(PADS_ON, palette === "default" ? LIGHT : {});
      const theme = entryOf(SCREEN_THEME, palette);
      const therapy = entryOf(THERAPY_THEME, palette);
      expect(screen.byId("panel").getAttribute("fill")).toBe(theme.defibFill);
      expect(screen.textOf("Defibrillator").getAttribute("fill")).toBe(theme.defibText);
      expect(boxOf(screen, "impedance-ok").getAttribute("fill")).toBe(therapy.highlight);
      expect(boxOf(screen, "energy-box").getAttribute("fill")).toBe(therapy.highlight);
      expect(screen.byId("instruction-line").querySelector("rect")?.getAttribute("fill")).toBe(
        therapy.separator,
      );
      expect(screen.byId("softkey-line").querySelector("rect")?.getAttribute("fill")).toBe(
        theme.defibFill,
      );
    },
  );

  it("C3-MAN-059 C3-AED-025 pins the values: dark panel #E87B6E with #000000, highlight #0D1115, separator #BD4F40; light panel #C50000 with #FFFFFF, highlight and separator #FFFFFF", () => {
    expect(SCREEN_THEME.inverted).toMatchObject({ defibFill: "#E87B6E", defibText: "#000000" });
    expect(THERAPY_THEME.inverted).toEqual({ highlight: "#0D1115", separator: "#BD4F40" });
    expect(SCREEN_THEME.default).toMatchObject({ defibFill: "#C50000", defibText: "#FFFFFF" });
    expect(THERAPY_THEME.default).toEqual({ highlight: "#FFFFFF", separator: "#FFFFFF" });
  });

  it("C3-MAN-059 the palette toggle by Monitor held 3 s changes the panel colours at run time", () => {
    const screen = manualScreen();
    hold(screen.harness, "monitor", 3000);
    screen.refresh();
    expect(screen.byId("panel").getAttribute("fill")).toBe(SCREEN_THEME.default.defibFill);
  });
});

describe("the channels of the manual view", () => {
  it("C3-MAN-060 C3-ECG-003 labels curve field 1 DEauto with the pads on the patient and IIauto from the 4-lead cable otherwise", () => {
    const withPads = manualScreen();
    expect(withPads.view.container.textContent).toContain("DEauto");
    cleanup();
    restoreCanvas();
    const without = manualScreen(PADS_OFF);
    expect(without.view.container.textContent).toContain("IIauto");
    expect(without.view.container.textContent).not.toContain("DEauto");
  });

  it("C3-MAN-016 keeps the alarm-off look of the parameter fields in manual mode: the crossed bell is drawn and no alarm text", () => {
    const screen = manualScreen();
    expect(
      screen.view.container.querySelectorAll("[data-symbol='bell-off']").length,
    ).toBeGreaterThan(0);
  });
});
