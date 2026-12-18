import { describe, expect, it } from "vitest";

import { acquiredSource, preferredSource, stateAfter, validityOf } from "./ecg-source.js";
import { patientWith } from "./fixtures.test-support.js";

const NONE = { de: false, ii: false } as const;
const DE_ONLY = { de: true, ii: false } as const;
const II_ONLY = { de: false, ii: true } as const;
const BOTH = { de: true, ii: true } as const;

describe("the auto lead Auto II/DE", () => {
  it("C3-ECG-003 EC01 shows DE as soon as the pads deliver a valid ECG, also when lead II is valid", () => {
    expect(acquiredSource(DE_ONLY, false)).toBe("de");
    expect(acquiredSource(BOTH, false)).toBe("de");
  });

  it("C3-ECG-003 EC02 shows lead II when only lead II is valid and nothing while neither is", () => {
    expect(acquiredSource(II_ONLY, false)).toBe("ii");
    expect(acquiredSource(NONE, false)).toBeUndefined();
  });

  it("C3-ECG-003 prefers lead II in pacer mode and takes DE only when lead II is not valid (C3-PAC-008)", () => {
    expect(preferredSource(true)).toBe("ii");
    expect(acquiredSource(BOTH, true)).toBe("ii");
    expect(acquiredSource(DE_ONLY, true)).toBe("de");
  });

  it("C3-ECG-003 EC03 changes from II to DE when the pads are put on and DE is valid", () => {
    expect(stateAfter("ii", BOTH, "padsOn", false)).toBe("de");
  });

  it("C3-ECG-003 OQ-639 never changes the source on the mere connection of a cable or an electrode", () => {
    expect(stateAfter("ii", BOTH, "leadOn", false)).toBe("ii");
    expect(stateAfter("ii", BOTH, "ecgCableOn", false)).toBe("ii");
    expect(stateAfter("ii", BOTH, "updated", false)).toBe("ii");
    expect(stateAfter("de", BOTH, "leadOn", false)).toBe("de");
  });

  it("C3-ECG-003 EC04 changes from DE to II when the pads come off and lead II is valid", () => {
    expect(stateAfter("de", II_ONLY, "padsOff", false)).toBe("ii");
  });

  it("C3-ECG-003 EC05 OQ-595 loses the source when the shown source is lost and no other is valid", () => {
    expect(stateAfter("de", NONE, "padsOff", false)).toBe("lost");
    expect(stateAfter("ii", NONE, "leadOff", false)).toBe("lost");
    expect(stateAfter("ii", DE_ONLY, "ecgCableOff", false)).toBe("de");
  });

  it("C3-ECG-003 EC26 EC28 goes to lead II when the pacer preference starts or lead II comes back", () => {
    expect(stateAfter("de", BOTH, "enterPacer", true)).toBe("ii");
    expect(stateAfter("de", BOTH, "leadOn", true)).toBe("ii");
    expect(stateAfter("de", BOTH, "ecgCableOn", true)).toBe("ii");
    expect(stateAfter("de", BOTH, "padsOn", true)).toBe("de");
    expect(stateAfter("ii", BOTH, "padsOn", true)).toBe("ii");
  });

  it("C3-ECG-003 EC27 goes to DE when lead II is lost under the pacer preference and DE is valid", () => {
    expect(stateAfter("ii", DE_ONLY, "leadOff", true)).toBe("de");
  });

  it("C3-ECG-014 takes the validity of the sources from the pads and from lead II", () => {
    const pads = patientWith({ attachments: { pads: true } }).attachments;
    expect(validityOf(pads)).toEqual(DE_ONLY);
    const cableOnly = patientWith({ attachments: { ecgLeads: { set: "limb5", off: [] } } });
    expect(validityOf(cableOnly.attachments)).toEqual(II_ONLY);
    const rightArmOff = patientWith({
      attachments: { pads: true, ecgLeads: { set: "limb5", off: ["RA"] } },
    });
    expect(validityOf(rightArmOff.attachments)).toEqual(DE_ONLY);
  });
});
