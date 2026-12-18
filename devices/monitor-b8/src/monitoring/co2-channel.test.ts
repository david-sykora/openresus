import { describe, expect, it } from "vitest";

import {
  CO2_ARMING_MS,
  CO2_CALIBRATION_MS,
  advanceCo2,
  capnogramRunning,
  co2Armed,
  co2Deadline,
  co2Message,
  freshCo2,
  onBreathEnd,
} from "./co2-channel.js";

import type { BreathValues, Co2Channel, Co2Input } from "./co2-channel.js";

const BREATH: BreathValues = { etco2: 38.4, rr: 12.2, fi: 0 };

function input(overrides: Partial<Co2Input> = {}): Co2Input {
  return { lineOn: true, etco2: 38, compressionsOnly: false, apneaLimitS: 20, ...overrides };
}

/** A channel with the line attached from the switch-on and the calibration over. */
function calibrated(): Co2Channel {
  return advanceCo2(advanceCo2(freshCo2(0), input(), 0), input(), CO2_CALIBRATION_MS);
}

describe("MonitorB8 CO2 channel: calibration, line and first breath", () => {
  it("B8-CO2-001 after the switch-on the window shows Calibrating for exactly 20 s, no values and a flat capnogram", () => {
    const state = advanceCo2(freshCo2(0), input(), 0);
    expect(co2Message(state, CO2_CALIBRATION_MS - 1)).toBe("co2Calibrating");
    expect(capnogramRunning(state, CO2_CALIBRATION_MS - 1)).toBe(false);
    expect(state.values.etco2).toBeUndefined();
    expect(co2Message(advanceCo2(state, input(), CO2_CALIBRATION_MS), CO2_CALIBRATION_MS)).not.toBe(
      "co2Calibrating",
    );
  });

  it("B8-CO2-001 the calibration counts from the switch-on of the channel, whatever the clock time", () => {
    const state = freshCo2(5000);
    expect(state.calibratedAt).toBe(25_000);
  });

  it("B8-CO2-001 a breath during the calibration counts for nothing", () => {
    const state = advanceCo2(freshCo2(0), input(), 0);
    expect(onBreathEnd(state, BREATH, 10_000)).toBe(state);
  });

  it("B8-CO2-008 a line that was never attached gives no values, no message and a flat capnogram after the calibration", () => {
    const state = advanceCo2(freshCo2(0), input({ lineOn: false }), CO2_CALIBRATION_MS);
    expect(co2Message(state, CO2_CALIBRATION_MS)).toBeUndefined();
    expect(capnogramRunning(state, CO2_CALIBRATION_MS)).toBe(false);
    expect(onBreathEnd(state, BREATH, 25_000)).toBe(state);
  });

  it("B8-CO2-009 the values appear at the end of the first complete breath after the calibration and not before", () => {
    const state = calibrated();
    expect(state.values).toEqual({ etco2: undefined, fi: undefined, rr: undefined });
    const breath = onBreathEnd(state, BREATH, 24_000);
    expect(breath.values).toEqual({ etco2: 38, fi: 0, rr: 12 });
    expect(breath.seen).toBe(true);
  });

  it("B8-CO2-003 B8-CO2-004 EtCO2 and RR are the server values rounded at the end of each breath", () => {
    const state = onBreathEnd(calibrated(), { etco2: 37.5, rr: 11.5, fi: 0.4 }, 24_000);
    expect(state.values).toEqual({ etco2: 38, fi: 0, rr: 12 });
    const next = onBreathEnd(state, { etco2: 41.49, rr: 14.4, fi: 2.6 }, 28_000);
    expect(next.values).toEqual({ etco2: 41, fi: 3, rr: 14 });
  });

  it("B8-CO2-009 a line attached during the calibration gives values at the first breath after it", () => {
    const early = advanceCo2(freshCo2(0), input({ lineOn: false }), 0);
    const attached = advanceCo2(early, input(), 10_000);
    expect(attached.lineOnAt).toBe(10_000);
    expect(onBreathEnd(attached, BREATH, 15_000)).toBe(attached);
    const after = advanceCo2(attached, input(), CO2_CALIBRATION_MS);
    expect(onBreathEnd(after, BREATH, 21_000).values.rr).toBe(12);
  });

  it("B8-CO2-010 a line taken off after values were shown clears them and shows Check sample line in the same look; put back on, the first breath brings them again", () => {
    const shown = onBreathEnd(calibrated(), BREATH, 24_000);
    const off = advanceCo2(shown, input({ lineOn: false }), 25_000);
    expect(off.values).toEqual({ etco2: undefined, fi: undefined, rr: undefined });
    expect(co2Message(off, 25_000)).toBe("checkSampleLine");
    expect(capnogramRunning(off, 25_000)).toBe(false);
    const on = advanceCo2(off, input(), 30_000);
    expect(co2Message(on, 30_000)).toBe("apneaDeactivated");
    expect(on.values.rr).toBeUndefined();
    expect(onBreathEnd(on, BREATH, 34_000).values.rr).toBe(12);
  });

  it("B8-CO2-010 a line taken off before any value was shown gives no message", () => {
    const off = advanceCo2(calibrated(), input({ lineOn: false }), 25_000);
    expect(co2Message(off, 25_000)).toBeUndefined();
  });
});

