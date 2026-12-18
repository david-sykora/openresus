import { afterEach, describe, expect, it } from "vitest";

import { DEVICE_STATUS_SCHEMAS, MONITOR_STATUS_VIEWS } from "@openresus/protocol";

import { nibpBlockViewOf, nibpFactsOf } from "./nibp-selectors.js";
import { doneTones, failedOf, measuredOf, nibpOf, showCuff } from "./nibp.test-support.js";
import { statusOf } from "./selectors.js";
import { runningOn, tap } from "./ui.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";
import type { ProfilePatch } from "./ui.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device in Monitor mode with the cuff on the patient; the clock is at 4 s. */
function running(patch: ProfilePatch = {}, cuff = true): MachineRig {
  const rig = runningOn("monitor", patch);
  rigs.push(rig);
  if (cuff) {
    showCuff(rig);
  }
  return rig;
}

/** The time of the clock since the key press at `startedAt`. */
const since = (rig: MachineRig, startedAt: number): number => rig.clock.now() - startedAt;

describe("MonitorD3 NIBP in the machine: the transitions of 04", () => {
  it("D3-NBP-010 D3-CTL-032 NB01 D3-NBP-020 the key starts a measurement: Cuff 0 in the frame of the press and the key tone", () => {
    const rig = running();
    tap(rig, "nibp");
    expect(nibpOf(rig).phase).toBe("starting");
    expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).cuffMmHg).toBe(0);
    expect(rig.sound.plays.filter((play) => play.id === "tone-key")).toHaveLength(1);
  });

  it("NB02 D3-NBP-043 a start with the cuff off keeps Cuff 0 for 10 s; NB06 then NIBP Loose Cuff with no action", () => {
    const rig = running({}, false);
    tap(rig, "nibp");
    expect(nibpOf(rig).phase).toBe("noCuff");
    rig.advance(9999);
    expect(nibpOf(rig).phase).toBe("noCuff");
    rig.advance(1);
    expect(nibpOf(rig).phase).toBe("idle");
    expect(nibpFactsOf(rig.snapshot()).condition?.key).toBe("nibpLooseCuff");
    expect(measuredOf(rig)).toEqual([]);
    expect(failedOf(rig)).toEqual([]);
    expect(doneTones(rig)).toBe(0);
  });

  it("NB07 NB08 NB09 NB10 NB15 D3-NBP-025 D3-NBP-027 D3-NBP-028 the example runs on the clock: result at 27.0 s with nibpMeasured and one tone, cuff empty at 28.4 s", () => {
    const rig = running();
    const startedAt = rig.clock.now();
    tap(rig, "nibp");
    rig.advance(1000);
    expect(nibpOf(rig).phase).toBe("inflating");
    rig.advance(8000);
    expect(nibpOf(rig).phase).toBe("deflating");
    expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).cuffMmHg).toBe(150);
    rig.advance(17_999);
    expect(measuredOf(rig)).toEqual([]);
    rig.advance(1);
    expect(since(rig, startedAt)).toBe(27_000);
    expect(measuredOf(rig)).toEqual([
      { type: "nibpMeasured", systolic: 120, diastolic: 80, mean: 93, at: startedAt + 27_000 },
    ]);
    expect(doneTones(rig)).toBe(1);
    expect(rig.sound.plays.find((play) => play.id === "tone-nibp-done")?.volume).toBe(2);
    expect(nibpOf(rig).phase).toBe("venting");
    rig.advance(1399);
    expect(nibpOf(rig).phase).toBe("venting");
    rig.advance(1);
    expect(nibpOf(rig).phase).toBe("idle");
    expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).cuffMmHg).toBeUndefined();
    rig.advance(120_000);
    expect(measuredOf(rig)).toHaveLength(1);
    expect(doneTones(rig)).toBe(1);
  });

  it("NB03 D3-NBP-012 with an Interval of 1 min the key starts the series and each start comes one interval after the previous one", () => {
    const rig = running({ nibp: { interval: 1 } });
    tap(rig, "nibp");
    rig.advance(3 * 60_000 + 1000);
    expect(measuredOf(rig)).toHaveLength(3);
    expect(nibpOf(rig).series?.dueAt).toBe(rig.clock.now() - 1000 + 60_000);
  });

  it("NB04 D3-NBP-015 NB16 NIBP STAT starts a measurement at once; the 5 min end STAT and the previous mode applies again", () => {
    const rig = running();
    rig.send({ type: "nibp.stat" });
    expect(nibpOf(rig).phase).toBe("starting");
    expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).modeText).toBe("stat");
    rig.advance(5 * 60_000 + 60_000);
    expect(nibpOf(rig).stat).toBeUndefined();
    expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).modeText).toBe("manual");
    expect(measuredOf(rig).length).toBeGreaterThanOrEqual(9);
  });

  it("NB05 NB15 D3-NBP-015 the next STAT measurement starts 4 s after the cuff is empty", () => {
    const rig = running();
    rig.send({ type: "nibp.stat" });
    rig.advance(28_400 + 3999);
    expect(nibpOf(rig).phase).toBe("idle");
    rig.advance(1);
    expect(nibpOf(rig).phase).toBe("starting");
  });

  it("NB12 D3-NBP-040 failNibpNow in the machine fails a running measurement at once: nibpFailed, no tone, the armed failure cleared", () => {
    const rig = running();
    rig.send({ type: "nibp.armFailure", kind: "timeOut" });
    tap(rig, "nibp");
    rig.advance(5000);
    rig.send({ type: "nibp.failNow", kind: "motion" });
    expect(failedOf(rig)).toEqual([{ type: "nibpFailed", kind: "motion", at: rig.clock.now() }]);
    expect(rig.snapshot().context.nextNibpFailure).toBeUndefined();
    expect(nibpFactsOf(rig.snapshot()).condition?.key).toBe("nibpExcessiveMotion");
    expect(measuredOf(rig)).toEqual([]);
    expect(doneTones(rig)).toBe(0);
  });

  it("NB11 D3-NBP-040 D3-NBP-041 an armed failure is consumed at the result: nibpFailed and no value", () => {
    const rig = running();
    rig.send({ type: "nibp.armFailure", kind: "airLeak" });
    tap(rig, "nibp");
    rig.advance(27_000);
    expect(failedOf(rig)).toEqual([{ type: "nibpFailed", kind: "airLeak", at: rig.clock.now() }]);
    expect(measuredOf(rig)).toEqual([]);
    expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).shown).toBeUndefined();
    expect(rig.snapshot().context.nextNibpFailure).toBeUndefined();
    expect(nibpFactsOf(rig.snapshot()).condition).toEqual({
      key: "nibpAirLeak",
      sinceMs: rig.clock.now(),
    });
  });

  it("NB13 D3-NBP-011 the key during a measurement stops it: no result, no action, no tone, an armed failure stays", () => {
    const rig = running();
    rig.send({ type: "nibp.armFailure", kind: "motion" });
    tap(rig, "nibp");
    rig.advance(12_000);
    tap(rig, "nibp");
    expect(nibpOf(rig).phase).toBe("venting");
    rig.advance(60_000);
    expect(nibpOf(rig).phase).toBe("idle");
    expect(measuredOf(rig)).toEqual([]);
    expect(failedOf(rig)).toEqual([]);
    expect(doneTones(rig)).toBe(0);
    expect(rig.snapshot().context.nextNibpFailure).toBe("motion");
  });

  it("NB14 D3-NBP-044 the cuff taken off during a measurement ends it at once with NIBP Loose Cuff; the previous values stay", () => {
    const rig = running();
    tap(rig, "nibp");
    rig.advance(60_000);
    expect(measuredOf(rig)).toHaveLength(1);
    tap(rig, "nibp");
    rig.advance(12_000);
    showCuff(rig, { attachments: { nibpCuff: false } });
    expect(nibpOf(rig).phase).toBe("idle");
    expect(nibpFactsOf(rig.snapshot()).condition?.key).toBe("nibpLooseCuff");
    expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).shown).toMatchObject({ systolic: 120 });
    expect(measuredOf(rig)).toHaveLength(1);
  });

  it("D3-NBP-044 the cuff taken off while no measurement runs gives no text", () => {
    const rig = running();
    showCuff(rig, { attachments: { nibpCuff: false } });
    expect(nibpFactsOf(rig.snapshot()).condition).toBeUndefined();
  });

  it("D3-NBP-003 the wake-ups keep the timeline exact: a key pressed at an odd time gives the same offsets", () => {
    const rig = running();
    rig.advance(1234);
    const startedAt = rig.clock.now();
    tap(rig, "nibp");
    rig.advance(26_999);
    expect(measuredOf(rig)).toEqual([]);
    rig.advance(1);
    expect(measuredOf(rig)[0]?.at).toBe(startedAt + 27_000);
  });

  it("D3-NBP-029 a pulseless snapshot at the result: no value, NIBP Measure Failed, no nibpMeasured, no nibpFailed, no tone", () => {
    const rig = running();
    tap(rig, "nibp");
    rig.advance(20_000);
    showCuff(rig, { vitals: { systolic: null, diastolic: null, mean: null } });
    // The deflation then ends at 40 mmHg (a null diastolic, D3-NBP-024): 9.0 s + 12 steps of 2.0 s.
    rig.advance(13_000);
    expect(nibpFactsOf(rig.snapshot()).condition?.key).toBe("nibpMeasureFailed");
    expect(measuredOf(rig)).toEqual([]);
    expect(failedOf(rig)).toEqual([]);
    expect(doneTones(rig)).toBe(0);
  });

  it("D3-NBP-050 the device status reports measuring and the interval in minutes while it is powered", () => {
    const rig = running({ nibp: { interval: 2.5 } });
    expect(statusOf(rig.snapshot()).nibp).toEqual({ measuring: false, intervalMin: 2.5 });
    tap(rig, "nibp");
    expect(statusOf(rig.snapshot()).nibp).toEqual({ measuring: true, intervalMin: 2.5 });
    rig.advance(27_000);
    expect(statusOf(rig.snapshot()).nibp).toEqual({ measuring: false, intervalMin: 2.5 });
  });

  it("D3-NBP-050 the status is valid for the schema of the model and the control panel's view of it carries measuring and the interval", () => {
    const rig = running({ nibp: { interval: 5 } });
    tap(rig, "nibp");
    const status = statusOf(rig.snapshot());
    expect(DEVICE_STATUS_SCHEMAS["monitor-d3"].safeParse(status).success).toBe(true);
    expect(MONITOR_STATUS_VIEWS["monitor-d3"](status).nibp).toEqual({
      measuring: true,
      intervalMin: 5,
    });
  });
});
