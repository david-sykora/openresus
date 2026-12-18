import { describe, expect, it } from "vitest";

import { NibpFailureKindSchema } from "@openresus/protocol";

import { armFailure, failNow, observeCuff, pressStart, pressStat } from "./nibp-commands.js";
import { nibpLastEnd, nibpLastResult, nibpStartedSinceOn } from "./nibp-signals.js";
import { advanceNibp } from "./nibp-step.js";
import { freshStep, inputWith, SECOND } from "./nibp.test-support.js";

import type { NibpStep } from "./nibp-effects.js";

/** The failure kinds of the platform, in order. */
const NIBP_FAILURE_KINDS = NibpFailureKindSchema.options;

const MESSAGES = new Map([
  ["weakPulse", "nibpWeakPulsation"],
  ["motion", "nibpArtifacts"],
  ["timeOut", "nibpLongMeasTime"],
  ["overpressure", "nibpCuffOverpress"],
  ["airLeak", "nibpAirLeakage"],
]);

/** A measurement with an armed failure that reaches its result frame. */
function armedMeasurement(kind: (typeof NIBP_FAILURE_KINDS)[number]): NibpStep {
  const input = inputWith();
  return advanceNibp(pressStart(armFailure(freshStep(), kind), input, 0), input, 20_400);
}

describe("MonitorB8 NIBP: failures from the instructor", () => {
  it.each(NIBP_FAILURE_KINDS)(
    "B8-NBP-061 B8-NBP-060 an armed %s fails the measurement at its result frame: no result, dashes, the message of the kind, no tone, nibpFailed with the kind",
    (kind) => {
      const ended = armedMeasurement(kind);
      expect(ended.state.dashes).toBe(true);
      expect(ended.state.lastResult).toBeUndefined();
      expect(ended.state.message).toBe(MESSAGES.get(kind));
      expect(ended.effects).toEqual([{ kind: "failed", failure: kind, atMs: 20_400 }]);
      expect(ended.state.phase).toBe("venting");
      expect(nibpLastEnd(ended.state)).toEqual({ kind: "failed", failure: kind, atMs: 20_400 });
    },
  );

  it("B8-NBP-060 the armed failure is consumed once: the next measurement completes normally", () => {
    const input = inputWith();
    const failed = armedMeasurement("motion");
    expect(failed.armed).toBeUndefined();
    const next = advanceNibp(
      pressStart(advanceNibp(failed, input, 22_000), input, 30_000),
      input,
      55_000,
    );
    expect(nibpLastResult(next.state)).toBeDefined();
    expect(next.state.message).toBeUndefined();
  });

  it("B8-NBP-060 a cancel does not consume an armed failure", () => {
    const input = inputWith();
    const armed = armFailure(freshStep(), "overpressure");
    const cancelled = pressStart(pressStart(armed, input, 0), input, 3000);
    expect(cancelled.armed).toBe("overpressure");
    expect(cancelled.effects).toEqual([]);
  });

  it("B8-NBP-060 B8-NBP-063 B8-NBP-064 Cuff loose keeps an armed failure armed", () => {
    const input = inputWith({ cuffOn: false });
    const armed = armFailure(freshStep(), "timeOut");
    const noCuff = advanceNibp(pressStart(armed, input, 0), input, 10_000);
    expect(noCuff.armed).toBe("timeOut");
    const withCuff = inputWith();
    const running = advanceNibp(pressStart(armed, withCuff, 0), withCuff, 3000);
    expect(observeCuff(running, input, 3000).armed).toBe("timeOut");
  });

  it("B8-NBP-060 B8-NBP-030 OQ-1448 a pulseless snapshot at the result keeps an armed failure armed: it is not an instructor failure", () => {
    const input = inputWith();
    const armed = armFailure(pressStart(freshStep(), input, 0), "airLeak");
    const ended = advanceNibp(armed, inputWith({ systolic: undefined }), 20_400);
    expect(ended.state.message).toBe("nibpWeakPulsation");
    expect(ended.armed).toBe("airLeak");
    expect(ended.effects).toEqual([]);
  });

  it("B8-NBP-060 the armed failure is replaced by a new one and cleared by null", () => {
    expect(armFailure(armFailure(freshStep(), "motion"), "airLeak").armed).toBe("airLeak");
    expect(armFailure(armFailure(freshStep(), "motion"), undefined).armed).toBeUndefined();
  });

  it.each(["starting", "inflating", "deflating"] as const)(
    "B8-NBP-060 fail now in the phase %s fails the measurement at once with the kind of the command",
    (phase) => {
      const input = inputWith();
      const at =
        new Map([
          ["starting", 500],
          ["inflating", 3000],
          ["deflating", 9000],
        ]).get(phase) ?? 0;
      const running = advanceNibp(pressStart(freshStep(), input, 0), input, at);
      expect(running.state.phase).toBe(phase);
      const failed = failNow(running, input, "airLeak", at);
      expect(failed.effects).toEqual([{ kind: "failed", failure: "airLeak", atMs: at }]);
      expect(failed.state.message).toBe("nibpAirLeakage");
      expect(failed.state.dashes).toBe(true);
      expect(failed.state.lastResult).toBeUndefined();
    },
  );

  it("B8-NBP-060 OQ-1452 fail now clears an armed failure and fails with the kind of the command, not the armed one", () => {
    const input = inputWith();
    const armed = armFailure(pressStart(freshStep(), input, 0), "motion");
    const failed = failNow(advanceNibp(armed, input, 3000), input, "timeOut", 3000);
    expect(failed.armed).toBeUndefined();
    expect(failed.effects).toEqual([{ kind: "failed", failure: "timeOut", atMs: 3000 }]);
    expect(failed.state.message).toBe("nibpLongMeasTime");
  });

  it("B8-NBP-060 OQ-1452 fail now while no measurement runs changes nothing, the armed failure included", () => {
    const input = inputWith();
    const armed = armFailure(freshStep(), "motion");
    expect(failNow(armed, input, "airLeak", 1000)).toEqual(armed);
    const done = advanceNibp(pressStart(freshStep(), input, 0), input, 20_800);
    const ignored = failNow(armFailure(done, "motion"), input, "airLeak", 20_800);
    expect(ignored.state.phase).toBe("venting");
    expect(ignored.armed).toBe("motion");
    expect(ignored.effects).toEqual(done.effects);
  });

  it("B8-NBP-061 the failed measurement vents from the pressure it had at 50 mmHg/s", () => {
    const input = inputWith();
    const failed = failNow(
      advanceNibp(pressStart(freshStep(), input, 0), input, 3000),
      input,
      "motion",
      3000,
    );
    expect(failed.state.phase).toBe("venting");
    expect(advanceNibp(failed, input, 3999).state.phase).toBe("venting");
    expect(advanceNibp(failed, input, 4000).state.phase).toBe("idle");
  });

  it("B8-NBP-062 a failure message stays until the next measurement starts; NIBP Auto and STAT continue after a failure", () => {
    const input = inputWith({}, { cycleTimeMin: 5 });
    const stat = pressStat(armFailure(freshStep(), "weakPulse"), input, 0);
    const failed = advanceNibp(stat, input, 20_400);
    expect(failed.state.message).toBe("nibpWeakPulsation");
    expect(failed.state.stat?.gapAt).toBe(24_400);
    const idle = advanceNibp(failed, input, 24_399);
    expect(idle.state.message).toBe("nibpWeakPulsation");
    const next = advanceNibp(failed, input, 24_400);
    expect(next.state.phase).toBe("starting");
    expect(next.state.message).toBeUndefined();
  });

  it("B8-NBP-004 B8-NBP-061 after a failure the values read dashes even when an earlier result was shown, and the last result stays for the alarms", () => {
    const input = inputWith();
    const done = advanceNibp(pressStart(freshStep(), input, 0), input, 22_000);
    expect(done.state.dashes).toBe(false);
    const second = pressStart(armFailure(done, "motion"), input, 30_000);
    const failed = advanceNibp(second, input, 60_000);
    expect(failed.state.dashes).toBe(true);
    expect(nibpLastResult(failed.state)?.systolic).toBe(126);
  });
});

