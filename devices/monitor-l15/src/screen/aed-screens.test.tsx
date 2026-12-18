import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { AED_PROFILE, ADVISORY_PROFILE } from "../machine/aed-rig.test-support.js";
import { powerOn, send, snapshotOf } from "../machine/harness.test-support.js";
import { deriveLeds, ledOf, selectScreen } from "../machine/index.js";
import { tap } from "../machine/therapy-rig.test-support.js";
import { patientInRhythm } from "../therapy/rhythms.test-support.js";
import { renderScreen } from "./screen.test-support.js";
import { THERAPY_BODY, THERAPY_LINES } from "./therapy-layout.js";
import { TEXT_STYLES } from "./typography.js";

import type { SetupProfile } from "../setup-profile.js";
import type { ScreenFixture } from "./screen.test-support.js";

afterEach(cleanup);

/** A screen over a device in AED mode (or advisory monitoring) with a patient in a rhythm of the catalogue. */
function aedScreen(rhythm = "vf", setup: SetupProfile = AED_PROFILE): ScreenFixture {
  const patient = patientInRhythm(rhythm);
  const fixture = renderScreen({ patient, setup });
  send(fixture.harness, { type: "patient.updated", snapshot: patient });
  powerOn(fixture.harness);
  fixture.refresh();
  return fixture;
}

function advance(fixture: ScreenFixture, ms: number): void {
  fixture.harness.clock.advanceBy(ms);
  fixture.refresh();
}

function press(fixture: ScreenFixture, control: "analyze" | "shock" | "cpr"): void {
  tap(fixture.harness, control);
  fixture.refresh();
}

function panelText(fixture: ScreenFixture): string {
  return fixture.byId("menu-panel").textContent;
}

function screenId(fixture: ScreenFixture): string | undefined {
  return selectScreen(snapshotOf(fixture.harness));
}

function toShockAdvised(): ScreenFixture {
  const fixture = aedScreen();
  press(fixture, "analyze");
  advance(fixture, 5400);
  return fixture;
}

function toCharged(): ScreenFixture {
  const fixture = toShockAdvised();
  advance(fixture, 5700 + 1000);
  return fixture;
}

function toCprStart(): ScreenFixture {
  const fixture = toCharged();
  press(fixture, "shock");
  advance(fixture, 2500);
  return fixture;
}

describe("SC-020 to SC-022 the prompts", () => {
  it("SC-020 L15-AED-011 shows Connect cable with the arrow and nothing else in the panel", () => {
    const fixture = aedScreen();
    send(fixture.harness, { type: "server.cableFault" });
    fixture.refresh();
    expect(screenId(fixture)).toBe("SC-020");
    expect(panelText(fixture)).toBe("AED ModeConnect cable");
    expect(fixture.byId("cable-arrow")).toBeDefined();
    expect(fixture.byId("picture-field")).toBeDefined();
  });

  it("SC-021 L15-AED-010 shows Connect electrodes with the two flashing pads", () => {
    const fixture = aedScreen("vf-coarse");
    send(fixture.harness, {
      type: "patient.updated",
      snapshot: {
        ...patientInRhythm("vf-coarse"),
        attachments: { ...patientInRhythm("vf-coarse").attachments, pads: false },
      },
    });
    fixture.refresh();
    expect(screenId(fixture)).toBe("SC-021");
    expect(panelText(fixture)).toBe("AED ModeConnect electrodes");
    expect(fixture.view.queryAllByTestId("electrode-pad")).toHaveLength(2);
  });

  it("SC-022 L15-AED-012 L15-AED-027 L15-SCR-128 shows Push ANALYZE as one line under the AED Mode title", () => {
    const fixture = aedScreen();
    expect(screenId(fixture)).toBe("SC-022");
    expect(panelText(fixture)).toBe("AED ModePush ANALYZE");
  });

  it("SC-022 L15-AED-028 the ANALYZE LED flashes 0.2 s on and 0.2 s off from the panel, SHOCK is dark", () => {
    const fixture = aedScreen();
    const leds = (): ReturnType<typeof deriveLeds> =>
      deriveLeds(snapshotOf(fixture.harness), fixture.harness.clock.now());
    const analyse = ledOf(leds(), "analyze");
    expect(analyse.flash).toEqual({
      onMs: 200,
      offMs: 200,
      startedAtMs: expect.any(Number) as number,
    });
    expect(analyse.lit).toBe(true);
    advance(fixture, 200);
    expect(ledOf(leds(), "analyze").lit).toBe(false);
    expect(ledOf(leds(), "shock").lit).toBe(false);
  });
});

