import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { resampleSignal } from "@openresus/device-sdk/twelve-lead";

import { ECG12_PATIENT } from "../machine/ecg12-rig.test-support.js";
import { click, profileWith, snapshotOf, sendPatient } from "../machine/harness.test-support.js";
import { ecg12DisplayOf } from "../machine/index.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { must, rectView, textsIn } from "./ecg12/ecg12-dom.test-support.js";
import { ECG12_LEAD_II_CELL } from "./ecg12/ecg12-layout.js";
import {
  advanceScreen,
  analysingEcg12,
  ecg12Screen,
  dialogEcg12,
  openEcg12,
  readyEcg12,
} from "./ecg12/ecg12-screen-rig.test-support.js";
import { liveCanvases } from "./monitoring-screen-rig.test-support.js";
import { runningScreen } from "./pacer-screen-rig.test-support.js";
import { markupOf } from "./screen.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { FrozenWindow } from "../twelve-lead/index.js";
import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const DARK = SCREEN_THEME.inverted;

function all(screen: MonitoredScreen, id: string): readonly Element[] {
  return [...screen.view.container.querySelectorAll(`[data-testid="${id}"]`)];
}

/** The status/alarm line and the five parameter fields as markup. */
function rowsMarkup(screen: MonitoredScreen): string {
  return [...all(screen, "status-line"), ...all(screen, "parameter-field")].map(markupOf).join("");
}

/** The points of every polyline of the frozen grid, by lead. */
function frozenPoints(screen: MonitoredScreen): readonly (readonly string[])[] {
  return all(screen, "ecg12-trace").map((trace) =>
    [...trace.querySelectorAll("polyline")].map((line) => line.getAttribute("points") ?? ""),
  );
}

/** The time of day of the status/alarm line. */
function clockText(screen: MonitoredScreen): string | undefined {
  return screen
    .texts()
    .map((text) => text.textContent)
    .find((content) => /^\d\d:\d\d:\d\d$/u.test(content));
}

/** The window `Start` saved. */
function savedWindow(screen: MonitoredScreen): FrozenWindow {
  return must(screen.ecg12Window());
}

/** The samples of a lead of the saved window, as the record keeps them (2 500 samples at 250 Hz). */
function recordSamples(screen: MonitoredScreen, lead: number): Float32Array {
  const window = savedWindow(screen);
  const drawn = resampleSignal(window.signal, {
    t0Ms: window.windowStartMs,
    count: 2500,
    sampleRateHz: 250,
  });
  return drawn.leads.at(lead)?.samples ?? new Float32Array(0);
}

/** The first point of a `points` text. */
function firstPoint(points: string): readonly [number, number] {
  const [x = Number.NaN, y = Number.NaN] = (points.split(" ").at(0) ?? "").split(",").map(Number);
  return [x, y];
}

/** The y of every point of a `points` text. */
function ys(points: string): readonly number[] {
  return points.split(" ").map((pair) => Number(pair.split(",").at(1)));
}

