import { cleanup } from "@solidjs/testing-library";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AED_PROFILE, forgetEffects } from "../machine/aed-rig.test-support.js";
import { powerOn, send, snapshotOf } from "../machine/harness.test-support.js";
import { chargeTimeMs, deriveLeds, ledOf } from "../machine/index.js";
import { tap } from "../machine/therapy-rig.test-support.js";
import { patientInRhythm } from "../therapy/rhythms.test-support.js";
import { renderScreen } from "./screen.test-support.js";

import type { LedId } from "../machine/index.js";
import type { ScreenFixture } from "./screen.test-support.js";

/**
 * The scripted run of the factory-default AED protocol: ANALYZE, a shock of
 * 200 J, CPR for 2:00, ANALYZE, a shock of 300 J, CPR, ANALYZE, no shock advised, CPR. Every step
 * asserts the panel, the voice, the tone, the LEDs, the message area and the actions.
 */
let fixture: ScreenFixture;

function advance(ms: number): void {
  fixture.harness.clock.advanceBy(ms);
  fixture.refresh();
}

function press(control: "analyze" | "shock"): void {
  tap(fixture.harness, control);
  fixture.refresh();
}

function panel(): string {
  return fixture.byId("menu-panel").textContent;
}

function messages(): string {
  return fixture.byId("message-area").textContent;
}

function led(id: LedId): "off" | "lit" | "flashing" {
  const state = ledOf(deriveLeds(snapshotOf(fixture.harness), fixture.harness.clock.now()), id);
  if (state.flash !== undefined) {
    return "flashing";
  }
  return state.lit ? "lit" : "off";
}

function actionTypes(): readonly string[] {
  return fixture.harness.actions.map((action) => action.type);
}

/** Runs to the end of the CPR countdown, where `Push ANALYZE` follows. */
function endCpr(): void {
  advance(400 + 1000);
  const endMs = snapshotOf(fixture.harness).context.therapy.cprEndAtMs ?? 0;
  advance(endMs - fixture.harness.clock.now());
}

/** Pushes ANALYZE for a shockable patient and charges to the energy; stops at `aed.chargeComplete`. */
function analyseAndCharge(energyJ: number): void {
  press("analyze");
  advance(5400);
  advance(chargeTimeMs(energyJ, false));
}

beforeAll(() => {
  const patient = patientInRhythm("vf");
  fixture = renderScreen({ patient, setup: AED_PROFILE });
  send(fixture.harness, { type: "patient.updated", snapshot: patient });
  powerOn(fixture.harness);
  fixture.refresh();
});

afterAll(cleanup);

