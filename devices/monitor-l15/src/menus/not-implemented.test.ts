import { describe, expect, it } from "vitest";

import { aedMachineWith, dialogOf } from "../machine/aed-options-rig.test-support.js";
import { aedMachine } from "../machine/aed-rig.test-support.js";
import { profileWith, send, snapshotOf, startMachine } from "../machine/harness.test-support.js";
import { inView, pacingNow } from "../machine/pacer-rig.test-support.js";
import { selectScreen } from "../machine/screens.js";
import { manualMachine, tap } from "../machine/therapy-rig.test-support.js";
import {
  homeMachine,
  openAreaMenu,
  openMenuId,
  pressDial,
  turn,
} from "./area-menu-rig.test-support.js";
import { OPTIONS_ROW_TARGETS } from "./options-menu.js";

import type { ControlId } from "../machine/events.js";
import type { Harness } from "../machine/harness.test-support.js";

/** The keys of the backlog features that open the panel (EV01, PR05, PR01); TRANSMIT is not one of them (TX01, L15-REP-020). */
const PANEL_KEYS: readonly ControlId[] = ["event", "eventSummary", "print"];

/** The rows of the `Options` menu except `User Test`, in dial order (UI27 to UI32). */
const PANEL_ROWS = ["patient", "pacing", "dateTime", "alarmVolume", "archives", "print"] as const;

/** The `Lead` menu opens 0.1 s after the key (L15-ECG-002). */
const LEAD_MENU_DELAY_MS = 100;

function homeScreenShows(harness: Harness): boolean {
  return snapshotOf(harness).matches({ on: { ui: { home: "noOutline" } } });
}

function panelOpen(harness: Harness): boolean {
  return openMenuId(harness) === "notImplemented";
}

describe("the rows of the Options menu", () => {
  it.each(PANEL_ROWS.map((row, detents) => [row, detents] as const))(
    "L15-OPT-008 UI27 to UI32 the %s row opens the Not Implemented panel (SC-174)",
    (row, detents) => {
      const harness = homeMachine();
      send(harness, { type: "press.options" });
      turn(harness, 1, detents);
      pressDial(harness);
      expect(panelOpen(harness), row).toBe(true);
      expect(snapshotOf(harness).context.menu).toEqual({
        kind: "placeholder",
        id: "notImplemented",
      });
      expect(selectScreen(snapshotOf(harness))).toBe("SC-174");
    },
  );

  it("L15-OPT-008 maps exactly the six rows other than User Test to the panel", () => {
    expect([...OPTIONS_ROW_TARGETS.keys()]).toEqual(PANEL_ROWS);
    expect(new Set(OPTIONS_ROW_TARGETS.values())).toEqual(new Set(["notImplemented"]));
  });

  it("L15-OPT-008 UI33 User Test is unchanged: it closes the menu and opens no panel", () => {
    const harness = homeMachine();
    send(harness, { type: "press.options" });
    turn(harness, 1, 6);
    pressDial(harness);
    expect(openMenuId(harness)).toBeUndefined();
    expect(homeScreenShows(harness)).toBe(true);
  });
});

