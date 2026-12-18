import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { RunStateSchema } from "@openresus/protocol";

import { cardModelOf, isStopped } from "./card-model.js";
import { SCENARIO_MS, progressOf } from "./scenario.test-support.js";
import { nextMark } from "./task-rows.js";

const { t } = createTranslator({ locale: "cs", catalogues });
const RUN = RunStateSchema.parse({
  phase: "running",
  startedAtMs: 1_000,
  endedAtMs: null,
  cycleStartedAtMs: 1_000,
});
const NOW = 1_000 + SCENARIO_MS;

describe("MX-21 the model of the tasks panel", () => {
  it("MX-21 holds the tasks, the transitions and the extra tasks of the phase", () => {
    const card = cardModelOf(t, progressOf(), RUN, NOW);
    expect(card.tasks?.met).toBe(0);
    expect(card.tasks?.total).toBe(3);
    expect(card.transitions.map((row) => row.sourceWord)).toEqual(["Monitor", "Čas", "Instruktor"]);
    expect(card.extra?.total).toBe(2);
    expect(card.end).toBeUndefined();
  });

  it("MX-21 gives the ended scenario no tasks, box or transitions, only the extra tasks", () => {
    const card = cardModelOf(t, progressOf({ status: "ended", endText: null }), RUN, NOW);
    expect(isStopped(progressOf({ status: "ended", endText: null }))).toBe(true);
    expect(card.tasks).toBeUndefined();
    expect(card.box).toBeUndefined();
    expect(card.end).toBeUndefined();
    expect(card.transitions).toEqual([]);
    expect(card.extra?.total).toBe(2);
  });

  it("MX-21 keeps the tasks and the end block of a scenario that reached its last phase", () => {
    const view = progressOf({
      status: "ended",
      endText: "finished",
      current: { ...progressOf().current, isEnd: true, transitions: [] },
    });
    const finished = cardModelOf(t, view, RUN, NOW);
    expect(isStopped(view)).toBe(false);
    expect(finished.end?.kind).toBe("finished");
    expect(finished.tasks?.total).toBe(3);
  });

  it("MX-21 says the end of a branch in its own words", () => {
    const view = progressOf({
      status: "ended",
      endText: "branchEnd",
      current: { ...progressOf().current, isEnd: true, transitions: [] },
    });
    expect(cardModelOf(t, view, RUN, NOW).end?.kind).toBe("branchEnd");
  });

  it("sends met for a task that is not done and clear for any other state", () => {
    expect(nextMark("notDone")).toBe("met");
    expect(nextMark("met")).toBe("clear");
    expect(nextMark("notMet")).toBe("clear");
  });
});