describe("the screen while the diagnostic ECG is open", () => {
  it("C3-L12-008 keeps the status/alarm line and the parameter row of the monitoring view as they are", () => {
    const screen = ecg12Screen();
    const before = rowsMarkup(screen);
    expect(all(screen, "parameter-field")).toHaveLength(5);
    openEcg12(screen);
    expect(rowsMarkup(screen)).toBe(before);
    const grid = [...screen.byId("ecg12-grid").querySelectorAll("rect")].map(rectView);
    expect(grid.slice(0, 4).every((rect) => rect.y === 25 && rect.height === 46)).toBe(true);
    expect(grid.at(6)).toMatchObject({ y: 71, height: 2 });
  });

  it("C3-L12-008 keeps updating the status/alarm line and the values of the parameter row while the 12-lead ECG is open: SpO2 appears and the oximeter text goes", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    const status = (): string =>
      all(screen, "status-line")
        .map((line) => line.textContent)
        .join("|");
    expect(all(screen, "parameter-field").at(1)?.textContent).not.toContain("97");
    expect(status()).toContain("Oxi: Calibrating");
    advanceScreen(screen, 12_000);
    expect(all(screen, "parameter-field").at(1)?.textContent).toContain("97");
    expect(status()).not.toContain("Oxi: Calibrating");
    expect(clockText(screen)).toMatch(/^\d\d:\d\d:\d\d$/u);
  });

  it("C3-L12-008 replaces the curve fields, the message line and the softkey line with the grid y 73..405 and the band y 406..479", () => {
    const screen = ecg12Screen();
    expect(all(screen, "curve-labels")).toHaveLength(4);
    expect(all(screen, "curve-fill")).toHaveLength(4);
    openEcg12(screen);
    expect(all(screen, "curve-labels")).toHaveLength(0);
    expect(all(screen, "curve-fill")).toHaveLength(0);
    expect(all(screen, "message-line")).toHaveLength(0);
    expect(all(screen, "ecg12-cell")).toHaveLength(12);
    expect(rectView(screen.byId("ecg12-grid-base"))).toMatchObject({ y: 73, height: 329 });
    expect(rectView(screen.byId("ecg12-strip"))).toMatchObject({ y: 402, height: 4 });
    expect(
      rectView(screen.byId("ecg12-band").querySelector("rect") ?? screen.byId("ecg12-band")),
    ).toMatchObject({
      y: 406,
      height: 74,
    });
  });

  it("C3-L12-008 C3-L12-025 keeps the curve layer mounted and hidden, and shows the same canvases again when the 12-lead ECG closes", () => {
    const screen = ecg12Screen();
    const layer = screen.byId("curve-layer");
    const canvases = [...layer.querySelectorAll("canvas")];
    expect(canvases).toHaveLength(4);
    expect(layer.getAttribute("data-hidden")).toBe("false");
    openEcg12(screen);
    expect(screen.byId("curve-layer")).toBe(layer);
    expect(layer.getAttribute("data-hidden")).toBe("true");
    expect(layer.className).toContain("hidden");
    expect([...layer.querySelectorAll("canvas")]).toEqual(canvases);
    advanceScreen(screen, 4000);
    click(screen.harness, "soft7");
    screen.refresh();
    expect(layer.getAttribute("data-hidden")).toBe("false");
    expect(layer.className).not.toContain("hidden");
    expect([...layer.querySelectorAll("canvas")]).toEqual(canvases);
    expect(all(screen, "ecg12-grid")).toHaveLength(0);
    expect(all(screen, "curve-labels")).toHaveLength(4);
    expect(textsIn(screen.byId("softkey-line")).map((text) => text.content)).toContain("D-ECG");
  });

  it("C3-L12-008 C3-L12-025 draws nothing on the hidden monitoring canvases while the 12-lead ECG is open and draws them again when it closes", () => {
    const screen = ecg12Screen();
    const strokes = (): number =>
      liveCanvases(screen)
        .filter((entry) => entry.canvas.closest('[data-testid="curve-layer"]') !== null)
        .reduce((sum, entry) => sum + entry.context.strokeColours.length, 0);
    const frames = (ms: number): void => {
      for (let spent = 0; spent < ms; spent += 16) {
        screen.harness.clock.advanceBy(16);
        screen.scheduler.fire();
      }
    };
    frames(500);
    const before = strokes();
    expect(before).toBeGreaterThan(0);
    openEcg12(screen);
    frames(1000);
    const hidden = strokes();
    frames(1000);
    expect(strokes()).toBe(hidden);
    click(screen.harness, "soft7");
    screen.refresh();
    frames(500);
    expect(strokes()).toBeGreaterThan(hidden);
  });

  it("SC-180 SC-181 draws the preview as twelve sweeps with their overlay and no frozen grid, filling and then ready", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    expect(screen.byId("monitor-c3-screen").getAttribute("data-screen")).toBe("home");
    expect(all(screen, "ecg12-preview-overlay")).toHaveLength(1);
    expect(all(screen, "ecg12-frozen")).toHaveLength(0);
    expect(all(screen, "ecg12-dialog")).toHaveLength(0);
    expect(screen.view.container.querySelectorAll("canvas")).toHaveLength(16);
    advanceScreen(screen, 10_000);
    expect(textsIn(screen.byId("ecg12-band")).map((text) => text.content)).toContain(
      "Ready for D-ECG",
    );
    expect(all(screen, "ecg12-preview-overlay")).toHaveLength(1);
  });

  it("SC-182 SC-183 SC-184 freezes the grid at Start and keeps the same traces in the dialog, the analysis and the measured state", () => {
    const screen = ecg12Screen();
    dialogEcg12(screen);
    expect(all(screen, "ecg12-preview-overlay")).toHaveLength(0);
    expect(all(screen, "ecg12-dialog")).toHaveLength(1);
    expect(screen.view.container.querySelectorAll("canvas")).toHaveLength(4);
    const frozen = markupOf(screen.byId("ecg12-frozen"));
    expect(frozenPoints(screen)).toHaveLength(12);
    click(screen.harness, "soft6");
    screen.refresh();
    expect(all(screen, "ecg12-dialog")).toHaveLength(0);
    expect(markupOf(screen.byId("ecg12-frozen"))).toBe(frozen);
    advanceScreen(screen, 2500);
    expect(markupOf(screen.byId("ecg12-frozen"))).toBe(frozen);
    expect(textsIn(screen.byId("ecg12-band")).map((text) => text.content)).toContain(
      "D-ECG measured",
    );
  });

  it("C3-L12-027 draws the dialog over the frozen grid", () => {
    const screen = ecg12Screen();
    dialogEcg12(screen);
    const front = screen.byId("screen-front");
    const order = [...front.children].map((child) => child.getAttribute("data-testid"));
    expect(order).toEqual(["ecg12-frozen", "ecg12-dialog"]);
  });
});

