import { afterEach, describe, expect, it } from "vitest";

import { PatientSnapshotSchema, ScenarioProgressSchema } from "@openresus/protocol";
import type { CreateSessionResponse, ScenarioProgress } from "@openresus/protocol";

import { TEST_START_ISO } from "../../storage/fixtures.test-support.js";
import { startGatewayServer } from "../fixtures.test-support.js";
import { send } from "../run-record-fixtures.test-support.js";
import { progressKey } from "./progress-key.js";
import { advance, lastProgress, scenarioRoom, shock } from "./scenario-room.test-support.js";

import type { Storage } from "../../storage/index.js";
import type { GatewayHarness } from "../fixtures.test-support.js";

const CREATED_AT_MS = Date.parse(TEST_START_ISO);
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

interface Restarted {
  /** The view the instructor had when the first server stopped. */
  readonly before: ScenarioProgress;
  readonly after: GatewayHarness;
  readonly session: CreateSessionResponse;
}

/**
 * A session with `als-adult` that runs for 33 s and has a pending transition 2 s old; the server
 * stops and a new one starts on the same database at the session time the first one stopped at.
 */
async function restartedMidTransition(): Promise<Restarted> {
  const room = await scenarioRoom(OPEN);
  await send(room, { type: "selectScenario", scenarioId: "als-adult" });
  advance(room, 1000);
  await send(room, { type: "startRun" });
  advance(room, 30_000);
  await shock(room, 150);
  advance(room, 2000);
  const sessionTimeMs = 33_000;
  const before = await lastProgress(room);
  await room.harness.app.close();
  DATABASES.push(room.harness.storage);
  const after = await startGatewayServer({
    storage: room.harness.storage,
    wallClockStartMs: CREATED_AT_MS + sessionTimeMs,
  });
  OPEN.push(after);
  return { before, after, session: room.session };
}

describe("restart and late join", () => {
  it("a restart replays the run record to the same state: phase, pending transition and its remaining hold", async () => {
    const { before, after, session } = await restartedMidTransition();

    const instructor = await after.joinInstructor(session);
    await instructor.roundTrip();

    const joined = ScenarioProgressSchema.parse(instructor.payloads("scenario:progress")[0]);
    expect(progressKey(joined)).toBe(progressKey(before));
    expect(joined.pending?.remainingMs).toBe(3000);
    expect(joined.status).toBe("running");
  });

  it("after the restart the pending transition fires when its hold is over and the patient has the phase's rhythm", async () => {
    const { after, session } = await restartedMidTransition();
    const instructor = await after.joinInstructor(session);
    after.clock.advanceBy(2500);
    await instructor.roundTrip();
    expect(instructor.payloads("scenario:progress").length).toBe(1);

    after.clock.advanceBy(1500);
    await instructor.roundTrip();

    const last = ScenarioProgressSchema.parse(instructor.payloads("scenario:progress").at(-1));
    expect(last.current.id).toBe("vf-second-cycle");
    const entered = after.storage.eventLog
      .listBySession(session.sessionId, { limit: 500 })
      .filter((entry) => entry.type === "scenarioPhaseEntered");
    expect(entered).toHaveLength(2);
  });

  it("a joining instructor receives scenario:progress after session:state, a device only the summary", async () => {
    const room = await scenarioRoom(OPEN);
    await send(room, { type: "selectScenario", scenarioId: "tachycardia-pulse" });
    const late = await room.harness.joinInstructor(room.session);
    await late.roundTrip();

    const events = late.payloads("session:state").length;
    expect(events).toBeGreaterThanOrEqual(1);
    expect(ScenarioProgressSchema.parse(late.payloads("scenario:progress")[0])).toMatchObject({
      scenarioId: "tachycardia-pulse",
      status: "selected",
    });
    const device = await room.harness.joinDevice(room.session);
    await device.roundTrip();
    expect(device.payloads("scenario:progress")).toEqual([]);
  });

  it("a dropped scenario is not rebuilt after a restart", async () => {
    const room = await scenarioRoom(OPEN);
    await send(room, { type: "selectScenario", scenarioId: "als-adult" });
    await send(room, { type: "selectScenario", scenarioId: null });
    await room.harness.app.close();
    DATABASES.push(room.harness.storage);
    const after = await startGatewayServer({ storage: room.harness.storage });
    OPEN.push(after);

    const instructor = await after.joinInstructor(room.session);
    await instructor.roundTrip();

    expect(instructor.payloads("scenario:progress")).toEqual([]);
  });

  it("the patient of a restarted session takes the rhythm of the current phase again", async () => {
    const { after, session } = await restartedMidTransition();
    const instructor = await after.joinInstructor(session);
    after.clock.advanceBy(500);
    await instructor.roundTrip();

    const snapshot = PatientSnapshotSchema.parse(instructor.payloads("patient:snapshot").at(-1));
    expect(snapshot.rhythm.id).toBe("vf-coarse");
  });
});
