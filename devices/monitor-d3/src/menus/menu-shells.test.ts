import { afterEach, describe, expect, it } from "vitest";

import { targetViewOf } from "../machine/input-view.js";
import {
  openMainMenu,
  panelFocus,
  panelOf,
  press,
  pressPanelItem,
  runningOn,
  turn,
} from "../machine/ui.test-support.js";
import { panelViewOf } from "../screen/panel-view.js";
import { translator } from "../screen/screen.test-support.js";
import { DEVICE_MENUS } from "./device-menus.js";
import { footerBoxOf } from "./panel-geometry.js";
import { SHELL_DEFINITIONS } from "./shell-menus.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running Monitor device. */
function running(): MachineRig {
  const rig = runningOn("monitor");
  rigs.push(rig);
  return rig;
}

/** What a shell shows: the title, the number of items and the labels of the footer. */
interface ShellView {
  readonly title: string;
  readonly items: number;
  readonly footer: readonly string[];
}

/** The title and the controls of the open panel in a language. */
function shellView(rig: MachineRig, language: "en" | "cs" | "uk" = "en"): ShellView {
  const { panel } = rig.snapshot().context;
  if (panel === undefined) {
    throw new Error("No panel is open");
  }
  const view = panelViewOf(
    DEVICE_MENUS,
    panel,
    targetViewOf(rig.snapshot().context, "monitor"),
    translator(language),
  );
  if (view === undefined) {
    throw new Error("The panel has no definition");
  }
  return {
    title: view.title,
    items: view.items.length,
    footer: view.footer.map((item) => item.label),
  };
}

describe("MonitorD3 menu shells", () => {
  it("D3-OPT-032 D3-OPT-041 D3-ALM-180 Alarm Setup >> of the main menu opens the full Alarm Setup: six items, Previous Menu and Exit, the focus on Alm Volume", () => {
    const rig = running();
    openMainMenu(rig);
    press(rig);
    expect(shellView(rig)).toEqual({
      title: "Alarm Setup",
      items: 6,
      footer: ["Previous Menu", "Exit"],
    });
    expect(panelFocus(rig)).toBe("almVolume");
  });

  it("D3-SCR-070 no menu is a shell, and Exit alone keeps its box", () => {
    for (const definition of SHELL_DEFINITIONS) {
      expect(definition.footer, definition.id).toBe("exit");
      expect(definition.items, definition.id).toEqual([]);
      expect(footerBoxOf(definition.footer, "exit")).toEqual({
        left: 51,
        top: 388,
        right: 750,
        bottom: 419,
      });
    }
    expect(SHELL_DEFINITIONS.map((definition) => definition.id)).toEqual([]);
    expect(footerBoxOf("exit", "exit")).toEqual({ left: 51, top: 388, right: 750, bottom: 419 });
  });

  it("D3-SCR-068 the titles and the footer of a menu are translated in Czech and Ukrainian", () => {
    const rig = running();
    turn(rig, 6);
    press(rig);
    expect(shellView(rig, "cs").title).toBe("Nastavení SpO2");
    expect(shellView(rig, "uk").title).toBe("Налаштування SpO2");
    expect(shellView(rig, "cs").footer).toEqual(["Konec"]);
    expect(shellView(rig, "uk").footer).toEqual(["Вихід"]);
  });

  it("D3-SCR-076 a press on a block while a panel is open opens nothing: nothing under the panel is focusable", () => {
    const rig = running();
    turn(rig, 5);
    openMainMenu(rig);
    pressPanelItem(rig, "others");
    expect(panelOf(rig)).toBe("others");
  });
});
