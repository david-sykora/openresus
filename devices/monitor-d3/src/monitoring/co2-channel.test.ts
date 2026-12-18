import { describe, expect, it } from "vitest";

import {
  CO2_STARTUP_MS,
  CO2_ZEROING_MS,
  IDLE_CO2,
  advanceCo2,
  co2Deadline,
  co2PhaseOf,
  freshCo2,
  onBreathEnd,
} from "./co2-channel.js";
import { gateOnAt } from "./gate.js";

import type { BreathValues, Co2Channel } from "./co2-channel.js";
import type { Co2Settings } from "./co2-settings.js";

const MEASURE: Co2Settings = {
  sweepMmPerS: 6.25,
  scale: 50,
  apneaTimeS: 20,
  waveType: "draw",
  operatingMode: "measure",
};
const STANDBY: Co2Settings = { ...MEASURE, operatingMode: "standby" };
const BREATH: BreathValues = { etco2: 38.4, rr: 12.2, fi: 0.4, riseAt: 31_000 };

/** A module that started at 0 and has a line attached from the start; the look at `at`. */
function looked(state: Co2Channel, at: number, lineOn = true, settings = MEASURE): Co2Channel {
  return advanceCo2(state, { lineOn, compressionEtco2: undefined }, settings, at);
}

/** The look at `at` at a patient who does not breathe and whose compressions bring `etco2`. */
function compressed(state: Co2Channel, at: number, etco2 = 14.6, lineOn = true): Co2Channel {
  return advanceCo2(state, { lineOn, compressionEtco2: etco2 }, MEASURE, at);
}

/** A module past its start-up and zeroing (30 s) with a line attached since the start. */
function measuring(settings = MEASURE): Co2Channel {
  const started = looked(freshCo2(0), 0, true, settings);
  return looked(started, CO2_STARTUP_MS + CO2_ZEROING_MS, true, settings);
}

describe("MonitorD3 CO2 channel: start-up and zeroing", () => {
  it("D3-CO2-002 the module starts for 20 s from the switch-on: 19 999 ms start-up, 20 000 ms zeroing", () => {
    expect(CO2_STARTUP_MS).toBe(20_000);
    const state = looked(freshCo2(0), 0);
    expect(co2PhaseOf(state, 19_999)).toBe("startup");
    expect(co2PhaseOf(state, 20_000)).toBe("zeroing");
    expect(looked(state, 19_999).phase).toBe("startup");
    expect(looked(state, 20_000).phase).toBe("zeroing");
  });

  it("D3-CO2-003 the first zeroing lasts 10 s after the start-up: 29 999 ms zeroing, 30 000 ms measuring", () => {
    expect(CO2_ZEROING_MS).toBe(10_000);
    const state = looked(freshCo2(0), 0);
    expect(co2PhaseOf(state, 29_999)).toBe("zeroing");
    expect(co2PhaseOf(state, 30_000)).toBe("measuring");
  });

  it("D3-CO2-002 D3-CO2-003 the line is flat and the values are none through the start-up and the zeroing, a breath counts for nothing", () => {
    let state = looked(freshCo2(0), 0);
    state = onBreathEnd(state, BREATH, 10_000);
    expect(state.etco2).toBeUndefined();
    state = looked(state, 25_000);
    state = onBreathEnd(state, BREATH, 25_000);
    expect(state.etco2).toBeUndefined();
    expect(gateOnAt(state.gate, 25_000)).toBe(false);
  });

  it("D3-CO2-003 a line attached after the start-up zeroes for 10 s: values only after it, 9 999 ms zeroing, 10 000 ms measuring", () => {
    let state = looked(freshCo2(0), 0, false);
    state = looked(state, 40_000, false);
    state = looked(state, 50_000, true);
    expect(co2PhaseOf(state, 59_999)).toBe("zeroing");
    expect(co2PhaseOf(state, 60_000)).toBe("measuring");
    expect(onBreathEnd(state, BREATH, 55_000).etco2).toBeUndefined();
    expect(onBreathEnd(looked(state, 62_000), { ...BREATH, riseAt: 60_000 }, 62_000).etco2).toBe(
      38,
    );
  });

  it("D3-CO2-003 a line attached during the start-up adds no zeroing: the module zeroes once, from 20 s to 30 s", () => {
    let state = looked(freshCo2(0), 0, false);
    state = looked(state, 5000, true);
    expect(state.zeroFrom).toBe(20_000);
    expect(state.zeroUntil).toBe(30_000);
  });

  it("D3-CO2-003 OQ-2432 a line attached during the first zeroing does not restart it", () => {
    let state = looked(freshCo2(0), 0, false);
    state = looked(state, 25_000, true);
    expect(state.zeroFrom).toBe(20_000);
    expect(state.zeroUntil).toBe(30_000);
  });

  it("D3-CO2-005 with the line off the module measures nothing: no values, a flat line and no apnea", () => {
    let state = looked(freshCo2(0), 0, false);
    state = looked(state, 35_000, false);
    state = onBreathEnd(state, BREATH, 36_000);
    expect(state.etco2).toBeUndefined();
    expect(state.apnea).toBe(false);
    expect(gateOnAt(state.gate, 36_000)).toBe(false);
  });
});