describe("SC-023 and SC-024 the analysis", () => {
  it("SC-023 L15-AED-013 shows Analyzing now--Stand clear at the press of ANALYZE, within 0.2 s (Timings)", () => {
    const fixture = aedScreen();
    press(fixture, "analyze");
    expect(screenId(fixture)).toBe("SC-023");
    expect(panelText(fixture)).toBe("AED ModeAnalyzing now--Stand clear");
  });

  it("SC-024 L15-AED-014 shows the two lines Motion detected! and Stop motion! while the patient moves", () => {
    const fixture = aedScreen();
    press(fixture, "analyze");
    send(fixture.harness, {
      type: "patient.updated",
      snapshot: {
        ...patientInRhythm("vf"),
        flags: { ...patientInRhythm("vf").flags, motion: true },
      },
    });
    fixture.refresh();
    expect(screenId(fixture)).toBe("SC-024");
    expect(panelText(fixture)).toBe("AED ModeMotion detected!Stop motion!");
  });
});

describe("SC-025 to SC-028 the charge", () => {
  it("SC-025 L15-AED-016 shows SHOCK ADVISED!, Charging to 200J, the bar at 0J and the cancel line", () => {
    const fixture = toShockAdvised();
    expect(screenId(fixture)).toBe("SC-025");
    expect(panelText(fixture)).toBe(
      "AED ModeSHOCK ADVISED!Charging to 200J0JTo cancel, push Speed Dial",
    );
    expect(fixture.byId("charge-fill").getAttribute("width")).toBe("0");
  });

  it("SC-025 L15-AED-016 fills the bar and counts the stored energy up while charging", () => {
    const fixture = toShockAdvised();
    advance(fixture, 2850);
    expect(panelText(fixture)).toContain("100J");
    expect(fixture.byId("charge-fill").getAttribute("width")).toBe("144");
  });

  it("SC-026 L15-AED-024 shows 200J Available over the full bar for 1.0 s", () => {
    const fixture = toShockAdvised();
    advance(fixture, 5700);
    expect(screenId(fixture)).toBe("SC-026");
    expect(panelText(fixture)).toBe(
      "AED Mode200J AvailableCharging to 200J200JTo cancel, push Speed Dial",
    );
    expect(fixture.byId("charge-fill").getAttribute("width")).toBe("288");
  });

  it("SC-027 L15-AED-017 shows Stand clear! and Push SHOCK button! with the flashing triangle", () => {
    const fixture = toCharged();
    expect(screenId(fixture)).toBe("SC-027");
    expect(panelText(fixture)).toBe(
      "AED ModeStand clear!Push SHOCK button!To cancel, push Speed Dial",
    );
    const on = (): string | null => fixture.byId("shock-triangle").getAttribute("data-on");
    expect(on()).toBe("true");
    advance(fixture, 470);
    expect(on()).toBe("false");
    expect(fixture.byId("shock-symbol")).toBeDefined();
  });

  it("SC-028 L15-AED-019 shows Disarming... in the panel and in message row 2 for 3 s", () => {
    const fixture = toCharged();
    send(fixture.harness, { type: "dial.press" });
    fixture.refresh();
    expect(screenId(fixture)).toBe("SC-028");
    expect(panelText(fixture)).toBe("AED ModeDisarming...");
    expect(fixture.byId("message-area").textContent).toContain("Disarming...");
    advance(fixture, 3000);
    expect(screenId(fixture)).toBe("SC-022");
    expect(fixture.byId("message-area").textContent).not.toContain("Disarming...");
  });
});

