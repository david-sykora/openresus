import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import { CAPNOGRAM_SAMPLE_RATE_HZ, PLETH_SAMPLE_RATE_HZ } from "@openresus/waveforms";

import { GATE_OFF, withGate } from "../monitoring/gate.js";
import { patientWith } from "../monitoring/patient.test-support.js";
import { layoutOf } from "./mode-layout.js";
import { ecgRowsOf, translator } from "./screen.test-support.js";
import {
  PLETH_FULL_PERCENT,
  PLETH_PEAK_SHARE,
  createCapnogramSampler,
  createPlethSampler,
  createRowSampler,
} from "./signal-sampler.js";
import { monitorWavesOf, rowViewsOf } from "./wave-rows.js";

import type { Gate } from "../monitoring/gate.js";
import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { SignalSource } from "./signal-sampler.js";

const ON_FROM_ZERO: Gate = withGate(GATE_OFF, true, 0);

/** A source with a patient and the same history for both rows. */
function sourceOf(overrides: PatientOverrides, gate: Gate = ON_FROM_ZERO): SignalSource {
  const patient = patientWith(overrides);
  return { patient: () => patient, gate: () => gate };
}

/** Five seconds of a sampler from 10 s on. */
function fiveSeconds(
  sample: (t0: number, count: number) => readonly number[],
  rateHz: number,
): readonly number[] {
  return sample(10_000, 5 * rateHz);
}

describe("MonitorD3 pleth sampler", () => {
  it.each([
    [10, 1],
    [4, 1],
    [2, 1],
    [1, 0.5],
    [0.5, 0.25],
  ] as const)(
    "D3-SPO-009 OQ-2166 with a perfusion index of %f percent the pulse is %f of the full height: 60 percent of the row at 2 percent or more, in proportion below",
    (index, share) => {
      const height = 130;
      const values = fiveSeconds(
        createPlethSampler(sourceOf({ vitals: { perfusionIndex: index } }), height),
        PLETH_SAMPLE_RATE_HZ,
      );
      expect(PLETH_PEAK_SHARE).toBe(0.6);
      expect(PLETH_FULL_PERCENT).toBe(2);
      const pulse = Math.max(...values) - Math.min(...values);
      expect(pulse).toBeCloseTo(0.6 * height * share, 0);
    },
  );

  it("D3-SPO-009 OQ-2433 the pleth is centred on the baseline of the row: the foot is as far below it as the peak is above", () => {
    const values = fiveSeconds(
      createPlethSampler(sourceOf({ vitals: { perfusionIndex: 4 } }), 100),
      PLETH_SAMPLE_RATE_HZ,
    );
    expect(Math.max(...values)).toBeCloseTo(30, 0);
    expect(Math.min(...values)).toBeCloseTo(-30, 5);
  });

  it("D3-SPO-009 a perfusion index of 0 or none gives the baseline, a rhythm without output too", () => {
    for (const index of [0, null] as const) {
      const values = fiveSeconds(
        createPlethSampler(sourceOf({ vitals: { perfusionIndex: index } }), 100),
        PLETH_SAMPLE_RATE_HZ,
      );
      expect(values.every((value) => value === 0)).toBe(true);
    }
  });

  it("D3-SPO-005 D3-SPO-006 the times without the pleth in the history are the flat line at the baseline", () => {
    const gate = withGate(withGate(GATE_OFF, true, 11_000), false, 13_000);
    const values = createPlethSampler(sourceOf({ vitals: { perfusionIndex: 4 } }, gate), 100)(
      10_000,
      500,
    );
    const at = (ms: number): readonly number[] =>
      values.slice((ms - 10_000) / 10, (ms - 10_000) / 10 + 100);
    expect(at(10_000).every((value) => value === 0)).toBe(true);
    expect(at(13_000).every((value) => value === 0)).toBe(true);
    expect(values.slice(100, 300).some((value) => value !== 0)).toBe(true);
  });

  it("D3-SPO-005 without a patient the pleth row writes the flat line", () => {
    const source: SignalSource = { patient: () => undefined, gate: () => ON_FROM_ZERO };
    const values = createPlethSampler(source, 100)(10_000, 100);
    expect(values).toHaveLength(100);
    expect(values.every((value) => value === 0)).toBe(true);
  });

  it("D3-SPO-009 any window of the pleth gives the same samples when asked in parts", () => {
    const sample = createPlethSampler(sourceOf({ vitals: { perfusionIndex: 3 } }), 120);
    const whole = sample(10_000, 200);
    const parts = [...sample(10_000, 80), ...sample(10_800, 120)];
    expect(parts.map((value) => Number(value.toFixed(4)))).toEqual(
      whole.map((value) => Number(value.toFixed(4))),
    );
  });

  it("D3-CO2-013 compressions give pleth pulses during CPR even at a small perfusion index", () => {
    const values = fiveSeconds(
      createPlethSampler(
        sourceOf({
          vitals: { perfusionIndex: 0.4 },
          flags: { cprInProgress: true, cprQuality: 1 },
        }),
        100,
      ),
      PLETH_SAMPLE_RATE_HZ,
    );
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0);
  });
});