describe("MonitorD3 CO2 channel: breaths, values and apnea", () => {
  it("D3-CO2-006 D3-CO2-004 the values appear at the end of the first breath after the zeroing: EtCO2 and awRR rounded, FiCO2 from the capnogram", () => {
    const state = measuring();
    expect(state.etco2).toBeUndefined();
    expect(gateOnAt(state.gate, 30_000)).toBe(true);
    const breath = onBreathEnd(state, BREATH, 33_000);
    expect(breath).toMatchObject({ etco2: 38, awrr: 12, fi: 0, valuesSince: 33_000 });
  });

  it("D3-CO2-006 OQ-2432 a breath that rose before the zeroing ended counts for nothing, one that rose at 30 000 ms counts (the edge)", () => {
    const state = measuring();
    expect(onBreathEnd(state, { ...BREATH, riseAt: 29_999 }, 33_000)).toBe(state);
    expect(onBreathEnd(state, { ...BREATH, riseAt: 25_000 }, 33_000).etco2).toBeUndefined();
    expect(onBreathEnd(state, { ...BREATH, riseAt: 30_000 }, 33_000)).toMatchObject({
      etco2: 38,
      valuesSince: 33_000,
    });
  });

  it("D3-CO2-006 OQ-2432 after a line put on later the first breath that rose after its zeroing counts", () => {
    const off = looked(measuring(), 40_000, false);
    const on = looked(off, 50_000, true);
    expect(on.zeroUntil).toBe(60_000);
    const during = looked(on, 62_000);
    expect(onBreathEnd(during, { ...BREATH, riseAt: 59_999 }, 62_000)).toBe(during);
    expect(onBreathEnd(during, { ...BREATH, riseAt: 60_000 }, 62_000).etco2).toBe(38);
  });

  it("D3-CO2-004 each breath updates the values, and the moment they became valid stays", () => {
    let state = onBreathEnd(measuring(), BREATH, 33_000);
    state = onBreathEnd(state, { etco2: 41.6, rr: 13.6, fi: 1.2, riseAt: 36_000 }, 38_000);
    expect(state).toMatchObject({ etco2: 42, awrr: 14, fi: 1, valuesSince: 33_000 });
  });

  it("D3-CO2-006 the line taken off gives no values in that frame, the line put on again zeroes and then waits for a breath", () => {
    let state = onBreathEnd(measuring(), BREATH, 33_000);
    state = looked(state, 34_000, false);
    expect(state).toMatchObject({ etco2: undefined, awrr: undefined, fi: undefined });
    expect(gateOnAt(state.gate, 34_000)).toBe(false);
    state = looked(state, 40_000, true);
    expect(state.phase).toBe("zeroing");
    expect(gateOnAt(state.gate, 40_000)).toBe(false);
  });

  it("D3-CO2-007 no breath for Apnea Time shows 0 for awRR and EtCO2: 19 999 ms the values, 20 000 ms zero and a flat line", () => {
    const state = onBreathEnd(measuring(), BREATH, 33_000);
    const before = looked(state, 52_999);
    expect(before).toMatchObject({ etco2: 38, awrr: 12, apnea: false });
    expect(co2Deadline(before, 52_999)).toBe(53_000);
    const after = looked(before, 53_000);
    expect(after).toMatchObject({ etco2: 0, awrr: 0, apnea: true, fi: 0 });
    expect(gateOnAt(after.gate, 52_999)).toBe(true);
    expect(gateOnAt(after.gate, 53_000)).toBe(false);
  });

  it("D3-CO2-007 the apnea needs a breath measured since the switch-on: none, none ever", () => {
    const state = looked(measuring(), 500_000);
    expect(state.apnea).toBe(false);
    expect(state.etco2).toBeUndefined();
  });

  it("D3-CO2-007 the values return at the end of the next breath and the line runs again from it", () => {
    let state = onBreathEnd(measuring(), BREATH, 33_000);
    state = looked(state, 60_000);
    expect(state.apnea).toBe(true);
    state = onBreathEnd(state, { etco2: 36.2, rr: 11.4, fi: 0, riseAt: 60_000 }, 62_000);
    expect(state).toMatchObject({ etco2: 36, awrr: 11, apnea: false, apneaFromAt: 62_000 });
    expect(gateOnAt(state.gate, 61_999)).toBe(false);
    expect(gateOnAt(state.gate, 62_000)).toBe(true);
  });

  it.each([10, 15, 20, 25, 30, 35, 40] as const)(
    "D3-CO2-016 D3-CO2-007 with Apnea Time %s s the apnea display begins that long after the last breath",
    (seconds) => {
      const settings: Co2Settings = { ...MEASURE, apneaTimeS: seconds };
      const state = onBreathEnd(measuring(settings), BREATH, 33_000);
      expect(looked(state, 33_000 + seconds * 1000 - 1, true, settings).apnea).toBe(false);
      expect(looked(state, 33_000 + seconds * 1000, true, settings).apnea).toBe(true);
    },
  );

  it("D3-CO2-007 a change of Apnea Time applies from the next look: the edge moves with it", () => {
    const state = onBreathEnd(measuring(), BREATH, 33_000);
    const shorter = looked(state, 44_000, true, { ...MEASURE, apneaTimeS: 10 });
    expect(shorter.apnea).toBe(true);
    expect(co2Deadline(looked(state, 34_000, true, { ...MEASURE, apneaTimeS: 40 }), 34_000)).toBe(
      73_000,
    );
  });
});

