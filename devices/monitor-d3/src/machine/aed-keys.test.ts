import { describe, expect, it } from "vitest";

import { chargeTimeMs } from "../therapy/charge-time.js";
import {
  NOT_SHOCKABLE,
  SHOCKABLE,
  advanceToChargePhase,
  advanceToCharged,
  aedOf,
  aedRig,
  force,
  phaseOf,
  showPatient,
} from "./aed-rig.test-support.js";
import { actionsOfType, soundLog, tapKey, therapyOf } from "./manual-rig.test-support.js";
import { nibpOf, measuredOf, showCuff } from "./nibp.test-support.js";
import { noticeShown } from "./selectors.js";
import { runningOn, tap } from "./ui.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

/** The key tones played so far. */
function keyTones(rig: MachineRig): number {
  return rig.sound.plays.filter((play) => play.id === "tone-key").length;
}

describe("MonitorD3 AED soft keys: Pause for CPR and Resume Analyzing", () => {
  it("D3-AED-037 AE13 Pause for CPR in the analysis stops it without a decision and enters the CPR status; the forced decision stays armed", () => {
    const rig = aedRig();
    force(rig, "noShock");
    rig.advance(3000);
    tapKey(rig, "soft1");
    expect(phaseOf(rig)).toBe("cpr");
    rig.advance(100_000);
    expect(phaseOf(rig)).toBe("cpr");
    expect(actionsOfType(rig, "analysisDecided")).toEqual([]);
    expect(therapyOf(rig).override).toBe("noShock");
  });

  it("D3-AED-077 D3-AED-034 an armed forced decision stays through the CPR status and decides the next analysis, and is consumed by it", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    force(rig, "shock");
    tapKey(rig, "soft1");
    expect(phaseOf(rig)).toBe("cpr");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(1);
    rig.advance(100_000);
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(1);
    expect(therapyOf(rig).override).toBe("shock");
    tapKey(rig, "soft1");
    expect(phaseOf(rig)).toBe("analyzing");
    rig.advance(6000);
    expect(phaseOf(rig)).toBe("shockAdvised");
    expect(actionsOfType(rig, "analysisDecided")).toMatchObject([{ decision: "shock" }]);
    expect(therapyOf(rig).override).toBe("auto");
  });

  it.each(["shockAdvised", "charging", "charged"] as const)(
    "D3-AED-046 AE18 Pause for CPR in %s removes the charge silently (tones stop, light off) and enters the CPR status",
    (phase) => {
      const rig = aedRig();
      advanceToChargePhase(rig, phase);
      expect(phaseOf(rig)).toBe(phase);
      const before = soundLog(rig).length;
      tapKey(rig, "soft1");
      expect(phaseOf(rig)).toBe("cpr");
      expect(therapyOf(rig).charge).toBeUndefined();
      const stops = soundLog(rig)
        .slice(before)
        .filter((line) => line.startsWith("stop "));
      expect(stops).toEqual(
        phase === "charging"
          ? ["stop tone-charging"]
          : phase === "charged"
            ? ["stop tone-charge-done"]
            : [],
      );
      expect(actionsOfType(rig, "defibrillate")).toHaveLength(0);
      rig.advance(60_000);
      expect(phaseOf(rig)).toBe("cpr");
      expect(therapyOf(rig).charge).toBeUndefined();
    },
  );

  it("D3-AED-051 AE25 Pause for CPR in shockDelivered enters the CPR status at once and cancels the state's own end", () => {
    const rig = aedRig({ aed: { shockSeries: 3 } });
    advanceToCharged(rig);
    tapKey(rig, "shock");
    rig.advance(500);
    tapKey(rig, "soft1");
    expect(phaseOf(rig)).toBe("cpr");
    expect(aedOf(rig)?.series).toBe(0);
    rig.advance(1000);
    expect(phaseOf(rig)).toBe("cpr");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(1);
  });

  it("D3-AED-067 AE25 Pause for CPR in noShock enters the CPR status at once", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    rig.advance(6000 + 1000);
    expect(phaseOf(rig)).toBe("noShock");
    tapKey(rig, "soft1");
    expect(phaseOf(rig)).toBe("cpr");
    rig.advance(1000);
    expect(phaseOf(rig)).toBe("cpr");
  });

  it("D3-AED-071 AE25 Pause for CPR in nsaMonitor ends the monitoring and enters the CPR status; at its end an analysis starts", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE, aed: { nsaAction: "monitor" } });
    rig.advance(6000 + 5000);
    tapKey(rig, "soft1");
    expect(phaseOf(rig)).toBe("cpr");
    showPatient(rig, SHOCKABLE);
    expect(phaseOf(rig)).toBe("cpr");
    rig.advance(120_000);
    expect(phaseOf(rig)).toBe("analyzing");
  });

  it.each(["connectCable", "applyPads", "impedanceHigh"] as const)(
    "D3-AED-090 soft1 is blank in %s: a press does nothing, plays no tone",
    (phase) => {
      const rig =
        phase === "impedanceHigh"
          ? aedRig({ simulation: { padImpedanceOhm: 400 } })
          : aedRig({
              patient:
                phase === "applyPads" ? { ...SHOCKABLE, attachments: { pads: false } } : SHOCKABLE,
              simulation: { therapyCable: phase === "applyPads" },
            });
      if (phase === "impedanceHigh") {
        advanceToCharged(rig);
        tapKey(rig, "shock");
      }
      expect(phaseOf(rig)).toBe(phase);
      const tones = keyTones(rig);
      const before = rig.log.length;
      tapKey(rig, "soft1");
      expect(phaseOf(rig)).toBe(phase);
      expect(keyTones(rig)).toBe(tones);
      expect(rig.log).toHaveLength(before);
      expect(noticeShown(rig.snapshot())).toBe(false);
    },
  );

  it("D3-AED-080 AE31 Resume Analyzing ends the CPR status at once: the metronome stops with cprMetronome off and an analysis starts", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    tapKey(rig, "soft1");
    rig.advance(3000 + 10_000);
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([{ on: true }]);
    tapKey(rig, "soft1");
    expect(phaseOf(rig)).toBe("analyzing");
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([{ on: true }, { on: false }]);
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(2);
    rig.advance(5000);
    expect(actionsOfType(rig, "cprMetronome")).toHaveLength(2);
  });

  it("D3-AED-083 Resume Analyzing within 3 s of the CPR start sends no cprMetronome at all", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    tapKey(rig, "soft1");
    rig.advance(2999);
    tapKey(rig, "soft1");
    expect(phaseOf(rig)).toBe("analyzing");
    rig.advance(10_000);
    expect(actionsOfType(rig, "cprMetronome")).toEqual([]);
  });

  it("D3-AED-095 a soft-key press with an effect plays tone-key once", () => {
    const rig = aedRig();
    const before = keyTones(rig);
    tapKey(rig, "soft1");
    expect(keyTones(rig)).toBe(before + 1);
    tapKey(rig, "soft2");
    expect(keyTones(rig)).toBe(before + 2);
    tapKey(rig, "soft3");
    expect(keyTones(rig)).toBe(before + 3);
  });
});

