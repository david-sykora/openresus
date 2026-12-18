import { describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/device-sdk";
import type { Rng } from "@openresus/device-sdk";

import { FACTORY_ALARMS, factsWith } from "./alarm-facts.test-support.js";
import { settleAlarms } from "./alarm-runtime.js";
import { createAlarmSim } from "./alarm-sim.test-support.js";

import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmSim } from "./alarm-sim.test-support.js";
import type { AlarmStateTrigger } from "./alarm-state.js";

const TRIGGERS: readonly AlarmStateTrigger[] = [
  "press.pause",
  "press.reset",
  "mode.monitor",
  "mode.manual",
  "mode.aed",
  "mode.pacer",
  "sync.entered",
  "sync.exited",
  "timer.pause",
  "press.pause",
  "press.reset",
];

/** The changes of the facts a random step can make: values, conditions and the mode inputs. */
const FACT_CHANGES: readonly Partial<AlarmFacts>[] = [
  { hr: 130 },
  { hr: 70 },
  { hr: 170 },
  { hr: undefined },
  { spo2: 79 },
  { spo2: 97 },
  { apnea: true },
  { apnea: false },
  { sensorOff: true, spo2: undefined, pr: undefined },
  { sensorOff: false, spo2: 97, pr: 70 },
  { nibpCondition: "nibpTimeOut" },
  { nibpCondition: undefined },
  { noBattery: true },
  { noBattery: false },
  { lowBattery: true },
  { lowBattery: false },
  { depleted: true },
  { depleted: false },
  { ecgNoise: true },
  { ecgNoise: false },
  { leadOff: "ecgRaLeadOff" },
  { leadOff: undefined },
  { rhythm: { generatorId: "asystole", rateBpm: null }, hr: undefined },
  { rhythm: { generatorId: "sinus", rateBpm: 70 }, hr: 70 },
  { rhythm: { generatorId: "fibrillation", rateBpm: 300 }, hr: undefined },
  { padsSource: true, padsOff: true },
  { padsSource: false, padsOff: false },
];

function step(sim: AlarmSim, rng: Rng): void {
  const kind = rng.int(0, 3);
  if (kind === 0) {
    sim.trigger(rng.pick(TRIGGERS));
  } else if (kind === 1) {
    sim.set(rng.pick(FACT_CHANGES));
  } else if (kind === 2) {
    sim.advance(rng.pick([1, 999, 1000, 3999, 4000, 5000, 60_000, 119_999, 120_000]));
  } else {
    sim.trigger("volume.set", rng.int(0, 10));
  }
}

/** The invariants of the alarm system after every step. */
function expectInvariants(sim: AlarmSim, label: string): void {
  const presentation = sim.presentation();
  const facts = sim.facts();
  for (const [id, holds] of [
    ["lowBattery", facts.lowBattery],
    ["batteryDepleted", facts.depleted],
  ] as const) {
    const entry = sim.alarm(id);
    expect(entry !== undefined, `${label} ${id} exists while its condition holds`).toBe(holds);
    const hiddenInAed = id === "batteryDepleted" && facts.mode === "aed";
    if (entry !== undefined) {
      expect(entry, `${label} ${id}`).toMatchObject({
        presented: !hiddenInAed,
        audible: !hiddenInAed,
        volume: 10,
      });
    }
  }
  for (const entry of presentation.alarms) {
    if (presentation.state !== "normal" && entry.kind !== "special") {
      expect(entry.audible, `${label} ${presentation.state} ${entry.id} is silent`).toBe(false);
    }
    if (entry.kind !== "phys") {
      expect(entry.status, `${label} ${entry.id} never latches`).not.toBe("latched");
    }
    expect(entry.audible && !entry.presented, `${label} ${entry.id}`).toBe(false);
  }
  expect(sim.slice().pause.status === "running", `${label} a pause runs in paused only`).toBe(
    sim.name() === "paused",
  );
  expect(sim.settings().volume === 0, `${label} volume 0 is audio off`).toBe(
    sim.name() === "audioOff",
  );
  const before = sim.runtime();
  sim.settle();
  expect(sim.runtime(), `${label} settling again changes nothing`).toBe(before);
  const wakeAt = sim.runtime().wakeAt;
  expect(wakeAt === undefined || wakeAt > sim.nowMs(), `${label} a wake-up is in the future`).toBe(
    true,
  );
}

describe("MonitorD3 alarm state: a property test with a seeded Rng", () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])(
    "D3-ALM-078 D3-ALM-079 D3-ALM-133 D3-ALM-153 D3-ALM-011 seed %s: random key presses, mode changes, sync changes and conditions keep an S alarm presented and audible, silence everything in paused, off and aed, never latch a technical alarm and settle",
    (seed) => {
      const rng = createSeededRng(seed);
      const sim = createAlarmSim({
        settings: { ...FACTORY_ALARMS, audioOff: "enabled", latching: seed % 2 === 0 },
        facts: factsWith({}),
      });
      for (let index = 0; index < 400; index += 1) {
        step(sim, rng);
        expectInvariants(sim, `seed ${String(seed)} step ${String(index)}`);
      }
    },
  );

  it("D3-ALM-011 settling with the same inputs is the identity: no alarm changes without a change of the facts, the settings, the state or the clock", () => {
    const sim = createAlarmSim({ facts: factsWith({ hr: 130, noBattery: true }) });
    const runtime = sim.runtime();
    const again = settleAlarms(runtime, {
      facts: sim.facts(),
      settings: sim.settings(),
      slice: sim.slice(),
      nowMs: sim.nowMs(),
    });
    expect(again).toBe(runtime);
  });
});
