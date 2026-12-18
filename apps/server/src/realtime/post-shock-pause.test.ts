import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock, createFakeWallClock } from "@openresus/kernel";
import { POST_SHOCK_ISOELECTRIC_PAUSE_MS, createPatientCatalogue } from "@openresus/physiology";
import {
  EventLogEntrySchema,
  PatientSnapshotSchema,
  SessionIdSchema,
  SessionTimeMsSchema,
  ShockOutcomeSchema,
} from "@openresus/protocol";
import type { EventLogEntry, PatientSnapshot, ShockOutcome } from "@openresus/protocol";

import {
  createPatientRuntimeFactory,
  HEARTBEAT_INTERVAL_MS,
  TICK_INTERVAL_MS,
} from "../runtime/patient-session-runtime.js";
import { setupDeviceRoom } from "./device-command-fixtures.test-support.js";
import { createRuntimeRegistry } from "./runtime-registry.js";
import { schedulePostShockOutcome } from "./shock-outcome.js";

import type { DeviceRoom } from "./device-command-fixtures.test-support.js";
import type { GatewayHarness } from "./fixtures.test-support.js";
import type { ActiveSession } from "./runtime-registry.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const SINUS_70 = { kind: "rhythm", rhythmId: "sinus", rateBpm: 70 };
const VF_COARSE = { kind: "rhythm", rhythmId: "vf-coarse" };
const ROSC = { kind: "preset", presetId: "rosc" };
const PAUSE_MS = POST_SHOCK_ISOELECTRIC_PAUSE_MS;

function shockAt(at: number, shockNumber = 1): object {
  return { type: "defibrillate", energyJ: 200, synchronized: false, shockNumber, at };
}

function command(room: DeviceRoom, body: object): Promise<unknown> {
  return room.instructor.request("instructor:command", body);
}

async function arm(room: DeviceRoom, outcome: unknown): Promise<unknown> {
  return command(room, { type: "setNextShockOutcome", outcome });
}

async function shock(room: DeviceRoom, at: number, shockNumber = 1): Promise<unknown> {
  return room.first.request("device:action", shockAt(at, shockNumber));
}

/** Lets session time pass in whole ticks, so that every tick runs, and waits until what the server sent has arrived. */
async function pass(room: DeviceRoom, ms: number): Promise<void> {
  room.harness.clock.advanceBy(ms);
  await room.instructor.roundTrip();
}

/** The newest snapshot the instructor has received; the runtime publishes nothing while nothing changes. */
function published(room: DeviceRoom): PatientSnapshot {
  return PatientSnapshotSchema.parse(room.instructor.payloads("patient:snapshot").at(-1));
}

function logOf(room: DeviceRoom, type: string): readonly EventLogEntry[] {
  return room.harness.storage.eventLog
    .listBySession(room.session.sessionId)
    .filter((entry) => entry.type === type);
}

function appliedPayload(entry: EventLogEntry | undefined): object | undefined {
  return entry?.type === "shockOutcomeApplied" ? entry.payload : undefined;
}

/** A room whose patient has a perfusing rhythm (the default patient), ticked until the heartbeat published it. */
async function openSinusRoom(): Promise<DeviceRoom> {
  const room = await setupDeviceRoom(OPEN);
  await pass(room, HEARTBEAT_INTERVAL_MS);
  return room;
}

async function openVfRoom(): Promise<DeviceRoom> {
  const room = await setupDeviceRoom(OPEN);
  await command(room, { type: "setRhythm", rhythmId: "vf" });
  await pass(room, TICK_INTERVAL_MS);
  return room;
}

/** Arms a rhythm outcome on a VF patient and shocks; the room is then 0 ms into the pause. */
async function shockIntoPause(outcome: unknown = SINUS_70): Promise<DeviceRoom> {
  const room = await openVfRoom();
  await arm(room, outcome);
  expect(await shock(room, 1000)).toEqual({ ok: true });
  return room;
}

