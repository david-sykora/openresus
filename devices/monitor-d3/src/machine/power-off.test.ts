import { afterEach, describe, expect, it } from "vitest";

import { indicatorsOf } from "./indicators.js";
import { createRig, withMains } from "./machine-rig.test-support.js";
import { countdownOf, modeOf, screenViewOf } from "./selectors.js";

import type { ModePosition } from "./events.js";
import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

/** A device with mains on, switched on into a mode and run until the lamp test is over (4.0 s), its log cleared. */
function running(
  position: Exclude<ModePosition, "off"> = "monitor",
  recordModes = false,
): MachineRig {
  const rig = createRig({ setup: withMains(true), recordModes });
  rigs.push(rig);
  rig.send({ type: "modeKnob.turn", position });
  rig.advance(4000);
  rig.log.length = 0;
  return rig;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

describe("MonitorD3 power: the switch-off delay", () => {
  it("D3-PWR-001 D3-PWR-020 PW08 a turn to off while on starts the delay: the countdown phase with the count 10, the black screen view and no action yet", () => {
    const rig = running();
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.power()).toBe("shuttingDown");
    expect(rig.snapshot().matches({ shuttingDown: "countdown" })).toBe(true);
    expect(countdownOf(rig.snapshot())).toBe(10);
    expect(screenViewOf(rig.snapshot())).toBe("countdown");
    expect(rig.actions.at(-1)).toMatchObject({ on: true });
    expect(rig.sound.calls).toEqual(["play tone-startup"]);
  });

  it("D3-PWR-020 PW09 the count falls by one each second from 10 s to 1 s: at 999 ms and at 1000 ms of every step", () => {
    const rig = running();
    rig.send({ type: "modeKnob.turn", position: "off" });
    for (let count = 10; count >= 2; count -= 1) {
      rig.advance(999);
      expect(countdownOf(rig.snapshot()), `${String(count)} at 999`).toBe(count);
      rig.advance(1);
      expect(countdownOf(rig.snapshot()), `${String(count - 1)} at 1000`).toBe(count - 1);
      expect(rig.snapshot().matches({ shuttingDown: "countdown" })).toBe(true);
    }
    expect(countdownOf(rig.snapshot())).toBe(1);
  });

  it("D3-PWR-021 at the start of the countdown the mode is left (the exit list of the old mode runs), no alarm is presented: the lamp is unlit and no tone is requested", () => {
    const rig = running("manual", true);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.log).toEqual(["exit manual"]);
    expect(modeOf(rig.snapshot())).toBeUndefined();
    expect(indicatorsOf(rig.snapshot(), rig.clock.now()).lamp).toEqual({
      colour: "none",
      flashing: false,
    });
    expect(rig.sound.calls).toEqual(["play tone-startup"]);
  });

  it("D3-PWR-022 PW10 a turn to a mode during the countdown cancels the switch-off and enters that mode as at a mode change, without start-up; the mission goes on", () => {
    const rig = running("monitor", true);
    const mission = rig.snapshot().context.missionStartedAt;
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(4000);
    rig.log.length = 0;
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(rig.power()).toBe("on");
    expect(modeOf(rig.snapshot())).toBe("pacer");
    expect(rig.snapshot().matches({ on: { phase: "running" } })).toBe(true);
    expect(rig.log).toEqual(["enter pacer"]);
    expect(rig.snapshot().context.missionStartedAt).toBe(mission);
    expect(rig.powerChanges().filter((change) => change.on)).toHaveLength(1);
    expect(rig.sound.calls).toEqual(["play tone-startup"]);
    // The countdown timers are gone; the one timer left is the wake-up of the CO2 start-up (D3-CO2-002).
    expect(rig.clock.pendingTimerCount()).toBe(1);
  });

  it("D3-PWR-022 a switch-off after a cancelled one counts again from 10 s", () => {
    const rig = running();
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(6000);
    expect(countdownOf(rig.snapshot())).toBe(4);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(countdownOf(rig.snapshot())).toBe(10);
    rig.advance(10_000);
    expect(rig.snapshot().matches({ shuttingDown: "closing" })).toBe(true);
  });

  it("D3-PWR-023 PW11 after 10 s the closing phase begins: stopAll, then powerChanged off at its start, which ends the mission", () => {
    const rig = running();
    rig.send({ type: "modeKnob.turn", position: "off" });
    const turnedAt = rig.clock.now();
    rig.advance(9999);
    expect(rig.snapshot().matches({ shuttingDown: "countdown" })).toBe(true);
    expect(rig.log).toEqual([]);
    rig.advance(1);
    expect(rig.snapshot().matches({ shuttingDown: "closing" })).toBe(true);
    expect(screenViewOf(rig.snapshot())).toBe("closing");
    expect(rig.log).toEqual(["stopAll", "send powerChanged false"]);
    expect(rig.actions.at(-1)).toEqual({ type: "powerChanged", on: false, at: turnedAt + 10_000 });
  });

  it("D3-PWR-023 the closing phase lasts 2.5 s and cannot be cancelled: a turn to a mode only changes the position", () => {
    const rig = running();
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(10_000);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(rig.snapshot().matches({ shuttingDown: "closing" })).toBe(true);
    expect(rig.snapshot().context.knob).toBe("aed");
    rig.advance(2499);
    expect(rig.snapshot().matches({ shuttingDown: "closing" })).toBe(true);
    expect(rig.log).toEqual(["stopAll", "send powerChanged false"]);
  });

  it("D3-PWR-024 PW12 at the end of the closing phase with the knob at off the device is dark and off", () => {
    const rig = running();
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_499);
    expect(rig.power()).toBe("shuttingDown");
    rig.advance(1);
    expect(rig.power()).toBe("off");
    expect(screenViewOf(rig.snapshot())).toBe("dark");
    expect(rig.clock.pendingTimerCount()).toBe(0);
  });

  it("D3-PWR-024 D3-PWR-003 PW13 at the end of the closing phase with the knob at a mode the device switches on again as PW01: a new mission, powerChanged on, the start-up", () => {
    const rig = running();
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(10_000);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    rig.advance(2500);
    expect(rig.power()).toBe("starting");
    expect(rig.snapshot().context.missionStartedAt).toBe(rig.clock.now());
    expect(rig.actions.at(-1)).toEqual({ type: "powerChanged", on: true, at: rig.clock.now() });
    rig.advance(2000);
    expect(rig.power()).toBe("on");
    expect(modeOf(rig.snapshot())).toBe("pacer");
    expect(rig.sound.calls.filter((call) => call === "play tone-startup")).toHaveLength(2);
  });

  it("D3-PWR-025 at the end of the countdown the stop actions of the regions come first and powerChanged off is the last action of the mission", () => {
    const rig = running("aed", true);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(10_000);
    expect(rig.log).toEqual(["exit aed", "clearVoices", "stopAll", "send powerChanged false"]);
  });

  it("D3-PWR-025 at an abandoned start-up powerChanged off is the last action", () => {
    const rig = createRig({ setup: withMains(true) });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.log).toEqual(["send powerChanged true", "send powerChanged false"]);
  });
});
