import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import {
  ChecklistIdSchema,
  EventLogEntrySchema,
  SessionIdSchema,
  SessionTimeMsSchema,
} from "@openresus/protocol";
import type {
  AckFailure,
  EventLogEntry,
  ScenarioProgress,
  SessionTimeMs,
  TextLocale,
} from "@openresus/protocol";
import { compileChecklist, findBuiltinScenario, initialState } from "@openresus/scenario-engine";
import type { ScenarioDefinition, ScenarioEffect } from "@openresus/scenario-engine";

import { ScenarioRuntime } from "./scenario-runtime.js";
import { SCENARIO_TICK_INTERVAL_MS, ScenarioStore } from "./scenario-store.js";

import type { ScenarioPorts } from "./scenario-ports.js";

/** The ports of a session that is only in memory: a clock, a log, a patient that records what it was told. */
class MemoryPorts implements ScenarioPorts {
  simulationMs = 0;
  vitalsNow: Record<string, number | null> = {};
  readonly log: EventLogEntry[] = [];
  readonly effects: ScenarioEffect[] = [];
  readonly views: ScenarioProgress[] = [];
  /** The socket each view left out, in the order of `views`. */
  readonly exceptions: (string | undefined)[] = [];
  /** The language each view was sent to, in the order of `views`. */
  readonly viewLocales: TextLocale[] = [];
  /** The languages the instructors use now. */
  localesInUse: TextLocale[] = ["en"];
  readonly problems: string[] = [];
  statesSent = 0;
  republished = 0;
  refuse: AckFailure | undefined;
  /** What happens while the patient is published, for example a pacing capture that is logged then. */
  whileRepublishing: (() => void) | undefined;

  simulationNowMs(): number {
    return this.simulationMs;
  }

  sessionNowMs(): SessionTimeMs {
    return SessionTimeMsSchema.parse(this.simulationMs);
  }

  vitals(): Record<string, number | null> {
    return this.vitalsNow;
  }

  append(entry: EventLogEntry): EventLogEntry {
    const stored = EventLogEntrySchema.parse({ ...entry, seq: this.log.length + 1 });
    this.log.push(stored);
    return stored;
  }

  applyPatient(effect: ScenarioEffect): AckFailure | undefined {
    if (this.refuse !== undefined) {
      return this.refuse;
    }
    this.effects.push(effect);
    return undefined;
  }

  republishPatient(): void {
    this.republished += 1;
    this.whileRepublishing?.();
  }

  locales(): readonly TextLocale[] {
    return this.localesInUse;
  }

  emitProgress(locale: TextLocale, progress: ScenarioProgress, exceptSocketId?: string): void {
    this.exceptions.push(exceptSocketId);
    this.viewLocales.push(locale);
    this.views.push(progress);
  }

  emitState(): void {
    this.statesSent += 1;
  }

  reportProblem(_error: unknown, message: string): void {
    this.problems.push(message);
  }
}

/** Ports whose patient cannot be read, so a tick fails. */
class FailingVitalsPorts extends MemoryPorts {
  override vitals(): Record<string, number | null> {
    throw new Error("the patient cannot be read");
  }
}

const SESSION = SessionIdSchema.parse("00000001-0000-4000-8000-000000000001");
const OTHER_SESSION = SessionIdSchema.parse("00000001-0000-4000-8000-000000000002");

function alsAdult(): ScenarioDefinition {
  const found = findBuiltinScenario("als-adult");
  if (found === undefined) {
    throw new Error("no als-adult");
  }
  return found;
}

function runtimeOf(ports: MemoryPorts, entries: readonly EventLogEntry[] = []): ScenarioRuntime {
  const definition = alsAdult();
  return new ScenarioRuntime({
    definition,
    checklist: compileChecklist(definition),
    ports,
    state: initialState(definition),
    entries,
  });
}

function typesOf(ports: MemoryPorts): readonly string[] {
  return ports.log.map((entry) => entry.type);
}

