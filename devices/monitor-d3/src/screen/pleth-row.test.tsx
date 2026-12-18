import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeClock } from "@openresus/device-sdk";
import type { SweepConfig } from "@openresus/device-sdk/sweep";
import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { GATE_OFF, withGate } from "../monitoring/gate.js";
import { patientWith } from "../monitoring/patient.test-support.js";
import {
  ManualScheduler,
  installCanvasStub,
  recordedCanvases,
  restoreCanvas,
} from "./canvas.test-support.js";
import { layoutOf } from "./mode-layout.js";
import { FULL, allByTestId, ecgRowsOf, translator } from "./screen.test-support.js";
import { sweepConfigOf } from "./sweep.js";
import { monitorWavesOf, rowViewsOf } from "./wave-rows.js";
import { WaveformLabels } from "./WaveformLabels.js";
import { WaveformSweeps } from "./WaveformSweeps.js";

import type { Spo2Settings } from "../monitoring/spo2-settings.js";
import type { SignalSource } from "./signal-sampler.js";
import type * as SweepModule from "./sweep.js";
import type { RowView } from "./wave-rows.js";

vi.mock("./sweep.js", async (importOriginal) => {
  const original = await importOriginal<typeof SweepModule>();
  return { ...original, sweepConfigOf: vi.fn(original.sweepConfigOf) };
});

beforeEach(installCanvasStub);

/** The sweep configuration the screen made for the row with the index (the factory runs once per row). */
function configAt(index: number): SweepConfig {
  const spec = vi.mocked(sweepConfigOf).mock.calls.at(index)?.[0];
  if (spec === undefined) {
    throw new Error(`The row ${String(index)} made no sweep configuration`);
  }
  return sweepConfigOf(spec);
}
afterEach(() => {
  cleanup();
  restoreCanvas();
  vi.mocked(sweepConfigOf).mockClear();
});

/** The rows of Monitor mode with SpO2 settings in force. */
function rows(
  spo2: Partial<Spo2Settings> = {},
  profile: MonitorD3SetupProfile = monitorD3FactoryProfile,
): readonly RowView[] {
  const input = ecgRowsOf(profile);
  const layout = layoutOf({
    mode: "monitor",
    monitorPara: profile.manual.monitorPara,
    wave2: monitorWavesOf(profile).wave2,
    panelOpen: false,
  });
  return rowViewsOf(
    layout,
    profile,
    { ...input, spo2: { ...input.spo2, ...spo2 } },
    translator(),
    () => 0,
  );
}

/** A source with a patient of a perfusion index and the pleth on or off from 0. */
function source(on: boolean, perfusionIndex = 4): SignalSource {
  const patient = patientWith({ vitals: { perfusionIndex } });
  const gate = on ? withGate(GATE_OFF, true, 0) : GATE_OFF;
  return { patient: () => patient, gate: () => gate };
}

describe("MonitorD3 pleth row", () => {
  it("D3-SPO-009 the row is labelled Pleth at x 8 in the SpO2 colour", () => {
    const view = rows();
    const root = render(() => (
      <svg>
        <WaveformLabels rows={view} colours={FULL} />
      </svg>
    )).container;
    const [name] = allByTestId(root, "row-name");
    expect(name?.textContent).toBe("Pleth");
    expect(name?.getAttribute("fill")).toBe(FULL.spo2);
    expect(name?.getAttribute("x")).toBe("8");
  });

  it.each([
    [25, 25],
    [12.5, 12.5],
  ] as const)(
    "D3-SPO-010 D3-SET-130 the Sweep in force %f gives the pleth row the speed %f mm/s, whatever the profile says",
    (sweep, speed) => {
      const [, pleth] = rows({ sweepMmPerS: sweep });
      expect(pleth).toMatchObject({ kind: "pleth", speedMmPerS: speed });
      const slow = {
        ...monitorD3FactoryProfile,
        spo2: { ...monitorD3FactoryProfile.spo2, sweepMmPerS: 12.5 },
      } as const;
      expect(rows({ sweepMmPerS: sweep }, slow)[1]?.speedMmPerS).toBe(speed);
    },
  );

  it("D3-SPO-010 the sweep of the pleth canvas runs at the speed of the setting, sampled at the 100 Hz of the engine", () => {
    render(() => (
      <WaveformSweeps
        rows={rows({ sweepMmPerS: 12.5 })}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
        signals={source(true)}
      />
    ));
    const config = configAt(1);
    expect(config).toMatchObject({ speedMmPerS: 12.5, sampleRateHz: 100, colour: FULL.spo2 });
  });

  it("D3-SPO-009 the pleth canvas samples the pleth while the row has its signal: 60 percent of the row high at a perfusion index of 4 percent, clipped by the row", () => {
    render(() => (
      <WaveformSweeps
        rows={rows()}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
        signals={source(true)}
      />
    ));
    const config = configAt(1);
    const values = config.sample(10_000, 500);
    expect(Math.max(...values) - Math.min(...values)).toBeCloseTo(0.6 * 130, 0);
    expect(config.mapping).toMatchObject({ minY: 0, maxY: 129, baselineY: 64, gainPxPerUnit: 1 });
  });

  it("D3-SPO-005 D3-SPO-006 without the pleth in the history of the row the canvas samples the flat line", () => {
    render(() => (
      <WaveformSweeps
        rows={rows()}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
        signals={source(false)}
      />
    ));
    const config = configAt(1);
    expect(config.sample(10_000, 500).every((value) => value === 0)).toBe(true);
  });

  it("D3-SPO-005 a screen without a source writes the flat line in the SpO2 colour, as before the channels", () => {
    const scheduler = new ManualScheduler();
    render(() => (
      <WaveformSweeps
        rows={rows()}
        colours={FULL}
        clock={createFakeClock(2000)}
        scheduler={scheduler}
      />
    ));
    const [, pleth] = recordedCanvases();
    expect(pleth?.context.strokeColours.length).toBeGreaterThan(0);
    expect(pleth?.context.strokeColours.every((colour) => colour === FULL.spo2)).toBe(true);
  });

  it("D3-SPO-009 the pleth row is never drawn as an area: no fill, whatever the CO2 wave type", () => {
    const scheduler = new ManualScheduler();
    const clock = createFakeClock(0);
    render(() => (
      <WaveformSweeps
        rows={rows()}
        colours={FULL}
        clock={clock}
        scheduler={scheduler}
        signals={source(true)}
      />
    ));
    clock.advanceBy(3000);
    scheduler.fire();
    const [, pleth] = recordedCanvases();
    expect(pleth?.context.fillColours).toEqual([]);
  });
});
