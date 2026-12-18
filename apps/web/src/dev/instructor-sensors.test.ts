import { describe, expect, it } from "vitest";

import { AttachmentsSchema, InstructorCommandSchema } from "@openresus/protocol";

import { testSnapshot } from "../session/fixtures.test-support.js";
import { SENSOR_IDS, attachmentCommand, isAttached } from "./instructor-sensors.js";

describe("instructor sensors", () => {
  it("lists every attachment of the protocol once", () => {
    expect([...SENSOR_IDS].sort()).toEqual(Object.keys(AttachmentsSchema.shape).sort());
  });

  it("tells attached sensors from detached ones in a snapshot", () => {
    const { attachments } = testSnapshot(1);
    const attached = SENSOR_IDS.filter((sensor) => isAttached(attachments, sensor));
    expect(attached).toEqual(["ecgLeads", "pads", "spo2Probe", "co2Line"]);
  });

  it("treats an ECG cable as attached and no cable as detached", () => {
    const { attachments } = testSnapshot(1);
    expect(isAttached({ ...attachments, ecgLeads: { set: "none", off: [] } }, "ecgLeads")).toBe(
      false,
    );
  });

  it("builds a valid command for every sensor, attached or not", () => {
    for (const sensor of SENSOR_IDS) {
      for (const attached of [true, false]) {
        expect(InstructorCommandSchema.safeParse(attachmentCommand(sensor, attached)).success).toBe(
          true,
        );
      }
    }
  });

  it("attaches the ECG leads as a 5-wire cable with no electrode off", () => {
    expect(attachmentCommand("ecgLeads", true)).toEqual({
      type: "setAttachment",
      attachment: "ecgLeads",
      value: { set: "limb5", off: [] },
    });
    expect(attachmentCommand("ecgLeads", false)).toEqual({
      type: "setAttachment",
      attachment: "ecgLeads",
      value: { set: "none", off: [] },
    });
  });

  it("attaches a switch sensor with a boolean", () => {
    expect(attachmentCommand("co2Line", false)).toEqual({
      type: "setAttachment",
      attachment: "co2Line",
      value: false,
    });
  });
});
