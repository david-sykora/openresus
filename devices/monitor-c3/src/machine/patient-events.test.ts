import { describe, expect, it } from "vitest";

import { patientWith } from "../monitoring/fixtures.test-support.js";
import { eventsOfSnapshot } from "./patient-events.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";

function types(previous: PatientOverrides | undefined, next: PatientOverrides): readonly string[] {
  return eventsOfSnapshot(
    previous === undefined ? undefined : patientWith(previous),
    patientWith(next),
  ).map((event) => event.type);
}

describe("the input adapter of the patient", () => {
  it("C3-ECG-003 gives patient.updated first, so that every region sees the new snapshot", () => {
    const events = eventsOfSnapshot(undefined, patientWith({ attachments: { pads: true } }));
    expect(events.at(0)?.type).toBe("patient.updated");
    expect(events.at(0)).toMatchObject({ snapshot: { attachments: { pads: true } } });
  });

  it("C3-ECG-003 compares the first snapshot with a patient who has nothing attached", () => {
    expect(
      types(undefined, {
        attachments: {
          pads: true,
          spo2Probe: true,
          co2Line: true,
          nibpCuff: true,
          ecgLeads: { set: "limb5", off: [] },
        },
      }),
    ).toEqual([
      "patient.updated",
      "patient.padsOn",
      "patient.ecgCableOn",
      "patient.spo2ProbeOn",
      "patient.cuffOn",
      "patient.co2LineOn",
    ]);
    expect(types(undefined, {})).toEqual(["patient.updated"]);
  });

  it("C3-ECG-003 gives an event for each pad, cable, probe, cuff and line that went off", () => {
    const attached: PatientOverrides = {
      attachments: {
        pads: true,
        spo2Probe: true,
        co2Line: true,
        nibpCuff: true,
        ecgLeads: { set: "limb5", off: [] },
      },
    };
    expect(types(attached, {})).toEqual([
      "patient.updated",
      "patient.padsOff",
      "patient.ecgCableOff",
      "patient.spo2ProbeOff",
      "patient.cuffOff",
      "patient.co2LineOff",
    ]);
  });

  it("C3-ECG-019 gives patient.leadOff with the electrodes that came off now and patient.leadOn when one is back", () => {
    const one: PatientOverrides = { attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } };
    const two: PatientOverrides = {
      attachments: { ecgLeads: { set: "limb5", off: ["RA", "LL"] } },
    };
    const none: PatientOverrides = { attachments: { ecgLeads: { set: "limb5", off: [] } } };
    const off = eventsOfSnapshot(patientWith(one), patientWith(two));
    expect(off.at(1)).toEqual({ type: "patient.leadOff", electrodes: ["LL"] });
    expect(types(two, one)).toEqual(["patient.updated", "patient.leadOn"]);
    expect(types(one, none)).toEqual(["patient.updated", "patient.leadOn"]);
    expect(types(none, none)).toEqual(["patient.updated"]);
  });

  it("C3-ECG-019 gives the attachment events in a fixed order", () => {
    const events = types(
      { attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } },
      { attachments: { pads: true, ecgLeads: { set: "none", off: [] } } },
    );
    expect(events).toEqual([
      "patient.updated",
      "patient.padsOn",
      "patient.ecgCableOff",
      "patient.leadOn",
    ]);
  });
});
