import { describe, expect, it } from "vitest";

import { cuffPressureAt } from "../nibp/cuff.js";
import {
  click,
  dialPress,
  effectsOfType,
  inState,
  hold,
  powerOn,
  profileWith,
  press,
  release,
  rotate,
  send,
  snapshotOf,
} from "./harness.test-support.js";
import {
  REALISTIC_180_MS,
  changePatient,
  nibpOf,
  nibpRig,
  nibpTexts,
  openNibp,
  openedRig,
  pressStart,
} from "./nibp-rig.test-support.js";
import { softkeyLineOf } from "./selectors/softkeys.js";

import type { Harness } from "./harness.test-support.js";

/** The labels of the softkey line as `text`, `text!` for greyed, `text*` for inverted. */
function labelsOf(harness: Harness): readonly string[] {
  return softkeyLineOf(snapshotOf(harness)).labels.map((label) => {
    if (label.kind !== "text") {
      return label.kind;
    }
    const name = label.textKey.split(".").at(-1) ?? "";
    return `${name}${label.greyed === true ? "!" : ""}${label.inverted === true ? "*" : ""}`;
  });
}

function pressureOf(harness: Harness): number {
  return cuffPressureAt(nibpOf(harness).cuff, harness.clock.now());
}

function startAndFinish(harness: Harness): void {
  pressStart(harness);
  harness.clock.advanceBy(REALISTIC_180_MS);
}

