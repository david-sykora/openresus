import { afterEach, describe, expect, it } from "vitest";

import {
  MonitorD3StatusSchema,
  SetupProfileIdSchema,
  monitorD3AlsTrainingProfile,
  monitorD3FactoryProfile,
} from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { createTestHost } from "./host.test-support.js";
import { createMonitorD3Runtime } from "./runtime.js";
import { createRecordingSoundPort } from "./sound/sound-port.test-support.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorD3Runtime } from "./runtime.js";
import type { RecordingSoundPort } from "./sound/sound-port.test-support.js";

const runtimes: MonitorD3Runtime[] = [];

/** A test host with the device running on it. */
interface StartedRuntime extends TestHost {
  readonly runtime: MonitorD3Runtime;
  readonly sound: RecordingSoundPort;
}

function start(setup: MonitorD3SetupProfile = monitorD3FactoryProfile): StartedRuntime {
  const host = createTestHost(setup);
  const sound = createRecordingSoundPort();
  const runtime = createMonitorD3Runtime(host.context, { wallClock: host.wallClock, sound });
  runtimes.push(runtime);
  return { ...host, runtime, sound };
}

/** The factory profile with another simulation group. */
function withSimulation(
  simulation: Partial<MonitorD3SetupProfile["simulation"]>,
): MonitorD3SetupProfile {
  return {
    ...monitorD3FactoryProfile,
    simulation: { ...monitorD3FactoryProfile.simulation, ...simulation },
  };
}

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

