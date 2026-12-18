import { afterEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { createTestHost } from "./host.test-support.js";
import { examplePatient } from "./machine/nibp-rig.test-support.js";
import { createMonitorB8Runtime } from "./runtime.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorB8Runtime } from "./runtime.js";

const runtimes: MonitorB8Runtime[] = [];

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

const SETUP: MonitorB8SetupProfile = {
  ...monitorB8FactoryProfile,
  simulation: { ...monitorB8FactoryProfile.simulation, startMode: "instant" },
};

/** A running device and the host behind it. */
interface Started {
  readonly host: TestHost;
  readonly runtime: MonitorB8Runtime;
}

function start(): Started {
  const host = createTestHost(SETUP);
  host.setPatient(examplePatient());
  const runtime = createMonitorB8Runtime(host.context, { wallClock: host.wallClock });
  runtimes.push(runtime);
  runtime.send({ type: "press.power" });
  return { host, runtime };
}

/** The values of the tick after each step of `stepMs`. */
function ticks(
  host: TestHost,
  runtime: MonitorB8Runtime,
  steps: number,
  stepMs: number,
): readonly number[] {
  const seen: number[] = [];
  for (let step = 0; step < steps; step += 1) {
    host.clock.advanceBy(stepMs);
    seen.push(runtime.tick());
  }
  return seen;
}

describe("MonitorB8 runtime: the NIBP", () => {
  it("B8-NBP-006 the screen tick changes every 250 ms while the cuff pressure is shown, so that Cuff is redrawn at least 4 times per second, and every 500 ms otherwise", () => {
    const { host, runtime } = start();
    expect(ticks(host, runtime, 4, 250)).toEqual([0, 500, 500, 1000]);
    runtime.send({ type: "nibp.startKey" });
    const during = ticks(host, runtime, 8, 250);
    expect(during).toEqual([1250, 1500, 1750, 2000, 2250, 2500, 2750, 3000]);
    runtime.send({ type: "nibp.startKey" });
    host.clock.advanceBy(1500);
    const after = ticks(host, runtime, 4, 250);
    expect(after.filter((time, index) => index > 0 && time !== after[index - 1])).toHaveLength(2);
  });

  it("B8-PWR-047 B8-NBP-060 the status reaches the host with the nibp part, and the commands of the server arm and fail a measurement", () => {
    const { host, runtime } = start();
    expect(host.statuses.at(-1)).toMatchObject({
      powered: true,
      nibp: { measuring: false, intervalMin: null },
    });
    runtime.send({ type: "nibp.autoKey" });
    expect(host.statuses.at(-1)).toMatchObject({ nibp: { measuring: true, intervalMin: 15 } });
    host.clock.advanceBy(5000);
    host.emit({ type: "failNibpNow", kind: "motion" });
    expect(host.actions.at(-1)).toMatchObject({ type: "nibpFailed", kind: "motion" });
    expect(host.statuses.at(-1)).toMatchObject({ nibp: { measuring: false, intervalMin: 15 } });
  });

  it("B8-NBP-028 B8-NBP-026 a result reaches the host as nibpMeasured at its session time", () => {
    const { host, runtime } = start();
    runtime.send({ type: "nibp.startKey" });
    host.clock.advanceBy(20_400);
    expect(host.actions.at(-1)).toEqual({
      type: "nibpMeasured",
      systolic: 126,
      diastolic: 81,
      mean: 96,
      at: 20_400,
    });
  });
});