describe("MonitorD3 capnogram sampler", () => {
  const scale = { topMmHg: 50, pxPerMmHg: 2, sampleRateHz: 33 };

  it("D3-CO2-008 a cycle per breath at the server rr rises to a plateau at the server etco2 and falls to 0: px are mmHg times the px per mmHg", () => {
    const values = createCapnogramSampler(sourceOf({ vitals: { etco2: 38, rr: 12 } }), scale)(
      10_000,
      33 * 15,
    );
    expect(Math.max(...values)).toBeCloseTo(38 * 2, 0);
    expect(Math.min(...values)).toBe(0);
    const above = values.filter((value) => value > 38 * 2 * 0.5).length / 33;
    expect(above).toBeGreaterThan(3);
    expect(above).toBeLessThan(10);
  });

  it("D3-CO2-008 OQ-2434 values above the scale are clipped at the scale top", () => {
    const values = createCapnogramSampler(sourceOf({ vitals: { etco2: 80, rr: 12 } }), scale)(
      10_000,
      33 * 15,
    );
    expect(Math.max(...values)).toBe(50 * 2);
  });

  it("D3-CO2-011 the scale decides the height: the same EtCO2 is drawn twice as high on a scale half as large", () => {
    const high = createCapnogramSampler(sourceOf({ vitals: { etco2: 20, rr: 12 } }), {
      ...scale,
      topMmHg: 50,
      pxPerMmHg: 2,
    })(10_000, 33 * 15);
    const low = createCapnogramSampler(sourceOf({ vitals: { etco2: 20, rr: 12 } }), {
      ...scale,
      topMmHg: 25,
      pxPerMmHg: 4,
    })(10_000, 33 * 15);
    expect(Math.max(...low)).toBeCloseTo(2 * Math.max(...high), 5);
  });

  it("D3-CO2-002 D3-CO2-003 D3-CO2-005 D3-CO2-007 the times without the capnogram in the history are the flat line at zero", () => {
    const gate = withGate(withGate(GATE_OFF, true, 12_000), false, 20_000);
    const sample = createCapnogramSampler(sourceOf({ vitals: { etco2: 38, rr: 12 } }, gate), scale);
    const values = sample(10_000, 33 * 15);
    const slice = (from: number, to: number): readonly number[] =>
      values.slice(
        Math.round(((from - 10_000) * 33) / 1000),
        Math.round(((to - 10_000) * 33) / 1000),
      );
    expect(slice(10_000, 11_900).every((value) => value === 0)).toBe(true);
    expect(slice(20_100, 25_000).every((value) => value === 0)).toBe(true);
    expect(slice(12_000, 20_000).some((value) => value > 0)).toBe(true);
  });

  it("D3-CO2-008 a patient without a respiratory rate or EtCO2 gives the zero line, and no patient too", () => {
    for (const vitals of [
      { etco2: 38, rr: 0 },
      { etco2: null, rr: null },
    ] as const) {
      const values = createCapnogramSampler(sourceOf({ vitals }), scale)(10_000, 99);
      expect(values.every((value) => value === 0)).toBe(true);
    }
    const source: SignalSource = { patient: () => undefined, gate: () => ON_FROM_ZERO };
    expect(createCapnogramSampler(source, scale)(10_000, 33).every((value) => value === 0)).toBe(
      true,
    );
  });

  it("D3-CO2-013 during CPR the capnogram carries oscillations that follow the server", () => {
    const calm = createCapnogramSampler(sourceOf({ vitals: { etco2: 30, rr: 10 } }), scale)(
      10_000,
      33 * 12,
    );
    const cpr = createCapnogramSampler(
      sourceOf({
        vitals: { etco2: 30, rr: 10 },
        flags: { cprInProgress: true, cprQuality: 1 },
      }),
      scale,
    )(10_000, 33 * 12);
    expect(cpr.join()).not.toBe(calm.join());
  });
});

