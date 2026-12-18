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

import type { Co2Settings } from "../monitoring/co2-settings.js";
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

const KPA: MonitorD3SetupProfile = {
  ...monitorD3FactoryProfile,
  co2: { ...monitorD3FactoryProfile.co2, unit: "kPa" },
};

/** The rows of Monitor mode with CO2 settings in force; the CO2 row is the third one. */
function rows(
  co2: Partial<Co2Settings> = {},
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
    { ...input, co2: { ...input.co2, ...co2 } },
    translator(),
    () => 0,
  );
}

/** A source with a patient and the capnogram on or off from 0. */
function source(on: boolean, etco2 = 40): SignalSource {
  const patient = patientWith({ vitals: { etco2, rr: 12 } });
  const gate = on ? withGate(GATE_OFF, true, 0) : GATE_OFF;
  return { patient: () => patient, gate: () => gate };
}

/** The scale texts of a CO2 row as the labels draw them. */
function scaleTexts(view: readonly RowView[]): readonly string[] {
  const root = render(() => (
    <svg>
      <WaveformLabels rows={view} colours={FULL} />
    </svg>
  )).container;
  const texts = [
    ...allByTestId(root, "co2-scale-top-number").map((node) => node.textContent),
    ...allByTestId(root, "co2-scale-zero-number").map((node) => node.textContent),
  ];
  cleanup();
  return texts;
}

describe("MonitorD3 capnogram row", () => {
  it("D3-CO2-008 the row is labelled CO2 at x 8 in the CO2 colour with the scale top and 0", () => {
    const root = render(() => (
      <svg>
        <WaveformLabels rows={rows()} colours={FULL} />
      </svg>
    )).container;
    const name = allByTestId(root, "row-name").at(-1);
    expect(name?.textContent).toBe("CO2");
    expect(name?.getAttribute("fill")).toBe(FULL.co2);
    expect(name?.getAttribute("x")).toBe("8");
    expect(scaleTexts(rows())).toEqual(["50", "0"]);
  });

  it.each([15, 20, 25, 40, 50, 60, 80] as const)(
    "D3-CO2-011 with mmHg the scale %i is the label of the scale top and the line is at row top + 16",
    (scale) => {
      const [, , co2] = rows({ scale });
      expect(co2?.co2).toMatchObject({ topText: String(scale), zeroText: "0", topMmHg: scale });
      expect(co2?.co2?.topLineY).toBe((co2?.box.top ?? 0) + 16);
      expect(scaleTexts(rows({ scale }))).toEqual([String(scale), "0"]);
    },
  );

  it.each([
    [2, "2.0"],
    [2.5, "2.5"],
    [3.5, "3.5"],
    [5, "5.0"],
    [7, "7.0"],
    [8, "8.0"],
    [10, "10.0"],
  ] as const)(
    "D3-CO2-011 D3-CO2-012 with kPa the scale %f is written %s and its top is %f kPa in mmHg",
    (scale, text) => {
      const [, , co2] = rows({ scale }, KPA);
      expect(co2?.co2?.topText).toBe(text);
      expect(co2?.co2?.topMmHg).toBeCloseTo(scale / 0.1333, 6);
      expect(scaleTexts(rows({ scale }, KPA))).toEqual([text, "0"]);
    },
  );

  it.each([
    [6.25, 33],
    [12.5, 66],
    [25, 132],
  ] as const)(
    "D3-CO2-010 the Sweep %f mm/s sets the speed of the row and the sample rate of its sweep: one sample per px, %i Hz",
    (sweep, rate) => {
      render(() => (
        <WaveformSweeps
          rows={rows({ sweepMmPerS: sweep })}
          colours={FULL}
          clock={createFakeClock(0)}
          scheduler={new ManualScheduler()}
          signals={source(true)}
        />
      ));
      expect(rows({ sweepMmPerS: sweep })[2]?.speedMmPerS).toBe(sweep);
      expect(configAt(2)).toMatchObject({
        speedMmPerS: sweep,
        sampleRateHz: rate,
        colour: FULL.co2,
      });
    },
  );

  it("D3-SCR-034 OQ-2408 D3-CO2-008 the canvas samples the capnogram against the scale lines: the plateau at EtCO2 and the clip at the scale top line", () => {
    render(() => (
      <WaveformSweeps
        rows={rows()}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
        signals={source(true, 80)}
      />
    ));
    const config = configAt(2);
    const values = config.sample(10_000, 33 * 15);
    // Row 306..424 (119 px): the zero line at 105, the scale top at 16, so 89 px for 50 mmHg.
    expect(config.mapping).toMatchObject({ baselineY: 105, gainPxPerUnit: 1 });
    expect(Math.max(...values)).toBeCloseTo(89, 5);
  });

  it("D3-CO2-002 D3-CO2-003 D3-CO2-005 D3-CO2-007 the canvas samples the zero line where the history has no capnogram", () => {
    render(() => (
      <WaveformSweeps
        rows={rows()}
        colours={FULL}
        clock={createFakeClock(0)}
        scheduler={new ManualScheduler()}
        signals={source(false)}
      />
    ));
    const config = configAt(2);
    expect(config.sample(10_000, 400).every((value) => value === 0)).toBe(true);
  });

  it("D3-CO2-009 Wave Type Fill fills the area under the trace in the CO2 colour and Draw does not", () => {
    for (const [waveType, filled] of [
      ["fill", true],
      ["draw", false],
    ] as const) {
      const scheduler = new ManualScheduler();
      const clock = createFakeClock(0);
      render(() => (
        <WaveformSweeps
          rows={rows({ waveType })}
          colours={FULL}
          clock={clock}
          scheduler={scheduler}
          signals={source(true)}
        />
      ));
      for (let step = 0; step < 20; step += 1) {
        clock.advanceBy(400);
        scheduler.fire();
      }
      const co2 = recordedCanvases().at(-1);
      expect((co2?.context.fillColours.length ?? 0) > 0, waveType).toBe(filled);
      if (filled) {
        expect(co2?.context.fillColours.every((colour) => colour === FULL.co2)).toBe(true);
      }
      cleanup();
      installCanvasStub();
    }
  });

  it("D3-CO2-009 a row that changes its wave type gets a new configuration and the other canvases keep theirs", () => {
    const view = rows({ waveType: "fill" });
    expect(view[2]?.fill).toBe(true);
    expect(view[0]?.fill).toBe(false);
    expect(view[1]?.fill).toBe(false);
    expect(rows({ waveType: "draw" })[2]?.fill).toBe(false);
  });
});