describe("MonitorB8 CO2 channel: apnea display", () => {
  it("B8-CO2-012 with the line attached and no breath for the apnea limit RR and EtCO2 read 0 from exactly 20 s after the calibration", () => {
    const state = calibrated();
    const edge = CO2_CALIBRATION_MS + 20_000;
    expect(advanceCo2(state, input(), edge - 1).apnea).toBe(false);
    const apnea = advanceCo2(state, input(), edge);
    expect(apnea.apnea).toBe(true);
    expect(apnea.values).toEqual({ etco2: 0, fi: undefined, rr: 0 });
    expect(capnogramRunning(apnea, edge)).toBe(false);
  });

  it("B8-CO2-012 OQ-1445 the apnea limit counts from the last breath and the values return at the end of the next breath", () => {
    const breath = onBreathEnd(calibrated(), BREATH, 30_000);
    expect(advanceCo2(breath, input(), 49_999).apnea).toBe(false);
    const apnea = advanceCo2(breath, input(), 50_000);
    expect(apnea.apnea).toBe(true);
    const back = onBreathEnd(apnea, BREATH, 52_000);
    expect(back.apnea).toBe(false);
    expect(back.values).toEqual({ etco2: 38, fi: 0, rr: 12 });
    expect(capnogramRunning(back, 52_000)).toBe(true);
  });

  it("B8-CO2-012 OQ-1445 FiCO2 keeps its last value during the apnea display", () => {
    const breath = onBreathEnd(calibrated(), { etco2: 38, rr: 12, fi: 2 }, 30_000);
    expect(advanceCo2(breath, input(), 50_000).values).toEqual({ etco2: 0, fi: 2, rr: 0 });
  });

  it("B8-CO2-012 the limit is the setting alarms.apneaLimitS", () => {
    const state = calibrated();
    expect(advanceCo2(state, input({ apneaLimitS: 30 }), 49_999).apnea).toBe(false);
    expect(advanceCo2(state, input({ apneaLimitS: 30 }), 50_000).apnea).toBe(true);
    expect(advanceCo2(state, input({ apneaLimitS: 10 }), 30_000).apnea).toBe(true);
  });
});

