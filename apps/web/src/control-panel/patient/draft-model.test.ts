import { describe, expect, it } from "vitest";

import type { Vitals } from "@openresus/protocol";

import { testSnapshot } from "../../session/fixtures.test-support.js";
import { faderPatch } from "./channel-patch.js";
import {
  NO_DRAFTS,
  applyDraftPatch,
  discardReason,
  draftCount,
  draftPayload,
  hasChannelDraft,
  withoutSent,
} from "./draft-model.js";

import type { Units } from "../shell/units-store.js";
import type { PatchInputs } from "./channel-patch.js";
import type { DraftWatch } from "./draft-model.js";

/** The patient: 80/min, 98 %, 120/80 mmHg, EtCO2 38 mmHg, 16/min, 36.8 °C. */
const NORMAL: Vitals = testSnapshot(1).vitals;
const MMHG: Units = { etco2: "mmHg", temperature: "C", bloodPressure: "mmHg" };
const KPA_F: Units = { etco2: "kPa", temperature: "F", bloodPressure: "kPa" };

function patchInputs(units: Units): PatchInputs {
  return { vitals: NORMAL, targets: {}, trends: undefined, nowMs: 0, units };
}

describe("draft model: add, replace and remove (MX-54, MX-60)", () => {
  it("MX-54 adds a draft for each of the seven vitals and leaves the others alone", () => {
    const drafts = applyDraftPatch(
      NO_DRAFTS,
      {
        hr: 120,
        spo2: 90,
        systolic: 130,
        diastolic: 85,
        etco2: 30,
        rr: 20,
        temperatureC: 37.5,
        mean: 100,
        perfusionIndex: 3,
      },
      NORMAL,
    );
    expect(drafts).toEqual({
      hr: 120,
      spo2: 90,
      systolic: 130,
      diastolic: 85,
      etco2: 30,
      rr: 20,
      temperatureC: 37.5,
    });
  });

  it("MX-54 a later change of a vital replaces its draft and keeps the other drafts", () => {
    const first = applyDraftPatch(NO_DRAFTS, { hr: 120, spo2: 90 }, NORMAL);
    expect(applyDraftPatch(first, { hr: 130 }, NORMAL)).toEqual({ hr: 130, spo2: 90 });
  });

  it("MX-54 a draft equal to the patient's value is removed, and only that one", () => {
    const first = applyDraftPatch(NO_DRAFTS, { hr: 120, spo2: 90 }, NORMAL);
    expect(applyDraftPatch(first, { hr: 80 }, NORMAL)).toEqual({ spo2: 90 });
    expect(applyDraftPatch(NO_DRAFTS, { hr: 80 }, NORMAL)).toEqual({});
    expect(applyDraftPatch(NO_DRAFTS, { temperatureC: 36.8 }, NORMAL)).toEqual({});
  });

  it("MX-54 a value one step from the patient's value is a draft (the equality boundary)", () => {
    expect(applyDraftPatch(NO_DRAFTS, { hr: 81 }, NORMAL)).toEqual({ hr: 81 });
    expect(applyDraftPatch(NO_DRAFTS, { hr: 79 }, NORMAL)).toEqual({ hr: 79 });
    expect(applyDraftPatch(NO_DRAFTS, { temperatureC: 36.9 }, NORMAL)).toEqual({
      temperatureC: 36.9,
    });
  });

  it("MX-54 the limits of every range are drafts when they differ from the patient", () => {
    expect(applyDraftPatch(NO_DRAFTS, { hr: 0 }, NORMAL)).toEqual({ hr: 0 });
    expect(applyDraftPatch(NO_DRAFTS, { hr: 300 }, NORMAL)).toEqual({ hr: 300 });
    expect(applyDraftPatch(NO_DRAFTS, { spo2: 0 }, NORMAL)).toEqual({ spo2: 0 });
    expect(applyDraftPatch(NO_DRAFTS, { spo2: 100 }, NORMAL)).toEqual({ spo2: 100 });
    expect(applyDraftPatch(NO_DRAFTS, { temperatureC: 20 }, NORMAL)).toEqual({ temperatureC: 20 });
    expect(applyDraftPatch(NO_DRAFTS, { temperatureC: 45 }, NORMAL)).toEqual({ temperatureC: 45 });
  });

  it("MX-54 a vital the patient has no value for takes a draft only when the value differs from none", () => {
    const noPulse: Vitals = { ...NORMAL, spo2: null };
    expect(applyDraftPatch(NO_DRAFTS, { spo2: 90 }, noPulse)).toEqual({ spo2: 90 });
  });

  it("MX-54 an empty patch changes nothing", () => {
    const drafts = applyDraftPatch(NO_DRAFTS, { hr: 120 }, NORMAL);
    expect(applyDraftPatch(drafts, {}, NORMAL)).toEqual({ hr: 120 });
  });
});

