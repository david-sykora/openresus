import { afterEach, describe, expect, it } from "vitest";

import { SetupProfileIdSchema } from "@openresus/protocol";
import type { MonitorG1DeviceCommand } from "@openresus/protocol";

import { createTestHost } from "./host.test-support.js";
import { attachedPatient } from "./patient.test-support.js";
import { createMonitorG1Runtime } from "./runtime.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorG1Runtime } from "./runtime.js";

const runtimes: MonitorG1Runtime[] = [];

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

/** A test host with a running runtime on it. */
interface StartedRuntime extends TestHost {
  readonly runtime: MonitorG1Runtime;
}

function startRuntime(startMs = 0): StartedRuntime {
  const host = createTestHost();
  host.clock.advanceBy(startMs);
  const runtime = createMonitorG1Runtime(host.context);
  runtimes.push(runtime);
  return { ...host, runtime };
}

const APPLY_ALS_TRAINING: MonitorG1DeviceCommand = {
  type: "applySetupProfile",
  profileId: SetupProfileIdSchema.parse("als-training"),
  profile: {},
};

describe("MonitorG1 runtime", () => {
  it("G1-PWR-001 G1-PLT-015 joining sends exactly one powerChanged on and nothing else", () => {
    const { actions, runtime, setPatient } = startRuntime(4200);
    expect(actions).toEqual([{ type: "powerChanged", on: true, at: 4200 }]);
    setPatient(attachedPatient());
    runtime.send({ type: "lead.select", source: "ii" });
    runtime.send({ type: "charge.press" });
    expect(actions).toHaveLength(1);
    runtime.dispose();
    expect(actions).toHaveLength(1);
  });

  it("G1-PLT-031 G1-PWR-001 the first status says powered with the profile factory and the defaults, and an unchanged status is not reported again", () => {
    const { statuses, setPatient } = startRuntime();
    expect(statuses).toEqual([
      {
        powered: true,
        setupProfileId: "factory",
        selectedEnergyJ: 200,
        shockCount: 0,
        sync: { on: false },
        pacer: { on: false, rateBpm: 70, currentMa: 60, mode: "demand", paused: false },
        nibp: { measuring: false },
      },
    ]);
    setPatient(attachedPatient());
    setPatient(attachedPatient({ vitals: { hr: 90 } }));
    expect(statuses).toHaveLength(1);
  });

  it("G1-SET-004 G1-PLT-031 an applied profile changes only the profile id of the status and sends it again", () => {
    const { statuses, emit, runtime, actions } = startRuntime();
    const before = JSON.stringify(runtime.snapshot().context.defibrillation);
    emit(APPLY_ALS_TRAINING);
    expect(statuses).toHaveLength(2);
    expect(statuses[1]).toMatchObject({ setupProfileId: "als-training", powered: true });
    expect(JSON.stringify(runtime.snapshot().context.defibrillation)).toBe(before);
    expect(actions).toHaveLength(1);
  });

  it("G1-PLT-041 the two NIBP commands reach the machine: the armed failure is kept or cleared, failNibpNow is ignored while no measurement runs", () => {
    const { statuses, emit, actions, runtime, setPatient } = startRuntime();
    setPatient(attachedPatient());
    emit({ type: "setNextNibpFailure", kind: "motion" });
    expect(runtime.snapshot().context.nibp.armedFailure).toBe("motion");
    emit({ type: "failNibpNow", kind: "weakPulse" });
    emit({ type: "setNextNibpFailure", kind: null });
    expect(runtime.snapshot().context.nibp.armedFailure).toBeUndefined();
    expect(statuses).toHaveLength(1);
    expect(actions).toHaveLength(1);
  });

  it("G1-PLT-001 the patient snapshots reach the machine, also the ones that arrive before the first one is read", () => {
    const { runtime, setPatient } = startRuntime();
    expect(runtime.snapshot().context.snapshot).toBeUndefined();
    const snapshot = attachedPatient();
    setPatient(snapshot);
    expect(runtime.snapshot().context.snapshot).toBe(snapshot);
    setPatient(undefined);
    expect(runtime.snapshot().context.snapshot).toBe(snapshot);
  });

  it("G1-PLT-003 the time of the action is the injected clock, so a device is deterministic for a given clock", () => {
    const first = startRuntime(100);
    const second = startRuntime(100);
    expect(first.actions).toEqual(second.actions);
    expect(startRuntime(777).actions[0]).toMatchObject({ at: 777 });
  });

  it("G1-ECG-010 OQ-2603 the device never calls the audio service, so the sound hint of the host promises a sound it never makes", () => {
    const { audio, emit, setPatient, runtime } = startRuntime();
    setPatient(attachedPatient());
    emit(APPLY_ALS_TRAINING);
    runtime.send({ type: "shock.press" });
    expect(audio.calls).toEqual([]);
  });

  it("G1-PLT-040 the device subscribes to the commands once and stops after dispose: a command later changes nothing", () => {
    const { commandSubscriptions, emit, statuses, runtime } = startRuntime();
    expect(commandSubscriptions()).toBe(1);
    runtime.dispose();
    emit(APPLY_ALS_TRAINING);
    expect(statuses).toHaveLength(1);
  });
});
