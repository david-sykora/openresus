import { describe, expect, it } from "vitest";

import { ASYSTOLE_RHYTHM } from "../screen/patient.test-support.js";
import { forgetEffects, logTexts } from "./aed-rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";
import {
  inView,
  pacerMachine,
  pacerOf,
  pacingNow,
  pacingProfile,
  pacingReports,
  pressTimes,
} from "./pacer-rig.test-support.js";
import { inManual, tap } from "./therapy-rig.test-support.js";

import type { SetupProfile } from "../setup-profile.js";
import type { Harness } from "./harness.test-support.js";

/** A pacer that is on in asystole, so nothing is sensed, with the dialog showing `Current`. */
function onWith(
  pacing: Partial<SetupProfile["pacing"]>,
  label: "rate" | "current" = "rate",
): Harness {
  const harness = pacingNow({ rhythm: ASYSTOLE_RHYTHM }, { setup: pacingProfile(pacing) });
  if (label === "current") {
    tap(harness, "currentUp");
  }
  return harness;
}

describe("PC05 RATE", () => {
  it("PC05 L15-PAC-002 L15-CTL-021 RATE up and down change the rate by 10 PPM in the dialog", () => {
    const harness = onWith({});
    tap(harness, "rateUp");
    expect(pacerOf(harness).rateBpm).toBe(70);
    tap(harness, "rateUp");
    expect(pacerOf(harness).rateBpm).toBe(80);
    tap(harness, "rateDown");
    tap(harness, "rateDown");
    tap(harness, "rateDown");
    expect(pacerOf(harness).rateBpm).toBe(60 - 10);
  });

  it("PC05 L15-PAC-001 L15-PAC-002 TE-07 the rate stops at 170 PPM: 160 gives 170, a further press stays and sends nothing", () => {
    const harness = onWith({ ratePpm: 160 });
    tap(harness, "rateUp");
    expect(pacerOf(harness).rateBpm).toBe(170);
    const sent = pacingReports(harness).length;
    tap(harness, "rateUp");
    expect(pacerOf(harness).rateBpm).toBe(170);
    expect(pacingReports(harness)).toHaveLength(sent);
  });

  it("PC05 L15-PAC-001 L15-PAC-002 TE-07 the rate stops at 40 PPM: 50 gives 40, a further press stays and sends nothing", () => {
    const harness = onWith({ ratePpm: 50 });
    tap(harness, "rateDown");
    expect(pacerOf(harness).rateBpm).toBe(40);
    const sent = pacingReports(harness).length;
    tap(harness, "rateDown");
    expect(pacerOf(harness).rateBpm).toBe(40);
    expect(pacingReports(harness)).toHaveLength(sent);
  });

  it("PC05 L15-PAC-002 clamps a step that would pass the limit: 165 PPM up gives 170, 45 PPM down gives 40", () => {
    const high = onWith({ ratePpm: 165 });
    tap(high, "rateUp");
    expect(pacerOf(high).rateBpm).toBe(170);
    const low = onWith({ ratePpm: 45 });
    tap(low, "rateDown");
    expect(pacerOf(low).rateBpm).toBe(40);
  });

  it("PC05 L15-PAC-016 L15-PAC-025 sends pacingChanged with the new set rate and logs Pacing Changed", () => {
    const harness = onWith({});
    forgetEffects(harness);
    tap(harness, "rateUp");
    expect(pacingReports(harness)).toEqual([
      expect.objectContaining({ on: true, rateBpm: 70, currentMa: 0, paused: false }),
    ]);
    expect(logTexts(harness)).toEqual(["Pacing Changed"]);
  });

  it("OQ-152 RATE while the dialog shows Current only switches the label back to Rate", () => {
    const harness = onWith({}, "current");
    expect(pacerOf(harness).dialogLabel).toBe("current");
    forgetEffects(harness);
    tap(harness, "rateUp");
    expect(pacerOf(harness)).toMatchObject({ dialogLabel: "rate", rateBpm: 60 });
    expect(harness.actions).toEqual([]);
    tap(harness, "rateUp");
    expect(pacerOf(harness).rateBpm).toBe(70);
  });
});

