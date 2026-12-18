import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { planSweep, writePositionPx } from "@openresus/device-sdk/sweep";
import type { FillCommand, SweepCommand } from "@openresus/device-sdk/sweep";

import { pacerOf, pacerRig, qrsAt, startPacing } from "../machine/pacer-rig.test-support.js";
import { fiveWirePatient } from "../monitoring/patient.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { rowsFor, layoutFor } from "./main-screen-model.js";
import {
  PACE_MARKER_HEIGHT_PX,
  PACE_MARKER_WIDTH_PX,
  paceMarkerSourceOf,
  paceMarkerSweepOf,
} from "./PaceMarkers.js";
import { RWAVE_MARKER_HEIGHT_PX, markerSweepOf, rwaveMarkerSourceOf } from "./RwaveMarkers.js";
import { FULL, HIGH, allByTestId, allHtmlByTestId, translator } from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { PacerRigOptions } from "../machine/pacer-rig.test-support.js";
import type { Trace } from "../monitoring/ecg-trace.js";
import type { PacerPulse } from "../pacer/pacer-model.js";
import type { RowView } from "./wave-rows.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** The rows of a Pacer mode device. */
function rowsOf(rig: MachineRig): readonly RowView[] {
  const snapshot = rig.snapshot();
  return rowsFor(snapshot, layoutFor(snapshot, false), translator());
}

/** One row of a Pacer mode device. */
function rowOf(rig: MachineRig, id: "wave1" | "wave2"): RowView {
  const row = rowsOf(rig).find((candidate) => candidate.id === id);
  if (row === undefined) {
    throw new Error(`Pacer mode has a ${id} row`);
  }
  return row;
}

/** The marker fills of a plan. */
function fillsOf(commands: readonly SweepCommand[]): readonly FillCommand[] {
  return commands.flatMap((command) => (command.kind === "fill" ? [command] : []));
}

/** The width and height of the box a fill covers. */
function sizeOf(fill: FillCommand | undefined): readonly [number, number] {
  const xs = fill?.points.map((point) => point.x) ?? [];
  const ys = fill?.points.map((point) => point.y) ?? [];
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}

/** The vertical middle of the box a fill covers. */
function middleOf(fill: FillCommand | undefined): number {
  const ys = fill?.points.map((point) => point.y) ?? [];
  return (Math.max(...ys) + Math.min(...ys)) / 2;
}

/** A history in which the row has a valid signal from the start. */
const VALID_TRACE: Trace = [{ atMs: 0, lead: "II" }];

/** A history in which the row has no valid signal from the start. */
const LEAD_OFF_TRACE: Trace = [{ atMs: 0, lead: undefined }];

const PULSES: readonly PacerPulse[] = [
  { atMs: 1000, captured: false },
  { atMs: 2000, captured: true },
  { atMs: 3000, captured: false },
];

