import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it } from "vitest";

import {
  ChecklistIdSchema,
  EventLogEntrySchema,
  PatientSnapshotSchema,
  ScenarioIdSchema,
  ScenarioProgressSchema,
  SessionPublicInfoSchema,
  SessionTimeMsSchema,
} from "@openresus/protocol";
import type { ScenarioProgress } from "@openresus/protocol";

import {
  changedSource,
  importFile,
  phasesOf,
  postImport,
} from "../../http/scenario-import.test-support.js";
import {
  ERROR_LEVEL,
  FIRST_CLIENT_ID,
  loggedAt,
  startGatewayServer,
} from "../fixtures.test-support.js";
import { lastState, send, storedOfTypes } from "../run-record-fixtures.test-support.js";

import type { Storage } from "../../storage/index.js";
import type { GatewayHarness, TestClient } from "../fixtures.test-support.js";
import type { RecordRoom } from "../run-record-fixtures.test-support.js";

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

function exampleSource(name: string): string {
  return readFileSync(
    new URL(`../../../../../docs/scenarios/examples/${name}`, import.meta.url),
    "utf8",
  );
}

const MINIMAL = exampleSource("import-minimal.yaml");
const PRESETS = exampleSource("import-presets.yaml");

/** The minimal file with a task that waits for a shock: only a monitor with therapy can run it. */
const WITH_SHOCK = changedSource(MINIMAL, (file) => {
  const [phase] = phasesOf(file);
  return {
    ...file,
    phases: [
      {
        ...phase,
        tasks: [
          {
            id: "first-shock",
            label: { cs: "Výboj" },
            auto: { type: "defibrillate", minEnergyJ: 150 },
          },
        ],
      },
    ],
  };
});

async function roomOf(models: readonly ("monitor-l15" | "monitor-b8")[]): Promise<RecordRoom> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession(models);
  const instructor = await harness.joinInstructor(session);
  return { harness, session, instructor };
}

function progressOf(client: TestClient): readonly ScenarioProgress[] {
  return client
    .payloads("scenario:progress")
    .map((payload) => ScenarioProgressSchema.parse(payload));
}

async function scenarioIdOf(
  room: RecordRoom,
  source: string,
  fileName = "a.yaml",
): Promise<string> {
  const answer = await importFile(room.harness, room.session, source, fileName);
  if (answer.status !== "imported") {
    throw new Error(`the file was not imported: ${JSON.stringify(answer)}`);
  }
  return answer.scenarioId;
}

function phaseIdOf(client: TestClient): string | undefined {
  return progressOf(client).at(-1)?.current.id;
}

describe("SI-08 an import selects the scenario like a tap on the list", () => {
  it("SI-08 the instructor gets event:logged for the three entries, scenario:progress and session:state; the patient takes the first phase", async () => {
    const room = await roomOf(["monitor-l15"]);
    const before = room.instructor.payloads("event:logged").length;

    const scenarioId = await scenarioIdOf(room, PRESETS, "moje.yaml");
    await room.instructor.roundTrip();

    const logged = room.instructor
      .payloads("event:logged")
      .slice(before)
      .map((payload) => EventLogEntrySchema.parse(payload));
    expect(logged.map((entry) => entry.type)).toEqual(
      expect.arrayContaining(["scenarioImported", "scenarioSelected", "selectChecklist"]),
    );
    const types = logged.map((entry) => entry.type);
    expect(types.indexOf("scenarioImported")).toBeLessThan(types.indexOf("scenarioSelected"));
    expect(types.indexOf("scenarioSelected")).toBeLessThan(types.indexOf("selectChecklist"));
    expect(progressOf(room.instructor).at(-1)).toMatchObject({
      scenarioId,
      status: "selected",
      current: { id: "stable" },
    });
    expect(lastState(room.instructor).scenario).toMatchObject({ scenarioId, phaseId: "stable" });
    expect(lastState(room.instructor).checklistId).toBe(`scenario:${scenarioId}:v1`);
    const snapshot = PatientSnapshotSchema.parse(
      room.instructor.payloads("patient:snapshot").at(-1),
    );
    expect(snapshot.rhythm.id).toBe("sinus");
  });

  it("SI-08 importing another file replaces the selection; both imports stay in the record", async () => {
    const room = await roomOf(["monitor-l15"]);

    const first = await scenarioIdOf(room, MINIMAL);
    const second = await scenarioIdOf(room, PRESETS);
    await room.instructor.roundTrip();

    expect(second).not.toBe(first);
    expect(progressOf(room.instructor).at(-1)?.scenarioId).toBe(second);
    expect(storedOfTypes(room, ["scenarioImported"])).toHaveLength(2);
  });
});

