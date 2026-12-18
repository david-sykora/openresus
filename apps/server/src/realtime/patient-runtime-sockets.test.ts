import { afterEach, describe, expect, it } from "vitest";

import { PatientSnapshotSchema } from "@openresus/protocol";
import type { CreateSessionResponse, PatientSnapshot } from "@openresus/protocol";

import { HEARTBEAT_INTERVAL_MS, TICK_INTERVAL_MS } from "../runtime/patient-session-runtime.js";
import {
  ERROR_LEVEL,
  FIRST_CLIENT_ID,
  loggedAt,
  startGatewayServer,
  WARN_LEVEL,
} from "./fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

interface Room {
  readonly harness: GatewayHarness;
  readonly session: CreateSessionResponse;
  readonly device: TestClient;
  readonly instructor: TestClient;
}

async function setup(): Promise<Room> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession();
  const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
  const instructor = await harness.joinInstructor(session);
  return { harness, session, device, instructor };
}

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

async function snapshotsOf(client: TestClient, count: number): Promise<PatientSnapshot[]> {
  return (await client.waitForCount("patient:snapshot", count)).map((payload) =>
    PatientSnapshotSchema.parse(payload),
  );
}

describe("the patient over sockets", () => {
  it("sends a device the VF descriptor after the instructor sets VF, with a growing seq", async () => {
    const { device, instructor, harness } = await setup();

    expect(
      await instructor.request("instructor:command", { type: "setRhythm", rhythmId: "vf" }),
    ).toEqual({
      ok: true,
    });
    harness.clock.advanceBy(TICK_INTERVAL_MS);
    expect(
      await instructor.request("instructor:command", { type: "setFlags", flags: { motion: true } }),
    ).toEqual({ ok: true });
    harness.clock.advanceBy(TICK_INTERVAL_MS);

    const snapshots = await snapshotsOf(device, 2);
    expect(snapshots.map((snapshot) => snapshot.seq)).toEqual([1, 2]);
    expect(snapshots[0]?.rhythm).toMatchObject({
      id: "vf",
      category: "nonPerfusing",
      generator: { id: "fibrillation" },
      shockAdvisory: { pulseless: true },
    });
    expect(snapshots[1]?.flags.motion).toBe(true);
    expect(snapshots[1]?.rhythm.id).toBe("vf");
  });

  it("sends the intermediate values of a trended setVitals, 4 times per second at most", async () => {
    const { device, instructor, harness } = await setup();

    await instructor.request("instructor:command", {
      type: "setVitals",
      vitals: { spo2: 80 },
      transitionMs: 2000,
    });
    for (let elapsed = 0; elapsed < 3000; elapsed += TICK_INTERVAL_MS) {
      harness.clock.advanceBy(TICK_INTERVAL_MS);
    }

    const snapshots = await snapshotsOf(device, 8);
    const saturations = snapshots.map((snapshot) => snapshot.vitals.spo2 ?? 0);
    expect(saturations.at(-1)).toBe(80);
    expect(saturations.length).toBeGreaterThanOrEqual(8);
    expect(new Set(saturations).size).toBeGreaterThan(3);
    expect([...saturations].sort((a, b) => b - a)).toEqual(saturations);
    expect(snapshots.map((snapshot) => snapshot.seq)).toEqual(
      snapshots.map((_snapshot, index) => index + 1),
    );
    const times = snapshots.map((snapshot) => snapshot.sessionTimeMs);
    for (const [index, time] of times.entries()) {
      expect(time - (times[index - 1] ?? time - TICK_INTERVAL_MS)).toBeGreaterThanOrEqual(
        TICK_INTERVAL_MS,
      );
    }
  });

  it("repeats an unchanged snapshot every 2 seconds for a client that joins late", async () => {
    const { device, harness } = await setup();

    harness.clock.advanceBy(HEARTBEAT_INTERVAL_MS);

    const [snapshot] = await snapshotsOf(device, 1);
    expect(snapshot).toMatchObject({ seq: 1, sessionTimeMs: HEARTBEAT_INTERVAL_MS });
  });

  it("answers an unknown rhythm and an unknown preset with an error ack, not in the event log and without a snapshot", async () => {
    const { device, instructor, harness, session } = await setup();
    const logBefore = harness.storage.eventLog.listBySession(session.sessionId);

    const unknownRhythm = await instructor.request("instructor:command", {
      type: "setRhythm",
      rhythmId: "no-such-rhythm",
    });
    const unknownPreset = await instructor.request("instructor:command", {
      type: "applyPreset",
      presetId: "no-such-preset",
      transitionMs: 0,
    });
    harness.clock.advanceBy(HEARTBEAT_INTERVAL_MS - TICK_INTERVAL_MS);
    await device.roundTrip();

    expect(unknownRhythm).toMatchObject({ ok: false, error: "notFound" });
    expect(unknownPreset).toMatchObject({ ok: false, error: "notFound" });
    expect(device.payloads("patient:snapshot")).toEqual([]);
    expect(harness.storage.eventLog.listBySession(session.sessionId)).toEqual(logBefore);
    expect(loggedAt(harness, WARN_LEVEL)).toHaveLength(2);
    expect(loggedAt(harness, ERROR_LEVEL)).toEqual([]);
  });

  it("answers a rate outside the range of the rhythm with invalidPayload", async () => {
    const { instructor } = await setup();

    expect(
      await instructor.request("instructor:command", {
        type: "setRhythm",
        rhythmId: "sinus",
        rateBpm: 250,
      }),
    ).toMatchObject({ ok: false, error: "invalidPayload" });
  });

  it("does not count a refused command as activity", async () => {
    const { instructor, harness, session } = await setup();
    const before = harness.storage.sessions.findById(session.sessionId)?.lastActivityAt;
    harness.clock.advanceBy(120_000);

    await instructor.request("instructor:command", {
      type: "setRhythm",
      rhythmId: "no-such-rhythm",
    });

    expect(harness.storage.sessions.findById(session.sessionId)?.lastActivityAt).toBe(before);
  });
});
