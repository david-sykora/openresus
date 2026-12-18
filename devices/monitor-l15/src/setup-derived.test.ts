import { describe, expect, it } from "vitest";

import { schemaAt } from "@openresus/device-sdk";
import type { SetupFieldChange } from "@openresus/device-sdk";

import { startModeOf } from "./machine/start-mode.js";
import { startModeDerived } from "./setup-derived.js";
import { SetupProfileSchema, factoryProfile } from "./setup-profile.js";
import { aedTrainingProfile } from "./setup-profiles.js";

import type { StartMode } from "./machine/context.js";
import type { SetupProfile } from "./setup-profile.js";

const MANUAL_ACCESS = [
  "manualDirect",
  "aedDirect",
  "aedConfirmOnce",
  "aedConfirmAlways",
  "aedPasscodeOnce",
  "aedPasscodeAlways",
  "aedRestricted",
] as const;

function withStart(access: SetupProfile["manual"]["manualAccess"], paddles: boolean): SetupProfile {
  return {
    ...factoryProfile,
    manual: { ...factoryProfile.manual, manualAccess: access },
    monitoring: {
      ...factoryProfile.monitoring,
      channel1Default: paddles ? "paddles" : "II",
    },
  };
}

function isAccess(value: unknown): value is SetupProfile["manual"]["manualAccess"] {
  return MANUAL_ACCESS.some((access) => access === value);
}

function isChannel(value: unknown): value is SetupProfile["monitoring"]["channel1Default"] {
  return value === "paddles" || value === "II";
}

function applyChange(profile: SetupProfile, change: SetupFieldChange): SetupProfile {
  const parsed = schemaAt(SetupProfileSchema, change.path)?.safeParse(change.value);
  expect(parsed?.success).toBe(true);
  if (change.path === "manual.manualAccess" && isAccess(change.value)) {
    return { ...profile, manual: { ...profile.manual, manualAccess: change.value } };
  }
  if (change.path === "monitoring.channel1Default" && isChannel(change.value)) {
    return {
      ...profile,
      monitoring: { ...profile.monitoring, channel1Default: change.value },
    };
  }
  expect.fail(`Unexpected shortcut path ${change.path}`);
}

function applyShortcut(profile: SetupProfile, value: StartMode): SetupProfile {
  const shortcut = startModeDerived.shortcuts(profile).find((item) => item.value === value);
  if (shortcut === undefined) {
    expect.fail(`Missing shortcut ${value}`);
  }
  return shortcut.changes.reduce(applyChange, profile);
}

describe("derived start mode", () => {
  it.each(MANUAL_ACCESS)(
    "L15-PWR-010 computes the start mode for %s with paddles and with a lead",
    (access) => {
      const paddles = withStart(access, true);
      const lead = withStart(access, false);
      const paddlesMode = access === "manualDirect" ? "manual" : "aed";
      const leadMode = access === "manualDirect" ? "manual" : "advisory";
      expect(startModeDerived.compute(paddles)).toBe(paddlesMode);
      expect(startModeDerived.compute(lead)).toBe(leadMode);
      expect(startModeDerived.compute(paddles)).toBe(startModeOf(paddles));
      expect(startModeDerived.compute(lead)).toBe(startModeOf(lead));
    },
  );

  it("L15-PWR-010 shortcuts from the factory profile set Manual, AED and advisory", () => {
    expect(startModeOf(applyShortcut(factoryProfile, "manual"))).toBe("manual");
    expect(startModeOf(applyShortcut(factoryProfile, "aed"))).toBe("aed");
    expect(startModeOf(applyShortcut(factoryProfile, "advisory"))).toBe("advisory");
    const aed = applyShortcut(factoryProfile, "aed");
    expect(aed.monitoring.channel1Default).toBe("paddles");
    expect(aed.manual.manualAccess).toBe("aedConfirmOnce");
    const advisory = applyShortcut(factoryProfile, "advisory");
    expect(advisory.monitoring.channel1Default).toBe("II");
    expect(advisory.manual.manualAccess).toBe("aedConfirmOnce");
  });

  it("L15-PWR-010 shortcuts from aed-training keep the AED access and move channel 1", () => {
    const manual = applyShortcut(aedTrainingProfile, "manual");
    expect(manual.manual.manualAccess).toBe("manualDirect");
    const aed = applyShortcut(aedTrainingProfile, "aed");
    expect(aed.manual.manualAccess).toBe("aedConfirmOnce");
    expect(aed.monitoring.channel1Default).toBe("paddles");
    const advisory = applyShortcut(aedTrainingProfile, "advisory");
    expect(advisory.manual.manualAccess).toBe("aedConfirmOnce");
    expect(advisory.monitoring.channel1Default).toBe("II");
    expect(startModeOf(advisory)).toBe("advisory");
  });

  it("L15-PWR-010 shortcuts keep a passcode access on a lead", () => {
    const profile = withStart("aedPasscodeAlways", false);
    const aed = applyShortcut(profile, "aed");
    expect(aed.manual.manualAccess).toBe("aedPasscodeAlways");
    expect(aed.monitoring.channel1Default).toBe("paddles");
    const advisory = applyShortcut(profile, "advisory");
    expect(advisory.manual.manualAccess).toBe("aedPasscodeAlways");
    expect(advisory.monitoring.channel1Default).toBe("II");
    expect(startModeOf(aed)).toBe("aed");
    expect(startModeOf(advisory)).toBe("advisory");
  });
});
