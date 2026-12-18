import { afterEach, describe, expect, it } from "vitest";

import { POST_SHOCK_ISOELECTRIC_PAUSE_MS } from "@openresus/physiology";
import {
  EventLogEntrySchema,
  PatientSnapshotSchema,
  PresetIdSchema,
  SessionTimeMsSchema,
  ShockStateSchema,
} from "@openresus/protocol";
import type { EventLogEntry, PatientSnapshot, ShockState } from "@openresus/protocol";

import { TICK_INTERVAL_MS } from "../runtime/patient-session-runtime.js";
import { TEST_START_ISO } from "../storage/fixtures.test-support.js";
import { setupDeviceRoom } from "./device-command-fixtures.test-support.js";
import {
  ERROR_LEVEL,
  FIRST_CLIENT_ID,
  deviceJoin,
  instructorJoin,
  loggedAt,
  startGatewayServer,
} from "./fixtures.test-support.js";

import type { Storage } from "../storage/index.js";
import type { DeviceRoom } from "./device-command-fixtures.test-support.js";
import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];
const DATABASES: Storage[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
  for (const storage of DATABASES.splice(0)) {
    storage.close();
  }
});

const SINUS_70 = { kind: "rhythm", rhythmId: "sinus", rateBpm: 70 };
const ROSC = { kind: "preset", presetId: "rosc" };

function shockAt(at: number, shockNumber = 1): object {
  return { type: "defibrillate", energyJ: 200, synchronized: false, shockNumber, at };
}

async function arm(room: DeviceRoom, outcome: unknown): Promise<unknown> {
  return room.instructor.request("instructor:command", { type: "setNextShockOutcome", outcome });
}

async function shock(room: DeviceRoom, at: number, shockNumber = 1): Promise<unknown> {
  return room.first.request("device:action", shockAt(at, shockNumber));
}

function stateOf(client: TestClient, index: number): ShockState {
  return ShockStateSchema.parse(client.payloads("shock:state").at(index));
}

function logOf(room: DeviceRoom, type: string): readonly EventLogEntry[] {
  return room.harness.storage.eventLog
    .listBySession(room.session.sessionId)
    .filter((entry) => entry.type === type);
}

/** The newest snapshot the instructor has, after the patient was ticked once more. */
async function latestSnapshot(room: DeviceRoom): Promise<PatientSnapshot> {
  const before = room.instructor.payloads("patient:snapshot").length;
  room.harness.clock.advanceBy(TICK_INTERVAL_MS);
  const all = await room.instructor.waitForCount("patient:snapshot", before + 1);
  return PatientSnapshotSchema.parse(all.at(-1));
}

/**
 * The newest snapshot after the isoelectric pause of a shock that changed the rhythm: the outcome
 * has taken effect.
 */
async function latestAfterPause(room: DeviceRoom): Promise<PatientSnapshot> {
  room.harness.clock.advanceBy(POST_SHOCK_ISOELECTRIC_PAUSE_MS - TICK_INTERVAL_MS);
  await room.instructor.roundTrip();
  return latestSnapshot(room);
}

async function openVfRoom(): Promise<DeviceRoom> {
  const room = await setupDeviceRoom(OPEN);
  await room.instructor.request("instructor:command", { type: "setRhythm", rhythmId: "vf" });
  await room.instructor.roundTrip();
  return room;
}

