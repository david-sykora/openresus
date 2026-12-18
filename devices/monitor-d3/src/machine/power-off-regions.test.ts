import { afterEach, describe, expect, it } from "vitest";

import { aedOf, aedRig, NOT_SHOCKABLE, voicesOf } from "./aed-rig.test-support.js";
import { indicatorsOf } from "./indicators.js";
import { chargeFully, manualRig, soundLog, tapKey, therapyOf } from "./manual-rig.test-support.js";
import { nibpOf, showCuff } from "./nibp.test-support.js";
import { pacerRig, pacingChanges, startPacing } from "./pacer-rig.test-support.js";
import { countdownOf, modeOf, screenViewOf } from "./selectors.js";
import { openMainMenu, panelOf } from "./ui.test-support.js";

import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

/** The patient the therapy needs besides the cuff: the pads and the 3-wire cable. */
const WITH_PADS: PatientOverrides = {
  attachments: { pads: true, ecgLeads: { set: "limb3", off: [] } },
};

/** A rig that the cleanup stops. */
function kept(rig: MachineRig): MachineRig {
  rigs.push(rig);
  return rig;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The requests of the machine to the server, as the log names them. */
function sent(rig: MachineRig): readonly string[] {
  return rig.log.filter((line) => line.startsWith("send "));
}

/** The first moment of the countdown: the screen is black and counts 10. */
function expectCountdownStarted(rig: MachineRig): void {
  expect(rig.power()).toBe("shuttingDown");
  expect(rig.snapshot().matches({ shuttingDown: "countdown" })).toBe(true);
  expect(countdownOf(rig.snapshot())).toBe(10);
  expect(screenViewOf(rig.snapshot())).toBe("countdown");
  expect(modeOf(rig.snapshot())).toBeUndefined();
}

/** What the start of the countdown never leaves: a panel, a dialog, the focus, a lit lamp. */
function expectNothingPresented(rig: MachineRig): void {
  const { context } = rig.snapshot();
  expect(context.panel).toBeUndefined();
  expect(context.dialog).toBeUndefined();
  expect(context.focus).toBeUndefined();
  expect(context.edit).toBeUndefined();
  expect(indicatorsOf(rig.snapshot(), rig.clock.now()).lamp).toEqual({
    colour: "none",
    flashing: false,
  });
}

describe("MonitorD3 switch-off: every region stops at the start of the countdown (D3-PWR-021)", () => {
  it("D3-PWR-021 D3-MAN-007 D3-SYN-004 D3-NBP-011 D3-OPT-030 Manual Defib with a stored charge, sync on, a NIBP measurement and Main Menu open: one turn to off removes the charge without a shock, ends sync and the measurement and closes the panel, with no action and no alarm tone", () => {
    const rig = kept(manualRig());
    showCuff(rig, WITH_PADS);
    tapKey(rig, "nibp");
    rig.advance(5000);
    expect(nibpOf(rig).phase).not.toBe("idle");
    chargeFully(rig);
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    openMainMenu(rig);
    expect(therapyOf(rig).charge).toBeDefined();
    expect(therapyOf(rig).manual?.sync.on).toBe(true);
    expect(panelOf(rig)).toBeDefined();
    const actionsBefore = rig.actions.length;
    rig.log.length = 0;

    rig.send({ type: "modeKnob.turn", position: "off" });

    expectCountdownStarted(rig);
    expectNothingPresented(rig);
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(therapyOf(rig).manual).toBeUndefined();
    expect(nibpOf(rig).phase).toBe("idle");
    expect(rig.actions.slice(actionsBefore).map((action) => action.type)).toEqual(["syncChanged"]);
    expect(rig.actions.some((action) => action.type === "defibrillate")).toBe(false);
    expect(soundLog(rig)).toContain("stop tone-charge-done");
    expect(soundLog(rig).filter((line) => line.startsWith("play "))).toEqual([]);

    rig.advance(60_000);
    expect(rig.actions.some((action) => action.type === "defibrillate")).toBe(false);
    expect(sent(rig)).toEqual(["send syncChanged", "send powerChanged false"]);
  });

  it("D3-PWR-021 D3-PAC-055 D3-NBP-011 Pacer mode with pacing on, a NIBP measurement and Main Menu open: one turn to off sends pacingChanged on false at the turn, before powerChanged off, and stops the rest", () => {
    const rig = kept(pacerRig());
    showCuff(rig, WITH_PADS);
    tapKey(rig, "nibp");
    startPacing(rig);
    rig.advance(5000);
    openMainMenu(rig);
    expect(nibpOf(rig).phase).not.toBe("idle");
    expect(pacingChanges(rig).map((change) => change.on)).toEqual([true]);
    rig.log.length = 0;

    rig.send({ type: "modeKnob.turn", position: "off" });

    expectCountdownStarted(rig);
    expectNothingPresented(rig);
    expect(rig.snapshot().context.pacer).toBeUndefined();
    expect(nibpOf(rig).phase).toBe("idle");
    expect(pacingChanges(rig).map((change) => change.on)).toEqual([true, false]);
    expect(sent(rig)).toEqual(["send pacingChanged"]);

    rig.advance(10_000);
    expect(sent(rig)).toEqual(["send pacingChanged", "send powerChanged false"]);
    expect(pacingChanges(rig)).toHaveLength(2);
  });

  it("D3-PWR-021 D3-AED-065 AED mode in the CPR status with the metronome: one turn to off ends the status and the metronome, clears the voice prompts and sends the stop of the metronome", () => {
    const rig = kept(aedRig({ patient: NOT_SHOCKABLE }));
    tapKey(rig, "soft1");
    rig.advance(4000);
    expect(aedOf(rig)?.phase).toBe("cpr");
    expect(rig.snapshot().context.metronome.running).toBe(true);
    expect(voicesOf(rig).length).toBeGreaterThan(0);
    rig.log.length = 0;

    rig.send({ type: "modeKnob.turn", position: "off" });

    expectCountdownStarted(rig);
    expectNothingPresented(rig);
    expect(aedOf(rig)).toBeUndefined();
    expect(rig.snapshot().context.metronome.running).toBe(false);
    expect(rig.actions.filter((action) => action.type === "cprMetronome")).toMatchObject([
      { on: true },
      { on: false },
    ]);
    const beats = rig.log.filter((line) => line === "playMetronome").length;
    rig.advance(5000);
    expect(rig.log.filter((line) => line === "playMetronome")).toHaveLength(beats);
    expect(rig.log).toContain("clearVoices");
  });

  it("D3-PWR-021 D3-AED-034 AED mode in an analysis: one turn to off abandons the analysis, so no decision, no charge and no shock follow", () => {
    const rig = kept(aedRig());
    rig.advance(3000);
    expect(aedOf(rig)?.phase).toBe("analyzing");
    rig.log.length = 0;

    rig.send({ type: "modeKnob.turn", position: "off" });

    expectCountdownStarted(rig);
    expectNothingPresented(rig);
    expect(aedOf(rig)).toBeUndefined();
    rig.advance(20_000);
    expect(rig.actions.filter((action) => action.type === "analysisDecided")).toEqual([]);
    expect(rig.actions.some((action) => action.type === "defibrillate")).toBe(false);
  });
});
