import { describe, expect, it } from "vitest";

import {
  FRESH_SPO2,
  PLETH_START_MS,
  SPO2_VALUES_MS,
  advanceSpo2,
  plethRunning,
  spo2Deadline,
  spo2Message,
  spo2Stars,
} from "./spo2-channel.js";

import type { Spo2Channel, Spo2Input, Spo2Signal } from "./spo2-channel.js";

const SIGNAL: Spo2Signal = { perfusionIndex: 4, motion: false, pulsePresent: true };

function input(overrides: Partial<Spo2Input> = {}): Spo2Input {
  return { probeOn: true, spo2: 97, hr: 72, signal: SIGNAL, averagingS: 8, ...overrides };
}

/** Looks at the channel once per second from `fromMs` to `toMs`, with the input of each second. */
function run(
  state: Spo2Channel,
  fromMs: number,
  toMs: number,
  inputAt: (atMs: number) => Spo2Input = () => input(),
): Spo2Channel {
  let current = state;
  for (let at = fromMs; at <= toMs; at += 1000) {
    current = advanceSpo2(current, inputAt(at), at);
  }
  return current;
}

describe("MonitorB8 SpO2 channel: probe, samples and values", () => {
  it("B8-SPO-003 the values appear 8 s after the probe is put on and not before; the pleth starts 2 s after", () => {
    const state = run(FRESH_SPO2, 0, 7000);
    expect(state.values.spo2).toBeUndefined();
    expect(plethRunning(state, PLETH_START_MS - 1)).toBe(false);
    expect(plethRunning(state, PLETH_START_MS)).toBe(true);
    const shown = advanceSpo2(state, input(), SPO2_VALUES_MS);
    expect(shown.values).toEqual({ spo2: 97, pr: 72 });
    expect(shown.seen).toBe(true);
  });

  it("B8-SPO-002 OQ-1444 the values are redrawn once per second: a look between two samples changes nothing", () => {
    const state = run(FRESH_SPO2, 0, 8000);
    const between = advanceSpo2(state, input({ spo2: 80, hr: 100 }), 8500);
    expect(between.values).toEqual({ spo2: 97, pr: 72 });
    const next = advanceSpo2(between, input({ spo2: 80, hr: 100 }), 9000);
    expect(next.values.spo2).toBeLessThan(97);
  });

  it.each([
    [2, 100, 120],
    [4, 99, 119],
    [8, 97, 117],
    [10, 96, 116],
    [12, 95, 115],
    [14, 94, 114],
    [16, 93, 113],
  ])(
    "B8-SPO-002 B8-SPO-024 with Averaging %i s the mean of the 1 s samples at 20 s is SpO2 %i and PR %i (rounded)",
    (averagingS, spo2, pr) => {
      const ramp = (at: number): Spo2Input =>
        input({ spo2: 80 + at / 1000, hr: 100 + at / 1000, averagingS });
      const state = run(FRESH_SPO2, 0, 20_000, ramp);
      expect(state.values).toEqual({ spo2, pr });
    },
  );

  it("B8-SPO-024 a change of the averaging time applies to the next 1 s sample", () => {
    const ramp = (at: number, averagingS: number): Spo2Input =>
      input({ spo2: 80 + at / 1000, hr: 100 + at / 1000, averagingS });
    const state = run(FRESH_SPO2, 0, 20_000, (at) => ramp(at, 8));
    expect(state.values.spo2).toBe(97);
    const looked = advanceSpo2(state, ramp(20_500, 2), 20_500);
    expect(looked.values.spo2).toBe(97);
    const next = advanceSpo2(looked, ramp(21_000, 2), 21_000);
    expect(next.values.spo2).toBe(101);
  });

  it("B8-SPO-002 PR is the server HR only while the patient has a pulse", () => {
    const state = run(FRESH_SPO2, 0, 8000, () =>
      input({ signal: { ...SIGNAL, pulsePresent: false } }),
    );
    expect(state.values).toEqual({ spo2: undefined, pr: undefined });
  });

  it("B8-SPO-012 OQ-1444 without a pulse the values go once the averaging time has passed: the last pulse sample counts for 4 s with Averaging 4 s", () => {
    const withPulse = run(FRESH_SPO2, 0, 20_000, () => input({ averagingS: 4 }));
    expect(withPulse.values.spo2).toBe(97);
    const noPulse = (): Spo2Input =>
      input({ averagingS: 4, signal: { ...SIGNAL, pulsePresent: false } });
    const at23 = run(withPulse, 21_000, 23_000, noPulse);
    expect(at23.values.spo2).toBe(97);
    const at24 = advanceSpo2(at23, noPulse(), 24_000);
    expect(at24.values).toEqual({ spo2: undefined, pr: undefined });
  });

  it("B8-SPO-010 a probe that was never on gives no value, no message and a flat pleth", () => {
    const state = run(FRESH_SPO2, 0, 20_000, () => input({ probeOn: false }));
    expect(state.values.spo2).toBeUndefined();
    expect(state.seen).toBe(false);
    expect(spo2Message(state)).toBeUndefined();
    expect(plethRunning(state, 20_000)).toBe(false);
    expect(spo2Stars(state)).toBe(0);
  });

  it("B8-SPO-011 a probe taken off after a value was shown clears the value and shows Probe off in the same look; put on again the 8 s apply again", () => {
    const state = run(FRESH_SPO2, 0, 10_000);
    expect(state.values.spo2).toBe(97);
    const off = advanceSpo2(state, input({ probeOn: false }), 10_400);
    expect(off.values).toEqual({ spo2: undefined, pr: undefined });
    expect(spo2Message(off)).toBe("probeOff");
    expect(spo2Stars(off)).toBe(0);
    expect(plethRunning(off, 10_400)).toBe(false);
    const on = run(off, 20_000, 26_000);
    expect(on.values.spo2).toBeUndefined();
    expect(spo2Message(on)).toBeUndefined();
    expect(advanceSpo2(on, input(), 28_000).values.spo2).toBe(97);
  });

  it("B8-SPO-011 a probe taken off before any value was shown shows no message", () => {
    const state = run(FRESH_SPO2, 0, 5000);
    const off = advanceSpo2(state, input({ probeOn: false }), 6000);
    expect(spo2Message(off)).toBeUndefined();
  });
});

