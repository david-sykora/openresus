import { afterEach, describe, expect, it } from "vitest";

import type { AudioCall } from "@openresus/device-sdk";
import {
  MonitorB8StatusSchema,
  SetupProfileIdSchema,
  monitorB8AlarmTrainingProfile,
  monitorB8AlsTrainingProfile,
  monitorB8FactoryProfile,
} from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { ALARM_TRAINING_ID, ALS_TRAINING_ID, createTestHost } from "./host.test-support.js";
import { FOUR_TARGETS, centreOf, fixedTargets } from "./input/input.test-support.js";
import { SCREEN_TICK_MS, createMonitorB8Runtime } from "./runtime.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorB8RuntimeOptions, MonitorB8Runtime } from "./runtime.js";

const runtimes: MonitorB8Runtime[] = [];

/** A test host with the device running on it. */
interface StartedRuntime extends TestHost {
  readonly runtime: MonitorB8Runtime;
}

function start(
  setup: MonitorB8SetupProfile = monitorB8FactoryProfile,
  options?: MonitorB8RuntimeOptions,
): StartedRuntime {
  const host = createTestHost(setup);
  const runtime = createMonitorB8Runtime(host.context, options);
  runtimes.push(runtime);
  return { ...host, runtime };
}

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

/** A profile with the instant start. */
const INSTANT: MonitorB8SetupProfile = {
  ...monitorB8FactoryProfile,
  simulation: { ...monitorB8FactoryProfile.simulation, startMode: "instant" },
};

/** Every tone shown as `time play|stop id gain`. */
function heard(calls: readonly AudioCall[]): readonly string[] {
  return calls.flatMap((call) => {
    switch (call.type) {
      case "playTone":
        return [`${String(call.atMs)} play ${call.definition.id} ${String(call.definition.gain)}`];
      case "stopTone":
        return [`${String(call.atMs)} stop ${call.id}`];
      case "playSample":
      case "stopSample":
      case "setVolume":
      case "unlock":
        return [];
    }
  });
}

describe("createMonitorB8Runtime: status", () => {
  it("B8-PWR-047 reports a device in standby with the profile in force and mains first", () => {
    const { statuses, runtime } = start();
    expect(runtime.status()).toEqual({ powered: false, setupProfileId: "factory", mains: true });
    expect(statuses).toEqual([{ powered: false, setupProfileId: "factory", mains: true }]);
  });

  it("B8-PWR-047 reports powered while switched on (starting, on) and not in standby, noPower and powerFail", () => {
    const { statuses, runtime, clock, emit } = start();
    runtime.send({ type: "press.power" });
    clock.advanceBy(81_000);
    runtime.send({ type: "press.power" });
    runtime.send({ type: "press.power" });
    emit({ type: "setAuxPower", on: false });
    runtime.send({ type: "press.power" });
    const reported = statuses.map((status) => MonitorB8StatusSchema.parse(status));
    expect(reported.map((status) => [status.powered, status.mains])).toEqual([
      [false, true],
      [true, true],
      [false, true],
      [false, false],
    ]);
    expect(runtime.status().mains).toBe(false);
  });

  it("B8-PWR-047 B8-PWR-040 reports mains at all times: a command of the instructor changes it at once in every state", () => {
    const { runtime, emit } = start();
    emit({ type: "setAuxPower", on: false });
    expect(runtime.status()).toEqual({ powered: false, setupProfileId: "factory", mains: false });
    emit({ type: "setAuxPower", on: true });
    expect(runtime.status().mains).toBe(true);
  });

  it("B8-SET-020 reports mains from the simulation group of the profile in force when the device starts", () => {
    const withoutMains: MonitorB8SetupProfile = {
      ...monitorB8FactoryProfile,
      simulation: { ...monitorB8FactoryProfile.simulation, mains: false },
    };
    const { runtime } = start(withoutMains);
    expect(runtime.status().mains).toBe(false);
    expect(runtime.snapshot().matches("noPower")).toBe(true);
  });

  it("B8-SET-001 B8-SET-008 an applied profile is named as pending until the next switch-on takes it into force", () => {
    const { runtime, emit } = start();
    emit({
      type: "applySetupProfile",
      profileId: ALARM_TRAINING_ID,
      profile: monitorB8AlarmTrainingProfile,
    });
    expect(runtime.status()).toEqual({
      powered: false,
      setupProfileId: "factory",
      pendingSetupProfileId: "alarm-training",
      mains: true,
    });
    runtime.send({ type: "press.power" });
    expect(runtime.status()).toEqual({
      powered: true,
      setupProfileId: "alarm-training",
      mains: true,
      nibp: { measuring: false, intervalMin: null },
    });
  });

  it("reports only statuses that match the status schema", () => {
    const { statuses, runtime, emit } = start();
    runtime.send({ type: "press.power" });
    emit({
      type: "applySetupProfile",
      profileId: ALS_TRAINING_ID,
      profile: monitorB8AlarmTrainingProfile,
    });
    emit({ type: "setAuxPower", on: false });
    expect(statuses.length).toBeGreaterThan(3);
    for (const status of statuses) {
      expect(MonitorB8StatusSchema.safeParse(status).success).toBe(true);
    }
  });

  it("reports a status only when it changes", () => {
    const { statuses, runtime, clock } = start();
    runtime.send({ type: "press.power" });
    const count = statuses.length;
    clock.advanceBy(60_000);
    expect(statuses).toHaveLength(count);
  });

  it("stops reporting and stops the machine after dispose", () => {
    const { statuses, runtime, emit } = start();
    runtime.dispose();
    runtime.send({ type: "press.power" });
    emit({ type: "setAuxPower", on: false });
    expect(statuses).toHaveLength(1);
  });
});

