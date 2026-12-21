import { describe, expect, it } from "vitest";

import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import {
  click,
  dialPress,
  effectsOfType,
  hold,
  inState,
  press,
  release,
  rotate,
  send,
  sendPatient,
  snapshotOf,
} from "./harness.test-support.js";
import {
  ASYNC_RIG_LOG,
  PADS_OFF,
  asyncRig,
  chargeToReady,
  idleRig,
  instructionOf,
  labelsOf,
  logTexts,
  startedTones,
  stoppedTones,
  therapyOf,
} from "./manual-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

function defibrillations(harness: Harness): readonly unknown[] {
  return harness.actions.filter((action) => action.type === "defibrillate");
}

function eventCount(harness: Harness, type: string): number {
  return harness.events.filter((event) => event === type).length;
}

function readyRig(): Harness {
  const harness = asyncRig();
  chargeToReady(harness);
  return harness;
}

describe("the shock", () => {
  it("C3-MAN-041 MA18 MA20 the Shock key held 0.2 s in Async mode with the impedance OK delivers the energy and not 1 ms before", () => {
    const harness = readyRig();
    press(harness, "shock");
    expect(therapyOf(harness).phase).toBe("shockHold");
    expect(instructionOf(harness)?.text).toBe("readyForShock");
    harness.clock.advanceBy(199);
    expect(defibrillations(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(defibrillations(harness)).toHaveLength(1);
    expect(therapyOf(harness).phase).toBe("idle");
    release(harness, "shock");
    expect(defibrillations(harness)).toHaveLength(1);
  });

  it("C3-MAN-041 MA19 OQ-695 a release within 0.2 s delivers nothing and leaves the device ready", () => {
    const harness = readyRig();
    press(harness, "shock");
    harness.clock.advanceBy(150);
    release(harness, "shock");
    harness.clock.advanceBy(1000);
    expect(defibrillations(harness)).toEqual([]);
    expect(therapyOf(harness).phase).toBe("ready");
    expect(startedTones(harness)).toEqual(["tone-ready"]);
    expect(stoppedTones(harness)).toEqual([]);
  });

  it("C3-MAN-064 C3-MAN-041 MA20 sends defibrillate with the selected energy, synchronized false and the shock number", () => {
    const harness = readyRig();
    hold(harness, "shock", 200);
    expect(defibrillations(harness)).toEqual([
      {
        type: "defibrillate",
        energyJ: 200,
        synchronized: false,
        shockNumber: 1,
        at: harness.clock.now(),
      },
    ]);
  });

  it("C3-MAN-064 C3-MAN-045 the shock number follows the shock counter of the mission", () => {
    const harness = asyncRig();
    rotate(harness, -1, 40);
    const energy = therapyOf(harness).energyJ;
    for (let shock = 1; shock <= 3; shock += 1) {
      chargeToReady(harness);
      hold(harness, "shock", 200);
      expect(therapyOf(harness).shockCount).toBe(shock);
    }
    expect(defibrillations(harness)).toMatchObject([
      { energyJ: energy, shockNumber: 1 },
      { energyJ: energy, shockNumber: 2 },
      { energyJ: energy, shockNumber: 3 },
    ]);
  });

  it("C3-MAN-041 MA20 the tone ends, the bar empties, the counter and the CPR timer restart, position 7 is Cont.CPR", () => {
    const harness = readyRig();
    click(harness, "soft7");
    harness.clock.advanceBy(3000);
    chargeToReady(harness);
    hold(harness, "shock", 200);
    expect(stoppedTones(harness)).toEqual(["tone-ready", "tone-ready"]);
    expect(therapyOf(harness)).toMatchObject({ shockCount: 1, charge: undefined, phase: "idle" });
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(labelsOf(harness).at(6)).toBe("contCpr");
  });

  it("C3-MAN-041 C3-MAN-062 MA20 MA23 shows Shock performed - Perform CPR for 2.4 s, then the idle text", () => {
    const harness = readyRig();
    hold(harness, "shock", 200);
    expect(instructionOf(harness)).toEqual({ text: "shockPerformedCpr", jog: true });
    harness.clock.advanceBy(2399);
    expect(instructionOf(harness)?.text).toBe("shockPerformedCpr");
    harness.clock.advanceBy(1);
    expect(instructionOf(harness)).toEqual({ text: "selectChargeEnergy", jog: true });
  });

  it("C3-MAN-041 C3-MAN-062 shows the jog symbol with the note only while the jog dial is assigned", () => {
    const harness = asyncRig();
    dialPress(harness);
    chargeToReady(harness);
    hold(harness, "shock", 200);
    expect(instructionOf(harness)).toEqual({ text: "shockPerformedCpr", jog: false });
  });

  it("C3-MAN-041 MA20 resumes the paused metronome at the shock and sends no sound, no voice", () => {
    const harness = readyRig();
    const before = eventCount(harness, "metronome.resume");
    hold(harness, "shock", 200);
    expect(eventCount(harness, "metronome.resume")).toBe(before + 1);
    expect(effectsOfType(harness, "playVoice")).toEqual([]);
    expect(startedTones(harness)).toEqual(["tone-ready"]);
  });

  it("C3-MAN-041 SY11 OQ-780 writes the Shock entry with the energies, the simulated impedance and the sync mode selected and applied", () => {
    const harness = readyRig();
    hold(harness, "shock", 200);
    expect(logTexts(harness).at(-1)).toBe(
      "Shock 200 J (200 J), 75 Ohm (Man.); sync mode selected: Async, applied:Async",
    );
  });

  it("C3-MAN-043 the selected energy stays after a shock, Manual mode has no energy protocol", () => {
    const harness = asyncRig();
    click(harness, "soft3");
    chargeToReady(harness);
    hold(harness, "shock", 200);
    expect(therapyOf(harness).energyJ).toBe(100);
    chargeToReady(harness);
    hold(harness, "shock", 200);
    expect(therapyOf(harness).energyJ).toBe(100);
    expect(defibrillations(harness)).toMatchObject([{ energyJ: 100 }, { energyJ: 100 }]);
  });

  it("C3-MAN-044 the device sends only the defibrillate action for the shock: the effect on the patient is the server's", () => {
    const harness = readyRig();
    const before = harness.actions.length;
    hold(harness, "shock", 200);
    expect(harness.actions.slice(before).map((action) => action.type)).toEqual(["defibrillate"]);
  });

  it("C3-SET-094 the impulse is constant: the shock carries the energy only", () => {
    const harness = readyRig();
    hold(harness, "shock", 200);
    expect(Object.keys(defibrillations(harness)[0] ?? {}).sort()).toEqual([
      "at",
      "energyJ",
      "shockNumber",
      "synchronized",
      "type",
    ]);
  });

  it("C3-MAN-045 the shock counter is not reset by a change of mode", () => {
    const harness = readyRig();
    hold(harness, "shock", 200);
    click(harness, "aed");
    expect(therapyOf(harness).shockCount).toBe(1);
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    click(harness, "monitor");
    expect(therapyOf(harness).shockCount).toBe(1);
  });
});

describe("the Shock key when not ready", () => {
  it("C3-MAN-042 C3-CTL-050 MA40 has no effect and no tone while entering, idle or charging", () => {
    const harness = asyncRig();
    click(harness, "shock");
    expect(therapyOf(harness).phase).toBe("idle");
    click(harness, "charge");
    harness.clock.advanceBy(2000);
    hold(harness, "shock", 500);
    expect(therapyOf(harness).phase).toBe("charging");
    expect(defibrillations(harness)).toEqual([]);
    expect(startedTones(harness)).toEqual([]);
  });

  it("C3-MAN-042 has no effect during the temporary text", () => {
    const harness = readyRig();
    hold(harness, "shock", 200);
    hold(harness, "shock", 500);
    expect(defibrillations(harness)).toHaveLength(1);
  });
});

describe("a shock with the impedance not OK", () => {
  function offRig(): Harness {
    const harness = readyRig();
    sendPatient(harness, monitoredPatient(PADS_OFF));
    return harness;
  }

  it("C3-MAN-040 MA21 MA22 OQ-694 the pads off the patient: discharge 0.5 s after the Shock press, nothing sent, Shock aborted for 3 s", () => {
    const harness = offRig();
    press(harness, "shock");
    expect(therapyOf(harness).phase).toBe("aborting");
    expect(instructionOf(harness)?.text).toBe("readyForShock");
    expect(labelsOf(harness).at(6)).toBe("cancel");
    harness.clock.advanceBy(499);
    expect(therapyOf(harness).phase).toBe("aborting");
    expect(stoppedTones(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    release(harness, "shock");
    expect(therapyOf(harness)).toMatchObject({
      phase: "idle",
      note: "shockAborted",
      charge: undefined,
    });
    expect(instructionOf(harness)?.text).toBe("shockAbortedManual");
    expect(stoppedTones(harness)).toEqual(["tone-ready"]);
    expect(labelsOf(harness).at(6)).toBe("contCpr");
    harness.clock.advanceBy(2999);
    expect(instructionOf(harness)?.text).toBe("shockAbortedManual");
    harness.clock.advanceBy(1);
    expect(instructionOf(harness)?.text).toBe("selectChargeEnergy");
    expect(defibrillations(harness)).toEqual([]);
    expect(therapyOf(harness).shockCount).toBe(0);
  });

  it("C3-MAN-040 OQ-694 OQ-780 writes No shock, restarts the CPR timer and resumes the metronome", () => {
    const harness = offRig();
    const before = eventCount(harness, "metronome.resume");
    hold(harness, "shock", 500);
    expect(logTexts(harness).at(-1)).toBe("No shock 200 J (200 J), 75 Ohm (Man.)");
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(eventCount(harness, "metronome.resume")).toBe(before + 1);
  });

  it("C3-MAN-040 MA21 Cancel during the abort discharges at once", () => {
    const harness = offRig();
    press(harness, "shock");
    harness.clock.advanceBy(100);
    click(harness, "soft7");
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", note: undefined });
    harness.clock.advanceBy(1000);
    expect(therapyOf(harness).note).toBeUndefined();
  });

  it("C3-MAN-040 Charge and Shock have no effect during the abort", () => {
    const harness = offRig();
    press(harness, "shock");
    click(harness, "charge");
    press(harness, "shock");
    expect(therapyOf(harness).phase).toBe("aborting");
  });

  it("C3-MAN-040 OQ-783 a shock hold whose pads come off before the 0.2 s ends is aborted", () => {
    const harness = readyRig();
    press(harness, "shock");
    sendPatient(harness, monitoredPatient(PADS_OFF));
    harness.clock.advanceBy(200);
    expect(therapyOf(harness).phase).toBe("aborting");
    expect(defibrillations(harness)).toEqual([]);
  });

  it("C3-MAN-010 C3-MAN-039 the pads taken off the patient do not discharge: the impedance shows HIGH and the charge is kept", () => {
    const harness = readyRig();
    sendPatient(harness, monitoredPatient(PADS_OFF));
    expect(therapyOf(harness).phase).toBe("ready");
    expect(stoppedTones(harness)).toEqual([]);
  });
});

describe("Cancel and the internal discharge", () => {
  it.each(["charging", "ready", "shockHold", "aborting"] as const)(
    "C3-MAN-037 MA14 Cancel in the %s stage discharges at once: tones stop, the bar empties, the idle text returns, Cont.CPR, the CPR timer restarts",
    (stage) => {
      const harness = asyncRig();
      click(harness, "charge");
      if (stage !== "charging") {
        harness.clock.advanceBy(5300);
      }
      if (stage === "shockHold") {
        press(harness, "shock");
      }
      if (stage === "aborting") {
        sendPatient(harness, monitoredPatient(PADS_OFF));
        press(harness, "shock");
      }
      expect(therapyOf(harness).phase).toBe(stage);
      harness.clock.advanceBy(100);
      const resumes = eventCount(harness, "metronome.resume");
      click(harness, "soft7");
      expect(therapyOf(harness)).toMatchObject({
        phase: "idle",
        charge: undefined,
        note: undefined,
      });
      expect(instructionOf(harness)?.text).toBe("selectChargeEnergy");
      expect(labelsOf(harness).at(6)).toBe("contCpr");
      expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
      expect(eventCount(harness, "metronome.resume")).toBe(resumes + 1);
      expect(defibrillations(harness)).toEqual([]);
      expect(logTexts(harness)).toEqual(ASYNC_RIG_LOG);
      harness.clock.advanceBy(60_000);
      expect(therapyOf(harness).phase).toBe("idle");
    },
  );

  it("C3-MAN-037 Cancel makes no message and no tone of its own", () => {
    const harness = readyRig();
    click(harness, "soft7");
    expect(stoppedTones(harness)).toEqual(["tone-ready"]);
    expect(startedTones(harness)).toEqual(["tone-ready"]);
    expect(snapshotOf(harness).context.messages.line).toEqual([]);
  });

  it("C3-MAN-038 MA17 discharges 30 s after ready without a shock, with the effects of Cancel and no event text", () => {
    const harness = readyRig();
    harness.clock.advanceBy(29_999);
    expect(therapyOf(harness).phase).toBe("ready");
    harness.clock.advanceBy(1);
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", charge: undefined });
    expect(stoppedTones(harness)).toEqual(["tone-ready"]);
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(logTexts(harness)).toEqual(ASYNC_RIG_LOG);
    expect(defibrillations(harness)).toEqual([]);
  });

  it("C3-MAN-038 MA17 OQ-783 the 30 s end the charge during the shock hold too", () => {
    const harness = readyRig();
    harness.clock.advanceBy(29_900);
    press(harness, "shock");
    expect(therapyOf(harness).phase).toBe("shockHold");
    harness.clock.advanceBy(100);
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", charge: undefined });
    expect(defibrillations(harness)).toEqual([]);
    harness.clock.advanceBy(1000);
    expect(defibrillations(harness)).toEqual([]);
  });

  it("C3-MAN-027 OQ-783 100 in the abort stage sets the energy without a discharge", () => {
    const harness = readyRig();
    sendPatient(harness, monitoredPatient(PADS_OFF));
    press(harness, "shock");
    click(harness, "soft3");
    expect(therapyOf(harness)).toMatchObject({ phase: "aborting", energyJ: 100 });
    harness.clock.advanceBy(500);
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", note: "shockAborted" });
  });

  it("C3-MAN-038 the 30 s start at ready, not at the Charge press", () => {
    const harness = asyncRig();
    click(harness, "charge");
    harness.clock.advanceBy(5300 + 29_000);
    expect(therapyOf(harness).phase).toBe("ready");
  });

  it("C3-MAN-038 a release of the Shock key within the hold does not extend the 30 s", () => {
    const harness = readyRig();
    harness.clock.advanceBy(10_000);
    press(harness, "shock");
    harness.clock.advanceBy(100);
    release(harness, "shock");
    harness.clock.advanceBy(19_900);
    expect(therapyOf(harness).phase).toBe("idle");
  });

  it("C3-MAN-039 MA34 OQ-693 the pads unplugged from the device discharge as Cancel (the CPR timer restarts) and Connect therapy electrodes shows", () => {
    const harness = readyRig();
    harness.clock.advanceBy(3000);
    send(harness, { type: "patient.cableOff" });
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", charge: undefined });
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(instructionOf(harness)?.text).toBe("connectTherapyElectrodes");
    expect(stoppedTones(harness)).toEqual(["tone-ready"]);
  });

  it("C3-MAN-039 MA33 the pads unplugged in the idle state change only the text; plugging them in returns the idle text (MA35)", () => {
    const harness = idleRig();
    send(harness, { type: "patient.cableOff" });
    expect(therapyOf(harness).cpr.running).toBe(false);
    send(harness, { type: "patient.cableOn" });
    expect(instructionOf(harness)?.text).toBe("assessHeartRhythm");
  });

  it.each(["aed", "analyse", "monitor", "pacer"] as const)(
    "C3-MAN-039 C3-MAN-052 C3-MAN-053 C3-MAN-054 MA27 MA28 MA29 the %s key leaves manual mode: a charge goes without a message, the CPR timer keeps running",
    (key) => {
      const harness = asyncRig();
      click(harness, "soft7");
      harness.clock.advanceBy(7000);
      chargeToReady(harness);
      click(harness, key);
      expect(therapyOf(harness)).toMatchObject({ phase: undefined, charge: undefined });
      expect(therapyOf(harness).cpr.running).toBe(true);
      expect(therapyOf(harness).cpr.seconds).toBe(12);
      expect(stoppedTones(harness)).toContain("tone-ready");
      const logs = logTexts(harness);
      expect(logs.at(key === "aed" || key === "analyse" || key === "pacer" ? -2 : -1)).toBe(
        "Defibrillator deactivated",
      );
      const last = new Map([
        ["aed", "Defibrillator activated (AED)"],
        ["analyse", "Defibrillator activated (AED)"],
        ["monitor", "Defibrillator deactivated"],
        ["pacer", "Pacer mode activated"],
      ]);
      expect(logs.at(-1)).toBe(last.get(key));
      expect(defibrillations(harness)).toEqual([]);
      harness.clock.advanceBy(40_000);
      expect(therapyOf(harness).cpr.seconds).toBe(52);
    },
  );

  it("C3-MAN-053 MA29 the Pacer key raises metronome.stop; the other keys do not", () => {
    const pacer = asyncRig();
    click(pacer, "pacer");
    expect(eventCount(pacer, "metronome.stop")).toBe(1);
    const monitor = asyncRig();
    click(monitor, "monitor");
    expect(eventCount(monitor, "metronome.stop")).toBe(0);
  });

  it("C3-MAN-052 the Analyse key only selects AED mode and does not start an analysis", () => {
    const harness = idleRig();
    click(harness, "analyse");
    expect(snapshotOf(harness).context.mode).toBe("aed");
    expect(harness.actions.map((action) => action.type)).toEqual(["powerChanged", "syncChanged"]);
  });

  it("C3-MAN-054 C3-CTL-017 a short press of Monitor selects monitoring mode and the CPR timer runs on", () => {
    const harness = asyncRig();
    click(harness, "soft7");
    click(harness, "monitor");
    expect(snapshotOf(harness).context.mode).toBe("monitoring");
    harness.clock.advanceBy(5000);
    expect(therapyOf(harness).cpr.seconds).toBe(5);
  });
});

describe("the On key and the other keys in manual mode", () => {
  it("C3-MAN-065 the On key opens Power off? and the therapy state continues under the prompt", () => {
    const harness = readyRig();
    click(harness, "on");
    expect(inState(harness, { on: { prompt: "offPrompt" } })).toBe(true);
    expect(therapyOf(harness).phase).toBe("ready");
    click(harness, "soft7");
    expect(inState(harness, { on: { prompt: "none" } })).toBe(true);
    expect(therapyOf(harness).phase).toBe("ready");
    expect(stoppedTones(harness)).toEqual([]);
  });

  it("C3-MAN-065 C3-PWR-027 a confirmed switch-off discharges without a message and without defibrillate", () => {
    const harness = readyRig();
    click(harness, "on");
    click(harness, "soft4");
    expect(defibrillations(harness)).toEqual([]);
    expect(stoppedTones(harness)).toContain("tone-ready");
    expect(harness.actions.at(-1)).toMatchObject({ type: "powerChanged", on: false });
    expect(harness.clock.pendingTimerCount()).toBeGreaterThan(0);
    harness.clock.advanceBy(6000);
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("C3-PWR-027 the hard off stops every timer of manual mode", () => {
    const harness = readyRig();
    click(harness, "soft7");
    press(harness, "on");
    harness.clock.advanceBy(8000);
    expect(snapshotOf(harness).value).toBe("off");
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });

  it("C3-MAN-050 C3-SET-095 Connect shows the Not Implemented notice and has no therapy effect in any state", () => {
    const harness = asyncRig();
    const idle = therapyOf(harness);
    click(harness, "soft6");
    expect(eventCount(harness, "notice.show")).toBe(1);
    expect(therapyOf(harness)).toMatchObject({ phase: idle.phase, energyJ: idle.energyJ });
    chargeToReady(harness);
    click(harness, "soft6");
    expect(eventCount(harness, "notice.show")).toBe(2);
    expect(therapyOf(harness).phase).toBe("ready");
  });

  it("C3-MAN-051 C3-CTL-031 softkey 5 has an empty label and no effect", () => {
    const harness = asyncRig();
    const before = therapyOf(harness);
    expect(labelsOf(harness).at(4)).toBe("-");
    click(harness, "soft5");
    expect(therapyOf(harness)).toMatchObject({ phase: before.phase, energyJ: before.energyJ });
  });

  it("C3-MAN-057 C3-SCR-071 C3-CTL-022 Back and a short Home press close a menu and remove a highlight without discharging or changing the energy", () => {
    const harness = asyncRig();
    dialPress(harness);
    chargeToReady(harness);
    rotate(harness, 1);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
    click(harness, "back");
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    rotate(harness, 1);
    dialPress(harness);
    expect(snapshotOf(harness).context.ui.menu).toBeDefined();
    click(harness, "home");
    expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
    expect(therapyOf(harness)).toMatchObject({ phase: "ready", energyJ: 200 });
  });

  it("C3-MAN-057 Home held, Alarm, Event and Browser change nothing in the therapy state", () => {
    const harness = readyRig();
    const before = therapyOf(harness);
    for (const key of ["alarm", "event", "browser"] as const) {
      click(harness, key);
    }
    hold(harness, "home", 3000);
    expect(therapyOf(harness)).toMatchObject({ phase: before.phase, energyJ: before.energyJ });
  });
});

describe("the shock times that the curves draw", () => {
  it("C3-ECG-036 an Async shock records its delivery time, the time of the defibrillate action, and not before the energy is delivered", () => {
    const harness = readyRig();
    press(harness, "shock");
    harness.clock.advanceBy(199);
    expect(therapyOf(harness).shockTimesMs).toEqual([]);
    harness.clock.advanceBy(1);
    expect(therapyOf(harness).shockTimesMs).toEqual([harness.clock.now()]);
    expect(defibrillations(harness)).toMatchObject([{ at: harness.clock.now() }]);
  });

  it("C3-ECG-036 every delivered shock adds its time, oldest first", () => {
    const harness = asyncRig();
    const times: number[] = [];
    for (let shock = 1; shock <= 3; shock += 1) {
      chargeToReady(harness);
      hold(harness, "shock", 200);
      times.push(harness.clock.now());
      harness.clock.advanceBy(3000);
    }
    expect(therapyOf(harness).shockTimesMs).toEqual(times);
  });

  it("C3-ECG-036 a release within the hold, Cancel and the discharge after 30 s deliver no energy and record no time", () => {
    const harness = readyRig();
    press(harness, "shock");
    harness.clock.advanceBy(150);
    release(harness, "shock");
    click(harness, "soft7");
    expect(therapyOf(harness).shockTimesMs).toEqual([]);
    chargeToReady(harness);
    harness.clock.advanceBy(30_000);
    expect(therapyOf(harness).phase).toBe("idle");
    expect(therapyOf(harness).shockTimesMs).toEqual([]);
  });

  it("C3-ECG-036 C3-MAN-040 a press refused for the impedance records no time", () => {
    const harness = readyRig();
    sendPatient(harness, monitoredPatient(PADS_OFF));
    hold(harness, "shock", 500);
    expect(therapyOf(harness).note).toBe("shockAborted");
    expect(therapyOf(harness).shockTimesMs).toEqual([]);
  });
});