describe("the isoelectric pause after a shock that changes the rhythm", () => {
  it("shows asystole at once and the armed preset 2000 ms later, not 1 ms before", async () => {
    const room = await openVfRoom();
    await arm(room, ROSC);
    const before = published(room);
    expect(before.rhythm.id).toBe("vf");

    await shock(room, 1000);
    await pass(room, TICK_INTERVAL_MS);
    expect(published(room).rhythm.id).toBe("asystole");

    await pass(room, PAUSE_MS - TICK_INTERVAL_MS - 1);
    expect(published(room).rhythm.id).toBe("asystole");
    await pass(room, 1);
    expect(published(room)).toMatchObject({
      rhythm: { id: "sinus" },
      vitals: { hr: 100, spo2: 92, systolic: 90, diastolic: 60 },
    });
  });

  it("an armed rhythm outcome vf-coarse from a perfusing rhythm pauses in asystole first", async () => {
    const room = await openSinusRoom();
    const before = published(room);
    expect(before.rhythm.id).toBe("sinus");
    await arm(room, VF_COARSE);

    await shock(room, 1000);
    await pass(room, TICK_INTERVAL_MS);
    expect(published(room).rhythm.id).toBe("asystole");
    await pass(room, PAUSE_MS - 2 * TICK_INTERVAL_MS);
    expect(published(room).rhythm.id).toBe("asystole");
    await pass(room, TICK_INTERVAL_MS);

    expect(published(room).rhythm.id).toBe("vf-coarse");
  });

  it("keeps the vitals during the pause and logs the pause length with the outcome", async () => {
    const room = await openVfRoom();
    const before = published(room);
    await arm(room, SINUS_70);

    await shock(room, 1000);
    await pass(room, TICK_INTERVAL_MS);

    expect(published(room).vitals).toMatchObject({
      spo2: before.vitals.spo2,
      systolic: before.vitals.systolic,
      diastolic: before.vitals.diastolic,
    });
    const [defibrillate] = logOf(room, "defibrillate");
    const [applied] = logOf(room, "shockOutcomeApplied");
    expect(applied).toMatchObject({
      source: "server",
      payload: {
        shockSeq: defibrillate?.seq,
        outcome: SINUS_70,
        via: "preset",
        isoelectricPauseMs: PAUSE_MS,
      },
    });
    expect(applied?.sessionTimeMs).toBe(defibrillate?.sessionTimeMs);
  });

  it("applies the outcome itself without logging a command or another outcome", async () => {
    const room = await shockIntoPause();
    const entriesAtShock = room.harness.storage.eventLog.latestSeq(room.session.sessionId);

    await pass(room, PAUSE_MS);

    expect(published(room).rhythm.id).toBe("sinus");
    expect(room.harness.storage.eventLog.latestSeq(room.session.sessionId)).toBe(entriesAtShock);
    expect(logOf(room, "shockOutcomeApplied")).toHaveLength(1);
  });

  it("applies an outcome with the same rhythm id at once, without a pause field", async () => {
    const room = await openSinusRoom();
    await arm(room, { kind: "rhythm", rhythmId: "sinus", rateBpm: 90 });

    await shock(room, 1000);
    await pass(room, TICK_INTERVAL_MS);

    expect(published(room)).toMatchObject({ rhythm: { id: "sinus", rateBpm: 90 } });
    const [applied] = logOf(room, "shockOutcomeApplied");
    expect(appliedPayload(applied)).toEqual({
      shockSeq: logOf(room, "defibrillate")[0]?.seq,
      outcome: { kind: "rhythm", rhythmId: "sinus", rateBpm: 90 },
      via: "preset",
    });
  });

  it("applies a preset without a rhythm (worsening) at once, without a pause field", async () => {
    const room = await openSinusRoom();
    await arm(room, { kind: "preset", presetId: "worsening" });

    await shock(room, 1000);
    await pass(room, TICK_INTERVAL_MS);

    expect(published(room).rhythm.id).toBe("sinus");
    expect(published(room).vitals.systolic).toBeLessThan(120);
    expect(appliedPayload(logOf(room, "shockOutcomeApplied")[0])).not.toHaveProperty(
      "isoelectricPauseMs",
    );
  });

  it("a synchronised shock is treated like any shock", async () => {
    const room = await openVfRoom();
    await arm(room, SINUS_70);

    await room.first.request("device:action", { ...shockAt(1000), synchronized: true });
    await pass(room, TICK_INTERVAL_MS);
    expect(published(room).rhythm.id).toBe("asystole");
    await pass(room, PAUSE_MS - TICK_INTERVAL_MS);

    expect(published(room).rhythm.id).toBe("sinus");
    expect(appliedPayload(logOf(room, "shockOutcomeApplied")[0])).toMatchObject({
      isoelectricPauseMs: PAUSE_MS,
    });
  });

  it("a shock of the second device consumes the outcome and pauses as well", async () => {
    const room = await openVfRoom();
    await arm(room, SINUS_70);

    await room.second.request("device:action", shockAt(1000));
    await pass(room, TICK_INTERVAL_MS);

    expect(published(room).rhythm.id).toBe("asystole");
  });

  it("pauses from the session time of the shock when the shock falls between two ticks", async () => {
    const room = await openVfRoom();
    await arm(room, SINUS_70);
    await pass(room, 100);

    await shock(room, 1000);
    await pass(room, PAUSE_MS - 100 - 1);
    expect(published(room).rhythm.id).toBe("asystole");
    // The tick at the next 250 ms boundary after the due time applies it.
    await pass(room, 1);
    expect(published(room).rhythm.id).toBe("asystole");
    await pass(room, TICK_INTERVAL_MS);
    expect(published(room).rhythm.id).toBe("sinus");
  });
});

