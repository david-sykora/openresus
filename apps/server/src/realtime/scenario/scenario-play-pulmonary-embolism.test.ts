import { afterEach, describe, expect, it } from "vitest";

import { ERROR_LEVEL, loggedAt } from "../fixtures.test-support.js";
import { send } from "../run-record-fixtures.test-support.js";
import {
  action,
  advance,
  beginScenario,
  lastProgress,
  lastSnapshot,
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

/** The time deterioration of the first phase: no progress for 10 minutes. */
const NO_PROGRESS_MS = 600_000;

async function twelveLead(room: ScenarioRoom): Promise<void> {
  expect(
    await action(room, "twelveLeadAcquired", {
      reportId: "723e4567-e89b-42d3-a456-426614174007",
      windowStartMs: 0,
      ageYears: 48,
      ageDefaulted: false,
      sex: "female",
      sexDefaulted: false,
    }),
  ).toEqual({ ok: true });
}

async function postRosc(room: ScenarioRoom): Promise<void> {
  await markMet(
    room,
    "confirm-rosc",
    "oxygen-titration",
    "careful-fluids",
    "anticoagulation-decision",
    "ct-centre-alert",
  );
  await twelveLead(room);
  advance(room, HOLD_MS);
}

describe("the real runtime plays pulmonary-embolism", () => {
  it("pulmonary-embolism: PEA, adrenaline, the embolism suspected, fibrinolysis, ROSC and the handover", async () => {
    const room = await beginScenario(OPEN, "pulmonary-embolism");
    expect(await rhythmNow(room)).toBe("pea");
    // No breathing and no compressions: nothing is exhaled.
    expect((await lastSnapshot(room)).vitals.etco2).toBe(0);
    // With good compressions the phase still shows its low EtCO2, the clue to the embolism.
    expect(await send(room, { type: "setFlags", flags: { cprInProgress: true } })).toEqual({
      ok: true,
    });
    advance(room, 1000);
    expect((await lastSnapshot(room)).vitals.etco2).toBe(10);

    expect(await action(room, "analysisStarted")).toEqual({ ok: true });
    await markMet(room, "start-cpr", "no-shock-pea", "airway-capnography", "adrenaline");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "pea-cause-search" } });
    expect(await rhythmNow(room)).toBe("pea");
    await markMet(room, "reversible-causes", "pocus", "repeat-adrenaline", "suspect-pe");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "fibrinolysis-given" } });
    await markMet(room, "fibrinolysis", "prolonged-cpr", "ecpr-thrombectomy", "transport-decision");
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals).toMatchObject({ hr: 115, spo2: 86, systolic: 85 });
    await postRosc(room);

    expect(pathOf(room)).toEqual([
      "pea-first-cycles",
      "pea-cause-search",
      "fibrinolysis-given",
      "rosc",
      "handover",
    ]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("pulmonary-embolism: the instructor's VF after the fibrinolysis is shocked and leads to the same ROSC phase", async () => {
    const room = await beginScenario(OPEN, "pulmonary-embolism");

    await markMet(room, "no-shock-pea", "adrenaline");
    advance(room, HOLD_MS);
    await markMet(room, "suspect-pe");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "fibrinolysis-given" } });
    await markMet(room, "fibrinolysis");
    expect(await send(room, { type: "fireTransition", transitionIndex: 1 })).toEqual({ ok: true });
    expect(await rhythmNow(room)).toBe("vf-coarse");
    await shock(room, 200);
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(115);
    await postRosc(room);

    expect(pathOf(room)).toEqual([
      "pea-first-cycles",
      "pea-cause-search",
      "fibrinolysis-given",
      "vf",
      "rosc",
      "handover",
    ]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("pulmonary-embolism: ten minutes without adrenaline and a cause end in asystole", async () => {
    const room = await beginScenario(OPEN, "pulmonary-embolism");

    await markMet(room, "start-cpr");
    advance(room, NO_PROGRESS_MS + HOLD_MS);

    expect(pathOf(room)).toEqual(["pea-first-cycles", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
