import { afterEach, describe, expect, it } from "vitest";

import { BUILTIN_SCENARIOS } from "@openresus/scenario-engine";

import { ERROR_LEVEL, loggedAt } from "../fixtures.test-support.js";
import { send } from "../run-record-fixtures.test-support.js";
import {
  action,
  advance,
  beginScenario,
  lastProgress,
  logOfTypes,
  markMet,
  pathOf,
  rhythmNow,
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

/** The time a pending transition needs to fire: the hold of 5 s and up to one second of the tick. */
const HOLD_MS = 7000;

async function twelveLead(room: ScenarioRoom): Promise<void> {
  expect(
    await action(room, "twelveLeadAcquired", {
      reportId: "423e4567-e89b-42d3-a456-426614174003",
      windowStartMs: 0,
      ageYears: 50,
      ageDefaulted: true,
      sex: "male",
      sexDefaulted: true,
    }),
  ).toEqual({ ok: true });
}

async function expectEnded(
  room: ScenarioRoom,
  phaseId: string,
  path: readonly string[],
): Promise<void> {
  expect(pathOf(room)).toEqual(path);
  const view = await lastProgress(room);
  expect(view).toMatchObject({ status: "ended", current: { id: phaseId } });
  expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
  expect(logOfTypes(room, "scenarioEnded")).toHaveLength(1);
  expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
}

describe("the real runtime plays each built-in scenario", () => {
  it("als-adult: three shocks, drugs, the fourth shock, ROSC, the 12-lead and the handover", async () => {
    const room = await beginScenario(OPEN, "als-adult");
    expect(await rhythmNow(room)).toBe("vf-coarse");

    await shock(room, 150);
    advance(room, HOLD_MS);
    await shock(room, 200);
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("vf-coarse");
    await shock(room, 200);
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("vf-coarse");
    await markMet(room, "adrenaline", "amiodarone");
    await shock(room, 200);
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus");
    await markMet(room, "confirm-rosc", "abcde", "raise-pressure");
    advance(room, HOLD_MS);
    await markMet(room, "spo2-target", "notify-receiving");
    await twelveLead(room);
    advance(room, HOLD_MS);

    await expectEnded(room, "handover", [
      "vf-first-cycle",
      "vf-second-cycle",
      "vf-after-second-shock",
      "vf-after-third-shock",
      "rosc",
      "post-rosc",
      "handover",
    ]);
  });

  it("als-child: three shocks of 4 J/kg, drugs by weight, the fourth shock and the handover", async () => {
    const room = await beginScenario(OPEN, "als-child");
    expect(await rhythmNow(room)).toBe("vf-coarse");

    await shock(room, 100);
    advance(room, HOLD_MS);
    await shock(room, 100);
    advance(room, HOLD_MS);
    await shock(room, 100);
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("vf-coarse");
    await markMet(room, "adrenaline", "amiodarone");
    await shock(room, 100);
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    await markMet(room, "confirm-rosc", "abcde", "oxygen-target");
    advance(room, HOLD_MS);
    await markMet(room, "glucose", "notify-receiving");
    await twelveLead(room);
    advance(room, HOLD_MS);

    await expectEnded(room, "handover", [
      "vf-first-cycle",
      "vf-second-cycle",
      "vf-after-second-shock",
      "vf-after-third-shock",
      "rosc",
      "post-rosc",
      "handover",
    ]);
  });

  it("OQ-384 als-child: a shock below 4 J/kg (50 J of 80 J) moves nothing", async () => {
    const room = await beginScenario(OPEN, "als-child");

    await shock(room, 50);
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["vf-first-cycle"]);
    expect((await lastProgress(room)).pending).toBeNull();
  });

  it("tachycardia-pulse: Sync on, two synchronised shocks, the 12-lead and the handover", async () => {
    const room = await beginScenario(OPEN, "tachycardia-pulse");
    expect(await rhythmNow(room)).toBe("svt");

    await action(room, "syncChanged", { on: true });
    await shock(room, 100, true);
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "persistent-tachycardia" } });
    await shock(room, 150, true);
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus");
    await twelveLead(room);
    await markMet(room, "reassess-stable", "cause-search");
    advance(room, HOLD_MS);

    await expectEnded(room, "handover", [
      "unstable-tachycardia",
      "persistent-tachycardia",
      "sinus-rhythm",
      "handover",
    ]);
  });

  it("tachycardia-pulse: an unsynchronised shock is the trap; Cancel keeps the phase, the team can still synchronise", async () => {
    const room = await beginScenario(OPEN, "tachycardia-pulse");

    await shock(room, 200, false);
    expect((await lastProgress(room)).pending).toMatchObject({
      toTitle: "Ventricular fibrillation",
    });
    expect(await send(room, { type: "rejectTransition" })).toEqual({ ok: true });
    advance(room, HOLD_MS);
    expect(pathOf(room)).toEqual(["unstable-tachycardia"]);

    await action(room, "syncChanged", { on: true });
    await shock(room, 100, true);
    advance(room, HOLD_MS);
    expect(pathOf(room)).toEqual(["unstable-tachycardia", "persistent-tachycardia"]);
  });

  it("tachycardia-pulse: without Cancel the unsynchronised shock ends in VF and asystole", async () => {
    const room = await beginScenario(OPEN, "tachycardia-pulse");

    await shock(room, 200, false);
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("vf-coarse");
    advance(room, 300_000 + HOLD_MS);

    await expectEnded(room, "asystole", ["unstable-tachycardia", "vf-deterioration", "asystole"]);
  });

  it("traumatic-arrest: ask mode, four causes, a confirmed proposal, hypotension, transport", async () => {
    const room = await beginScenario(OPEN, "traumatic-arrest");
    expect(await rhythmNow(room)).toBe("pea");
    expect((await lastProgress(room)).mode).toBe("ask");

    await markMet(room, "stop-bleeding", "secure-airway", "decompress-chest", "give-volume");
    const proposal = (await lastProgress(room)).proposal;
    expect(proposal).toMatchObject({ toTitle: "ROSC, hypotension" });
    advance(room, 60_000);
    expect(pathOf(room)).toEqual(["traumatic-arrest"]);
    expect(await send(room, { type: "confirmTransition" })).toEqual({ ok: true });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    await markMet(
      room,
      "control-bleeding",
      "permissive-hypotension",
      "tranexamic-acid",
      "scene-time",
    );
    expect(await send(room, { type: "confirmTransition" })).toEqual({ ok: true });
    await markMet(room, "prenotify", "monitor-en-route");

    await expectEnded(room, "transport", ["traumatic-arrest", "rosc-hypotension", "transport"]);
  });

  it("post-rosc-adult: goals reached, stabilised patient, the handover", async () => {
    const room = await beginScenario(OPEN, "post-rosc-adult");
    expect(await rhythmNow(room)).toBe("sinus");

    await twelveLead(room);
    await markMet(room, "oxygen-target", "map-target");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "stabilised" } });
    await markMet(room, "cause-search", "temperature", "destination");
    advance(room, HOLD_MS);

    await expectEnded(room, "handover", ["goals", "stabilised", "handover"]);
  });

  it("post-rosc-adult: a mean pressure below 65 mmHg for 4 minutes ends in VF (the vitals come from the snapshots)", async () => {
    const room = await beginScenario(OPEN, "post-rosc-adult");
    advance(room, 200_000);
    expect(pathOf(room)).toEqual(["goals"]);

    advance(room, 40_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["goals", "vf-relapse"]);
    expect(await rhythmNow(room)).toBe("vf-coarse");
    expect(logOfTypes(room, "scenarioTransitionProposed")).toMatchObject([
      {
        payload: {
          source: "patient",
          toTitle: { en: "Recurrent ventricular fibrillation", cs: "Opakovaná fibrilace komor" },
        },
      },
    ]);
  });

  it.each(BUILTIN_SCENARIOS.map((scenario) => [scenario.id, scenario] as const))(
    "every phase of %s can be entered: the patient accepts each phase's rhythm, rate and vitals",
    async (_id, scenario) => {
      for (const phase of scenario.phases) {
        const room = await beginScenario(OPEN, scenario.id);
        expect(await send(room, { type: "goToPhase", phaseId: phase.id })).toEqual({ ok: true });
        expect(await rhythmNow(room)).toBe(phase.patient.rhythmId);
        expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
      }
    },
  );
});
