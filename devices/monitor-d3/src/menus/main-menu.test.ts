import { afterEach, describe, expect, it } from "vitest";

import { targetViewOf } from "../machine/input-view.js";
import { brightnessOf, categoryOf, modeOf, noticeShown, paletteOf } from "../machine/selectors.js";
import {
  cursorOf,
  focusPanelItem,
  openMainMenu,
  panelFocus,
  panelOf,
  press,
  pressPanelItem,
  runningOn,
  tap,
  toneCount,
  tones,
  turn,
} from "../machine/ui.test-support.js";
import { panelViewOf } from "../screen/panel-view.js";
import { translator } from "../screen/screen.test-support.js";
import { DEVICE_MENUS } from "./device-menus.js";
import {
  MAIN_MENU_DEFINITION,
  OTHERS_MENU_DEFINITION,
  REVIEW_MENU_DEFINITION,
} from "./main-menu.js";
import { itemBoxOf, pitchOf, itemHeightOf, rowCountOf } from "./panel-geometry.js";
import { focusOrderOf } from "./panel-reducer.js";
import { testView } from "./test-menus.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { PanelView } from "../screen/panel-view.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device, registered for cleanup. */
function running(...args: Parameters<typeof runningOn>): MachineRig {
  const rig = runningOn(...args);
  rigs.push(rig);
  return rig;
}

/** The view of the open panel in English. */
function viewOfPanel(rig: MachineRig): PanelView {
  const { panel } = rig.snapshot().context;
  if (panel === undefined) {
    throw new Error("No panel is open");
  }
  const view = panelViewOf(
    DEVICE_MENUS,
    panel,
    targetViewOf(rig.snapshot().context, "monitor"),
    translator("en"),
  );
  if (view === undefined) {
    throw new Error("The panel has no definition");
  }
  return view;
}

/** Opens the `Others` panel from the main menu. */
function openOthers(rig: MachineRig): void {
  openMainMenu(rig);
  pressPanelItem(rig, "others");
}

