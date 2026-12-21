import { describe, expect, it } from "vitest";

import { settingsFromProfile } from "../../machine/context.js";
import { factoryProfile } from "../../setup-profile.js";
import { monitoringWith } from "../monitoring.test-support.js";
import { patientWith } from "../patient.test-support.js";
import { FULL_COLOUR_PALETTE } from "../theme.js";
import { buildSweepConfig } from "./channel-config.js";
import { planChannels } from "./channel-plan.js";
import { createEcgSampler } from "./channel-samplers.js";

import type { ChannelPlanInputs } from "./channel-plan.js";
import type { LeadAtTime, SamplerSources } from "./channel-samplers.js";

const SHOCK_MS = 30_000;
const SATURATION_MS = 150;
const RAIL_MV = 4;
const SETTINGS = settingsFromProfile(factoryProfile);

function sourcesWith(shockTimesMs: readonly number[]): SamplerSources {
  const patient = patientWith();
  return {
    patient: () => patient,
    mainsHz: () => 50,
    shockTimesMs: () => shockTimesMs,
    pacing: () => undefined,
  };
}

function inputsAfter(shockAtMs: number | undefined): ChannelPlanInputs {
  return {
    settings: { ...SETTINGS, channel2: "cascade", channel3: "none" },
    monitoring: monitoringWith(),
    patient: patientWith(),
    palette: FULL_COLOUR_PALETTE,
    shockAtMs,
  };
}

describe("shock artefact of the ECG sampler", () => {
  const lead = (): LeadAtTime => ({ lead: "II", factor: 1 });

  it("L15-MAN-026 drives the trace to the rail for the saturation time after the shock", () => {
    const sampler = createEcgSampler(sourcesWith([SHOCK_MS]), lead, 0);
    const values = sampler(SHOCK_MS, 37);
    const saturated = values.slice(0, Math.floor((SATURATION_MS / 1000) * 250));
    expect(saturated.length).toBeGreaterThan(30);
    expect(saturated.every((value) => Math.abs(value) === RAIL_MV)).toBe(true);
  });

  it("L15-MAN-026 leaves the trace before the shock as it is", () => {
    const plain = createEcgSampler(sourcesWith([]), lead, 0)(SHOCK_MS - 400, 100);
    const shocked = createEcgSampler(sourcesWith([SHOCK_MS]), lead, 0)(SHOCK_MS - 400, 100);
    expect(shocked).toEqual(plain);
  });

  it("L15-MAN-026 lets the artefact decay after the saturation", () => {
    const plain = createEcgSampler(sourcesWith([]), lead, 0)(SHOCK_MS + 2000, 250);
    const shocked = createEcgSampler(sourcesWith([SHOCK_MS]), lead, 0)(SHOCK_MS + 2000, 250);
    const early = Math.abs((shocked.at(0) ?? 0) - (plain.at(0) ?? 0));
    expect(early).toBeLessThan(RAIL_MV * 0.05);
    const near = createEcgSampler(sourcesWith([SHOCK_MS]), lead, 0)(SHOCK_MS + 160, 1);
    const nearPlain = createEcgSampler(sourcesWith([]), lead, 0)(SHOCK_MS + 160, 1);
    expect(Math.abs((near.at(0) ?? 0) - (nearPlain.at(0) ?? 0))).toBeGreaterThan(RAIL_MV * 0.5);
  });

  it("L15-ECG-016 every lead of every ECG channel is at the rail 50 ms after a shock", () => {
    for (const ecgLead of ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V6"] as const) {
      const sampler = createEcgSampler(
        sourcesWith([SHOCK_MS]),
        (): LeadAtTime => ({ lead: ecgLead, factor: 1 }),
        0,
      );
      expect(Math.abs(sampler(SHOCK_MS + 50, 1).at(0) ?? 0)).toBe(RAIL_MV);
    }
  });

  it("L15-ECG-016 the cascaded channel draws the artefact of the delay it shows", () => {
    const delayMs = 1000;
    const sampler = createEcgSampler(sourcesWith([SHOCK_MS]), lead, delayMs);

    expect(Math.abs(sampler(SHOCK_MS + delayMs + 50, 1).at(0) ?? 0)).toBe(RAIL_MV);
  });

  it("L15-MAN-026 reads the shock times for every request", () => {
    const times: number[] = [];
    const sampler = createEcgSampler({ ...sourcesWith([]), shockTimesMs: () => times }, lead, 0);
    const before = sampler(SHOCK_MS, 5);
    times.push(SHOCK_MS);
    const after = sampler(SHOCK_MS, 5);
    expect(before).not.toEqual(after);
    expect(after.every((value) => Math.abs(value) === RAIL_MV)).toBe(true);
  });
});

describe("channel 1 restart at a shock", () => {
  it("L15-MAN-026 starts channel 1 again from the left edge at the time of the last shock", () => {
    const plans = planChannels(inputsAfter(SHOCK_MS));
    expect(plans.find((plan) => plan.id === "channel1")?.originMs).toBe(SHOCK_MS);
  });

  it("L15-MAN-026 leaves the other channels as they are", () => {
    const plans = planChannels(inputsAfter(SHOCK_MS));
    expect(plans.find((plan) => plan.id === "channel2")?.originMs).toBe(0);
  });

  it("L15-MAN-026 keeps the origin at 0 before the first shock", () => {
    const plans = planChannels(inputsAfter(undefined));
    expect(plans.every((plan) => plan.originMs === 0)).toBe(true);
  });

  it("L15-MAN-026 makes a plan that differs after a shock so the canvas is made again", () => {
    const before = planChannels(inputsAfter(undefined)).at(0);
    const after = planChannels(inputsAfter(SHOCK_MS)).at(0);
    expect(JSON.stringify(after)).not.toBe(JSON.stringify(before));
  });

  it("L15-MAN-026 passes the origin of the plan to the sweep configuration", () => {
    const plan = planChannels(inputsAfter(SHOCK_MS)).at(0);
    expect(plan).toBeDefined();
    if (plan === undefined) {
      return;
    }
    const config = buildSweepConfig(plan, {
      ...sourcesWith([SHOCK_MS]),
      timeline: () => [],
      senseMarkersMs: () => [],
      paceMarkersMs: () => [],
      paceSenseMarkersMs: () => [],
    });
    expect(config.originMs).toBe(SHOCK_MS);
  });
});