describe("the NIBP user interface", () => {
  it("C3-NBP-001 NB01 opens in the large view with softkey 6 in monitoring mode and the NIBP softkeys", () => {
    const harness = nibpRig();
    expect(nibpOf(harness).ui).toBe("closed");
    expect(labelsOf(harness)).toEqual([
      "qrsPt",
      "views",
      "trend",
      "ltEcg",
      "ecg12",
      "nibp",
      "blank",
    ]);
    openNibp(harness);
    expect(nibpOf(harness).ui).toBe("large");
    expect(labelsOf(harness)).toEqual([
      "mode",
      "initial",
      "interval!",
      "auto",
      "view",
      "start",
      "close",
    ]);
  });

  it("C3-NBP-001 NB01 softkey 6 closes an open QRS menu without applying and a field menu, then opens the user interface (UI24, UI35)", () => {
    const qrs = nibpRig();
    click(qrs, "soft1");
    expect(snapshotOf(qrs).context.ui.softkeyMenu).toBeDefined();
    click(qrs, "soft6");
    expect(snapshotOf(qrs).context.ui.softkeyMenu).toBeUndefined();
    expect(nibpOf(qrs).ui).toBe("large");
    const menu = nibpRig();
    rotate(menu, 1, 8);
    dialPress(menu);
    expect(snapshotOf(menu).context.ui.menu).toBeDefined();
    click(menu, "soft6");
    expect(snapshotOf(menu).context.ui.menu).toBeUndefined();
    expect(snapshotOf(menu).context.ui.highlight).toBeUndefined();
    expect(nibpOf(menu).ui).toBe("large");
  });

  it("C3-NBP-001 a power-off prompt takes its softkeys first: Cancel does not close the user interface, a blank softkey does not start", () => {
    const harness = openedRig();
    click(harness, "on");
    click(harness, "soft6");
    expect(nibpOf(harness)).toMatchObject({ ui: "large", meas: "idle" });
    click(harness, "soft7");
    expect(nibpOf(harness)).toMatchObject({ ui: "large", meas: "idle" });
    click(harness, "soft6");
    expect(nibpOf(harness).meas).toBe("inflate");
  });

  it("C3-NBP-001 does not open outside monitoring mode", () => {
    const harness = nibpRig();
    click(harness, "aed");
    harness.clock.advanceBy(2000);
    expect(snapshotOf(harness).context.mode).toBe("aed");
    openNibp(harness);
    expect(nibpOf(harness).ui).toBe("closed");
  });

  it("C3-NBP-004 greys Mode and Initial during a measurement and reads Stop", () => {
    const harness = openedRig();
    pressStart(harness);
    expect(labelsOf(harness)).toEqual([
      "mode!",
      "initial!",
      "interval!",
      "auto",
      "view",
      "stop",
      "close",
    ]);
  });

  it("C3-NBP-004 greyed softkeys have no effect", () => {
    const harness = openedRig();
    pressStart(harness);
    click(harness, "soft1");
    click(harness, "soft2");
    click(harness, "soft3");
    expect(nibpOf(harness)).toMatchObject({
      patientMode: "adult",
      meas: "inflate",
      interval: "off",
    });
  });

  it("C3-NBP-002 C3-NBP-003 View toggles between the large and the trend view and an edit stays (NB02)", () => {
    const harness = openedRig();
    click(harness, "soft2");
    click(harness, "soft5");
    expect(nibpOf(harness)).toMatchObject({ ui: "trend", meas: "initialEdit" });
    click(harness, "soft5");
    expect(nibpOf(harness)).toMatchObject({ ui: "large", meas: "initialEdit" });
  });

  it("C3-NBP-017 Close, Back, Home and Monitor close the user interface and a short press only", () => {
    for (const key of ["soft7", "back", "home", "monitor"] as const) {
      const harness = openedRig();
      click(harness, key);
      expect(nibpOf(harness).ui).toBe("closed");
    }
    const held = openedRig();
    press(held, "home");
    held.clock.advanceBy(3000);
    release(held, "home");
    expect(nibpOf(held).ui).toBe("large");
  });

  it("C3-NBP-017 a key that selects AED, manual or pacer mode closes the user interface (OQ-620)", () => {
    for (const key of ["aed", "manual", "pacer"] as const) {
      const harness = openedRig();
      click(harness, key);
      harness.clock.advanceBy(2000);
      expect(nibpOf(harness).ui).toBe("closed");
    }
  });

  it("C3-NBP-017 a running measurement continues after Close and its result is kept (OQ-620)", () => {
    const harness = openedRig();
    pressStart(harness);
    harness.clock.advanceBy(1000);
    click(harness, "soft7");
    expect(nibpOf(harness).ui).toBe("closed");
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(nibpOf(harness).shown).toMatchObject({ systolic: 123, diastolic: 83 });
    openNibp(harness);
    expect(nibpOf(harness)).toMatchObject({ ui: "large", meas: "lockout" });
  });

  it("C3-NBP-027 a running measurement, the lockout and the results continue in AED mode (OQ-630)", () => {
    const harness = openedRig();
    pressStart(harness);
    click(harness, "aed");
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(snapshotOf(harness).context.mode).toBe("aed");
    expect(nibpOf(harness).shown?.systolic).toBe(123);
    expect(harness.actions.some((action) => action.type === "nibpMeasured")).toBe(true);
    harness.clock.advanceBy(5000);
    expect(nibpOf(harness).meas).toBe("idle");
  });

  it("C3-NBP-027 the user interface reopens in monitoring mode with the current state (OQ-630)", () => {
    const harness = openedRig();
    pressStart(harness);
    click(harness, "aed");
    harness.clock.advanceBy(2000);
    click(harness, "monitor");
    harness.clock.advanceBy(2000);
    expect(snapshotOf(harness).context.mode).toBe("monitoring");
    openNibp(harness);
    expect(nibpOf(harness)).toMatchObject({ ui: "large", meas: "inflate" });
    expect(labelsOf(harness)[5]).toBe("stop");
  });

  it("C3-NBP-001 C3-CTL-035 the jog dial does not move the field highlight while the user interface is open", () => {
    const harness = openedRig();
    rotate(harness, 1, 3);
    dialPress(harness);
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
    click(harness, "soft7");
    rotate(harness, 1);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
  });
});

