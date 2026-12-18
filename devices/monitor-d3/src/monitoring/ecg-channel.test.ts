import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import {
  FRESH_ECG,
  HEART_MS,
  LEARNING_MS,
  advanceEcg,
  ecgDeadline,
  isHeartOn,
  isLearning,
  onQrs,
  relearn,
} from "./ecg-channel.js";
import { initialEcgSettings } from "./ecg-settings.js";
import { displayedRateOf, heartRateOf } from "./heart-rate.js";
import { cabledPatient } from "./patient.test-support.js";

import type { EcgChannel, EcgLook } from "./ecg-channel.js";
import type { EcgSettings } from "./ecg-settings.js";

/** What a test changes in the look. */
interface LookChange {
  readonly settings?: Partial<EcgSettings>;
  readonly set?: "none" | "limb3" | "limb5";
  readonly off?: readonly ("RA" | "LA" | "LL")[];
  readonly pads?: boolean;
  readonly therapyCable?: boolean;
  readonly category?: "adult" | "pediatric";
}

/** A look with a 3-wire cable on and every electrode on, or with changes. */
function lookWith(change: LookChange = {}): EcgLook {
  const settings = { ...initialEcgSettings(monitorD3FactoryProfile), ...change.settings };
  return {
    sources: {
      leads: { set: change.set ?? "limb3", off: [...(change.off ?? [])] },
      padsOnPatient: change.pads ?? false,
      therapyCable: change.therapyCable ?? false,
    },
    settings,
    category: change.category ?? "adult",
    patient: cabledPatient(),
    rowHeights: [129, undefined],
  };
}

/** The channel at a time after a look, with QRS complexes every `intervalMs` from `fromMs` to `toMs`. */
function beating(
  state: EcgChannel,
  look: EcgLook,
  fromMs: number,
  toMs: number,
  intervalMs = 1000,
): EcgChannel {
  let channel = state;
  for (let at = fromMs; at <= toMs; at += intervalMs) {
    channel = onQrs(advanceEcg(channel, look, at), at, at).state;
  }
  return advanceEcg(channel, look, toMs);
}

describe("MonitorD3 ECG source states and the first relearn", () => {
  it("D3-ECG-050 EC05 the source becoming valid the first time after switch-on starts a relearn with an HR hold", () => {
    const state = advanceEcg(FRESH_ECG, lookWith(), 1000);
    expect(state.valid1).toBe(true);
    expect(state).toMatchObject({
      learningSince: 1000,
      learningUntil: 1000 + LEARNING_MS,
      holdUntil: 9000,
      learning: true,
    });
  });

  it("D3-ECG-050 a source that is not valid at switch-on starts no relearn; it starts one when it becomes valid", () => {
    const invalid = advanceEcg(FRESH_ECG, lookWith({ set: "none" }), 0);
    expect(invalid.valid1).toBe(false);
    expect(invalid.learning).toBe(false);
    const valid = advanceEcg(invalid, lookWith(), 7000);
    expect(valid).toMatchObject({ valid1: true, learningSince: 7000, holdUntil: 15_000 });
  });

  it("D3-ECG-064 EC05 a lead-off ends in the frame the source is valid again: the relearn with an HR hold starts in that frame", () => {
    let state = advanceEcg(FRESH_ECG, lookWith(), 0);
    state = advanceEcg(state, lookWith({ off: ["LL"] }), 20_000);
    expect(state.valid1).toBe(false);
    expect(state.learning).toBe(false);
    state = advanceEcg(state, lookWith(), 21_000);
    expect(state).toMatchObject({
      valid1: true,
      learningSince: 21_000,
      holdUntil: 29_000,
      learning: true,
    });
  });

  it("D3-ECG-060 EC06 an ECG1 source that stops being valid clears the HR and the beats at once", () => {
    const look = lookWith();
    let state = beating(FRESH_ECG, look, 0, 12_000);
    expect(state.hr).toBe(60);
    state = advanceEcg(state, lookWith({ off: ["RA"] }), 12_500);
    expect(state).toMatchObject({ valid1: false, hr: undefined, beats: [], lastQrsAt: undefined });
  });

  it("D3-ECG-001 the pads source is valid only with the pads cable and the pads on the patient", () => {
    const padsLook = (cable: boolean, pads: boolean): EcgLook =>
      lookWith({ settings: { ecg1: "pads" }, therapyCable: cable, pads });
    expect(advanceEcg(FRESH_ECG, padsLook(true, true), 0).valid1).toBe(true);
    expect(advanceEcg(FRESH_ECG, padsLook(false, true), 0).valid1).toBe(false);
    expect(advanceEcg(FRESH_ECG, padsLook(true, false), 0).valid1).toBe(false);
  });
});

