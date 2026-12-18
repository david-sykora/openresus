import { describe, expect, it } from "vitest";

import { pressCharge } from "../therapy/manual-step.js";
import { advanceTherapy } from "../therapy/therapy-advance.js";
import { nextTherapyEdge, syncBoxLitAt } from "../therapy/therapy-edges.js";
import { FRESH_THERAPY } from "../therapy/therapy-model.js";
import { INPUT, inManual, kindsOf } from "../therapy/therapy.test-support.js";
import { rwaveDetected } from "./sync-shock.js";
import { confirmSync, exitSync, isRwaveMissing } from "./sync-step.js";

describe("MonitorD3 sync", () => {
  it("D3-SYN-002 D3-SYN-004 D3-SYN-006 D3-SYN-020 confirming switches sync on, sends syncChanged and ends alarm off through the seam", () => {
    const step = confirmSync(inManual(), 1234);
    expect(step.state.manual?.sync).toMatchObject({ on: true, onAtMs: 1234, armed: undefined });
    expect(step.effects).toEqual([
      { kind: "syncChanged", on: true, atMs: 1234 },
      { kind: "alarm", trigger: "sync.entered" },
    ]);
  });

  it("D3-SYN-002 confirming with sync on changes nothing", () => {
    const on = confirmSync(inManual(), 0).state;
    expect(confirmSync(on, 100).state).toBe(on);
    expect(confirmSync(on, 100).effects).toEqual([]);
  });

  it("D3-SYN-019 sync exists only in Manual Defib mode: confirming outside it does nothing", () => {
    expect(confirmSync(FRESH_THERAPY, 0).effects).toEqual([]);
  });

  it("D3-SYN-007 D3-MAN-006 D3-SYN-020 Exit Sync switches sync off at once, sends syncChanged and sets the alarm state through the seam; a charge stays", () => {
    const charging = pressCharge(confirmSync(inManual(), 0).state, INPUT, 500).state;
    const step = exitSync(charging, 900);
    expect(step.state.manual?.sync.on).toBe(false);
    expect(step.state.manual?.sync.rwavePeaks).toEqual([]);
    expect(step.state.charge?.phase).toBe("charging");
    expect(step.effects).toEqual([
      { kind: "syncChanged", on: false, atMs: 900 },
      { kind: "alarm", trigger: "sync.exited" },
    ]);
  });

  it("D3-SYN-007 Exit Sync with sync off changes nothing", () => {
    expect(exitSync(inManual(), 0).effects).toEqual([]);
  });

  it("D3-SYN-012 D3-SYN-018 charging and a stored charge keep sync on; Enter Sync keeps a charge", () => {
    const charging = pressCharge(inManual(), INPUT, 0).state;
    const on = confirmSync(charging, 100).state;
    expect(on.charge).toBe(charging.charge);
    expect(advanceTherapy(on, INPUT, 2900).state.manual?.sync.on).toBe(true);
  });

  it("D3-SYN-011 R-Wave Not Detected is absent at 2999 ms and present at 3000 ms after sync on without an R wave", () => {
    const on = confirmSync(inManual(), 1000).state;
    expect(isRwaveMissing(on, 3999)).toBe(false);
    expect(isRwaveMissing(on, 4000)).toBe(true);
  });

  it("D3-SYN-011 an R wave restarts the 3 s; the notice goes with the next R wave", () => {
    const on = confirmSync(inManual(), 0).state;
    expect(isRwaveMissing(on, 3000)).toBe(true);
    const after = rwaveDetected(on, INPUT, 3100, 3100).state;
    expect(isRwaveMissing(after, 3101)).toBe(false);
    expect(isRwaveMissing(after, 6099)).toBe(false);
    expect(isRwaveMissing(after, 6100)).toBe(true);
  });

  it("D3-SYN-011 the notice is not offered with sync off", () => {
    expect(isRwaveMissing(inManual(), 100_000)).toBe(false);
    expect(isRwaveMissing(FRESH_THERAPY, 100_000)).toBe(false);
  });

  it("D3-SYN-005 the SYNC box is lit at 0 and 399 ms and unlit at 400 and 999 ms after switch-on, then lit again at 1000 ms", () => {
    const { sync } = confirmSync(inManual(), 5000).state.manual ?? { sync: undefined };
    if (sync === undefined) {
      throw new Error("sync is on");
    }
    expect(
      [0, 399, 400, 999, 1000, 1399, 1400].map((offset) => syncBoxLitAt(sync, 5000 + offset)),
    ).toEqual([true, true, false, false, true, true, false]);
  });

  it("D3-SYN-005 the next edge of the screen while sync is on is the next flash edge or the 3 s of the notice", () => {
    const on = confirmSync(inManual(), 0).state;
    expect([0, 399, 400, 999, 1000].map((now) => nextTherapyEdge(on, now))).toEqual([
      400, 400, 1000, 1000, 1400,
    ]);
    expect(nextTherapyEdge(on, 2999)).toBe(3000);
  });

  it("D3-SYN-004 the effect kinds of switching sync on are the action and the alarm trigger", () => {
    expect(kindsOf(confirmSync(inManual(), 0))).toEqual(["syncChanged", "alarm"]);
  });
});