describe("createMonitorB8Runtime: profiles", () => {
  it("B8-SET-004 B8-SET-041 B8-SET-042 the device starts with each built-in profile and reports it: factory, als-training, alarm-training", () => {
    const expected = [
      ["factory", monitorB8FactoryProfile, "realistic"],
      ["als-training", monitorB8AlsTrainingProfile, "instant"],
      ["alarm-training", monitorB8AlarmTrainingProfile, "instant"],
    ] as const;
    for (const [id, profile, startMode] of expected) {
      const host = createTestHost(profile);
      const runtime = createMonitorB8Runtime({
        ...host.context,
        setupProfileId: SetupProfileIdSchema.parse(id),
      });
      runtimes.push(runtime);
      expect(runtime.status(), id).toEqual({ powered: false, setupProfileId: id, mains: true });
      runtime.send({ type: "press.power" });
      expect(runtime.snapshot().matches(startMode === "instant" ? "on" : "starting"), id).toBe(
        true,
      );
    }
  });
});

describe("createMonitorB8Runtime: host connection", () => {
  it("B8-PWR-003 B8-PWR-025 B8-PWR-042 B8-PWR-044 sends powerChanged to the server: true at the press, false at the switch-off and at a mains loss, true at the restart", () => {
    const { actions, runtime, clock, emit } = start(INSTANT);
    clock.advanceBy(100);
    runtime.send({ type: "press.power" });
    runtime.send({ type: "press.power" });
    clock.advanceBy(100);
    runtime.send({ type: "press.power" });
    clock.advanceBy(100);
    runtime.send({ type: "press.power" });
    clock.advanceBy(100);
    emit({ type: "setAuxPower", on: false });
    clock.advanceBy(100);
    emit({ type: "setAuxPower", on: true });
    expect(actions).toEqual([
      { type: "powerChanged", on: true, at: 100 },
      { type: "powerChanged", on: false, at: 200 },
      { type: "powerChanged", on: true, at: 300 },
      { type: "powerChanged", on: false, at: 400 },
      { type: "powerChanged", on: true, at: 500 },
    ]);
  });

  it("subscribes once to the commands of the host and handles setAuxPower, while the NIBP commands leave the power state as it is", () => {
    const { commandSubscriptions, runtime, emit } = start();
    expect(commandSubscriptions()).toBe(1);
    emit({ type: "setNextNibpFailure", kind: "motion" });
    emit({ type: "failNibpNow", kind: "airLeak" });
    expect(runtime.snapshot().matches("standby")).toBe(true);
    emit({ type: "setAuxPower", on: false });
    expect(runtime.snapshot().matches("noPower")).toBe(true);
  });

  it("stops listening to the commands after dispose", () => {
    const { runtime, emit } = start();
    runtime.dispose();
    emit({ type: "setAuxPower", on: false });
    expect(runtime.snapshot().matches("standby")).toBe(true);
  });
});

