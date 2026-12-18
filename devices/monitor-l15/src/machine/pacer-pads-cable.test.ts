import { describe, expect, it } from "vitest";

import { ASYSTOLE_RHYTHM } from "../screen/patient.test-support.js";
import { forgetEffects, logTexts, messagesOf, padsOff, padsOn } from "./aed-rig.test-support.js";
import { PACER_ALARM_REPEAT_MS } from "./constants.js";
import { send, snapshotOf } from "./harness.test-support.js";
import {
  inView,
  pacerIsOn,
  pacerMachine,
  pacerOf,
  pacingNow,
  pacingProfile,
  pacingReports,
  pulseTimes,
} from "./pacer-rig.test-support.js";
import { selectScreen } from "./screens.js";
import { inManual, tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

const ASYSTOLE = { rhythm: ASYSTOLE_RHYTHM } as const;

/** Counts how often a tone was played so far. */
function played(harness: Harness, tone: string): number {
  return harness.tones.filter((id) => id === tone).length;
}

function screenOf(harness: Harness): string | undefined {
  return selectScreen(snapshotOf(harness));
}

/** A pacer that is on at 40 mA in asystole. */
function pacingAt40(): Harness {
  return pacingNow(ASYSTOLE, { setup: pacingProfile({ currentMa: 40 }) });
}

describe("PC02 TH116 PACER without a usable therapy cable", () => {
  it("PC02 TH116 L15-PAC-030 does not turn on: the LED stays off, tone-alert and the panel Connect cable without Cannot Charge", () => {
    const harness = pacerMachine();
    send(harness, { type: "server.cableFault" });
    forgetEffects(harness);
    tap(harness, "pacer");
    expect(pacerIsOn(harness)).toBe(false);
    expect(harness.tones).toEqual(["tone-alert"]);
    expect(inManual(harness, "connectCable")).toBe(true);
    expect(screenOf(harness)).toBe("SC-046");
    expect(messagesOf(harness)).not.toContain("cannotCharge");
    expect(harness.actions).toEqual([]);
  });

  it("PC02 TH116 L15-PAC-030 the panel closes when the cable is connected", () => {
    const harness = pacerMachine();
    send(harness, { type: "server.cableFault" });
    tap(harness, "pacer");
    send(harness, { type: "server.cableOk" });
    expect(inManual(harness, "idle")).toBe(true);
    expect(screenOf(harness)).toBe("SC-004");
  });

  it("TH116 PACER without cable with the energy dialog open shows Connect cable", () => {
    const harness = pacerMachine();
    send(harness, { type: "server.cableFault" });
    harness.clock.advanceBy(5000);
    send(harness, { type: "press.home" });
    send(harness, { type: "press.energyUp" });
    expect(inManual(harness, "energySelect")).toBe(true);
    tap(harness, "pacer");
    expect(inManual(harness, "connectCable")).toBe(true);
  });

  it("PC02 L15-PAC-035 OQ-153 the refusal plays tone-alert once and no other tone", () => {
    const harness = pacerMachine();
    send(harness, { type: "server.cableFault" });
    forgetEffects(harness);
    tap(harness, "pacer");
    tap(harness, "pacer");
    expect(harness.tones).toEqual(["tone-alert", "tone-alert"]);
  });

  it("PC02 L15-SYN-012 PACER with Sync on and a faulty cable: pacing is refused and Sync turns off anyway", () => {
    const harness = pacerMachine();
    tap(harness, "sync");
    expect(snapshotOf(harness).context.therapy.syncOn).toBe(true);
    send(harness, { type: "server.cableFault" });
    tap(harness, "pacer");
    expect(pacerIsOn(harness)).toBe(false);
    expect(snapshotOf(harness).context.therapy.syncOn).toBe(false);
  });
});

describe("PC03 PACER with the pads off the patient", () => {
  it("PC03 L15-PAC-011 turns on at 0 mA with the panel Connect electrodes and tone-alert; the setup current is not used", () => {
    const harness = pacerMachine(
      { attachments: { pads: false } },
      {
        setup: pacingProfile({ currentMa: 60 }),
      },
    );
    forgetEffects(harness);
    tap(harness, "pacer");
    expect(pacerIsOn(harness)).toBe(true);
    expect(inView(harness, "noElectrodes")).toBe(true);
    expect(pacerOf(harness)).toMatchObject({ currentMa: 0, rateBpm: 60, cause: "pads" });
    expect(screenOf(harness)).toBe("SC-045");
    expect(harness.tones).toEqual(["tone-alert"]);
    expect(pacingReports(harness)).toEqual([expect.objectContaining({ on: true, currentMa: 0 })]);
  });

  it("PC03 shows no Pacing Stopped, plays no tone-priority3 and starts no repeat", () => {
    const harness = pacerMachine({ attachments: { pads: false } });
    tap(harness, "pacer");
    expect(messagesOf(harness)).not.toContain("pacingStopped");
    harness.clock.advanceBy(PACER_ALARM_REPEAT_MS * 2);
    expect(played(harness, "tone-priority3")).toBe(0);
  });

  it("PC03 L15-PAC-011 the current cannot be raised from 0 mA until the pads are on", () => {
    const harness = pacerMachine({ attachments: { pads: false } });
    tap(harness, "pacer");
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    expect(pacerOf(harness).currentMa).toBe(0);
    padsOn(harness);
    expect(inView(harness, "line")).toBe(true);
    expect(pacerOf(harness).currentMa).toBe(0);
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    expect(inView(harness, "dialog")).toBe(true);
    expect(pacerOf(harness).currentMa).toBe(10);
  });

  it("PC22 PC03 L15-PAC-011 the panel closes when the pads are on and the current stays 0", () => {
    const harness = pacerMachine({ attachments: { pads: false } });
    tap(harness, "pacer");
    padsOn(harness);
    expect(screenOf(harness)).toBe("SC-053");
    expect(pacerOf(harness).currentMa).toBe(0);
    expect(pacerIsOn(harness)).toBe(true);
  });

  it("PC03 control matrix: RATE steps the rate behind the panel, CURRENT has no effect", () => {
    const harness = pacerMachine({ attachments: { pads: false } });
    tap(harness, "pacer");
    tap(harness, "rateUp");
    expect(pacerOf(harness).rateBpm).toBe(70);
    forgetEffects(harness);
    tap(harness, "currentUp");
    expect(harness.actions).toEqual([]);
    expect(inView(harness, "noElectrodes")).toBe(true);
  });
});

describe("PC21 PC22 the pads come off while pacing", () => {
  it("PC21 L15-PAC-020 the current is reset to 0 mA, the rate is kept, Pacing Stopped and Connect electrodes show", () => {
    const harness = pacingNow(ASYSTOLE, { setup: pacingProfile({ ratePpm: 80, currentMa: 70 }) });
    forgetEffects(harness);
    padsOff(harness, ASYSTOLE);
    expect(pacerIsOn(harness)).toBe(true);
    expect(inView(harness, "noElectrodes")).toBe(true);
    expect(pacerOf(harness)).toMatchObject({ currentMa: 0, rateBpm: 80, cause: "pads" });
    expect(messagesOf(harness)).toContain("pacingStopped");
    expect(screenOf(harness)).toBe("SC-045");
    expect(pacingReports(harness)).toEqual([
      expect.objectContaining({ on: true, rateBpm: 80, currentMa: 0 }),
    ]);
  });

  it("PC21 L15-PAC-020 OQ-153 plays tone-priority3 once at pads off", () => {
    const harness = pacingAt40();
    forgetEffects(harness);
    padsOff(harness, ASYSTOLE);
    expect(harness.tones).toEqual(["tone-priority3"]);
  });

  it("PC21 L15-PAC-020 delivers no pulse at 0 mA", () => {
    const harness = pacingAt40();
    harness.clock.advanceBy(1500);
    padsOff(harness, ASYSTOLE);
    const before = pulseTimes(harness).length;
    harness.clock.advanceBy(5000);
    expect(pulseTimes(harness)).toHaveLength(before);
  });

  it("PC21 L15-PAC-020 OQ-159 Pacing Stopped stays in the lower row until the pacer is off or the current is raised: no timeout", () => {
    const harness = pacingAt40();
    padsOff(harness, ASYSTOLE);
    harness.clock.advanceBy(120_000);
    expect(messagesOf(harness)).toContain("pacingStopped");
  });

  it("PC28 L15-PAC-020 the tone repeats every 30 s from pads off while the current is 0, the pads off or on again", () => {
    const harness = pacingAt40();
    padsOff(harness, ASYSTOLE);
    forgetEffects(harness);
    harness.clock.advanceBy(PACER_ALARM_REPEAT_MS - 1);
    expect(played(harness, "tone-priority3")).toBe(0);
    harness.clock.advanceBy(1);
    expect(played(harness, "tone-priority3")).toBe(1);
    padsOn(harness, ASYSTOLE);
    harness.clock.advanceBy(PACER_ALARM_REPEAT_MS);
    expect(played(harness, "tone-priority3")).toBe(2);
    harness.clock.advanceBy(PACER_ALARM_REPEAT_MS);
    expect(played(harness, "tone-priority3")).toBe(3);
  });

  it("PC22 L15-PAC-020 reattaching the pads closes the panel and silences only the sequence that is playing", () => {
    const harness = pacingAt40();
    padsOff(harness, ASYSTOLE);
    forgetEffects(harness);
    padsOn(harness, ASYSTOLE);
    expect(harness.stoppedTones).toEqual(["tone-priority3"]);
    expect(inView(harness, "line")).toBe(true);
    expect(screenOf(harness)).toBe("SC-053");
    expect(pacerOf(harness).currentMa).toBe(0);
    expect(messagesOf(harness)).toContain("pacingStopped");
    harness.clock.advanceBy(PACER_ALARM_REPEAT_MS);
    expect(played(harness, "tone-priority3")).toBe(1);
  });

  it("PC28 PC06 L15-PAC-020 raising the current above 0 stops the repeat and removes Pacing Stopped", () => {
    const harness = pacingAt40();
    padsOff(harness, ASYSTOLE);
    padsOn(harness, ASYSTOLE);
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    expect(pacerOf(harness).currentMa).toBe(10);
    expect(messagesOf(harness)).not.toContain("pacingStopped");
    forgetEffects(harness);
    harness.clock.advanceBy(PACER_ALARM_REPEAT_MS * 3);
    expect(played(harness, "tone-priority3")).toBe(0);
  });

  it("PC28 PC18 L15-PAC-020 turning the pacer off stops the repeat", () => {
    const harness = pacingAt40();
    padsOff(harness, ASYSTOLE);
    tap(harness, "pacer");
    forgetEffects(harness);
    harness.clock.advanceBy(PACER_ALARM_REPEAT_MS * 3);
    expect(played(harness, "tone-priority3")).toBe(0);
  });

  it("PC28 PC19 CHARGE stops the repeat too", () => {
    const harness = pacingAt40();
    padsOff(harness, ASYSTOLE);
    tap(harness, "charge");
    forgetEffects(harness);
    harness.clock.advanceBy(PACER_ALARM_REPEAT_MS * 3);
    expect(played(harness, "tone-priority3")).toBe(0);
  });

  it("PC28 L15-PAC-020 the repeat stops when the current went above 0 and does not come back when it is 0 again", () => {
    const harness = pacingAt40();
    padsOff(harness, ASYSTOLE);
    padsOn(harness, ASYSTOLE);
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    tap(harness, "currentDown");
    expect(pacerOf(harness).currentMa).toBe(0);
    forgetEffects(harness);
    harness.clock.advanceBy(PACER_ALARM_REPEAT_MS * 3);
    expect(played(harness, "tone-priority3")).toBe(0);
  });

  it("PC21 the Connect electrodes panel is hidden while the energy dialog is open and comes back after", () => {
    const harness = pacingAt40();
    padsOff(harness, ASYSTOLE);
    expect(screenOf(harness)).toBe("SC-045");
    tap(harness, "energyUp");
    expect(inManual(harness, "energySelect")).toBe(true);
    expect(screenOf(harness)).toBe("SC-040");
    send(harness, { type: "dial.press" });
    expect(screenOf(harness)).toBe("SC-045");
  });

  it("PC21 L15-PAC-020 a second loss of the pads is not a new event while the panel shows", () => {
    const harness = pacingAt40();
    padsOff(harness, ASYSTOLE);
    forgetEffects(harness);
    send(harness, { type: "patient.padsOff" });
    expect(harness.tones).toEqual([]);
  });

  it("PC21 L15-PAC-025 logs nothing for the loss of the pads", () => {
    const harness = pacingAt40();
    forgetEffects(harness);
    padsOff(harness, ASYSTOLE);
    expect(logTexts(harness)).toEqual([]);
  });
});

describe("PC26 PC27 the therapy cable is lost while pacing", () => {
  it("PC26 OQ-171 the pacer stays on at 0 mA with Connect cable without Cannot Charge, Pacing Stopped and tone-priority3", () => {
    const harness = pacingAt40();
    forgetEffects(harness);
    send(harness, { type: "server.cableFault" });
    expect(pacerIsOn(harness)).toBe(true);
    expect(inView(harness, "noElectrodes")).toBe(true);
    expect(pacerOf(harness)).toMatchObject({ currentMa: 0, cause: "cable" });
    expect(screenOf(harness)).toBe("SC-046");
    expect(messagesOf(harness)).toContain("pacingStopped");
    expect(messagesOf(harness)).not.toContain("cannotCharge");
    expect(harness.tones).toEqual(["tone-priority3"]);
    expect(pacingReports(harness)).toEqual([expect.objectContaining({ on: true, currentMa: 0 })]);
  });

  it("PC27 OQ-171 the panel closes when the cable is connected; the current stays 0", () => {
    const harness = pacingAt40();
    send(harness, { type: "server.cableFault" });
    forgetEffects(harness);
    send(harness, { type: "server.cableOk" });
    expect(inView(harness, "line")).toBe(true);
    expect(screenOf(harness)).toBe("SC-053");
    expect(pacerOf(harness).currentMa).toBe(0);
    expect(harness.stoppedTones).toEqual(["tone-priority3"]);
  });

  it("PC27 OQ-343 the cable returns while the pads are still off: the panel closes, the current stays 0 and CURRENT up has no effect", () => {
    const harness = pacingAt40();
    send(harness, { type: "server.cableFault" });
    padsOff(harness, ASYSTOLE);
    send(harness, { type: "server.cableOk" });
    expect(inView(harness, "line")).toBe(true);
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    expect(pacerOf(harness).currentMa).toBe(0);
  });

  it("PC28 PC26 the tone repeats every 30 s while the current is 0", () => {
    const harness = pacingAt40();
    send(harness, { type: "server.cableFault" });
    forgetEffects(harness);
    harness.clock.advanceBy(PACER_ALARM_REPEAT_MS * 2);
    expect(played(harness, "tone-priority3")).toBe(2);
  });

  it("PC22 pads coming back do not close the panel of a lost cable", () => {
    const harness = pacingAt40();
    send(harness, { type: "server.cableFault" });
    padsOff(harness, ASYSTOLE);
    padsOn(harness, ASYSTOLE);
    expect(inView(harness, "noElectrodes")).toBe(true);
  });
});
