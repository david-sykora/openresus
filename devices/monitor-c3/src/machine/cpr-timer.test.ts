import { describe, expect, it } from "vitest";

import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { formatClock } from "../therapy/clock-text.js";
import {
  click,
  dialPress,
  effectsOfType,
  enterManual,
  hold,
  press,
  profileWith,
  rotate,
  send,
  snapshotOf,
} from "./harness.test-support.js";
import {
  chargeToReady,
  idleRig,
  instructionOf,
  manualRig,
  selectSync,
  therapyOf,
} from "./manual-rig.test-support.js";
import { therapyDisplayOf } from "./selectors/therapy.js";

import type { Harness } from "./harness.test-support.js";

function displayOf(harness: Harness): ReturnType<typeof therapyDisplayOf> {
  return therapyDisplayOf(snapshotOf(harness), harness.clock.now());
}

function withMetronome(
  metronome: Partial<MonitorC3SetupProfile["metronome"]>,
): MonitorC3SetupProfile {
  return profileWith({ metronome });
}

function withReminder(reminderAnalyse: boolean): MonitorC3SetupProfile {
  const base = profileWith({});
  return { ...base, defib: { ...base.defib, reminderAnalyse } };
}

function reminderVoices(harness: Harness): number {
  return effectsOfType(harness, "playVoice").filter(
    (effect) => effect.id === "voice-assess-heart-rhythm",
  ).length;
}

describe("the clock texts", () => {
  it.each([
    [0, "00:00"],
    [35, "00:35"],
    [59, "00:59"],
    [60, "01:00"],
    [3599, "59:59"],
    [3600, "01:00:00"],
    [3968, "01:06:08"],
  ] as const)("C3-MAN-013 C3-AED-022 shows %i s as %s", (seconds, text) => {
    expect(formatClock(seconds)).toBe(text);
  });
});

