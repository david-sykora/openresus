import { afterEach, describe, expect, it } from "vitest";

import type { DeviceAction } from "@openresus/protocol";

import { EVENT_KEYS } from "../machine/events.js";
import { createRig, withBattery, withMains } from "../machine/machine-rig.test-support.js";
import { quietCo2 } from "../machine/monitoring.test-support.js";
import { markShownOf, modeOf, noticeShown } from "../machine/selectors.js";
import {
  cursorOf,
  focusPanelItem,
  panelFocus,
  panelOf,
  press,
  pressPanelItem,
  profileWith,
  runningOn,
  tap,
  toneCount,
  tones,
  turn,
} from "../machine/ui.test-support.js";
import { bottomRowFor } from "../screen/main-screen-model.js";
import { translator } from "../screen/screen.test-support.js";
import { MARK_EVENT_DEFINITION } from "./mark-event-menu.js";
import { itemBoxOf, itemHeightOf, pitchOf, rowCountOf } from "./panel-geometry.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device, registered for cleanup. */
function running(...args: Parameters<typeof runningOn>): MachineRig {
  const rig = runningOn(...args);
  quietCo2(rig);
  rigs.push(rig);
  return rig;
}

/** The `eventMarked` actions sent so far. */
function marks(rig: MachineRig): readonly DeviceAction[] {
  return rig.actions.filter((action) => action.type === "eventMarked");
}

/** The text of the prompt area now, in English. */
function prompt(rig: MachineRig, language: "en" | "cs" | "uk" = "en"): string | undefined {
  return bottomRowFor(rig.snapshot(), rig.clock.now(), translator(language)).prompt;
}

/** Marks an event through the menu: the Event key, the item, a press. */
function markThroughMenu(rig: MachineRig, item: string): void {
  tap(rig, "event");
  pressPanelItem(rig, item);
}

describe("MonitorD3 Mark Event menu", () => {
  it.each(["monitor", "manual", "pacer"] as const)(
    "D3-EVT-001 KN02 the Event key in %s mode opens Mark Event with the focus on A Generic and plays one key tone",
    (mode) => {
      const rig = running(mode);
      tap(rig, "event");
      expect(panelOf(rig)).toBe("markEvent");
      expect(panelFocus(rig)).toBe("generic");
      expect(tones(rig)).toHaveLength(1);
      expect(marks(rig)).toEqual([]);
    },
  );

  it("D3-EVT-003 D3-OPT-023 the menu holds A Generic, B Adrenalin, C Lidocaine, D Atropine, E Nitroglycerin, F Morphine and Exit in this order; no G, no H", () => {
    const rig = running("monitor");
    tap(rig, "event");
    const order = [panelFocus(rig)];
    for (let count = 0; count < 7; count += 1) {
      turn(rig, 1);
      order.push(panelFocus(rig));
    }
    expect(order).toEqual([
      "generic",
      "adrenalin",
      "lidocaine",
      "atropine",
      "nitroglycerin",
      "morphine",
      "exit",
      "generic",
    ]);
    expect(MARK_EVENT_DEFINITION.items).toHaveLength(6);
    expect(MARK_EVENT_DEFINITION.items.map((item) => item.id)).not.toContain("custom");
  });

  it("D3-EVT-003 OQ-2417 the geometry: two columns of three buttons (A to C left, D to F right), pitch 48 and items 40 px high, from y 236, and Exit alone in the footer", () => {
    expect(rowCountOf(MARK_EVENT_DEFINITION.items)).toBe(3);
    expect(pitchOf(3)).toBe(48);
    expect(itemHeightOf(3)).toBe(40);
    const places = MARK_EVENT_DEFINITION.items.map((item) => {
      const box = itemBoxOf(MARK_EVENT_DEFINITION, item);
      return [box.left, box.top];
    });
    expect(places).toEqual([
      [61, 236],
      [61, 284],
      [61, 332],
      [421, 236],
      [421, 284],
      [421, 332],
    ]);
    expect(MARK_EVENT_DEFINITION.footer).toBe("exit");
    expect(MARK_EVENT_DEFINITION.order).toBe("columns");
  });

  it("D3-EVT-002 KN03 with any menu open the Event key closes it and opens nothing, the Mark Event menu included", () => {
    const rig = running("monitor");
    tap(rig, "menu");
    tap(rig, "event");
    expect(panelOf(rig)).toBeUndefined();
    expect(tones(rig)).toHaveLength(2);
    tap(rig, "event");
    expect(panelOf(rig)).toBe("markEvent");
    tap(rig, "event");
    expect(panelOf(rig)).toBeUndefined();
    expect(marks(rig)).toEqual([]);
  });

  it("D3-EVT-005 KN05 Exit closes Mark Event without a mark and without an action; only the key tone plays", () => {
    const rig = running("monitor");
    tap(rig, "event");
    focusPanelItem(rig, "exit");
    const plays = rig.sound.plays.length;
    press(rig);
    expect(panelOf(rig)).toBeUndefined();
    expect(marks(rig)).toEqual([]);
    expect(markShownOf(rig.snapshot())).toBeUndefined();
    expect(rig.sound.plays.slice(plays).map((play) => play.id)).toEqual(["tone-key"]);
    expect(cursorOf(rig)).toBe("category");
  });
});