describe("SI-07 refusals of a file that can be imported", () => {
  it("SI-07 after the run has started the import is 409 conflict wrongPhase and stores nothing", async () => {
    const room = await roomOf(["monitor-l15"]);
    await send(room, { type: "startRun" });
    const logged = room.harness.storage.eventLog.latestSeq(room.session.sessionId);

    const response = await postImport(room.harness, room.session, {
      fileName: "a",
      source: MINIMAL,
    });

    expect(response.statusCode).toBe(409);
    expect(JSON.parse(response.body)).toEqual({ error: "conflict", message: "wrongPhase" });
    expect(room.harness.storage.eventLog.latestSeq(room.session.sessionId)).toBe(logged);
    expect(room.harness.storage.sessions.findById(room.session.sessionId)?.scenarioId).toBeNull();
  });

  it("SI-07 a file with problems is still answered with its problems when the run has started: the parse comes first", async () => {
    const room = await roomOf(["monitor-l15"]);
    await send(room, { type: "startRun" });

    const answer = await importFile(room.harness, room.session, "a: [1,\n");

    expect(answer.status).toBe("invalid");
  });

  it("SI-07 a file that no connected monitor can run is 409 conflict unsupportedMonitor; nothing is stored and the selection stays", async () => {
    const room = await roomOf(["monitor-l15", "monitor-b8"]);
    await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8");
    await send(room, { type: "selectScenario", scenarioId: "stroke" });
    const logged = room.harness.storage.eventLog.latestSeq(room.session.sessionId);

    const response = await postImport(room.harness, room.session, {
      fileName: "a.yaml",
      source: WITH_SHOCK,
    });

    expect(response.statusCode).toBe(409);
    expect(JSON.parse(response.body)).toEqual({ error: "conflict", message: "unsupportedMonitor" });
    expect(room.harness.storage.eventLog.latestSeq(room.session.sessionId)).toBe(logged);
    expect(room.harness.storage.sessions.findById(room.session.sessionId)?.scenarioId).toBe(
      "stroke",
    );
  });

  it("SI-07 the phase is checked before the monitors", async () => {
    const room = await roomOf(["monitor-l15", "monitor-b8"]);
    await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8");
    await send(room, { type: "startRun" });

    const response = await postImport(room.harness, room.session, {
      fileName: "a.yaml",
      source: WITH_SHOCK,
    });

    expect(JSON.parse(response.body)).toEqual({ error: "conflict", message: "wrongPhase" });
  });

  it("SI-07 a monitor with therapy accepts the file, and so does a session without a connected monitor", async () => {
    const withMonitor = await roomOf(["monitor-l15", "monitor-b8"]);
    await withMonitor.harness.joinDevice(withMonitor.session, FIRST_CLIENT_ID, "monitor-l15");
    const alone = await roomOf(["monitor-l15", "monitor-b8"]);

    expect((await importFile(withMonitor.harness, withMonitor.session, WITH_SHOCK)).status).toBe(
      "imported",
    );
    expect((await importFile(alone.harness, alone.session, WITH_SHOCK)).status).toBe("imported");
  });
});

