import { describe, expect, it } from "vitest";

import { showPatient } from "../monitoring/rig.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import { forgetEffects, messagesOf } from "./aed-rig.test-support.js";
import { LEAD_LOST_MS } from "./constants.js";
import { snapshotOf } from "./harness.test-support.js";
import {
  pacerMachine,
  pacerOf,
  pacingNow,
  pacingProfile,
  pacingReports,
  pulseTimes,
  sinusAt,
} from "./pacer-rig.test-support.js";
import { pacingReportOf } from "./pacer-state.js";
import { tap } from "./therapy-rig.test-support.js";

import type { PatientOverrides } from "../screen/patient.test-support.js";
import type { SetupProfile } from "../setup-profile.js";
import type { Harness } from "./harness.test-support.js";

const RHYTHM_100 = { rhythm: sinusAt(100) } as const;
const LEAD_OFF: PatientOverrides = {
  ...RHYTHM_100,
  attachments: { ecgLeads: { set: "limb5", off: ["LL"] } },
};

function paddlesProfile(): SetupProfile {
  return {
    ...pacingProfile({ currentMa: 50 }),
    monitoring: { ...factoryProfile.monitoring, channel1Default: "paddles" },
  };
}

function channel1(harness: Harness): string | undefined {
  return snapshotOf(harness).context.monitoring.ecg.timeline.at(-1)?.source;
}

function lastMode(harness: Harness): string | undefined {
  return pacingReports(harness).at(-1)?.mode;
}

describe("PC14 PC15 the ECG source is lost and sensed again", () => {
  it("PC14 L15-PAC-015 X08 within 0.6 s of a lost electrode the effective mode is Non-Demand and the setting stays", () => {
    const harness = pacingNow(RHYTHM_100, { setup: pacingProfile({ currentMa: 50 }) });
    expect(lastMode(harness)).toBe("demand");
    showPatient(harness, LEAD_OFF);
    harness.clock.advanceBy(LEAD_LOST_MS - 1);
    expect(lastMode(harness)).toBe("demand");
    harness.clock.advanceBy(1);
    expect(lastMode(harness)).toBe("nonDemand");
    expect(pacerOf(harness).modeSetting).toBe("demand");
    expect(pacingReports(harness).at(-1)).toMatchObject({ on: true, rateBpm: 60, currentMa: 50 });
  });

  it("PC14 L15-PAC-015 pulses continue at the set rate regardless of the rhythm once the source is lost", () => {
    const harness = pacingNow(RHYTHM_100, { setup: pacingProfile({ currentMa: 50 }) });
    harness.clock.advanceBy(5000);
    expect(pulseTimes(harness)).toEqual([]);
    showPatient(harness, LEAD_OFF);
    harness.clock.advanceBy(LEAD_LOST_MS);
    const lostAt = harness.clock.now();
    harness.clock.advanceBy(5000);
    const pulses = pulseTimes(harness);
    expect(pulses.length).toBeGreaterThanOrEqual(4);
    expect(pulses.every((pulse) => pulse >= lostAt - 1000)).toBe(true);
  });

  it("PC15 L15-PAC-015 when an ECG source is sensed again the mode returns to the setting", () => {
    const harness = pacingNow(RHYTHM_100, { setup: pacingProfile({ currentMa: 50 }) });
    showPatient(harness, LEAD_OFF);
    harness.clock.advanceBy(LEAD_LOST_MS);
    expect(lastMode(harness)).toBe("nonDemand");
    forgetEffects(harness);
    showPatient(harness, RHYTHM_100);
    expect(pacingReports(harness)).toEqual([expect.objectContaining({ mode: "demand" })]);
  });

  it("PC15 L15-PAC-015 a lead that comes off and goes on within 0.6 s changes nothing", () => {
    const harness = pacingNow(RHYTHM_100, { setup: pacingProfile({ currentMa: 50 }) });
    forgetEffects(harness);
    showPatient(harness, LEAD_OFF);
    harness.clock.advanceBy(300);
    showPatient(harness, RHYTHM_100);
    harness.clock.advanceBy(1000);
    expect(pacingReports(harness)).toEqual([]);
  });

  it("PC14 L15-PAC-003 a setting of Non-Demand stays Non-Demand when the source is lost and back", () => {
    const harness = pacingNow(RHYTHM_100, {
      setup: pacingProfile({ currentMa: 50, mode: "nonDemand" }),
    });
    forgetEffects(harness);
    showPatient(harness, LEAD_OFF);
    harness.clock.advanceBy(LEAD_LOST_MS);
    showPatient(harness, RHYTHM_100);
    expect(pacingReports(harness)).toEqual([]);
    expect(pacingReportOf(snapshotOf(harness).context).mode).toBe("nonDemand");
  });

  it("PC14 L15-PAC-016 the mode of the status shows the fallback", () => {
    const harness = pacingNow(RHYTHM_100, { setup: pacingProfile({ currentMa: 50 }) });
    showPatient(harness, LEAD_OFF);
    harness.clock.advanceBy(LEAD_LOST_MS);
    expect(pacingReports(harness).map((report) => report.mode)).toEqual(["demand", "nonDemand"]);
  });
});

