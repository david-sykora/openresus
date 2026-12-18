import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { createTestHost } from "./host.test-support.js";
import { ASYSTOLE, cabledPatient, patientWith } from "./monitoring/patient.test-support.js";
import { createMonitorD3Runtime } from "./runtime.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorD3Runtime } from "./runtime.js";

const runtimes: MonitorD3Runtime[] = [];

interface Started extends TestHost {
  readonly runtime: MonitorD3Runtime;
}

function start(alarms: Partial<MonitorD3SetupProfile["alarms"]> = {}): Started {
  const setup: MonitorD3SetupProfile = {
    ...monitorD3FactoryProfile,
    simulation: { ...monitorD3FactoryProfile.simulation, mains: true },
    alarms: { ...monitorD3FactoryProfile.alarms, ...alarms },
  };
  const host = createTestHost(setup);
  const runtime = createMonitorD3Runtime(host.context, { wallClock: host.wallClock });
  runtimes.push(runtime);
  return { ...host, runtime };
}

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

/** The distinct values of the tick the screen reads while the clock moves in steps of 10 ms. */
function ticksDuring(started: Started, ms: number): readonly number[] {
  const seen = new Set<number>([started.runtime.tick()]);
  for (let spent = 0; spent < ms; spent += 10) {
    started.clock.advanceBy(10);
    seen.add(started.runtime.tick());
  }
  return [...seen];
}

describe("MonitorD3 runtime and the alarm signals", () => {
  it("D3-ALM-105 D3-ALM-111 D3-ALM-091 the tick moves at every flash edge of the numeric, every lamp phase edge and every turn of an alarm area: no timer is needed for a state that does not change", () => {
    const started = start();
    started.setPatient(cabledPatient({ rhythm: ASYSTOLE }));
    started.runtime.send({ type: "modeKnob.turn", position: "monitor" });
    started.clock.advanceBy(4000);
    // ECG Lead Off (low, steady lamp) and SpO2 Sensor Off take turns every 2000 ms; nothing flashes yet.
    const ticks = ticksDuring(started, 4000);
    expect(ticks).toEqual(expect.arrayContaining([5000, 6000, 7000, 8000]));
    expect(ticks.filter((tick) => tick % 2000 === 0)).toEqual(expect.arrayContaining([6000, 8000]));
  });

  it("D3-ALM-111 D3-ALM-110 a high alarm moves the tick at every 250 ms of the lamp", () => {
    const started = start();
    started.setPatient(
      patientWith({ rhythm: ASYSTOLE, attachments: { ecgLeads: { set: "limb3", off: [] } } }),
    );
    started.runtime.send({ type: "modeKnob.turn", position: "monitor" });
    started.clock.advanceBy(4000);
    started.clock.advanceBy(5000);
    const level = started.runtime.snapshot().context.alarmSignals.lamp;
    expect(level.level).toBe("high");
    const now = started.clock.now();
    const first = level.sinceMs + (Math.floor((now - level.sinceMs) / 250) + 1) * 250;
    const ticks = ticksDuring(started, 1000);
    expect(ticks).toEqual(expect.arrayContaining([first, first + 250, first + 500, first + 750]));
  });
});