describe("SI-09 selectScenario finds an imported scenario by its id", () => {
  it("SI-09 the id of an import is selected again after another scenario, and a built-in one after it", async () => {
    const room = await roomOf(["monitor-l15"]);
    const scenarioId = await scenarioIdOf(room, MINIMAL);

    expect(await send(room, { type: "selectScenario", scenarioId: "stroke" })).toEqual({
      ok: true,
    });
    expect(await send(room, { type: "selectScenario", scenarioId })).toEqual({ ok: true });
    await room.instructor.roundTrip();

    expect(progressOf(room.instructor).at(-1)).toMatchObject({ scenarioId, status: "selected" });
    expect(room.harness.storage.sessions.findById(room.session.sessionId)?.scenarioId).toBe(
      scenarioId,
    );
    expect(await send(room, { type: "selectScenario", scenarioId: null })).toEqual({ ok: true });
    expect(await send(room, { type: "selectScenario", scenarioId: "stroke" })).toEqual({
      ok: true,
    });
  });

  it("SI-09 an id the session never imported is notFound, also when another session imported it", async () => {
    const room = await roomOf(["monitor-l15"]);
    const other = await roomOf(["monitor-l15"]);
    const scenarioId = await scenarioIdOf(other, MINIMAL);

    expect(await send(room, { type: "selectScenario", scenarioId })).toEqual({
      ok: false,
      error: "notFound",
      message: "Unknown scenario",
    });
    expect(
      await send(room, { type: "selectScenario", scenarioId: "import-00000000" }),
    ).toMatchObject({
      ok: false,
      error: "notFound",
    });
  });

  it("SI-09 selectScenario of an imported id is refused for an unsupported monitor, like a built-in one", async () => {
    const room = await roomOf(["monitor-l15", "monitor-b8"]);
    const scenarioId = await scenarioIdOf(room, WITH_SHOCK);
    expect(await send(room, { type: "selectScenario", scenarioId: "stroke" })).toEqual({
      ok: true,
    });
    await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8");

    expect(await send(room, { type: "selectScenario", scenarioId })).toEqual({
      ok: false,
      error: "conflict",
      message: "unsupportedMonitor",
    });
  });

  it("SI-09 the run starts, the phases run and the instructor moves the patient from preset to preset", async () => {
    const room = await roomOf(["monitor-l15"]);
    await scenarioIdOf(room, PRESETS);
    expect(await send(room, { type: "startRun" })).toEqual({ ok: true });

    expect(await send(room, { type: "fireTransition", transitionIndex: 0 })).toEqual({ ok: true });
    await room.instructor.roundTrip();
    expect(phaseIdOf(room.instructor)).toBe("tachycardia");
    expect(await send(room, { type: "fireTransition", transitionIndex: 0 })).toEqual({ ok: true });
    expect(await send(room, { type: "fireTransition", transitionIndex: 0 })).toEqual({ ok: true });
    await room.instructor.roundTrip();

    const view = progressOf(room.instructor).at(-1);
    expect(view?.current.id).toBe("end");
    expect(view?.status).toBe("ended");
    expect(
      storedOfTypes(room, ["scenarioPhaseEntered"]).map((entry) =>
        entry.type === "scenarioPhaseEntered" ? entry.payload.toPhaseId : "",
      ),
    ).toEqual(["stable", "tachycardia", "asystole", "end"]);
  });
});

describe("SI-09 the locked devices and the join rule", () => {
  it("SI-09 the public info locks the models that cannot run the imported scenario and a late MonitorB8 is refused (MP-06, MP-07)", async () => {
    const room = await roomOf(["monitor-l15", "monitor-b8"]);
    await scenarioIdOf(room, WITH_SHOCK);

    const response = await room.harness.app.inject({
      method: "GET",
      url: `/api/sessions/${room.session.sessionCode}/public`,
    });

    expect(SessionPublicInfoSchema.parse(JSON.parse(response.body)).lockedDevices).toEqual([
      expect.objectContaining({ deviceId: "monitor-b8" }),
    ]);
    await expect(
      room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8"),
    ).rejects.toThrow("scenarioNeedsMonitor");
    await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-l15");
  });

  it("SI-09 a scenario without therapy locks nothing and a MonitorB8 may join", async () => {
    const room = await roomOf(["monitor-l15", "monitor-b8"]);
    await scenarioIdOf(room, MINIMAL);

    const response = await room.harness.app.inject({
      method: "GET",
      url: `/api/sessions/${room.session.sessionCode}/public`,
    });

    expect(SessionPublicInfoSchema.parse(JSON.parse(response.body)).lockedDevices).toEqual([]);
    await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8");
  });
});

