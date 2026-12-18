import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { planSweep, writePositionPx } from "@openresus/device-sdk/sweep";
import type { FillCommand, SweepCommand } from "@openresus/device-sdk/sweep";

import { manualRig } from "../machine/manual-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { rowsFor, layoutFor } from "./main-screen-model.js";
import {
  RWAVE_MARKER_HEIGHT_PX,
  RWAVE_MARKER_WIDTH_PX,
  markerSweepOf,
  rwaveMarkerSourceOf,
} from "./RwaveMarkers.js";
import { FULL, allByTestId, allHtmlByTestId, translator } from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

import type { RowView } from "./wave-rows.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** The wave1 row of a Manual Defib device. */
function wave1(): RowView {
  const rig = manualRig({ manual: { monitorPara: "co2" } });
  const snapshot = rig.snapshot();
  const row = rowsFor(snapshot, layoutFor(snapshot, false), translator()).find(
    (candidate) => candidate.id === "wave1",
  );
  if (row === undefined) {
    throw new Error("Manual Defib mode has a wave1 row");
  }
  return row;
}

/** The marker fills of a plan. */
function fillsOf(commands: readonly SweepCommand[]): readonly FillCommand[] {
  return commands.flatMap((command) => (command.kind === "fill" ? [command] : []));
}

describe("MonitorD3 R-wave markers", () => {
  it("D3-SYN-008 the marker source gives a white 3 x 10 bar at each peak in the range and none outside it", () => {
    const source = rwaveMarkerSourceOf(() => [1000, 2000, 3000], FULL.marker);
    expect(source(1500, 3000)).toEqual([
      { atMs: 2000, glyph: { kind: "bar", widthPx: 3, heightPx: 10 }, colour: "#FFFFFF" },
    ]);
    expect(source(0, 1000)).toEqual([]);
    expect(source(1000, 1001)).toHaveLength(1);
    expect(RWAVE_MARKER_WIDTH_PX).toBe(3);
    expect(RWAVE_MARKER_HEIGHT_PX).toBe(10);
  });

  it("D3-SYN-008 D3-SCR-037 the marker stands at the top of the wave1 row at the sweep position of the peak, 3 x 10 px", () => {
    const row = wave1();
    const config = markerSweepOf(
      row,
      rwaveMarkerSourceOf(() => [row.originMs + 1045], FULL.marker),
    );
    expect(config.rect.y).toBe(row.box.top);
    expect(config.colour).toBe("transparent");
    const plan = planSweep(config, undefined, row.originMs + 2000);
    const [marker] = fillsOf(plan.commands);
    expect(marker?.colour).toBe("#FFFFFF");
    const xs = marker?.points.map((point) => point.x) ?? [];
    const ys = marker?.points.map((point) => point.y) ?? [];
    expect(Math.max(...xs) - Math.min(...xs)).toBe(3);
    expect(Math.max(...ys) - Math.min(...ys)).toBe(10);
    expect(Math.min(...ys)).toBe(row.box.top);
    const centre = Math.floor(writePositionPx(config, row.originMs + 1045));
    expect(Math.min(...xs)).toBe(config.rect.x + centre - 1);
  });

  it("D3-SYN-008 the marker is erased by the sweep like the trace: it is not drawn again in the plan of the next sweep", () => {
    const row = wave1();
    const peak = row.originMs + 1045;
    const config = markerSweepOf(
      row,
      rwaveMarkerSourceOf(() => [peak], FULL.marker),
    );
    const first = planSweep(config, undefined, peak + 1000);
    expect(fillsOf(first.commands)).toHaveLength(1);
    const later = planSweep(config, first.state, peak + 20_000);
    expect(fillsOf(later.commands)).toEqual([]);
  });

  it("D3-SYN-008 the marker layer is a canvas over wave1 in Manual Defib mode only", () => {
    const manual = renderRig(manualRig({ manual: { monitorPara: "off" } }));
    // wave1 and the layer of its markers.
    expect(allHtmlByTestId(manual.root, "sweep-canvas")).toHaveLength(2);
    cleanup();
    const monitor = renderRig(manualRig({ position: "monitor" }));
    // The three rows of Monitor mode and no marker layer.
    expect(allByTestId(monitor.root, "sweep-canvas")).toHaveLength(3);
  });
});