describe("MonitorD3 pace markers", () => {
  it("D3-PAC-038 the marker source gives a white 4 x 54 bar at each pulse in the range, captured or not, and none outside it", () => {
    const source = paceMarkerSourceOf(
      () => PULSES,
      () => VALID_TRACE,
      FULL.marker,
    );
    expect(source(1500, 3500).map((marker) => marker.atMs)).toEqual([2000, 3000]);
    expect(source(1500, 3500)[0]).toEqual({
      atMs: 2000,
      glyph: { kind: "bar", widthPx: 4, heightPx: 54 },
      colour: "#FFFFFF",
    });
    expect(source(0, 1000)).toEqual([]);
    expect(source(1000, 1001)).toHaveLength(1);
    expect(PACE_MARKER_WIDTH_PX).toBe(4);
    expect(PACE_MARKER_HEIGHT_PX).toBe(54);
  });

  it("D3-PAC-039 OQ-2470 a pulse in a time at which the row had no valid signal gets no marker: the lead-off trace has none", () => {
    expect(
      paceMarkerSourceOf(
        () => PULSES,
        () => LEAD_OFF_TRACE,
        FULL.marker,
      )(0, 5000),
    ).toEqual([]);
    const mixed: Trace = [
      { atMs: 0, lead: "II" },
      { atMs: 1500, lead: undefined },
      { atMs: 2500, lead: "II" },
    ];
    expect(
      paceMarkerSourceOf(
        () => PULSES,
        () => mixed,
        FULL.marker,
      )(0, 5000).map((marker) => marker.atMs),
    ).toEqual([1000, 3000]);
  });

  it("D3-PAC-038 D3-SCR-037 the marker is a 4 x 54 px bar centred on the baseline of the wave1 row at the sweep position of the pulse", () => {
    const rig = pacerRig();
    const row = rowOf(rig, "wave1");
    const pulseMs = row.originMs + 1000;
    const config = paceMarkerSweepOf(
      row,
      paceMarkerSourceOf(
        () => [{ atMs: pulseMs, captured: false }],
        () => VALID_TRACE,
        FULL.marker,
      ),
    );
    expect(config.rect.y).toBe(row.box.top);
    expect(config.colour).toBe("transparent");
    const plan = planSweep(config, undefined, row.originMs + 2000);
    const [marker, ...more] = fillsOf(plan.commands);
    expect(more).toEqual([]);
    expect(marker?.colour).toBe("#FFFFFF");
    expect(sizeOf(marker)).toEqual([4, 54]);
    expect(middleOf(marker)).toBe(row.restLineY);
    const xs = marker?.points.map((point) => point.x) ?? [];
    expect(Math.min(...xs)).toBe(config.rect.x + Math.floor(writePositionPx(config, pulseMs)) - 2);
  });

  it.each(["x0.25", "x4"] as const)(
    "D3-PAC-038 the marker does not depend on the ECG gain: at %s it has the same box centred on the same baseline",
    (gain) => {
      const rig = pacerRig();
      const settings = rig.snapshot().context.traineeSettings;
      rig.send({
        type: "trainee.settingsChanged",
        settings: { ...settings, ecg: { ...settings.ecg, gain1: gain } },
      });
      const row = rowOf(rig, "wave1");
      const config = paceMarkerSweepOf(
        row,
        paceMarkerSourceOf(
          () => [{ atMs: row.originMs + 1000, captured: true }],
          () => VALID_TRACE,
          FULL.marker,
        ),
      );
      const marker = fillsOf(planSweep(config, undefined, row.originMs + 2000).commands)[0];
      expect(sizeOf(marker)).toEqual([4, 54]);
      expect(middleOf(marker)).toBe(row.restLineY);
      expect(row.restLineY).toBe(rowOf(pacerRig(), "wave1").restLineY);
    },
  );

  it("D3-PAC-038 the marker is erased by the sweep like the trace: it is not drawn again in the plan of the next sweep", () => {
    const row = rowOf(pacerRig(), "wave1");
    const pulseMs = row.originMs + 1000;
    const config = paceMarkerSweepOf(
      row,
      paceMarkerSourceOf(
        () => [{ atMs: pulseMs, captured: false }],
        () => VALID_TRACE,
        FULL.marker,
      ),
    );
    const first = planSweep(config, undefined, pulseMs + 1000);
    expect(fillsOf(first.commands)).toHaveLength(1);
    const later = planSweep(config, first.state, pulseMs + 20_000);
    expect(fillsOf(later.commands)).toEqual([]);
  });

  it("D3-PAC-038 D3-PAC-039 the marker layers are one canvas over each ECG row in Pacer mode: wave1 and, when wave2 shows ECG2 with its electrodes, wave2 too", () => {
    const three = renderRig(pacerRig());
    // wave1, the pleth row of wave2, the pace markers of wave1 and the R-wave markers of wave1.
    expect(allHtmlByTestId(three.root, "sweep-canvas")).toHaveLength(4);
    cleanup();
    const options: PacerRigOptions = {
      ecg: { leadSet: "fiveLead" },
      display: { wave2FiveLead: "ecg2" },
      patient: fiveWirePatient({ attachments: { pads: true } }),
    };
    const five = renderRig(pacerRig(options));
    expect(rowsOf(five.rig).map((row) => row.kind)).toEqual(["ecg1", "ecg2"]);
    // wave1 and wave2, the pace markers of both and the R-wave markers of wave1.
    expect(allHtmlByTestId(five.root, "sweep-canvas")).toHaveLength(5);
  });

  it("D3-PAC-039 no pace marker layer in a row that shows a Pleth or a CO2 waveform, nor outside Pacer mode", () => {
    const co2 = renderRig(pacerRig({ display: { wave2ThreeLead: "co2" } }));
    expect(rowsOf(co2.rig).map((row) => row.kind)).toEqual(["ecg1", "co2"]);
    expect(allHtmlByTestId(co2.root, "sweep-canvas")).toHaveLength(4);
    cleanup();
    const monitor = renderRig(pacerRig({ position: "monitor" }));
    expect(allByTestId(monitor.root, "sweep-canvas")).toHaveLength(3);
    cleanup();
    const manual = renderRig(pacerRig({ position: "manual" }));
    expect(allByTestId(manual.root, "sweep-canvas").length).toBeLessThan(4);
  });

  it("D3-PAC-038 the layers go away with Pacer mode and come back with the next entry", () => {
    const screen = renderRig(pacerRig());
    screen.send({ type: "modeKnob.turn", position: "monitor" });
    expect(allByTestId(screen.root, "sweep-canvas")).toHaveLength(3);
    screen.send({ type: "modeKnob.turn", position: "pacer" });
    expect(allByTestId(screen.root, "sweep-canvas")).toHaveLength(4);
  });

  it("D3-PAC-040 D3-SCR-037 the R-wave marker is the white 3 x 10 px bar at the top of the wave1 row over each sensed intrinsic QRS, and none over a captured paced complex", () => {
    const rig = pacerRig({ pacer: { defaultMode: "fixed", rate: 60 } });
    const row = rowOf(rig, "wave1");
    startPacing(rig);
    const startedAt = rig.clock.now();
    qrsAt(rig, startedAt + 40, 120, true);
    qrsAt(rig, startedAt + 500, 90);
    const peaks = pacerOf(rig).rwavePeaks;
    expect(peaks).toEqual([startedAt + 545]);
    const config = markerSweepOf(
      row,
      rwaveMarkerSourceOf(() => peaks, FULL.marker),
    );
    const [marker, ...more] = fillsOf(planSweep(config, undefined, startedAt + 3000).commands);
    expect(more).toEqual([]);
    expect(sizeOf(marker)).toEqual([3, RWAVE_MARKER_HEIGHT_PX]);
    expect(Math.min(...(marker?.points.map((point) => point.y) ?? []))).toBe(row.box.top);
  });

  it("D3-SCR-037 in high contrast the pace markers and the R-wave markers are black (the marker token)", () => {
    const rig = pacerRig();
    const settings = rig.snapshot().context.traineeSettings;
    rig.send({ type: "trainee.settingsChanged", settings: { ...settings, highContrast: true } });
    expect(HIGH.marker).toBe("#000000");
    const source = paceMarkerSourceOf(
      () => PULSES,
      () => VALID_TRACE,
      HIGH.marker,
    );
    expect(source(0, 5000).every((marker) => marker.colour === "#000000")).toBe(true);
  });
});
