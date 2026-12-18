import { describe, expect, it } from "vitest";

import {
  containsRequirementId,
  isRequirementId,
  leadingRequirementId,
  lineEndingMarkerId,
  rowRequirementId,
  trailingCellRequirementId,
} from "./requirement-id.js";

describe("isRequirementId", () => {
  it("accepts device, area and three digits", () => {
    expect(isRequirementId("L15-AED-031")).toBe(true);
    expect(isRequirementId("L15-L12-001")).toBe(true);
    expect(isRequirementId("C3-IP-999")).toBe(true);
  });

  it("rejects malformed IDs", () => {
    expect(isRequirementId("AB-01")).toBe(false);
    expect(isRequirementId("l15-aed-031")).toBe(false);
    expect(isRequirementId("L15-AED-31")).toBe(false);
    expect(isRequirementId("L15-AED-0310")).toBe(false);
    expect(isRequirementId("")).toBe(false);
  });
});

describe("rowRequirementId", () => {
  it("reads the ID from the first cell of a table row", () => {
    expect(rowRequirementId("| L15-AED-001 | text | OQ-001 |")).toBe("L15-AED-001");
    expect(rowRequirementId("|L15-AED-001|text|")).toBe("L15-AED-001");
  });

  it("ignores rows whose first cell is not exactly an ID", () => {
    expect(rowRequirementId("| ON | LED | L15-CTL-001 |")).toBeUndefined();
    expect(rowRequirementId("| L15-AED-001 extra | text |")).toBeUndefined();
    expect(rowRequirementId("L15-AED-001 | text |")).toBeUndefined();
    expect(rowRequirementId("| Requirement | Spec |")).toBeUndefined();
  });
});

describe("trailingCellRequirementId", () => {
  it("reads the ID from the last cell of a table row", () => {
    expect(trailingCellRequirementId("| ON | LED | L15-CTL-001 |")).toBe("L15-CTL-001");
    expect(trailingCellRequirementId("|L15-CTL-001|")).toBe("L15-CTL-001");
    expect(trailingCellRequirementId("  | a | L15-CTL-001 |  ")).toBe("L15-CTL-001");
  });

  it("ignores lines that are not table rows or whose last cell is not exactly an ID", () => {
    expect(trailingCellRequirementId("ON | LED | L15-CTL-001")).toBeUndefined();
    expect(trailingCellRequirementId("| ON | LED | L15-CTL-001")).toBeUndefined();
    expect(trailingCellRequirementId("| ON | LED | L15-CTL-001 x |")).toBeUndefined();
    expect(trailingCellRequirementId("|")).toBeUndefined();
    expect(trailingCellRequirementId("")).toBeUndefined();
  });
});

describe("lineEndingMarkerId", () => {
  it("reads (<ID>) and (<ID>; <text>) at the end of a line", () => {
    expect(lineEndingMarkerId("Text. (L15-ALM-020)")).toBe("L15-ALM-020");
    expect(lineEndingMarkerId("(L15-ALM-022)")).toBe("L15-ALM-022");
    expect(lineEndingMarkerId("Text (L15-ALM-025; behaviour not specified: OQ-032)  ")).toBe(
      "L15-ALM-025",
    );
  });

  it("ignores references and markers that are not at the end of the line", () => {
    expect(lineEndingMarkerId("(L15-SCR-002/004), never from the width.")).toBeUndefined();
    expect(lineEndingMarkerId("Text (L15-ALM-034) and more")).toBeUndefined();
    expect(lineEndingMarkerId("Text (L15-SND-001).")).toBeUndefined();
    expect(lineEndingMarkerId("Text L15-ALM-020")).toBeUndefined();
    expect(lineEndingMarkerId("Text (L15-ALM-02)")).toBeUndefined();
  });
});

describe("leadingRequirementId", () => {
  it("finds an ID at the start of a title", () => {
    expect(leadingRequirementId("L15-AED-031 escalates energy")).toBe("L15-AED-031");
    expect(leadingRequirementId("L15-AED-031")).toBe("L15-AED-031");
  });

  it("ignores titles without a leading ID or with a longer token", () => {
    expect(leadingRequirementId("escalates L15-AED-031")).toBeUndefined();
    expect(leadingRequirementId("L15-AED-0310 too long")).toBeUndefined();
    expect(leadingRequirementId("AB-01 tool requirement")).toBeUndefined();
  });
});

describe("containsRequirementId", () => {
  it("finds the ID as a whole token", () => {
    expect(containsRequirementId("// covers L15-AED-031", "L15-AED-031")).toBe(true);
    expect(containsRequirementId("see L15-AED-031.", "L15-AED-031")).toBe(true);
  });

  it("does not match inside a longer ID", () => {
    expect(containsRequirementId("XL15-AED-031", "L15-AED-031")).toBe(false);
    expect(containsRequirementId("L15-AED-0310", "L15-AED-031")).toBe(false);
    expect(containsRequirementId("-L15-AED-031", "L15-AED-031")).toBe(false);
  });

  it("finds a later whole-token occurrence after a partial one", () => {
    expect(containsRequirementId("L15-AED-0310 and L15-AED-031", "L15-AED-031")).toBe(true);
  });

  it("returns false when the ID is absent", () => {
    expect(containsRequirementId("nothing here", "L15-AED-031")).toBe(false);
  });
});