describe("draft model: coherence of the pressures (MX-60)", () => {
  it("MX-60 a systolic draft below the diastolic of the snapshot is raised to it", () => {
    expect(applyDraftPatch(NO_DRAFTS, { systolic: 70 }, NORMAL)).toEqual({ systolic: 80 });
  });

  it("MX-60 a diastolic draft above the systolic of the snapshot is lowered to it", () => {
    expect(applyDraftPatch(NO_DRAFTS, { diastolic: 130 }, NORMAL)).toEqual({ diastolic: 120 });
  });

  it("MX-60 a diastolic draft above a systolic draft is lowered to the systolic draft", () => {
    const first = applyDraftPatch(NO_DRAFTS, { systolic: 100 }, NORMAL);
    expect(applyDraftPatch(first, { diastolic: 110 }, NORMAL)).toEqual({
      systolic: 100,
      diastolic: 100,
    });
  });

  it("MX-60 equal pressures are coherent (S = D is allowed, the boundary of S >= D)", () => {
    expect(applyDraftPatch(NO_DRAFTS, { systolic: 80 }, NORMAL)).toEqual({ systolic: 80 });
    expect(applyDraftPatch(NO_DRAFTS, { systolic: 90, diastolic: 90 }, NORMAL)).toEqual({
      systolic: 90,
      diastolic: 90,
    });
  });

  it("MX-60 one above the systolic is lowered, one below the diastolic is raised (min-1 and max+1)", () => {
    expect(applyDraftPatch(NO_DRAFTS, { diastolic: 121 }, NORMAL)).toEqual({ diastolic: 120 });
    expect(applyDraftPatch(NO_DRAFTS, { systolic: 79 }, NORMAL)).toEqual({ systolic: 80 });
  });

  it("MX-60 removing a draft that held the other one coherent lowers the other one", () => {
    const both = applyDraftPatch(NO_DRAFTS, { systolic: 130, diastolic: 125 }, NORMAL);
    expect(both).toEqual({ systolic: 130, diastolic: 125 });
    // The systolic goes back to the patient's 120: the diastolic draft of 125 would pass it.
    expect(applyDraftPatch(both, { systolic: 120 }, NORMAL)).toEqual({ diastolic: 120 });
  });

  it("MX-60 a diastolic that is lowered to the patient's own value is no draft any more", () => {
    const both = applyDraftPatch(NO_DRAFTS, { systolic: 130, diastolic: 125 }, NORMAL);
    // The systolic goes down to the patient's diastolic of 80: the diastolic draft is lowered to 80 too.
    expect(applyDraftPatch(both, { systolic: 80 }, NORMAL)).toEqual({ systolic: 80 });
  });

  it("MX-60 does not raise the systolic of a patient whose pressures are not there", () => {
    const noPressure: Vitals = { ...NORMAL, systolic: null, diastolic: null };
    expect(applyDraftPatch(NO_DRAFTS, { systolic: 70 }, noPressure)).toEqual({ systolic: 70 });
  });
});

describe("draft model: count and channels (MX-56, MX-55)", () => {
  it("MX-56 counts channels: NIBP counts once for one or both pressures", () => {
    expect(draftCount(NO_DRAFTS)).toBe(0);
    expect(draftCount({ hr: 120 })).toBe(1);
    expect(draftCount({ systolic: 110 })).toBe(1);
    expect(draftCount({ systolic: 110, diastolic: 70 })).toBe(1);
    expect(draftCount({ hr: 120, systolic: 110, diastolic: 70 })).toBe(2);
    expect(
      draftCount({
        hr: 1,
        spo2: 1,
        systolic: 1,
        diastolic: 1,
        etco2: 1,
        rr: 1,
        temperatureC: 30,
      }),
    ).toBe(6);
  });

  it("MX-55 says which channel has a draft", () => {
    const drafts = { hr: 120, diastolic: 70 };
    expect(hasChannelDraft(drafts, "hr")).toBe(true);
    expect(hasChannelDraft(drafts, "bp")).toBe(true);
    expect(hasChannelDraft(drafts, "spo2")).toBe(false);
    expect(hasChannelDraft(drafts, "etco2")).toBe(false);
    expect(hasChannelDraft(drafts, "rr")).toBe(false);
    expect(hasChannelDraft(drafts, "temperature")).toBe(false);
  });
});