describe("what drops the outcome during the pause", () => {
  const CANCELLING: readonly (readonly [string, object, string])[] = [
    ["setRhythm", { type: "setRhythm", rhythmId: "vt-pulseless" }, "vt-pulseless"],
    ["applyPreset", { type: "applyPreset", presetId: "pea", transitionMs: 0 }, "pea"],
    [
      "applyPreset with vitalsOnly",
      { type: "applyPreset", presetId: "normal", transitionMs: 0, vitalsOnly: true },
      "asystole",
    ],
    ["setVitals", { type: "setVitals", vitals: { spo2: 80 }, transitionMs: 0 }, "asystole"],
  ];

  it.each(CANCELLING)(
    "an accepted %s drops the pending outcome, the later command wins",
    async (_name, body, rhythmId) => {
      const room = await shockIntoPause();
      await pass(room, TICK_INTERVAL_MS);

      expect(await command(room, body)).toEqual({ ok: true });
      await pass(room, 5 * PAUSE_MS);

      expect(published(room).rhythm.id).toBe(rhythmId);
    },
  );

  it("a new accepted defibrillate drops the outcome and leaves the patient in asystole", async () => {
    const room = await shockIntoPause();
    await pass(room, TICK_INTERVAL_MS);

    expect(await shock(room, 2000, 2)).toEqual({ ok: true });
    await pass(room, 5 * PAUSE_MS);

    expect(published(room).rhythm.id).toBe("asystole");
    expect(logOf(room, "shockOutcomeApplied")).toHaveLength(1);
  });

  it("a second shock from the other device drops it as well", async () => {
    const room = await shockIntoPause();

    await room.second.request("device:action", shockAt(2000, 2));
    await pass(room, 5 * PAUSE_MS);

    expect(published(room).rhythm.id).toBe("asystole");
  });

  it("a second shock with a new armed outcome starts a new pause for the new outcome", async () => {
    const room = await shockIntoPause();
    await pass(room, 2 * TICK_INTERVAL_MS);
    await arm(room, VF_COARSE);

    await shock(room, 2000, 2);
    await pass(room, PAUSE_MS - TICK_INTERVAL_MS);
    expect(published(room).rhythm.id).toBe("asystole");
    await pass(room, TICK_INTERVAL_MS);

    expect(published(room).rhythm.id).toBe("vf-coarse");
    expect(logOf(room, "shockOutcomeApplied")).toHaveLength(2);
  });

  it("a defibrillate that is sent again counts once and does not drop the outcome", async () => {
    const room = await shockIntoPause();

    await shock(room, 1000);
    await pass(room, PAUSE_MS);

    expect(published(room).rhythm.id).toBe("sinus");
    expect(logOf(room, "defibrillate")).toHaveLength(1);
  });

  const KEEPING: readonly (readonly [string, string, object, boolean])[] = [
    ["a refused setRhythm", "instructor", { type: "setRhythm", rhythmId: "no-such-rhythm" }, false],
    [
      "a refused applyPreset",
      "instructor",
      { type: "applyPreset", presetId: "no-such-preset", transitionMs: 0 },
      false,
    ],
    ["setFlags", "instructor", { type: "setFlags", flags: { motion: true } }, true],
    [
      "setAttachment",
      "instructor",
      { type: "setAttachment", attachment: "pads", value: true },
      true,
    ],
    [
      "setPacingResponse",
      "instructor",
      { type: "setPacingResponse", captureThresholdMa: 60 },
      true,
    ],
    ["setNextShockOutcome", "instructor", { type: "setNextShockOutcome", outcome: ROSC }, true],
    ["another device action", "device", { type: "powerChanged", on: true, at: 5 }, true],
  ];

  it.each(KEEPING)(
    "%s does not drop the pending outcome",
    async (_name, sender, body, accepted) => {
      const room = await shockIntoPause();
      await pass(room, TICK_INTERVAL_MS);

      const answer = await (sender === "device"
        ? room.first.request("device:action", body)
        : command(room, body));
      await pass(room, PAUSE_MS);

      expect(answer).toMatchObject({ ok: accepted });
      expect(published(room).rhythm.id).toBe("sinus");
    },
  );
});

