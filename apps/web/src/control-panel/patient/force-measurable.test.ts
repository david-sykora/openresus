import { describe, expect, it } from "vitest";

import type { PatientSnapshot } from "@openresus/protocol";

import { testSnapshot } from "../../session/fixtures.test-support.js";
import { forceMeasurableMode } from "./force-measurable.js";

function snapshot(
  category: PatientSnapshot["rhythm"]["category"],
  forceMeasurable: boolean,
  pulsePresent: boolean,
): PatientSnapshot {
  const base = testSnapshot(1);
  return {
    ...base,
    rhythm: { ...base.rhythm, category },
    flags: { ...base.flags, forceMeasurable, pulsePresent },
  };
}

describe("forceMeasurableMode", () => {
  it("VO-03 offers the button for a perfusing rhythm without a pulse", () => {
    expect(forceMeasurableMode(snapshot("perfusing", false, false))).toBe("offer");
  });

  it("VO-03 shows the forced state for a perfusing rhythm with the flag", () => {
    expect(forceMeasurableMode(snapshot("perfusing", true, true))).toBe("forced");
    expect(forceMeasurableMode(snapshot("perfusing", true, false))).toBe("forced");
  });

  it("VO-03 offers nothing while the patient has a pulse", () => {
    expect(forceMeasurableMode(snapshot("perfusing", false, true))).toBe("hidden");
  });

  it("VO-03 offers nothing for a rhythm without a pulse, forced or not", () => {
    expect(forceMeasurableMode(snapshot("nonPerfusing", false, false))).toBe("hidden");
    expect(forceMeasurableMode(snapshot("nonPerfusing", true, false))).toBe("hidden");
  });

  it("VO-03 offers nothing before the first snapshot", () => {
    expect(forceMeasurableMode(undefined)).toBe("hidden");
  });
});