describe("ScenarioRuntime", () => {
  it("start enters the first phase: the entry carries the title, the patient commands follow in order, the view is sent once", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);

    runtime.start(0);

    expect(typesOf(ports)).toEqual(["scenarioPhaseEntered", "setRhythm"]);
    expect(ports.log[0]).toMatchObject({
      source: "server",
      payload: { toTitle: { en: "VF – cycle 1", cs: "VF – 1. cyklus" }, cause: "start" },
    });
    expect(ports.log[1]).toMatchObject({ source: "server", payload: { rhythmId: "vf-coarse" } });
    expect(ports.republished).toBe(1);
    expect(ports.views).toHaveLength(1);
    expect(ports.statesSent).toBe(1);
  });

  it("a tick that changes nothing sends nothing again, a tick that moves the countdown neither", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);
    runtime.start(0);

    for (const at of [1000, 2000, 3000]) {
      ports.simulationMs = at;
      runtime.tick("timer");
    }

    expect(ports.views).toHaveLength(1);
    expect(ports.statesSent).toBe(1);
  });

  it("a tick does nothing while the scenario is only selected", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);

    runtime.tick("timer");
    runtime.tick("snapshot");

    expect(ports.log).toEqual([]);
    expect(ports.views).toEqual([]);
  });

  it("a tick from a snapshot does not publish the patient again, a tick from the timer does", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);
    runtime.start(0);
    ports.simulationMs = 300_000;

    runtime.tick("snapshot");
    expect(ports.republished).toBe(1);
    expect(runtime.summary().phaseId).toBe("vf-first-cycle");
    ports.simulationMs = 305_000;
    runtime.tick("timer");

    expect(runtime.summary()).toMatchObject({ phaseId: "asystole", ended: true });
    expect(ports.republished).toBe(2);
  });

  it("the vitals of the patient reach the engine: a pressure below the bound for the time leads to the transition", () => {
    const definition = findBuiltinScenario("post-rosc-adult");
    if (definition === undefined) {
      throw new Error("no post-rosc-adult");
    }
    const ports = new MemoryPorts();
    const runtime = new ScenarioRuntime({
      definition,
      checklist: compileChecklist(definition),
      ports,
      state: initialState(definition),
      entries: [],
    });
    runtime.start(0);
    ports.vitalsNow = { mean: 61 };

    for (const at of [1000, 120_000, 241_000, 250_000]) {
      ports.simulationMs = at;
      runtime.tick("timer");
    }

    expect(runtime.summary().phaseId).toBe("vf-relapse");
    expect(typesOf(ports)).toContain("scenarioTransitionProposed");
  });

  it("entries of the engine are not given back: a stored phase entry changes nothing and writes nothing", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);
    runtime.start(0);
    const before = ports.log.length;

    const [phaseEntered] = ports.log;
    if (phaseEntered === undefined) {
      throw new Error("the start wrote no entry");
    }

    runtime.onEntry(phaseEntered);

    expect(ports.log).toHaveLength(before);
  });

  it("an entry stored while the runtime writes is given to the engine when the write is over", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);
    ports.whileRepublishing = (): void => {
      ports.whileRepublishing = undefined;
      runtime.onEntry(
        EventLogEntrySchema.parse({
          seq: 90,
          sessionTimeMs: 10,
          source: "device",
          type: "defibrillate",
          payload: { energyJ: 150, synchronized: false, shockNumber: 1, at: 10 },
        }),
      );
      expect(runtime.engineState().pending).toBeNull();
    };

    runtime.start(0);

    expect(runtime.engineState().pending).toMatchObject({ transitionIndex: 0 });
    expect(typesOf(ports)).toContain("scenarioTransitionProposed");
  });

  it("a correction of the instructor is no item, but the view is sent again when the evaluation changed", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);
    runtime.start(0);
    const mark = EventLogEntrySchema.parse({
      seq: 50,
      sessionTimeMs: 100,
      source: "instructor",
      type: "markCriterion",
      payload: { criterionId: "start-cpr", mark: "met" },
    });
    runtime.onEntry(mark);
    const sent = ports.views.length;

    runtime.onEntry(
      EventLogEntrySchema.parse({
        seq: 51,
        sessionTimeMs: 200,
        source: "instructor",
        type: "retractEvent",
        payload: { targetSeq: 50 },
      }),
    );

    expect(ports.views.length).toBe(sent + 1);
    expect(ports.views.at(-1)?.summary.met).toBe(0);
  });

  it("a patient that refuses a command of a phase is reported and not logged", () => {
    const ports = new MemoryPorts();
    ports.refuse = {
      ok: false,
      error: "invalidPayload",
      message: "The rate is outside the range of this rhythm",
    };
    const runtime = runtimeOf(ports);

    runtime.start(0);

    expect(ports.problems).toEqual(["the patient refused a command of a phase"]);
    expect(typesOf(ports)).toEqual(["scenarioPhaseEntered"]);
  });

  it("a failure inside a tick is reported and the next tick tries again", () => {
    const ports = new FailingVitalsPorts();
    const runtime = runtimeOf(ports);
    runtime.start(0);

    runtime.tick("timer");
    runtime.tick("timer");

    expect(ports.problems).toEqual(["ticking the scenario failed", "ticking the scenario failed"]);
  });

  it("stop ends a running scenario with the cause stopped and does nothing for an ended one", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);
    runtime.start(0);

    runtime.stop();
    runtime.stop();

    expect(typesOf(ports).filter((type) => type === "scenarioEnded")).toEqual(["scenarioEnded"]);
    expect(ports.log.at(-1)).toMatchObject({ payload: { cause: "stopped" } });
  });

  it("applyPhasePatient logs the patient of the first phase and publishes the patient once", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);

    runtime.applyPhasePatient();

    expect(typesOf(ports)).toEqual(["setRhythm"]);
    expect(ports.republished).toBe(1);
    expect(ports.views).toHaveLength(1);
  });

  it("restorePhasePatient applies the patient without an entry, and not for an ended scenario", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);

    runtime.restorePhasePatient();
    expect(ports.effects).toHaveLength(1);
    expect(ports.log).toEqual([]);
    runtime.start(0);
    runtime.stop();
    ports.effects.length = 0;
    runtime.restorePhasePatient();

    expect(ports.effects).toEqual([]);
  });

  it("markSent and the view given to a joining instructor make the next tick send nothing", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);
    runtime.start(0);
    ports.views.length = 0;
    ports.viewLocales.length = 0;
    ports.statesSent = 0;
    const restored = runtimeOf(ports);

    restored.markSent();
    expect(restored.viewFor("en", "socket-1").scenarioId).toBe("als-adult");
    restored.publish();

    expect(ports.views).toEqual([]);
    expect(ports.statesSent).toBe(0);
    expect(ChecklistIdSchema.parse(restored.checklist.id)).toBe("scenario:als-adult:v2");
  });
});

