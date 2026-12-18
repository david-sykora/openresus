import { fireEvent, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { monitoredPatient } from "./patient.test-support.js";
import {
  LANDSCAPE_HOST,
  PORTRAIT_HOST,
  cleanupScreens,
  renderScreen,
} from "./render.test-support.js";
import { SCREEN_THEME } from "./screen/theme.js";

import type { RecordedCanvas, RecordedStroke } from "./canvas.test-support.js";
import type { RenderedScreen } from "./render.test-support.js";

afterEach(cleanupScreens);

/** The three canvases in the order of the rows. */
interface Canvases {
  readonly ecg: RecordedCanvas;
  readonly spo2: RecordedCanvas;
  readonly co2: RecordedCanvas;
}

/** The canvases of a rendered screen; a test that has fewer than three fails here. */
function canvasesOf(screen: RenderedScreen): Canvases {
  const [ecg, spo2, co2] = screen.canvases;
  if (ecg === undefined || spo2 === undefined || co2 === undefined) {
    throw new Error(`The screen has ${String(screen.canvases.length)} canvases, not three`);
  }
  return { ecg, spo2, co2 };
}

/** The text of the element at a region. */
function textAt(screen: RenderedScreen, region: string): string {
  return screen.container.querySelector(`[data-region="${region}"]`)?.textContent ?? "(none)";
}

/** The band element of a trace. */
function band(screen: RenderedScreen, region: string): Element | null {
  return screen.container.querySelector(`[data-region="${region}"]`);
}

/** Moves the session clock and draws the frame at the new time. */
function runFor(screen: RenderedScreen, ms: number): void {
  screen.host.clock.advanceBy(ms);
  screen.frame();
}

/** The last stroke of a canvas. */
function lastStroke(canvas: RecordedCanvas): RecordedStroke {
  const stroke = canvas.context.strokes.at(-1);
  if (stroke === undefined) {
    throw new Error("Nothing was drawn");
  }
  return stroke;
}

/** The right-most x that a stroke reaches. */
function rightEdgeOf(stroke: RecordedStroke): number {
  return Math.max(...stroke.points.map((point) => point.x));
}

/** A screen with everything attached and one frame drawn at the start. */
function monitored(host = LANDSCAPE_HOST): RenderedScreen {
  const screen = renderScreen("en", host);
  screen.host.setPatient(monitoredPatient());
  screen.frame();
  return screen;
}

describe("MonitorG1 sweeps", () => {
  it("G1-ECG-005 G1-SPO-002 G1-CO2-002 G1-SCR-018 with every source available the three bands sweep a wave in the colour of the row, 2.75 px thick with round joins and no dash", () => {
    const screen = monitored();
    runFor(screen, 1000);
    const { ecg, spo2, co2 } = canvasesOf(screen);
    for (const [canvas, colour] of [
      [ecg, SCREEN_THEME.ecg],
      [spo2, SCREEN_THEME.spo2],
      [co2, SCREEN_THEME.co2],
    ] as const) {
      const stroke = lastStroke(canvas);
      expect(stroke.colour).toBe(colour);
      expect(stroke.lineWidth).toBe(2.75);
      expect(stroke.lineJoin).toBe("round");
      expect(stroke.dash).toEqual([]);
    }
    for (const region of ["ecg.trace", "spo2.trace", "co2.trace"]) {
      expect(band(screen, region)?.getAttribute("data-trace")).toBe("wave");
    }
  });

  it("G1-STG-005 G1-STG-006 after one second the write point is at 160 px in the ECG and the pleth and at 80 px in the capnogram of the landscape stage", () => {
    const screen = monitored();
    runFor(screen, 1000);
    const { ecg, spo2, co2 } = canvasesOf(screen);
    expect(rightEdgeOf(lastStroke(ecg))).toBeCloseTo(160, 0);
    expect(rightEdgeOf(lastStroke(spo2))).toBeCloseTo(160, 0);
    expect(rightEdgeOf(lastStroke(co2))).toBeCloseTo(80, 0);
    expect(ecg.canvas.width).toBe(638);
    expect(ecg.canvas.height).toBe(134);
  });

  it("G1-STG-005 G1-STG-006 after one second the write point is at 57.5 px in the ECG and the pleth and at 28.75 px in the capnogram of the portrait stage", () => {
    const screen = monitored(PORTRAIT_HOST);
    runFor(screen, 1000);
    const { ecg, spo2, co2 } = canvasesOf(screen);
    expect(rightEdgeOf(lastStroke(ecg))).toBeCloseTo(57.5, 0);
    expect(rightEdgeOf(lastStroke(spo2))).toBeCloseTo(57.5, 0);
    expect(rightEdgeOf(lastStroke(co2))).toBeCloseTo(28.75, 0);
    expect([ecg.canvas.width, ecg.canvas.height]).toEqual([228, 58]);
  });

  it("G1-ECG-009 G1-STG-005 the sweep speed does not depend on the viewport: a larger window of the same orientation draws the same x at the same time, only the backing store grows with the scale", () => {
    const small = monitored(LANDSCAPE_HOST);
    runFor(small, 1500);
    const large = monitored({ width: 1920, height: 1080 });
    runFor(large, 1500);
    const [smallEcg, largeEcg] = [canvasesOf(small).ecg, canvasesOf(large).ecg];
    expect(rightEdgeOf(lastStroke(largeEcg))).toBeCloseTo(rightEdgeOf(lastStroke(smallEcg)), 6);
    expect(rightEdgeOf(lastStroke(largeEcg))).toBeCloseTo(240, 0);
    expect(smallEcg.canvas.width).toBe(638);
    expect(largeEcg.canvas.width).toBe(957);
    const [smallCo2, largeCo2] = [canvasesOf(small).co2, canvasesOf(large).co2];
    expect(rightEdgeOf(lastStroke(largeCo2))).toBeCloseTo(rightEdgeOf(lastStroke(smallCo2)), 6);
  });

  it("G1-STG-004 G1-ECG-005 an orientation switch restarts every sweep at the left edge of its new band and the speed follows the new stage, never the window", () => {
    const screen = monitored();
    runFor(screen, 2000);
    const { ecg, spo2, co2 } = canvasesOf(screen);
    expect(rightEdgeOf(lastStroke(ecg))).toBeCloseTo(320, 0);
    screen.resize(PORTRAIT_HOST.width, PORTRAIT_HOST.height);
    screen.frame();
    expect([ecg.canvas.width, ecg.canvas.height]).toEqual([228, 58]);
    expect([spo2.canvas.width, spo2.canvas.height]).toEqual([228, 57]);
    expect([co2.canvas.width, co2.canvas.height]).toEqual([228, 57]);
    const drawnBefore = ecg.context.strokes.length;
    runFor(screen, 1000);
    const fresh = ecg.context.strokes.slice(drawnBefore);
    expect(fresh.length).toBeGreaterThan(0);
    expect(Math.max(...fresh.map(rightEdgeOf))).toBeCloseTo(57.5, 0);
    expect(rightEdgeOf(lastStroke(co2))).toBeCloseTo(28.75, 0);
    screen.resize(LANDSCAPE_HOST.width, LANDSCAPE_HOST.height);
    runFor(screen, 500);
    expect(rightEdgeOf(lastStroke(ecg))).toBeCloseTo(80, 0);
    expect([ecg.canvas.width, ecg.canvas.height]).toEqual([638, 134]);
  });

  it("G1-ECG-009 a change of the attachments applies to the trace and to the number together", () => {
    const screen = monitored();
    runFor(screen, 500);
    expect(textAt(screen, "ecg.number")).toBe("80");
    expect(band(screen, "ecg.trace")?.getAttribute("data-trace")).toBe("wave");
    screen.host.setPatient(monitoredPatient({ attachments: { pads: false } }));
    expect(textAt(screen, "ecg.number")).toBe("–");
    expect(band(screen, "ecg.trace")?.getAttribute("data-trace")).toBe("dashed");
    screen.frame();
    expect(lastStroke(canvasesOf(screen).ecg).dash).toEqual([13, 13]);
  });
});

describe("MonitorG1 missing sources", () => {
  it("G1-PLT-002 before the first snapshot the three bands are dashed baselines in the colour of the row and every number is the en dash", () => {
    const screen = renderScreen("en");
    screen.frame();
    const { ecg, spo2, co2 } = canvasesOf(screen);
    for (const [canvas, colour] of [
      [ecg, SCREEN_THEME.ecg],
      [spo2, SCREEN_THEME.spo2],
      [co2, SCREEN_THEME.co2],
    ] as const) {
      const stroke = lastStroke(canvas);
      expect(stroke.dash).toEqual([13, 13]);
      expect(stroke.colour).toBe(colour);
      expect(stroke.lineWidth).toBe(2.75);
      expect(new Set(stroke.points.map((point) => point.y)).size).toBe(1);
    }
    for (const region of ["ecg.trace", "spo2.trace", "co2.trace"]) {
      expect(band(screen, region)?.getAttribute("data-trace")).toBe("dashed");
    }
    expect(textAt(screen, "ecg.number")).toBe("–");
  });

  it("G1-ECG-006 the dashed baseline of the ECG is at 60 % of the band height, the others at their rest line (OQ-2604)", () => {
    const screen = renderScreen("en");
    screen.frame();
    const { ecg, spo2, co2 } = canvasesOf(screen);
    expect(lastStroke(ecg).points[0]?.y).toBeCloseTo(0.6 * 134, 6);
    expect(lastStroke(spo2).points[0]?.y).toBeCloseTo(0.82 * 106, 6);
    expect(lastStroke(co2).points[0]?.y).toBeCloseTo(0.88 * 107, 6);
    expect(lastStroke(ecg).points.map((point) => point.x)).toEqual([0, 638]);
  });

  it("G1-ECG-002 G1-ECG-006 G1-ECG-007 the chosen source is missing: II without the ECG cable draws the dashed baseline and HR reads the en dash, the buttons keep their look and stay enabled", () => {
    const screen = renderScreen("en");
    screen.host.setPatient(
      monitoredPatient({ attachments: { ecgLeads: { set: "none", off: [] } } }),
    );
    screen.frame();
    expect(textAt(screen, "ecg.number")).toBe("80");
    const view = within(screen.container);
    fireEvent.click(view.getByRole("button", { name: "II" }));
    expect(view.getByRole("button", { name: "II" }).getAttribute("aria-pressed")).toBe("true");
    expect(view.getByRole("button", { name: "Pads" }).getAttribute("aria-pressed")).toBe("false");
    expect(textAt(screen, "ecg.number")).toBe("–");
    expect(band(screen, "ecg.trace")?.getAttribute("data-trace")).toBe("dashed");
    screen.frame();
    expect(lastStroke(canvasesOf(screen).ecg).dash).toEqual([13, 13]);
    for (const name of ["Pads", "II"]) {
      expect(view.getByRole("button", { name }).hasAttribute("disabled")).toBe(false);
    }
    fireEvent.click(view.getByRole("button", { name: "Pads" }));
    expect(view.getByRole("button", { name: "Pads" }).getAttribute("aria-pressed")).toBe("true");
    expect(textAt(screen, "ecg.number")).toBe("80");
    expect(band(screen, "ecg.trace")?.getAttribute("data-trace")).toBe("wave");
  });

  it("G1-ECG-003 G1-ECG-006 II needs RA and LL: with the electrode LL off the II trace is a dashed baseline while Pads draws", () => {
    const screen = renderScreen("en");
    screen.host.setPatient(
      monitoredPatient({ attachments: { ecgLeads: { set: "limb3", off: ["LL"] } } }),
    );
    expect(band(screen, "ecg.trace")?.getAttribute("data-trace")).toBe("wave");
    fireEvent.click(within(screen.container).getByRole("button", { name: "II" }));
    expect(band(screen, "ecg.trace")?.getAttribute("data-trace")).toBe("dashed");
    expect(textAt(screen, "ecg.number")).toBe("–");
    screen.host.setPatient(
      monitoredPatient({ attachments: { ecgLeads: { set: "limb3", off: ["LA", "RL"] } } }),
    );
    expect(band(screen, "ecg.trace")?.getAttribute("data-trace")).toBe("wave");
    expect(textAt(screen, "ecg.number")).toBe("80");
  });

  it("G1-SPO-001 G1-SPO-003 G1-SPO-004 the probe off, or the probe on without a pulse: a dashed baseline, SpO2 and PR read the en dash while the ECG goes on", () => {
    const screen = renderScreen("en");
    screen.host.setPatient(monitoredPatient({ attachments: { spo2Probe: false } }));
    expect(band(screen, "spo2.trace")?.getAttribute("data-trace")).toBe("dashed");
    expect(textAt(screen, "spo2.number")).toBe("–");
    expect(textAt(screen, "spo2.pulse")).toBe("PR – /min");
    expect(textAt(screen, "ecg.number")).toBe("80");
    screen.host.setPatient(monitoredPatient({ flags: { pulsePresent: false } }));
    expect(band(screen, "spo2.trace")?.getAttribute("data-trace")).toBe("dashed");
    expect(textAt(screen, "spo2.number")).toBe("–");
    expect(textAt(screen, "spo2.pulse")).toBe("PR – /min");
    screen.host.setPatient(monitoredPatient({ vitals: { spo2: null } }));
    expect(band(screen, "spo2.trace")?.getAttribute("data-trace")).toBe("dashed");
    screen.host.setPatient(monitoredPatient());
    expect(band(screen, "spo2.trace")?.getAttribute("data-trace")).toBe("wave");
    expect(textAt(screen, "spo2.number")).toBe("98");
    expect(textAt(screen, "spo2.pulse")).toBe("PR 80 /min");
  });

  it("G1-CO2-001 G1-CO2-003 G1-CO2-004 the sampling line off: a dashed baseline, EtCO2 and Resp read the en dash", () => {
    const screen = renderScreen("en");
    screen.host.setPatient(monitoredPatient({ attachments: { co2Line: false } }));
    screen.frame();
    expect(band(screen, "co2.trace")?.getAttribute("data-trace")).toBe("dashed");
    expect(lastStroke(canvasesOf(screen).co2).dash).toEqual([13, 13]);
    expect(textAt(screen, "co2.number")).toBe("–");
    expect(textAt(screen, "co2.resp")).toBe("RR – /min");
    expect(textAt(screen, "spo2.number")).toBe("98");
    screen.host.setPatient(monitoredPatient());
    expect(band(screen, "co2.trace")?.getAttribute("data-trace")).toBe("wave");
    expect(textAt(screen, "co2.number")).toBe("38");
    expect(textAt(screen, "co2.resp")).toBe("RR 16 /min");
  });

  it("G1-ECG-010 there is no alarm: a number has the same look whatever its value", () => {
    const screen = monitored();
    const classOf = (): string | null =>
      screen.container.querySelector('[data-region="ecg.number"]')?.getAttribute("class") ?? null;
    const normal = classOf();
    for (const hr of [0, 30, 300]) {
      screen.host.setPatient(monitoredPatient({ vitals: { hr } }));
      expect(textAt(screen, "ecg.number")).toBe(String(hr));
      expect(classOf()).toBe(normal);
    }
    screen.host.setPatient(monitoredPatient({ vitals: { spo2: 60, etco2: 80 } }));
    expect(screen.container.querySelector("[aria-live]")).toBeNull();
    expect(screen.host.audio.calls).toEqual([]);
  });
});
