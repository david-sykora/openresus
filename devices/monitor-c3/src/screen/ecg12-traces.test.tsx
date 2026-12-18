import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { sweepPeriodMs, sweepSpeedPxPerMs } from "@openresus/device-sdk/sweep";
import { qrsOnsetsOf } from "@openresus/device-sdk/twelve-lead";

import { entryOf } from "../lookup.js";
import { ECG12_PATIENT } from "../machine/ecg12-rig.test-support.js";
import { click, profileWith, sendPatient } from "../machine/harness.test-support.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { rectView, rectsIn } from "./ecg12/ecg12-dom.test-support.js";
import { observedHistory } from "./ecg12/ecg12-history-rig.test-support.js";
import { ECG12_CELLS, ECG12_LEAD_II_CELL } from "./ecg12/ecg12-layout.js";
import {
  ecg12Screen,
  advanceScreen,
  dialogEcg12,
  openEcg12,
} from "./ecg12/ecg12-screen-rig.test-support.js";
import { ecg12SweepConfigOf } from "./ecg12/ecg12-sweep.js";
import { visibleMarkerX } from "./QrsMarkers.js";
import { SCREEN_THEME } from "./theme.js";

import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";
import type { PaletteName } from "./theme.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const DARK = SCREEN_THEME.inverted;

const PALETTES: readonly PaletteName[] = ["inverted", "default"];

/** The canvases of the twelve cells: the canvases outside the hidden layer of the monitoring curves. */
function cellCanvases(screen: MonitoredScreen): readonly HTMLCanvasElement[] {
  return [...screen.view.container.querySelectorAll<HTMLCanvasElement>("canvas")].filter(
    (canvas) => canvas.closest('[data-testid="curve-layer"]') === null,
  );
}

/** Runs frames of 16 ms for a time, so that the canvases ask the history for what they draw; the screen does not read the clock again (the overlay stays). */
function runFrames(screen: MonitoredScreen, ms: number): void {
  for (let spent = 0; spent < ms; spent += 16) {
    screen.harness.clock.advanceBy(16);
    screen.scheduler.fire();
  }
}