describe("MonitorB8 NIBP: the cuff", () => {
  it("B8-NBP-063 a start with the cuff off the patient: Cuff 0 for 10 s, then Cuff loose, the previous values stay, no tone, no device action", () => {
    const withCuff = inputWith();
    const done = advanceNibp(pressStart(freshStep(), withCuff, 0), withCuff, 22_000);
    const off = inputWith({ cuffOn: false });
    const started = pressStart(done, off, 30_000);
    expect(started.state.phase).toBe("noCuff");
    expect(advanceNibp(started, off, 39_999).state.phase).toBe("noCuff");
    const ended = advanceNibp(started, off, 40_000);
    expect(ended.state.phase).toBe("idle");
    expect(ended.state.message).toBe("nibpCuffLoose");
    expect(ended.state.dashes).toBe(false);
    expect(nibpLastResult(ended.state)).toEqual(nibpLastResult(done.state));
    expect(ended.effects).toEqual(done.effects);
    expect(nibpLastEnd(ended.state)).toEqual({
      kind: "cuffLoose",
      failure: undefined,
      atMs: 40_000,
    });
  });

  it("B8-NBP-064 a cuff taken off during a measurement ends it at once: pressure 0, Cuff loose, the previous values stay, no device action", () => {
    const input = inputWith();
    const running = advanceNibp(pressStart(freshStep(), input, 0), input, 9000);
    expect(running.state.phase).toBe("deflating");
    const loose = observeCuff(running, inputWith({ cuffOn: false }), 9000);
    expect(loose.state.phase).toBe("idle");
    expect(loose.state.message).toBe("nibpCuffLoose");
    expect(loose.effects).toEqual([]);
    expect(loose.state.endedAt).toBe(9000);
  });

  it("B8-NBP-065 the cuff off while no measurement runs gives no message", () => {
    const input = inputWith({ cuffOn: false });
    const idle = observeCuff(freshStep(), input, 1000);
    expect(idle.state.message).toBeUndefined();
    const done = advanceNibp(pressStart(freshStep(), inputWith(), 0), inputWith(), 20_800);
    const venting = observeCuff(done, input, 20_800);
    expect(venting.state.message).toBeUndefined();
    expect(venting.state.phase).toBe("venting");
  });

  it("B8-NBP-064 a cuff that stays on changes nothing", () => {
    const input = inputWith();
    const running = advanceNibp(pressStart(freshStep(), input, 0), input, 3000);
    expect(observeCuff(running, input, 3000)).toEqual(running);
  });

  it("B8-ALM-052 B8-ALM-073 the facts for the alarms: a measurement started since switch-on, the last end with its kind and time", () => {
    const input = inputWith({ cuffOn: false });
    expect(nibpStartedSinceOn(freshStep().state)).toBe(false);
    const started = pressStart(freshStep(), input, 0);
    expect(nibpStartedSinceOn(started.state)).toBe(true);
    expect(nibpLastEnd(started.state)).toBeUndefined();
    expect(nibpLastEnd(advanceNibp(started, input, 10 * SECOND).state)?.kind).toBe("cuffLoose");
  });
});