/** A session on a fake clock, without a gateway (tests only). */
interface BareSession {
  readonly session: ActiveSession;
  readonly advance: (ms: number) => void;
}

function acquireSession(): BareSession {
  const clock = createFakeClock(0);
  const registry = createRuntimeRegistry({
    clock,
    wallClock: createFakeWallClock(clock, 0),
    createRuntime: createPatientRuntimeFactory({
      clock,
      catalogue: createPatientCatalogue(),
      logger: { error: (): void => undefined },
    }),
  });
  const session = registry.acquire({
    id: SessionIdSchema.parse("00000002-0000-4000-8000-000000000001"),
    seed: 1,
    createdAtEpochMs: 0,
    loggedUntilMs: 0,
  });
  return {
    session,
    advance: (ms: number): void => {
      clock.advanceBy(ms);
    },
  };
}

describe("schedulePostShockOutcome", () => {
  const AT = SessionTimeMsSchema.parse(0);

  function outcomeOf(input: unknown): ShockOutcome {
    return ShockOutcomeSchema.parse(input);
  }

  it.each([
    ["a rhythm id that differs", { kind: "rhythm", rhythmId: "vf" }, PAUSE_MS],
    ["a preset with another rhythm", { kind: "preset", presetId: "asystole" }, PAUSE_MS],
    ["the same rhythm id", { kind: "rhythm", rhythmId: "sinus", rateBpm: 90 }, 0],
    ["a preset without a rhythm", { kind: "preset", presetId: "worsening" }, 0],
    ["unchanged", { kind: "unchanged" }, 0],
  ])("returns the pause length used for %s", (_name, input, pauseMs) => {
    const { session } = acquireSession();

    expect(schedulePostShockOutcome(session, outcomeOf(input), AT)).toEqual({
      ok: true,
      isoelectricPauseMs: pauseMs,
    });
  });

  it("applies the outcome by itself on the session clock after the pause", () => {
    const { session, advance } = acquireSession();

    schedulePostShockOutcome(session, outcomeOf({ kind: "rhythm", rhythmId: "vf" }), AT);
    advance(PAUSE_MS - TICK_INTERVAL_MS);
    expect(session.runtime.snapshot().rhythm.id).toBe("asystole");
    advance(TICK_INTERVAL_MS);

    expect(session.runtime.snapshot().rhythm.id).toBe("vf");
  });

  it.each([
    ["an unknown rhythm", { kind: "rhythm", rhythmId: "no-such-rhythm" }, "notFound"],
    ["an unknown preset", { kind: "preset", presetId: "no-such-preset" }, "notFound"],
    ["a rhythm that cannot be selected", { kind: "rhythm", rhythmId: "paced" }, "invalidPayload"],
  ])("answers %s with the failure and changes nothing", (_name, input, error) => {
    const { session, advance } = acquireSession();

    expect(schedulePostShockOutcome(session, outcomeOf(input), AT)).toMatchObject({
      ok: false,
      error,
    });
    advance(PAUSE_MS);

    expect(session.runtime.snapshot().rhythm.id).toBe("sinus");
  });

  it("answers sessionEnded after the runtime was released", () => {
    const { session } = acquireSession();
    session.runtime.dispose();

    expect(
      schedulePostShockOutcome(session, outcomeOf({ kind: "rhythm", rhythmId: "vf" }), AT),
    ).toMatchObject({ ok: false, error: "sessionEnded" });
  });
});

describe("the log entry of an outcome with a pause", () => {
  it("is a valid shockOutcomeApplied entry and the pause field stays within the protocol bound", async () => {
    const room = await shockIntoPause();

    const [applied] = logOf(room, "shockOutcomeApplied");

    expect(EventLogEntrySchema.safeParse(applied).success).toBe(true);
    expect(appliedPayload(applied)).toMatchObject({ isoelectricPauseMs: PAUSE_MS });
  });
});
