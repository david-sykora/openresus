import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeClock } from "@openresus/device-sdk";
import type { SweepConfig } from "@openresus/device-sdk/sweep";
import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3Mode, MonitorD3SetupProfile } from "@openresus/protocol";

import { GATE_OFF, withGate } from "../monitoring/gate.js";
import { patientWith } from "../monitoring/patient.test-support.js";
import { ManualScheduler, installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { layoutOf } from "./mode-layout.js";
import { FULL, allByTestId, ecgRowsOf, translator } from "./screen.test-support.js";
import { sweepConfigOf } from "./sweep.js";
import { monitorWavesOf, rowViewsOf } from "./wave-rows.js";
import { WaveformLabels } from "./WaveformLabels.js";
import { WaveformSweeps } from "./WaveformSweeps.js";

import type { SignalSource } from "./signal-sampler.js";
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

/** The sweep configuration the screen made for the row with the index. */
function configAt(index: number): SweepConfig {
  const spec = vi.mocked(sweepConfigOf).mock.calls.at(index)?.[0];
  if (spec === undefined) {
    throw new Error(`The row ${String(index)} made no sweep configuration`);
  }
  return sweepConfigOf(spec);
}

/** The rows of a mode with a `Monitor Para.` of the profile. */
function rows(
  mode: MonitorD3Mode,
  para: MonitorD3SetupProfile["manual"]["monitorPara"],
): readonly RowView[] {
  const profile = {
    ...monitorD3FactoryProfile,
    manual: { ...monitorD3FactoryProfile.manual, monitorPara: para },
  };
  const layout = layoutOf({
    mode,
    monitorPara: para,
    wave2: monitorWavesOf(profile).wave2,
    panelOpen: false,
  });
  return rowViewsOf(layout, profile, ecgRowsOf(profile), translator(), () => 0);
}

/** A source with a patient and every row on from 0. */
const PATIENT = patientWith({ vitals: { etco2: 40, rr: 12, perfusionIndex: 4 } });
const GATE = withGate(GATE_OFF, true, 0);
const SOURCE: SignalSource = { patient: () => PATIENT, gate: () => GATE };

describe("MonitorD3 auxiliary row", () => {
  it.each(["manual", "aed"] as const)(
    "D3-ECG-246 in %s mode with Monitor Para. SpO2 the auxiliary row is the pleth in the SpO2 colour, 95 px high: the pulse is 60 percent of it",
    (mode) => {
      render(() => (
        <WaveformSweeps
          rows={rows(mode, "spo2")}
          colours={FULL}
          clock={createFakeClock(0)}
          scheduler={new ManualScheduler()}
          signals={SOURCE}
        />
      ));
      const config = configAt(1);
      expect(config).toMatchObject({ colour: FULL.spo2, speedMmPerS: 25, sampleRateHz: 100 });
      expect(config.rect).toMatchObject({ y: 330, height: 95 });
      const values = config.sample(10_000, 500);
      expect(Math.max(...values) - Math.min(...values)).toBeCloseTo(0.6 * 95, 0);
    },
  );

  it.each(["manual", "aed"] as const)(
    "D3-ECG-246 D3-SCR-034 OQ-2408 in %s mode with Monitor Para. CO2 the auxiliary row is the capnogram with its scale: zero line at row bottom - 13, scale top at row top + 16",
    (mode) => {
      render(() => (
        <WaveformSweeps
          rows={rows(mode, "co2")}
          colours={FULL}
          clock={createFakeClock(0)}
          scheduler={new ManualScheduler()}
          signals={SOURCE}
        />
      ));
      const config = configAt(1);
      expect(config).toMatchObject({ colour: FULL.co2, speedMmPerS: 6.25 });
      expect(config.mapping.baselineY).toBe(81);
      const values = config.sample(10_000, 33 * 15);
      expect(Math.max(...values)).toBeCloseTo((65 / 50) * 40, 0);
    },
  );

  it("D3-ECG-246 the auxiliary row is labelled with the name of its waveform and the CO2 row draws its scale", () => {
    const view = rows("manual", "co2");
    const root = render(() => (
      <svg>
        <WaveformLabels rows={view} colours={FULL} />
      </svg>
    )).container;
    expect(allByTestId(root, "row-name").map((name) => name.textContent)).toEqual(["CO2"]);
    expect(allByTestId(root, "co2-scale-top-number").map((name) => name.textContent)).toEqual([
      "50",
    ]);
    cleanup();
    const pleth = render(() => (
      <svg>
        <WaveformLabels rows={rows("manual", "spo2")} colours={FULL} />
      </svg>
    )).container;
    expect(allByTestId(pleth, "row-name").map((name) => name.textContent)).toEqual(["Pleth"]);
  });

  it("D3-ECG-246 with Monitor Para. NIBP the auxiliary wave is empty: one canvas and no label", () => {
    render(() => (
      <WaveformSweeps
        rows={rows("manual", "nibp")}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
        signals={SOURCE}
      />
    ));
    expect(vi.mocked(sweepConfigOf)).toHaveBeenCalledTimes(1);
    cleanup();
    const labels = render(() => (
      <svg>
        <WaveformLabels rows={rows("manual", "nibp")} colours={FULL} />
      </svg>
    )).container;
    expect(allByTestId(labels, "row-name")).toHaveLength(0);
  });

  it("D3-ECG-245 in Pacer mode wave 2 is the pleth with its sweep and sampler", () => {
    render(() => (
      <WaveformSweeps
        rows={rows("pacer", "off")}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
        signals={SOURCE}
      />
    ));
    expect(configAt(1)).toMatchObject({ colour: FULL.spo2, sampleRateHz: 100 });
    expect(configAt(1).rect).toMatchObject({ y: 176, height: 130 });
  });
});
