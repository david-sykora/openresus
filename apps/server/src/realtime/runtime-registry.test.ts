import { describe, expect, it } from "vitest";

import { createFakeClock, createFakeWallClock } from "@openresus/kernel";
import { createPatientCatalogue } from "@openresus/physiology";
import { DeviceInstanceIdSchema, SessionIdSchema, SessionTimeMsSchema } from "@openresus/protocol";
import type { RunState, SessionId } from "@openresus/protocol";

import { createPatientRuntimeFactory } from "../runtime/patient-session-runtime.js";
import { createRuntimeRegistry } from "./runtime-registry.js";
import { PREPARATION_RUN } from "./session-run.js";

import type { RegistrySession, SessionRuntimeRegistry } from "./runtime-registry.js";
import type { RuntimeContext, SessionRuntime } from "./session-runtime.js";

const FIRST = SessionIdSchema.parse("00000001-0000-4000-8000-000000000001");
const SECOND = SessionIdSchema.parse("00000001-0000-4000-8000-000000000002");

function stored(id: SessionId, seed: number): RegistrySession {
  return { id, seed, createdAtEpochMs: 0, loggedUntilMs: 0 };
}

interface Recorded {
  readonly contexts: RuntimeContext[];
  readonly disposed: SessionId[];
}

interface RegistryFixture {
  readonly registry: SessionRuntimeRegistry;
  readonly recorded: Recorded;
  readonly advance: (ms: number) => void;
}

function createRegistry(startMs = 0): RegistryFixture {
  const clock = createFakeClock(startMs);
  const recorded: Recorded = { contexts: [], disposed: [] };
  const createPatientRuntime = createPatientRuntimeFactory({
    clock,
    catalogue: createPatientCatalogue(),
    logger: { error: (): void => undefined },
  });
  const registry = createRuntimeRegistry({
    clock,
    wallClock: createFakeWallClock(clock, 0),
    createRuntime: (context): SessionRuntime => {
      recorded.contexts.push(context);
      const runtime = createPatientRuntime(context);
      return {
        handleDeviceAction: (sender, action): void => {
          runtime.handleDeviceAction(sender, action);
        },
        handleInstructorCommand: (command) => runtime.handleInstructorCommand(command),
        handleShockOutcome: (outcome, atMs) => runtime.handleShockOutcome(outcome, atMs),
        snapshot: () => runtime.snapshot(),
        republish: (): void => {
          runtime.republish();
        },
        subscribe: (listener) => runtime.subscribe(listener),
        trends: () => runtime.trends(),
        subscribeTrends: (listener) => runtime.subscribeTrends(listener),
        subscribeCapture: (listener) => runtime.subscribeCapture(listener),
        dispose: (): void => {
          recorded.disposed.push(context.sessionId);
          runtime.dispose();
        },
      };
    },
  });
  return {
    registry,
    recorded,
    advance: (ms: number): void => {
      clock.advanceBy(ms);
    },
  };
}

describe("createRuntimeRegistry", () => {
  it("creates one runtime per session and returns it again for the same session", () => {
    const { registry, recorded } = createRegistry();
    const first = registry.acquire(stored(FIRST, 1));
    const again = registry.acquire(stored(FIRST, 1));
    const other = registry.acquire(stored(SECOND, 2));
    expect(again).toBe(first);
    expect(other).not.toBe(first);
    expect(recorded.contexts.map((context) => context.sessionId)).toEqual([FIRST, SECOND]);
  });

  it("hands the session id, the seed and a time base to the factory", () => {
    const { registry, recorded, advance } = createRegistry(40_000);
    const active = registry.acquire(stored(FIRST, 77));
    advance(250);
    expect(recorded.contexts[0]).toMatchObject({ sessionId: FIRST, seed: 77 });
    expect(active.time.now()).toBe(250);
    expect(active.sessionId).toBe(FIRST);
    advance(1750);
    expect(active.time.now()).toBe(2000);
    expect(active.runtime.snapshot()).toMatchObject({ seq: 1, sessionTimeMs: 2000 });
  });

  it("starts the time base of a session at its creation time and from its event log", () => {
    const { registry, advance } = createRegistry();
    advance(10_000);
    const old = registry.acquire({ ...stored(FIRST, 1), createdAtEpochMs: 4_000 });
    const logged = registry.acquire({ ...stored(SECOND, 1), loggedUntilMs: 30_000 });
    advance(100);
    expect([old.time.now(), logged.time.now()]).toEqual([6_100, 30_100]);
  });

  it("find and list report the sessions that have a runtime", () => {
    const { registry } = createRegistry();
    expect(registry.find(FIRST)).toBeUndefined();
    expect(registry.list()).toEqual([]);
    const first = registry.acquire(stored(FIRST, 1));
    const second = registry.acquire(stored(SECOND, 1));
    expect(registry.find(FIRST)).toBe(first);
    expect(registry.list()).toEqual([first, second]);
  });

  it("release disposes the runtime and forgets it; the next acquire creates a new one", () => {
    const { registry, recorded } = createRegistry();
    const first = registry.acquire(stored(FIRST, 1));
    registry.release(FIRST);
    registry.release(FIRST);
    registry.release(SECOND);
    expect(recorded.disposed).toEqual([FIRST]);
    expect(registry.find(FIRST)).toBeUndefined();
    expect(registry.acquire(stored(FIRST, 1))).not.toBe(first);
  });

  it("releaseAll disposes every runtime", () => {
    const { registry, recorded } = createRegistry();
    registry.acquire(stored(FIRST, 1));
    registry.acquire(stored(SECOND, 1));
    registry.releaseAll();
    expect(recorded.disposed).toEqual([FIRST, SECOND]);
    expect(registry.list()).toEqual([]);
  });
});

describe("createRuntimeRegistry run", () => {
  it("a session starts in the preparation phase", () => {
    const { registry } = createRegistry();
    expect(registry.acquire(stored(FIRST, 1)).run.state()).toEqual(PREPARATION_RUN);
  });

  it("a session starts from the run it is given", () => {
    const { registry } = createRegistry();
    const run: RunState = {
      phase: "running",
      startedAtMs: SessionTimeMsSchema.parse(1000),
      endedAtMs: null,
      cycleStartedAtMs: SessionTimeMsSchema.parse(1000),
      paused: false,
      pausedTotalMs: 0,
      pauseStartedAtMs: null,
    };
    expect(registry.acquire({ ...stored(FIRST, 1), run }).run.state()).toEqual(run);
  });

  it("each session has its own run", () => {
    const { registry } = createRegistry();
    const first = registry.acquire(stored(FIRST, 1));
    const second = registry.acquire(stored(SECOND, 1));
    first.run.apply("startRun", SessionTimeMsSchema.parse(5));
    expect(second.run.state().phase).toBe("preparation");
  });
});

describe("createRuntimeRegistry pacing capture", () => {
  it("hands the capture the event log ends with to the runtime of the session", () => {
    const { registry, recorded } = createRegistry();
    const pacingCapture = {
      deviceInstanceId: DeviceInstanceIdSchema.parse("00000001-0000-4000-8000-0000000000d1"),
      captured: true,
      mechanical: false,
    };

    registry.acquire({ ...stored(FIRST, 1), pacingCapture });
    registry.acquire(stored(SECOND, 1));

    expect(recorded.contexts.map((context) => context.pacingCapture)).toEqual([
      pacingCapture,
      undefined,
    ]);
  });
});