describe("PC06 PC07 CURRENT", () => {
  it("PC07 OQ-152 the first CURRENT press only switches the label to Current and does not step", () => {
    const harness = onWith({});
    forgetEffects(harness);
    tap(harness, "currentUp");
    expect(pacerOf(harness)).toMatchObject({ dialogLabel: "current", currentMa: 0 });
    expect(harness.actions).toEqual([]);
  });

  it("PC06 L15-PAC-002 L15-CTL-022 each further CURRENT press steps the current by 10 mA", () => {
    const harness = onWith({}, "current");
    pressTimes(harness, "currentUp", 3);
    expect(pacerOf(harness).currentMa).toBe(30);
    tap(harness, "currentDown");
    expect(pacerOf(harness).currentMa).toBe(20);
  });

  it("PC06 L15-PAC-001 L15-PAC-002 TE-07 the current stops at 200 mA: 190 gives 200, a further press stays", () => {
    const harness = onWith({ currentMa: 190 }, "current");
    tap(harness, "currentUp");
    expect(pacerOf(harness).currentMa).toBe(200);
    const sent = pacingReports(harness).length;
    tap(harness, "currentUp");
    expect(pacerOf(harness).currentMa).toBe(200);
    expect(pacingReports(harness)).toHaveLength(sent);
  });

  it("PC06 L15-PAC-001 L15-PAC-002 TE-07 the current stops at 0 mA: 10 gives 0, a further press stays", () => {
    const harness = onWith({ currentMa: 10 }, "current");
    tap(harness, "currentDown");
    expect(pacerOf(harness).currentMa).toBe(0);
    const sent = pacingReports(harness).length;
    tap(harness, "currentDown");
    expect(pacerOf(harness).currentMa).toBe(0);
    expect(pacingReports(harness)).toHaveLength(sent);
  });

  it("PC06 L15-PAC-025 raising the current from 0 mA logs Pacing Started, any other change Pacing Changed", () => {
    const harness = onWith({}, "current");
    forgetEffects(harness);
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    tap(harness, "currentDown");
    expect(logTexts(harness)).toEqual(["Pacing Started", "Pacing Changed", "Pacing Changed"]);
  });

  it("PC06 L15-PAC-016 sends pacingChanged with the new set current", () => {
    const harness = onWith({}, "current");
    forgetEffects(harness);
    tap(harness, "currentUp");
    expect(pacingReports(harness)).toEqual([
      expect.objectContaining({ on: true, rateBpm: 60, currentMa: 10 }),
    ]);
  });
});

describe("PC08 speed dial in the pacing dialog", () => {
  it("PC08 L15-PAC-002 the dial changes the shown rate by 5 per detent, clockwise higher", () => {
    const harness = onWith({});
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(pacerOf(harness).rateBpm).toBe(65);
    send(harness, { type: "dial.rotate", delta: 1 });
    send(harness, { type: "dial.rotate", delta: -1 });
    send(harness, { type: "dial.rotate", delta: -1 });
    send(harness, { type: "dial.rotate", delta: -1 });
    expect(pacerOf(harness).rateBpm).toBe(55);
    expect(snapshotOf(harness).context.outline).toBeUndefined();
  });

  it("PC08 L15-PAC-002 the dial changes the shown current by 5 per detent and stops at 0 and 200", () => {
    const harness = onWith({ currentMa: 3 }, "current");
    send(harness, { type: "dial.rotate", delta: -1 });
    expect(pacerOf(harness).currentMa).toBe(0);
    send(harness, { type: "dial.rotate", delta: 1 });
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(pacerOf(harness).currentMa).toBe(10);
    const top = onWith({ currentMa: 198 }, "current");
    send(top, { type: "dial.rotate", delta: 1 });
    expect(pacerOf(top).currentMa).toBe(200);
  });

  it("PC08 L15-PAC-002 the dial stops the rate at 40 and 170", () => {
    const low = onWith({ ratePpm: 42 });
    send(low, { type: "dial.rotate", delta: -1 });
    expect(pacerOf(low).rateBpm).toBe(40);
    const high = onWith({ ratePpm: 168 });
    send(high, { type: "dial.rotate", delta: 1 });
    expect(pacerOf(high).rateBpm).toBe(170);
  });

  it("PC08 L15-PAC-016 each detent that changes the value sends pacingChanged and logs", () => {
    const harness = onWith({});
    forgetEffects(harness);
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(pacingReports(harness)).toEqual([expect.objectContaining({ rateBpm: 65 })]);
    expect(logTexts(harness)).toEqual(["Pacing Changed"]);
  });
});

