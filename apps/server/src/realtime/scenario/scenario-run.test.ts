import { afterEach, describe, expect, it } from "vitest";

import { send } from "../run-record-fixtures.test-support.js";
import {
  advance,
  lastProgress,
  lastSnapshot,
  lastState,
  logOfTypes,
  scenarioRoom,
  shock,
} from "./scenario-room.test-support.js";

import type { GatewayHarness } from "../fixtures.test-support.js";
import type { ScenarioRoom } from "./scenario-room.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

/** A running `als-adult` in its first phase, 5 s after the start. */
async function runningAls(): Promise<ScenarioRoom> {
  const room = await scenarioRoom(OPEN);
  await send(room, { type: "selectScenario", scenarioId: "als-adult" });
  advance(room, 1000);
  await send(room, { type: "startRun" });
  advance(room, 5000);
  return room;
}

async function phaseOf(room: ScenarioRoom): Promise<string> {
  return (await lastProgress(room)).current.id;
}

describe("the scenario follows the run", () => {
  it("a 150 J shock in phase 1 makes a pending transition that fires after 5 s of simulation time", async () => {
    const room = await runningAls();

    expect(await shock(room, 150)).toEqual({ ok: true });

    const view = await lastProgress(room);
    expect(view.pending).toMatchObject({ transitionIndex: 0, toTitle: "VF – cycle 2" });
    expect(view.pending?.reason).toContain("150");
    expect(logOfTypes(room, "scenarioTransitionProposed")).toMatchObject([
      {
        source: "server",
        payload: {
          transitionIndex: 0,
          source: "monitor",
          mode: "auto",
          toTitle: { en: "VF – cycle 2", cs: "VF – 2. cyklus" },
        },
      },
    ]);
    advance(room, 4500);
    expect(await phaseOf(room)).toBe("vf-first-cycle");
    advance(room, 1000);
    expect(await phaseOf(room)).toBe("vf-second-cycle");
    expect(logOfTypes(room, "scenarioPhaseEntered").at(-1)).toMatchObject({
      payload: {
        fromPhaseId: "vf-first-cycle",
        toPhaseId: "vf-second-cycle",
        cause: "auto",
        toTitle: { en: "VF – cycle 2", cs: "VF – 2. cyklus" },
      },
    });
    expect((await lastState(room)).scenario).toMatchObject({
      phaseId: "vf-second-cycle",
      phaseIndex: 1,
    });
  });

  it("the engine's own entries are not given back to it: a phase entry is logged once and the effects have the source server", async () => {
    const room = await runningAls();
    await shock(room, 150);
    advance(room, 6000);

    expect(logOfTypes(room, "scenarioPhaseEntered")).toHaveLength(2);
    expect(logOfTypes(room, "scenarioTransitionProposed")).toHaveLength(1);
    expect(logOfTypes(room, "setRhythm").map((entry) => entry.source)).toEqual([
      "server",
      "server",
      "server",
    ]);
    expect(logOfTypes(room, "scenarioPatientOverridden")).toEqual([]);
  });

  it("the time transition fires from the ticks of the clock alone, without a device action", async () => {
    const room = await runningAls();

    room.harness.clock.advanceBy(300_000);

    expect(await phaseOf(room)).toBe("asystole");
    expect((await lastSnapshot(room)).rhythm.id).toBe("asystole");
    expect(logOfTypes(room, "scenarioEnded")).toMatchObject([{ payload: { cause: "finished" } }]);
  });

  it("a mark of the instructor reaches the engine with the fresh evaluation of the compiled checklist", async () => {
    const room = await runningAls();
    await send(room, { type: "fireTransition", transitionIndex: 2 });
    advance(room, 250);
    expect(await phaseOf(room)).toBe("rosc");

    for (const task of ["confirm-rosc", "abcde", "raise-pressure"]) {
      expect(await send(room, { type: "markCriterion", criterionId: task, mark: "met" })).toEqual({
        ok: true,
      });
    }
    expect((await lastProgress(room)).pending).toMatchObject({ toTitle: "After ROSC" });
    advance(room, 7000);

    expect(await phaseOf(room)).toBe("post-rosc");
    expect((await lastProgress(room)).summary.met).toBeGreaterThanOrEqual(3);
  });

  it("the third shock opens the phase of the drugs and the fourth leads to ROSC, as the journey of the card plays", async () => {
    const room = await runningAls();
    await shock(room, 150);
    advance(room, 5500);
    await shock(room, 200);
    advance(room, 5500);
    expect(await phaseOf(room)).toBe("vf-after-second-shock");
    await shock(room, 200);
    advance(room, 5500);
    expect(await phaseOf(room)).toBe("vf-after-third-shock");
    for (const task of ["adrenaline", "amiodarone"]) {
      await send(room, { type: "markCriterion", criterionId: task, mark: "met" });
    }

    await shock(room, 200);
    advance(room, 5500);

    expect(await phaseOf(room)).toBe("rosc");
    expect((await lastSnapshot(room)).rhythm.id).toBe("sinus");
  });
});