describe("the frozen grid", () => {
  it("C3-L12-026 draws the saved window in time order from x 48 and x 368 in ecg, as the record keeps it", () => {
    const screen = ecg12Screen();
    dialogEcg12(screen);
    const traces = all(screen, "ecg12-trace");
    expect(traces).toHaveLength(12);
    traces.forEach((trace, index) => {
      const line = trace.querySelector("polyline");
      const [x, y] = firstPoint(line?.getAttribute("points") ?? "");
      const sample = recordSamples(screen, index).at(0) ?? Number.NaN;
      const top = 73 + 55 * (index % 6);
      expect(x).toBeCloseTo(index < 6 ? 48 : 368, 2);
      expect(y).toBeCloseTo(top + Math.min(Math.max(26 - sample * 20, 0), 52), 1);
      expect(line?.getAttribute("stroke")).toBe(DARK.ecg);
    });
  });

  it("C3-L12-012 C3-L12-026 draws the frozen grid with the gain in force: x2 doubles the height of the samples above the baseline, kept inside the cell", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    click(screen.harness, "soft1");
    screen.refresh();
    advanceScreen(screen, 10_000);
    click(screen.harness, "soft6");
    screen.refresh();
    const raw = recordSamples(screen, 1);
    const drawn = ys(frozenPoints(screen).at(1)?.at(0) ?? "");
    expect(drawn).toHaveLength(2500);
    drawn.forEach((y, index) => {
      const expected = 128 + Math.min(Math.max(26 - (raw.at(index) ?? 0) * 40, 0), 52);
      expect(y).toBeCloseTo(expected, 1);
    });
  });

  it("C3-L12-018 draws no 20 Hz filter on the frozen grid: the monitoring filter changes nothing", () => {
    const plain = ecg12Screen();
    dialogEcg12(plain);
    const without = frozenPoints(plain);
    cleanup();
    restoreCanvas();
    installCanvasStub();
    const filtered = ecg12Screen(ECG12_PATIENT, {
      setup: profileWith({ ecg: { filter20Hz: true } }),
    });
    dialogEcg12(filtered);
    expect(frozenPoints(filtered)).toEqual(without);
  });

  it("OQ-846 draws the 40 Hz low pass on the frozen grid through the average of 3 samples that starts with the window", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    click(screen.harness, "soft5");
    screen.refresh();
    advanceScreen(screen, 10_000);
    click(screen.harness, "soft6");
    screen.refresh();
    const [a = 0, b = 0, c = 0] = recordSamples(screen, 1);
    const points = ys(frozenPoints(screen).at(1)?.at(0) ?? "");
    const y = (value: number): number => 128 + 26 - value * 20;
    expect(points.at(0)).toBeCloseTo(y(a), 1);
    expect(points.at(1)).toBeCloseTo(y((a + b) / 2), 1);
    expect(points.at(2)).toBeCloseTo(y((a + b + c) / 3), 1);
  });

  it("C3-L12-013 draws the QRS triangles of the window under lead II, from the record's own complexes", () => {
    const screen = ecg12Screen();
    dialogEcg12(screen);
    const markers = all(screen, "ecg12-qrs-marker");
    expect(markers.length).toBeGreaterThanOrEqual(9);
    markers.forEach((marker) => {
      const points = marker.querySelector("polygon")?.getAttribute("points") ?? "";
      expect(points.endsWith(",175")).toBe(true);
      expect(points.split(" ").at(0)?.endsWith(",180")).toBe(true);
    });
    expect(ECG12_LEAD_II_CELL.rect.y + 47).toBe(175);
  });

  it("C3-L12-013 C3-L12-031 draws the markers also in the analysis and the measured state", () => {
    const screen = ecg12Screen();
    analysingEcg12(screen);
    const analysing = all(screen, "ecg12-qrs-marker").length;
    advanceScreen(screen, 2500);
    expect(all(screen, "ecg12-qrs-marker")).toHaveLength(analysing);
    expect(analysing).toBeGreaterThan(0);
  });

  it("C3-L12-026 OQ-845 starts the frozen grid at the window the runtime saved, which can start later than the window of the display", () => {
    const screen = ecg12Screen(null);
    openEcg12(screen);
    advanceScreen(screen, 3000);
    sendPatient(screen.harness, monitoredPatient(ECG12_PATIENT));
    advanceScreen(screen, 7000);
    click(screen.harness, "soft6");
    screen.refresh();
    const display = ecg12DisplayOf(snapshotOf(screen.harness), screen.harness.clock.now());
    expect(savedWindow(screen).windowStartMs).toBeGreaterThan(
      display.windowStartMs ?? Number.POSITIVE_INFINITY,
    );
    const [x, y] = firstPoint(frozenPoints(screen).at(1)?.at(0) ?? "");
    expect(x).toBeCloseTo(48, 2);
    expect(y).toBeCloseTo(128 + 26 - (recordSamples(screen, 1).at(0) ?? Number.NaN) * 20, 1);
  });

  it("OQ-847 OQ-845 shows the no-signal line in all twelve cells and no markers when no window was saved, through the analysis to the measured state", () => {
    const screen = ecg12Screen(null);
    readyEcg12(screen);
    click(screen.harness, "soft6");
    screen.refresh();
    expect(screen.ecg12Window()).toBeUndefined();
    expect(all(screen, "ecg12-trace")).toHaveLength(12);
    expect(frozenPoints(screen).flat()).toEqual([]);
    expect(all(screen, "ecg12-no-signal-dot")).toHaveLength(12 * 59);
    expect(all(screen, "ecg12-qrs-marker")).toHaveLength(0);
    expect(all(screen, "ecg12-dialog")).toHaveLength(1);
    click(screen.harness, "soft6");
    advanceScreen(screen, 2500);
    expect(all(screen, "ecg12-no-signal-dot")).toHaveLength(12 * 59);
    expect(textsIn(screen.byId("ecg12-band")).map((text) => text.content)).toContain(
      "D-ECG measured",
    );
  });

  it("C3-L12-017 draws the frozen grid in the light palette: black traces and dots on white", () => {
    const screen = ecg12Screen(ECG12_PATIENT, {
      setup: profileWith({ display: { colours: "default" } }),
    });
    dialogEcg12(screen);
    expect(
      all(screen, "ecg12-trace").every(
        (trace) => trace.querySelector("polyline")?.getAttribute("stroke") === "#000000",
      ),
    ).toBe(true);
  });
});

describe("the refusal while the pacer is active", () => {
  it("SC-185 C3-L12-006 shows Pacer active - D-ECG not available in the information style over the monitoring view, which stays as it is", () => {
    const screen = runningScreen();
    click(screen.harness, "monitor");
    screen.refresh();
    const before = all(screen, "curve-labels").length;
    click(screen.harness, "soft5");
    screen.refresh();
    const line = screen.byId("message-line");
    expect(line.getAttribute("data-style")).toBe("information");
    expect(textsIn(line).map((text) => text.content)).toEqual([
      "Pacer active - D-ECG not available",
    ]);
    expect(all(screen, "ecg12-grid")).toHaveLength(0);
    expect(all(screen, "curve-labels")).toHaveLength(before);
    expect(textsIn(screen.byId("softkey-line")).map((text) => text.content)).toEqual([
      "QRS/PT",
      "Views",
      "Trend",
      "LT-ECG",
      "D-ECG",
      "NIBP",
    ]);
    advanceScreen(screen, 3100);
    expect(all(screen, "message-line")).toHaveLength(0);
  });
});
