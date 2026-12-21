import { describe, expect, it } from "vitest";

import { click, press, release, send, sendPatient, snapshotOf } from "./harness.test-support.js";
import {
  PADS_OFF,
  chargeToReady,
  idleRig,
  instructionOf,
  labelsOf,
  logTexts,
  monitoredPatient,
  selectSync,
  startedTones,
  stoppedTones,
} from "./manual-rig.test-support.js";
import { defibrillations, qrs, readyIn, therapyOf } from "./sync-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The entry of the latest shock in the event log. */
function lastShockEntry(harness: Harness): string | undefined {
  return logTexts(harness)
    .filter((text) => text.startsWith("Shock "))
    .at(-1);
}

describe("the Shock key in Sync mode", () => {
  it("C3-SYN-009 SY10 SY11 the held Shock key delivers 15 ms after the QRS, synchronised, and not before", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    expect(therapyOf(harness).phase).toBe("syncHold");
    harness.clock.advanceBy(5000);
    expect(defibrillations(harness)).toEqual([]);
    qrs(harness);
    harness.clock.advanceBy(14);
    expect(defibrillations(harness)).toEqual([]);
    expect(therapyOf(harness).phase).toBe("syncHold");
    harness.clock.advanceBy(1);
    expect(defibrillations(harness)).toMatchObject([
      { energyJ: 200, synchronized: true, shockNumber: 1 },
    ]);
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", shockCount: 1, charge: undefined });
  });

  it("C3-SYN-009 SY13 releasing the key before a QRS delivers nothing and the device stays ready; the next press can deliver", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    harness.clock.advanceBy(700);
    release(harness, "shock");
    expect(therapyOf(harness).phase).toBe("ready");
    qrs(harness);
    harness.clock.advanceBy(100);
    expect(defibrillations(harness)).toEqual([]);
    press(harness, "shock");
    qrs(harness);
    harness.clock.advanceBy(15);
    release(harness, "shock");
    expect(defibrillations(harness)).toMatchObject([{ synchronized: true, shockNumber: 1 }]);
  });

  it("C3-SYN-009 a QRS without the Shock key held delivers nothing", () => {
    const harness = readyIn("sync");
    qrs(harness);
    harness.clock.advanceBy(100);
    expect(defibrillations(harness)).toEqual([]);
    expect(therapyOf(harness).phase).toBe("ready");
  });

  it("C3-SYN-010 OQ-710 without a QRS nothing is delivered, nothing shows, tone-ready continues and the 30 s discharge ends the hold", () => {
    const harness = readyIn("sync");
    const line = snapshotOf(harness).context.messages.line;
    const tones = startedTones(harness);
    harness.clock.advanceBy(1000);
    press(harness, "shock");
    harness.clock.advanceBy(20_000);
    expect(defibrillations(harness)).toEqual([]);
    expect(therapyOf(harness)).toMatchObject({ phase: "syncHold", note: undefined });
    expect(instructionOf(harness)?.text).toBe("readyForShock");
    expect(snapshotOf(harness).context.messages.line).toEqual(line);
    expect(startedTones(harness)).toEqual(tones);
    expect(stoppedTones(harness)).not.toContain("tone-ready");
    harness.clock.advanceBy(8999);
    expect(therapyOf(harness).phase).toBe("syncHold");
    harness.clock.advanceBy(1);
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", charge: undefined });
    expect(stoppedTones(harness)).toContain("tone-ready");
    qrs(harness);
    harness.clock.advanceBy(100);
    expect(defibrillations(harness)).toEqual([]);
    expect(lastShockEntry(harness)).toBeUndefined();
  });

  it("C3-SYN-012 the entry names the selected and the applied mode, and the counters, timers, note and metronome act as after an Async shock", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    qrs(harness);
    harness.clock.advanceBy(15);
    expect(lastShockEntry(harness)).toBe(
      "Shock 200 J (200 J), 75 Ohm (Man.); sync mode selected: Sync, applied:Sync",
    );
    expect(therapyOf(harness)).toMatchObject({ note: "shockPerformed", shockCount: 1 });
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(instructionOf(harness)?.text).toBe("shockPerformedCpr");
    expect(labelsOf(harness).at(6)).toBe("contCpr");
    expect(stoppedTones(harness)).toContain("tone-ready");
    harness.clock.advanceBy(2400);
    expect(therapyOf(harness).note).toBeUndefined();
  });

  it("C3-SYN-013 C3-MAN-055 the mode stays after the shock and the next shock is synchronised again", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    qrs(harness);
    harness.clock.advanceBy(15);
    release(harness, "shock");
    expect(snapshotOf(harness).context.sync.mode).toBe("sync");
    chargeToReady(harness);
    press(harness, "shock");
    harness.clock.advanceBy(3000);
    expect(defibrillations(harness)).toHaveLength(1);
    qrs(harness);
    harness.clock.advanceBy(15);
    expect(
      defibrillations(harness).map((shock) => [shock.shockNumber, shock.synchronized]),
    ).toEqual([
      [1, true],
      [2, true],
    ]);
  });

  it("C3-SYN-018 the ready text in Sync mode is Ready for shock, before and during the hold", () => {
    const harness = readyIn("sync");
    expect(instructionOf(harness)).toEqual({ text: "readyForShock", jog: false });
    press(harness, "shock");
    expect(instructionOf(harness)).toEqual({ text: "readyForShock", jog: false });
  });

  it("C3-SYN-019 synchronisation adds no sound: the tones of the charge are those of an Async charge", () => {
    const sync = readyIn("sync");
    press(sync, "shock");
    qrs(sync);
    sync.clock.advanceBy(15);
    const async = readyIn("async");
    press(async, "shock");
    async.clock.advanceBy(200);
    expect(startedTones(sync)).toEqual(startedTones(async));
    expect(stoppedTones(sync)).toEqual(stoppedTones(async));
  });
});