describe("the commands of the instructor", () => {
  it("rejectTransition drops a pending transition and suppresses it until the phase changes", async () => {
    const room = await runningAls();
    await shock(room, 150);

    expect(await send(room, { type: "rejectTransition" })).toEqual({ ok: true });

    advance(room, 10_000);
    expect(await phaseOf(room)).toBe("vf-first-cycle");
    const view = await lastProgress(room);
    expect(view.pending).toBeNull();
    expect(view.current.transitions.at(0)).toMatchObject({ suppressed: true });
    expect(logOfTypes(room, "scenarioTransitionDismissed")).toMatchObject([
      {
        payload: {
          transitionIndex: 0,
          cause: "cancelled",
          toTitle: { en: "VF – cycle 2", cs: "VF – 2. cyklus" },
        },
      },
    ]);
    await shock(room, 150);
    advance(room, 10_000);
    expect(await phaseOf(room)).toBe("vf-first-cycle");
  });

  it("rejectTransition and confirmTransition without anything to decide are refused with notPending", async () => {
    const room = await runningAls();

    expect(await send(room, { type: "rejectTransition" })).toEqual({
      ok: false,
      error: "conflict",
      message: "notPending",
    });
    expect(await send(room, { type: "confirmTransition" })).toMatchObject({
      message: "notPending",
    });
  });

  it("fireTransition replaces a pending transition and enters the target at once", async () => {
    const room = await runningAls();
    await shock(room, 150);

    expect(await send(room, { type: "fireTransition", transitionIndex: 2 })).toEqual({ ok: true });

    expect(await phaseOf(room)).toBe("rosc");
    expect(logOfTypes(room, "scenarioTransitionDismissed")).toMatchObject([
      { payload: { transitionIndex: 0, cause: "replaced" } },
    ]);
    expect(logOfTypes(room, "scenarioPhaseEntered").at(-1)).toMatchObject({
      payload: { cause: "forced", toPhaseId: "rosc" },
    });
    expect((await lastSnapshot(room)).rhythm.id).toBe("sinus");
    expect(await send(room, { type: "fireTransition", transitionIndex: 5 })).toEqual({
      ok: false,
      error: "notFound",
      message: "unknownTransition",
    });
  });

  it("goToPhase backwards enters the phase again and applies its patient again", async () => {
    const room = await runningAls();
    await send(room, { type: "fireTransition", transitionIndex: 2 });
    expect((await lastSnapshot(room)).rhythm.id).toBe("sinus");

    expect(await send(room, { type: "goToPhase", phaseId: "vf-first-cycle" })).toEqual({
      ok: true,
    });

    expect(await phaseOf(room)).toBe("vf-first-cycle");
    expect((await lastSnapshot(room)).rhythm.id).toBe("vf-coarse");
    expect(logOfTypes(room, "scenarioPhaseEntered").at(-1)).toMatchObject({
      payload: { fromPhaseId: "rosc", toPhaseId: "vf-first-cycle", cause: "jump" },
    });
    expect(await send(room, { type: "goToPhase", phaseId: "no-such-phase" })).toEqual({
      ok: false,
      error: "notFound",
      message: "unknownPhase",
    });
  });

  it("setTransitionMode ask turns a pending transition into a proposal that waits for the instructor", async () => {
    const room = await runningAls();
    await shock(room, 150);

    expect(await send(room, { type: "setTransitionMode", mode: "ask" })).toEqual({ ok: true });

    advance(room, 20_000);
    expect(await phaseOf(room)).toBe("vf-first-cycle");
    const view = await lastProgress(room);
    expect(view.mode).toBe("ask");
    expect(view.proposal).toMatchObject({ transitionIndex: 0 });
    expect((await lastState(room)).scenario?.mode).toBe("ask");
    expect(await send(room, { type: "confirmTransition" })).toEqual({ ok: true });
    expect(await phaseOf(room)).toBe("vf-second-cycle");
  });

  it("setTransitionMode is also accepted in the preparation", async () => {
    const room = await scenarioRoom(OPEN);
    await send(room, { type: "selectScenario", scenarioId: "als-adult" });

    expect(await send(room, { type: "setTransitionMode", mode: "ask" })).toEqual({ ok: true });

    expect((await lastProgress(room)).mode).toBe("ask");
    expect(logOfTypes(room, "scenarioModeChanged")).toMatchObject([{ payload: { mode: "ask" } }]);
  });

  it("goToPhase and fireTransition before the start are refused with wrongPhase", async () => {
    const room = await scenarioRoom(OPEN);
    await send(room, { type: "selectScenario", scenarioId: "als-adult" });

    expect(await send(room, { type: "goToPhase", phaseId: "rosc" })).toMatchObject({
      message: "wrongPhase",
    });
    expect(await send(room, { type: "fireTransition", transitionIndex: 0 })).toMatchObject({
      message: "wrongPhase",
    });
  });

  it("setRhythm of the instructor is applied and marks the patient overridden; setPatientFromPhase clears it", async () => {
    const room = await runningAls();

    expect(await send(room, { type: "setRhythm", rhythmId: "sinus" })).toEqual({ ok: true });

    expect((await lastSnapshot(room)).rhythm.id).toBe("vf-coarse");
    advance(room, 500);
    expect((await lastSnapshot(room)).rhythm.id).toBe("sinus");
    expect((await lastState(room)).scenario?.overridden).toBe(true);
    expect((await lastProgress(room)).overridden).toBe(true);
    expect(logOfTypes(room, "scenarioPatientOverridden")).toMatchObject([
      { source: "server", payload: { command: "setRhythm" } },
    ]);
    expect(await phaseOf(room)).toBe("vf-first-cycle");

    expect(await send(room, { type: "setPatientFromPhase" })).toEqual({ ok: true });

    expect((await lastState(room)).scenario?.overridden).toBe(false);
    expect(logOfTypes(room, "scenarioPatientReapplied")).toHaveLength(1);
    advance(room, 500);
    expect((await lastSnapshot(room)).rhythm.id).toBe("vf-coarse");
  });

  it("setHemodynamics and applyPreset of the instructor count as manual changes too", async () => {
    const room = await runningAls();
    await send(room, { type: "fireTransition", transitionIndex: 2 });

    expect(await send(room, { type: "setHemodynamics", value: "stable", transitionMs: 0 })).toEqual(
      { ok: true },
    );

    expect(logOfTypes(room, "scenarioPatientOverridden")).toMatchObject([
      { payload: { command: "setHemodynamics" } },
    ]);
  });

  it("endScenario ends the scenario with the cause stopped; the run goes on and a second end is refused", async () => {
    const room = await runningAls();

    expect(await send(room, { type: "endScenario" })).toEqual({ ok: true });

    expect(logOfTypes(room, "scenarioEnded")).toMatchObject([{ payload: { cause: "stopped" } }]);
    expect((await lastState(room)).scenario?.ended).toBe(true);
    expect((await lastState(room)).run.phase).toBe("running");
    expect(await send(room, { type: "endScenario" })).toEqual({
      ok: false,
      error: "conflict",
      message: "scenarioEnded",
    });
    expect(await send(room, { type: "setTransitionMode", mode: "ask" })).toMatchObject({
      message: "scenarioEnded",
    });
  });
});