describe("ScenarioRuntime per language", () => {
  it("sends one view to each language in use, each in its own language", () => {
    const ports = new MemoryPorts();
    ports.localesInUse = ["en", "cs"];
    const runtime = runtimeOf(ports);

    runtime.start(0);

    expect(ports.viewLocales).toEqual(["en", "cs"]);
    expect(ports.views.map((view) => view.title)).toEqual(["ALS adult", "ALS dospělý"]);
    expect(ports.views.map((view) => view.current.title)).toEqual([
      "VF – cycle 1",
      "VF – 1. cyklus",
    ]);
  });

  it("sends an English, a Czech and a Ukrainian instructor each their own view", () => {
    const ports = new MemoryPorts();
    ports.localesInUse = ["en", "cs", "uk"];
    const runtime = runtimeOf(ports);

    runtime.start(0);

    expect(ports.viewLocales).toEqual(["en", "cs", "uk"]);
    expect(ports.views.map((view) => view.title)).toEqual([
      "ALS adult",
      "ALS dospělý",
      "ALS у дорослого",
    ]);
  });

  it("sends nothing in a language nobody uses", () => {
    const ports = new MemoryPorts();
    ports.localesInUse = ["cs"];
    const runtime = runtimeOf(ports);

    runtime.start(0);

    expect(ports.viewLocales).toEqual(["cs"]);
    expect(ports.views).toHaveLength(1);
  });

  it("sends nothing at all while no instructor is connected", () => {
    const ports = new MemoryPorts();
    ports.localesInUse = [];
    const runtime = runtimeOf(ports);

    runtime.start(0);

    expect(ports.views).toEqual([]);
    expect(ports.statesSent).toBe(1);
  });

  it("sends exactly when the view of a language changes: a quiet tick sends nothing to any language", () => {
    const ports = new MemoryPorts();
    ports.localesInUse = ["en", "cs"];
    const runtime = runtimeOf(ports);
    runtime.start(0);
    ports.views.length = 0;
    ports.viewLocales.length = 0;
    ports.simulationMs = 1000;

    runtime.tick("timer");

    expect(ports.views).toEqual([]);
  });

  it("a language that joins later is sent its view at the next change, and not before", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);
    runtime.start(0);
    ports.views.length = 0;
    ports.viewLocales.length = 0;
    ports.localesInUse = ["en", "cs"];
    ports.simulationMs = 1000;
    runtime.tick("timer");
    expect(ports.views).toHaveLength(1);
    expect(ports.viewLocales).toEqual(["cs"]);

    runtime.command({ type: "setTransitionMode", mode: "ask" });

    expect(ports.viewLocales).toEqual(["cs", "en", "cs"]);
  });

  it("viewFor sends the language the new view when instructors of it hold an older one", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);
    runtime.start(0);
    ports.views.length = 0;
    ports.viewLocales.length = 0;
    ports.exceptions.length = 0;
    // 301 s of the run pass without a tick: the transition of the time `afterMs` holds now.
    ports.simulationMs = 301_000;

    const joined = runtime.viewFor("en", "socket-1");

    expect(ports.viewLocales).toEqual(["en"]);
    expect(ports.views).toEqual([joined]);
    expect(ports.exceptions).toEqual(["socket-1"]);
    ports.simulationMs = 301_500;
    runtime.publish();
    expect(ports.views).toHaveLength(1);
  });

  it("viewFor sends nothing to the others when the view is the one they hold", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);
    runtime.start(0);
    ports.views.length = 0;
    ports.viewLocales.length = 0;

    runtime.viewFor("en", "socket-1");

    expect(ports.views).toEqual([]);
  });

  it("viewFor gives the view in the asked language without sending it", () => {
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);
    runtime.start(0);
    ports.views.length = 0;

    expect(runtime.viewFor("cs", "socket-1").title).toBe("ALS dospělý");
    expect(runtime.progress("en").title).toBe("ALS adult");
    expect(ports.views).toEqual([]);
  });
});

