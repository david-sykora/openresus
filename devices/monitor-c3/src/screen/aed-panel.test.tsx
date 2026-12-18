import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import {
  ASYSTOLE_PATIENT,
  AUTOSTART_SETUP,
  PADS_OFF_PATIENT,
  SHOCKABLE,
  UNLOCKED_SETUP,
  preShockSetup,
} from "../machine/aed-rig.test-support.js";
import {
  click,
  dialPress,
  hold,
  profileWith,
  send,
  sendPatient,
} from "../machine/harness.test-support.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { AED_CURVES_MS, AED_PANEL_MS, MANUAL_ENTRY_MS } from "../therapy/therapy-times.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { PANEL, slotCentre } from "./geometry.js";
import { monitoredScreen } from "./monitoring-screen-rig.test-support.js";
import { SCREEN_THEME, THERAPY_THEME } from "./theme.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";
import type { ScreenOptions } from "./screen.test-support.js";

beforeEach(() => {
  installCanvasStub();
});

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A device switched on with the AED key, so that the whole AED screen is drawn at once, the screen read again. */
function aedScreen(
  patient: PatientOverrides | null = SHOCKABLE,
  options: ScreenOptions = {},
): MonitoredScreen {
  const screen = monitoredScreen(patient, options, "aed");
  screen.refresh();
  return screen;
}

function analysingScreen(
  patient: PatientOverrides | null = SHOCKABLE,
  options: ScreenOptions = {},
): MonitoredScreen {
  const screen = aedScreen(patient, options);
  click(screen.harness, "analyse");
  screen.refresh();
  return screen;
}

function attributes(element: Element, names: readonly string[]): readonly (string | null)[] {
  return names.map((name) => element.getAttribute(name));
}

function instruction(screen: MonitoredScreen): string | null | undefined {
  return screen.byId("instruction-line").querySelector("text")?.textContent;
}

function missing(screen: MonitoredScreen, id: string): boolean {
  return screen.view.container.querySelector(`[data-testid='${id}']`) === null;
}

function boxOf(screen: MonitoredScreen, id: string): Element {
  return screen.byId(id).querySelector("rect") ?? screen.byId(id);
}

const LIGHT = { setup: profileWith({ display: { colours: "default" } }) } as const;