describe("pause and the end of the run", () => {
  it("a pause stops the countdown, a shock during the pause still reaches the engine and its hold counts from the resume", async () => {
    const room = await runningAls();
    await send(room, { type: "pauseRun" });
    advance(room, 30_000);

    await shock(room, 150);

    expect((await lastProgress(room)).pending).not.toBeNull();
    advance(room, 20_000);
    expect(await phaseOf(room)).toBe("vf-first-cycle");
    await send(room, { type: "resumeRun" });
    advance(room, 4000);
    expect(await phaseOf(room)).toBe("vf-first-cycle");
    advance(room, 1500);
    expect(await phaseOf(room)).toBe("vf-second-cycle");
  });

  it("a pause does not move the time transition", async () => {
    const room = await runningAls();
    advance(room, 200_000);
    await send(room, { type: "pauseRun" });
    advance(room, 600_000);

    expect(await phaseOf(room)).toBe("vf-first-cycle");
    expect((await lastProgress(room)).current.transitions.at(1)?.countdownMs).toBeGreaterThan(
      90_000,
    );
    await send(room, { type: "resumeRun" });
    advance(room, 80_000);
    expect(await phaseOf(room)).toBe("vf-first-cycle");
  });

  it("endRun ends a running scenario with the cause stopped", async () => {
    const room = await runningAls();

    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });

    expect(logOfTypes(room, "scenarioEnded")).toMatchObject([{ payload: { cause: "stopped" } }]);
    expect((await lastProgress(room)).status).toBe("ended");
  });

  it("endRun writes no second scenarioEnded when the scenario has ended", async () => {
    const room = await runningAls();
    await send(room, { type: "endScenario" });

    await send(room, { type: "endRun" });

    expect(logOfTypes(room, "scenarioEnded")).toHaveLength(1);
  });
});