describe("the keys EVENT, EVENT SUMMARY, TRANSMIT and PRINT", () => {
  it.each(PANEL_KEYS)("L15-OPT-008 %s opens the Not Implemented panel in Manual mode", (key) => {
    const harness = manualMachine();
    tap(harness, key);
    expect(panelOpen(harness)).toBe(true);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-174");
  });

  it.each(PANEL_KEYS)(
    "L15-OPT-008 EV01 PR01 PR05 TX01 %s opens the panel in the AED protocol",
    (key) => {
      const harness = aedMachine();
      tap(harness, key);
      expect(panelOpen(harness)).toBe(true);
    },
  );

  it.each(PANEL_KEYS)("L15-OPT-008 %s opens the panel from an outlined area", (key) => {
    const harness = homeMachine();
    turn(harness, 1, 4);
    expect(snapshotOf(harness).context.outline).toBeDefined();
    tap(harness, key);
    expect(panelOpen(harness)).toBe(true);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-174");
  });

  it.each(PANEL_KEYS)("L15-OPT-008 %s does nothing while the device is off", (key) => {
    const harness = startMachine();
    tap(harness, key);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    expect(openMenuId(harness)).toBeUndefined();
  });

  it.each(PANEL_KEYS)("L15-OPT-008 TOP08 %s does nothing during the self-test", (key) => {
    const harness = startMachine();
    tap(harness, "on");
    send(harness, { type: "release.on" });
    expect(snapshotOf(harness).matches("booting")).toBe(true);
    tap(harness, key);
    expect(snapshotOf(harness).context.menu).toBeUndefined();
  });

  it.each(PANEL_KEYS)(
    "L15-OPT-008 %s has no effect while the Manual access asks to confirm",
    (key) => {
      const harness = aedMachineWith("vf", {}, { manualAccess: "aedConfirmOnce" });
      tap(harness, "charge");
      expect(dialogOf(harness)?.kind).toBe("confirm");
      tap(harness, key);
      expect(openMenuId(harness)).toBeUndefined();
      expect(dialogOf(harness)?.kind).toBe("confirm");
    },
  );

  it.each(PANEL_KEYS)(
    "L15-OPT-008 %s has no effect while the Manual access asks for the passcode",
    (key) => {
      const harness = aedMachineWith(
        "vf",
        { passcode: "1234" },
        { manualAccess: "aedPasscodeAlways" },
      );
      tap(harness, "charge");
      expect(dialogOf(harness)?.kind).toBe("passcode");
      tap(harness, key);
      expect(openMenuId(harness)).toBeUndefined();
      expect(dialogOf(harness)?.kind).toBe("passcode");
    },
  );

  it("L15-OPT-008 L15-L12-002 AQ02 12-LEAD opens no panel in Manual mode: with the 5-wire cable it says Connect Chest Leads", () => {
    const harness = manualMachine();
    tap(harness, "twelveLead");
    expect(openMenuId(harness)).toBeUndefined();
    expect(homeScreenShows(harness)).toBe(true);
    expect(snapshotOf(harness).context.messages.active.map((message) => message.key)).toContain(
      "connectChestLeads",
    );
  });
});

describe("the panel and the other menus", () => {
  it("L15-OPT-008 UI09 the panel replaces an open menu", () => {
    const harness = homeMachine();
    send(harness, { type: "press.options" });
    tap(harness, "event");
    expect(panelOpen(harness)).toBe(true);
    openAreaMenu(harness, "hr");
    expect(panelOpen(harness)).toBe(true);
  });

  it.each(["lead", "size"] as const)("L15-OPT-008 UI09 %s replaces the panel", (key) => {
    const harness = homeMachine();
    tap(harness, "event");
    tap(harness, key);
    harness.clock.advanceBy(LEAD_MENU_DELAY_MS);
    expect(openMenuId(harness)).toBe(key);
  });

  it("L15-OPT-008 UI07 OPTIONS replaces the panel with the Options menu", () => {
    const harness = homeMachine();
    tap(harness, "print");
    send(harness, { type: "press.options" });
    expect(openMenuId(harness)).toBe("options");
  });

  it("L15-OPT-008 UI08 OPTIONS in the AED protocol has no effect and the panel stays", () => {
    const harness = aedMachine();
    tap(harness, "event");
    send(harness, { type: "press.options" });
    expect(panelOpen(harness)).toBe(true);
  });

  it("L15-OPT-008 UI09 a second key press renews the panel and its timeout", () => {
    const harness = homeMachine({ setup: profileWith({ menuTimeoutS: 5 }) });
    tap(harness, "event");
    harness.clock.advanceBy(4000);
    tap(harness, "eventSummary");
    harness.clock.advanceBy(4999);
    expect(panelOpen(harness)).toBe(true);
    harness.clock.advanceBy(1);
    expect(openMenuId(harness)).toBeUndefined();
  });

  it("L15-SCR-050 UI04 the P1, P2 and wireless areas open the Not Implemented panel (SC-174)", () => {
    for (const area of ["p1", "p2", "wireless"] as const) {
      const harness = homeMachine();
      openAreaMenu(harness, area);
      expect(panelOpen(harness), area).toBe(true);
      expect(selectScreen(snapshotOf(harness)), area).toBe("SC-174");
    }
  });
});

