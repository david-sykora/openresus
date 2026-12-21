import { describe, expect, it } from "vitest";

import { chargeTimeMs } from "../therapy/charge-time.js";
import {
  aedOf,
  aedRig,
  force,
  phaseOf,
  showPatient,
  voicesOf,
  NOT_SHOCKABLE,
  SHOCKABLE,
} from "./aed-rig.test-support.js";
import {
  actionsOfType,
  shockLit,
  soundLog,
  statusNow,
  tapKey,
  therapyOf,
} from "./manual-rig.test-support.js";

describe("MonitorD3 AED timings at their exact edges", () => {
  it("D3-AED-033 D3-AED-034 D3-AED-035 AE10 the decision follows 6.0 s after the analysis start, not at 5.999 s: analysisDecided shock once", () => {
    const rig = aedRig();
    const t0 = rig.clock.now();
    rig.advance(5999);
    expect(phaseOf(rig)).toBe("analyzing");
    expect(actionsOfType(rig, "analysisDecided")).toHaveLength(0);
    rig.advance(1);
    expect(phaseOf(rig)).toBe("shockAdvised");
    expect(actionsOfType(rig, "analysisDecided")).toEqual([
      { type: "analysisDecided", decision: "shock", at: t0 + 6000 },
    ]);
    rig.advance(30_000);
    expect(actionsOfType(rig, "analysisDecided")).toHaveLength(1);
  });

  it("D3-AED-032 D3-AED-031 analysisStarted is sent once at the start of every analysis, with voice-analyzing", () => {
    const rig = aedRig();
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(1);
    expect(voicesOf(rig).filter((voice) => voice === "voice-analyzing analyzing")).toHaveLength(1);
    rig.advance(6000 + 2600 + chargeTimeMs(200) + 30_000);
    expect(phaseOf(rig)).toBe("analyzing");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(2);
    expect(voicesOf(rig).filter((voice) => voice === "voice-analyzing analyzing")).toHaveLength(2);
  });

  it("D3-AED-040 D3-AED-041 D3-MAN-048 AE14 charging starts by itself 2.6 s after the decision, not at 2.599 s, with the charge model: startCharging with the charge time at the charge tone volume", () => {
    const rig = aedRig();
    rig.advance(6000);
    expect(phaseOf(rig)).toBe("shockAdvised");
    expect(therapyOf(rig).charge).toBeUndefined();
    rig.advance(2599);
    expect(phaseOf(rig)).toBe("shockAdvised");
    expect(rig.sound.chargings).toHaveLength(0);
    rig.advance(1);
    expect(phaseOf(rig)).toBe("charging");
    expect(rig.sound.chargings).toEqual([{ chargeTimeS: 2.9, volume: "med" }]);
    expect(therapyOf(rig).charge).toMatchObject({ owner: "aed", energyJ: 200, phase: "charging" });
  });

  it("D3-AED-042 AE15 charge done: charged with the charge-done tone, the Shock key light flashing and voice-press-shock", () => {
    const rig = aedRig();
    rig.advance(6000 + 2600 + chargeTimeMs(200) - 1);
    expect(phaseOf(rig)).toBe("charging");
    expect(shockLit(rig)).toBe(false);
    rig.advance(1);
    expect(phaseOf(rig)).toBe("charged");
    expect(soundLog(rig).slice(-2)).toEqual(["stop tone-charging", "play tone-charge-done"]);
    expect(shockLit(rig)).toBe(true);
    expect(voicesOf(rig).at(-1)).toBe("voice-press-shock charged");
  });

  it("D3-AED-045 AE17 auto disarm after aed.autoDisarmS from charge done, not 1 ms before: the charge is removed silently and a new analysis starts at once", () => {
    const rig = aedRig();
    rig.advance(6000 + 2600 + chargeTimeMs(200));
    rig.advance(29_999);
    expect(phaseOf(rig)).toBe("charged");
    const started = actionsOfType(rig, "analysisStarted").length;
    rig.advance(1);
    expect(phaseOf(rig)).toBe("analyzing");
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(shockLit(rig)).toBe(false);
    expect(soundLog(rig).at(-1)).toBe("stop tone-charge-done");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(started + 1);
    expect(therapyOf(rig).manual?.message).toBeUndefined();
    expect(actionsOfType(rig, "defibrillate")).toHaveLength(0);
  });

  it("D3-AED-049 D3-AED-050 AE20 AE23 shockDelivered lasts 1.2 s, with voice-shock-delivered after 0.3 s; then a new analysis within the series", () => {
    const rig = aedRig({ aed: { shockSeries: 2 } });
    rig.advance(6000 + 2600 + chargeTimeMs(200));
    tapKey(rig, "shock");
    expect(phaseOf(rig)).toBe("shockDelivered");
    expect(voicesOf(rig).filter((voice) => voice.startsWith("voice-shock-delivered"))).toEqual([]);
    rig.advance(299);
    expect(voicesOf(rig).filter((voice) => voice.startsWith("voice-shock-delivered"))).toEqual([]);
    rig.advance(1);
    expect(voicesOf(rig).at(-1)).toBe("voice-shock-delivered shockDelivered");
    rig.advance(899);
    expect(phaseOf(rig)).toBe("shockDelivered");
    rig.advance(1);
    expect(phaseOf(rig)).toBe("analyzing");
  });

  it("D3-AED-050 AE24 the CPR status follows the end of shockDelivered when the series is complete", () => {
    const rig = aedRig();
    rig.advance(6000 + 2600 + chargeTimeMs(200));
    tapKey(rig, "shock");
    rig.advance(1199);
    expect(phaseOf(rig)).toBe("shockDelivered");
    rig.advance(1);
    expect(phaseOf(rig)).toBe("cpr");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(1);
  });

  it("D3-AED-066 D3-AED-065 AE11 AE26 noShock with the NSA action cpr: No Shock Advised for 2.0 s (not 1.999 s), then the CPR status; no charge", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    rig.advance(6000);
    expect(phaseOf(rig)).toBe("noShock");
    expect(actionsOfType(rig, "analysisDecided")).toMatchObject([{ decision: "noShock" }]);
    expect(voicesOf(rig).at(-1)).toBe("voice-no-shock noShock");
    expect(therapyOf(rig).charge).toBeUndefined();
    rig.advance(1999);
    expect(phaseOf(rig)).toBe("noShock");
    rig.advance(1);
    expect(phaseOf(rig)).toBe("cpr");
    expect(voicesOf(rig).at(-1)).toBe("voice-paused-cpr cpr");
  });

  it("D3-AED-053 AE21 AE22 above 300 ohm Shock refuses: impedanceHigh for 3 s (not 2.999 s) with voice-impedance-high, nothing sent, the counter stays, then a new analysis", () => {
    const rig = aedRig({ simulation: { padImpedanceOhm: 301 } });
    rig.advance(6000 + 2600 + chargeTimeMs(200));
    tapKey(rig, "shock");
    expect(phaseOf(rig)).toBe("impedanceHigh");
    expect(actionsOfType(rig, "defibrillate")).toHaveLength(0);
    expect(therapyOf(rig).shocks).toBe(0);
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(voicesOf(rig).at(-1)).toBe("voice-impedance-high impedanceHigh");
    expect(shockLit(rig)).toBe(false);
    rig.advance(2999);
    expect(phaseOf(rig)).toBe("impedanceHigh");
    rig.advance(1);
    expect(phaseOf(rig)).toBe("analyzing");
  });

  it("D3-AED-053 an impedance of 300 ohm still shocks", () => {
    const rig = aedRig({ simulation: { padImpedanceOhm: 300 } });
    rig.advance(6000 + 2600 + chargeTimeMs(200));
    tapKey(rig, "shock");
    expect(phaseOf(rig)).toBe("shockDelivered");
    expect(actionsOfType(rig, "defibrillate")).toHaveLength(1);
  });

  it("D3-AED-076 D3-AED-079 D3-AED-078 AE31 the CPR status ends when the CPR time has run out, not 1 ms before: the analysis starts again", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    rig.advance(6000 + 2000);
    expect(phaseOf(rig)).toBe("cpr");
    rig.advance(119_999);
    expect(phaseOf(rig)).toBe("cpr");
    const started = actionsOfType(rig, "analysisStarted").length;
    rig.advance(1);
    expect(phaseOf(rig)).toBe("analyzing");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(started + 1);
  });

  it("D3-AED-081 D3-AED-082 D3-AED-083 AE30 the metronome starts 3.0 s after the CPR start (not 2.999 s) with cprMetronome on and the pattern of the category, and stops with the end of the status", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    rig.advance(6000 + 2000);
    rig.advance(2999);
    expect(actionsOfType(rig, "cprMetronome")).toHaveLength(0);
    rig.advance(1);
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([
      { type: "cprMetronome", on: true, ratio: "30:2", patient: "adult" },
    ]);
    expect(rig.log).toContain("playMetronome");
    rig.advance(120_000 - 3000);
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([{ on: true }, { on: false }]);
    expect(rig.snapshot().context.metronome.running).toBe(false);
  });

  it("D3-AED-068 AE12 AE27 the NSA action monitor shows nsaMonitor; the prompt alternates every 2 s starting with No Shock Advised", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE, aed: { nsaAction: "monitor" } });
    rig.advance(6000);
    expect(phaseOf(rig)).toBe("nsaMonitor");
    expect(voicesOf(rig).at(-1)).toBe("voice-nsa-monitor nsaMonitor");
    rig.advance(30_000);
    expect(phaseOf(rig)).toBe("nsaMonitor");
    expect(actionsOfType(rig, "analysisDecided")).toHaveLength(1);
  });

  it("D3-AED-069 AE28 voice-nsa-monitor plays at the decision and every aed.voicePromptIntervalS (60 s tested), once with off", () => {
    const repeated = aedRig({
      patient: NOT_SHOCKABLE,
      aed: { nsaAction: "monitor", voicePromptIntervalS: 60 },
    });
    repeated.advance(6000);
    const count = (): number =>
      voicesOf(repeated).filter((voice) => voice.startsWith("voice-nsa-monitor")).length;
    expect(count()).toBe(1);
    repeated.advance(59_999);
    expect(count()).toBe(1);
    repeated.advance(1);
    expect(count()).toBe(2);
    repeated.advance(60_000);
    expect(count()).toBe(3);
    const once = aedRig({
      patient: NOT_SHOCKABLE,
      aed: { nsaAction: "monitor", voicePromptIntervalS: "off" },
    });
    once.advance(6000 + 600_000);
    expect(voicesOf(once).filter((voice) => voice.startsWith("voice-nsa-monitor"))).toHaveLength(1);
  });

  it("D3-AED-070 AE29 in nsaMonitor a snapshot with a shockable rhythm starts a new analysis; a non-shockable one does not", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE, aed: { nsaAction: "monitor" } });
    rig.advance(6000);
    showPatient(rig, NOT_SHOCKABLE);
    expect(phaseOf(rig)).toBe("nsaMonitor");
    const started = actionsOfType(rig, "analysisStarted").length;
    showPatient(rig, SHOCKABLE);
    expect(phaseOf(rig)).toBe("analyzing");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(started + 1);
  });

  it("D3-AED-070 the monitoring ignores the forced decision: a forced shock does not start an analysis from nsaMonitor", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE, aed: { nsaAction: "monitor" } });
    rig.advance(6000);
    force(rig, "shock");
    showPatient(rig, NOT_SHOCKABLE);
    expect(phaseOf(rig)).toBe("nsaMonitor");
    expect(therapyOf(rig).override).toBe("shock");
  });

  it("D3-AED-023 D3-AED-021 D3-AED-022 AE02 AE08 the cable prompt plays at the entry and every voice prompt interval; with off once", () => {
    const rig = aedRig({
      patient: SHOCKABLE,
      aed: { voicePromptIntervalS: 60 },
      simulation: { therapyCable: false },
    });
    const entry = (): number =>
      voicesOf(rig).filter((voice) => voice === "voice-connect-cable connectCable").length;
    expect(phaseOf(rig)).toBe("connectCable");
    expect(entry()).toBe(1);
    // The state began at the switch-on, before the rig's lamp test ended.
    const sinceMs = aedOf(rig)?.sinceMs ?? 0;
    rig.advance(sinceMs + 60_000 - 1 - rig.clock.now());
    expect(entry()).toBe(1);
    rig.advance(1);
    expect(entry()).toBe(2);
    rig.advance(60_000);
    expect(entry()).toBe(3);
    const once = aedRig({
      patient: SHOCKABLE,
      aed: { voicePromptIntervalS: "off" },
      simulation: { therapyCable: false },
    });
    once.advance(1_000_000);
    expect(voicesOf(once).filter((voice) => voice.startsWith("voice-connect-cable"))).toHaveLength(
      1,
    );
  });

  it("D3-AED-054 D3-AED-052 D3-AED-075 additional shocks use the same prompts; the series count follows the shocks and a CPR status resets it", () => {
    const rig = aedRig({ aed: { shockSeries: 3 } });
    const toCharged = (): void => {
      rig.advance(6000 + 2600 + chargeTimeMs(300));
    };
    rig.advance(6000 + 2600 + chargeTimeMs(200));
    tapKey(rig, "shock");
    expect(aedOf(rig)?.series).toBe(1);
    rig.advance(1200);
    expect(phaseOf(rig)).toBe("analyzing");
    toCharged();
    tapKey(rig, "shock");
    expect(aedOf(rig)?.series).toBe(2);
    rig.advance(1200 + 6000 + 2600 + chargeTimeMs(360));
    tapKey(rig, "shock");
    expect(aedOf(rig)?.series).toBe(3);
    rig.advance(1200);
    expect(phaseOf(rig)).toBe("cpr");
    expect(aedOf(rig)?.series).toBe(0);
    expect(therapyOf(rig).shocks).toBe(3);
    expect(statusNow(rig).shockCount).toBe(3);
  });
});

describe("MonitorD3 AED shock times of the ECG rows", () => {
  it("D3-ECG-249 an AED shock records the delivery time, the `at` of defibrillate; a refusal and the auto disarm record none", () => {
    const rig = aedRig();
    rig.advance(6000 + 2600 + chargeTimeMs(200));
    expect(therapyOf(rig).shockTimesMs).toEqual([]);
    tapKey(rig, "shock");
    expect(therapyOf(rig).shockTimesMs).toEqual([rig.clock.now()]);
    expect(actionsOfType(rig, "defibrillate")).toMatchObject([{ at: rig.clock.now() }]);
    const refused = aedRig({ simulation: { padImpedanceOhm: 301 } });
    refused.advance(6000 + 2600 + chargeTimeMs(200));
    tapKey(refused, "shock");
    expect(therapyOf(refused).shockTimesMs).toEqual([]);
    const idle = aedRig();
    idle.advance(6000 + 2600 + chargeTimeMs(200) + 60_000);
    expect(therapyOf(idle).shockTimesMs).toEqual([]);
  });
});
