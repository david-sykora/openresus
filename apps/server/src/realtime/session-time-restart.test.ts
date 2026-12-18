import { afterEach, describe, expect, it } from "vitest";

import type { CreateSessionResponse } from "@openresus/protocol";

import { TEST_START_ISO } from "../storage/fixtures.test-support.js";
import { FIRST_CLIENT_ID, deviceJoin, startGatewayServer } from "./fixtures.test-support.js";

import type { Storage } from "../storage/index.js";
import type { GatewayHarness } from "./fixtures.test-support.js";

const CREATED_AT_MS = Date.parse(TEST_START_ISO);
const POWER_ON = { type: "powerChanged", on: true, at: 1 };
const OPEN: GatewayHarness[] = [];
const DATABASES: Storage[] = [];

interface Restarted {
  readonly before: GatewayHarness;
  readonly after: GatewayHarness;
  readonly session: CreateSessionResponse;
}

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
  for (const storage of DATABASES.splice(0)) {
    storage.close();
  }
});

/**
 * A session that was created at the test start and logged one action 5 s later; the
 * first server then stops and a second one starts on the same database with its wall
 * clock at `restartWallMs`.
 */
async function restartAt(restartWallMs: number): Promise<Restarted> {
  const before = await startGatewayServer();
  const session = await before.createSession();
  const device = await before.joinDevice(session);
  before.clock.advanceBy(5000);
  await device.request("device:action", POWER_ON);
  await before.app.close();
  DATABASES.push(before.storage);
  const after = await startGatewayServer({
    storage: before.storage,
    wallClockStartMs: restartWallMs,
  });
  OPEN.push(after);
  return { before, after, session };
}

describe("session time across a server restart", () => {
  it("counts from the session's creation, so a restart does not start again near 0", async () => {
    const restarted = await restartAt(CREATED_AT_MS + 60_000);
    const device = await restarted.after.connect();
    const result = await device.join(deviceJoin(restarted.session, FIRST_CLIENT_ID));
    expect(result).toMatchObject({ ok: true, sessionTimeMs: 60_000 });
    restarted.after.clock.advanceBy(1500);
    expect(await device.request("time:sync", { clientSentAt: 1 })).toMatchObject({
      sessionTimeMs: 61_500,
    });
  });

  it("keeps the event log times rising across the restart", async () => {
    const restarted = await restartAt(CREATED_AT_MS + 60_000);
    const instructor = await restarted.after.joinInstructor(restarted.session);
    restarted.after.clock.advanceBy(250);
    await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "noShock",
    });
    const times = restarted.after.storage.eventLog
      .listBySession(restarted.session.sessionId)
      .map((entry) => entry.sessionTimeMs);
    expect(times.at(-1)).toBe(60_250);
    expect(times.at(-2)).toBe(5000);
  });

  it("never goes below the latest logged time when the wall clock moved back", async () => {
    const restarted = await restartAt(CREATED_AT_MS + 1000);
    const device = await restarted.after.connect();
    const result = await device.join(deviceJoin(restarted.session, FIRST_CLIENT_ID));
    expect(result).toMatchObject({ ok: true, sessionTimeMs: 5000 });
    restarted.after.clock.advanceBy(10);
    await device.request("device:action", POWER_ON);
    const times = restarted.after.storage.eventLog
      .listBySession(restarted.session.sessionId)
      .map((entry) => entry.sessionTimeMs);
    expect(times.at(-1)).toBe(5010);
    expect(times).toEqual([...times].sort((first, second) => first - second));
  });

  it("gives the sessionEnded entry of a session nobody rejoined the age of the session", async () => {
    const restarted = await restartAt(CREATED_AT_MS + 90_000);
    restarted.after.storage.sessions.updateStatus(restarted.session.sessionId, "ended");
    restarted.after.sessionEnds.publish(restarted.session.sessionId);
    const last = restarted.after.storage.eventLog.listBySession(restarted.session.sessionId).at(-1);
    expect(last).toMatchObject({ type: "sessionEnded", source: "server", sessionTimeMs: 90_000 });
  });
});