describe("the panel takes no dial input and closes", () => {
  it("L15-OPT-008 UI44 a press of the dial does nothing: the panel stays and the timeout runs on", () => {
    const harness = homeMachine({ setup: profileWith({ menuTimeoutS: 5 }) });
    tap(harness, "event");
    harness.clock.advanceBy(3000);
    pressDial(harness);
    expect(panelOpen(harness)).toBe(true);
    harness.clock.advanceBy(1999);
    expect(panelOpen(harness)).toBe(true);
    harness.clock.advanceBy(1);
    expect(openMenuId(harness)).toBeUndefined();
  });

  it("L15-OPT-008 UI44 a dial turn changes nothing and restarts the timeout", () => {
    const harness = homeMachine({ setup: profileWith({ menuTimeoutS: 5 }) });
    tap(harness, "event");
    const before = snapshotOf(harness).context.menu;
    harness.clock.advanceBy(4000);
    turn(harness, 1);
    turn(harness, -1);
    expect(snapshotOf(harness).context.menu).toEqual(before);
    expect(snapshotOf(harness).context.outline).toBeUndefined();
    harness.clock.advanceBy(4999);
    expect(panelOpen(harness)).toBe(true);
    harness.clock.advanceBy(1);
    expect(openMenuId(harness)).toBeUndefined();
  });

  it("L15-OPT-008 UI44 the panel has no effect on the energy of the Manual mode", () => {
    const harness = manualMachine();
    const energy = snapshotOf(harness).context.settings.energyJ;
    tap(harness, "event");
    turn(harness, 1, 3);
    pressDial(harness);
    expect(snapshotOf(harness).context.settings.energyJ).toBe(energy);
    expect(snapshotOf(harness).matches({ on: { therapy: { manual: "idle" } } })).toBe(true);
  });

  it("L15-OPT-008 UI13 HOME closes the panel at once", () => {
    const harness = homeMachine();
    tap(harness, "print");
    tap(harness, "home");
    expect(openMenuId(harness)).toBeUndefined();
    expect(homeScreenShows(harness)).toBe(true);
  });

  it.each([5, 10, 30] as const)(
    "L15-OPT-008 UI14 the panel closes after the setup timeout of %s s",
    (seconds) => {
      const harness = homeMachine({ setup: profileWith({ menuTimeoutS: seconds }) });
      tap(harness, "eventSummary");
      harness.clock.advanceBy(seconds * 1000 - 1);
      expect(panelOpen(harness)).toBe(true);
      harness.clock.advanceBy(1);
      expect(openMenuId(harness)).toBeUndefined();
      expect(homeScreenShows(harness)).toBe(true);
    },
  );
});

describe("the panel and the pacing dialog", () => {
  it("L15-OPT-008 PC31 PRINT has no effect while the pacing dialog is open: the dialog stays and no panel opens", () => {
    const harness = pacingNow();
    expect(inView(harness, "dialog")).toBe(true);
    tap(harness, "print");
    expect(inView(harness, "dialog")).toBe(true);
    expect(openMenuId(harness)).toBeUndefined();
    expect(selectScreen(snapshotOf(harness))).toBe("SC-050");
  });

  it.each(["event", "eventSummary"] as const)(
    "L15-OPT-008 EV01 OQ-334 %s closes the pacing dialog and opens the panel",
    (key) => {
      const harness = pacingNow();
      tap(harness, key);
      expect(inView(harness, "line")).toBe(true);
      expect(panelOpen(harness)).toBe(true);
      expect(snapshotOf(harness).context.pacer.on).toBe(true);
    },
  );

  it("L15-OPT-008 PC31 PRINT opens the panel when the pacer line shows instead of the dialog", () => {
    const harness = pacingNow();
    tap(harness, "home");
    expect(inView(harness, "line")).toBe(true);
    tap(harness, "print");
    expect(panelOpen(harness)).toBe(true);
    expect(inView(harness, "line")).toBe(true);
  });

  it("L15-OPT-008 PC10 the 12-LEAD key closes the pacing dialog, opens no panel and then acts as on the pacer line (Connect Chest Leads with the 5-wire cable)", () => {
    const harness = pacingNow();
    tap(harness, "twelveLead");
    expect(inView(harness, "line")).toBe(true);
    expect(openMenuId(harness)).toBeUndefined();
    expect(snapshotOf(harness).context.messages.active.map((message) => message.key)).toContain(
      "connectChestLeads",
    );
  });
});
