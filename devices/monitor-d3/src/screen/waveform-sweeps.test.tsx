import { cleanup, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeClock } from "@openresus/device-sdk";
import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile, MonitorD3Mode } from "@openresus/protocol";

import { withTrace } from "../monitoring/ecg-trace.js";
import { cabledPatient } from "../monitoring/patient.test-support.js";
import {
  ManualScheduler,
  installCanvasStub,
  recordedCanvases,
  restoreCanvas,
} from "./canvas.test-support.js";
import { layoutOf } from "./mode-layout.js";
import { FULL, ecgRowsOf, translator } from "./screen.test-support.js";
import { sweepConfigOf } from "./sweep.js";
import { monitorWavesOf, rowViewsOf } from "./wave-rows.js";
import { WaveformSweeps } from "./WaveformSweeps.js";

import type * as SweepModule from "./sweep.js";
import type { RowView } from "./wave-rows.js";

vi.mock("./sweep.js", async (importOriginal) => {
  const original = await importOriginal<typeof SweepModule>();
  return { ...original, sweepConfigOf: vi.fn(original.sweepConfigOf) };
});

beforeEach(installCanvasStub);
afterEach(() => {
  cleanup();
  restoreCanvas();
  vi.mocked(sweepConfigOf).mockClear();
});

/** The rows of a mode for a profile. */
function rowsFor(
  mode: MonitorD3Mode,
  profile: MonitorD3SetupProfile = monitorD3FactoryProfile,
  panelOpen = false,
  originMs = 0,
): readonly RowView[] {
  const layout = layoutOf({
    mode,
    monitorPara: profile.manual.monitorPara,
    wave2: monitorWavesOf(profile).wave2,
    panelOpen,
  });
  return rowViewsOf(layout, profile, ecgRowsOf(profile), translator(), () => originMs);
}

/** The canvases of a rendered sweep layer, in order. */
function canvasesOf(root: HTMLElement): readonly HTMLCanvasElement[] {
  return [...root.querySelectorAll("canvas")];
}

