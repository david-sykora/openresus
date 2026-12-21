import { describe, expect, it } from "vitest";

import { ecgOverlaysOf } from "./artefacts.js";
import { monitoredPatient } from "./patient.test-support.js";

describe("MonitorB8 ECG overlays", () => {
  it("B8-ECG-057 the overlays never carry shocks, whatever the flags of the patient say", () => {
    const flags = [
      {},
      { cprInProgress: true, cprQuality: 1 },
      { motion: true },
      { ecgNoise: true },
      { cprInProgress: true, cprQuality: 0.5, motion: true, ecgNoise: true },
    ];

    for (const flag of flags) {
      const overlays = ecgOverlaysOf(monitoredPatient({ flags: flag }));

      expect(Object.keys(overlays)).not.toContain("shocks");
      expect(overlays.shocks).toBeUndefined();
    }
  });

  it("B8-ECG-015 the flags of the patient give the artefacts of compressions, motion and mains noise", () => {
    const overlays = ecgOverlaysOf(
      monitoredPatient({
        flags: { cprInProgress: true, cprQuality: 1, motion: true, ecgNoise: true },
      }),
    );

    expect(Object.keys(overlays).sort()).toEqual(["cpr", "mains", "motion"]);
  });
});
