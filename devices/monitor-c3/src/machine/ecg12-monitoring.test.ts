import { describe, expect, it } from "vitest";

import {
  actionsOfType,
  click,
  ecg12RigWithMetronome,
  ecg12Rig,
  labelsOf,
  openPreview,
  phaseOf,
  snapshotOf,
  toReady,
} from "./ecg12-rig.test-support.js";
import { sendPatient } from "./harness.test-support.js";
import { recordTones, timesOf } from "./metronome-rig.test-support.js";
import { monitoredPatient, qrsEvery, technicalKeys } from "./monitoring-rig.test-support.js";
import { CUFFED, REALISTIC_180_MS, nibpOf, openNibp, pressStart } from "./nibp-rig.test-support.js";

describe("C3-L12-025 C3-L12-008 the monitoring regions run on under the 12-lead ECG", () => {
  it("C3-L12-025 OQ-842 a NIBP measurement that runs reaches its result under the 12-lead ECG and the NIBP interface cannot be opened", () => {
    const harness = ecg12Rig(CUFFED);
    openNibp(harness);
    pressStart(harness);
    click(harness, "soft7");
    expect(nibpOf(harness).ui).toBe("closed");

    openPreview(harness);
    harness.clock.advanceBy(REALISTIC_180_MS);

    expect(phaseOf(harness)).toBe("preview.ready");
    expect(actionsOfType(harness, "nibpMeasured")).toHaveLength(1);
    expect(nibpOf(harness).ui).toBe("closed");
    click(harness, "soft6");
    expect(nibpOf(harness).ui).toBe("closed");
  });

  it("C3-L12-025 C3-ECG-017 the HR from the monitoring lead goes on", () => {
    const harness = ecg12Rig();
    toReady(harness);

    qrsEvery(harness, 1000, 8);

    expect(snapshotOf(harness).context.monitoring.ecg.hr).toBe(60);
    expect(phaseOf(harness)).toBe("preview.ready");
  });

  it("C3-L12-025 C3-ECG-019 the technical texts of the status/alarm line go on: an electrode that comes off is reported 1 s later", () => {
    const harness = ecg12Rig();
    openPreview(harness);

    sendPatient(
      harness,
      monitoredPatient({ attachments: { ecgLeads: { set: "twelveLead", off: ["RA"] } } }),
    );
    harness.clock.advanceBy(1000);

    expect(technicalKeys(harness)).toContain("ecgElectrodeLoose");
    expect(phaseOf(harness)).toBe("preview.filling");
  });

  it("C3-L12-025 C3-L12-053 a running metronome keeps its tones and its softkey stays Cancel under the 12-lead ECG", () => {
    const harness = ecg12RigWithMetronome();
    const tones = recordTones(harness);
    const origin = harness.clock.now();

    openPreview(harness);
    harness.clock.advanceBy(3000);

    expect(timesOf(tones, "tone-metronome", origin).length).toBeGreaterThan(0);
    expect(tones.map((tone) => tone.id).filter((id) => id !== "tone-metronome")).toEqual([]);
    expect(labelsOf(harness)[6]).toBe("cancel");
  });

  it("C3-L12-053 MD-9 plays no tone and no key click at the preview, readiness, Start, OK, the end of the analysis and Print", () => {
    const harness = ecg12Rig();
    const tones = recordTones(harness);

    toReady(harness);
    click(harness, "soft6");
    click(harness, "soft6");
    harness.clock.advanceBy(2500);
    click(harness, "soft5");

    expect(tones).toEqual([]);
    expect(harness.effects.filter((effect) => effect.type === "playVoice")).toEqual([]);
  });
});