describe("draft model: the payload in the units of the protocol (MX-60)", () => {
  it("MX-60 sends every draft and nothing else", () => {
    const drafts = { hr: 120, systolic: 110, diastolic: 70 };
    expect(draftPayload(drafts, NORMAL)).toEqual({ hr: 120, systolic: 110, diastolic: 70 });
    expect(draftPayload(NO_DRAFTS, NORMAL)).toEqual({});
  });

  it("MX-60 PV-10 a pressure drafted in kPa is sent in mmHg and a temperature drafted in °F in °C", () => {
    const inputs = patchInputs(KPA_F);
    // 16.0 kPa is 120 mmHg, 14.7 kPa about 110; 98.6 °F is 37.0 °C; 5.0 kPa of EtCO2 is 38 mmHg.
    const pressure = faderPatch("bp", "systolic", 14.7, inputs);
    const temperature = faderPatch("temperature", "value", 98.6, inputs);
    const etco2 = faderPatch("etco2", "value", 4.0, inputs);
    const drafts = applyDraftPatch(
      applyDraftPatch(applyDraftPatch(NO_DRAFTS, pressure, NORMAL), temperature, NORMAL),
      etco2,
      NORMAL,
    );
    expect(drafts).toEqual({ systolic: 110, temperatureC: 37, etco2: 30 });
    expect(draftPayload(drafts, NORMAL)).toEqual({ systolic: 110, temperatureC: 37, etco2: 30 });
  });

  it("MX-60 PV-10 a pressure in mmHg is sent unchanged", () => {
    const pressure = faderPatch("bp", "systolic", 110, patchInputs(MMHG));
    expect(draftPayload(applyDraftPatch(NO_DRAFTS, pressure, NORMAL), NORMAL)).toEqual({
      systolic: 110,
    });
  });

  it("MX-60 makes the pressures coherent with the patient of the moment of sending", () => {
    const drafts = { diastolic: 100 };
    const lower: Vitals = { ...NORMAL, systolic: 90 };
    expect(draftPayload(drafts, lower)).toEqual({ diastolic: 90 });
    expect(draftPayload({ systolic: 100 }, { ...NORMAL, diastolic: 110 })).toEqual({
      systolic: 110,
    });
  });

  it("MX-56 keeps a draft that was changed while the command was in flight", () => {
    const sent = { hr: 120, spo2: 90 };
    expect(withoutSent({ hr: 120, spo2: 85 }, sent)).toEqual({ spo2: 85 });
    expect(withoutSent({ hr: 120, spo2: 90 }, sent)).toEqual({});
    expect(withoutSent({ hr: 120, rr: 20 }, sent)).toEqual({ rr: 20 });
    expect(withoutSent({ rr: 20 }, sent)).toEqual({ rr: 20 });
  });
});

const BEFORE: DraftWatch = { phaseId: "p1", rhythmId: "sinus", runPhase: "running" };

describe("draft model: the triggers of a discard (MX-57)", () => {
  it("MX-57 no change is no discard", () => {
    expect(discardReason(BEFORE, BEFORE)).toBeUndefined();
  });

  it("MX-57 a change of the current phase discards: a jump, an automatic and a forced transition all look alike", () => {
    expect(discardReason(BEFORE, { ...BEFORE, phaseId: "p2" })).toBe("phase");
  });

  it("MX-57 a change of the rhythm discards, whatever sent it", () => {
    expect(discardReason(BEFORE, { ...BEFORE, rhythmId: "vf-coarse" })).toBe("rhythm");
  });

  it("MX-57 the run becoming ended discards", () => {
    expect(discardReason(BEFORE, { ...BEFORE, runPhase: "ended" })).toBe("ended");
    expect(
      discardReason({ ...BEFORE, runPhase: "preparation" }, { ...BEFORE, runPhase: "ended" }),
    ).toBe("ended");
  });

  it("MX-57 a run that was ended already, or the run starting, is no discard", () => {
    const ended: DraftWatch = { ...BEFORE, runPhase: "ended" };
    expect(discardReason(ended, ended)).toBeUndefined();
    expect(
      discardReason({ ...BEFORE, runPhase: "preparation" }, { ...BEFORE, runPhase: "running" }),
    ).toBeUndefined();
  });

  it("MX-57 a value that was not known before is not a change (the first snapshot, the first progress)", () => {
    const unknown: DraftWatch = { phaseId: undefined, rhythmId: undefined, runPhase: undefined };
    expect(discardReason(unknown, BEFORE)).toBeUndefined();
    expect(discardReason(BEFORE, unknown)).toBeUndefined();
    expect(discardReason(unknown, { ...unknown, runPhase: "ended" })).toBeUndefined();
  });

  it("MX-57 the end of the run is named before the phase and the phase before the rhythm", () => {
    const all: DraftWatch = { phaseId: "p2", rhythmId: "vf-coarse", runPhase: "ended" };
    expect(discardReason(BEFORE, all)).toBe("ended");
    expect(discardReason(BEFORE, { ...all, runPhase: "running" })).toBe("phase");
    expect(discardReason(BEFORE, { ...all, runPhase: "running", phaseId: "p1" })).toBe("rhythm");
  });
});