describe("the Shock key in Auto Sync mode", () => {
  it("C3-SYN-011 SY11 a QRS within the second releases the shock synchronised 15 ms later and cancels the window", () => {
    const harness = readyIn("autoSync");
    press(harness, "shock");
    harness.clock.advanceBy(400);
    qrs(harness);
    harness.clock.advanceBy(15);
    expect(defibrillations(harness)).toMatchObject([{ synchronized: true, shockNumber: 1 }]);
    expect(lastShockEntry(harness)).toBe(
      "Shock 200 J (200 J), 75 Ohm (Man.); sync mode selected: Auto, applied:Sync",
    );
    harness.clock.advanceBy(5000);
    expect(defibrillations(harness)).toHaveLength(1);
  });

  it("C3-SYN-011 SY14 without a QRS the shock is released asynchronously 1 s after the press, not before", () => {
    const harness = readyIn("autoSync");
    press(harness, "shock");
    harness.clock.advanceBy(999);
    expect(defibrillations(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(defibrillations(harness)).toMatchObject([
      { energyJ: 200, synchronized: false, shockNumber: 1 },
    ]);
    expect(lastShockEntry(harness)).toBe(
      "Shock 200 J (200 J), 75 Ohm (Man.); sync mode selected: Auto, applied:Async",
    );
    expect(therapyOf(harness)).toMatchObject({
      phase: "idle",
      shockCount: 1,
      note: "shockPerformed",
    });
  });

  it("C3-SYN-011 OQ-714 releasing the key before a QRS and before the second delivers nothing, and the window ends with the release", () => {
    const harness = readyIn("autoSync");
    press(harness, "shock");
    harness.clock.advanceBy(600);
    release(harness, "shock");
    expect(therapyOf(harness).phase).toBe("ready");
    harness.clock.advanceBy(5000);
    expect(defibrillations(harness)).toEqual([]);
    expect(therapyOf(harness).phase).toBe("ready");
  });

  it("C3-SYN-011 a new press starts a new window of 1 s", () => {
    const harness = readyIn("autoSync");
    press(harness, "shock");
    harness.clock.advanceBy(600);
    release(harness, "shock");
    harness.clock.advanceBy(300);
    press(harness, "shock");
    harness.clock.advanceBy(999);
    expect(defibrillations(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(defibrillations(harness)).toMatchObject([{ synchronized: false }]);
  });

  it("C3-SYN-004 C3-SYN-012 Async mode releases after 0.2 s and names the mode Async twice", () => {
    const harness = readyIn("async");
    press(harness, "shock");
    qrs(harness);
    harness.clock.advanceBy(199);
    expect(defibrillations(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(defibrillations(harness)).toMatchObject([{ synchronized: false }]);
    expect(lastShockEntry(harness)).toBe(
      "Shock 200 J (200 J), 75 Ohm (Man.); sync mode selected: Async, applied:Async",
    );
  });
});

describe("holds, discharges and the impedance", () => {
  it("C3-SYN-021 MA14 SY16 Cancel in the sync hold discharges at once; a later QRS or window delivers nothing", () => {
    const harness = readyIn("autoSync");
    press(harness, "shock");
    harness.clock.advanceBy(300);
    click(harness, "soft7");
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", charge: undefined });
    expect(stoppedTones(harness)).toContain("tone-ready");
    qrs(harness);
    harness.clock.advanceBy(5000);
    expect(defibrillations(harness)).toEqual([]);
    expect(therapyOf(harness).shockCount).toBe(0);
  });

  it("C3-SYN-021 MA34 SY16 the pads unplugged from the device end the hold", () => {
    const harness = readyIn("autoSync");
    press(harness, "shock");
    send(harness, { type: "patient.cableOff" });
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", charge: undefined });
    harness.clock.advanceBy(5000);
    expect(defibrillations(harness)).toEqual([]);
  });

  it.each(["aed", "monitor", "pacer"] as const)(
    "C3-SYN-021 MA27 MA28 MA29 SY16 the %s key ends the hold without a message and the stored mode stays",
    (key) => {
      const harness = readyIn("sync");
      press(harness, "shock");
      click(harness, key);
      expect(therapyOf(harness)).toMatchObject({ phase: undefined, charge: undefined });
      qrs(harness);
      harness.clock.advanceBy(5000);
      expect(defibrillations(harness)).toEqual([]);
      expect(snapshotOf(harness).context.sync.mode).toBe("sync");
    },
  );

  it("C3-SYN-021 SY12 a QRS with the pads off the patient aborts the shock: Shock aborted, nothing delivered", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    sendPatient(harness, monitoredPatient(PADS_OFF));
    expect(therapyOf(harness).phase).toBe("syncHold");
    qrs(harness);
    expect(therapyOf(harness).phase).toBe("aborting");
    harness.clock.advanceBy(500);
    expect(therapyOf(harness)).toMatchObject({
      phase: "idle",
      note: "shockAborted",
      shockCount: 0,
    });
    expect(defibrillations(harness)).toEqual([]);
    expect(logTexts(harness).at(-1)).toBe("No shock 200 J (200 J), 75 Ohm (Man.)");
  });

  it("C3-SYN-021 SY12 the end of the Auto Sync window with the pads off the patient aborts the shock", () => {
    const harness = readyIn("autoSync");
    press(harness, "shock");
    sendPatient(harness, monitoredPatient(PADS_OFF));
    harness.clock.advanceBy(1000);
    expect(therapyOf(harness).phase).toBe("aborting");
    harness.clock.advanceBy(500);
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", note: "shockAborted" });
    expect(defibrillations(harness)).toEqual([]);
  });

  it.each(["sync", "autoSync", "async"] as const)(
    "C3-SYN-021 C3-MAN-040 a press with the impedance not OK aborts at once in %s mode",
    (mode) => {
      const harness = readyIn(mode);
      sendPatient(harness, monitoredPatient(PADS_OFF));
      press(harness, "shock");
      expect(therapyOf(harness).phase).toBe("aborting");
      harness.clock.advanceBy(500);
      expect(therapyOf(harness)).toMatchObject({ phase: "idle", note: "shockAborted" });
      expect(defibrillations(harness)).toEqual([]);
    },
  );

  it("C3-SYN-021 the jog dial has no effect during the sync hold (MA39)", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    send(harness, { type: "dial.rotate", delta: 1 });
    send(harness, { type: "dial.press" });
    expect(therapyOf(harness)).toMatchObject({ phase: "syncHold", energyJ: 200 });
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
  });

  it("C3-SYN-009 C3-CPR-015 MA37 the paused metronome resumes 10 s after ready also in the sync hold", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    const before = harness.events.filter((type) => type === "metronome.resume").length;
    harness.clock.advanceBy(10_000);
    expect(harness.events.filter((type) => type === "metronome.resume").length).toBe(before + 1);
  });
});

describe("a mode applied during the charge and during the hold", () => {
  it("C3-SYN-014 OQ-711 SY09 a mode applied while ready keeps the charge, the panel and the ready tone, and the next press uses it", () => {
    const harness = readyIn("sync");
    const tones = startedTones(harness);
    selectSync(harness, "async");
    expect(therapyOf(harness)).toMatchObject({ phase: "ready", energyJ: 200 });
    expect(instructionOf(harness)?.text).toBe("readyForShock");
    expect(startedTones(harness)).toEqual(tones);
    expect(stoppedTones(harness)).toEqual([]);
    press(harness, "shock");
    expect(therapyOf(harness).phase).toBe("shockHold");
    harness.clock.advanceBy(200);
    expect(defibrillations(harness)).toMatchObject([{ synchronized: false }]);
  });

  it("C3-SYN-014 OQ-711 SY09 a mode applied while charging keeps the charge running", () => {
    const harness = idleRig();
    click(harness, "charge");
    harness.clock.advanceBy(1000);
    selectSync(harness, "sync");
    expect(therapyOf(harness).phase).toBe("charging");
    harness.clock.advanceBy(4300);
    expect(therapyOf(harness).phase).toBe("ready");
    press(harness, "shock");
    expect(therapyOf(harness).phase).toBe("syncHold");
  });

  it("C3-SYN-014 OQ-801 SY09 Sync to Async during the hold holds 0.2 s from the change and delivers asynchronously", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    harness.clock.advanceBy(3000);
    selectSync(harness, "async");
    expect(therapyOf(harness).phase).toBe("shockHold");
    harness.clock.advanceBy(199);
    expect(defibrillations(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(defibrillations(harness)).toMatchObject([{ synchronized: false }]);
    expect(lastShockEntry(harness)).toBe(
      "Shock 200 J (200 J), 75 Ohm (Man.); sync mode selected: Async, applied:Async",
    );
  });

  it("C3-SYN-014 OQ-801 SY09 Sync to Auto Sync during the hold starts the window of 1 s at the change", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    harness.clock.advanceBy(3000);
    selectSync(harness, "autoSync");
    harness.clock.advanceBy(999);
    expect(defibrillations(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(defibrillations(harness)).toMatchObject([{ synchronized: false }]);
  });

  it("C3-SYN-014 OQ-801 SY09 Auto Sync to Sync during the hold stops the window; only a QRS delivers", () => {
    const harness = readyIn("autoSync");
    press(harness, "shock");
    harness.clock.advanceBy(400);
    selectSync(harness, "sync");
    harness.clock.advanceBy(5000);
    expect(defibrillations(harness)).toEqual([]);
    expect(therapyOf(harness).phase).toBe("syncHold");
    qrs(harness);
    harness.clock.advanceBy(15);
    expect(defibrillations(harness)).toMatchObject([{ synchronized: true }]);
    expect(lastShockEntry(harness)).toBe(
      "Shock 200 J (200 J), 75 Ohm (Man.); sync mode selected: Sync, applied:Sync",
    );
  });

  it("C3-SYN-021 OQ-801 once the QRS has come, letting go of the key does not stop the shock", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    qrs(harness);
    harness.clock.advanceBy(5);
    release(harness, "shock");
    expect(therapyOf(harness).phase).toBe("syncHold");
    harness.clock.advanceBy(10);
    expect(defibrillations(harness)).toMatchObject([{ synchronized: true }]);
  });

  it("C3-SYN-021 OQ-801 a mode applied after the QRS and Cancel in the 15 ms: the mode changes nothing, Cancel ends the hold", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    qrs(harness);
    selectSync(harness, "async");
    expect(therapyOf(harness).phase).toBe("syncHold");
    harness.clock.advanceBy(15);
    expect(defibrillations(harness)).toMatchObject([{ synchronized: true }]);
    const cancelled = readyIn("sync");
    press(cancelled, "shock");
    qrs(cancelled);
    click(cancelled, "soft7");
    cancelled.clock.advanceBy(100);
    expect(defibrillations(cancelled)).toEqual([]);
    expect(therapyOf(cancelled)).toMatchObject({ phase: "idle", syncReleasing: false });
  });

  it("C3-SYN-009 OQ-801 a second QRS during the 15 ms does not deliver twice", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    qrs(harness);
    harness.clock.advanceBy(5);
    qrs(harness);
    harness.clock.advanceBy(100);
    expect(defibrillations(harness)).toHaveLength(1);
  });
});

describe("the shock times that the curves draw in Sync mode", () => {
  it("C3-ECG-036 a Sync shock records the time at which it is delivered, 15 ms after the QRS", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    harness.clock.advanceBy(300);
    qrs(harness);
    harness.clock.advanceBy(14);
    expect(therapyOf(harness).shockTimesMs).toEqual([]);
    harness.clock.advanceBy(1);
    expect(therapyOf(harness).shockTimesMs).toEqual([harness.clock.now()]);
    expect(defibrillations(harness)).toMatchObject([
      { synchronized: true, at: harness.clock.now() },
    ]);
  });

  it("C3-ECG-036 an Auto Sync shock released without a QRS after 1 s records its time too", () => {
    const harness = readyIn("autoSync");
    press(harness, "shock");
    harness.clock.advanceBy(1000);
    expect(defibrillations(harness)).toMatchObject([{ synchronized: false }]);
    expect(therapyOf(harness).shockTimesMs).toEqual([harness.clock.now()]);
  });

  it("C3-ECG-036 a release before a QRS and Cancel in the hold record no time", () => {
    const harness = readyIn("sync");
    press(harness, "shock");
    harness.clock.advanceBy(700);
    release(harness, "shock");
    expect(therapyOf(harness).shockTimesMs).toEqual([]);
    press(harness, "shock");
    click(harness, "soft7");
    qrs(harness);
    harness.clock.advanceBy(100);
    expect(therapyOf(harness).shockTimesMs).toEqual([]);
  });
});