describe("PC01 L15-PAC-012 channel 1 and the ECG leads", () => {
  it("PC01 L15-PAC-012 EC17 PACER with channel 1 on Paddles changes it to lead II with Switching Primary to Lead II for 3 s", () => {
    const harness = pacerMachine({}, { setup: paddlesProfile() });
    expect(channel1(harness)).toBe("paddles");
    tap(harness, "pacer");
    expect(channel1(harness)).toBe("II");
    expect(snapshotOf(harness).context.settings.channel1).toBe("II");
    expect(messagesOf(harness)).toContain("switchingToLeadII");
    harness.clock.advanceBy(2999);
    expect(messagesOf(harness)).toContain("switchingToLeadII");
    harness.clock.advanceBy(1);
    expect(messagesOf(harness)).not.toContain("switchingToLeadII");
  });

  it("PC03 L15-PAC-012 PACER with the pads off also changes Paddles to lead II", () => {
    const harness = pacerMachine({ attachments: { pads: false } }, { setup: paddlesProfile() });
    tap(harness, "pacer");
    expect(channel1(harness)).toBe("II");
    expect(messagesOf(harness)).toContain("switchingToLeadII");
  });

  it("PC01 L15-PAC-012 PACER with channel 1 on a lead keeps the lead and shows no message", () => {
    const harness = pacerMachine();
    tap(harness, "pacer");
    expect(channel1(harness)).toBe("II");
    expect(messagesOf(harness)).not.toContain("switchingToLeadII");
  });

  it("PC01 L15-PAC-012 OQ-186 PACER with no ECG leads attached shows Connect ECG Leads and starts in Non-Demand, reported once", () => {
    const harness = pacerMachine({ attachments: { ecgLeads: { set: "none", off: [] } } });
    forgetEffects(harness);
    tap(harness, "pacer");
    expect(messagesOf(harness)).toContain("connectEcgLeads");
    expect(pacingReports(harness)).toEqual([
      expect.objectContaining({ on: true, mode: "nonDemand" }),
    ]);
    expect(pacerOf(harness).modeSetting).toBe("demand");
  });

  it("PC01 OQ-186 L15-PAC-012 Paddles with no ECG leads: Switching Primary to Lead II, Connect ECG Leads and Non-Demand", () => {
    const harness = pacerMachine(
      { attachments: { ecgLeads: { set: "none", off: [] } } },
      { setup: paddlesProfile() },
    );
    forgetEffects(harness);
    tap(harness, "pacer");
    expect(messagesOf(harness)).toEqual(
      expect.arrayContaining(["switchingToLeadII", "connectEcgLeads"]),
    );
    expect(pacingReports(harness)).toEqual([expect.objectContaining({ mode: "nonDemand" })]);
  });

  it("PC15 L15-PAC-015 OQ-186 connecting ECG leads returns the mode to the setting and removes Connect ECG Leads", () => {
    const harness = pacerMachine({ attachments: { ecgLeads: { set: "none", off: [] } } });
    tap(harness, "pacer");
    showPatient(harness, { attachments: { ecgLeads: { set: "limb5", off: [] } } });
    expect(messagesOf(harness)).not.toContain("connectEcgLeads");
    expect(lastMode(harness)).toBe("demand");
  });

  it("PC01 OQ-186 the pads cannot sense the ECG while pacing: without an ECG cable the signal is lost, with the pacer off it is not (OQ-256)", () => {
    const harness = pacerMachine({ attachments: { ecgLeads: { set: "none", off: [] } } });
    expect(messagesOf(harness)).not.toContain("connectEcgLeads");
    tap(harness, "pacer");
    expect(messagesOf(harness)).toContain("connectEcgLeads");
    tap(harness, "pacer");
    expect(messagesOf(harness)).not.toContain("connectEcgLeads");
  });

  it("OQ-341 PC14 L15-PAC-015 no beat is sensed in the 0.6 s before the mode switches: the pulse is delivered while the mode field still reads Demand", () => {
    const harness = pacingNow(RHYTHM_100, { setup: pacingProfile({ currentMa: 50 }) });
    harness.clock.advanceBy(700);
    showPatient(harness, LEAD_OFF);
    harness.clock.advanceBy(300);
    expect(pulseTimes(harness)).toEqual([12_000]);
    expect(lastMode(harness)).toBe("demand");
    harness.clock.advanceBy(300);
    expect(lastMode(harness)).toBe("nonDemand");
  });

  it("PC14 a source that was lost before PACER does not sense: the pacer starts in Non-Demand and paces regardless of the rhythm", () => {
    const harness = pacingNow(LEAD_OFF, { setup: pacingProfile({ currentMa: 50 }) });
    harness.clock.advanceBy(3000);
    expect(pulseTimes(harness)).toEqual([12_000, 13_000, 14_000]);
    expect(lastMode(harness)).toBe("nonDemand");
  });
});