describe("the traces of the preview", () => {
  it("C3-L12-012 puts twelve canvases over the trace areas x 48 and x 368, 234 x 53 px, in the rows of the grid", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    const canvases = cellCanvases(screen);
    expect(canvases).toHaveLength(12);
    canvases.forEach((canvas, index) => {
      expect([
        canvas.style.left,
        canvas.style.top,
        canvas.style.width,
        canvas.style.height,
      ]).toEqual([
        index < 6 ? "48px" : "368px",
        `${String(73 + 55 * (index % 6))}px`,
        "234px",
        "53px",
      ]);
    });
  });

  it("C3-L12-012 writes 234 px for 10 s at 6.25 mm/s: 23.392 px/s, 233.9 px in 10 s, and the sweep takes 10 003.5 ms", () => {
    const [first] = ECG12_CELLS;
    const config = ecg12SweepConfigOf(
      first ?? ECG12_LEAD_II_CELL,
      { previewStartMs: 5000, gain: 1, palette: "inverted" },
      () => [],
    );
    expect(sweepSpeedPxPerMs(config) * 1000).toBeCloseTo(23.392, 3);
    expect(sweepSpeedPxPerMs(config) * 10_000).toBeCloseTo(233.9, 1);
    expect(sweepPeriodMs(config)).toBeCloseTo(10_003.5, 1);
    expect(config.speedMmPerS).toBe(6.25);
    expect(config.sampleRateHz).toBe(250);
    expect(config.originMs).toBe(5000);
  });

  it("C3-L12-012 C3-L12-020 maps 20 px per mV times the gain from the baseline at the cell row +26, clipped to the cell, with a 1 px stroke in ecg and an erase gap of 20 px", () => {
    for (const [gain, px] of [
      [0.25, 5],
      [0.5, 10],
      [1, 20],
      [2, 40],
    ] as const) {
      for (const palette of PALETTES) {
        const config = ecg12SweepConfigOf(
          ECG12_LEAD_II_CELL,
          { previewStartMs: 0, gain, palette },
          () => [],
        );
        expect(config.mapping).toEqual({ gainPxPerUnit: px, baselineY: 26, minY: 0, maxY: 52 });
        expect(config.rect).toEqual({ x: 48, y: 128, width: 234, height: 53 });
        expect([config.lineWidth, config.eraseGapPx]).toEqual([1, 20]);
        expect(config.colour).toBe(entryOf(SCREEN_THEME, palette).ecg);
        expect(config.disconnected).toBe(false);
      }
    }
  });

  it("C3-L12-020 writes from the left at the opening and again after a restart: the sweep draws the first sample of the new sweep, which clears the grid", () => {
    const freezes: number[] = [];
    const screen = ecg12Screen(ECG12_PATIENT, {
      historyView: (history) => observedHistory(history, freezes),
    });
    const openedAt = screen.harness.clock.now();
    openEcg12(screen);
    runFrames(screen, 3000);
    expect(freezes).toContain(Math.ceil(openedAt / 4) * 4);
    const restartedAt = screen.harness.clock.now();
    expect(freezes).not.toContain(Math.ceil(restartedAt / 4) * 4);
    click(screen.harness, "soft1");
    screen.refresh();
    runFrames(screen, 100);
    expect(freezes).toContain(Math.ceil(restartedAt / 4) * 4);
  });

  it("C3-L12-020 continues as an erase bar after 10 s: the sweep keeps asking for the times that follow the window", () => {
    const freezes: number[] = [];
    const screen = ecg12Screen(ECG12_PATIENT, {
      historyView: (history) => observedHistory(history, freezes),
    });
    const openedAt = screen.harness.clock.now();
    openEcg12(screen);
    runFrames(screen, 11_500);
    expect(freezes.some((at) => at > openedAt + 10_000)).toBe(true);
    screen.refresh();
    expect(screen.byId("ecg12-band").textContent).toContain("Ready for D-ECG");
  });

  it("C3-L12-018 draws no 20 Hz filter on the traces and no heart symbol, 20Hz box or pacer marker", () => {
    const screen = ecg12Screen(ECG12_PATIENT, {
      setup: profileWith({ ecg: { filter20Hz: true } }),
    });
    openEcg12(screen);
    advanceScreen(screen, 2000);
    expect(screen.view.container.querySelector("[data-symbol='heart']")).toBeNull();
    expect(screen.view.container.querySelector('[data-testid="filter-box"]')).toBeNull();
    expect(screen.view.container.querySelector('[data-testid^="pacer-"]')).toBeNull();
    expect(screen.view.container.querySelector('[data-testid="qrs-markers"]')).toBeNull();
  });
});

describe("the QRS markers of the preview", () => {
  it("C3-L12-013 draws a filled triangle of 5 x 5 px at the rows y 175..179 under lead II, centred on each QRS of the visible sweep", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    advanceScreen(screen, 8300);
    const now = screen.harness.clock.now();
    const sweep = ecg12SweepConfigOf(
      ECG12_LEAD_II_CELL,
      { previewStartMs: now - 8300, gain: 1, palette: "inverted" },
      () => [],
    );
    const expected = qrsOnsetsOf(screen.history.history.freeze(now - 9500))
      .map((qrs) => qrs.atMs + qrs.qrsMs / 2)
      .flatMap((centre) => visibleMarkerX(sweep, now, centre) ?? [])
      .map((x) => Math.floor(x) + 0.5);
    const markers = [
      ...screen.view.container.querySelectorAll('[data-testid="ecg12-qrs-marker"] polygon'),
    ];
    expect(expected.length).toBeGreaterThanOrEqual(7);
    expect(markers.map((marker) => marker.getAttribute("points"))).toEqual(
      expected.map((x) => `${String(x - 2.5)},180 ${String(x + 2.5)},180 ${String(x)},175`),
    );
    markers.forEach((marker) => {
      expect(marker.getAttribute("fill")).toBe(DARK.ecg);
    });
  });

  it("C3-L12-013 OQ-841 draws no marker while ecg.qrsMarker is off", () => {
    const screen = ecg12Screen(ECG12_PATIENT, {
      setup: profileWith({ ecg: { qrsMarker: false } }),
    });
    openEcg12(screen);
    advanceScreen(screen, 8300);
    expect(screen.view.container.querySelector('[data-testid="ecg12-qrs-marker"]')).toBeNull();
    dialogEcg12(screen);
    expect(screen.view.container.querySelector('[data-testid="ecg12-qrs-marker"]')).toBeNull();
  });

  it("C3-L12-013 draws no marker while lead II is not valid", () => {
    const screen = ecg12Screen({ attachments: { ecgLeads: { set: "twelveLead", off: ["LL"] } } });
    openEcg12(screen);
    advanceScreen(screen, 8300);
    expect(screen.view.container.querySelector('[data-testid="ecg12-qrs-marker"]')).toBeNull();
    expect(
      screen.view.container.querySelectorAll('[data-testid="ecg12-no-signal-dot"]').length,
    ).toBeGreaterThan(0);
  });
});