describe("the factory-default AED protocol", () => {
  it("step 1 Push ANALYZE: panel, voice, flashing ANALYZE LED", () => {
    expect(panel()).toBe("AED ModePush ANALYZE");
    expect(fixture.harness.voices).toEqual(["voice-push-analyze"]);
    expect(led("analyze")).toBe("flashing");
    expect(led("shock")).toBe("off");
    expect(actionTypes()).toEqual(["powerChanged"]);
    forgetEffects(fixture.harness);
  });

  it("step 2 ANALYZE: analysis panel, voice, event, steady ANALYZE LED", () => {
    press("analyze");
    expect(panel()).toBe("AED ModeAnalyzing now--Stand clear");
    expect(fixture.harness.voices).toEqual(["voice-analyzing"]);
    expect(fixture.harness.logs.map((entry) => entry.text)).toEqual(["Analysis"]);
    expect(led("analyze")).toBe("lit");
    forgetEffects(fixture.harness);
  });

  it("step 3 decision: shock advised with 200 J, charging tone, report, ANALYZE LED off", () => {
    advance(5400);
    expect(panel()).toBe("AED ModeSHOCK ADVISED!Charging to 200J0JTo cancel, push Speed Dial");
    expect(fixture.harness.voices).toEqual(["voice-shock-advised"]);
    expect(fixture.harness.tones).toEqual(["tone-charging"]);
    expect(actionTypes()).toEqual(["analysisDecided"]);
    expect(led("analyze")).toBe("off");
    forgetEffects(fixture.harness);
  });

  it("step 4 charge complete: 200J Available, charging tone stops, then charged", () => {
    advance(5700);
    expect(panel()).toBe("AED Mode200J AvailableCharging to 200J200JTo cancel, push Speed Dial");
    expect(fixture.harness.stoppedTones).toEqual(["tone-charging"]);
    advance(1000);
    expect(panel()).toBe("AED ModeStand clear!Push SHOCK button!To cancel, push Speed Dial");
    expect(fixture.harness.voices).toEqual(["voice-stand-clear-shock"]);
    expect(fixture.harness.tones).toEqual(["tone-charged"]);
    expect(led("shock")).toBe("flashing");
    forgetEffects(fixture.harness);
  });

  it("step 5 SHOCK: 200 J delivered, reported and counted, tone and SHOCK LED off", () => {
    press("shock");
    expect(actionTypes()).toEqual(["defibrillate"]);
    expect(fixture.harness.actions[0]).toMatchObject({ energyJ: 200, shockNumber: 1 });
    expect(fixture.harness.stoppedTones).toEqual(["tone-charged"]);
    expect(led("shock")).toBe("off");
    expect(fixture.harness.logs.map((entry) => entry.text)).toEqual(["Shock 1, 200J"]);
    advance(300);
    expect(panel()).toBe("AED Mode1Energy delivered");
    forgetEffects(fixture.harness);
  });

  it("step 6 CPR: Start CPR with voice and metronome, then the countdown 2:00", () => {
    advance(2200);
    expect(panel()).toBe("AED Mode1Start CPR");
    expect(fixture.harness.voices).toEqual(["voice-start-cpr"]);
    expect(fixture.harness.actions).toEqual([
      { type: "cprMetronome", on: true, ratio: "30:2", at: expect.any(Number) as number },
    ]);
    expect(messages()).toContain("CPR: Adult - No Airway 30:2");
    expect(led("cpr")).toBe("lit");
    advance(400);
    expect(panel()).toBe("AED Mode1Start CPR2:00");
    forgetEffects(fixture.harness);
  });

  it("step 7 the end of CPR: Push ANALYZE, metronome stops, CPR LED off", () => {
    endCpr();
    expect(panel()).toBe("AED Mode1Push ANALYZE");
    expect(fixture.harness.voices).toContain("voice-push-analyze");
    expect(fixture.harness.actions).toEqual([
      { type: "cprMetronome", on: false, ratio: "30:2", at: expect.any(Number) as number },
    ]);
    expect(messages()).not.toContain("CPR:");
    expect(led("cpr")).toBe("off");
    forgetEffects(fixture.harness);
  });

  it("step 8 the second shock is 300 J and the energy tile shows it", () => {
    expect(fixture.byId("status-bar").textContent).toContain("300J");
    analyseAndCharge(300);
    expect(panel()).toBe("AED Mode1300J AvailableCharging to 300J300JTo cancel, push Speed Dial");
    advance(1000);
    forgetEffects(fixture.harness);
    press("shock");
    expect(fixture.harness.actions[0]).toMatchObject({ energyJ: 300, shockNumber: 2 });
    advance(300);
    expect(fixture.byId("shock-counter").textContent).toBe("2");
    forgetEffects(fixture.harness);
  });

  it("step 9 the rhythm changes: ANALYZE gives no shock advised and CPR follows", () => {
    advance(2500);
    endCpr();
    send(fixture.harness, { type: "patient.updated", snapshot: patientInRhythm("sinus") });
    forgetEffects(fixture.harness);
    press("analyze");
    advance(5400);
    expect(panel()).toBe("AED Mode2No shock advised");
    expect(fixture.harness.voices).toContain("voice-no-shock-advised");
    expect(actionTypes()).toContain("analysisDecided");
    expect(fixture.harness.actions).toContainEqual({
      type: "analysisDecided",
      decision: "noShock",
      at: expect.any(Number) as number,
    });
    expect(led("analyze")).toBe("off");
    advance(2300);
    expect(panel()).toBe("AED Mode2Start CPR");
    advance(400);
    expect(panel()).toBe("AED Mode2Start CPR2:00");
    expect(led("cpr")).toBe("lit");
  });
});
