import { describe, expect, it } from "vitest";

import type { EcgLeads } from "@openresus/protocol";

import { MESSAGE_CATALOGUE } from "../messages/message-catalogue.js";
import { isLeadSetComplete, twelveLeadMessageOf } from "./twelve-lead-messages.js";
import { cableWith } from "./twelve-lead.test-support.js";

import type { MessageFacts } from "./twelve-lead-messages.js";

const BASE: MessageFacts = {
  leads: { set: "twelveLead", off: [] },
  patientDataRequired: false,
  sexConfirmed: false,
  collecting: false,
};

function messageFor(changes: Partial<MessageFacts>): string | undefined {
  return twelveLeadMessageOf({ ...BASE, ...changes });
}

describe("MonitorB8 12-lead messages (B8-L12-012)", () => {
  it("B8-L12-012 shows no message for the complete 12-lead cable that has been on for 10 s", () => {
    expect(messageFor({})).toBeUndefined();
  });

  it("B8-L12-012 shows Cable off for the lead set none and for no patient yet", () => {
    expect(messageFor({ leads: { set: "none", off: [] } })).toBe("l12CableOff");
    expect(messageFor({ leads: undefined })).toBe("l12CableOff");
  });

  it.each<EcgLeads>([
    { set: "limb3", off: [] },
    { set: "limb5", off: [] },
    { set: "limb5", off: ["V"] },
  ])("B8-L12-012 shows No 10 or 6 lead cable for %j", (leads) => {
    expect(messageFor({ leads })).toBe("l12NoCable");
  });

  it("B8-L12-012 shows V leads off only when all of V1..V6 are off, and 12 diagnostic leads needed for any other electrode", () => {
    expect(messageFor({ leads: cableWith(["V1", "V2", "V3", "V4", "V5", "V6"]) })).toBe(
      "l12VLeadsOff",
    );
    expect(messageFor({ leads: cableWith(["V1", "V2", "V3", "V4", "V5"]) })).toBe(
      "l12DiagLeadsNeeded",
    );
    expect(messageFor({ leads: cableWith(["V6"]) })).toBe("l12DiagLeadsNeeded");
    expect(messageFor({ leads: cableWith(["RA"]) })).toBe("l12DiagLeadsNeeded");
    expect(messageFor({ leads: cableWith(["RL"]) })).toBe("l12DiagLeadsNeeded");
    expect(messageFor({ leads: cableWith(["RA", "V1", "V2", "V3", "V4", "V5", "V6"]) })).toBe(
      "l12VLeadsOff",
    );
  });

  it("B8-L12-012 ignores an electrode that the 12-lead cable does not have", () => {
    expect(messageFor({ leads: cableWith(["V"]) })).toBeUndefined();
  });

  it("B8-L12-012 B8-SET-350 shows Gender is not defined only while the patient data is required and no sex is confirmed", () => {
    expect(messageFor({ patientDataRequired: true })).toBe("l12GenderNotDefined");
    expect(messageFor({ patientDataRequired: true, sexConfirmed: true })).toBeUndefined();
    expect(messageFor({ patientDataRequired: false })).toBeUndefined();
  });

  it("B8-L12-012 shows Please wait - collecting waveform while the complete cable has been on for less than 10 s", () => {
    expect(messageFor({ collecting: true })).toBe("l12CollectingWave");
  });

  it("B8-L12-012 takes the first message that applies: the cable before the gender before the wait", () => {
    const all = { patientDataRequired: true, collecting: true };
    expect(messageFor({ ...all, leads: { set: "none", off: [] } })).toBe("l12CableOff");
    expect(messageFor({ ...all, leads: { set: "limb5", off: [] } })).toBe("l12NoCable");
    expect(messageFor({ ...all, leads: cableWith(["RA"]) })).toBe("l12DiagLeadsNeeded");
    expect(messageFor(all)).toBe("l12GenderNotDefined");
    expect(messageFor({ ...all, sexConfirmed: true })).toBe("l12CollectingWave");
  });

  it("B8-L12-013 counts a lead set as complete only for the 12-lead cable with every electrode on", () => {
    expect(isLeadSetComplete(BASE.leads)).toBe(true);
    expect(isLeadSetComplete(cableWith(["RL"]))).toBe(false);
    expect(isLeadSetComplete({ set: "limb5", off: [] })).toBe(false);
    expect(isLeadSetComplete(undefined)).toBe(false);
  });

  it("B8-MSG-001 gives the six texts of the 12-lead analysis the place lead12 and no other", () => {
    const keys = [
      "l12CableOff",
      "l12NoCable",
      "l12VLeadsOff",
      "l12DiagLeadsNeeded",
      "l12GenderNotDefined",
      "l12CollectingWave",
    ];
    for (const key of keys) {
      const row = MESSAGE_CATALOGUE.find((entry) => entry.key === key);
      expect(row?.places, key).toEqual(["lead12"]);
      expect(row?.lifetime.type, key).toBe("while");
    }
  });
});