describe("patient mode and initial pressure", () => {
  it("C3-NBP-005 NB15 Mode cycles Adult, Child, Neonate, Adult with the setup pressure of the mode", () => {
    const harness = openedRig();
    expect(nibpOf(harness)).toMatchObject({ patientMode: "adult", initialPressureMmHg: 180 });
    click(harness, "soft1");
    expect(nibpOf(harness)).toMatchObject({ patientMode: "child", initialPressureMmHg: 120 });
    click(harness, "soft1");
    expect(nibpOf(harness)).toMatchObject({ patientMode: "neonate", initialPressureMmHg: 90 });
    click(harness, "soft1");
    expect(nibpOf(harness)).toMatchObject({ patientMode: "adult", initialPressureMmHg: 180 });
  });

  it("C3-NBP-005 C3-SET-072 C3-SET-073 C3-SET-075 C3-SET-076 start with the mode and the pressures of the setup", () => {
    const setup = profileWith({
      nibp: {
        initialPatient: "child",
        initialPressureAdultMmHg: 200,
        initialPressureChildMmHg: 100,
        initialPressureNeonateMmHg: 70,
      },
    });
    const harness = openedRig({}, { setup });
    expect(nibpOf(harness)).toMatchObject({ patientMode: "child", initialPressureMmHg: 100 });
    click(harness, "soft1");
    expect(nibpOf(harness)).toMatchObject({ patientMode: "neonate", initialPressureMmHg: 70 });
    click(harness, "soft1");
    expect(nibpOf(harness)).toMatchObject({ patientMode: "adult", initialPressureMmHg: 200 });
  });

  it("C3-NBP-005 the mode stays for the later measurements of the mission", () => {
    const harness = openedRig();
    click(harness, "soft1");
    startAndFinish(harness);
    harness.clock.advanceBy(5000);
    expect(nibpOf(harness).patientMode).toBe("child");
  });

  it("C3-NBP-006 NB16 NB17 NB18 Initial edits the pressure by 10 mmHg and a jog press keeps the value", () => {
    const harness = openedRig();
    click(harness, "soft2");
    expect(nibpOf(harness).meas).toBe("initialEdit");
    rotate(harness, 1);
    expect(nibpOf(harness).initialPressureMmHg).toBe(190);
    rotate(harness, -1, 2);
    expect(nibpOf(harness).initialPressureMmHg).toBe(170);
    dialPress(harness);
    expect(nibpOf(harness)).toMatchObject({ meas: "idle", initialPressureMmHg: 170 });
    rotate(harness, 1);
    expect(nibpOf(harness).initialPressureMmHg).toBe(170);
  });

  it("C3-NBP-006 a second press of Initial ends the edit with the value kept (OQ-628)", () => {
    const harness = openedRig();
    click(harness, "soft2");
    rotate(harness, -1);
    click(harness, "soft2");
    expect(nibpOf(harness)).toMatchObject({ meas: "idle", initialPressureMmHg: 170 });
  });

  it.each([
    ["adult", 120, 280, 0],
    ["child", 80, 170, 1],
    ["neonate", 60, 140, 2],
  ] as const)(
    "C3-NBP-006 stops at the ends of the range of the %s mode (%d to %d)",
    (mode, min, max, modeSteps) => {
      const harness = openedRig();
      for (let step = 0; step < modeSteps; step += 1) {
        click(harness, "soft1");
      }
      expect(nibpOf(harness).patientMode).toBe(mode);
      click(harness, "soft2");
      rotate(harness, 1, 30);
      expect(nibpOf(harness).initialPressureMmHg).toBe(max);
      rotate(harness, 1);
      expect(nibpOf(harness).initialPressureMmHg).toBe(max);
      rotate(harness, -1, 40);
      expect(nibpOf(harness).initialPressureMmHg).toBe(min);
      rotate(harness, -1);
      expect(nibpOf(harness).initialPressureMmHg).toBe(min);
      rotate(harness, 1);
      expect(nibpOf(harness).initialPressureMmHg).toBe(min + 10);
    },
  );

  it("C3-NBP-006 Mode ends an edit and steps the mode; Start ends it and starts (NB15, SC-085)", () => {
    const edited = openedRig();
    click(edited, "soft2");
    rotate(edited, -1);
    click(edited, "soft1");
    expect(nibpOf(edited)).toMatchObject({ meas: "idle", patientMode: "child" });
    const started = openedRig();
    click(started, "soft2");
    rotate(started, -1);
    pressStart(started);
    expect(nibpOf(started)).toMatchObject({ meas: "inflate", initialPressureMmHg: 170 });
    expect(nibpOf(started).cuff?.peakMmHg).toBe(170);
  });

  it("C3-NBP-006 Close ends an edit with the value kept (NB03)", () => {
    const harness = openedRig();
    click(harness, "soft2");
    rotate(harness, -1);
    click(harness, "soft7");
    expect(nibpOf(harness)).toMatchObject({ ui: "closed", meas: "idle", initialPressureMmHg: 170 });
  });

  it("C3-NBP-006 Initial is greyed during a measurement and the lockout", () => {
    const harness = openedRig();
    pressStart(harness);
    click(harness, "soft2");
    expect(nibpOf(harness).meas).toBe("inflate");
    harness.clock.advanceBy(REALISTIC_180_MS);
    click(harness, "soft2");
    expect(nibpOf(harness).meas).toBe("lockout");
  });
});