/** The dots of the no-signal line of a lead as the x of their first column. */
function dotsOf(screen: MonitoredScreen, lead: string): readonly number[] {
  const line = [...screen.view.container.querySelectorAll('[data-testid="ecg12-no-signal"]')].find(
    (entry) => entry.getAttribute("data-lead") === lead,
  );
  return rectsIn(line ?? screen.byId("ecg12-grid"))
    .filter((rect) => rect.height === 1)
    .map((rect) => rect.x);
}

describe("a lead that is not valid", () => {
  it("C3-L12-019 draws the no-signal line, 2 px dots and 2 px gaps at the cell row +26, in the cells of the chest leads with the 4-pole cable and in no other", () => {
    const screen = ecg12Screen({ attachments: { ecgLeads: { set: "limb5", off: [] } } });
    openEcg12(screen);
    advanceScreen(screen, 5000);
    for (const lead of ["V1", "V2", "V3", "V4", "V5", "V6"]) {
      const columns = dotsOf(screen, lead);
      expect(columns.at(0), lead).toBe(368);
      expect(columns.slice(0, 3).map((x) => x - 368)).toEqual([0, 4, 8]);
    }
    for (const lead of ["I", "II", "III", "aVR", "aVL", "aVF"]) {
      expect(dotsOf(screen, lead), lead).toEqual([]);
    }
    const dot = screen.view.container.querySelector('[data-testid="ecg12-no-signal-dot"]');
    expect(rectView(dot ?? screen.byId("ecg12-grid"))).toEqual({
      x: 368,
      y: 73 + 26,
      width: 2,
      height: 1,
      fill: DARK.ecg,
    });
    const cover = screen.view.container.querySelector('[data-testid="ecg12-no-signal-cover"]');
    expect(rectView(cover ?? screen.byId("ecg12-grid"))).toMatchObject({
      y: 73 + 25,
      height: 2,
      fill: DARK.background,
    });
  });

  it("C3-L12-019 starts the line where the lead went off and leaves the other cells alone", () => {
    const screen = ecg12Screen();
    openEcg12(screen);
    advanceScreen(screen, 4000);
    sendPatient(
      screen.harness,
      monitoredPatient({ attachments: { ecgLeads: { set: "twelveLead", off: ["V3"] } } }),
    );
    advanceScreen(screen, 4000);
    const columns = dotsOf(screen, "V3");
    const startColumn = Math.round(4000 * 0.023_391_8);
    // Column 94 is 2 modulo 4, a gap on the grid of the sweep: the first dot is column 96.
    expect(startColumn).toBe(94);
    expect(columns.at(0)).toBe(368 + 96);
    expect(dotsOf(screen, "V4")).toEqual([]);
    expect(dotsOf(screen, "II")).toEqual([]);
  });
});

/** The dots of a lead at one tick: the x of each dot and where the write point stands (px from the left of the trace area). */
interface DotsReading {
  readonly xs: readonly number[];
  readonly head: number;
  readonly trace: number;
}

/** Whether a dot is settled at a tick: neither at the write point nor in or next to the erase gap. */
function isSettled(reading: DotsReading, x: number): boolean {
  const behind = (reading.head - (x - reading.trace) + 234) % 234;
  return behind > 6 && behind < 234 - 30;
}