describe("MonitorD3 CO2 channel: the line taken off", () => {
  it("D3-CO2-007 D3-CO2-005 the apnea time goes on with the line off: 19 999 ms after the last breath no apnea, 20 000 ms the apnea, no value and a flat line", () => {
    const state = looked(onBreathEnd(measuring(), BREATH, 33_000), 40_000, false);
    expect(co2Deadline(state, 40_000)).toBe(53_000);
    expect(looked(state, 52_999, false).apnea).toBe(false);
    const after = looked(state, 53_000, false);
    expect(after).toMatchObject({ apnea: true, etco2: undefined, awrr: undefined, fi: undefined });
    expect(gateOnAt(after.gate, 53_000)).toBe(false);
    expect(co2Deadline(after, 53_000)).toBeUndefined();
  });

  it("D3-CO2-007 an apnea that began stays while the line is off, through the zeroing of the next attach and until the next breath", () => {
    let state = looked(onBreathEnd(measuring(), BREATH, 33_000), 53_000);
    state = looked(state, 54_000, false);
    expect(state).toMatchObject({ apnea: true, etco2: undefined });
    state = looked(state, 60_000, true);
    expect(state).toMatchObject({ phase: "zeroing", apnea: true, etco2: undefined });
    state = looked(state, 70_000, true);
    expect(state).toMatchObject({ phase: "measuring", apnea: true, etco2: 0, awrr: 0 });
    state = onBreathEnd(state, { ...BREATH, riseAt: 71_000 }, 73_000);
    expect(state).toMatchObject({ apnea: false, etco2: 38, awrr: 12 });
  });

  it("D3-CO2-007 OQ-2184 OQ-2492 a line put on again before the apnea counts from the end of its zeroing: 19 999 ms none, 20 000 ms the apnea", () => {
    let state = looked(onBreathEnd(measuring(), BREATH, 33_000), 40_000, false);
    state = looked(state, 45_000, true);
    expect(state.zeroUntil).toBe(55_000);
    state = looked(state, 55_000);
    expect(looked(state, 74_999).apnea).toBe(false);
    expect(looked(state, 75_000).apnea).toBe(true);
  });

  it("D3-CO2-007 a line taken off before any breath was measured gives no apnea", () => {
    expect(looked(looked(measuring(), 40_000, false), 500_000, false).apnea).toBe(false);
  });
});