describe("applying the armed outcome at the next shock", () => {
  it("applies an armed rhythm at the session time of the shock, keeps the vitals and logs it", async () => {
    const room = await openVfRoom();
    expect(await arm(room, SINUS_70)).toEqual({ ok: true });
    const before = await latestSnapshot(room);
    room.harness.clock.advanceBy(5000 - before.sessionTimeMs);

    expect(await shock(room, 5000)).toEqual({ ok: true });

    const snapshot = await latestAfterPause(room);
    expect(snapshot.rhythm.id).toBe("sinus");
    expect(snapshot.vitals).toMatchObject({
      spo2: before.vitals.spo2,
      systolic: before.vitals.systolic,
    });
    const [defibrillate] = logOf(room, "defibrillate");
    const [applied] = logOf(room, "shockOutcomeApplied");
    expect(applied).toMatchObject({
      source: "server",
      sessionTimeMs: 5000,
      payload: { shockSeq: defibrillate?.seq, outcome: SINUS_70, via: "preset" },
    });
    expect(defibrillate?.sessionTimeMs).toBe(5000);
    expect(applied?.seq).toBe((defibrillate?.seq ?? 0) + 1);
  });

  it("a rhythm armed with the default rate turns a VF patient into sinus 80/min", async () => {
    const room = await openVfRoom();
    expect(await arm(room, { kind: "rhythm", rhythmId: "sinus", rateBpm: 80 })).toEqual({
      ok: true,
    });

    await shock(room, 1000);

    const snapshot = await latestAfterPause(room);
    expect(snapshot.rhythm).toMatchObject({ id: "sinus", rateBpm: 80 });
    expect(snapshot.vitals.hr).toBe(80);
  });

  it("applies an armed preset at once", async () => {
    const room = await openVfRoom();
    await arm(room, ROSC);

    await shock(room, 1000);

    const snapshot = await latestAfterPause(room);
    expect(snapshot.rhythm.id).toBe("sinus");
    expect(snapshot.vitals).toMatchObject({ hr: 100, spo2: 92, systolic: 90, diastolic: 60 });
    expect(logOf(room, "shockOutcomeApplied")).toHaveLength(1);
  });

  it("applies the outcome to one shock only and disarms", async () => {
    const room = await openVfRoom();
    await arm(room, SINUS_70);
    await shock(room, 1000);
    await room.instructor.request("instructor:command", { type: "setRhythm", rhythmId: "vf" });

    await shock(room, 2000, 2);

    expect((await latestSnapshot(room)).rhythm.id).toBe("vf");
    expect(logOf(room, "shockOutcomeApplied")).toHaveLength(1);
  });

  it("lets a shock of any device of the session consume the outcome", async () => {
    const room = await openVfRoom();
    await arm(room, SINUS_70);

    await room.second.request("device:action", shockAt(1000));

    expect((await latestAfterPause(room)).rhythm.id).toBe("sinus");
  });

  it("a shock without an armed outcome changes nothing and logs nothing more", async () => {
    const room = await openVfRoom();
    const instructorStates = room.instructor.payloads("shock:state").length;

    expect(await shock(room, 1000)).toEqual({ ok: true });

    expect((await latestSnapshot(room)).rhythm.id).toBe("vf");
    expect(logOf(room, "shockOutcomeApplied")).toEqual([]);
    expect(room.instructor.payloads("shock:state")).toHaveLength(instructorStates);
  });

  it("a shock that is sent again counts once and consumes the outcome once", async () => {
    const room = await openVfRoom();
    await arm(room, SINUS_70);

    await shock(room, 1000);
    await room.instructor.request("instructor:command", { type: "setRhythm", rhythmId: "vf" });
    await shock(room, 1000);

    expect((await latestSnapshot(room)).rhythm.id).toBe("vf");
    expect(logOf(room, "defibrillate")).toHaveLength(1);
    expect(logOf(room, "shockOutcomeApplied")).toHaveLength(1);
  });

  it("disarming with null leaves the shock without an outcome and logs the command", async () => {
    const room = await openVfRoom();
    await arm(room, SINUS_70);
    expect(await arm(room, null)).toEqual({ ok: true });

    await shock(room, 1000);

    expect((await latestSnapshot(room)).rhythm.id).toBe("vf");
    expect(logOf(room, "setNextShockOutcome").map((entry) => entry.payload)).toEqual([
      { outcome: SINUS_70 },
      { outcome: null },
    ]);
    expect(logOf(room, "shockOutcomeApplied")).toEqual([]);
  });

  it("arming unchanged is the same as disarming for the shock and for shock:state", async () => {
    const room = await openVfRoom();
    await arm(room, SINUS_70);
    await arm(room, { kind: "unchanged" });
    await room.instructor.roundTrip();

    expect(stateOf(room.instructor, -1)).toEqual({ nextOutcome: null });
    await shock(room, 1000);
    expect((await latestSnapshot(room)).rhythm.id).toBe("vf");
    expect(logOf(room, "shockOutcomeApplied")).toEqual([]);
  });

  it("arming again replaces the earlier outcome", async () => {
    const room = await openVfRoom();
    await arm(room, SINUS_70);
    await arm(room, ROSC);

    await shock(room, 1000);

    expect((await latestAfterPause(room)).vitals.spo2).toBe(92);
    expect(logOf(room, "shockOutcomeApplied").map((entry) => entry.payload)).toMatchObject([
      { outcome: ROSC },
    ]);
  });
});