describe("the measurement", () => {
  it("C3-NBP-007 NB04 Start reads Stop in the same frame and the bar rises 0.1 s later", () => {
    const harness = openedRig();
    pressStart(harness);
    expect(nibpOf(harness).meas).toBe("inflate");
    expect(labelsOf(harness)[5]).toBe("stop");
    expect(pressureOf(harness)).toBe(0);
    harness.clock.advanceBy(99);
    expect(pressureOf(harness)).toBe(0);
    harness.clock.advanceBy(1001);
    expect(pressureOf(harness)).toBeCloseTo(32, 5);
  });

  it("C3-NBP-009 the realistic profile rises at 32 mmHg/s, falls at 6 mmHg/s and gives the result 1.0 s after 0 (36.7 s at 180 mmHg)", () => {
    const harness = openedRig();
    pressStart(harness);
    harness.clock.advanceBy(5724);
    expect(nibpOf(harness).meas).toBe("inflate");
    harness.clock.advanceBy(1);
    expect(nibpOf(harness).meas).toBe("deflate");
    expect(pressureOf(harness)).toBeCloseTo(180, 5);
    harness.clock.advanceBy(15_000);
    expect(pressureOf(harness)).toBeCloseTo(90, 5);
    harness.clock.advanceBy(15_000);
    expect(pressureOf(harness)).toBe(0);
    harness.clock.advanceBy(999);
    expect(nibpOf(harness).meas).toBe("deflate");
    expect(nibpOf(harness).shown).toBeUndefined();
    harness.clock.advanceBy(1);
    expect(nibpOf(harness).meas).toBe("lockout");
    expect(nibpOf(harness).shown?.systolic).toBe(123);
    expect(5724 + 1 + 30_000 + 1000).toBe(REALISTIC_180_MS);
  });

  it("C3-NBP-009 OQ-616 takes 30.8 s at 150 mmHg", () => {
    const harness = openedRig();
    click(harness, "soft2");
    rotate(harness, -1, 3);
    click(harness, "soft2");
    pressStart(harness);
    harness.clock.advanceBy(30_787);
    expect(nibpOf(harness).meas).toBe("deflate");
    harness.clock.advanceBy(1);
    expect(nibpOf(harness).meas).toBe("lockout");
  });

  it("C3-NBP-009 C3-SET-145 the demo profile inflates in 4.9 s, deflates in 4.8 s and gives the result after 10.8 s", () => {
    const harness = openedRig(
      {},
      { setup: profileWith({ simulation: { nibpDurationProfile: "demo" } }) },
    );
    pressStart(harness);
    harness.clock.advanceBy(100);
    expect(pressureOf(harness)).toBe(0);
    harness.clock.advanceBy(2450);
    expect(pressureOf(harness)).toBeCloseTo(90, 5);
    harness.clock.advanceBy(2450);
    expect(nibpOf(harness).meas).toBe("deflate");
    harness.clock.advanceBy(4800);
    expect(pressureOf(harness)).toBe(0);
    harness.clock.advanceBy(999);
    expect(nibpOf(harness).meas).toBe("deflate");
    harness.clock.advanceBy(1);
    expect(nibpOf(harness).meas).toBe("lockout");
    expect(harness.clock.now() - 21_100).toBe(10_800);
  });

  it("C3-SET-145 C3-SET-002 a profile that arrives during a measurement applies from the next start", () => {
    const harness = openedRig();
    pressStart(harness);
    send(harness, {
      type: "setup.changed",
      profileId: snapshotOf(harness).context.setupProfileId,
      profile: profileWith({ simulation: { nibpDurationProfile: "demo" } }),
    });
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(nibpOf(harness).meas).toBe("lockout");
    harness.clock.advanceBy(5000);
    pressStart(harness);
    harness.clock.advanceBy(10_800);
    expect(nibpOf(harness).meas).toBe("lockout");
  });

  it("C3-NBP-008 the field keeps the previous result and nothing shows the cuff pressure while measuring", () => {
    const harness = openedRig();
    startAndFinish(harness);
    harness.clock.advanceBy(5000);
    const before = nibpOf(harness).shown;
    expect(before).toBeDefined();
    changePatient(harness, { vitals: { systolic: 150, diastolic: 90 } });
    pressStart(harness);
    harness.clock.advanceBy(10_000);
    expect(nibpOf(harness).shown).toBe(before);
    expect(nibpOf(harness).meas).toBe("deflate");
  });

  it("C3-NBP-010 C3-NBP-021 NB08 shows the result, sends nibpMeasured with the MAP as mean and logs the line", () => {
    const harness = openedRig();
    startAndFinish(harness);
    expect(nibpOf(harness).shown).toEqual({
      systolic: 123,
      diastolic: 83,
      mean: 96,
      stars: 3,
      wallEpochMs: harness.wallClock.nowEpochMs(),
    });
    expect(harness.actions).toEqual([
      expect.objectContaining({ type: "powerChanged" }),
      {
        type: "nibpMeasured",
        systolic: 123,
        diastolic: 83,
        mean: 96,
        at: harness.clock.now(),
      },
    ]);
    expect(harness.logs).toEqual([
      { type: "logEvent", text: "NIBP result: 123/83 (96) mmHg", atMs: harness.clock.now() },
    ]);
  });

  it.each([
    [123, 83, 96],
    [122, 82, 95],
    [124, 84, 97],
    [131, 67, 88],
    [110, 77, 88],
    [97, 59, 72],
  ])("C3-NBP-010 OQ-622 MAP of %d/%d is %d", (systolic, diastolic, mean) => {
    const harness = openedRig({ vitals: { systolic, diastolic } });
    startAndFinish(harness);
    expect(nibpOf(harness).shown).toMatchObject({ systolic, diastolic, mean });
    expect(harness.actions.at(-1)).toMatchObject({ type: "nibpMeasured", mean });
  });

  it("C3-NBP-021 the result is the snapshot of the moment of the result, not a live value", () => {
    const harness = openedRig();
    pressStart(harness);
    harness.clock.advanceBy(10_000);
    changePatient(harness, { vitals: { systolic: 140, diastolic: 90 } });
    harness.clock.advanceBy(REALISTIC_180_MS - 10_000 - 1);
    changePatient(harness, { vitals: { systolic: 100, diastolic: 60 } });
    harness.clock.advanceBy(1);
    expect(nibpOf(harness).shown).toMatchObject({ systolic: 100, diastolic: 60, mean: 73 });
    changePatient(harness, { vitals: { systolic: 160, diastolic: 100 } });
    expect(nibpOf(harness).shown).toMatchObject({ systolic: 100, diastolic: 60 });
  });

  it("C3-NBP-020 OQ-621 gives three stars, and two with patient motion or ECG noise at the result", () => {
    const clean = openedRig();
    startAndFinish(clean);
    expect(nibpOf(clean).shown?.stars).toBe(3);
    const moving = openedRig({ flags: { motion: true } });
    startAndFinish(moving);
    expect(nibpOf(moving).shown?.stars).toBe(2);
    const noisy = openedRig({ flags: { ecgNoise: true } });
    startAndFinish(noisy);
    expect(nibpOf(noisy).shown?.stars).toBe(2);
  });

  it("C3-NBP-013 OQ-617 adapts the initial pressure to the systolic value plus 30, rounded to 10, within the range", () => {
    for (const [systolic, expected] of [
      [123, 150],
      [122, 150],
      [125, 160],
      [60, 120],
      [250, 280],
    ] as const) {
      const harness = openedRig({ vitals: { systolic, diastolic: 40 } });
      startAndFinish(harness);
      expect(nibpOf(harness).initialPressureMmHg).toBe(expected);
    }
    const child = openedRig({ vitals: { systolic: 200, diastolic: 100 } });
    click(child, "soft1");
    startAndFinish(child);
    expect(nibpOf(child).initialPressureMmHg).toBe(170);
  });

  it("C3-NBP-013 the next measurement inflates to the adapted pressure", () => {
    const harness = openedRig();
    startAndFinish(harness);
    harness.clock.advanceBy(5000);
    pressStart(harness);
    expect(nibpOf(harness).cuff?.peakMmHg).toBe(150);
  });

  it("C3-NBP-011 NB14 greys the measurement softkeys for 5 s after a result and keeps View and Close", () => {
    const harness = openedRig();
    startAndFinish(harness);
    expect(labelsOf(harness)).toEqual([
      "mode!",
      "initial!",
      "interval!",
      "auto!",
      "view",
      "start!",
      "close",
    ]);
    click(harness, "soft6");
    expect(nibpOf(harness).meas).toBe("lockout");
    harness.clock.advanceBy(4999);
    expect(nibpOf(harness).meas).toBe("lockout");
    click(harness, "soft5");
    expect(nibpOf(harness).ui).toBe("trend");
    harness.clock.advanceBy(1);
    expect(nibpOf(harness).meas).toBe("idle");
    expect(labelsOf(harness)[5]).toBe("start");
  });

  it("C3-NBP-011 Start during the lockout starts nothing", () => {
    const harness = openedRig();
    startAndFinish(harness);
    pressStart(harness);
    harness.clock.advanceBy(60_000);
    expect(harness.actions.filter((action) => action.type === "nibpMeasured")).toHaveLength(1);
  });

  it("C3-NBP-012 NB12 Stop drops the bar to 0 at once, keeps the previous result, sends nothing and has no lockout", () => {
    const harness = openedRig();
    startAndFinish(harness);
    harness.clock.advanceBy(5000);
    const previous = nibpOf(harness).shown;
    const sent = harness.actions.length;
    pressStart(harness);
    harness.clock.advanceBy(8000);
    expect(pressureOf(harness)).toBeGreaterThan(0);
    pressStart(harness);
    expect(pressureOf(harness)).toBe(0);
    expect(nibpOf(harness)).toMatchObject({ meas: "idle", cuff: undefined });
    expect(nibpOf(harness).shown).toBe(previous);
    expect(harness.actions).toHaveLength(sent);
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(harness.actions).toHaveLength(sent);
    expect(harness.logs).toHaveLength(1);
    expect(labelsOf(harness)[5]).toBe("start");
  });

  it("C3-NBP-025 OQ-626 shows a value outside the range of the mode as measured", () => {
    const harness = openedRig({ vitals: { systolic: 250, diastolic: 150 } });
    click(harness, "soft1");
    click(harness, "soft1");
    startAndFinish(harness);
    expect(nibpOf(harness).shown).toMatchObject({ systolic: 250, diastolic: 150, mean: 183 });
    expect(nibpTexts(harness)).toEqual([]);
    expect(harness.actions.at(-1)).toMatchObject({ type: "nibpMeasured", systolic: 250 });
  });

  it("C3-NBP-025 NB11 a pulseless patient gives NIBP no signal, dashes, no device action and a lockout (OQ-626)", () => {
    const harness = openedRig();
    startAndFinish(harness);
    harness.clock.advanceBy(5000);
    const sent = harness.actions.length;
    changePatient(harness, { vitals: { systolic: null, diastolic: null } });
    pressStart(harness);
    harness.clock.advanceBy(30_788);
    expect(nibpOf(harness)).toMatchObject({ meas: "lockout", shown: undefined });
    expect(nibpTexts(harness)).toEqual(["nibpNoSignal"]);
    expect(harness.actions).toHaveLength(sent);
    expect(nibpOf(harness).results).toHaveLength(1);
    harness.clock.advanceBy(55_000);
    expect(nibpTexts(harness)).toEqual(["nibpNoSignal"]);
    harness.clock.advanceBy(5000);
    expect(nibpTexts(harness)).toEqual([]);
  });

  it("C3-NBP-003 keeps the last five results, newest first", () => {
    const harness = openedRig();
    for (const systolic of [101, 102, 103, 104, 105, 106]) {
      changePatient(harness, { vitals: { systolic, diastolic: 60 } });
      pressStart(harness);
      harness.clock.advanceBy(REALISTIC_180_MS);
      harness.clock.advanceBy(5000);
    }
    expect(nibpOf(harness).results.map((result) => result.systolic)).toEqual([
      106, 105, 104, 103, 102,
    ]);
  });
});

