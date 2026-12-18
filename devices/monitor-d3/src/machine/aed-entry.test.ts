import { describe, expect, it } from "vitest";

import { cabledPatient } from "../monitoring/patient.test-support.js";
import {
  advanceToChargePhase,
  aedOf,
  aedRig,
  force,
  phaseOf,
  showPatient,
  voicesOf,
  NOT_SHOCKABLE,
  SHOCKABLE,
} from "./aed-rig.test-support.js";
import { createRig } from "./machine-rig.test-support.js";
import {
  actionsOfType,
  chargeFully,
  manualProfile,
  manualRig,
  soundLog,
  statusNow,
  tapKey,
  therapyOf,
} from "./manual-rig.test-support.js";
import { modeOf } from "./selectors.js";

import type { MachineRig } from "./machine-rig.test-support.js";

describe("MonitorD3 entering and leaving AED mode", () => {
  it.each(["monitor", "manual", "pacer"] as const)(
    "D3-AED-001 OQ-2461 the knob at aed from %s enters AED mode; the status says mode aed and the protocol runs",
    (from) => {
      const rig = manualRig({ position: from, patient: SHOCKABLE });
      rig.send({ type: "modeKnob.turn", position: "aed" });
      expect(modeOf(rig.snapshot())).toBe("aed");
      expect(statusNow(rig).mode).toBe("aed");
      expect(phaseOf(rig)).toBe("analyzing");
    },
  );

  it("D3-AED-001 positions passed on the way have no effect: a turn from manual past monitor, off and pacer enters AED once and does not switch off", () => {
    const rig = manualRig({ position: "manual", patient: SHOCKABLE });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(modeOf(rig.snapshot())).toBe("aed");
    expect(rig.power()).toBe("on");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(1);
    expect(rig.actions.filter((action) => action.type === "powerChanged")).toHaveLength(1);
  });

  it("D3-AED-002 D3-AED-004 D3-AED-030 switched on from off into aed the device starts in AED mode after the start-up; the analysis starts when the main screen appears, a new mission with the counter 0", () => {
    const rig = createRig({ setup: manualProfile() });
    rig.send({ type: "patient.updated", snapshot: cabledPatient(SHOCKABLE) });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.advance(1999);
    expect(phaseOf(rig)).toBeUndefined();
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(0);
    rig.advance(1);
    expect(modeOf(rig.snapshot())).toBe("aed");
    expect(phaseOf(rig)).toBe("analyzing");
    expect(actionsOfType(rig, "analysisStarted")).toEqual([
      { type: "analysisStarted", at: rig.clock.now() },
    ]);
    expect(therapyOf(rig).shocks).toBe(0);
    expect(rig.snapshot().context.missionStartedAt).toBe(0);
  });

  it("D3-AED-003 D3-MAN-008 a Manual Defib charge is removed silently when the knob leaves manual for aed: no Charge Removed, the tones stop, no charge in AED mode", () => {
    const rig = manualRig({ position: "manual", patient: SHOCKABLE });
    chargeFully(rig);
    expect(therapyOf(rig).charge?.owner).toBe("manual");
    rig.sound.calls.length = 0;
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(therapyOf(rig).manual).toBeUndefined();
    expect(rig.log).toContain("stop tone-charge-done");
    expect(actionsOfType(rig, "defibrillate")).toHaveLength(0);
  });

  it("D3-AED-003 D3-SYN-019 sync ends with Manual Defib mode: syncChanged off is sent when the knob goes to aed", () => {
    const rig = manualRig({ position: "manual", patient: SHOCKABLE });
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(actionsOfType(rig, "syncChanged")).toMatchObject([{ on: true }, { on: false }]);
    expect(statusNow(rig).sync).toEqual({ on: false });
  });

  it("D3-AED-004 every entry starts the protocol from the beginning: the series count is 0 and an earlier visit's state is gone", () => {
    const rig = aedRig();
    rig.advance(6000 + 2600 + 6000);
    tapKey(rig, "shock");
    expect(aedOf(rig)?.series).toBe(1);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(aedOf(rig)).toBeUndefined();
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(aedOf(rig)).toMatchObject({ phase: "analyzing", series: 0 });
  });

  it("D3-AED-004 the first state follows the electrodes: the cable first, then the pads, then the analysis", () => {
    const noCable = manualRig({
      position: "monitor",
      patient: SHOCKABLE,
      simulation: { therapyCable: false },
    });
    noCable.send({ type: "modeKnob.turn", position: "aed" });
    expect(phaseOf(noCable)).toBe("connectCable");
    const noPads = manualRig({
      position: "monitor",
      patient: { ...NOT_SHOCKABLE, attachments: { pads: false } },
    });
    noPads.send({ type: "modeKnob.turn", position: "aed" });
    expect(phaseOf(noPads)).toBe("applyPads");
    const both = manualRig({
      position: "monitor",
      patient: { ...SHOCKABLE, attachments: { pads: false } },
      simulation: { therapyCable: false },
    });
    both.send({ type: "modeKnob.turn", position: "aed" });
    expect(phaseOf(both)).toBe("connectCable");
  });

  it("D3-AED-005 the shock counter is not reset by entering or leaving AED mode: Shocks: n is the mission counter", () => {
    const rig = manualRig({ position: "manual", patient: SHOCKABLE });
    chargeFully(rig);
    tapKey(rig, "shock");
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(therapyOf(rig).shocks).toBe(1);
    expect(statusNow(rig).shockCount).toBe(1);
    rig.advance(6000 + 2600 + 6000);
    tapKey(rig, "shock");
    expect(statusNow(rig).shockCount).toBe(2);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(statusNow(rig).shockCount).toBe(2);
  });

  it("D3-AED-006 AED mode is asynchronous: no sync state and no R-wave markers, every shock is sent synchronized false", () => {
    const rig = aedRig();
    expect(therapyOf(rig).manual).toBeUndefined();
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 90 });
    rig.advance(6000 + 2600 + 6000);
    tapKey(rig, "shock");
    expect(actionsOfType(rig, "defibrillate")).toMatchObject([{ synchronized: false }]);
    expect(statusNow(rig).sync).toEqual({ on: false });
  });

  it("D3-AED-007 AE34 leaving AED mode stops an analysis without analysisDecided, clears the voice queue and plans no further state", () => {
    const rig = aedRig();
    rig.advance(3000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(aedOf(rig)).toBeUndefined();
    expect(rig.log).toContain("clearVoices");
    rig.advance(10_000);
    expect(actionsOfType(rig, "analysisDecided")).toHaveLength(0);
    expect(voicesOf(rig).filter((voice) => voice.startsWith("voice-shock-advised"))).toEqual([]);
  });

  it("D3-AED-007 AE34 leaving AED mode removes a charge silently: the tone stops, no shock, no text, the light is dark", () => {
    const rig = aedRig();
    rig.advance(6000 + 2600 + 6000);
    expect(phaseOf(rig)).toBe("charged");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(rig.log).toContain("stop tone-charge-done");
    expect(actionsOfType(rig, "defibrillate")).toHaveLength(0);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(therapyOf(rig).manual?.message).toBeUndefined();
  });

  it("D3-AED-007 D3-AED-083 leaving AED mode ends the CPR status and stops a running metronome with cprMetronome off, once", () => {
    const rig = aedRig();
    tapKey(rig, "soft1");
    expect(phaseOf(rig)).toBe("cpr");
    rig.advance(3000);
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([{ on: true }]);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([{ on: true }, { on: false }]);
    expect(rig.snapshot().context.metronome.running).toBe(false);
    rig.advance(5000);
    expect(actionsOfType(rig, "cprMetronome")).toHaveLength(2);
  });

  describe.each(["knob at off", "loss of power"] as const)(
    "D3-AED-007 D3-AED-083 AE34 %s ends AED mode",
    (how) => {
      /** A device without a battery, so that taking the mains away is a loss of power. */
      function rigWithoutBattery(): MachineRig {
        return aedRig({ simulation: { battery1: { kind: "absent" } } });
      }

      /** The way out of AED mode under test. */
      function leave(rig: MachineRig): void {
        if (how === "knob at off") {
          rig.send({ type: "modeKnob.turn", position: "off" });
        } else {
          rig.send({ type: "server.setMains", on: false, source: "instructor" });
        }
      }

      /** The types of the metronome and power actions in the order they were sent. */
      function metronomeAndPower(rig: MachineRig): readonly string[] {
        return rig.actions.flatMap((action) => {
          if (action.type === "cprMetronome") {
            return [`cprMetronome ${action.on ? "on" : "off"}`];
          }
          return action.type === "powerChanged" ? [`powerChanged ${action.on ? "on" : "off"}`] : [];
        });
      }

      it("during an analysis no analysisDecided is sent, not even after the time of the decision", () => {
        const rig = rigWithoutBattery();
        rig.advance(3000);
        expect(phaseOf(rig)).toBe("analyzing");
        leave(rig);
        expect(aedOf(rig)).toBeUndefined();
        expect(rig.power()).not.toBe("on");
        rig.advance(60_000);
        expect(actionsOfType(rig, "analysisDecided")).toHaveLength(0);
        expect(actionsOfType(rig, "defibrillate")).toHaveLength(0);
        expect(actionsOfType(rig, "cprMetronome")).toHaveLength(0);
        expect(voicesOf(rig).filter((voice) => voice.startsWith("voice-shock-advised"))).toEqual(
          [],
        );
      });

      it("during a charge the charge is removed, its tone stops and no shock follows", () => {
        const rig = rigWithoutBattery();
        advanceToChargePhase(rig, "charging");
        expect(phaseOf(rig)).toBe("charging");
        expect(therapyOf(rig).charge).toBeDefined();
        const decided = actionsOfType(rig, "analysisDecided").length;
        leave(rig);
        expect(aedOf(rig)).toBeUndefined();
        expect(therapyOf(rig).charge).toBeUndefined();
        expect(soundLog(rig).some((line) => line === "stop tone-charging")).toBe(true);
        rig.advance(60_000);
        expect(actionsOfType(rig, "analysisDecided")).toHaveLength(decided);
        expect(actionsOfType(rig, "defibrillate")).toHaveLength(0);
        expect(soundLog(rig).filter((line) => line === "play tone-charge-done")).toEqual([]);
      });

      it("during a stored charge its tone stops and no shock follows", () => {
        const rig = rigWithoutBattery();
        advanceToChargePhase(rig, "charged");
        expect(phaseOf(rig)).toBe("charged");
        leave(rig);
        expect(therapyOf(rig).charge).toBeUndefined();
        expect(soundLog(rig).at(-1)).toBe("stop tone-charge-done");
        rig.advance(60_000);
        expect(actionsOfType(rig, "defibrillate")).toHaveLength(0);
      });

      it("during CPR with the metronome running exactly one cprMetronome off is sent, before powerChanged off", () => {
        const rig = rigWithoutBattery();
        tapKey(rig, "soft1");
        expect(phaseOf(rig)).toBe("cpr");
        rig.advance(3000);
        expect(rig.snapshot().context.metronome.running).toBe(true);
        leave(rig);
        expect(rig.snapshot().context.metronome.running).toBe(false);
        rig.advance(60_000);
        expect(metronomeAndPower(rig)).toEqual([
          "powerChanged on",
          "cprMetronome on",
          "cprMetronome off",
          "powerChanged off",
        ]);
        expect(actionsOfType(rig, "analysisDecided")).toHaveLength(0);
      });
    },
  );

  it.each(["manual", "pacer"] as const)(
    "D3-AED-008 the knob at %s with the access confirmed ends AED mode at the turn; Monitor mode runs while the dialog is open and the mode is entered when it grants access",
    (target) => {
      const rig = aedRig({ manual: { therapyAccess: "confirmed" } });
      rig.send({ type: "modeKnob.turn", position: target });
      expect(modeOf(rig.snapshot())).toBe("monitor");
      expect(aedOf(rig)).toBeUndefined();
      expect(rig.snapshot().context.dialog).toBeDefined();
      rig.send({ type: "access.granted", mode: target });
      expect(modeOf(rig.snapshot())).toBe(target);
    },
  );

  it("D3-AED-008 a cancelled access leaves the device in Monitor mode and never back in AED mode", () => {
    const rig = aedRig({ manual: { therapyAccess: "confirmed" } });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.send({ type: "dialog.close" });
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(aedOf(rig)).toBeUndefined();
  });

  it("D3-AED-009 the knob at off ends AED mode at once; back at aed within the delay re-enters from the beginning with the counter kept", () => {
    const rig = aedRig();
    rig.advance(6000 + 2600 + 6000);
    tapKey(rig, "shock");
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(aedOf(rig)).toBeUndefined();
    expect(therapyOf(rig).charge).toBeUndefined();
    rig.advance(3000);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(aedOf(rig)).toMatchObject({ phase: "analyzing", series: 0 });
    expect(therapyOf(rig).shocks).toBe(1);
  });

  it("D3-AED-009 after the switch-off delay a new switch-on into aed is a new mission: the counter is 0", () => {
    const rig = aedRig();
    rig.advance(6000 + 2600 + 6000);
    tapKey(rig, "shock");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(20_000);
    rig.send({ type: "patient.updated", snapshot: cabledPatient(SHOCKABLE) });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.advance(2000);
    expect(therapyOf(rig).shocks).toBe(0);
    expect(phaseOf(rig)).toBe("analyzing");
  });

  it("D3-AED-034 OQ-2457 the forced decision survives a new mission: the instructor's condition is not part of the mission", () => {
    const rig = aedRig();
    force(rig, "shock");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(20_000);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(therapyOf(rig).override).toBe("shock");
    showPatient(rig, NOT_SHOCKABLE);
    rig.advance(2000 + 6000);
    expect(actionsOfType(rig, "analysisDecided")).toMatchObject([{ decision: "shock" }]);
    expect(therapyOf(rig).override).toBe("auto");
  });
});
