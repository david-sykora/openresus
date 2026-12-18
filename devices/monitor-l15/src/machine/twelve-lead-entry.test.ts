import { describe, expect, it } from "vitest";

import { advisoryMachine, aedMachine } from "./aed-rig.test-support.js";
import { powerOn, snapshotOf, startMachine } from "./harness.test-support.js";
import {
  acquisitionIs,
  electrodesOff,
  openMenuOf,
  pressTwelveLead,
  twelveLeadMachine,
  twelveLeadMessages,
  withTwelveLeadCable,
} from "./twelve-lead-rig.test-support.js";

describe("12-LEAD at the press (AQ01 to AQ04, AQ18)", () => {
  it("L15-CTL-040 L15-L12-001 AQ03 12-LEAD in Manual mode starts the 12-lead with the age prompt after about 1 s", () => {
    const harness = twelveLeadMachine();
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "age.opening")).toBe(true);
    expect(openMenuOf(harness)).toBeUndefined();
    harness.clock.advanceBy(1000);
    expect(acquisitionIs(harness, "age.open")).toBe(true);
    expect(openMenuOf(harness)).toBe("twelveLeadAge");
  });

  it("L15-L12-001 AQ03 12-LEAD in advisory monitoring starts the 12-lead", () => {
    const harness = advisoryMachine(withTwelveLeadCable());
    harness.clock.advanceBy(3000);
    pressTwelveLead(harness);
    harness.clock.advanceBy(1000);
    expect(openMenuOf(harness)).toBe("twelveLeadAge");
  });

  it("L15-L12-001 AQ18 12-LEAD in the AED protocol is ignored without a tone, a message or a prompt", () => {
    const harness = aedMachine(withTwelveLeadCable());
    harness.clock.advanceBy(3000);
    const tones = harness.tones.length;
    const voices = harness.voices.length;
    const messages = snapshotOf(harness).context.messages.active.map((message) => message.key);
    pressTwelveLead(harness);
    harness.clock.advanceBy(5000);
    expect(acquisitionIs(harness, "idle")).toBe(true);
    expect(openMenuOf(harness)).toBeUndefined();
    expect(harness.tones).toHaveLength(tones);
    expect(harness.voices).toHaveLength(voices);
    expect(snapshotOf(harness).context.messages.active.map((message) => message.key)).toEqual(
      messages,
    );
  });

  it("L15-L12-002 AQ01 without an ECG cable the press shows 12-Lead ECG Unavailable for 3 s and no prompt", () => {
    const harness = twelveLeadMachine({ attachments: { ecgLeads: { set: "none", off: [] } } });
    pressTwelveLead(harness);
    expect(twelveLeadMessages(harness)).toEqual(["twelveLeadUnavailable"]);
    harness.clock.advanceBy(2999);
    expect(twelveLeadMessages(harness)).toEqual(["twelveLeadUnavailable"]);
    harness.clock.advanceBy(1);
    expect(twelveLeadMessages(harness)).toEqual([]);
    harness.clock.advanceBy(5000);
    expect(acquisitionIs(harness, "idle")).toBe(true);
    expect(openMenuOf(harness)).toBeUndefined();
  });

  it("L15-L12-002 AQ01 with RA, LA and LL all off the press shows 12-Lead ECG Unavailable", () => {
    const harness = twelveLeadMachine(withTwelveLeadCable(["RA", "LA", "LL"]));
    pressTwelveLead(harness);
    expect(twelveLeadMessages(harness)).toEqual(["twelveLeadUnavailable"]);
  });

  it("L15-L12-002 AQ01 with only two of RA, LA and LL off the 12-lead starts", () => {
    const harness = twelveLeadMachine(withTwelveLeadCable(["RA", "LA"]));
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "age.opening")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual([]);
  });

  it("L15-L12-002 AQ01 the 3-wire cable with RA, LA and LL all off is unavailable, not a missing chest cable", () => {
    const harness = twelveLeadMachine({
      attachments: { ecgLeads: { set: "limb3", off: ["RA", "LA", "LL"] } },
    });
    pressTwelveLead(harness);
    expect(twelveLeadMessages(harness)).toEqual(["twelveLeadUnavailable"]);
  });

  it.each(["limb3", "limb5"] as const)(
    "L15-L12-002 AQ02 the %s cable shows Connect Chest Leads for 3 s and no prompt",
    (set) => {
      const harness = twelveLeadMachine({ attachments: { ecgLeads: { set, off: [] } } });
      pressTwelveLead(harness);
      expect(twelveLeadMessages(harness)).toEqual(["connectChestLeads"]);
      harness.clock.advanceBy(2999);
      expect(twelveLeadMessages(harness)).toEqual(["connectChestLeads"]);
      harness.clock.advanceBy(1);
      expect(twelveLeadMessages(harness)).toEqual([]);
      harness.clock.advanceBy(5000);
      expect(acquisitionIs(harness, "idle")).toBe(true);
      expect(openMenuOf(harness)).toBeUndefined();
    },
  );

  it("L15-L12-002 AQ02 OQ-364 the 12-lead cable with V1 to V6 all off shows Connect Chest Leads", () => {
    const harness = twelveLeadMachine(withTwelveLeadCable(["V1", "V2", "V3", "V4", "V5", "V6"]));
    pressTwelveLead(harness);
    expect(twelveLeadMessages(harness)).toEqual(["connectChestLeads"]);
    expect(acquisitionIs(harness, "idle")).toBe(true);
  });

  it("L15-L12-002 AQ02 OQ-364 with only V1 to V5 off the 12-lead starts and the off electrodes are noise", () => {
    const harness = twelveLeadMachine(withTwelveLeadCable(["V1", "V2", "V3", "V4", "V5"]));
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "age.opening")).toBe(true);
  });

  it("L15-L12-002 AQ01 before the first patient snapshot the press shows 12-Lead ECG Unavailable", () => {
    const harness = startMachine();
    powerOn(harness);
    harness.clock.advanceBy(3000);
    expect(snapshotOf(harness).context.patient).toBeUndefined();
    pressTwelveLead(harness);
    expect(twelveLeadMessages(harness)).toEqual(["twelveLeadUnavailable"]);
  });

  it("L15-L12-002 AQ01 a second press during the message shows it again for a fresh 3 s", () => {
    const harness = twelveLeadMachine({ attachments: { ecgLeads: { set: "none", off: [] } } });
    pressTwelveLead(harness);
    harness.clock.advanceBy(2000);
    pressTwelveLead(harness);
    harness.clock.advanceBy(2000);
    expect(twelveLeadMessages(harness)).toEqual(["twelveLeadUnavailable"]);
    harness.clock.advanceBy(1000);
    expect(twelveLeadMessages(harness)).toEqual([]);
  });

  it("L15-L12-005 AQ03 electrodes off at the press do not refuse the 12-lead (some electrodes off count as noise)", () => {
    const harness = twelveLeadMachine();
    electrodesOff(harness, ["V3"]);
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "age.opening")).toBe(true);
  });
});