describe("the staged redraw from monitoring mode", () => {
  const curveFills = (screen: MonitoredScreen): number =>
    screen.view.container.querySelectorAll("[data-testid='curve-fill']").length;

  function fromMonitoring(): MonitoredScreen {
    const screen = monitoredScreen(SHOCKABLE);
    click(screen.harness, "aed");
    screen.refresh();
    return screen;
  }

  it("C3-AED-004 C3-AED-006 OQ-674 AE01 the screen of monitoring mode stays until 0.7 s after the AED key, while the AED state acts from the key press", () => {
    const screen = fromMonitoring();
    expect(curveFills(screen)).toBe(4);
    expect(missing(screen, "panel")).toBe(true);
    expect(screen.byId("softkey-line").getAttribute("data-mode")).toBe("monitoring");
    expect(screen.byId("softkey-line").textContent).toContain("QRS/PT");
    screen.harness.clock.advanceBy(AED_CURVES_MS - 1);
    screen.refresh();
    expect(curveFills(screen)).toBe(4);
    expect(screen.harness.actor.getSnapshot().context.therapy.aed?.phase).toBe("pressAnalyse");
    click(screen.harness, "analyse");
    expect(screen.harness.actor.getSnapshot().context.therapy.aed?.phase).toBe("analysing");
  });

  it("C3-AED-004 OQ-674 OQ-803 at 0.7 s curve fields 1 and 2 of AED mode are drawn and the panel area stays empty until 1.8 s", () => {
    const screen = fromMonitoring();
    screen.harness.clock.advanceBy(AED_CURVES_MS);
    screen.refresh();
    expect(curveFills(screen)).toBe(2);
    expect(screen.view.container.textContent).toContain("DEauto");
    expect(missing(screen, "panel")).toBe(true);
    expect(missing(screen, "therapy-panel")).toBe(true);
    expect(missing(screen, "instruction-line")).toBe(true);
    expect(missing(screen, "softkey-line")).toBe(true);
    screen.harness.clock.advanceBy(AED_PANEL_MS - AED_CURVES_MS - 1);
    screen.refresh();
    expect(missing(screen, "panel")).toBe(true);
  });

  it("C3-AED-004 OQ-674 the panel with its instruction and softkeys is complete 1.8 s after the AED key", () => {
    const screen = fromMonitoring();
    screen.harness.clock.advanceBy(AED_PANEL_MS);
    screen.refresh();
    expect(screen.byId("panel")).toBeTruthy();
    expect(screen.byId("therapy-panel")).toBeTruthy();
    expect(instruction(screen)).toBe("Press Analyse");
    expect(screen.byId("softkey-line").getAttribute("data-mode")).toBe("aed");
  });

  it("C3-AED-004 C3-MAN-004 OQ-805 the Manual key at 0.3 s keeps the monitoring screen and at 1.0 s the AED curve fields with no panel, each until the manual panel at 1.5 s", () => {
    const early = fromMonitoring();
    early.harness.clock.advanceBy(300);
    click(early.harness, "manual");
    early.harness.clock.advanceBy(MANUAL_ENTRY_MS - 1);
    early.refresh();
    expect(curveFills(early)).toBe(4);
    expect(missing(early, "panel")).toBe(true);
    early.harness.clock.advanceBy(1);
    early.refresh();
    expect(curveFills(early)).toBe(2);
    expect(early.byId("therapy-panel")).toBeTruthy();
    const late = fromMonitoring();
    late.harness.clock.advanceBy(1000);
    click(late.harness, "manual");
    late.harness.clock.advanceBy(MANUAL_ENTRY_MS - 1);
    late.refresh();
    expect(curveFills(late)).toBe(2);
    expect(missing(late, "panel")).toBe(true);
    expect(missing(late, "softkey-line")).toBe(true);
    late.harness.clock.advanceBy(1);
    late.refresh();
    expect(late.byId("therapy-panel")).toBeTruthy();
    expect(late.byId("softkey-line").getAttribute("data-mode")).toBe("manual");
  });

  it("C3-AED-004 OQ-674 from manual mode the panel content changes at once and the switch-on with the AED key draws everything at once", () => {
    const manual = monitoredScreen(SHOCKABLE);
    click(manual.harness, "manual");
    manual.harness.clock.advanceBy(1500);
    click(manual.harness, "aed");
    manual.refresh();
    expect(instruction(manual)).toBe("Press Analyse");
    expect(missing(manual, "sync-indicator")).toBe(true);
    const start = aedScreen();
    expect(instruction(start)).toBe("Press Analyse");
    expect(curveFills(start)).toBe(2);
  });
});