describe("ScenarioStore", () => {
  it("ticks the scenario every second of the injected clock and stops when it is detached", () => {
    const clock = createFakeClock(0);
    const store = new ScenarioStore(clock);
    const ports = new MemoryPorts();
    const runtime = runtimeOf(ports);
    runtime.start(0);
    store.attach(SESSION, runtime);
    ports.simulationMs = 300_000;

    clock.advanceBy(SCENARIO_TICK_INTERVAL_MS - 1);
    expect(runtime.summary().phaseId).toBe("vf-first-cycle");
    clock.advanceBy(1);
    expect(store.find(SESSION)).toBe(runtime);
    ports.simulationMs = 306_000;
    clock.advanceBy(SCENARIO_TICK_INTERVAL_MS);
    expect(runtime.summary().phaseId).toBe("asystole");

    store.detach(SESSION);
    store.detach(SESSION);
    expect(store.find(SESSION)).toBeUndefined();
  });

  it("attaching a second scenario to a session replaces the first and detachAll stops every timer", () => {
    const clock = createFakeClock(0);
    const store = new ScenarioStore(clock);
    const first = runtimeOf(new MemoryPorts());
    const second = runtimeOf(new MemoryPorts());

    store.attach(SESSION, first);
    store.attach(SESSION, second);
    store.attach(OTHER_SESSION, first);
    expect(store.find(SESSION)).toBe(second);
    store.detachAll();

    expect(store.find(SESSION)).toBeUndefined();
    expect(store.find(OTHER_SESSION)).toBeUndefined();
  });
});