describe("MonitorD3 event marking", () => {
  it("D3-EVT-004 D3-EVT-011 KN04 a press on an event item closes the menu and sends exactly one eventMarked with the session time of the press", () => {
    const rig = running("monitor");
    rig.advance(1234);
    tap(rig, "event");
    rig.advance(5000);
    const at = rig.clock.now();
    pressPanelItem(rig, "adrenalin");
    expect(panelOf(rig)).toBeUndefined();
    expect(marks(rig)).toEqual([{ type: "eventMarked", eventKey: "adrenalin", at }]);
  });

  it.each([
    ["generic", "Generic"],
    ["adrenalin", "Adrenalin"],
    ["lidocaine", "Lidocaine"],
    ["atropine", "Atropine"],
    ["nitroglycerin", "Nitroglycerin"],
    ["morphine", "Morphine"],
  ] as const)(
    "D3-EVT-007 D3-EVT-008 the item %s sends the key %s whatever the screen language and shows its name in the screen language",
    (key, name) => {
      for (const language of ["en", "cs", "uk"] as const) {
        const rig = running("monitor", { language });
        markThroughMenu(rig, key);
        const [sent] = marks(rig);
        expect(sent, language).toMatchObject({ type: "eventMarked", eventKey: key });
        expect(prompt(rig, language)?.endsWith("00:00:04"), language).toBe(true);
        if (language === "en") {
          expect(prompt(rig, "en")).toBe(`${name} 00:00:04`);
        }
      }
    },
  );

  it("D3-EVT-007 the keys are the lower-case English names of D3-EVT-007 in the order of the menu", () => {
    expect(EVENT_KEYS).toEqual([
      "generic",
      "adrenalin",
      "lidocaine",
      "atropine",
      "nitroglycerin",
      "morphine",
    ]);
  });

  it("D3-EVT-008 the prompt area shows the name and the time of day in 24 h (Generic 14:23:55)", () => {
    const rig = running("monitor");
    rig.advance((14 * 3600 + 23 * 60 + 55) * 1000 - rig.clock.now());
    markThroughMenu(rig, "generic");
    expect(prompt(rig)).toBe("Generic 14:23:55");
    rig.advance(1000);
    expect(prompt(rig)).toBe("Generic 14:23:55");
  });

  it("D3-EVT-009 KN11 the mark shows 5 s from the mark: 4999 ms still, 5000 ms gone", () => {
    const rig = running("monitor");
    markThroughMenu(rig, "generic");
    rig.advance(4999);
    expect(prompt(rig)).toBe("Generic 00:00:04");
    expect(markShownOf(rig.snapshot())).toBeDefined();
    rig.advance(1);
    expect(prompt(rig)).toBeUndefined();
    expect(markShownOf(rig.snapshot())).toBeUndefined();
  });

  it("D3-EVT-009 D3-MSG-004 a mark shows over CO2 Startup for 5 s and the prompt CO2 Startup returns when it ends", () => {
    const rig = runningOn("monitor");
    rigs.push(rig);
    expect(prompt(rig)).toBe("CO2 Startup");
    markThroughMenu(rig, "generic");
    expect(prompt(rig)).toMatch(/^Generic /);
    rig.advance(4999);
    expect(prompt(rig)).toMatch(/^Generic /);
    rig.advance(1);
    expect(markShownOf(rig.snapshot())).toBeUndefined();
    expect(prompt(rig)).toBe("CO2 Startup");
  });

  it("D3-EVT-009 a new mark replaces the old one and restarts the 5 s", () => {
    const rig = running("monitor");
    markThroughMenu(rig, "generic");
    rig.advance(3000);
    markThroughMenu(rig, "morphine");
    expect(prompt(rig)).toBe("Morphine 00:00:07");
    rig.advance(4999);
    expect(prompt(rig)).toBe("Morphine 00:00:07");
    rig.advance(1);
    expect(prompt(rig)).toBeUndefined();
    expect(marks(rig)).toHaveLength(2);
  });

  it("D3-EVT-009 D3-OPT-002 D3-OPT-003 the notice is above the mark; the mark's 5 s run on hidden and the rest shows when the notice ends", () => {
    const rig = running("monitor");
    markThroughMenu(rig, "generic");
    rig.advance(1000);
    rig.send({ type: "notice.show" });
    expect(prompt(rig)).toBe("Not Implemented");
    rig.advance(2999);
    expect(prompt(rig)).toBe("Not Implemented");
    rig.advance(1);
    expect(noticeShown(rig.snapshot())).toBe(false);
    expect(prompt(rig)).toBe("Generic 00:00:04");
    rig.advance(999);
    expect(prompt(rig)).toBe("Generic 00:00:04");
    rig.advance(1);
    expect(prompt(rig)).toBeUndefined();
  });

  it("D3-EVT-009 a notice that lasts longer than the mark leaves no mark behind", () => {
    const rig = running("monitor");
    markThroughMenu(rig, "generic");
    rig.advance(4000);
    rig.send({ type: "notice.show" });
    rig.advance(1000);
    rig.send({ type: "notice.show" });
    rig.advance(2999);
    expect(prompt(rig)).toBe("Not Implemented");
    rig.advance(1);
    expect(prompt(rig)).toBeUndefined();
  });

  it("D3-EVT-010 marking has no other effect: no tone but the key tone, no change of mode or settings, no alarm action", () => {
    const rig = running("manual");
    const settings = rig.snapshot().context.traineeSettings;
    const plays = rig.sound.plays.length;
    markThroughMenu(rig, "atropine");
    expect(rig.snapshot().context.traineeSettings).toBe(settings);
    expect(modeOf(rig.snapshot())).toBe("manual");
    expect(new Set(rig.sound.plays.slice(plays).map((play) => play.id))).toEqual(
      new Set(["tone-key"]),
    );
    expect(rig.actions.map((action) => action.type)).toEqual(["powerChanged", "eventMarked"]);
  });

  it("D3-EVT-011 there is no limit on the number of marks in a mission; each sends one eventMarked", () => {
    const rig = running("monitor");
    for (let count = 0; count < 25; count += 1) {
      markThroughMenu(rig, "generic");
    }
    expect(marks(rig)).toHaveLength(25);
  });

  it("D3-EVT-011 MD-6 a switch-on starts a mission without marks", () => {
    const rig = running("monitor");
    markThroughMenu(rig, "generic");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(11_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    quietCo2(rig);
    expect(markShownOf(rig.snapshot())).toBeUndefined();
    expect(rig.snapshot().context.mark).toBeUndefined();
    expect(prompt(rig)).toBeUndefined();
  });

  it("D3-EVT-009 the mark ends at the switch-off delay and is not shown again after a cancelled switch-off", () => {
    const rig = running("monitor");
    markThroughMenu(rig, "generic");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(2000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(markShownOf(rig.snapshot())).toBeUndefined();
  });
});

describe("MonitorD3 event marking in AED mode", () => {
  it("D3-EVT-006 KN06 the Event key marks Generic at once, without a menu, with the effects of D3-EVT-004", () => {
    const rig = running("aed");
    rig.advance(2000);
    const at = rig.clock.now();
    tap(rig, "event");
    expect(panelOf(rig)).toBeUndefined();
    expect(marks(rig)).toEqual([{ type: "eventMarked", eventKey: "generic", at }]);
    expect(prompt(rig)).toBe("Generic 00:00:06");
    expect(tones(rig)).toHaveLength(1);
    tap(rig, "event");
    expect(marks(rig)).toHaveLength(2);
  });
});

describe("MonitorD3 event marking before the main screen", () => {
  it.each([
    ["off", {}, undefined],
    ["noPower", { setup: withBattery("absent", withMains(false)) }, "monitor"],
    ["starting", { setup: profileWith() }, "monitor"],
  ] as const)("D3-EVT-012 the Event key has no effect in %s", (state, options, position) => {
    const rig = createRig(options);
    rigs.push(rig);
    if (position !== undefined) {
      rig.send({ type: "modeKnob.turn", position });
    }
    expect(rig.power()).toBe(state);
    tap(rig, "event");
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(marks(rig)).toEqual([]);
    expect(toneCount(rig)).toBe(0);
  });

  it("D3-EVT-012 the Event key has no effect in shuttingDown", () => {
    const rig = running("monitor");
    rig.send({ type: "modeKnob.turn", position: "off" });
    tap(rig, "event");
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(marks(rig)).toEqual([]);
  });
});