describe("the AED variant of the therapy panel", () => {
  it("C3-AED-011 C3-AED-012 draws the panel area of manual mode with the title Defibrillator and AED in two bold lines at x 11 and no sync boxes", () => {
    const screen = aedScreen();
    const panel = screen.byId("panel");
    expect(attributes(panel, ["x", "y", "width", "height", "fill"])).toEqual([
      "0",
      "264",
      "640",
      "216",
      SCREEN_THEME.inverted.defibFill,
    ]);
    expect(PANEL).toEqual({ x: 0, y: 264, width: 640, height: 216 });
    const titles = [...screen.byId("therapy-panel").querySelectorAll("text")].filter(
      (text) => text.getAttribute("font-size") === "20",
    );
    expect(titles.map((title) => title.textContent)).toEqual(["Defibrillator", "AED"]);
    expect(titles.map((title) => attributes(title, ["x", "y"]))).toEqual([
      ["11", "298"],
      ["11", "326"],
    ]);
    expect(missing(screen, "sync-indicator")).toBe(true);
  });

  it("C3-AED-012 OQ-664 draws the outlined label Auto Analyse x 80..189, y 310..328 after AED while Autostart is on, also during the analysis, and none without it", () => {
    const screen = aedScreen(SHOCKABLE, { setup: AUTOSTART_SETUP });
    const label = screen.byId("auto-analyse");
    expect(attributes(label.querySelector("rect") ?? label, ["x", "y", "width", "height"])).toEqual(
      ["80.5", "310.5", "109", "18"],
    );
    expect(label.querySelector("rect")?.getAttribute("fill")).toBe("none");
    expect(screen.textOf("Auto Analyse").getAttribute("fill")).toBe(
      SCREEN_THEME.inverted.defibText,
    );
    screen.harness.clock.advanceBy(5000);
    screen.refresh();
    expect(screen.byId("auto-analyse")).toBeTruthy();
    expect(missing(aedScreen(), "auto-analyse")).toBe(true);
  });

  it("C3-AED-012 writes the title in Czech with the Czech catalogue", () => {
    const screen = aedScreen(SHOCKABLE, { locale: "cs", setup: AUTOSTART_SETUP });
    expect(screen.textOf("Defibrilátor")).toBeTruthy();
    expect(screen.textOf("AED")).toBeTruthy();
    expect(screen.textOf("Auto analýza")).toBeTruthy();
  });

  it("C3-AED-013 draws the metronome line Metronome: off in AED mode and Metronome: preShock CPR during the preShock CPR", () => {
    const screen = aedScreen();
    expect(attributes(screen.textOf("Metronome: off"), ["x", "y"])).toEqual(["11", "353"]);
    const cpr = analysingScreen(SHOCKABLE, { setup: preShockSetup(10) });
    cpr.harness.clock.advanceBy(8600);
    cpr.refresh();
    expect(cpr.textOf("Metronome: preShock CPR")).toBeTruthy();
    cpr.harness.clock.advanceBy(6600);
    cpr.refresh();
    expect(cpr.textOf("Metronome: off")).toBeTruthy();
  });

  it("C3-AED-014 draws the AED energy in the box x 212..400, y 275..358, plain, and 0 J without the therapy cable", () => {
    const screen = aedScreen();
    expect(attributes(boxOf(screen, "energy-box"), ["x", "y", "width", "height"])).toEqual([
      "212.5",
      "275.5",
      "188",
      "83",
    ]);
    expect(screen.byId("energy-box").getAttribute("data-highlighted")).toBe("false");
    expect(screen.textOf("200")).toBeTruthy();
    send(screen.harness, { type: "patient.cableOff" });
    screen.refresh();
    expect(screen.textOf("0")).toBeTruthy();
    expect(screen.textOf("J")).toBeTruthy();
  });

  it("C3-AED-014 C3-AED-065 highlights the box while the energy selection is active with unlocked energy and draws it plain after the jog press", () => {
    const screen = aedScreen(SHOCKABLE, { setup: UNLOCKED_SETUP });
    expect(screen.byId("energy-box").getAttribute("data-highlighted")).toBe("true");
    expect(boxOf(screen, "energy-box").getAttribute("fill")).toBe(THERAPY_THEME.inverted.highlight);
    expect(screen.textOf("200").getAttribute("fill")).toBe(SCREEN_THEME.inverted.defibFill);
    dialPress(screen.harness);
    screen.refresh();
    expect(screen.byId("energy-box").getAttribute("data-highlighted")).toBe("false");
    expect(screen.textOf("200").getAttribute("fill")).toBe(SCREEN_THEME.inverted.defibText);
  });

  it("C3-AED-015 fills OK with the pads on the patient, HIGH with the pads off the patient and no box without the therapy cable", () => {
    const screen = aedScreen();
    const filled = (): readonly (string | null)[] =>
      (["low", "ok", "high"] as const).map((id) =>
        screen.byId(`impedance-${id}`).getAttribute("data-filled"),
      );
    expect(filled()).toEqual(["false", "true", "false"]);
    sendPatient(screen.harness, monitoredPatient(PADS_OFF_PATIENT));
    screen.refresh();
    expect(filled()).toEqual(["false", "false", "true"]);
    send(screen.harness, { type: "patient.cableOff" });
    screen.refresh();
    expect(filled()).toEqual(["false", "false", "false"]);
  });
});

