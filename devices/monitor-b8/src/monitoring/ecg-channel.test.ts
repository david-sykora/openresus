import { describe, expect, it } from "vitest";

import type { EcgLeads, ElectrodeId } from "@openresus/protocol";

import {
  FRESH_ECG,
  LEAD_CHANGED_MS,
  advanceEcg,
  ecgDeadline,
  leadsOff,
  onQrs,
} from "./ecg-channel.js";

import type { LeadName } from "../ecg-lead-table.js";
import type { EcgChannel, EcgInput } from "./ecg-channel.js";

const LIMB5: EcgLeads = { set: "limb5", off: [] };

/** What a test chooses about the input of the channel. */
interface InputOptions {
  readonly lead?: LeadName;
  readonly pr?: boolean;
}

function input(leads: EcgLeads = LIMB5, options: InputOptions = {}): EcgInput {
  return { leads, ecg1Lead: options.lead ?? "II", pulseRateShown: options.pr ?? false };
}

function off(set: EcgLeads["set"], ...electrodes: readonly ElectrodeId[]): EcgLeads {
  return { set, off: [...electrodes] };
}

/** The channel after a valid ECG from time 0 and QRS complexes every `intervalMs` up to `untilMs`. */
function beating(intervalMs = 1000, untilMs = 5000): EcgChannel {
  let state = advanceEcg(FRESH_ECG, input(), 0);
  for (let at = intervalMs; at <= untilMs; at += intervalMs) {
    state = advanceEcg(onQrs(state, at), input(), at);
  }
  return state;
}

describe("MonitorB8 ECG channel: the lead ECG 1 shows", () => {
  it("B8-ECG-018 B8-ECG-040 before the lead set has given a valid lead the row is flat and the lead-off texts are not armed", () => {
    const state = advanceEcg(FRESH_ECG, input(off("limb3", "RA", "LA")), 1000);
    expect(state.shown).toBeUndefined();
    expect(state.armed).toBe(false);
    expect(leadsOff(state, off("limb3", "RA", "LA"))).toBe(false);
  });

  it("B8-ECG-040 OQ-1443 once a lead has been valid the texts are armed for the rest of the switch-on, also after the cable is removed", () => {
    const valid = advanceEcg(FRESH_ECG, input(), 0);
    expect(valid.armed).toBe(true);
    const removed = advanceEcg(valid, input({ set: "none", off: [] }), 1000);
    expect(removed.armed).toBe(true);
    expect(leadsOff(removed, { set: "none", off: [] })).toBe(true);
  });

  it("B8-ECG-005 ECG 1 falls back to the first valid of II, I, III and Lead changed ends after exactly 10 s", () => {
    const first = advanceEcg(FRESH_ECG, input(off("limb3")), 0);
    expect(first.shown).toBe("II");
    const lost = advanceEcg(first, input(off("limb3", "RA")), 2000);
    expect(lost.shown).toBe("III");
    expect(lost.leadChangedUntil).toBe(2000 + LEAD_CHANGED_MS);
    const before = advanceEcg(lost, input(off("limb3", "RA")), 2000 + LEAD_CHANGED_MS - 1);
    expect(before.leadChangedUntil).toBe(12_000);
    const after = advanceEcg(lost, input(off("limb3", "RA")), 2000 + LEAD_CHANGED_MS);
    expect(after.leadChangedUntil).toBeUndefined();
    expect(after.shown).toBe("III");
  });

  it("B8-ECG-005 the row returns to the set lead when it is valid again and shows Lead changed for 10 s again", () => {
    const first = advanceEcg(FRESH_ECG, input(off("limb3")), 0);
    const lost = advanceEcg(first, input(off("limb3", "RA")), 2000);
    const back = advanceEcg(lost, input(off("limb3")), 30_000);
    expect(back.shown).toBe("II");
    expect(back.leadChangedUntil).toBe(40_000);
  });

  it("B8-ECG-005 OQ-1442 the first lead after no lead is not a switch: a fallback lead shows without Lead changed", () => {
    const state = advanceEcg(FRESH_ECG, input(off("limb3", "RA")), 0);
    expect(state.shown).toBe("III");
    expect(state.leadChangedUntil).toBeUndefined();
  });

  it("B8-ECG-006 a lead chosen in the menu is the new lead of ECG 1 in the same look", () => {
    const first = advanceEcg(FRESH_ECG, input(LIMB5, { lead: "II" }), 0);
    const chosen = advanceEcg(first, input(LIMB5, { lead: "aVL" }), 500);
    expect(chosen.shown).toBe("aVL");
    expect(chosen.validSince).toBe(0);
  });
});