describe("the CPR timer", () => {
  it("C3-MAN-046 CT07 is stopped at 00:00 with the bare pie outline before its first start", () => {
    const harness = idleRig();
    expect(therapyOf(harness).cpr).toEqual({ running: false, seconds: 0 });
    expect(displayOf(harness)?.pie).toEqual({ started: false, fraction: 0 });
    harness.clock.advanceBy(10_000);
    expect(therapyOf(harness).cpr.seconds).toBe(0);
  });

  it("C3-MAN-047 C3-MAN-046 MA24 Cont.CPR starts the timer at 00:00 if it is stopped: the pie shows the radius line only", () => {
    const harness = idleRig();
    click(harness, "soft7");
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(displayOf(harness)?.pie).toEqual({ started: true, fraction: 0 });
    harness.clock.advanceBy(999);
    expect(therapyOf(harness).cpr.seconds).toBe(0);
    harness.clock.advanceBy(1);
    expect(therapyOf(harness).cpr.seconds).toBe(1);
  });

  it("C3-MAN-047 MA24 Cont.CPR restarts a running timer at 00:00 and removes a reminder; it has no other effect", () => {
    const harness = idleRig();
    click(harness, "soft7");
    harness.clock.advanceBy(120_000);
    expect(therapyOf(harness)).toMatchObject({ reminder: true });
    click(harness, "soft7");
    expect(therapyOf(harness)).toMatchObject({ reminder: false, phase: "idle", energyJ: 200 });
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
  });

  it("C3-MAN-046 CT03 restarts at 00:00 on Cancel, after a shock and after an aborted shock, and runs on", () => {
    const harness = idleRig();
    click(harness, "soft7");
    harness.clock.advanceBy(20_000);
    click(harness, "charge");
    harness.clock.advanceBy(1000);
    click(harness, "soft7");
    expect(therapyOf(harness).cpr.seconds).toBe(0);
    harness.clock.advanceBy(8000);
    chargeToReady(harness);
    expect(therapyOf(harness).cpr.seconds).toBe(13);
    selectSync(harness, "async");
    hold(harness, "shock", 200);
    expect(therapyOf(harness).cpr.seconds).toBe(0);
  });

  it("C3-MAN-046 runs on in the background in every mode and stops only at switch-off", () => {
    const harness = idleRig();
    click(harness, "soft7");
    click(harness, "monitor");
    harness.clock.advanceBy(30_000);
    click(harness, "pacer");
    harness.clock.advanceBy(30_000);
    expect(therapyOf(harness).cpr.seconds).toBe(60);
    click(harness, "aed");
    harness.clock.advanceBy(5000);
    expect(therapyOf(harness).cpr.seconds).toBe(65);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("C3-MAN-012 C3-SET-104 C3-AED-017 the pie shows the elapsed share of the interval and stays full beyond it", () => {
    const harness = idleRig();
    click(harness, "soft7");
    harness.clock.advanceBy(35_000);
    expect(displayOf(harness)?.pie?.fraction).toBeCloseTo(35 / 120, 5);
    harness.clock.advanceBy(85_000);
    expect(displayOf(harness)?.pie).toEqual({ started: true, fraction: 1 });
    harness.clock.advanceBy(60_000);
    expect(displayOf(harness)?.pie).toEqual({ started: true, fraction: 1 });
    expect(therapyOf(harness).cpr.seconds).toBe(180);
  });

  it("C3-MAN-012 C3-SET-104 with an interval of 3 min the pie is full after 180 s", () => {
    const harness = idleRig(undefined, { setup: withMetronome({ cprIntervalMin: 3 }) });
    click(harness, "soft7");
    harness.clock.advanceBy(90_000);
    expect(displayOf(harness)?.pie?.fraction).toBe(0.5);
  });

  it("C3-MAN-012 C3-SET-105 draws no pie when CPR cycle is off", () => {
    const harness = idleRig(undefined, { setup: withMetronome({ cprCycleShown: false }) });
    expect(displayOf(harness)?.pie).toBeUndefined();
  });
});

describe("the reminder", () => {
  it("C3-MAN-048 MA25 C3-SET-082 at each whole multiple of the CPR interval while idle shows Assess heart rhythm and speaks it once", () => {
    const harness = idleRig();
    click(harness, "soft7");
    expect(reminderVoices(harness)).toBe(0);
    harness.clock.advanceBy(119_999);
    expect(therapyOf(harness).reminder).toBe(false);
    harness.clock.advanceBy(1);
    expect(therapyOf(harness).reminder).toBe(true);
    expect(instructionOf(harness)).toEqual({ text: "assessHeartRhythm", jog: true });
    expect(reminderVoices(harness)).toBe(1);
    harness.clock.advanceBy(60_000);
    expect(reminderVoices(harness)).toBe(1);
    expect(therapyOf(harness).reminder).toBe(true);
    harness.clock.advanceBy(60_000);
    expect(reminderVoices(harness)).toBe(2);
  });

  it("C3-MAN-048 C3-SND-011 C3-SET-107 speaks the reminder at the voice volume of the setup", () => {
    const harness = idleRig();
    click(harness, "soft7");
    harness.clock.advanceBy(120_000);
    expect(effectsOfType(harness, "playVoice")).toEqual([
      { type: "playVoice", id: "voice-assess-heart-rhythm", gain: 1 },
    ]);
  });

  it("C3-MAN-048 the interval of 3 min shows the reminder at 180 s and not at 120 s", () => {
    const harness = idleRig(undefined, { setup: withMetronome({ cprIntervalMin: 3 }) });
    click(harness, "soft7");
    harness.clock.advanceBy(120_000);
    expect(therapyOf(harness).reminder).toBe(false);
    harness.clock.advanceBy(60_000);
    expect(therapyOf(harness).reminder).toBe(true);
  });

  it("C3-MAN-048 C3-SET-082 shows no reminder and speaks nothing when Reminder Man. is off", () => {
    const harness = idleRig(undefined, { setup: withReminder(false) });
    click(harness, "soft7");
    harness.clock.advanceBy(240_000);
    expect(therapyOf(harness).reminder).toBe(false);
    expect(reminderVoices(harness)).toBe(0);
  });

  it("C3-MAN-048 MA26 any key, softkey or jog action removes the reminder before its own action", () => {
    for (const act of [
      (harness: Harness): void => {
        click(harness, "soft2");
      },
      (harness: Harness): void => {
        rotate(harness, 1);
      },
      (harness: Harness): void => {
        dialPress(harness);
      },
      (harness: Harness): void => {
        click(harness, "back");
      },
      (harness: Harness): void => {
        click(harness, "charge");
      },
      (harness: Harness): void => {
        click(harness, "shock");
      },
    ]) {
      const harness = idleRig();
      click(harness, "soft7");
      harness.clock.advanceBy(120_000);
      expect(therapyOf(harness).reminder).toBe(true);
      act(harness);
      expect(therapyOf(harness).reminder).toBe(false);
    }
  });

  it("C3-MAN-048 OQ-683 a multiple reached while charging, ready or during a temporary text is skipped", () => {
    const charging = idleRig();
    click(charging, "soft7");
    charging.clock.advanceBy(118_000);
    click(charging, "charge");
    charging.clock.advanceBy(2000);
    expect(therapyOf(charging).reminder).toBe(false);
    expect(reminderVoices(charging)).toBe(0);

    const note = idleRig();
    click(note, "soft7");
    note.clock.advanceBy(110_000);
    chargeToReady(note);
    note.clock.advanceBy(100);
    expect(therapyOf(note).phase).toBe("ready");
    expect(therapyOf(note).reminder).toBe(false);
    note.clock.advanceBy(60_000);
    expect(reminderVoices(note)).toBe(0);
  });

  it("C3-MAN-048 a multiple that falls inside the 2.4 s of Shock performed is skipped", () => {
    const harness = idleRig();
    click(harness, "soft7");
    harness.clock.advanceBy(100_000);
    click(harness, "charge");
    harness.clock.advanceBy(5300);
    selectSync(harness, "async");
    hold(harness, "shock", 200);
    expect(therapyOf(harness).cpr.seconds).toBe(0);
    harness.clock.advanceBy(120_000);
    expect(reminderVoices(harness)).toBe(1);
  });

  it("C3-MAN-048 shows no reminder while the pads are unplugged: Connect therapy electrodes has the higher priority", () => {
    const harness = idleRig();
    click(harness, "soft7");
    send(harness, { type: "patient.cableOff" });
    harness.clock.advanceBy(120_000);
    expect(therapyOf(harness).reminder).toBe(false);
    expect(instructionOf(harness)?.text).toBe("connectTherapyElectrodes");
  });
});

describe("the instruction priority", () => {
  it("C3-MAN-062 OQ-705 gives Ready for shock before Charging before Connect therapy electrodes before the notes before the reminder before the idle text", () => {
    const harness = idleRig();
    expect(instructionOf(harness)?.text).toBe("assessHeartRhythm");
    send(harness, { type: "patient.cableOff" });
    expect(instructionOf(harness)?.text).toBe("connectTherapyElectrodes");
    send(harness, { type: "patient.cableOn" });
    click(harness, "back");
    expect(instructionOf(harness)?.text).toBe("selectChargeEnergy");
    click(harness, "charge");
    expect(instructionOf(harness)?.text).toBe("charging");
    harness.clock.advanceBy(5300);
    expect(instructionOf(harness)?.text).toBe("readyForShock");
    selectSync(harness, "async");
    hold(harness, "shock", 200);
    expect(instructionOf(harness)?.text).toBe("shockPerformedCpr");
    send(harness, { type: "patient.cableOff" });
    expect(instructionOf(harness)?.text).toBe("connectTherapyElectrodes");
  });

  it("C3-MAN-014 C3-MSG-007 shows the jog symbol before the text while the jog dial is assigned to the energy, never with Ready for shock", () => {
    const harness = idleRig();
    expect(instructionOf(harness)?.jog).toBe(true);
    click(harness, "charge");
    expect(instructionOf(harness)).toEqual({ text: "charging", jog: true });
    harness.clock.advanceBy(5300);
    expect(instructionOf(harness)).toEqual({ text: "readyForShock", jog: false });
  });
});

describe("the mode clock", () => {
  it("C3-MAN-049 CT05 CT06 restarts at 00:00 when the panel is drawn from monitoring mode and counts once per second", () => {
    const harness = manualRig();
    harness.clock.advanceBy(50_000);
    enterManual(harness);
    expect(therapyOf(harness).modeClockS).toBe(0);
    harness.clock.advanceBy(999);
    expect(therapyOf(harness).modeClockS).toBe(0);
    harness.clock.advanceBy(1);
    expect(therapyOf(harness).modeClockS).toBe(1);
    harness.clock.advanceBy(9000);
    expect(displayOf(harness)?.modeClockS).toBe(10);
  });

  it("C3-MAN-049 OQ-667 continues across a direct switch between AED and manual mode", () => {
    const harness = manualRig();
    click(harness, "aed");
    expect(therapyOf(harness).modeClockS).toBe(0);
    harness.clock.advanceBy(7000);
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    expect(therapyOf(harness).modeClockS).toBe(8);
    click(harness, "aed");
    harness.clock.advanceBy(2000);
    expect(therapyOf(harness).modeClockS).toBe(10);
  });

  it("C3-MAN-049 C3-AED-005 restarts at 00:00 when AED mode is entered from monitoring or pacer mode and after leaving the defibrillator view", () => {
    const harness = manualRig();
    click(harness, "aed");
    harness.clock.advanceBy(5000);
    click(harness, "monitor");
    expect(therapyOf(harness).modeClockS).toBeUndefined();
    harness.clock.advanceBy(5000);
    click(harness, "aed");
    expect(therapyOf(harness).modeClockS).toBe(0);
    click(harness, "pacer");
    click(harness, "aed");
    expect(therapyOf(harness).modeClockS).toBe(0);
  });

  it("C3-MAN-049 restarts when manual mode is entered again from monitoring mode", () => {
    const harness = idleRig();
    harness.clock.advanceBy(30_000);
    click(harness, "monitor");
    harness.clock.advanceBy(30_000);
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    expect(therapyOf(harness).modeClockS).toBe(0);
  });

  it("C3-MAN-049 starts at 00:00 at the switch-on with the AED key", () => {
    const harness = manualRig();
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    press(harness, "aed");
    harness.clock.advanceBy(17_000);
    expect(therapyOf(harness).modeClockS).toBe(0);
  });
});