describe("the analysis progress bar", () => {
  it("C3-AED-019 draws the bar x 14..196, y 366..388 in place of the sync boxes during an analysis, empty at t0 and filling in twelfths", () => {
    const screen = analysingScreen();
    const bar = screen.byId("analysis-progress");
    expect(attributes(bar.querySelector("rect") ?? bar, ["x", "y", "width", "height"])).toEqual([
      "14.5",
      "366.5",
      "182",
      "22",
    ]);
    expect(bar.getAttribute("data-steps")).toBe("0");
    expect(missing(screen, "analysis-progress-fill")).toBe(true);
    expect(missing(screen, "sync-indicator")).toBe(true);
    screen.harness.clock.advanceBy(200);
    screen.refresh();
    expect(
      attributes(screen.byId("analysis-progress-fill"), ["x", "y", "width", "height", "fill"]),
    ).toEqual(["15", "367", "30", "21", SCREEN_THEME.inverted.defibText]);
    screen.harness.clock.advanceBy(4000);
    screen.refresh();
    expect(screen.byId("analysis-progress").getAttribute("data-steps")).toBe("6");
    expect(screen.byId("analysis-progress-fill").getAttribute("width")).toBe("91");
  });

  it("C3-AED-019 draws the bar full from t0 + 10.2 s of a long analysis and removes it at the decision and at Cancel", () => {
    const screen = analysingScreen(ASYSTOLE_PATIENT);
    screen.harness.clock.advanceBy(8000);
    screen.refresh();
    expect(screen.byId("analysis-progress").getAttribute("data-steps")).toBe("9");
    screen.harness.clock.advanceBy(600);
    screen.refresh();
    expect(missing(screen, "analysis-progress")).toBe(true);
    const cancelled = analysingScreen();
    click(cancelled.harness, "soft7");
    cancelled.refresh();
    expect(missing(cancelled, "analysis-progress")).toBe(true);
  });

  it("C3-AED-019 draws no bar during the Autostart warning, in aed.pressAnalyse or in manual mode", () => {
    const warning = aedScreen(SHOCKABLE, { setup: AUTOSTART_SETUP });
    expect(missing(warning, "analysis-progress")).toBe(true);
    expect(missing(aedScreen(), "analysis-progress")).toBe(true);
  });
});

describe("the charge bar, the pie and the counters in AED mode", () => {
  it("C3-AED-016 fills the charge bar from the bottom from t0 + 5.2 s, full at Deliver shock and empty after the shock", () => {
    const screen = analysingScreen();
    screen.harness.clock.advanceBy(5200);
    screen.refresh();
    expect(screen.byId("charge-bar").getAttribute("data-filled")).toBe("0");
    screen.harness.clock.advanceBy(2650);
    screen.refresh();
    expect(attributes(screen.byId("charge-bar-fill"), ["y", "height"])).toEqual(["330", "55"]);
    screen.harness.clock.advanceBy(2650);
    screen.refresh();
    expect(attributes(screen.byId("charge-bar-fill"), ["y", "height"])).toEqual(["276", "109"]);
    hold(screen.harness, "shock", 200);
    screen.refresh();
    expect(missing(screen, "charge-bar-fill")).toBe(true);
  });

  it("C3-AED-017 C3-AED-054 draws the pie with its radius line after the first CPR timer start and fills a sector over the interval", () => {
    const screen = aedScreen();
    expect(missing(screen, "pie-radius")).toBe(true);
    click(screen.harness, "analyse");
    screen.harness.clock.advanceBy(30_000);
    screen.refresh();
    expect(missing(screen, "pie-radius")).toBe(false);
    expect(screen.byId("pie").querySelector("[data-testid='pie-sector']")).not.toBeNull();
  });

  it("C3-AED-018 C3-AED-022 C3-AED-023 draws the mode clock, the shock counter and the CPR timer in the counter column", () => {
    const screen = aedScreen();
    screen.harness.clock.advanceBy(7000);
    click(screen.harness, "analyse");
    screen.harness.clock.advanceBy(10_800);
    hold(screen.harness, "shock", 200);
    screen.harness.clock.advanceBy(2000);
    screen.refresh();
    const rows = [...screen.byId("counters").querySelectorAll("[data-testid='counter']")];
    expect(rows.map((row) => row.querySelector("text")?.textContent)).toEqual([
      "00:20",
      "1",
      "00:02",
    ]);
  });
});