describe("sounds and the end of a mission", () => {
  it("C3-NBP-030 OQ-632 plays no pump sound or any tone during a measurement", () => {
    const harness = openedRig();
    harness.clock.advanceBy(2000);
    const before = effectsOfType(harness, "playTone").length;
    startAndFinish(harness);
    harness.clock.advanceBy(5000);
    expect(effectsOfType(harness, "playTone")).toHaveLength(before);
    expect(effectsOfType(harness, "playVoice")).toHaveLength(0);
  });

  it("C3-PWR-027 NB32 a switch-off ends a running measurement without a device action and without a text", () => {
    const harness = openedRig();
    pressStart(harness);
    harness.clock.advanceBy(10_000);
    const sent = harness.actions.length;
    hold(harness, "on", 8000);
    expect(inState(harness, "off")).toBe(true);
    expect(harness.actions.slice(sent).map((action) => action.type)).toEqual(["powerChanged"]);
    expect(nibpTexts(harness)).toEqual([]);
    expect(harness.logs).toEqual([]);
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });
});

describe("a start without a cuff and a cuff taken off", () => {
  it("C3-NBP-023 NB05 NB06 shows Stop for 3 s, then NIBP inflating impossible, no value, no device action and a lockout (OQ-625, OQ-637)", () => {
    const harness = openedRig({ attachments: { nibpCuff: false } });
    pressStart(harness);
    expect(nibpOf(harness)).toMatchObject({ meas: "noCuff", cuff: undefined });
    expect(labelsOf(harness)).toEqual([
      "mode!",
      "initial!",
      "interval!",
      "auto",
      "view",
      "stop",
      "close",
    ]);
    expect(pressureOf(harness)).toBe(0);
    harness.clock.advanceBy(2999);
    expect(nibpOf(harness).meas).toBe("noCuff");
    expect(nibpTexts(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(nibpOf(harness)).toMatchObject({ meas: "lockout", shown: undefined });
    expect(nibpTexts(harness)).toEqual(["nibpInflatingImpossible"]);
    expect(harness.actions.map((action) => action.type)).toEqual(["powerChanged"]);
    harness.clock.advanceBy(5000);
    expect(nibpOf(harness).meas).toBe("idle");
  });

  it("C3-NBP-023 NB12 Stop in the 3 s ends the attempt without a text or a lockout", () => {
    const harness = openedRig({ attachments: { nibpCuff: false } });
    pressStart(harness);
    harness.clock.advanceBy(1000);
    pressStart(harness);
    expect(nibpOf(harness).meas).toBe("idle");
    harness.clock.advanceBy(10_000);
    expect(nibpTexts(harness)).toEqual([]);
  });

  it("C3-NBP-023 keeps the previous result after a start without a cuff", () => {
    const harness = openedRig();
    startAndFinish(harness);
    harness.clock.advanceBy(5000);
    const previous = nibpOf(harness).shown;
    changePatient(harness, { attachments: { nibpCuff: false } });
    pressStart(harness);
    harness.clock.advanceBy(3000);
    expect(nibpOf(harness).shown).toBe(previous);
  });

  it("C3-NBP-028 NB13 a cuff taken off during the inflation ends the measurement at once without a value, text or device action", () => {
    const harness = openedRig();
    pressStart(harness);
    harness.clock.advanceBy(3000);
    const sent = harness.actions.length;
    changePatient(harness, { attachments: { nibpCuff: false } });
    expect(nibpOf(harness)).toMatchObject({ meas: "idle", cuff: undefined, shown: undefined });
    expect(pressureOf(harness)).toBe(0);
    expect(nibpTexts(harness)).toEqual([]);
    harness.clock.advanceBy(REALISTIC_180_MS);
    expect(harness.actions).toHaveLength(sent);
    expect(labelsOf(harness)[5]).toBe("start");
  });

  it("C3-NBP-028 a cuff taken off during the deflation ends the measurement too, and an armed failure stays armed (OQ-631)", () => {
    const harness = openedRig();
    send(harness, { type: "server.nibpFailNext", kind: "motion" });
    pressStart(harness);
    harness.clock.advanceBy(20_000);
    expect(nibpOf(harness).meas).toBe("deflate");
    changePatient(harness, { attachments: { nibpCuff: false } });
    expect(nibpOf(harness).meas).toBe("idle");
    expect(snapshotOf(harness).context.nibpNextFailure).toBe("motion");
  });

  it("C3-NBP-028 a cuff taken off while idle changes nothing", () => {
    const harness = openedRig();
    const before = nibpOf(harness);
    changePatient(harness, { attachments: { nibpCuff: false } });
    expect(nibpOf(harness)).toEqual(before);
  });
});

describe("a new mission", () => {
  it("C3-NBP-029 C3-PWR-008 a new mission after a switch-off drops the results and the measurement", () => {
    const harness = openedRig();
    click(harness, "soft1");
    startAndFinish(harness);
    pressStart(harness);
    harness.clock.advanceBy(5000);
    hold(harness, "on", 8000);
    expect(inState(harness, "off")).toBe(true);
    powerOn(harness);
    expect(nibpOf(harness)).toMatchObject({
      ui: "closed",
      meas: "idle",
      patientMode: "adult",
      initialPressureMmHg: 180,
      shown: undefined,
      cuff: undefined,
      results: [],
    });
  });
});