describe("createMonitorD3Runtime", () => {
  it("D3-PWR-094 reports a device that is off with the profile in force, the battery slot and mains first", () => {
    const { statuses, runtime } = start();
    const expected = {
      powered: false,
      setupProfileId: "factory",
      batteries: { slot1: 100 },
      mains: false,
    };
    expect(runtime.status()).toEqual(expected);
    expect(statuses).toEqual([expected]);
  });

  it("D3-SET-040 D3-SET-041 reads the battery slot and mains from the simulation group of the profile", () => {
    const absent = start(withSimulation({ battery1: { kind: "absent" }, mains: true }));
    expect(absent.runtime.status()).toMatchObject({ batteries: { slot1: "absent" }, mains: true });
    const charged = start(withSimulation({ battery1: { kind: "charged", chargePercent: 37.5 } }));
    expect(charged.runtime.status().batteries).toEqual({ slot1: 37.5 });
  });

  it("D3-SET-001 reports the id of the profile in force", () => {
    const host = createTestHost();
    const runtime = createMonitorD3Runtime({
      ...host.context,
      setupProfileId: SetupProfileIdSchema.parse("als-training"),
    });
    runtimes.push(runtime);
    expect(runtime.status().setupProfileId).toBe("als-training");
  });

  it("D3-PWR-002 starts no timer on the clock while the device is off and subscribes to the commands once", () => {
    const { clock, commandSubscriptions } = start();
    expect(clock.pendingTimerCount()).toBe(0);
    expect(commandSubscriptions()).toBe(1);
  });

  it("D3-PWR-003 D3-PWR-010 D3-PWR-025 the actions of the machine go to the host: powerChanged on at the turn and off at the start of the closing phase; the sound port gets tone-startup and stopAll", () => {
    const { actions, clock, runtime, sound } = start(withSimulation({ mains: true }));
    clock.advanceBy(1000);
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(4000);
    runtime.send({ type: "modeKnob.turn", position: "off" });
    clock.advanceBy(10_000);
    expect(actions).toEqual([
      { type: "powerChanged", on: true, at: 1000 },
      { type: "powerChanged", on: false, at: 15_000 },
    ]);
    expect(sound.calls).toEqual(["play tone-startup", "stopAll"]);
    expect(runtime.status().powered).toBe(false);
  });

  it("D3-PWR-019 without a sound engine the machine's sound requests do nothing and raise no error", () => {
    const host = createTestHost(withSimulation({ mains: true }));
    const runtime = createMonitorD3Runtime(host.context, { wallClock: host.wallClock });
    runtimes.push(runtime);
    runtime.send({ type: "modeKnob.turn", position: "aed" });
    host.clock.advanceBy(4000);
    expect(runtime.status()).toMatchObject({ powered: true, mode: "aed" });
  });

  it("D3-PWR-040 PW22 the commands of the server become events: setBattery with well 1, setAuxPower and setTherapyCable apply at once", () => {
    const { emit, runtime } = start();
    emit({ type: "setBattery", well: 1, levelPercent: 64 });
    emit({ type: "setAuxPower", on: true });
    emit({ type: "setTherapyCable", connected: false });
    expect(runtime.status()).toMatchObject({ batteries: { slot1: 64 }, mains: true });
    expect(runtime.snapshot().context.therapyCable).toBe(false);
    emit({ type: "setBattery", well: 2, levelPercent: 5 });
    expect(runtime.status().batteries).toEqual({ slot1: 64 });
  });

  it("D3-SET-001 an applySetupProfile command is pending: the status names it until the next switch-on takes it into force", () => {
    const { clock, emit, runtime } = start(withSimulation({ mains: true }));
    const profileId = SetupProfileIdSchema.parse("als-training");
    emit({ type: "applySetupProfile", profileId, profile: monitorD3AlsTrainingProfile });
    expect(runtime.status()).toMatchObject({
      setupProfileId: "factory",
      pendingSetupProfileId: "als-training",
    });
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(2000);
    expect(runtime.status()).toMatchObject({ setupProfileId: "als-training", mode: "monitor" });
    expect(runtime.status()).not.toHaveProperty("pendingSetupProfileId");
  });

  it("D3-PWR-040 the instructor commands for the AED and the NIBP are accepted while the device is off: no event, no change of the status", () => {
    const { emit, runtime, statuses } = start();
    const before = statuses.length;
    emit({ type: "setNextAnalysisOverride", decision: "shock" });
    emit({ type: "setNextNibpFailure", kind: "timeOut" });
    emit({ type: "failNibpNow", kind: "motion" });
    expect(statuses).toHaveLength(before);
    expect(runtime.status().powered).toBe(false);
  });

  it("reports only when the status changes and only statuses that match the status schema", () => {
    const { clock, runtime, statuses } = start(
      withSimulation({ battery1: { kind: "absent" }, mains: true }),
    );
    runtime.send({ type: "press.charge" });
    runtime.send({ type: "navKnob.press" });
    expect(statuses).toHaveLength(1);
    runtime.send({ type: "modeKnob.turn", position: "pacer" });
    clock.advanceBy(4000);
    runtime.send({ type: "modeKnob.turn", position: "off" });
    clock.advanceBy(12_500);
    expect(statuses.length).toBeGreaterThan(1);
    for (const status of statuses) {
      expect(MonitorD3StatusSchema.safeParse(status).success).toBe(true);
    }
    expect(statuses.at(-1)).toEqual({
      powered: false,
      setupProfileId: "factory",
      batteries: { slot1: "absent" },
      mains: true,
    });
  });

  it("D3-PWR-062 tick follows the ledService flashing: it is set at every 0.5 s edge while the condition holds and no timer runs otherwise", () => {
    const { clock, emit, runtime } = start(withSimulation({ mains: true }));
    expect(clock.pendingTimerCount()).toBe(0);
    clock.advanceBy(100);
    emit({ type: "setBattery", well: 1, levelPercent: "absent" });
    expect(runtime.tick()).toBe(100);
    expect(clock.pendingTimerCount()).toBe(1);
    clock.advanceBy(500);
    expect(runtime.tick()).toBe(600);
    clock.advanceBy(500);
    expect(runtime.tick()).toBe(1100);
    emit({ type: "setBattery", well: 1, levelPercent: 80 });
    expect(clock.pendingTimerCount()).toBe(0);
    clock.advanceBy(5000);
    expect(runtime.tick()).toBe(1100);
  });

  it("D3-SCR-023 D3-SCR-051 while the main screen shows, tick follows every whole second of the clock and of the runtime; no timer runs once the device is off", () => {
    const { clock, runtime } = start(withSimulation({ mains: true }));
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(2000);
    expect(runtime.snapshot().matches("on")).toBe(true);
    expect(runtime.tick()).toBe(2000);
    clock.advanceBy(500);
    expect(runtime.tick()).toBe(2000);
    clock.advanceBy(500);
    expect(runtime.tick()).toBe(3000);
    clock.advanceBy(1450);
    expect(runtime.tick()).toBe(4000);
    runtime.send({ type: "modeKnob.turn", position: "off" });
    clock.advanceBy(30_000);
    expect(runtime.snapshot().matches("off")).toBe(true);
    expect(clock.pendingTimerCount()).toBe(0);
  });

  it("D3-SCR-023 the tick at an edge is the clock time of that edge: the date and time change in the frame of the whole second", () => {
    const { clock, runtime } = start(withSimulation({ mains: true }));
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(2000);
    const seen: number[] = [];
    for (let step = 0; step < 4; step += 1) {
      clock.advanceBy(1000);
      seen.push(runtime.tick());
    }
    expect(seen).toEqual([3000, 4000, 5000, 6000]);
  });

  it("stops reporting and stops the commands after dispose", () => {
    const { emit, runtime, statuses } = start();
    runtime.dispose();
    runtime.send({ type: "press.menu" });
    emit({ type: "setAuxPower", on: true });
    expect(statuses).toHaveLength(1);
  });
});