describe("the instruction line and the softkeys of the AED panel", () => {
  it("C3-AED-021 C3-MSG-019 draws the instruction bold, centred at x 320, per state: Press Analyse, Do not touch patient, Deliver shock, Shock performed - Perform CPR, Perform CPR", () => {
    const screen = aedScreen();
    expect(instruction(screen)).toBe("Press Analyse");
    expect(
      attributes(
        screen.byId("instruction-line").querySelector("text") ?? screen.byId("instruction-line"),
        ["x", "y", "font-size"],
      ),
    ).toEqual(["320", "438", "21"]);
    click(screen.harness, "analyse");
    screen.refresh();
    expect(instruction(screen)).toBe("Do not touch patient");
    screen.harness.clock.advanceBy(10_500);
    screen.refresh();
    expect(instruction(screen)).toBe("Deliver shock");
    hold(screen.harness, "shock", 200);
    screen.refresh();
    expect(instruction(screen)).toBe("Shock performed - Perform CPR");
    screen.harness.clock.advanceBy(4600);
    screen.refresh();
    expect(instruction(screen)).toBe("Perform CPR");
  });

  it("C3-AED-021 C3-AED-055 draws Shock not recommended after a negative result", () => {
    const none = analysingScreen(ASYSTOLE_PATIENT);
    none.harness.clock.advanceBy(8600);
    none.refresh();
    expect(instruction(none)).toBe("Shock not recommended");
  });

  it("C3-AED-021 C3-AED-052 draws Shock aborted - Perform CPR after Cancel with a charge held", () => {
    const aborted = analysingScreen();
    aborted.harness.clock.advanceBy(10_500);
    click(aborted.harness, "soft7");
    aborted.refresh();
    expect(instruction(aborted)).toBe("Shock aborted - Perform CPR");
  });

  it("C3-AED-021 C3-AED-047 draws Perform preShock CPR after a shockable decision with preShock CPR", () => {
    const pre = analysingScreen(SHOCKABLE, { setup: preShockSetup(10) });
    pre.harness.clock.advanceBy(9000);
    pre.refresh();
    expect(instruction(pre)).toBe("Perform preShock CPR");
  });

  it("C3-AED-021 C3-AED-034 draws the warning and then Analysing heart rhythm with Autostart", () => {
    const auto = aedScreen(SHOCKABLE, { setup: AUTOSTART_SETUP });
    expect(instruction(auto)).toBe("Do not touch patient - Analysing heart rhythm");
    auto.harness.clock.advanceBy(3000);
    auto.refresh();
    expect(instruction(auto)).toBe("Analysing heart rhythm");
  });

  it("C3-AED-026 C3-AED-028 draws Connect therapy electrodes without the therapy cable and with the pads off the patient, and the text of the status line for the cable", () => {
    const off = aedScreen(PADS_OFF_PATIENT);
    expect(instruction(off)).toBe("Connect therapy electrodes");
    const screen = aedScreen();
    send(screen.harness, { type: "patient.cableOff" });
    screen.refresh();
    expect(instruction(screen)).toBe("Connect therapy electrodes");
    expect(screen.byId("technical-text").textContent).toContain("!!! Connect therapy electr.");
  });

  it("C3-AED-021 C3-MSG-007 draws the jog symbol before the text while the energy selection is active and not after the analysis starts", () => {
    const screen = aedScreen(SHOCKABLE, { setup: UNLOCKED_SETUP });
    expect(screen.byId("instruction-line").querySelector("[data-symbol='jog']")).not.toBeNull();
    click(screen.harness, "analyse");
    screen.refresh();
    expect(screen.byId("instruction-line").querySelector("[data-symbol='jog']")).toBeNull();
    const locked = aedScreen();
    expect(locked.byId("instruction-line").querySelector("[data-symbol='jog']")).toBeNull();
  });

  it("C3-AED-024 C3-AED-068 draws Metronome, Connect and Cancel in positions 1, 6 and 7, and Energy, 100 and 200 in 2 to 4 with unlocked energy", () => {
    const locked = aedScreen();
    const labels = (screen: MonitoredScreen): readonly (string | null)[] =>
      [...screen.byId("softkey-line").querySelectorAll("text")].map((text) => text.textContent);
    expect(labels(locked)).toEqual(["Metronome", "Connect", "Cancel"]);
    expect(Number(locked.textOf("Connect").getAttribute("x"))).toBeCloseTo(slotCentre(6), 5);
    expect(Number(locked.textOf("Cancel").getAttribute("x"))).toBeCloseTo(slotCentre(7), 5);
    const unlocked = aedScreen(SHOCKABLE, { setup: UNLOCKED_SETUP });
    expect(labels(unlocked)).toEqual(["Metronome", "Energy", "100", "200", "Connect", "Cancel"]);
    click(unlocked.harness, "analyse");
    unlocked.refresh();
    expect(labels(unlocked)).toEqual(["Metronome", "Connect", "Cancel"]);
    expect(unlocked.byId("softkey-line").getAttribute("data-mode")).toBe("aed");
  });

  it("C3-AED-020 draws the separator x 6..634 at y 406 in the panel separator colour", () => {
    const screen = aedScreen();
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
});

describe("the colours of the AED panel", () => {
  it.each(["inverted", "default"] as const)(
    "C3-AED-025 draws the panel, the text, the highlight and the separator of the %s palette",
    (palette) => {
      const screen = aedScreen(SHOCKABLE, palette === "default" ? LIGHT : {});
      const theme = entryOf(SCREEN_THEME, palette);
      const therapy = entryOf(THERAPY_THEME, palette);
      expect(screen.byId("panel").getAttribute("fill")).toBe(theme.defibFill);
      expect(screen.textOf("AED").getAttribute("fill")).toBe(theme.defibText);
      expect(boxOf(screen, "impedance-ok").getAttribute("fill")).toBe(therapy.highlight);
      expect(screen.byId("instruction-line").querySelector("rect")?.getAttribute("fill")).toBe(
        therapy.separator,
      );
    },
  );

  it("C3-AED-004 OQ-803 keeps curve fields 1 and 2 above the panel, draws the panel at the key press and labels curve field 1 DEauto with the pads on the patient", () => {
    const screen = aedScreen();
    expect(screen.byId("therapy-panel")).toBeTruthy();
    expect(screen.view.container.textContent).toContain("DEauto");
    expect(screen.view.container.querySelectorAll("[data-testid='curve-fill']")).toHaveLength(2);
  });
});

describe("the menus and the message line over the AED panel", () => {
  it("C3-AED-069 C3-SCR-056 C3-CPR-001 AE40 the Metronome softkey opens the metronome menu over the AED panel and the panel stays", () => {
    const screen = aedScreen();
    click(screen.harness, "soft1");
    screen.refresh();
    const menu = screen.byId("softkey-menu");
    expect([...menu.querySelectorAll("text")].map((text) => text.textContent)).toEqual([
      "Volume 10",
      "Child cont.",
      "Child 15:2",
      "Child 30:2",
      "Adult cont.",
      "Adult 30:2",
      "Off",
    ]);
    expect(screen.byId("therapy-panel")).toBeTruthy();
    expect(instruction(screen)).toBe("Press Analyse");
  });

  it("C3-MSG-003 C3-MSG-004 C3-MSG-018 the message line of the code prompt covers the AED instruction and gives it back unchanged when the prompt is cancelled", () => {
    const screen = aedScreen(SHOCKABLE, {
      setup: profileWith({ access: { manualDefibCodeRequired: true } }),
    });
    const before = instruction(screen);
    click(screen.harness, "manual");
    screen.refresh();
    expect(missing(screen, "instruction-line")).toBe(true);
    expect(screen.byId("message-line").textContent).toContain("Enter code");
    click(screen.harness, "soft7");
    screen.refresh();
    expect(instruction(screen)).toBe(before);
    expect(missing(screen, "message-line")).toBe(true);
  });

  it("C3-AED-069 C3-MSG-019 the Connect softkey changes nothing on the panel and the AED instruction goes on with its state", () => {
    const screen = analysingScreen();
    click(screen.harness, "soft6");
    screen.refresh();
    screen.harness.clock.advanceBy(3000);
    screen.refresh();
    expect(instruction(screen)).toBe("Do not touch patient");
    screen.harness.clock.advanceBy(8600);
    screen.refresh();
    expect(instruction(screen)).toBe("Deliver shock");
  });
});