describe("SI-10 restart and late join", () => {
  interface Restarted {
    readonly room: RecordRoom;
    readonly after: GatewayHarness;
    readonly scenarioId: string;
  }

  async function restarted(): Promise<Restarted> {
    const room = await roomOf(["monitor-l15"]);
    const scenarioId = await scenarioIdOf(room, PRESETS);
    await send(room, { type: "startRun" });
    await send(room, { type: "fireTransition", transitionIndex: 0 });
    await room.harness.app.close();
    DATABASES.push(room.harness.storage);
    const after = await startGatewayServer({ storage: room.harness.storage });
    OPEN.push(after);
    return { room, after, scenarioId };
  }

  it("SI-10 a restarted server rebuilds the runtime of an imported scenario: the instructor that joins gets the same phase", async () => {
    const { room, after, scenarioId } = await restarted();

    const instructor = await after.joinInstructor(room.session);
    await instructor.roundTrip();

    expect(progressOf(instructor)).toHaveLength(1);
    expect(progressOf(instructor)[0]).toMatchObject({
      scenarioId,
      status: "running",
      current: { id: "tachycardia" },
    });
    expect(lastState(instructor).scenario).toMatchObject({ scenarioId, phaseId: "tachycardia" });
  });

  it("SI-10 the restarted scenario goes on: the next transition is entered and the record keeps one import", async () => {
    const { room, after } = await restarted();
    const instructor = await after.joinInstructor(room.session);
    await instructor.roundTrip();

    expect(
      await instructor.request("instructor:command", {
        type: "fireTransition",
        transitionIndex: 0,
      }),
    ).toEqual({ ok: true });
    await instructor.roundTrip();

    expect(phaseIdOf(instructor)).toBe("asystole");
    expect(after.storage.eventLog.scenarioImports(room.session.sessionId)).toHaveLength(1);
  });

  it("SI-10 an instructor that joins late gets scenario:progress, a device only the summary", async () => {
    const room = await roomOf(["monitor-l15"]);
    const scenarioId = await scenarioIdOf(room, PRESETS);

    const late = await room.harness.joinInstructor(room.session);
    await late.roundTrip();
    const device = await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-l15");
    await device.roundTrip();

    expect(progressOf(late)[0]).toMatchObject({ scenarioId, status: "selected" });
    expect(device.payloads("scenario:progress")).toEqual([]);
  });

  it("SI-10 a record whose import is not a scenario file any more is not played and the join still works", async () => {
    const room = await roomOf(["monitor-l15"]);
    const { eventLog, sessions } = room.harness.storage;
    const sessionId = room.session.sessionId;
    const scenarioId = ScenarioIdSchema.parse("import-deadbeef");
    const checklistId = ChecklistIdSchema.parse("scenario:import-deadbeef:v1");
    const origin = { sessionTimeMs: SessionTimeMsSchema.parse(1000) };
    eventLog.append(sessionId, {
      ...origin,
      source: "instructor",
      type: "scenarioImported",
      payload: {
        scenarioId,
        fileName: "damaged.yaml",
        sha256: "d".repeat(64),
        languages: ["cs"],
        warnings: [],
        definition: {},
      },
    });
    eventLog.append(sessionId, {
      ...origin,
      source: "server",
      type: "scenarioSelected",
      payload: { scenarioId, checklistId, scenarioMs: 0 },
    });
    eventLog.append(sessionId, {
      ...origin,
      source: "instructor",
      type: "selectChecklist",
      payload: { checklistId },
    });
    sessions.setScenario(sessionId, scenarioId);
    await room.harness.app.close();
    DATABASES.push(room.harness.storage);
    const after = await startGatewayServer({ storage: room.harness.storage });
    OPEN.push(after);

    const instructor = await after.joinInstructor(room.session);
    await instructor.roundTrip();

    expect(progressOf(instructor)).toEqual([]);
    expect(loggedAt(after, ERROR_LEVEL)).toHaveLength(1);
    await after.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-l15");
  });
});
