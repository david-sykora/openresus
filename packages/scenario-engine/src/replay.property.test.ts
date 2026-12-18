import { describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/kernel";
import type { Rng } from "@openresus/kernel";
import { foldTimeline } from "@openresus/timeline";

import { BUILTIN_SCENARIOS } from "./builtin/scenarios.generated.js";
import { compileChecklist } from "./compile-checklist.js";
import {
  command,
  goToCommand,
  happen,
  mark,
  selected,
  shock,
  start,
  tick,
} from "./drive.test-support.js";
import { replay } from "./replay.js";
import { rigOf } from "./test-fixtures.test-support.js";

import type { Run } from "./drive.test-support.js";
import type { EngineState, ScenarioCommand } from "./engine-types.js";
import type { Rig } from "./test-fixtures.test-support.js";

const RUNS = 150;
const STEPS = 45;

function withoutBreaches(state: EngineState): EngineState {
  return { ...state, vitalBreaches: {} };
}

function randomCommand(rng: Rng, phaseIds: readonly string[]): ScenarioCommand {
  switch (rng.int(0, 6)) {
    case 0:
      return { type: "confirmTransition" };
    case 1:
      return { type: "rejectTransition" };
    case 2:
      return { type: "fireTransition", transitionIndex: rng.int(0, 5) };
    case 3:
      return goToCommand(rng.pick(phaseIds));
    case 4:
      return { type: "setTransitionMode", mode: rng.pick(["auto", "ask"] as const) };
    case 5:
      return { type: "setPatientFromPhase" };
    default:
      return rng.chance(0.2) ? { type: "endScenario" } : { type: "confirmTransition" };
  }
}

function randomPatientChange(run: Run, rng: Rng, timeMs: number): Run {
  switch (rng.int(0, 3)) {
    case 0:
      return happen(run, "setRhythm", { rhythmId: "sinus" }, timeMs);
    case 1:
      return happen(run, "setVitals", { vitals: { hr: 60 }, transitionMs: 0 }, timeMs);
    case 2:
      return happen(run, "applyPreset", { presetId: "rosc", transitionMs: 0 }, timeMs);
    default:
      return happen(run, "hemodynamicsChanged", { value: "stable" }, timeMs);
  }
}

/** One random valid input at a time that never goes back. */
function randomInput(run: Run, rng: Rng, timeMs: number, taskIds: readonly string[]): Run {
  const phaseIds = run.rig.definition.phases.map((phase) => phase.id);
  switch (rng.int(0, 6)) {
    case 0:
      return tick(run, timeMs, rng.chance(0.5) ? { spo2: rng.int(60, 99) } : { spo2: null });
    case 1:
      return shock(run, rng.int(2, 360), timeMs, rng.chance(0.3));
    case 2:
      return mark(run, rng.pick(taskIds), timeMs, rng.pick(["met", "notMet", "clear"] as const));
    case 3:
      return randomPatientChange(run, rng, timeMs);
    default:
      return command(run, randomCommand(rng, phaseIds), timeMs);
  }
}

function rigs(): readonly Rig[] {
  const builtin = BUILTIN_SCENARIOS.map((definition) => ({
    definition,
    checklist: compileChecklist(definition),
  }));
  return [rigOf(), rigOf({ transitionMode: "ask" }), ...builtin];
}

function playRandomly(rig: Rig, seed: number, originMs = 0): Run {
  const rng = createSeededRng(seed);
  const taskIds = rig.checklist.items.map((item) => item.id);
  let run = start(selected(rig), originMs);
  let timeMs = originMs;
  for (let index = 0; index < STEPS; index += 1) {
    timeMs += rng.chance(0.3) ? rng.int(0, 1) : rng.int(500, 90_000);
    run = randomInput(run, rng, timeMs, taskIds);
    expect(run.last?.refusal === undefined || run.last.entries.length === 0).toBe(true);
  }
  return run;
}

describe("replay: live state equals replayed state", () => {
  it.each(rigs().map((rig, index) => [index, rig] as const))(
    "for random valid input sequences (seeded) the live state equals the replayed state of the entries, scenario %d",
    (_index, rig) => {
      for (let seed = 1; seed <= RUNS; seed += 1) {
        const run = playRandomly(rig, seed);
        const items = foldTimeline(run.log);
        const rebuilt = replay(rig.definition, rig.checklist, items);

        expect(withoutBreaches(rebuilt), `seed ${String(seed)}`).toEqual(
          withoutBreaches(run.state),
        );
      }
    },
  );

  it("with the start at a time other than 0 the replay is on the base of the caller", () => {
    for (const rig of rigs()) {
      for (let seed = 1; seed <= 60; seed += 1) {
        const origin = 1_000 * seed + 37_000;
        const run = playRandomly(rig, seed, origin);
        const rebuilt = replay(rig.definition, rig.checklist, foldTimeline(run.log), origin);

        expect(withoutBreaches(rebuilt), `seed ${String(seed)}`).toEqual(
          withoutBreaches(run.state),
        );
      }
    }
  });

  it("every state of a random run is plain data that survives JSON", () => {
    const run = playRandomly(rigOf(), 99);

    expect(JSON.parse(JSON.stringify(run.state)) as unknown).toEqual(run.state);
  });

  it("a refused command changes nothing and writes nothing, in any random run", () => {
    const rig = rigOf();
    for (let seed = 1; seed <= 40; seed += 1) {
      const rng = createSeededRng(seed + 1_000);
      let run = start(selected(rig), 0);
      let timeMs = 0;
      for (let index = 0; index < STEPS; index += 1) {
        timeMs += rng.int(0, 60_000);
        const before = run.state;
        run = command(run, randomCommand(rng, ["start", "second", "nowhere"]), timeMs);
        if (run.last?.refusal !== undefined) {
          expect(run.state).toEqual(before);
          expect(run.last.entries).toEqual([]);
          expect(run.last.effects).toEqual([]);
        }
      }
    }
  });
});