describe("PC09 PC10 PC11 the dialog and the pacer line (state transitions)", () => {
  it("PC10 L15-PAC-027 OQ-150 the dialog closes to the pacer line after 30 s without input", () => {
    const harness = onWith({});
    harness.clock.advanceBy(29_999);
    expect(inView(harness, "dialog")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inView(harness, "line")).toBe(true);
  });

  it("PC10 every RATE, CURRENT and PAUSE press and every dial turn starts the 30 s again", () => {
    const harness = onWith({});
    harness.clock.advanceBy(20_000);
    tap(harness, "rateUp");
    harness.clock.advanceBy(20_000);
    send(harness, { type: "dial.rotate", delta: 1 });
    harness.clock.advanceBy(20_000);
    tap(harness, "currentUp");
    harness.clock.advanceBy(20_000);
    send(harness, { type: "press.pause" });
    harness.clock.advanceBy(29_999);
    expect(inView(harness, "dialog")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inView(harness, "line")).toBe(true);
  });

  it("PC10 L15-PAC-027 HOME, a dial press, OPTIONS, EVENT, LEAD and 12-LEAD close the dialog to the pacer line", () => {
    for (const control of ["home", "options", "event", "lead", "twelveLead"] as const) {
      const harness = onWith({});
      tap(harness, control);
      expect(inView(harness, "line"), control).toBe(true);
    }
    const dial = onWith({});
    send(dial, { type: "dial.press" });
    expect(inView(dial, "line")).toBe(true);
  });

  it("PC09 L15-PAC-031 SIZE closes the dialog to the pacer line and the Size menu opens", () => {
    const harness = onWith({});
    tap(harness, "size");
    expect(inView(harness, "line")).toBe(true);
    expect(snapshotOf(harness).context.menu?.id).toBe("size");
    expect(snapshotOf(harness).matches({ on: { pacer: "on" } })).toBe(true);
  });

  it("PC10 a closed dialog keeps pacing running", () => {
    const harness = onWith({ currentMa: 50 });
    tap(harness, "home");
    harness.clock.advanceBy(2500);
    expect(pacerOf(harness).pulses.length).toBeGreaterThan(0);
  });

  it("PC11 L15-CTL-021 RATE with the pacer line showing opens the dialog on Rate without stepping", () => {
    const harness = onWith({});
    tap(harness, "home");
    forgetEffects(harness);
    tap(harness, "rateUp");
    expect(inView(harness, "dialog")).toBe(true);
    expect(pacerOf(harness)).toMatchObject({ dialogLabel: "rate", rateBpm: 60 });
    expect(harness.actions).toEqual([]);
  });

  it("PC11 L15-CTL-022 CURRENT with the pacer line showing opens the dialog on Current without stepping", () => {
    const harness = onWith({ currentMa: 20 });
    tap(harness, "home");
    tap(harness, "currentDown");
    expect(inView(harness, "dialog")).toBe(true);
    expect(pacerOf(harness)).toMatchObject({ dialogLabel: "current", currentMa: 20 });
  });

  it("PC11 L15-PAC-027 RATE with a menu open closes the menu and opens the dialog", () => {
    const harness = onWith({});
    tap(harness, "size");
    expect(snapshotOf(harness).context.menu?.id).toBe("size");
    tap(harness, "rateDown");
    expect(snapshotOf(harness).context.menu).toBeUndefined();
    expect(inView(harness, "dialog")).toBe(true);
    expect(pacerOf(harness).rateBpm).toBe(60);
  });

  it("PC31 L15-PAC-027 L15-OPT-008 PRINT leaves the pacing dialog open", () => {
    const harness = onWith({});
    tap(harness, "print");
    expect(inView(harness, "dialog")).toBe(true);
    expect(snapshotOf(harness).context.menu).toBeUndefined();
  });
});

