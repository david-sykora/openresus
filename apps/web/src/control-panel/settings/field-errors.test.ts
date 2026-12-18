import { describe, expect, it } from "vitest";

import {
  errorKindOf,
  fieldErrorsFromIssues,
  fieldErrorsFromServerMessage,
  fieldOwning,
} from "./field-errors.js";

const FIELDS = ["alarms.alarmVolume", "transmission.sites", "transmission.defaultSite", "aed"];

describe("field errors", () => {
  it("ST-05 words a Zod issue code as a kind of error", () => {
    expect(errorKindOf("too_small")).toBe("outOfRange");
    expect(errorKindOf("too_big")).toBe("outOfRange");
    expect(errorKindOf("invalid_value")).toBe("notAllowed");
    expect(errorKindOf("invalid_union")).toBe("notAllowed");
    expect(errorKindOf("invalid_type")).toBe("notAllowed");
    expect(errorKindOf("invalid_format")).toBe("badFormat");
    expect(errorKindOf("custom")).toBe("inconsistent");
    expect(errorKindOf("anything_else")).toBe("invalid");
  });

  it("ST-05 gives an item of a list to the list field and prefers the longest field path", () => {
    expect(fieldOwning("transmission.sites.3", FIELDS)).toBe("transmission.sites");
    expect(fieldOwning("transmission.sites", FIELDS)).toBe("transmission.sites");
    expect(fieldOwning("aed.passcode", FIELDS)).toBe("aed");
    expect(fieldOwning("alarms.alarmVolumeX", FIELDS)).toBeUndefined();
    expect(fieldOwning("alarms", FIELDS)).toBeUndefined();
  });

  it("ST-05 places Zod issues on fields, the first issue of a field wins", () => {
    const errors = fieldErrorsFromIssues(
      [
        { code: "too_big", path: ["alarms", "alarmVolume"] },
        { code: "custom", path: ["alarms", "alarmVolume"] },
        { code: "custom", path: ["transmission", "sites", 2] },
        { code: "custom", path: [] },
      ],
      FIELDS,
    );
    expect(errors.byPath.get("alarms.alarmVolume")).toBe("outOfRange");
    expect(errors.byPath.get("transmission.sites")).toBe("inconsistent");
    expect(errors.unplaced).toBe(true);
  });

  it("ST-05 reports no unplaced error when every issue has a field", () => {
    const errors = fieldErrorsFromIssues(
      [{ code: "too_small", path: ["alarms", "alarmVolume"] }],
      FIELDS,
    );
    expect(errors.unplaced).toBe(false);
    expect(fieldErrorsFromIssues([], FIELDS).byPath.size).toBe(0);
  });

  it("ST-06 reads the failing paths out of an invalidPayload message of the server", () => {
    const errors = fieldErrorsFromServerMessage(
      "alarms.alarmVolume: Too big; transmission.defaultSite: must be a site; (row): bad",
      FIELDS,
    );
    expect(errors.byPath.get("alarms.alarmVolume")).toBe("invalid");
    expect(errors.byPath.get("transmission.defaultSite")).toBe("invalid");
    expect(errors.unplaced).toBe(true);
  });

  it("ST-06 treats a message without a path or without text as unplaced", () => {
    expect(fieldErrorsFromServerMessage("Invalid setup profile update", FIELDS).unplaced).toBe(
      true,
    );
    expect(fieldErrorsFromServerMessage(undefined, FIELDS).unplaced).toBe(true);
    expect(fieldErrorsFromServerMessage("body.name: bad", FIELDS).byPath.size).toBe(0);
  });
});