describe("MonitorD3 waveform sweeps", () => {
  it("D3-SCR-004 D3-SCR-012 one canvas per waveform row, each exactly the trace band x 12..524 and the height of its row", () => {
    const root = render(() => (
      <WaveformSweeps
        rows={rowsFor("monitor")}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
      />
    )).container;
    expect(
      canvasesOf(root).map((canvas) => [
        canvas.style.left,
        canvas.style.top,
        canvas.style.width,
        canvas.style.height,
      ]),
    ).toEqual([
      ["12px", "47px", "513px", "129px"],
      ["12px", "176px", "513px", "130px"],
      ["12px", "306px", "513px", "119px"],
    ]);
  });

  it("D3-SCR-036 D3-ECG-027 the ECG canvas writes the dashed line 13 px on and 13 px off in the ECG colour up to the write position; the pleth and CO2 canvases draw a flat line", () => {
    const root = render(() => (
      <WaveformSweeps
        rows={rowsFor("monitor")}
        colours={FULL}
        clock={createFakeClock(2000)}
        scheduler={new ManualScheduler()}
      />
    )).container;
    expect(canvasesOf(root)).toHaveLength(3);
    const [ecg, pleth, co2] = recordedCanvases();
    // D3-ECG-027: the dashes are written from the write position on: 2 s at 131.25 px/s is x 262.5, 11 dashes of the grid 26 k.
    expect(ecg?.context.dashes).toEqual(Array.from({ length: 11 }, () => [13, 13]));
    expect(ecg?.context.strokeColours).toEqual(Array.from({ length: 11 }, () => FULL.ecg));
    expect(pleth?.context.dashes.every((dash) => dash.length === 0)).toBe(true);
    expect(pleth?.context.strokeColours.every((colour) => colour === FULL.spo2)).toBe(true);
    expect(co2?.context.strokeColours.every((colour) => colour === FULL.co2)).toBe(true);
    expect(pleth?.context.dashes.length).toBeGreaterThan(0);
  });

  it("D3-SCR-014 a row that the settings leave empty has no canvas: the NIBP auxiliary row of Manual Defib", () => {
    const profile = {
      ...monitorD3FactoryProfile,
      manual: { ...monitorD3FactoryProfile.manual, monitorPara: "nibp" as const },
    };
    const root = render(() => (
      <WaveformSweeps
        rows={rowsFor("manual", profile)}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
      />
    )).container;
    expect(canvasesOf(root)).toHaveLength(1);
  });

  it("D3-SCR-118 D3-SCR-020 the configuration of a row is made once while nothing it depends on changes: a redraw of the screen with equal rows does not restart a sweep", () => {
    const [rows, setRows] = createSignal(rowsFor("monitor", monitorD3FactoryProfile, false, 500));
    const root = render(() => (
      <WaveformSweeps
        rows={rows()}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
      />
    )).container;
    expect(vi.mocked(sweepConfigOf)).toHaveBeenCalledTimes(3);
    const before = canvasesOf(root);
    setRows(rowsFor("monitor", monitorD3FactoryProfile, false, 500));
    expect(vi.mocked(sweepConfigOf)).toHaveBeenCalledTimes(3);
    expect(canvasesOf(root)).toEqual(before);
  });

  it("D3-SCR-020 a row that changes its height gets a new configuration with the same origin and the canvas takes the new size; a new origin restarts every sweep", () => {
    const profile = {
      ...monitorD3FactoryProfile,
      manual: { ...monitorD3FactoryProfile.manual, monitorPara: "co2" as const },
    };
    const [rows, setRows] = createSignal(rowsFor("manual", profile, false, 1000));
    const root = render(() => (
      <WaveformSweeps
        rows={rows()}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
      />
    )).container;
    expect(canvasesOf(root).map((canvas) => canvas.style.height)).toEqual(["115px", "95px"]);
    expect(vi.mocked(sweepConfigOf)).toHaveBeenCalledTimes(2);
    setRows(rowsFor("manual", profile, true, 1000));
    expect(canvasesOf(root).map((canvas) => canvas.style.height)).toEqual(["144px"]);
    const calls = vi.mocked(sweepConfigOf).mock.calls;
    expect(calls.at(-1)?.[0].originMs).toBe(1000);
    setRows(rowsFor("manual", profile, true, 9000));
    expect(calls.at(-1)?.[0].originMs).toBe(9000);
  });

  it("D3-SCR-037 the row sweeps carry no marker source: the markers have their own layers", () => {
    render(() => (
      <WaveformSweeps
        rows={rowsFor("monitor")}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
      />
    ));
    const specs = vi
      .mocked(sweepConfigOf)
      .mock.calls.map(([spec]) => [spec.kind, spec.markers === undefined]);
    expect(specs).toEqual([
      ["ecg1", true],
      ["pleth", true],
      ["co2", true],
    ]);
  });

  it("D3-ECG-249 the sampler of an ECG row reads the shock times of its source at every request: a shock that comes later is drawn from its time on", () => {
    const [shocks, setShocks] = createSignal<readonly number[]>([]);
    render(() => (
      <WaveformSweeps
        rows={rowsFor("monitor")}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
        ecg={{
          patient: () => cabledPatient(),
          trace: () => withTrace([], "II", 0),
          shocks,
        }}
      />
    ));
    const sample = vi
      .mocked(sweepConfigOf)
      .mock.calls.map(([spec]) => spec)
      .find((spec) => spec.kind === "ecg1")?.sample;
    const railAt = (atMs: number): number => Math.abs(sample?.(atMs, 1).at(0) ?? 0);
    expect(railAt(30_050)).not.toBe(4);
    setShocks([30_000]);
    expect(railAt(30_050)).toBe(4);
    expect(railAt(29_900)).not.toBe(4);
  });

  it("D3-SCR-087 D3-SCR-030 the traces take the colour tokens of the palette: ECG, SpO2 and CO2", () => {
    render(() => (
      <WaveformSweeps
        rows={rowsFor("monitor")}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
      />
    ));
    expect(vi.mocked(sweepConfigOf).mock.calls.map(([spec]) => spec.colour)).toEqual([
      FULL.ecg,
      FULL.spo2,
      FULL.co2,
    ]);
  });
});
