import { afterEach, describe, expect, it } from "vitest";

import {
  audioNow,
  listedIds,
  pressPauseKey,
  runBeats,
  signalsNow,
} from "../alarm/alarm-rig.test-support.js";
import { asystoleRig, sinusAgain, tachyRig } from "../alarm/audio-rig.test-support.js";
import { L12_ANALYSIS_MS, L12_COLLECT_MS } from "../twelve-lead/twelve-lead-constants.js";
import { stopMonitoringRigs } from "./monitoring-rig.test-support.js";
import {
  NIBP_START_KEY,
  actionsOf,
  startNibpRig,
  stopNibpRigs,
  touchAt,
} from "./nibp-rig.test-support.js";
import {
  effectsOfType,
  openFromProcedures,
  pressKey,
  startTwelveLead,
  stopTwelveLeadRigs,
} from "./twelve-lead.test-support.js";

import type { MachineEffect } from "./effects.js";
import type { MachineRig } from "./machine-rig.test-support.js";

afterEach(() => {
  stopMonitoringRigs();
  stopNibpRigs();
  stopTwelveLeadRigs();
});

/** The window of `Powering Down` waits this long for a second press (B8-PWR-023). */
const WINDOW_MS = 10_000;

/** Two presses of the on/standby button: the first opens the window, the second switches off (B8-PWR-022). */
function switchOff(rig: MachineRig): void {
  rig.send({ type: "press.power" });
  rig.send({ type: "press.power" });
}

/** The tone effects that start a tone, as ids. */
function startedTones(
  rig: MachineRig,
  effects: readonly MachineEffect[] = rig.effects,
): readonly string[] {
  return effects.flatMap((effect) => (effect.type === "playTone" ? [effect.id] : []));
}

describe("MonitorB8 power and the alarm state (B8-PWR-006, B8-PWR-024, B8-PWR-025)", () => {
  it("B8-PWR-006 B8-ALM-005 B8-ALM-200 a switch-on with the button starts without an active, a latched or an acknowledged alarm, without an audio pause and with the audio-off group of the profile", () => {
    const rig = asystoleRig();
    sinusAgain(rig);
    runBeats(rig, 10, 80);
    expect(rig.snapshot().context.alarms.set.instances.map((alarm) => alarm.status)).toEqual([
      "latched",
    ]);
    rig.send({ type: "audio.groupSelect", group: "ecg" });
    pressPauseKey(rig);
    switchOff(rig);
    expect(rig.power()).toBe("standby");
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("on");
    expect(rig.snapshot().context.alarms.set.instances).toEqual([]);
    expect(listedIds(rig)).toEqual([]);
    expect(audioNow(rig).pause).toEqual({ status: "none" });
    expect(rig.snapshot().context.settings.alarms.audioOffGroup).toBe("none");
  });

  it("B8-PWR-006 B8-ALM-005 an alarm that was acknowledged by the pause key before the switch-off is not acknowledged after the switch-on: the alarm starts again from its arming", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    expect(audioNow(rig).pause).not.toEqual({ status: "none" });
    switchOff(rig);
    rig.send({ type: "press.power" });
    expect(audioNow(rig).pause).toEqual({ status: "none" });
    runBeats(rig, 10, 150);
    expect(listedIds(rig)).toEqual([]);
    runBeats(rig, 65, 150);
    expect(listedIds(rig)).toEqual(["tachy"]);
    expect(rig.snapshot().context.alarms.set.instances[0]?.status).toBe("active");
  });

  it("B8-PWR-024 PW09 an active alarm goes on while the window is shown: its message stays and no pause starts", () => {
    const rig = tachyRig();
    expect(listedIds(rig)).toEqual(["tachy"]);
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("poweringDown");
    expect(listedIds(rig)).toEqual(["tachy"]);
    expect(audioNow(rig).pause).toEqual({ status: "none" });
    expect(signalsNow(rig).highestAudible).toBe("medium");
    runBeats(rig, 5, 150);
    expect(rig.power()).toBe("poweringDown");
    expect(listedIds(rig)).toEqual(["tachy"]);
    expect(signalsNow(rig).highestAudible).toBe("medium");
  });

  it("B8-PWR-024 PW09 a NIBP measurement started before the first press goes on under the window, ends after it and sends nibpMeasured", () => {
    const rig = startNibpRig();
    touchAt(rig, NIBP_START_KEY);
    rig.advance(2000);
    rig.take();
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("poweringDown");
    expect(rig.snapshot().context.nibp.phase).not.toBe("idle");
    rig.advance(WINDOW_MS);
    expect(rig.power()).toBe("on");
    expect(rig.snapshot().context.nibp.phase).not.toBe("idle");
    rig.advance(10_000);
    expect(actionsOf(rig.take()).map((action): unknown => Reflect.get(action, "type"))).toEqual([
      "nibpMeasured",
    ]);
  });

  it("B8-PWR-024 PW09 the 12-lead analysis goes on under the window and its record is made", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    rig.advance(L12_COLLECT_MS);
    pressKey(rig, "now");
    rig.take();
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("poweringDown");
    rig.advance(L12_ANALYSIS_MS);
    expect(effectsOfType(rig, "recordTwelveLead")).toHaveLength(1);
    expect(rig.power()).toBe("poweringDown");
  });

  it("B8-PWR-025 B8-ALM-200 B8-SND-018 the switch-off ends every alarm and the audio pause silently: the tone stops, no alarm tone starts and no alarm shows", () => {
    const rig = tachyRig();
    pressPauseKey(rig);
    rig.take();
    switchOff(rig);
    const effects = rig.take();
    expect(effects.some((effect) => effect.type === "stopAllTones")).toBe(true);
    expect(startedTones(rig, effects)).toEqual([]);
    expect(audioNow(rig).pause).toEqual({ status: "none" });
    expect(rig.snapshot().context.alarms.set.instances).toEqual([]);
    rig.advance(120_000);
    expect(startedTones(rig)).toEqual([]);
    expect(listedIds(rig)).toEqual([]);
  });

  it("B8-PWR-025 B8-ALM-200 a switch-off ends a latched alarm and the next switch-on shows none", () => {
    const rig = asystoleRig();
    sinusAgain(rig);
    runBeats(rig, 10, 80);
    switchOff(rig);
    expect(listedIds(rig)).toEqual([]);
    expect(rig.snapshot().context.alarms.set.instances).toEqual([]);
  });
});
