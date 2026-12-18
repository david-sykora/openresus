import { afterEach, describe, expect, it } from "vitest";

import { playedTones } from "./machine-rig.test-support.js";
import { KEY_EVENTS } from "./menu-bar.js";
import {
  NIBP_AUTO_KEY,
  NIBP_START_KEY,
  actionsOf,
  examplePatient,
  nibpKeys,
  nibpNow,
  startNibpRig,
  stopNibpRigs,
  touchAt,
  withoutTouchTone,
} from "./nibp-rig.test-support.js";
import { statusOf } from "./selectors.js";

afterEach(stopNibpRigs);

const IDLE_KEYS = [
  ["device.monitorB8.menuBar.nibpStart", "quickKey"],
  ["device.monitorB8.menuBar.nibpAutoStart", "quickKey"],
] as const;

describe("MonitorB8 NIBP: the keys of the menu bar", () => {
  it("B8-NBP-010 B8-SCR-058 a touch on NIBP Start starts a manual measurement: Cuff 0 in the frame of the touch and the key reads NIBP Cancel on quickKeyActive", () => {
    const rig = startNibpRig();
    expect(nibpKeys(rig)).toEqual(IDLE_KEYS);
    touchAt(rig, NIBP_START_KEY);
    expect(rig.snapshot().context.nibp.phase).toBe("starting");
    expect(nibpNow(rig).cuffMmHg).toBe(0);
    expect(nibpKeys(rig)[0]).toEqual(["device.monitorB8.menuBar.nibpCancel", "quickKeyActive"]);
    expect(nibpKeys(rig)[1]).toEqual(IDLE_KEYS[1]);
  });

  it("B8-NBP-010 B8-NBP-013 B8-SCR-065 a touch on NIBP Cancel cancels: no result, no tone, no device action, and the key reads NIBP Start in the same frame", () => {
    const rig = startNibpRig();
    touchAt(rig, NIBP_START_KEY);
    rig.advance(3000);
    rig.take();
    touchAt(rig, NIBP_START_KEY);
    expect(nibpKeys(rig)).toEqual(IDLE_KEYS);
    expect(withoutTouchTone(rig.take())).toEqual([]);
    rig.advance(10_000);
    expect(rig.take()).toEqual([]);
    expect(rig.snapshot().context.nibp.lastResult).toBeUndefined();
  });

  it("B8-NBP-011 B8-SCR-059 a touch on NIBP Auto Start starts cycling at once and the key reads NIBP Auto Stop on quickKeyActive; a second touch ends it and cancels the running automatic measurement", () => {
    const rig = startNibpRig();
    touchAt(rig, NIBP_AUTO_KEY);
    expect(rig.snapshot().context.nibp.mode).toBe("auto");
    expect(rig.snapshot().context.nibp.phase).toBe("starting");
    expect(nibpKeys(rig)[1]).toEqual(["device.monitorB8.menuBar.nibpAutoStop", "quickKeyActive"]);
    rig.advance(3000);
    touchAt(rig, NIBP_AUTO_KEY);
    expect(nibpKeys(rig)).toEqual(IDLE_KEYS);
    expect(rig.snapshot().context.nibp.lastEnd?.kind).toBe("cancelled");
    expect(withoutTouchTone(rig.take())).toEqual([]);
  });

  it("B8-NBP-010 B8-NBP-011 the keys raise the events nibp.startKey and nibp.autoKey", () => {
    expect(KEY_EVENTS.nibpStart).toEqual({ type: "nibp.startKey" });
    expect(KEY_EVENTS.nibpAuto).toEqual({ type: "nibp.autoKey" });
  });

  it("B8-NBP-014 a touch on the NIBP Start key while the measurement runs starts no second one", () => {
    const rig = startNibpRig();
    touchAt(rig, NIBP_START_KEY);
    touchAt(rig, NIBP_START_KEY);
    expect(rig.snapshot().context.nibp.phase).not.toBe("starting");
    expect(rig.snapshot().context.nibp.lastEnd?.kind).toBe("cancelled");
  });
});