describe("MonitorD3 main menu: open and layout", () => {
  it.each(["monitor", "manual", "pacer"] as const)(
    "D3-OPT-030 D3-CTL-034 KN07 a press of menu in %s mode opens Main Menu with the focus on Alarm Setup >> and plays one key tone",
    (mode) => {
      const rig = running(mode);
      openMainMenu(rig);
      expect(panelOf(rig)).toBe("main");
      expect(panelFocus(rig)).toBe("alarmSetup");
      expect(tones(rig)).toHaveLength(1);
    },
  );

  it("D3-OPT-010 D3-OPT-011 in AED mode the Menu key is inactive: nothing opens, no tone, no notice", () => {
    const rig = running("aed");
    tap(rig, "menu");
    expect(panelOf(rig)).toBeUndefined();
    expect(toneCount(rig)).toBe(0);
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-SCR-077 Main Menu is drawn with the title Main Menu, six buttons in three rows of two columns (pitch 48, items 40) and Exit alone in the footer", () => {
    const rig = running("monitor");
    openMainMenu(rig);
    const view = viewOfPanel(rig);
    expect(view.title).toBe("Main Menu");
    expect(view.items.map((item) => item.kind)).toEqual(Array(6).fill("button"));
    expect(view.footer.map((item) => item.label)).toEqual(["Exit"]);
    expect(rowCountOf(MAIN_MENU_DEFINITION.items)).toBe(3);
    expect(pitchOf(3)).toBe(48);
    expect(itemHeightOf(3)).toBe(40);
    const boxes = MAIN_MENU_DEFINITION.items.map((item) => itemBoxOf(MAIN_MENU_DEFINITION, item));
    expect(boxes.map((box) => [box.left, box.top])).toEqual([
      [61, 236],
      [61, 284],
      [61, 332],
      [421, 236],
      [421, 284],
      [421, 332],
    ]);
  });

  it("D3-OPT-031 the items are exact: left Alarm Setup >>, Patient Demographics >>, Review >>; right User Test >>, Others >>, High Contrast; then Exit", () => {
    const rig = running("monitor");
    openMainMenu(rig);
    const labels = viewOfPanel(rig).items.map((item) => item.label);
    expect(labels).toEqual([
      "Alarm Setup >>",
      "Patient Demographics >>",
      "Review >>",
      "User Test >>",
      "Others >>",
      "High Contrast",
    ]);
  });

  it("D3-OPT-031 D3-SCR-071 the knob moves row by row in this order: Alarm Setup, User Test, Patient Demographics, Others, Review, High Contrast, Exit, and wraps", () => {
    const rig = running("monitor");
    openMainMenu(rig);
    const order = [panelFocus(rig)];
    for (let count = 0; count < 7; count += 1) {
      turn(rig, 1);
      order.push(panelFocus(rig));
    }
    expect(order).toEqual([
      "alarmSetup",
      "userTest",
      "patientDemographics",
      "others",
      "review",
      "palette",
      "exit",
      "alarmSetup",
    ]);
    expect(focusOrderOf(MAIN_MENU_DEFINITION, testView())).toHaveLength(7);
  });

  it("D3-OPT-036 Review: one column Review Events >>, Trends >>, CPR Event Review >>; Previous Menu left and Exit right", () => {
    const rig = running("monitor");
    openMainMenu(rig);
    pressPanelItem(rig, "review");
    const view = viewOfPanel(rig);
    expect(view.title).toBe("Review");
    expect(view.items.map((item) => item.label)).toEqual([
      "Review Events >>",
      "Trends >>",
      "CPR Event Review >>",
    ]);
    expect(view.footer.map((item) => item.label)).toEqual(["Previous Menu", "Exit"]);
    expect(REVIEW_MENU_DEFINITION.items.every((item) => item.column === 0)).toBe(true);
  });

  it("D3-OPT-037 Others: left Configuration >> to Waves >>, right Network Connection >>, Event Summary, Brightness 8, Key Volume 2; Previous Menu and Exit", () => {
    const rig = running("monitor");
    openOthers(rig);
    const view = viewOfPanel(rig);
    expect(view.title).toBe("Others");
    expect(view.items.map((item) => item.label)).toEqual([
      "Configuration >>",
      "Archives >>",
      "Record Setup >>",
      "Maintenance >>",
      "Waves >>",
      "Network Connection >>",
      "Event Summary",
      "Brightness",
      "Key Volume",
    ]);
    expect(view.items.map((item) => item.control?.value)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      "8",
      "2",
    ]);
    expect(view.footer.map((item) => item.label)).toEqual(["Previous Menu", "Exit"]);
    expect(rowCountOf(OTHERS_MENU_DEFINITION.items)).toBe(5);
  });
});

