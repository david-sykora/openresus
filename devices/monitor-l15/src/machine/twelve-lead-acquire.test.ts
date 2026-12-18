import { describe, expect, it } from "vitest";

import { snapshotOf } from "./harness.test-support.js";
import { tap } from "./therapy-rig.test-support.js";
import {
  acquisitionIs,
  completeTwelveLead,
  openMenuOf,
  pressTwelveLead,
  startAcquisition,
  twelveLeadMachine,
  twelveLeadMessages,
} from "./twelve-lead-rig.test-support.js";

describe("the acquisition and the analysis (AQ09, AQ14, AQ15, AQ16)", () => {
  it("L15-L12-004 AQ09 Acquiring 12-Lead shows from the sex selection and ends at 11 s: 10.999 s still acquires", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["acquiringTwelveLead"]);
    harness.clock.advanceBy(10_999);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["acquiringTwelveLead"]);
    harness.clock.advanceBy(1);
    expect(acquisitionIs(harness, "analyzing")).toBe(true);
  });

  it("L15-L12-004 AQ14 Acquiring 12-Lead gives way to Analyzing 12-Lead", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    harness.clock.advanceBy(11_000);
    expect(twelveLeadMessages(harness)).toEqual(["analyzingTwelveLead"]);
  });

  it("L15-L12-004 AQ15 OQ-082 Analyzing 12-Lead lasts 1.2 s: at 1.199 s it shows, at 1.2 s the message clears", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    harness.clock.advanceBy(11_000);
    harness.clock.advanceBy(1199);
    expect(acquisitionIs(harness, "analyzing")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["analyzingTwelveLead"]);
    expect(harness.twelveLeadRecords).toHaveLength(0);
    harness.clock.advanceBy(1);
    expect(acquisitionIs(harness, "idle")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual([]);
    expect(harness.twelveLeadRecords).toHaveLength(1);
  });

  it("L15-L12-004 AQ04 a 12-lead with stored age and sex starts Acquiring 12-Lead at the press", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    completeTwelveLead(harness);
    pressTwelveLead(harness);
    expect(twelveLeadMessages(harness)).toEqual(["acquiringTwelveLead"]);
    harness.clock.advanceBy(10_999);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    harness.clock.advanceBy(1);
    expect(acquisitionIs(harness, "analyzing")).toBe(true);
  });

  it("L15-L12-012 AQ16 OQ-083 12-LEAD in clean acquisition is ignored and does not restart the 11 s", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    harness.clock.advanceBy(5000);
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    harness.clock.advanceBy(5999);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    harness.clock.advanceBy(1);
    expect(acquisitionIs(harness, "analyzing")).toBe(true);
  });

  it("L15-L12-012 AQ16 OQ-083 12-LEAD during the analysis is ignored", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    harness.clock.advanceBy(11_000);
    harness.clock.advanceBy(600);
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "analyzing")).toBe(true);
    harness.clock.advanceBy(600);
    expect(acquisitionIs(harness, "idle")).toBe(true);
    expect(harness.twelveLeadRecords).toHaveLength(1);
  });

  it("L15-L12-012 channel 1 keeps its lead and the monitoring goes on during a 12-lead", () => {
    const harness = twelveLeadMachine();
    const before = snapshotOf(harness).context;
    startAcquisition(harness);
    harness.clock.advanceBy(8000);
    const during = snapshotOf(harness).context;
    expect(during.settings.channel1).toBe(before.settings.channel1);
    expect(during.settings.channel2).toBe(before.settings.channel2);
    expect(during.monitoring.ecg.sizeIndex).toBe(before.monitoring.ecg.sizeIndex);
    expect(during.patient).toBeDefined();
  });

  it("L15-L12-012 the device functions stay available: OPTIONS opens its menu and the 12-lead goes on", () => {
    const harness = twelveLeadMachine();
    startAcquisition(harness);
    tap(harness, "options");
    expect(openMenuOf(harness)).toBe("options");
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    harness.clock.advanceBy(11_000);
    expect(acquisitionIs(harness, "analyzing")).toBe(true);
  });
});