describe("MonitorB8 CO2 channel: chest compressions without ventilation", () => {
  const COMPRESSIONS = input({ etco2: 17.6, compressionsOnly: true });

  it("B8-CO2-005 B8-CO2-012 the apnea display starts as without compressions, with RR 0, while EtCO2 keeps the value of the compressions and the capnogram runs", () => {
    const breath = onBreathEnd(calibrated(), BREATH, 30_000);
    const before = advanceCo2(breath, COMPRESSIONS, 49_999);
    expect(before.apnea).toBe(false);
    expect(before.values).toEqual({ etco2: 18, fi: 0, rr: 12 });
    const apnea = advanceCo2(before, COMPRESSIONS, 50_000);
    expect(apnea.apnea).toBe(true);
    expect(apnea.values).toEqual({ etco2: 18, fi: 0, rr: 0 });
    expect(capnogramRunning(apnea, 50_000)).toBe(true);
    expect(advanceCo2(apnea, { ...COMPRESSIONS, etco2: 24 }, 60_000).values.etco2).toBe(24);
  });

  it("B8-CO2-005 B8-CO2-009 compressions give EtCO2 before any breath and no RR, but not during the calibration and not without a line", () => {
    const calibrating = advanceCo2(freshCo2(0), COMPRESSIONS, CO2_CALIBRATION_MS - 1);
    expect(calibrating.values.etco2).toBeUndefined();
    const measured = advanceCo2(calibrating, COMPRESSIONS, CO2_CALIBRATION_MS);
    expect(measured.values).toEqual({ etco2: 18, fi: undefined, rr: undefined });
    const off = advanceCo2(measured, { ...COMPRESSIONS, lineOn: false }, 25_000);
    expect(off.values.etco2).toBeUndefined();
    expect(capnogramRunning(off, 25_000)).toBe(false);
    expect(co2Message(off, 25_000)).toBe("checkSampleLine");
  });

  it("B8-CO2-012 when the compressions stop during the apnea EtCO2 reads 0 and the capnogram is flat; before the apnea limit the last value stays", () => {
    const pressed = advanceCo2(calibrated(), COMPRESSIONS, 25_000);
    const paused = advanceCo2(pressed, input({ etco2: 5 }), 30_000);
    expect(paused.values.etco2).toBe(18);
    const apnea = advanceCo2(advanceCo2(pressed, COMPRESSIONS, 40_000), input(), 41_000);
    expect(apnea.values).toEqual({ etco2: 0, fi: undefined, rr: 0 });
    expect(capnogramRunning(apnea, 41_000)).toBe(false);
  });
});