describe("refusals of setNextShockOutcome", () => {
  it.each([
    ["an unknown preset", { kind: "preset", presetId: "no-such-preset" }],
    ["an unknown rhythm", { kind: "rhythm", rhythmId: "no-such-rhythm" }],
  ])(
    "answers %s with notFound, logs nothing and keeps the armed outcome",
    async (_label, outcome) => {
      const room = await openVfRoom();
      await arm(room, ROSC);
      const states = room.instructor.payloads("shock:state").length;

      expect(await arm(room, outcome)).toMatchObject({ ok: false, error: "notFound" });

      expect(logOf(room, "setNextShockOutcome")).toHaveLength(1);
      expect(room.instructor.payloads("shock:state")).toHaveLength(states);
      await shock(room, 1000);
      expect((await latestAfterPause(room)).vitals.spo2).toBe(92);
    },
  );

  it.each([
    ["a rhythm that cannot be selected", { kind: "rhythm", rhythmId: "paced" }],
    ["a rate outside the range of the rhythm", { kind: "rhythm", rhythmId: "vf", rateBpm: 1 }],
  ])("answers %s with invalidPayload", async (_label, outcome) => {
    const room = await openVfRoom();

    expect(await arm(room, outcome)).toMatchObject({ ok: false, error: "invalidPayload" });
    expect(logOf(room, "setNextShockOutcome")).toEqual([]);
  });

  it("refuses a payload that is not an outcome as invalidPayload", async () => {
    const room = await openVfRoom();

    expect(await arm(room, { kind: "card" })).toMatchObject({ ok: false, error: "invalidPayload" });
  });

  it("SO-06 arming is always allowed, also while a scenario is selected", async () => {
    const room = await openVfRoom();
    await room.instructor.request("instructor:command", {
      type: "selectScenario",
      scenarioId: "als-adult",
    });

    expect(await arm(room, SINUS_70)).toEqual({ ok: true });
  });
});

describe("shock:state for instructors", () => {
  it("SO-04 is sent to the instructors after arming, disarming and the shock", async () => {
    const room = await openVfRoom();
    await arm(room, SINUS_70);
    await arm(room, null);
    await arm(room, ROSC);
    await shock(room, 1000);
    await room.instructor.roundTrip();

    expect(
      room.instructor.payloads("shock:state").map((payload) => ShockStateSchema.parse(payload)),
    ).toEqual([
      { nextOutcome: null },
      { nextOutcome: SINUS_70 },
      { nextOutcome: null },
      { nextOutcome: ROSC },
      { nextOutcome: null },
    ]);
  });

  it("SO-04 never reaches a device", async () => {
    const room = await openVfRoom();
    await arm(room, SINUS_70);
    await shock(room, 1000);
    await room.first.roundTrip();
    await room.second.roundTrip();

    expect(room.first.payloads("shock:state")).toEqual([]);
    expect(room.second.payloads("shock:state")).toEqual([]);
  });

  it("SO-04 is sent to a joining instructor after patient:trends, with the armed outcome", async () => {
    const room = await openVfRoom();
    await arm(room, ROSC);
    const later = await room.harness.connect();
    const order: string[] = [];
    later.socket.onAny((event: string) => order.push(event));

    expect((await later.join(instructorJoin(room.session))).ok).toBe(true);
    await later.roundTrip();

    expect(order.indexOf("patient:trends")).toBeGreaterThan(order.indexOf("session:state"));
    expect(order.indexOf("shock:state")).toBe(order.indexOf("patient:trends") + 1);
    expect(stateOf(later, 0)).toEqual({ nextOutcome: ROSC });
  });

  it("SO-04 is sent as nothing armed to an instructor that joins a fresh session", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.instructor.roundTrip();

    expect(stateOf(room.instructor, 0)).toEqual({ nextOutcome: null });
  });

  it("SO-04 is not sent to a joining device", async () => {
    const room = await openVfRoom();
    await arm(room, ROSC);
    const late = await room.harness.joinDevice(room.session);
    await late.roundTrip();

    expect(late.payloads("shock:state")).toEqual([]);
  });
});

