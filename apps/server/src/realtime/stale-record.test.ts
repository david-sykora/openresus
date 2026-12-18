import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock, createFakeWallClock } from "@openresus/kernel";

import { TEST_START_ISO, createRecordingLogger } from "../storage/fixtures.test-support.js";
import { openDatabase, openStorage } from "../storage/index.js";
import {
  ERROR_LEVEL,
  instructorJoin,
  loggedAt,
  startGatewayServer,
} from "./fixtures.test-support.js";

import type { Storage } from "../storage/index.js";
import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];
const DATABASES: Storage[] = [];
const DIRECTORIES: string[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
  for (const storage of DATABASES.splice(0)) {
    storage.close();
  }
  for (const directory of DIRECTORIES.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

/** Opens the database file the way the server does. */
function storageAt(path: string): Storage {
  const clock = createFakeClock();
  const storage = openStorage({
    databasePath: path,
    wallClock: createFakeWallClock(clock, Date.parse(TEST_START_ISO)),
    logger: createRecordingLogger(),
  });
  DATABASES.push(storage);
  return storage;
}

/**
 * Entries an older log can hold and the schemas of this version refuse, with whether the
 * join still succeeds: the join reads only the newest entries of the types it rebuilds the session
 * from, so only a stale entry of such a type refuses it.
 */
const STALE_ROWS = [
  ["a removed entry type", "pauseScenario", "{}", true],
  [
    "a checklist entry of another shape",
    "selectChecklist",
    '{"checklistId":"scenario:als-adult:v1","x":1}',
    false,
  ],
  [
    "a checklist that no scenario provides",
    "selectChecklist",
    '{"checklistId":"als-adult"}',
    false,
  ],
  [
    "a removed vital sign",
    "setVitals",
    '{"vitals":{"ip1":{"systolic":120,"diastolic":80}},"transitionMs":0}',
    true,
  ],
  [
    "a change of the removed monitor model",
    "monitorModelChanged",
    '{"deviceId":"monitor-c3"}',
    true,
  ],
  [
    "a scenario with a title in one language",
    "scenarioSelected",
    '{"scenarioId":"als-adult","checklistId":"scenario:als-adult:v1","title":"KPR","scenarioMs":0}',
    false,
  ],
  [
    "a transition with a reason in one language",
    "scenarioTransitionProposed",
    '{"transitionIndex":0,"source":"time","reason":"2 min","mode":"auto","scenarioMs":1}',
    true,
  ],
] as const;

describe("a stale record in the event log", () => {
  it.each(STALE_ROWS)(
    "%s is refused cleanly where it is read and the server keeps working",
    async (_label, type, payload, joins) => {
      const directory = mkdtempSync(join(tmpdir(), "openresus-stale-"));
      DIRECTORIES.push(directory);
      const path = join(directory, "openresus.sqlite");
      const first = await startGatewayServer({ storage: storageAt(path) });
      const session = await first.createSession();
      await first.close();
      for (const storage of DATABASES.splice(0)) {
        storage.close();
      }
      const raw = openDatabase(path);
      raw
        .prepare(
          "INSERT INTO event_log (session_id, seq, session_time_ms, source, type, payload) VALUES (?, 90, 0, 'instructor', ?, ?)",
        )
        .run(session.sessionId, type, payload);
      raw.close();

      const harness = await startGatewayServer({ storage: storageAt(path) });
      OPEN.push(harness);
      const client = await harness.connect();

      expect(await client.request("time:sync", { clientSentAt: 0 })).toBeDefined();
      const joined = await client.request("session:join", instructorJoin(session));
      if (joins) {
        expect(joined).toMatchObject({ ok: true });
      } else {
        expect(joined).toMatchObject({ ok: false, error: "internal" });
        expect(loggedAt(harness, ERROR_LEVEL).map((line) => line.msg)).toContain("joining failed");
      }
      const history = await harness.app.inject({
        method: "GET",
        url: `/api/sessions/${session.sessionId}/events`,
        headers: { authorization: `Bearer ${session.instructorToken}` },
      });
      expect(history.statusCode).toBe(500);
      expect(JSON.parse(history.body)).toMatchObject({ error: "internal" });

      const health = await harness.app.inject({ method: "GET", url: "/api/health" });
      expect(health.statusCode).toBe(200);
      expect(await client.request("time:sync", { clientSentAt: 0 })).toBeDefined();
      expect(client.socket.connected).toBe(true);
    },
  );
});