describe("MonitorD3 CO2 channel: compressions without breaths", () => {
  it("D3-CO2-013 EtCO2 follows the CO2 of the compressions and the capnogram is drawn, awRR has no value without a breath", () => {
    const state = compressed(measuring(), 31_000);
    expect(state).toMatchObject({ etco2: 15, awrr: undefined, apnea: false, valuesSince: 31_000 });
    expect(compressed(state, 32_000, 21.2).etco2).toBe(21);
    expect(gateOnAt(state.gate, 31_000)).toBe(true);
  });

  it("D3-CO2-007 D3-CO2-013 compressions are no breaths: the apnea comes Apnea Time after the first CO2, awRR is 0, EtCO2 and the capnogram stay", () => {
    const first = compressed(measuring(), 31_000);
    expect(co2Deadline(first, 31_000)).toBe(51_000);
    expect(compressed(first, 50_999).apnea).toBe(false);
    const after = compressed(first, 51_000);
    expect(after).toMatchObject({ apnea: true, etco2: 15, awrr: 0 });
    expect(gateOnAt(after.gate, 51_000)).toBe(true);
  });

  it("D3-CO2-007 D3-CO2-013 after the last breath the apnea time goes on through the compressions", () => {
    const state = compressed(onBreathEnd(measuring(), BREATH, 33_000), 40_000);
    expect(state).toMatchObject({ etco2: 15, awrr: 12, apnea: false });
    expect(compressed(state, 53_000)).toMatchObject({ etco2: 15, awrr: 0, apnea: true });
  });

  it("D3-CO2-007 D3-CO2-013 when the compressions stop during an apnea EtCO2 is 0 and the line runs flat", () => {
    const state = looked(compressed(compressed(measuring(), 31_000), 51_000), 55_000);
    expect(state).toMatchObject({ etco2: 0, awrr: 0, apnea: true });
    expect(gateOnAt(state.gate, 54_999)).toBe(true);
    expect(gateOnAt(state.gate, 55_000)).toBe(false);
  });

  it("D3-CO2-005 D3-CO2-013 without the line and during the zeroing the compressions give no value", () => {
    expect(compressed(measuring(), 31_000, 14.6, false).etco2).toBeUndefined();
    const zeroing = compressed(looked(freshCo2(0), 0), 25_000);
    expect(zeroing).toMatchObject({ phase: "zeroing", etco2: undefined, apneaFromAt: undefined });
  });
});

describe("MonitorD3 CO2 channel: Operating Mode", () => {
  it("D3-CO2-015 OQ-2183 Standby gives no values, a flat line and no apnea detection", () => {
    let state = onBreathEnd(measuring(), BREATH, 33_000);
    state = looked(state, 34_000, true, STANDBY);
    expect(state).toMatchObject({
      standby: true,
      etco2: undefined,
      apnea: false,
      phase: "standby",
    });
    expect(gateOnAt(state.gate, 34_000)).toBe(false);
    expect(onBreathEnd(state, BREATH, 35_000).etco2).toBeUndefined();
    expect(looked(state, 500_000, true, STANDBY).apnea).toBe(false);
    expect(co2Deadline(state, 34_000)).toBeUndefined();
  });

  it("D3-CO2-015 D3-CO2-002 back to Measure runs the start-up again, then the zeroing: 19 999 ms and 20 000 ms after the change", () => {
    let state = looked(measuring(), 40_000, true, STANDBY);
    state = looked(state, 50_000, true, MEASURE);
    expect(state.phase).toBe("startup");
    expect(co2PhaseOf(state, 69_999)).toBe("startup");
    expect(co2PhaseOf(state, 70_000)).toBe("zeroing");
    expect(co2PhaseOf(state, 80_000)).toBe("measuring");
  });

  it("D3-CO2-015 a module that starts in Standby stays idle until Measure", () => {
    expect(IDLE_CO2.standby).toBe(true);
    expect(freshCo2(5000, true).startAt).toBeUndefined();
    expect(co2PhaseOf(freshCo2(5000, true), 6000)).toBe("standby");
  });

  it("D3-CO2-002 the next edges are the end of the start-up, the end of the zeroing and the apnea edge, the nearest first", () => {
    const state = freshCo2(1000);
    expect(co2Deadline(state, 1000)).toBe(21_000);
    expect(co2Deadline(state, 21_000)).toBe(31_000);
    expect(co2Deadline(state, 31_000)).toBeUndefined();
  });
});