describe("the armed outcome across a server restart", () => {
  const CREATED_AT_MS = Date.parse(TEST_START_ISO);

  async function restartAfter(steps: (room: DeviceRoom) => Promise<void>): Promise<TestClient> {
    const room = await openVfRoom();
    await steps(room);
    await room.harness.app.close();
    DATABASES.push(room.harness.storage);
    const after = await startGatewayServer({
      storage: room.harness.storage,
      wallClockStartMs: CREATED_AT_MS + 60_000,
    });
    OPEN.push(after);
    const instructor = await after.connect();
    expect((await instructor.join(instructorJoin(room.session))).ok).toBe(true);
    await instructor.roundTrip();
    return instructor;
  }

  it("rebuilds the armed outcome from the log", async () => {
    const instructor = await restartAfter(async (room) => {
      await arm(room, SINUS_70);
    });

    expect(stateOf(instructor, 0)).toEqual({ nextOutcome: SINUS_70 });
  });

  it("rebuilds the newest arming, also when it is a disarming", async () => {
    const instructor = await restartAfter(async (room) => {
      await arm(room, SINUS_70);
      await arm(room, null);
    });

    expect(stateOf(instructor, 0)).toEqual({ nextOutcome: null });
  });

  it("does not rebuild an outcome that a shock consumed", async () => {
    const instructor = await restartAfter(async (room) => {
      await arm(room, SINUS_70);
      await shock(room, 1000);
    });

    expect(stateOf(instructor, 0)).toEqual({ nextOutcome: null });
  });

  it("rebuilds an outcome that was armed after a consumed one", async () => {
    const instructor = await restartAfter(async (room) => {
      await arm(room, SINUS_70);
      await shock(room, 1000);
      await arm(room, ROSC);
    });

    expect(stateOf(instructor, 0)).toEqual({ nextOutcome: ROSC });
  });

  it("rebuilds nothing from a log without an arming", async () => {
    const instructor = await restartAfter(async () => Promise.resolve());

    expect(stateOf(instructor, 0)).toEqual({ nextOutcome: null });
  });
});

describe("an armed outcome the runtime refuses at the shock", () => {
  it("drops it, logs the failure, applies and logs nothing, and tells the instructors it is gone", async () => {
    const room = await openVfRoom();
    room.harness.storage.eventLog.append(room.session.sessionId, {
      sessionTimeMs: SessionTimeMsSchema.parse(500),
      source: "instructor",
      type: "setNextShockOutcome",
      payload: { outcome: { kind: "preset", presetId: PresetIdSchema.parse("gone") } },
    });
    await room.harness.app.close();
    DATABASES.push(room.harness.storage);
    const after = await startGatewayServer({
      storage: room.harness.storage,
      wallClockStartMs: Date.parse(TEST_START_ISO) + 60_000,
    });
    OPEN.push(after);
    const instructor = await after.connect();
    await instructor.join(instructorJoin(room.session));
    const device = await after.connect();
    await device.join(deviceJoin(room.session, FIRST_CLIENT_ID));
    await instructor.roundTrip();
    expect(stateOf(instructor, 0).nextOutcome).toMatchObject({ kind: "preset" });

    await device.request("device:action", shockAt(2000));
    await instructor.roundTrip();

    expect(stateOf(instructor, -1)).toEqual({ nextOutcome: null });
    expect(
      after.storage.eventLog
        .listBySession(room.session.sessionId)
        .filter((entry) => entry.type === "shockOutcomeApplied"),
    ).toEqual([]);
    expect(loggedAt(after, ERROR_LEVEL).map((line) => line.msg)).toContain(
      "applying the shock outcome failed",
    );
  });
});

describe("entries of the log", () => {
  it("stores shockOutcomeApplied as an entry the protocol accepts", async () => {
    const room = await openVfRoom();
    await arm(room, SINUS_70);
    await shock(room, 1000);

    const [applied] = logOf(room, "shockOutcomeApplied");

    expect(EventLogEntrySchema.safeParse(applied).success).toBe(true);
    expect(
      room.instructor
        .payloads("event:logged")
        .map((entry) => EventLogEntrySchema.parse(entry).type),
    ).toContain("shockOutcomeApplied");
  });
});
