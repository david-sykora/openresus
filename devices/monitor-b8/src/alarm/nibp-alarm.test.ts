import { describe, expect, it } from "vitest";

import { NibpFailureKindSchema } from "@openresus/protocol";
import type { NibpFailureKind } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { armFailure, observeCuff, pressStart } from "../nibp/nibp-commands.js";
import { advanceNibp } from "../nibp/nibp-step.js";
import { freshStep, inputWith } from "../nibp/nibp.test-support.js";
import { nibpTechnicalAlarmOf } from "./nibp-alarm.js";

import type { NibpState } from "../nibp/nibp-model.js";
import type { AlarmId } from "./alarm-catalogue.js";

/** The alarm of each failure kind (OQ-1245, OQ-1358). */
const ALARM_OF_KIND: Readonly<Record<NibpFailureKind, AlarmId>> = {
  weakPulse: "checkNibp",
  motion: "checkNibp",
  timeOut: "checkNibp",
  overpressure: "nibpCuffOcclusion",
  airLeak: "nibpAirLeakageAlarm",
};

/** A measurement that ends with the armed failure at its result frame. */
function failedWith(kind: NibpFailureKind): NibpState {
  const input = inputWith();
  return advanceNibp(pressStart(armFailure(freshStep(), kind), input, 0), input, 20_400).state;
}

describe("MonitorB8 technical NIBP alarm", () => {
  it.each(NibpFailureKindSchema.options)(
    "B8-ALM-073 B8-ALM-203 OQ-1245 the failure kind %s gives the alarm of its kind from the end of the measurement",
    (kind) => {
      expect(nibpTechnicalAlarmOf(failedWith(kind))).toBe(entryOf(ALARM_OF_KIND, kind));
    },
  );

  it("B8-ALM-073 B8-NBP-030 a pulseless result gives `Check NIBP`", () => {
    const input = inputWith();
    const step = advanceNibp(pressStart(freshStep(), input, 0), input, 20_399);
    const ended = advanceNibp(step, inputWith({ systolic: undefined }), 20_400);
    expect(ended.state.lastEnd?.kind).toBe("pulseless");
    expect(nibpTechnicalAlarmOf(ended.state)).toBe("checkNibp");
  });

  it("B8-ALM-073 B8-NBP-063 a measurement without a cuff ends with `NIBP cuff loose`", () => {
    const input = inputWith({ cuffOn: false });
    const ended = advanceNibp(pressStart(freshStep(), input, 0), input, 10_000);
    expect(ended.state.lastEnd?.kind).toBe("cuffLoose");
    expect(nibpTechnicalAlarmOf(ended.state)).toBe("nibpCuffLooseAlarm");
  });

  it("B8-ALM-073 B8-NBP-064 a cuff taken off during the measurement gives `NIBP cuff loose`", () => {
    const input = inputWith();
    const running = advanceNibp(pressStart(freshStep(), input, 0), input, 9000);
    const ended = observeCuff(running, inputWith({ cuffOn: false }), 9000);
    expect(nibpTechnicalAlarmOf(ended.state)).toBe("nibpCuffLooseAlarm");
  });

  it("B8-ALM-073 a result and a cancel give no alarm, and neither does a measurement that never ran", () => {
    const input = inputWith();
    const result = advanceNibp(pressStart(freshStep(), input, 0), input, 25_000);
    expect(result.state.lastEnd?.kind).toBe("result");
    expect(nibpTechnicalAlarmOf(result.state)).toBeUndefined();
    const cancelled = pressStart(pressStart(freshStep(), input, 0), input, 3000);
    expect(cancelled.state.lastEnd?.kind).toBe("cancelled");
    expect(nibpTechnicalAlarmOf(cancelled.state)).toBeUndefined();
    expect(nibpTechnicalAlarmOf(freshStep().state)).toBeUndefined();
  });

  it("B8-ALM-203 OQ-1461 the next NIBP start ends the alarm: a measurement that runs, and a start that waits for the venting", () => {
    const input = inputWith();
    const failed = advanceNibp(
      pressStart(armFailure(freshStep(), "airLeak"), input, 0),
      input,
      20_400,
    );
    expect(failed.state.phase).toBe("venting");
    expect(nibpTechnicalAlarmOf(failed.state)).toBe("nibpAirLeakageAlarm");
    const waiting = pressStart(failed, input, 20_500);
    expect(waiting.state.pending).toBe("manual");
    expect(nibpTechnicalAlarmOf(waiting.state)).toBeUndefined();
    const running = advanceNibp(waiting, input, 40_000);
    expect(nibpTechnicalAlarmOf(running.state)).toBeUndefined();
  });

  it("B8-ALM-073 the alarm stays after the venting ends until the next start", () => {
    const input = inputWith();
    const failed = advanceNibp(
      pressStart(armFailure(freshStep(), "overpressure"), input, 0),
      input,
      120_000,
    );
    expect(failed.state.phase).toBe("idle");
    expect(nibpTechnicalAlarmOf(failed.state)).toBe("nibpCuffOcclusion");
  });
});