describe("MonitorD3 relearn triggers and timers", () => {
  const settled = (): EcgChannel => {
    const state = beating(FRESH_ECG, lookWith(), 0, 40_000);
    expect(state.learning).toBe(false);
    return state;
  };

  it("D3-ECG-050 D3-ECG-052 EC01 EC02 an ECG1 lead change starts a relearn with an HR hold: no HR for 8 s, then the next value", () => {
    const look = lookWith();
    let state = settled();
    expect(state.hr).toBe(60);
    const changed = lookWith({ settings: { ecg1: "III" } });
    state = advanceEcg(state, changed, 41_000);
    expect(state).toMatchObject({
      learningSince: 41_000,
      holdUntil: 49_000,
      hr: undefined,
      learning: true,
    });
    state = beating(state, changed, 41_500, 48_999);
    expect(state.hr).toBeUndefined();
    state = beating(state, changed, 49_000, 49_000);
    expect(state.hr).toBe(60);
    expect(look.settings.ecg1).toBe("II");
  });

  it("D3-ECG-050 D3-ECG-052 EC07 a category change, Paced and Arrhythmia on start a relearn without an HR hold: the HR stays", () => {
    const base = lookWith();
    const state = settled();
    const category = advanceEcg(state, lookWith({ category: "pediatric" }), 41_000);
    expect(category).toMatchObject({ learningSince: 41_000, holdUntil: state.holdUntil, hr: 60 });
    const paced = advanceEcg(state, lookWith({ settings: { paced: true } }), 41_000);
    expect(paced).toMatchObject({ learningSince: 41_000, hr: 60 });
    const arrhythmia = advanceEcg(state, lookWith({ settings: { arrhythmia: true } }), 41_000);
    expect(arrhythmia).toMatchObject({ learningSince: 41_000, hr: 60 });
    expect(base.settings.arrhythmia).toBe(false);
  });

  it("D3-ECG-050 EC07 Arrhythmia switched off, Paced back to No and other settings start no relearn; Arrhythmia on does", () => {
    let state = advanceEcg(settled(), lookWith({ settings: { arrhythmia: true } }), 41_000);
    state = advanceEcg(state, lookWith({ settings: { arrhythmia: false } }), 70_000);
    expect(state.learningSince).toBe(41_000);
    state = advanceEcg(
      state,
      lookWith({ settings: { gain1: "x4", qrsVolume: 7, sweepMmPerS: 50 } }),
      71_000,
    );
    expect(state.learningSince).toBe(41_000);
  });

  it("D3-ECG-050 EC07 Relearn Arrh. and a delivered shock start a relearn without an HR hold", () => {
    const state = settled();
    const again = relearn(state, 50_000, false);
    expect(again).toMatchObject({
      learningSince: 50_000,
      learningUntil: 65_000,
      hr: 60,
      holdUntil: state.holdUntil,
    });
  });

  it("D3-ECG-051 EC08 Learning ECG shows for 15 s from the last trigger: 14 999 ms yes, 15 000 ms no", () => {
    const state = relearn(settled(), 50_000, false);
    expect(isLearning(state, 64_999)).toBe(true);
    expect(isLearning(state, 65_000)).toBe(false);
    expect(advanceEcg(state, lookWith(), 64_999).learning).toBe(true);
    expect(advanceEcg(state, lookWith(), 65_000).learning).toBe(false);
  });

  it("D3-ECG-051 a new trigger restarts the 15 s", () => {
    let state = relearn(settled(), 50_000, false);
    state = relearn(state, 60_000, false);
    expect(isLearning(state, 74_999)).toBe(true);
    expect(isLearning(state, 75_000)).toBe(false);
    expect(state.learningSince).toBe(60_000);
  });

  it("D3-ECG-052 EC09 the HR hold ends 8 s after its trigger: 7 999 ms no HR, 8 000 ms the HR again; a new hold trigger restarts the 8 s", () => {
    const look = lookWith();
    let state = beating(FRESH_ECG, look, 0, 5000);
    const held = relearn(state, 5000, true);
    expect(held.holdUntil).toBe(13_000);
    state = beating(held, look, 6000, 12_999);
    expect(state.hr).toBeUndefined();
    state = beating(state, look, 13_000, 13_000);
    expect(state.hr).toBe(60);
    const restarted = relearn(relearn(state, 20_000, true), 24_000, true);
    expect(restarted.holdUntil).toBe(32_000);
  });

  it("D3-ECG-043 EC10 no HR after 4 s without a QRS: 3 999 ms the value stays, 4 000 ms no value, until the next QRS and the next second", () => {
    const look = lookWith();
    let state = beating(FRESH_ECG, look, 0, 20_000);
    expect(state.hr).toBe(60);
    expect(advanceEcg(state, look, 23_999).hr).toBe(60);
    state = advanceEcg(state, look, 24_000);
    expect(state.hr).toBeUndefined();
    state = onQrs(advanceEcg(state, look, 24_500), 24_500, 24_500).state;
    state = advanceEcg(state, look, 25_000);
    expect(state.hr).toBe(60);
  });

  it("D3-ECG-043 a rhythm without QRS events (asystole, fibrillation) shows no value: no beat, no HR", () => {
    const state = advanceEcg(FRESH_ECG, lookWith(), 30_000);
    expect(state.hr).toBeUndefined();
    expect(advanceEcg(state, lookWith(), 60_000).hr).toBeUndefined();
  });

  it("D3-ECG-041 the displayed value is redrawn each second: QRS complexes in the middle of a second change it at the next whole second", () => {
    const look = lookWith();
    let state = beating(FRESH_ECG, look, 0, 12_000);
    expect(state.hr).toBe(60);
    for (let at = 12_100; at <= 12_800; at += 100) {
      state = onQrs(advanceEcg(state, look, at), at, at).state;
    }
    expect(advanceEcg(state, look, 12_900).hr).toBe(60);
    const next = advanceEcg(state, look, 13_000);
    expect(next.hr).toBe(displayedRateOf(heartRateOf(state.beats), false));
    expect(next.hr).not.toBe(60);
    expect(next.hrSecond).toBe(13);
  });

  it("D3-ECG-042 an HR outside the display range shows no value: 400 bpm for Adu, 350 bpm for Ped", () => {
    const look = lookWith();
    const state = beating(FRESH_ECG, look, 0, 12_000, 150);
    expect(state.hr).toBeUndefined();
    const ped = beating(FRESH_ECG, lookWith({ category: "pediatric" }), 0, 12_000, 171);
    expect(ped.hr).toBeUndefined();
    const edge = beating(FRESH_ECG, lookWith({ category: "pediatric" }), 0, 12_000, 172);
    expect(edge.hr).toBe(349);
  });

  it("D3-ECG-044 the HR comes only from ECG1: no beat while ECG1 is invalid, and no pulse rate is read", () => {
    const state = advanceEcg(FRESH_ECG, lookWith({ off: ["LL"] }), 0);
    const result = onQrs(state, 1000, 1000);
    expect(result.drives).toBe(false);
    expect(result.state).toBe(state);
    expect(advanceEcg(result.state, lookWith({ off: ["LL"] }), 20_000).hr).toBeUndefined();
  });
});