describe("PC33 ENERGY SELECT while pacing", () => {
  it("PC33 TH070 L15-MAN-004 ENERGY SELECT opens the energy dialog and pacing continues", () => {
    const harness = onWith({ currentMa: 50 });
    tap(harness, "home");
    tap(harness, "energyUp");
    expect(inManual(harness, "energySelect")).toBe(true);
    harness.clock.advanceBy(2500);
    expect(pacerOf(harness).pulses.length).toBeGreaterThan(0);
  });

  it("PC33 ENERGY SELECT with the pacing dialog open closes it to the pacer line and opens the energy dialog", () => {
    const harness = onWith({});
    tap(harness, "energyDown");
    expect(inView(harness, "line")).toBe(true);
    expect(inManual(harness, "energySelect")).toBe(true);
  });

  it("PC33 RATE closes the energy dialog and opens the pacing dialog", () => {
    const harness = onWith({});
    tap(harness, "home");
    tap(harness, "energyUp");
    expect(inManual(harness, "energySelect")).toBe(true);
    tap(harness, "rateUp");
    expect(inManual(harness, "idle")).toBe(true);
    expect(inView(harness, "dialog")).toBe(true);
  });

  it("PC33 CURRENT closes the energy dialog and opens the pacing dialog on Current", () => {
    const harness = onWith({});
    tap(harness, "home");
    tap(harness, "energyUp");
    tap(harness, "currentUp");
    expect(inManual(harness, "idle")).toBe(true);
    expect(inView(harness, "dialog")).toBe(true);
    expect(pacerOf(harness).dialogLabel).toBe("current");
  });

  it("PC33 RATE with the pacer off does nothing, not even in the energy dialog", () => {
    const harness = pacerMachine();
    tap(harness, "energyUp");
    tap(harness, "rateUp");
    expect(inManual(harness, "energySelect")).toBe(true);
  });
});

describe("PC29 Pacing Set", () => {
  it("PC29 L15-PAC-025 logs Pacing Set once, 10 s after the last change, when the current is above 0", () => {
    const harness = onWith({ currentMa: 50 });
    forgetEffects(harness);
    harness.clock.advanceBy(9999);
    expect(logTexts(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(logTexts(harness)).toEqual(["Pacing Set"]);
    harness.clock.advanceBy(60_000);
    expect(logTexts(harness)).toEqual(["Pacing Set"]);
  });

  it("PC29 every change that sends pacingChanged starts the 10 s again", () => {
    const harness = onWith({ currentMa: 50 });
    forgetEffects(harness);
    harness.clock.advanceBy(9000);
    tap(harness, "rateUp");
    harness.clock.advanceBy(9999);
    expect(logTexts(harness)).toEqual(["Pacing Changed"]);
    harness.clock.advanceBy(1);
    expect(logTexts(harness)).toEqual(["Pacing Changed", "Pacing Set"]);
  });

  it("PC29 L15-PAC-025 a key that changes nothing does not start the 10 s again", () => {
    const harness = onWith({ currentMa: 50, ratePpm: 170 });
    forgetEffects(harness);
    harness.clock.advanceBy(9000);
    tap(harness, "rateUp");
    harness.clock.advanceBy(1000);
    expect(logTexts(harness)).toEqual(["Pacing Set"]);
  });

  it("PC29 L15-PAC-025 logs nothing at 0 mA", () => {
    const harness = onWith({});
    forgetEffects(harness);
    harness.clock.advanceBy(30_000);
    expect(logTexts(harness)).toEqual([]);
  });

  it("PC29 L15-PAC-025 turning the pacer off cancels the 10 s", () => {
    const harness = onWith({ currentMa: 50 });
    harness.clock.advanceBy(5000);
    tap(harness, "pacer");
    forgetEffects(harness);
    harness.clock.advanceBy(30_000);
    expect(logTexts(harness)).toEqual([]);
  });
});