describe("MonitorD3 AED soft keys: contrast and voice volume", () => {
  it("D3-AED-091 High Contrast switches the whole screen to high contrast and Full Color back; the choice stays across mode changes", () => {
    const rig = aedRig();
    expect(rig.snapshot().context.traineeSettings.highContrast).toBe(false);
    tapKey(rig, "soft2");
    expect(rig.snapshot().context.traineeSettings.highContrast).toBe(true);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.snapshot().context.traineeSettings.highContrast).toBe(true);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(rig.snapshot().context.traineeSettings.highContrast).toBe(true);
    tapKey(rig, "soft2");
    expect(rig.snapshot().context.traineeSettings.highContrast).toBe(false);
  });

  it("D3-AED-093 each press steps the voice volume Low, Med, High, Low; D3-AED-094 it starts at aed.voiceVolume and is kept across mode changes", () => {
    const rig = aedRig({ aed: { voiceVolume: "low" } });
    const volume = (): string => rig.snapshot().context.traineeSettings.voiceVolume;
    expect(volume()).toBe("low");
    tapKey(rig, "soft3");
    expect(volume()).toBe("med");
    tapKey(rig, "soft3");
    expect(volume()).toBe("high");
    tapKey(rig, "soft3");
    expect(volume()).toBe("low");
    tapKey(rig, "soft3");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(volume()).toBe("med");
  });

  it("D3-AED-094 a new mission takes aed.voiceVolume again", () => {
    const rig = aedRig({ aed: { voiceVolume: "med" } });
    tapKey(rig, "soft3");
    expect(rig.snapshot().context.traineeSettings.voiceVolume).toBe("high");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(20_000);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.advance(2000);
    expect(rig.snapshot().context.traineeSettings.voiceVolume).toBe("med");
  });
});