describe("MonitorB8 ECG channel: the heart rate", () => {
  it("B8-ECG-022 the first value appears 5 s after ECG 1 becomes valid and not before", () => {
    const early = beating(1000, 4000);
    expect(advanceEcg(early, input(), 4999).hr).toBeUndefined();
    expect(advanceEcg(early, input(), 4999).hrReady).toBe(false);
    const ready = advanceEcg(early, input(), 5000);
    expect(ready.hrReady).toBe(true);
    expect(ready.hr).toBe(60);
  });

  it("B8-ECG-021 each QRS after the first value redraws the HR from the last intervals", () => {
    const state = beating(1000, 5000);
    expect(state.hr).toBe(60);
    const faster = advanceEcg(onQrs(state, 5500), input(), 5500);
    expect(faster.hr).toBe(Math.round(60_000 / ((1000 * 4 + 500) / 5)));
  });

  it("B8-ECG-023 OQ-1443 ECG 1 valid and no QRS for 6 s: the value reads 0 from exactly 6 s and returns from the intervals of the new QRS only", () => {
    const state = beating(1000, 5000);
    expect(advanceEcg(state, input(), 10_999).hr).toBe(60);
    const quiet = advanceEcg(state, input(), 11_000);
    expect(quiet.hr).toBe(0);
    expect(quiet.beating).toBe(false);
    const first = advanceEcg(onQrs(quiet, 12_000), input(), 12_000);
    expect(first.hr).toBe(0);
    expect(first.beating).toBe(true);
    const back = advanceEcg(onQrs(first, 12_750), input(), 12_750);
    expect(back.hr).toBe(80);
  });

  it("B8-ECG-023 OQ-1443 the pause is no interval: 80/min after 120 s of asystole reads 80 from the second QRS, never a low rate", () => {
    let state = advanceEcg(beating(1000, 5000), input(), 125_000);
    expect(state.hr).toBe(0);
    const shown: (number | undefined)[] = [];
    for (let at = 125_000; at <= 125_000 + 750 * 8; at += 750) {
      state = advanceEcg(onQrs(state, at), input(), at);
      shown.push(state.hr);
    }
    expect(shown).toEqual([0, 80, 80, 80, 80, 80, 80, 80, 80]);
  });

  it("B8-ECG-023 a rhythm without QRS events gives no value until 5 s and 0 from 6 s after ECG 1 became valid", () => {
    const state = advanceEcg(FRESH_ECG, input(), 0);
    expect(advanceEcg(state, input(), 5000).hr).toBeUndefined();
    expect(advanceEcg(state, input(), 5999).hr).toBeUndefined();
    expect(advanceEcg(state, input(), 6000).hr).toBe(0);
  });

  it("B8-ECG-026 a lead that is lost clears the value in the same look and the HR starts again after 5 s of the next valid lead", () => {
    const state = beating(1000, 5000);
    const lost = advanceEcg(state, input(off("limb5", "RA", "LA", "LL")), 5500);
    expect(lost.hr).toBeUndefined();
    expect(lost.beating).toBe(false);
    const back = advanceEcg(lost, input(), 20_000);
    expect(back.hr).toBeUndefined();
    expect(advanceEcg(back, input(), 24_999).hr).toBeUndefined();
    expect(advanceEcg(onQrs(back, 21_000), input(), 25_000).hr).toBeUndefined();
    expect(advanceEcg(onQrs(onQrs(back, 21_000), 22_000), input(), 25_000).hr).toBe(60);
  });

  it("B8-ECG-021 a QRS while ECG 1 is not valid counts for nothing", () => {
    const state = advanceEcg(FRESH_ECG, input(off("limb5", "RA", "LA", "LL")), 0);
    expect(state.shown).toBeUndefined();
    expect(onQrs(state, 1000)).toBe(state);
  });
});

describe("MonitorB8 ECG channel: the source of AUTO", () => {
  it("B8-ECG-024 OQ-1443 AUTO takes the pulse rate at once when ECG 1 is not valid and the SpO2 measurement has one", () => {
    const state = beating(1000, 5000);
    const lost = advanceEcg(state, input(off("limb5", "RA", "LL"), { pr: true }), 6000);
    expect(lost.autoPleth).toBe(true);
  });

  it("B8-ECG-024 OQ-1443 AUTO stays on the ECG while ECG 1 is not valid and there is no pulse rate: no source gives a value", () => {
    const lost = advanceEcg(beating(1000, 5000), input(off("limb5", "RA", "LL")), 6000);
    expect(lost.autoPleth).toBe(false);
  });

  it("B8-ECG-024 OQ-1443 AUTO changes back to the ECG exactly 5 s after ECG 1 is valid again", () => {
    const lost = advanceEcg(
      beating(1000, 5000),
      input(off("limb5", "RA", "LL"), { pr: true }),
      6000,
    );
    const valid = advanceEcg(lost, input(LIMB5, { pr: true }), 20_000);
    expect(valid.autoPleth).toBe(true);
    expect(advanceEcg(valid, input(LIMB5, { pr: true }), 24_999).autoPleth).toBe(true);
    expect(advanceEcg(valid, input(LIMB5, { pr: true }), 25_000).autoPleth).toBe(false);
  });
});

describe("MonitorB8 ECG channel: deadlines", () => {
  it("B8-ECG-022 B8-ECG-023 the channel asks to be looked at when the first value and the 6 s without a QRS are due", () => {
    const state = advanceEcg(FRESH_ECG, input(), 0);
    expect(ecgDeadline(state)).toBe(5000);
    const ready = advanceEcg(state, input(), 5000);
    expect(ecgDeadline(ready)).toBe(6000);
    expect(ecgDeadline(advanceEcg(ready, input(), 6000))).toBeUndefined();
  });

  it("B8-ECG-005 B8-ECG-024 Lead changed and the return of AUTO are deadlines too", () => {
    const first = advanceEcg(FRESH_ECG, input(off("limb3")), 0);
    const lost = advanceEcg(first, input(off("limb3", "RA")), 2000);
    expect(ecgDeadline({ ...lost, hrReady: true, hr: 0 })).toBe(12_000);
    expect(
      ecgDeadline({ ...lost, hrReady: true, hr: 0, leadChangedUntil: undefined, autoPleth: true }),
    ).toBe(5000);
  });

  it("B8-ECG-023 a channel without a lead has no deadline", () => {
    expect(ecgDeadline(FRESH_ECG)).toBeUndefined();
  });
});