describe("MonitorD3 sampler of a row view", () => {
  /** The rows of Monitor mode on the factory profile with the CO2 scale and wave type of a test. */
  function rows(
    co2: Partial<typeof monitorD3FactoryProfile.co2> = {},
  ): ReturnType<typeof rowViewsOf> {
    const profile = { ...monitorD3FactoryProfile, co2: { ...monitorD3FactoryProfile.co2, ...co2 } };
    const layout = layoutOf({
      mode: "monitor",
      monitorPara: "off",
      wave2: monitorWavesOf(profile).wave2,
      panelOpen: false,
    });
    return rowViewsOf(layout, profile, ecgRowsOf(profile), translator(), () => 0);
  }

  const source = sourceOf({ vitals: { etco2: 40, rr: 12, perfusionIndex: 4 } });

  it("D3-SPO-009 D3-CO2-008 a pleth row and a capnogram row get a sampler, an ECG row does not", () => {
    const [ecg, pleth, co2] = rows();
    expect(ecg && createRowSampler(ecg, source)).toBeUndefined();
    expect(pleth && createRowSampler(pleth, source)).toBeTypeOf("function");
    expect(co2 && createRowSampler(co2, source)).toBeTypeOf("function");
  });

  it("D3-SCR-034 OQ-2408 D3-CO2-008 D3-CO2-011 the capnogram of a row is drawn against its scale lines: 40 mmHg on the 50 scale of a 119 px row fills 40/50 of the 89 px from the zero line (row bottom - 13) to the scale top line (row top + 16)", () => {
    const co2 = rows()[2];
    const sample = co2 === undefined ? undefined : createRowSampler(co2, source);
    const values = sample?.(10_000, 33 * 15) ?? [];
    // Zero line at row bottom - 13 (offset 105), scale top at row top + 16: 89 px for 50 mmHg (D3-SCR-034).
    expect(Math.max(...values)).toBeCloseTo((89 / 50) * 40, 0);
  });

  it("D3-CO2-012 D3-CO2-011 a kPa scale is converted to mmHg for the clip: 2.0 kPa clips at 15 mmHg", () => {
    const co2 = rows({ unit: "kPa", scaleKpa: 2 })[2];
    const sample = co2 === undefined ? undefined : createRowSampler(co2, source);
    const values = sample?.(10_000, 33 * 15) ?? [];
    expect(Math.max(...values)).toBeCloseTo(89, 5);
  });

  it("D3-CO2-010 the capnogram is sampled at one sample per px of the sweep, at least the rate of the engine", () => {
    expect(CAPNOGRAM_SAMPLE_RATE_HZ).toBe(20);
    const co2 = rows({ sweepMmPerS: 25 })[2];
    expect(co2?.speedMmPerS).toBe(25);
  });
});