describe("MonitorD3 main menu: navigation", () => {
  it("D3-OPT-032 D3-OPT-041 D3-OPT-044 D3-OPT-045 OQ-2351 Alarm Setup >>, Review >> and Others >> replace the panel; a submenu opens on its first item, Review on Review Events >>, Others on Configuration >>", () => {
    const rig = running("monitor");
    openMainMenu(rig);
    press(rig);
    expect(panelOf(rig)).toBe("alarmSetup");
    expect(panelFocus(rig)).toBe("almVolume");
    tap(rig, "menu");
    openMainMenu(rig);
    pressPanelItem(rig, "review");
    expect(panelOf(rig)).toBe("review");
    expect(panelFocus(rig)).toBe("reviewEvents");
    pressPanelItem(rig, "previous");
    expect(panelOf(rig)).toBe("main");
    expect(panelFocus(rig)).toBe("review");
    pressPanelItem(rig, "others");
    expect(panelOf(rig)).toBe("others");
    expect(panelFocus(rig)).toBe("configuration");
  });

  it("D3-OPT-033 D3-OPT-035 OQ-2351 OQ-2079 the order of Others is down the left column, then the right one, then Previous Menu and Exit; Previous Menu returns to Others >> and Exit closes", () => {
    const rig = running("monitor");
    openOthers(rig);
    const order = [panelFocus(rig)];
    for (let count = 0; count < 11; count += 1) {
      turn(rig, 1);
      order.push(panelFocus(rig));
    }
    expect(order).toEqual([
      "configuration",
      "archives",
      "recordSetup",
      "maintenance",
      "waves",
      "networkConnection",
      "eventSummary",
      "brightness",
      "keyVolume",
      "previous",
      "exit",
      "configuration",
    ]);
    pressPanelItem(rig, "previous");
    expect(panelOf(rig)).toBe("main");
    expect(panelFocus(rig)).toBe("others");
    openMainMenu(rig);
    expect(panelOf(rig)).toBeUndefined();
  });

  it("D3-OPT-035 MN20 Exit closes the panel from a submenu and from the main menu, and the cursor returns", () => {
    const rig = running("monitor");
    turn(rig, 2);
    openOthers(rig);
    pressPanelItem(rig, "exit");
    expect(panelOf(rig)).toBeUndefined();
    expect(cursorOf(rig)).toBe("ecg1Lead");
    openMainMenu(rig);
    pressPanelItem(rig, "exit");
    expect(panelOf(rig)).toBeUndefined();
  });

  it("D3-OPT-035 the menus send no device action and play no sound other than the key tone of each press and knob step", () => {
    const rig = running("monitor");
    const sent = rig.actions.length;
    const plays = rig.sound.plays.length;
    openOthers(rig);
    pressPanelItem(rig, "previous");
    pressPanelItem(rig, "exit");
    expect(rig.actions).toHaveLength(sent);
    expect(rig.sound.plays.slice(plays).every((play) => play.id === "tone-key")).toBe(true);
  });
});

/** The leaves that the tree marks Not Implemented: the requirement id, the panel and the leaf. */
const NOT_IMPLEMENTED_LEAVES = [
  ["D3-OPT-042", "main", "userTest"],
  ["D3-OPT-043", "main", "patientDemographics"],
  ["D3-OPT-047", "review", "reviewEvents"],
  ["D3-OPT-048", "review", "trends"],
  ["D3-OPT-049", "review", "cprEventReview"],
  ["D3-OPT-050", "others", "configuration"],
  ["D3-OPT-051", "others", "archives"],
  ["D3-OPT-052", "others", "recordSetup"],
  ["D3-OPT-053", "others", "maintenance"],
  ["D3-OPT-054", "others", "waves"],
  ["D3-OPT-055", "others", "networkConnection"],
  ["D3-OPT-056", "others", "eventSummary"],
] as const;

describe("MonitorD3 main menu: the leaves of the tree", () => {
  it.each(NOT_IMPLEMENTED_LEAVES)(
    "%s D3-OPT-034 NI04 the leaf %s of %s shows the notice; the panel stays with the focus on it, nothing opens or changes, one key tone",
    (_id, menu, leaf) => {
      const rig = running("monitor");
      openMainMenu(rig);
      if (menu !== "main") {
        pressPanelItem(rig, menu === "review" ? "review" : "others");
      }
      focusPanelItem(rig, leaf);
      const settings = rig.snapshot().context.traineeSettings;
      const plays = toneCount(rig);
      const sent = rig.actions.length;
      press(rig);
      expect(noticeShown(rig.snapshot())).toBe(true);
      expect(panelOf(rig)).toBe(menu);
      expect(panelFocus(rig)).toBe(leaf);
      expect(rig.snapshot().context.dialog).toBeUndefined();
      expect(rig.snapshot().context.traineeSettings).toBe(settings);
      expect(toneCount(rig)).toBe(plays + 1);
      expect(rig.actions).toHaveLength(sent);
    },
  );

  it("D3-OPT-034 the notice of a leaf runs out its 3.0 s after the panel closes (D3-OPT-040)", () => {
    const rig = running("monitor");
    openMainMenu(rig);
    pressPanelItem(rig, "userTest");
    rig.advance(1000);
    tap(rig, "menu");
    expect(panelOf(rig)).toBeUndefined();
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.advance(1999);
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.advance(1);
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-OPT-057 D3-OPT-058 Brightness and Key Volume are in scope: a press enters their edit and shows no notice", () => {
    const rig = running("monitor");
    openOthers(rig);
    pressPanelItem(rig, "brightness");
    expect(noticeShown(rig.snapshot())).toBe(false);
    expect(rig.snapshot().context.panel?.edit).toMatchObject({
      kind: "number",
      itemId: "brightness",
    });
  });
});