/** The timers of the normal screen: the colon tick, the QRS scan, the breath scan and the wake-up of the channels for the end of the CO2 calibration (B8-SCR-024, B8-CO2-001, 04, "Server interface"). */
const PENDING_ON_THE_NORMAL_SCREEN = 4;

describe("createMonitorB8Runtime: the welcome tick", () => {
  it("B8-PWR-012 the tick of the screen runs every 100 ms of the injected clock during the welcome screen, and the colon timer replaces it on the normal screen", () => {
    const { runtime, clock } = start();
    expect(clock.pendingTimerCount()).toBe(0);
    runtime.send({ type: "press.power" });
    expect(clock.pendingTimerCount()).toBe(1);
    clock.advanceBy(1000);
    const first = runtime.tick();
    clock.advanceBy(SCREEN_TICK_MS - 1);
    expect(runtime.tick()).toBe(first);
    clock.advanceBy(1);
    expect(runtime.tick()).toBe(first + SCREEN_TICK_MS);
    clock.advanceBy(80_000 - SCREEN_TICK_MS);
    expect(runtime.snapshot().matches("on")).toBe(true);
    expect(clock.pendingTimerCount()).toBe(PENDING_ON_THE_NORMAL_SCREEN);
  });

  it("B8-SCR-024 the tick of the normal screen changes at every half second of the clock whatever the time of the switch-on, and stops with the screen", () => {
    const { runtime, clock } = start(INSTANT);
    clock.advanceBy(130);
    runtime.send({ type: "press.power" });
    expect(runtime.tick()).toBe(130);
    clock.advanceBy(369);
    expect(runtime.tick()).toBe(130);
    clock.advanceBy(1);
    expect(runtime.tick()).toBe(500);
    clock.advanceBy(500);
    expect(runtime.tick()).toBe(1000);
    clock.advanceBy(499);
    expect(runtime.tick()).toBe(1000);
    runtime.send({ type: "press.power" });
    runtime.send({ type: "press.power" });
    expect(runtime.snapshot().matches("standby")).toBe(true);
    expect(clock.pendingTimerCount()).toBe(0);
  });

  it("B8-SCR-024 a switch-on exactly on an edge of the colon waits a whole half second for the next one", () => {
    const { runtime, clock } = start(INSTANT);
    clock.advanceBy(1500);
    runtime.send({ type: "press.power" });
    clock.advanceBy(499);
    expect(runtime.tick()).toBe(1500);
    clock.advanceBy(1);
    expect(runtime.tick()).toBe(2000);
  });

  it("a device that starts in standby or noPower starts no timer on the clock", () => {
    const standby = start();
    expect(standby.clock.pendingTimerCount()).toBe(0);
    const noPower = start({
      ...monitorB8FactoryProfile,
      simulation: { ...monitorB8FactoryProfile.simulation, mains: false },
    });
    expect(noPower.clock.pendingTimerCount()).toBe(0);
  });
});