describe("MonitorB8 NIBP: the measurement on the injected clock", () => {
  it("B8-NBP-026 B8-NBP-028 B8-NBP-029 the example reaches its result at 20.4 s: nibpMeasured with the displayed values and tone-nibp-done at 0.3 once, the cuff is empty at 21.7 s", () => {
    const rig = startNibpRig();
    touchAt(rig, NIBP_START_KEY);
    rig.advance(20_399);
    expect(actionsOf(rig.take())).toEqual([]);
    rig.advance(1);
    const effects = rig.take();
    expect(actionsOf(effects)).toEqual([
      { type: "nibpMeasured", systolic: 126, diastolic: 81, mean: 96, at: 20_400 },
    ]);
    expect(playedTones(effects)).toEqual(["tone-nibp-done 0.3"]);
    expect(rig.snapshot().context.nibp.phase).toBe("venting");
    rig.advance(1299);
    expect(rig.snapshot().context.nibp.phase).toBe("venting");
    rig.advance(1);
    expect(rig.snapshot().context.nibp.phase).toBe("idle");
    expect(nibpNow(rig).cuffMmHg).toBeUndefined();
  });

  it("B8-NBP-006 B8-NBP-027 B8-NBP-005 the window shows Cuff live while measuring and the values with the start mode and the time after the result", () => {
    const rig = startNibpRig({ startMs: 8 * 3_600_000 + 32 * 60_000 });
    touchAt(rig, NIBP_START_KEY);
    rig.advance(3000);
    expect(nibpNow(rig).cuffMmHg).toBe(50);
    expect(nibpNow(rig).shown).toBeUndefined();
    rig.advance(19_000);
    const view = nibpNow(rig);
    expect(view.shown).toEqual({ systolic: 126, diastolic: 81, mean: 96 });
    expect(view.mode).toBe("manual");
    expect(view.resultAtMs).toBe(8 * 3_600_000 + 32 * 60_000 + 20_400);
    expect(view.cuffMmHg).toBeUndefined();
  });

  it("B8-NBP-027 the result is the server snapshot of the result frame: a change of the patient before it counts, one after it does not", () => {
    const rig = startNibpRig();
    touchAt(rig, NIBP_START_KEY);
    rig.advance(19_000);
    rig.send({
      type: "patient.updated",
      snapshot: examplePatient({ vitals: { systolic: 140, diastolic: 90, mean: 100 } }),
    });
    rig.advance(1400);
    expect(rig.snapshot().context.nibp.lastResult).toMatchObject({
      systolic: 140,
      diastolic: 90,
      mean: 100,
    });
    rig.send({ type: "patient.updated", snapshot: examplePatient({ vitals: { systolic: 100 } }) });
    expect(rig.snapshot().context.nibp.lastResult?.systolic).toBe(140);
  });

  it("B8-NBP-029 B8-SET-121 the completed tone plays at Completed NIBP Volume / 10: 0 is silent, 10 is the device maximum", () => {
    for (const [volume, tones] of [
      [0, []],
      [10, ["tone-nibp-done 1"]],
    ] as const) {
      const rig = startNibpRig({ nibp: { completedVolume: volume } });
      touchAt(rig, NIBP_START_KEY);
      rig.take();
      rig.advance(20_400);
      expect(playedTones(rig.take())).toEqual(tones);
      expect(rig.snapshot().context.nibp.lastResult).toBeDefined();
    }
  });

  it("B8-NBP-028 every result of a cycle is reported: two automatic measurements send two nibpMeasured", () => {
    const rig = startNibpRig({ nibp: { cycleTimeMin: 1 } });
    touchAt(rig, NIBP_AUTO_KEY);
    rig.advance(61_000 + 30_000);
    const measured = actionsOf(rig.take()).filter(
      (action) => "type" in action && action.type === "nibpMeasured",
    );
    expect(measured).toHaveLength(2);
  });

  it("B8-NBP-064 a cuff taken off during the measurement ends it at once with Cuff loose and sends nothing", () => {
    const rig = startNibpRig();
    touchAt(rig, NIBP_START_KEY);
    rig.advance(9000);
    rig.take();
    rig.send({
      type: "patient.updated",
      snapshot: examplePatient({ attachments: { nibpCuff: false } }),
    });
    expect(rig.snapshot().context.nibp.phase).toBe("idle");
    expect(nibpNow(rig).message).toBe("nibpCuffLoose");
    expect(nibpKeys(rig)).toEqual(IDLE_KEYS);
    expect(rig.take()).toEqual([]);
    rig.advance(60_000);
    expect(rig.take()).toEqual([]);
  });

  it("B8-NBP-063 a start with the cuff off: Cuff 0 for 10 s, then Cuff loose, no tone and no device action", () => {
    const rig = startNibpRig({
      patient: examplePatient({ attachments: { nibpCuff: false } }),
    });
    touchAt(rig, NIBP_START_KEY);
    expect(rig.snapshot().context.nibp.phase).toBe("noCuff");
    expect(nibpNow(rig).cuffMmHg).toBe(0);
    rig.advance(9999);
    expect(nibpNow(rig).message).toBeUndefined();
    rig.advance(1);
    expect(nibpNow(rig).message).toBe("nibpCuffLoose");
    expect(withoutTouchTone(rig.take())).toEqual([]);
  });

  it("B8-NBP-006 the cuff pressure is redrawn from the clock at least 4 times per second: the values at the quarters of a second differ", () => {
    const rig = startNibpRig();
    touchAt(rig, NIBP_START_KEY);
    const shown: (number | undefined)[] = [];
    for (let quarter = 0; quarter < 6; quarter += 1) {
      rig.advance(250);
      shown.push(nibpNow(rig).cuffMmHg);
    }
    expect(shown).toEqual([0, 0, 0, 0, 6, 13]);
  });

  it("B8-PWR-047 B8-NBP-012 the status carries nibp { measuring, intervalMin }: measuring until the result frame, intervalMin the Cycle Time while NIBP Auto is on, otherwise null", () => {
    const rig = startNibpRig({ nibp: { cycleTimeMin: 2.5 } });
    expect(statusOf(rig.snapshot()).nibp).toEqual({ measuring: false, intervalMin: null });
    touchAt(rig, NIBP_AUTO_KEY);
    expect(statusOf(rig.snapshot()).nibp).toEqual({ measuring: true, intervalMin: 2.5 });
    rig.advance(20_400);
    expect(statusOf(rig.snapshot()).nibp).toEqual({ measuring: false, intervalMin: 2.5 });
    touchAt(rig, NIBP_AUTO_KEY);
    expect(statusOf(rig.snapshot()).nibp).toEqual({ measuring: false, intervalMin: null });
  });
});