describe("MonitorD3 heart symbol", () => {
  it("D3-ECG-045 the heart is drawn for 200 ms at each QRS that drives the HR: 199 ms yes, 200 ms no", () => {
    const look = lookWith();
    const state = onQrs(advanceEcg(FRESH_ECG, look, 1000), 1000, 1000).state;
    expect(HEART_MS).toBe(200);
    expect(state.heart).toBe(true);
    expect(isHeartOn(state, 1199)).toBe(true);
    expect(isHeartOn(state, 1200)).toBe(false);
    expect(advanceEcg(state, look, 1200).heart).toBe(false);
  });

  it("D3-ECG-045 the heart is not drawn for a QRS while ECG1 is invalid, and an invalid source ends it", () => {
    const state = onQrs(advanceEcg(FRESH_ECG, lookWith(), 1000), 1000, 1000).state;
    const invalid = advanceEcg(state, lookWith({ off: ["RA"] }), 1100);
    expect(invalid.heart).toBe(false);
  });
});

describe("MonitorD3 channel deadlines", () => {
  it("EC08 EC09 EC10 the next edge is the earliest of the heart, the hold, the 4 s without QRS, the relearn and the next HR second", () => {
    const look = lookWith();
    let state = beating(FRESH_ECG, look, 0, 12_345);
    expect(ecgDeadline(state, 12_345)).toBe(13_000);
    state = onQrs(state, 12_345, 12_345).state;
    expect(ecgDeadline(state, 12_345)).toBe(12_545);
  });

  it("EC08 EC09 a source that is not valid has the relearn and hold deadlines only; nothing is due when nothing runs", () => {
    expect(ecgDeadline(FRESH_ECG, 0)).toBeUndefined();
    const state = relearn(FRESH_ECG, 100, true);
    expect(ecgDeadline(state, 100)).toBe(8100);
    expect(ecgDeadline(state, 9000)).toBe(15_100);
    expect(ecgDeadline(state, 16_000)).toBeUndefined();
  });
});
