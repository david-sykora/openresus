import { afterEach, describe, expect, it } from "vitest";

import { send } from "../run-record-fixtures.test-support.js";
import {
  advance,
  lastProgress,
  lastSnapshot,
  lastState,
  logOfTypes,
  progressViews,
  scenarioRoom,
} from "./scenario-room.test-support.js";

import type { GatewayHarness } from "../fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const SELECT_ALS = { type: "selectScenario", scenarioId: "als-adult" };

describe("selectScenario", () => {
  it("in the preparation the patient takes the first phase at once and the state names the scenario", async () => {
    const room = await scenarioRoom(OPEN);
    advance(room, 2000);
    expect((await lastSnapshot(room)).rhythm.id).toBe("sinus");

    expect(await send(room, SELECT_ALS)).toEqual({ ok: true });

    expect((await lastSnapshot(room)).rhythm.id).toBe("vf-coarse");
    expect((await lastState(room)).scenario).toEqual({
      scenarioId: "als-adult",
      phaseId: "vf-first-cycle",
      phaseIndex: 0,
      phaseCount: 9,
      mode: "auto",
      ended: false,
      overridden: false,
    });
    expect((await lastState(room)).checklistId).toBe("scenario:als-adult:v2");
    expect((await lastState(room, true)).scenario?.scenarioId).toBe("als-adult");
  });

  it("sends the instructors the whole view with status selected, the devices only the summary", async () => {
    const room = await scenarioRoom(OPEN);

    await send(room, SELECT_ALS);

    const view = await lastProgress(room);
    expect(view).toMatchObject({
      scenarioId: "als-adult",
      title: "ALS adult",
      clockName: "since the collapse",
      status: "selected",
      scenarioMs: 0,
    });
    expect(view.current.id).toBe("vf-first-cycle");
    expect(view.phases).toHaveLength(9);
    await room.first.roundTrip();
    await room.second.roundTrip();
    expect(room.first.payloads("scenario:progress")).toEqual([]);
    expect(room.second.payloads("scenario:progress")).toEqual([]);
  });

  it("writes scenarioSelected and the selectChecklist entry with the compiled id, and the patient as server entries", async () => {
    const room = await scenarioRoom(OPEN);

    await send(room, SELECT_ALS);

    const [selected] = logOfTypes(room, "scenarioSelected");
    expect(selected).toMatchObject({
      source: "server",
      payload: {
        scenarioId: "als-adult",
        checklistId: "scenario:als-adult:v2",
        title: { en: "ALS adult", cs: "ALS dospělý" },
      },
    });
    const [checklist] = logOfTypes(room, "selectChecklist");
    expect(checklist).toMatchObject({
      source: "instructor",
      payload: { checklistId: "scenario:als-adult:v2" },
    });
    expect(logOfTypes(room, "setRhythm")).toMatchObject([
      { source: "server", payload: { rhythmId: "vf-coarse" } },
    ]);
    expect(room.harness.storage.sessions.findById(room.session.sessionId)?.scenarioId).toBe(
      "als-adult",
    );
  });

  it("refuses an unknown scenario with notFound and changes nothing", async () => {
    const room = await scenarioRoom(OPEN);

    expect(
      await send(room, { type: "selectScenario", scenarioId: "no-such-scenario" }),
    ).toMatchObject({
      ok: false,
      error: "notFound",
    });

    expect((await lastState(room)).scenario).toBeNull();
    expect(logOfTypes(room, "scenarioSelected")).toEqual([]);
  });

  it("refuses a selection after the run has started with wrongPhase", async () => {
    const room = await scenarioRoom(OPEN);
    await send(room, { type: "startRun" });

    expect(await send(room, SELECT_ALS)).toEqual({
      ok: false,
      error: "conflict",
      message: "wrongPhase",
    });
    expect(await send(room, { type: "selectScenario", scenarioId: null })).toMatchObject({
      ok: false,
      message: "wrongPhase",
    });
    expect((await lastState(room)).scenario).toBeNull();
  });

  it("selects another scenario in the preparation and the first one is forgotten", async () => {
    const room = await scenarioRoom(OPEN);
    await send(room, SELECT_ALS);

    expect(await send(room, { type: "selectScenario", scenarioId: "tachycardia-pulse" })).toEqual({
      ok: true,
    });

    expect((await lastState(room)).scenario?.scenarioId).toBe("tachycardia-pulse");
    expect((await lastState(room)).checklistId).toBe("scenario:tachycardia-pulse:v2");
    expect((await lastSnapshot(room)).rhythm.id).toBe("svt");
    expect((await lastProgress(room)).scenarioId).toBe("tachycardia-pulse");
  });

  it("selectScenario null drops the scenario, clears the checklist and keeps the patient; no scenarioEnded", async () => {
    const room = await scenarioRoom(OPEN);
    await send(room, SELECT_ALS);

    expect(await send(room, { type: "selectScenario", scenarioId: null })).toEqual({ ok: true });

    const state = await lastState(room);
    expect(state.scenario).toBeNull();
    expect(state.checklistId).toBeNull();
    expect((await lastSnapshot(room)).rhythm.id).toBe("vf-coarse");
    expect(logOfTypes(room, "scenarioEnded")).toEqual([]);
    expect(logOfTypes(room, "selectChecklist").at(-1)).toMatchObject({
      payload: { checklistId: null },
    });
    expect(room.harness.storage.sessions.findById(room.session.sessionId)?.scenarioId).toBeNull();
    expect(await send(room, { type: "selectScenario", scenarioId: null })).toEqual({ ok: true });
  });

  it("startRun with a selected scenario enters the first phase with the cause start and the clock at 0", async () => {
    const room = await scenarioRoom(OPEN);
    await send(room, SELECT_ALS);
    advance(room, 1000);

    expect(await send(room, { type: "startRun" })).toEqual({ ok: true });

    expect(logOfTypes(room, "scenarioPhaseEntered")).toMatchObject([
      {
        source: "server",
        payload: {
          fromPhaseId: null,
          toPhaseId: "vf-first-cycle",
          toTitle: { en: "VF – cycle 1", cs: "VF – 1. cyklus" },
          cause: "start",
          scenarioMs: 0,
        },
      },
    ]);
    const view = await lastProgress(room);
    expect(view.status).toBe("running");
    expect(view.scenarioMs).toBe(0);
    advance(room, 3000);
    expect((await lastProgress(room)).scenarioMs).toBeGreaterThanOrEqual(0);
    expect((await progressViews(room)).length).toBeGreaterThanOrEqual(2);
  });

  it("scenario commands without a scenario answer conflict noScenario", async () => {
    const room = await scenarioRoom(OPEN);

    for (const body of [
      { type: "confirmTransition" },
      { type: "rejectTransition" },
      { type: "fireTransition", transitionIndex: 0 },
      { type: "goToPhase", phaseId: "rosc" },
      { type: "endScenario" },
      { type: "setPatientFromPhase" },
      { type: "setTransitionMode", mode: "ask" },
    ]) {
      expect(await send(room, body)).toEqual({
        ok: false,
        error: "conflict",
        message: "noScenario",
      });
    }
  });
});