describe("MonitorD3 main menu: palette", () => {
  it("D3-OPT-046 D3-SCR-078 MN22 MN27 High Contrast switches to the high-contrast palette, closes the panel and the cursor returns; the item then reads Full Color", () => {
    const rig = running("monitor");
    turn(rig, 3);
    openMainMenu(rig);
    expect(viewOfPanel(rig).items.at(-1)?.label).toBe("High Contrast");
    pressPanelItem(rig, "palette");
    expect(paletteOf(rig.snapshot())).toBe("highContrast");
    expect(panelOf(rig)).toBeUndefined();
    expect(cursorOf(rig)).toBe("ecg1Gain");
    openMainMenu(rig);
    expect(viewOfPanel(rig).items.at(-1)?.label).toBe("Full Color");
    pressPanelItem(rig, "palette");
    expect(paletteOf(rig.snapshot())).toBe("fullColour");
  });

  it("D3-PWR-092 MN28 the palette lasts until the device switches off; every switch-on starts with display.highContrast of the profile", () => {
    const rig = running("monitor");
    openMainMenu(rig);
    pressPanelItem(rig, "palette");
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(paletteOf(rig.snapshot())).toBe("highContrast");
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(11_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    expect(paletteOf(rig.snapshot())).toBe("fullColour");
  });

  it("D3-SCR-078 the high-contrast switch changes nothing else: the mode, the category and the notice stay", () => {
    const rig = running("manual");
    openMainMenu(rig);
    pressPanelItem(rig, "palette");
    expect(modeOf(rig.snapshot())).toBe("manual");
    expect(categoryOf(rig.snapshot())).toBe("adult");
    expect(noticeShown(rig.snapshot())).toBe(false);
  });
});

describe("MonitorD3 main menu: Brightness and Key Volume", () => {
  it("D3-OPT-038 D3-OPT-057 D3-SET-021 Brightness 1..10 applies at each detent, stops at both ends, and a press ends the edit", () => {
    const rig = running("monitor");
    openOthers(rig);
    pressPanelItem(rig, "brightness");
    turn(rig, 1);
    expect(brightnessOf(rig.snapshot())).toBe(9);
    turn(rig, 5);
    expect(brightnessOf(rig.snapshot())).toBe(10);
    turn(rig, -9);
    expect(brightnessOf(rig.snapshot())).toBe(1);
    const plays = toneCount(rig);
    turn(rig, -1);
    expect(brightnessOf(rig.snapshot())).toBe(1);
    expect(toneCount(rig)).toBe(plays);
    press(rig);
    expect(rig.snapshot().context.panel?.edit).toBeUndefined();
    expect(brightnessOf(rig.snapshot())).toBe(1);
    expect(viewOfPanel(rig).items.find((item) => item.id === "brightness")?.control?.value).toBe(
      "1",
    );
  });

  it("D3-OPT-038 D3-SET-021 Brightness lasts until switch-off and every switch-on starts with the profile value", () => {
    const rig = running("monitor", { brightness: 5 });
    openOthers(rig);
    pressPanelItem(rig, "brightness");
    turn(rig, 2);
    expect(brightnessOf(rig.snapshot())).toBe(7);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(11_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    expect(brightnessOf(rig.snapshot())).toBe(5);
  });

  it("D3-OPT-039 D3-SND-004 OQ-2383 Key Volume 0..10 applies at each detent and the tone of that step plays at the value it sets", () => {
    const rig = running("monitor");
    openOthers(rig);
    pressPanelItem(rig, "keyVolume");
    const enter = tones(rig).at(-1);
    expect(enter).toBe(2);
    turn(rig, 1);
    expect(rig.snapshot().context.traineeSettings.keyVolume).toBe(3);
    expect(tones(rig).at(-1)).toBe(3);
    turn(rig, -3);
    expect(rig.snapshot().context.traineeSettings.keyVolume).toBe(0);
    expect(tones(rig).slice(-3)).toEqual([2, 1, 0]);
    turn(rig, -1);
    expect(rig.snapshot().context.traineeSettings.keyVolume).toBe(0);
    turn(rig, 12);
    expect(rig.snapshot().context.traineeSettings.keyVolume).toBe(10);
    expect(tones(rig).at(-1)).toBe(10);
  });

  it("D3-OPT-039 D3-SET-300 Key Volume lasts until switch-off and every switch-on starts with the profile value", () => {
    const rig = running("monitor", { keyVolume: 4 });
    openOthers(rig);
    pressPanelItem(rig, "keyVolume");
    turn(rig, 3);
    expect(rig.snapshot().context.traineeSettings.keyVolume).toBe(7);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(11_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    expect(rig.snapshot().context.traineeSettings.keyVolume).toBe(4);
  });
});

describe("MonitorD3 main menu: panel life", () => {
  it("D3-OPT-040 D3-SCR-075 MN26 the menus close at a mode change and at the start of the switch-off delay and are not restored", () => {
    const rig = running("monitor");
    openOthers(rig);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(panelOf(rig)).toBeUndefined();
    expect(cursorOf(rig)).toBe("ecg1Lead");
    openMainMenu(rig);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.snapshot().context.panel).toBeUndefined();
    rig.advance(2000);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(panelOf(rig)).toBeUndefined();
  });

  it("D3-OPT-040 D3-SCR-075 another panel replaces the open one: a press on a block while no panel... the shell opens only from the main screen", () => {
    const rig = running("monitor");
    openMainMenu(rig);
    pressPanelItem(rig, "review");
    expect(panelOf(rig)).toBe("review");
    expect(rig.snapshot().context.panel?.parents).toHaveLength(1);
  });

  it("D3-CTL-034 D3-SCR-075 KN08 the menu key closes the panel from any submenu and there is no timeout", () => {
    const rig = running("monitor");
    openOthers(rig);
    rig.advance(3_600_000);
    expect(panelOf(rig)).toBe("others");
    tap(rig, "menu");
    expect(panelOf(rig)).toBeUndefined();
  });

  it("D3-SCR-076 D3-OPT-012 D3-OPT-013 the soft keys act with the panel open: Freeze and Trends show the notice and the panel stays", () => {
    const rig = running("monitor");
    openMainMenu(rig);
    tap(rig, "soft1");
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(panelOf(rig)).toBe("main");
    tap(rig, "soft2");
    expect(panelOf(rig)).toBe("main");
  });

  it("D3-SCR-076 the keys with their own function leave the panel open: lead, gain, nibp, alarmPause; the therapy keys stay inactive in Monitor mode", () => {
    const rig = running("monitor");
    openMainMenu(rig);
    for (const key of [
      "lead",
      "gain",
      "nibp",
      "alarmPause",
      "charge",
      "shock",
      "energyUp",
    ] as const) {
      tap(rig, key);
    }
    expect(panelOf(rig)).toBe("main");
  });

  it("D3-SCR-076 nothing under the panel is focusable: the knob moves only the panel's focus and the cursor does not move", () => {
    const rig = running("monitor");
    turn(rig, 3);
    openMainMenu(rig);
    turn(rig, 2);
    expect(cursorOf(rig)).toBe("ecg1Gain");
  });
});
