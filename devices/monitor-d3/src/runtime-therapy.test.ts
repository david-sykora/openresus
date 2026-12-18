import { afterEach, describe, expect, it } from "vitest";

import { DeviceActionSchema } from "@openresus/protocol";
import type { DeviceAction } from "@openresus/protocol";

import { createTestHost } from "./host.test-support.js";
import { manualProfile } from "./machine/manual-rig.test-support.js";
import { cabledPatient } from "./monitoring/patient.test-support.js";
import { createMonitorD3Runtime } from "./runtime.js";
import { createRecordingSoundPort } from "./sound/sound-port.test-support.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorD3Runtime } from "./runtime.js";

const runtimes: MonitorD3Runtime[] = [];

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

/** A test host with the device running on it. */
interface StartedRuntime extends TestHost {
  readonly runtime: MonitorD3Runtime;
}

/** The device in Manual Defib mode on a test host with a patient that wears the pads. */
function start(syncAfterShock = false): StartedRuntime {
  const host = createTestHost(manualProfile({ manual: { syncAfterShock } }));
  const runtime = createMonitorD3Runtime(host.context, {
    wallClock: host.wallClock,
    sound: createRecordingSoundPort(),
  });
  runtimes.push(runtime);
  host.setPatient(cabledPatient({ attachments: { pads: true } }));
  runtime.send({ type: "modeKnob.turn", position: "manual" });
  host.clock.advanceBy(4000);
  return { ...host, runtime };
}

/** The shocks the host received. */
function shocksOf(actions: readonly unknown[]): readonly DeviceAction[] {
  return actions.flatMap((action) => {
    const parsed = DeviceActionSchema.safeParse(action);
    return parsed.success && parsed.data.type === "defibrillate" ? [parsed.data] : [];
  });
}

/** A press and a release of a key. */
function tap(runtime: MonitorD3Runtime, key: "charge" | "shock"): void {
  runtime.send({ type: `press.${key}` });
  runtime.send({ type: `release.${key}` });
}

describe("MonitorD3 runtime therapy", () => {
  it("D3-MAN-043 a manual shock reaches the host as defibrillate and the status shows the counter and the energy", () => {
    const { runtime, clock, actions, statuses } = start();
    tap(runtime, "charge");
    clock.advanceBy(2900);
    tap(runtime, "shock");
    expect(shocksOf(actions)).toEqual([
      { type: "defibrillate", energyJ: 200, synchronized: false, shockNumber: 1, at: clock.now() },
    ]);
    expect(runtime.status()).toMatchObject({ mode: "manual", selectedEnergyJ: 200, shockCount: 1 });
    expect(statuses.at(-1)).toMatchObject({ shockCount: 1 });
  });

  it("D3-MAN-035 D3-CTL-073 the tick moves at every edge of the Shock light while charged: 250 ms steps from charge done", () => {
    const { runtime, clock } = start();
    tap(runtime, "charge");
    clock.advanceBy(2900);
    const first = runtime.tick();
    expect(first).toBe(clock.now());
    clock.advanceBy(250);
    expect(runtime.tick()).toBe(clock.now());
    clock.advanceBy(250);
    expect(runtime.tick()).toBe(clock.now());
  });

  it("D3-MAN-028 the tick moves every 50 ms while charging, for the charge bar", () => {
    const { runtime, clock } = start();
    tap(runtime, "charge");
    const ticks = new Set<number>();
    for (let step = 0; step < 10; step += 1) {
      clock.advanceBy(50);
      ticks.add(runtime.tick());
    }
    expect(ticks.size).toBe(10);
  });

  it("D3-SYN-005 the tick moves at the edges of the SYNC box: 400 ms and 1000 ms after sync on", () => {
    const { runtime, clock } = start();
    runtime.send({ type: "sync.enter" });
    runtime.send({ type: "sync.confirm" });
    const onAt = clock.now();
    clock.advanceBy(400);
    expect(runtime.tick()).toBe(onAt + 400);
    clock.advanceBy(600);
    expect(runtime.tick()).toBe(onAt + 1000);
  });

  it("D3-SYN-013 D3-SYN-016 the R wave of the rhythm times a held synchronised shock: delivered 30 ms after the peak, with the real detector", () => {
    const { runtime, clock, actions } = start(true);
    runtime.send({ type: "sync.enter" });
    runtime.send({ type: "sync.confirm" });
    tap(runtime, "charge");
    clock.advanceBy(2900);
    runtime.send({ type: "press.shock" });
    clock.advanceBy(1500);
    const shots = shocksOf(actions);
    expect(shots).toHaveLength(1);
    const peaks = runtime.snapshot().context.therapy.manual?.sync.rwavePeaks ?? [];
    const shot = shots.at(0);
    expect(shot).toMatchObject({ synchronized: true, shockNumber: 1 });
    expect(peaks).toContain((shot?.type === "defibrillate" ? shot.at : 0) - 30);
  });

  it("D3-SYN-008 an R wave gets a marker peak in the state while sync is on, and none before", () => {
    const { runtime, clock } = start();
    clock.advanceBy(2000);
    expect(runtime.snapshot().context.therapy.manual?.sync.rwavePeaks).toEqual([]);
    runtime.send({ type: "sync.enter" });
    runtime.send({ type: "sync.confirm" });
    clock.advanceBy(2100);
    expect(
      runtime.snapshot().context.therapy.manual?.sync.rwavePeaks.length,
    ).toBeGreaterThanOrEqual(2);
  });
});