describe("MonitorB8 SpO2 channel: indicator and messages", () => {
  function shown(signal: Partial<Spo2Signal>): Spo2Channel {
    return run(FRESH_SPO2, 0, 9000, () => input({ signal: { ...SIGNAL, ...signal } }));
  }

  it.each([
    [0.29, 1],
    [0.3, 2],
    [0.99, 2],
    [1, 3],
    [4, 3],
  ])("B8-SPO-004 a perfusion index of %f %% gives %i asterisks", (perfusionIndex, stars) => {
    expect(spo2Stars(shown({ perfusionIndex }))).toBe(stars);
  });

  it("B8-SPO-004 patient motion gives one asterisk and no value no asterisk", () => {
    expect(spo2Stars(shown({ motion: true }))).toBe(1);
    expect(spo2Stars(run(FRESH_SPO2, 0, 3000))).toBe(0);
  });

  it.each<readonly [string, Partial<Spo2Signal>, string | undefined]>([
    ["a pulse and a good signal", {}, undefined],
    ["no pulse", { pulsePresent: false }, "noPulse"],
    ["low perfusion", { perfusionIndex: 0.29 }, "lowPerfusion"],
    ["the boundary 0.3 %", { perfusionIndex: 0.3 }, undefined],
    ["motion", { motion: true }, "spo2Artifact"],
    ["no pulse and motion", { pulsePresent: false, motion: true }, "noPulse"],
    ["low perfusion and motion", { perfusionIndex: 0.1, motion: true }, "lowPerfusion"],
  ])(
    "B8-SPO-012 B8-SPO-013 B8-SPO-014 with %s the window message is %s (order: Probe off, No pulse, Low perfusion, Artifact)",
    (_name, signal, message) => {
      expect(spo2Message(shown(signal))).toBe(message);
    },
  );

  it("B8-SPO-013 low perfusion and motion keep the values going", () => {
    expect(shown({ perfusionIndex: 0.2 }).values.spo2).toBe(97);
    expect(shown({ motion: true }).values.spo2).toBe(97);
  });

  it("B8-SPO-005 the channel has no perfusion index to show: only the signal it looked at is kept for the indicator", () => {
    expect(Object.keys(shown({}).values)).toEqual(["spo2", "pr"]);
  });
});

describe("MonitorB8 SpO2 channel: deadlines", () => {
  it("B8-SPO-003 the channel asks for the pleth start and for the next 1 s sample", () => {
    const state = advanceSpo2(FRESH_SPO2, input(), 0);
    expect(spo2Deadline(state, 0)).toBe(1000);
    expect(spo2Deadline(advanceSpo2(FRESH_SPO2, input(), 0), 1500)).toBe(1000);
    expect(spo2Deadline(FRESH_SPO2, 0)).toBeUndefined();
    const later = run(FRESH_SPO2, 0, 3000);
    expect(spo2Deadline(later, 3000)).toBe(4000);
  });
});