describe("createMonitorB8Runtime: sound", () => {
  it("B8-SND-002 no tone of the sequence power on, touch, power off, mains loss, restart reaches the audio service while its status is unsure", () => {
    const { runtime, audio, clock, emit } = start(INSTANT, { targets: fixedTargets(FOUR_TARGETS) });
    runtime.send({ type: "press.power" });
    runtime.send({ type: "knob.rotate", delta: 1 });
    runtime.send({ type: "knob.press" });
    emit({ type: "setAuxPower", on: false });
    clock.advanceBy(120_000);
    emit({ type: "setAuxPower", on: true });
    expect(audio.calls.filter((call) => call.type === "playTone")).toEqual([]);
  });

  it("B8-PWR-015 B8-SND-016 tone-startup is sent once, when the normal screen appears, when its status is verified", () => {
    const { runtime, audio, clock } = start(monitorB8FactoryProfile, {
      soundStatus: () => "verified",
    });
    runtime.send({ type: "press.power" });
    clock.advanceBy(80_999);
    expect(heard(audio.calls)).toEqual([]);
    clock.advanceBy(1);
    expect(heard(audio.calls)).toEqual(["81000 play tone-startup 1"]);
  });

  it("B8-SND-017 B8-SND-018 a mains loss stops every tone and plays tone-power-fail at gain 1.0; a press, mains or 120 s stop it", () => {
    for (const end of ["press", "mains", "time"] as const) {
      const { runtime, audio, clock, emit } = start(INSTANT, { soundStatus: () => "verified" });
      runtime.send({ type: "press.power" });
      clock.advanceBy(1000);
      audio.clearCalls();
      emit({ type: "setAuxPower", on: false });
      const afterLoss = heard(audio.calls);
      expect(afterLoss.at(-1), end).toBe("1000 play tone-power-fail 1");
      expect(afterLoss.filter((line) => line.includes("stop")).length, end).toBe(12);
      audio.clearCalls();
      clock.advanceBy(500);
      if (end === "press") {
        runtime.send({ type: "press.power" });
      } else if (end === "mains") {
        emit({ type: "setAuxPower", on: true });
      } else {
        clock.advanceBy(119_500);
      }
      expect(heard(audio.calls)[0], end).toMatch(/stop tone-power-fail$/u);
    }
  });

  it("B8-SND-018 B8-PWR-025 standby and switch-off stop every tone at once and plays none", () => {
    const { runtime, audio } = start(INSTANT, { soundStatus: () => "verified" });
    runtime.send({ type: "press.power" });
    runtime.send({ type: "press.power" });
    audio.clearCalls();
    runtime.send({ type: "press.power" });
    expect(audio.calls.every((call) => call.type === "stopTone")).toBe(true);
    expect(audio.calls).toHaveLength(12);
  });

  it("B8-SND-015 B8-CTL-034 a touch and a knob press with an effect play tone-touch once at sounds.touchVolume, through the audio service", () => {
    const loud: MonitorB8SetupProfile = {
      ...INSTANT,
      sounds: { ...INSTANT.sounds, touchVolume: 6 },
    };
    const { runtime, audio } = start(loud, {
      soundStatus: () => "verified",
      targets: fixedTargets(FOUR_TARGETS),
    });
    runtime.send({ type: "press.power" });
    audio.clearCalls();
    const [a] = FOUR_TARGETS;
    const point = a === undefined ? { x: 0, y: 0 } : centreOf(a);
    runtime.send({ type: "touch.press", ...point });
    runtime.send({ type: "touch.release", ...point });
    runtime.send({ type: "knob.press" });
    expect(heard(audio.calls)).toEqual(["0 play tone-touch 0.6", "0 play tone-touch 0.6"]);
  });

  it("B8-SND-023 the audio service is left locked: the device never unlocks it, the host does", () => {
    const { runtime, audio } = start(INSTANT, { soundStatus: () => "verified" });
    runtime.send({ type: "press.power" });
    expect(audio.isUnlocked).toBe(false);
    expect(audio.calls.filter((call) => call.type === "unlock")).toEqual([]);
  });

  it("B8-SND-018 disposing the device stops every tone", () => {
    const { runtime, audio } = start(INSTANT, { soundStatus: () => "verified" });
    audio.clearCalls();
    runtime.dispose();
    expect(audio.calls.every((call) => call.type === "stopTone")).toBe(true);
    expect(audio.calls).toHaveLength(12);
  });
});