/** Reads the dots of a lead at ticks 100 ms apart. */
function dotsAcrossTicks(
  screen: MonitoredScreen,
  lead: string,
  openedAt: number,
): readonly DotsReading[] {
  const trace = ECG12_CELLS.find((cell) => cell.lead === lead)?.trace.x ?? 0;
  return Array.from({ length: 4 }, () => {
    advanceScreen(screen, 100);
    const head = Math.floor(((screen.harness.clock.now() - openedAt) * 0.023_391_8) % 234);
    return { xs: dotsOf(screen, lead), head, trace };
  });
}

/** A dot that is settled at two ticks is there at both or at neither. */
function expectSettledDotsStay(readings: readonly DotsReading[]): void {
  readings.slice(1).forEach((later, index) => {
    const earlier = readings.at(index);
    const all = new Set([...(earlier?.xs ?? []), ...later.xs]);
    for (const x of all) {
      if (earlier !== undefined && isSettled(earlier, x) && isSettled(later, x)) {
        expect(earlier.xs.includes(x), `dot ${String(x)}`).toBe(later.xs.includes(x));
      }
    }
  });
}

describe("the dots of a stretch older than the look-back", () => {
  it("C3-L12-019 C3-SCR-033 keeps the dots of an electrode that went off at the start where the sweep wrote them, tick after tick after 9.5 s", () => {
    const screen = ecg12Screen({ attachments: { ecgLeads: { set: "limb5", off: [] } } });
    const openedAt = screen.harness.clock.now();
    openEcg12(screen);
    advanceScreen(screen, 12_000);
    const readings = dotsAcrossTicks(screen, "V1", openedAt);
    expect(readings.at(0)?.xs.length).toBeGreaterThan(20);
    expectSettledDotsStay(readings);
  });

  it("C3-L12-019 C3-SCR-033 keeps the dots of a lead that went off at 1 s where they were written, tick after tick after 9.5 s", () => {
    const screen = ecg12Screen();
    const openedAt = screen.harness.clock.now();
    openEcg12(screen);
    advanceScreen(screen, 1000);
    sendPatient(
      screen.harness,
      monitoredPatient({ attachments: { ecgLeads: { set: "twelveLead", off: ["V3"] } } }),
    );
    advanceScreen(screen, 11_000);
    const readings = dotsAcrossTicks(screen, "V3", openedAt);
    expect(readings.at(0)?.xs.length).toBeGreaterThan(10);
    expectSettledDotsStay(readings);
  });

  it("OQ-847 keeps the dots before the first patient snapshot where the sweep wrote them, tick after tick after 9.5 s", () => {
    const screen = ecg12Screen(null);
    const openedAt = screen.harness.clock.now();
    openEcg12(screen);
    advanceScreen(screen, 12_000);
    const readings = dotsAcrossTicks(screen, "II", openedAt);
    expect(readings.at(0)?.xs.length).toBeGreaterThan(20);
    expectSettledDotsStay(readings);
  });
});

describe("a history that does not cover the preview", () => {
  it("OQ-847 draws the no-signal line in every cell until the first patient snapshot, then the trace", () => {
    const screen = ecg12Screen(null);
    openEcg12(screen);
    advanceScreen(screen, 5000);
    for (const cell of ECG12_CELLS) {
      expect(dotsOf(screen, cell.lead).at(0), cell.lead).toBe(cell.trace.x);
    }
    expect(screen.view.container.querySelector('[data-testid="ecg12-qrs-marker"]')).toBeNull();
    sendPatient(screen.harness, monitoredPatient(ECG12_PATIENT));
    advanceScreen(screen, 3000);
    const columns = dotsOf(screen, "II");
    expect(Math.max(...columns) - 48).toBeLessThan(Math.ceil(5000 * 0.023_391_8) + 4);
    expect(columns.length).toBeGreaterThan(0);
    expect(
      screen.view.container.querySelectorAll('[data-testid="ecg12-qrs-marker"]').length,
    ).toBeGreaterThan(0);
  });
});
