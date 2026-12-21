import { describe, expect, it } from "vitest";

import {
  aedMachineInRhythm,
  analyseToShockAdvised,
  chargeUpAed,
} from "../../machine/aed-rig.test-support.js";
import { send, snapshotOf } from "../../machine/harness.test-support.js";
import { chargedInSync, qrs, shockActions } from "../../machine/sync-rig.test-support.js";
import { chargeUp, manualMachine, tap } from "../../machine/therapy-rig.test-support.js";
import { patientWith } from "../patient.test-support.js";
import { createEcgSampler } from "./channel-samplers.js";
import { createChannelSources } from "./channel-sources.js";

import type { Harness } from "../../machine/harness.test-support.js";
import type { LeadAtTime } from "./channel-samplers.js";

const RAIL_MV = 4;

/** The session time of the only `defibrillate` action the device sent. */
function shockTimeOf(harness: Harness): number {
  const [action] = shockActions(harness);
  if (action?.type !== "defibrillate") {
    throw new Error("The device delivered no shock.");
  }
  return action.at;
}

/** The ECG sampler of a channel that draws lead II, read from the machine of the harness as the screen reads it. */
function samplerOf(harness: Harness): ReturnType<typeof createEcgSampler> {
  const lead = (): LeadAtTime => ({ lead: "II", factor: 1 });
  const sources = createChannelSources(
    () => snapshotOf(harness),
    () => patientWith(),
  );
  return createEcgSampler(sources, lead, 0);
}

/** What the shock gives the sampler: the rail 50 ms after the time of the action, the trace as it was before. */
function expectArtefact(harness: Harness, shockMs: number): void {
  const sampler = samplerOf(harness);
  expect(snapshotOf(harness).context.therapy.shockTimesMs).toEqual([shockMs]);
  expect(Math.abs(sampler(shockMs + 50, 1).at(0) ?? 0)).toBe(RAIL_MV);
  const quiet = createEcgSampler(
    {
      ...createChannelSources(
        () => snapshotOf(harness),
        () => patientWith(),
      ),
      shockTimesMs: () => [],
    },
    (): LeadAtTime => ({ lead: "II", factor: 1 }),
    0,
  );
  expect(sampler(shockMs - 400, 100)).toEqual(quiet(shockMs - 400, 100));
}

describe("the shock artefact of every kind of shock", () => {
  it("L15-ECG-016 a manual shock draws the shock artefact on the ECG channel from its delivery time", () => {
    const harness = manualMachine();
    chargeUp(harness);
    tap(harness, "shock");

    expectArtefact(harness, shockTimeOf(harness));
  });

  it("L15-ECG-016 a synchronised shock draws the shock artefact from the time it is delivered", () => {
    const harness = chargedInSync();
    send(harness, { type: "press.shock" });
    harness.clock.advanceBy(20);
    qrs(harness, 20);

    expect(shockActions(harness)).toMatchObject([{ synchronized: true }]);
    expectArtefact(harness, shockTimeOf(harness));
  });

  it("L15-ECG-016 an AED shock draws the shock artefact from its delivery time", () => {
    const harness = aedMachineInRhythm("vf");
    analyseToShockAdvised(harness);
    chargeUpAed(harness);
    tap(harness, "shock");

    expect(shockActions(harness)).toMatchObject([{ synchronized: false }]);
    expectArtefact(harness, shockTimeOf(harness));
  });

  it("L15-ECG-016 a charge that is not delivered draws no artefact", () => {
    const harness = manualMachine();
    chargeUp(harness);

    expect(snapshotOf(harness).context.therapy.shockTimesMs).toEqual([]);
    expect(shockActions(harness)).toEqual([]);
  });
});