describe("SC-029 to SC-032 after the decision", () => {
  it("SC-029 L15-AED-018 L15-AED-025 dims the screen for 0.3 s, then shows Energy delivered with the counter 1", () => {
    const fixture = toCharged();
    press(fixture, "shock");
    expect(fixture.view.queryByTestId("discharge-dim")).not.toBeNull();
    advance(fixture, 300);
    expect(fixture.view.queryByTestId("discharge-dim")).toBeNull();
    expect(screenId(fixture)).toBe("SC-029");
    expect(panelText(fixture)).toBe("AED Mode1Energy delivered");
    expect(fixture.byId("shock-counter").textContent).toBe("1");
  });

  it("SC-022 L15-AED-025 the shock counter is not shown before the first shock", () => {
    const fixture = aedScreen();
    expect(fixture.view.queryByTestId("shock-counter")).toBeNull();
  });

  it("SC-030 L15-AED-021 shows No shock advised for a rhythm that is not shockable", () => {
    const fixture = aedScreen("sinus");
    press(fixture, "analyze");
    advance(fixture, 5400);
    expect(screenId(fixture)).toBe("SC-030");
    expect(panelText(fixture)).toBe("AED ModeNo shock advised");
  });

  it("SC-031 L15-AED-020 shows Start CPR without a timer for 0.4 s with the counter and the CPR status", () => {
    const fixture = toCprStart();
    expect(screenId(fixture)).toBe("SC-031");
    expect(panelText(fixture)).toBe("AED Mode1Start CPR");
    expect(fixture.byId("message-area").textContent).toContain("CPR: Adult - No Airway 30:2");
  });

  it("SC-032 L15-AED-022 OQ-182 shows 2:00 first, then the time left of the adjusted interval once per second", () => {
    const fixture = toCprStart();
    advance(fixture, 400);
    expect(screenId(fixture)).toBe("SC-032");
    expect(panelText(fixture)).toBe("AED Mode1Start CPR2:00");
    advance(fixture, 999);
    expect(panelText(fixture)).toBe("AED Mode1Start CPR2:00");
    advance(fixture, 1);
    const leftS = (): number => {
      const endMs = snapshotOf(fixture.harness).context.therapy.cprEndAtMs ?? 0;
      return Math.ceil((endMs - fixture.harness.clock.now()) / 1000);
    };
    const shown = (): string =>
      `AED Mode1Start CPR${String(Math.floor(leftS() / 60))}:${String(leftS() % 60).padStart(2, "0")}`;
    expect(leftS()).toBeGreaterThanOrEqual(119);
    expect(panelText(fixture)).toBe(shown());
    const before = leftS();
    advance(fixture, 1000);
    expect(leftS()).toBe(before - 1);
    expect(panelText(fixture)).toBe(shown());
  });

  it("SC-032 L15-AED-022 Start CPR is centred at 0.25 and the 68 px timer digits at 0.48 of the body height", () => {
    const fixture = toCprStart();
    advance(fixture, 400);
    const label = fixture.view.getByText("Start CPR");
    const timer = fixture.view.getByText("2:00");
    expect(label.getAttribute("y")).toBe(String(THERAPY_LINES.cprLabel));
    expect(timer.getAttribute("y")).toBe(String(THERAPY_LINES.timer));
    expect(timer.getAttribute("font-size")).toBe("68");
    const bodyHeight = THERAPY_BODY.bottom - THERAPY_BODY.top;
    const centreOf = (baseline: number, capPx: number): number =>
      (baseline - capPx / 2 - THERAPY_BODY.top) / bodyHeight;
    expect(centreOf(THERAPY_LINES.cprLabel, TEXT_STYLES.panelLine.heightPx)).toBeCloseTo(0.25, 1);
    expect(centreOf(THERAPY_LINES.timer, TEXT_STYLES.panelTimer.heightPx)).toBeCloseTo(0.48, 1);
  });

  it("SC-031 L15-AED-020 Start CPR sits at the same place without the timer", () => {
    const fixture = toCprStart();
    expect(fixture.view.getByText("Start CPR").getAttribute("y")).toBe(
      String(THERAPY_LINES.cprLabel),
    );
  });

  it("SC-032 L15-AED-023 the countdown shows 0:00 at the end of the interval and Push ANALYZE follows", () => {
    const fixture = toCprStart();
    advance(fixture, 400 + 1000);
    const endMs = snapshotOf(fixture.harness).context.therapy.cprEndAtMs ?? 0;
    advance(fixture, endMs - fixture.harness.clock.now() - 1);
    expect(panelText(fixture)).toBe("AED Mode1Start CPR0:01");
    advance(fixture, 1);
    expect(screenId(fixture)).toBe("SC-022");
  });
});

describe("the energy tile and advisory monitoring", () => {
  it("L15-AED-003 the energy tile shows the energy of the next shock, empty for 1.0 s after a shock", () => {
    const fixture = aedScreen();
    expect(fixture.byId("status-bar").textContent).toContain("200J");
    const afterShock = toCharged();
    press(afterShock, "shock");
    advance(afterShock, 300);
    expect(afterShock.view.queryAllByTestId("energy-bolt")).toHaveLength(0);
    advance(afterShock, 700);
    expect(afterShock.byId("status-bar").textContent).toContain("300J");
  });

  it("L15-AED-070 advisory monitoring shows the home screen with the status row and no panel", () => {
    const fixture = aedScreen("sinus", ADVISORY_PROFILE);
    expect(screenId(fixture)).toBe("SC-004");
    expect(fixture.view.queryByTestId("menu-panel")).toBeNull();
    expect(fixture.byId("message-area").textContent).toContain("Advisory Mode-Monitoring");
  });

  it("L15-AED-072 the check-patient prompt shows in the message area for a shockable rhythm", () => {
    const fixture = aedScreen("vf", ADVISORY_PROFILE);
    expect(fixture.byId("message-area").textContent).toContain(
      "Check patient. If no pulse, push ANALYZE",
    );
  });
});