describe("MonitorB8 CO2 channel: arming and the message order", () => {
  it("B8-CO2-011 B8-ALM-054 Apnea deactivated shows while the line is attached, the calibration is over and the alarms are not armed", () => {
    const state = calibrated();
    expect(co2Message(state, CO2_CALIBRATION_MS)).toBe("apneaDeactivated");
    expect(co2Armed(state, CO2_CALIBRATION_MS)).toBe(false);
  });

  it("B8-CO2-011 OQ-1445 the arming needs 60 s of measurement from the first displayed RR of at least 3: 59.999 s is not enough, 60 s is", () => {
    const breath = onBreathEnd(calibrated(), { etco2: 38, rr: 3, fi: 0 }, 22_000);
    expect(breath.armingFrom).toBe(22_000);
    expect(co2Armed(breath, 22_000 + CO2_ARMING_MS - 1)).toBe(false);
    expect(co2Message(breath, 22_000 + CO2_ARMING_MS - 1)).toBe("apneaDeactivated");
    expect(co2Armed(breath, 22_000 + CO2_ARMING_MS)).toBe(true);
    expect(co2Message(breath, 22_000 + CO2_ARMING_MS)).toBeUndefined();
  });

  it("B8-CO2-011 a displayed RR of 2 never starts the arming and 3 does", () => {
    const two = onBreathEnd(calibrated(), { etco2: 38, rr: 2, fi: 0 }, 22_000);
    expect(two.armingFrom).toBeUndefined();
    expect(co2Armed(two, 200_000)).toBe(false);
    const three = onBreathEnd(calibrated(), { etco2: 38, rr: 3, fi: 0 }, 22_000);
    expect(three.armingFrom).toBe(22_000);
  });

  it("B8-CO2-011 OQ-1445 an RR that falls below 3 after the arming started does not stop it", () => {
    const first = onBreathEnd(calibrated(), { etco2: 38, rr: 4, fi: 0 }, 22_000);
    const second = onBreathEnd(first, { etco2: 38, rr: 2, fi: 0 }, 30_000);
    expect(second.armingFrom).toBe(22_000);
  });

  it("B8-CO2-011 OQ-1445 an apnea display before the arming is complete and a line taken off disarm the alarms and the 60 s start again", () => {
    const breath = onBreathEnd(calibrated(), { etco2: 38, rr: 12, fi: 0 }, 22_000);
    const armed = 22_000 + CO2_ARMING_MS;
    expect(co2Armed(breath, armed)).toBe(true);
    const apnea = advanceCo2(breath, input(), 42_000);
    expect(apnea.apnea).toBe(true);
    expect(co2Armed(apnea, 42_000)).toBe(false);
    const back = onBreathEnd(apnea, { etco2: 38, rr: 12, fi: 0 }, 50_000);
    expect(back.armingFrom).toBe(50_000);
    const off = advanceCo2(back, input({ lineOn: false }), 60_000);
    expect(co2Armed(off, 200_000)).toBe(false);
    expect(off.armingFrom).toBeUndefined();
  });

  it("B8-ALM-054 OQ-1456 once armed the CO2 alarms stay armed through an apnea display and the window shows no `Apnea deactivated`", () => {
    const breath = onBreathEnd(calibrated(), { etco2: 38, rr: 12, fi: 0 }, 22_000);
    const slow = input({ apneaLimitS: 100 });
    expect(co2Armed(breath, 22_000 + CO2_ARMING_MS)).toBe(true);
    const apnea = advanceCo2(breath, slow, 122_000);
    expect(apnea.apnea).toBe(true);
    expect(apnea.armingFrom).toBe(22_000);
    expect(co2Armed(apnea, 122_000)).toBe(true);
    expect(co2Message(apnea, 122_000)).toBeUndefined();
    const back = onBreathEnd(apnea, { etco2: 38, rr: 12, fi: 0 }, 130_000);
    expect(co2Armed(back, 130_000)).toBe(true);
    const off = advanceCo2(back, input({ lineOn: false }), 140_000);
    expect(co2Armed(off, 140_000)).toBe(false);
    expect(co2Message(off, 140_000)).toBe("checkSampleLine");
  });

  it.each([
    ["calibrating, line off, never seen", 5000, false, false, "co2Calibrating"],
    ["calibrating with the line on", 5000, true, false, "co2Calibrating"],
    ["calibrated, line on, not armed", 25_000, true, false, "apneaDeactivated"],
    ["calibrated, line off after values", 25_000, false, true, "checkSampleLine"],
    ["calibrated, line off, never seen", 25_000, false, false, undefined],
  ] as const)(
    "B8-CO2-011 the message of %s is %s (order: Calibrating, Check sample line, Apnea deactivated)",
    (_name, nowMs, lineOn, seen, message) => {
      const state: Co2Channel = {
        ...freshCo2(0),
        lineOnAt: lineOn ? 0 : undefined,
        seen,
      };
      expect(co2Message(state, nowMs)).toBe(message);
    },
  );
});

describe("MonitorB8 CO2 channel: deadlines", () => {
  it("B8-CO2-001 B8-CO2-012 B8-CO2-011 the channel asks to be looked at for the end of the calibration, the apnea limit and the arming", () => {
    const fresh = advanceCo2(freshCo2(0), input(), 0);
    expect(co2Deadline(fresh, 20, 0)).toBe(CO2_CALIBRATION_MS);
    const done = advanceCo2(fresh, input(), CO2_CALIBRATION_MS);
    expect(co2Deadline(done, 20, CO2_CALIBRATION_MS)).toBe(40_000);
    const breath = onBreathEnd(done, BREATH, 22_000);
    expect(co2Deadline(breath, 20, 22_000)).toBe(42_000);
    expect(co2Deadline(breath, 100, 22_000)).toBe(22_000 + CO2_ARMING_MS);
    expect(co2Deadline(freshCo2(0), 20, CO2_CALIBRATION_MS)).toBeUndefined();
  });
});