describe("MonitorD3 AED hard keys", () => {
  it("D3-AED-047 D3-AED-048 Shock acts only in charged; in every other state it has no effect, no tone and no notice, and the device never shocks by itself", () => {
    const rig = aedRig();
    const states: Record<string, number> = { analyzing: 0, shockAdvised: 6000, charging: 2600 };
    for (const [phase, wait] of Object.entries(states)) {
      rig.advance(wait);
      expect(phaseOf(rig)).toBe(phase);
      const log = rig.log.length;
      tapKey(rig, "shock");
      expect(rig.log, phase).toHaveLength(log);
    }
    expect(noticeShown(rig.snapshot())).toBe(false);
    advanceToCharged(rig);
    rig.advance(10_000);
    expect(actionsOfType(rig, "defibrillate")).toHaveLength(0);
    expect(keyTones(rig)).toBe(0);
  });

  it("D3-AED-096 Lead Select, Alarm Pause, NIBP and Menu are inactive: no effect, no tone, no notice", () => {
    const rig = aedRig();
    for (const key of ["lead", "alarmPause", "nibp", "menu"] as const) {
      const before = rig.log.length;
      tapKey(rig, key);
      expect(rig.log, key).toHaveLength(before);
    }
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(noticeShown(rig.snapshot())).toBe(false);
    expect(keyTones(rig)).toBe(0);
  });

  it("D3-AED-096 the Gain key keeps its function: it steps the gain of wave1", () => {
    const rig = aedRig();
    const gain = (): string => rig.snapshot().context.traineeSettings.ecg.gain1;
    const before = gain();
    tapKey(rig, "gain");
    expect(gain()).not.toBe(before);
    expect(keyTones(rig)).toBe(1);
  });

  it("D3-AED-097 D3-EVT-006 the Event key marks event A Generic directly, without the menu and without changing the AED state", () => {
    const rig = aedRig();
    rig.advance(1000);
    const phase = aedOf(rig);
    tapKey(rig, "event");
    expect(actionsOfType(rig, "eventMarked")).toMatchObject([{ eventKey: "generic" }]);
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(aedOf(rig)).toBe(phase);
  });

  it("D3-AED-098 the energy keys and Charge have no effect, no tone and no notice, in every state", () => {
    const rig = aedRig();
    for (const wait of [0, 6000, 2600, chargeTimeMs(200)]) {
      rig.advance(wait);
      const before = rig.log.length;
      const aed = aedOf(rig);
      const charge = therapyOf(rig).charge;
      for (const key of ["energyUp", "energyDown", "charge"] as const) {
        tapKey(rig, key);
      }
      expect(rig.log).toHaveLength(before);
      expect(aedOf(rig)).toBe(aed);
      expect(therapyOf(rig).charge).toBe(charge);
    }
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-AED-101 D3-NBP-052 scheduled NIBP measurements are paused in AED mode until the device leaves it", () => {
    const rig = runningOn("monitor", { therapyAccess: "direct", nibp: { interval: 5 } });
    showCuff(rig);
    tap(rig, "nibp");
    rig.advance(30_000);
    expect(measuredOf(rig)).toHaveLength(1);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.advance(900_000);
    expect(measuredOf(rig)).toHaveLength(1);
    expect(nibpOf(rig).phase).toBe("idle");
  });
});
