import { describe, expect, it } from "vitest";

import { catalogueText } from "../catalogue.test-support.js";
import { MAIN_MENU_ITEMS, mainMenuEntries } from "../menus/main-menu.js";
import {
  click,
  dialPress,
  effectsOfType,
  hold,
  inState,
  press,
  release,
  rotate,
  snapshotOf,
} from "./harness.test-support.js";
import { monitoringRig } from "./monitoring-rig.test-support.js";
import { openNibp } from "./nibp-rig.test-support.js";
import { lineItems, noticeActive, projectionOf } from "./notice-rig.test-support.js";
import { PACER_PATIENT, changePatient, pacerRig, runningRig } from "./pacer-rig.test-support.js";
import { menuModelOf } from "./selectors/menu-model.js";
import { paletteOf } from "./selectors/palette.js";

import type { ListMenuItem } from "../menus/area-hooks.js";
import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { Harness } from "./harness.test-support.js";

/** The main menu tree of 11 as the specification states it (C3-OPT-027, C3-OPT-031). */
const TREE: readonly (readonly [string, string, readonly string[]])[] = [
  ["alarms", "Alarms", ["Settings", "Limits", "Autolimits"]],
  ["signals", "Signals", ["Curves", "Parameters", "Views", "Edit Views", "Record"]],
  [
    "printer",
    "Printer",
    ["Curves", "Trend", "Trend page", "D-ECG", "Settings", "CPR summary", "Text message"],
  ],
  [
    "telemetry",
    "Telemetry",
    [
      "Connect",
      "Abort Fax",
      "Settings",
      "Services",
      "Networks",
      "Connections",
      "Mission upload",
      "Offline mode",
    ],
  ],
  ["shortRange", "Short range", ["Discovery", "Settings", "Connections", "Connect", "Disconnect"]],
  ["ecg", "ECG", ["Settings"]],
  ["oximetry", "Oximetry", ["Settings"]],
  ["co2", "CO2", ["Settings"]],
  ["nibp", "NIBP", ["Settings"]],
  ["ibp", "IBP", ["Settings", "Calibr. P1", "Calibr. P2", "Calibr. P3", "Calibr. P4"]],
  ["defib", "Defib", ["Settings", "CPR", "CPR test"]],
  ["patient", "Patient", ["Edit Data", "Erase Data", "Settings"]],
  ["system", "System", ["Settings", "Login", "Info", "Events", "Demo", "Start Pairing"]],
];

/** The menu timeout (C3-OPT-036). */
const TIMEOUT_MS = 30_000;

function rig(patient?: PatientOverrides): Harness {
  return monitoringRig(patient);
}

function menuState(harness: Harness): string {
  const snapshot = snapshotOf(harness);
  const states = [
    "idle",
    "highlight",
    "contextMenu",
    "contextEdit",
    "mainMenu",
    "subMenu",
  ] as const;
  return states.find((state) => snapshot.matches({ on: { ui: { menu: state } } })) ?? "softkeyMenu";
}

/** The highlighted item and entry of the open main menu. */
interface ListPosition {
  readonly item: number;
  readonly entry: number | undefined;
}

function list(harness: Harness): ListPosition {
  const { list: open } = snapshotOf(harness).context.ui;
  return { item: open?.item ?? -1, entry: open?.entry };
}

function openMain(harness: Harness): void {
  dialPress(harness);
}

function openSub(harness: Harness, item = 0): void {
  openMain(harness);
  rotate(harness, 1, item);
  dialPress(harness);
}

function texts(keys: readonly ListMenuItem[]): readonly (string | undefined)[] {
  return keys.map((entry) => catalogueText("en", entry.textKey));
}

describe("C3-OPT-026 C3-SCR-061 UI05 opening the main menu", () => {
  it("C3-OPT-026 C3-SCR-063 UI05 a jog press in monitoring mode with nothing highlighted opens the main menu with Alarms highlighted", () => {
    const harness = rig();
    expect(menuState(harness)).toBe("idle");
    openMain(harness);
    expect(menuState(harness)).toBe("mainMenu");
    expect(list(harness)).toEqual({ item: 0, entry: undefined });
    expect(menuModelOf(snapshotOf(harness))).toMatchObject({ kind: "main", highlightedItem: 0 });
  });

  it("C3-OPT-026 UI05 NI20 a field highlight is not nothing highlighted: the jog press opens the context menu of the field instead", () => {
    const harness = rig();
    rotate(harness, 1);
    dialPress(harness);
    expect(menuState(harness)).toBe("contextMenu");
    expect(snapshotOf(harness).context.ui.list).toBeUndefined();
  });

  it("C3-OPT-026 a context menu, a softkey context menu or the NIBP user interface in the way: the jog press does not open the main menu", () => {
    const withContext = rig();
    rotate(withContext, 1);
    dialPress(withContext);
    dialPress(withContext);
    expect(snapshotOf(withContext).context.ui.list).toBeUndefined();
    const withSoftkeyMenu = rig();
    click(withSoftkeyMenu, "soft1");
    dialPress(withSoftkeyMenu);
    expect(snapshotOf(withSoftkeyMenu).context.ui.list).toBeUndefined();
    const withNibp = rig();
    openNibp(withNibp);
    dialPress(withNibp);
    expect(snapshotOf(withNibp).context.ui.list).toBeUndefined();
    expect(menuState(withNibp)).toBe("idle");
  });

  it("C3-OPT-026 PW20 a power-off prompt takes the jog press first: the prompt closes as Cancel, and the raised press opens the menu", () => {
    const harness = rig();
    click(harness, "on");
    expect(lineItems(harness)).toContain("powerOff");
    dialPress(harness);
    expect(lineItems(harness)).not.toContain("powerOff");
    expect(menuState(harness)).toBe("mainMenu");
  });

  it("C3-OPT-026 C3-PAC-094 NI14 a pacer prompt takes the jog press and does nothing more: no main menu", () => {
    const harness = runningRig();
    click(harness, "monitor");
    changePatient(harness, {
      attachments: { pads: true, ecgLeads: { set: "limb5", off: ["LL"] } },
    });
    expect(snapshotOf(harness).context.pacer.therapy).toBe("ecgPrompt");
    dialPress(harness);
    expect(snapshotOf(harness).context.pacer.therapy).not.toBe("ecgPrompt");
    expect(menuState(harness)).toBe("idle");
  });

  it.each(["aed", "manual"] as const)(
    "C3-OPT-026 C3-OPT-040 UI06 the main menu exists only in monitoring mode: a jog press in %s mode opens none",
    (key) => {
      const harness = rig();
      click(harness, key);
      harness.clock.advanceBy(3000);
      dialPress(harness);
      expect(snapshotOf(harness).context.ui.list).toBeUndefined();
    },
  );

  it("C3-OPT-040 UI06 the main menu is not opened in pacer mode", () => {
    const harness = pacerRig();
    click(harness, "pacer");
    click(harness, "soft4");
    dialPress(harness);
    expect(snapshotOf(harness).context.ui.list).toBeUndefined();
  });
});

describe("C3-OPT-027 C3-SCR-062 the items", () => {
  it("C3-OPT-027 C3-SCR-062 has the 13 items in the order of the specification with the texts of the catalogue", () => {
    const harness = rig();
    openMain(harness);
    const model = menuModelOf(snapshotOf(harness));
    expect(model?.kind === "main" ? model.items.map((item) => item.id) : []).toEqual(
      TREE.map(([id]) => id),
    );
    expect(texts(MAIN_MENU_ITEMS)).toEqual(TREE.map(([, text]) => text));
    expect(MAIN_MENU_ITEMS).toHaveLength(13);
  });

  it("C3-OPT-027 reads the items in Czech from the Czech catalogue", () => {
    expect(MAIN_MENU_ITEMS.map((item) => catalogueText("cs", item.textKey))).not.toContain(
      undefined,
    );
    expect(catalogueText("cs", "device.monitorC3.menu.main.shortRange")).toBe("Krátký dosah");
  });
});

describe("C3-OPT-029 navigation of the main menu", () => {
  it("C3-OPT-029 UI16 NI21 moves the highlight one item per detent, clockwise = down", () => {
    const harness = rig();
    openMain(harness);
    rotate(harness, 1);
    expect(list(harness).item).toBe(1);
    rotate(harness, 1, 4);
    expect(list(harness).item).toBe(5);
    rotate(harness, -1);
    expect(list(harness).item).toBe(4);
  });

  it("C3-OPT-029 UI16 OQ-770 wraps at both ends: Alarms counter-clockwise goes to System and back", () => {
    const harness = rig();
    openMain(harness);
    rotate(harness, -1);
    expect(list(harness).item).toBe(12);
    rotate(harness, 1);
    expect(list(harness).item).toBe(0);
    rotate(harness, 1, 12);
    expect(list(harness).item).toBe(12);
    rotate(harness, 1);
    expect(list(harness).item).toBe(0);
  });
});

describe("C3-OPT-030 C3-OPT-031 C3-OPT-032 the submenus", () => {
  it.each(TREE)(
    "C3-OPT-030 C3-OPT-031 UI17 NI22 a jog press on %s opens its submenu with the entries of the tree and the first entry highlighted",
    (id, _text, entries) => {
      const harness = rig();
      const item = TREE.findIndex(([candidate]) => candidate === id);
      openSub(harness, item);
      expect(menuState(harness)).toBe("subMenu");
      expect(list(harness)).toEqual({ item, entry: 0 });
      const model = menuModelOf(snapshotOf(harness));
      expect(model).toMatchObject({ kind: "sub", highlightedItem: item, highlightedEntry: 0 });
      expect(model?.kind === "sub" ? texts(model.entries) : []).toEqual(entries);
      expect(texts(mainMenuEntries(id))).toEqual(entries);
    },
  );

  it("C3-OPT-031 OQ-772 Telemetry shows Connect and never Disconnect, and the OPERATOR entries are shown like all others (OQ-771)", () => {
    expect(texts(mainMenuEntries("telemetry"))).toContain("Connect");
    expect(texts(mainMenuEntries("telemetry"))).not.toContain("Disconnect");
    expect(texts(mainMenuEntries("signals"))).toEqual(
      expect.arrayContaining(["Edit Views", "Record"]),
    );
    expect(mainMenuEntries("unknown")).toEqual([]);
  });

  it("C3-OPT-032 UI19 NI23 OQ-770 moves the highlight one entry per detent and wraps at both ends", () => {
    const harness = rig();
    openSub(harness, 3);
    rotate(harness, -1);
    expect(list(harness)).toEqual({ item: 3, entry: 7 });
    rotate(harness, 1);
    expect(list(harness).entry).toBe(0);
    rotate(harness, 1, 3);
    expect(list(harness).entry).toBe(3);
    rotate(harness, -1, 4);
    expect(list(harness).entry).toBe(7);
  });

  it("C3-OPT-032 a submenu of one entry stays on it for every detent", () => {
    const harness = rig();
    openSub(harness, 5);
    rotate(harness, 1);
    rotate(harness, -1);
    expect(list(harness)).toEqual({ item: 5, entry: 0 });
  });
});

describe("C3-OPT-033 an entry of a submenu", () => {
  it.each(
    TREE.flatMap(([id, , entries]) => entries.map((entry, index) => [id, entry, index] as const)),
  )(
    "C3-OPT-033 C3-OPT-013 UI20 NI13 a jog press on %s > %s shows the notice; both menus stay with the same highlight",
    (id, _entry, index) => {
      const harness = rig();
      const item = TREE.findIndex(([candidate]) => candidate === id);
      openSub(harness, item);
      rotate(harness, 1, index);
      const before = list(harness);
      harness.actions.length = 0;
      dialPress(harness);
      expect(noticeActive(harness)).toBe(true);
      expect(menuState(harness)).toBe("subMenu");
      expect(list(harness)).toEqual(before);
      expect(harness.actions).toEqual([]);
    },
  );

  it("C3-OPT-033 C3-OPT-036 C3-SCR-066 NI13 a press on an entry restarts the 30 s of the menus", () => {
    const harness = rig();
    openSub(harness);
    harness.clock.advanceBy(TIMEOUT_MS - 1);
    dialPress(harness);
    harness.clock.advanceBy(TIMEOUT_MS - 1);
    expect(menuState(harness)).toBe("subMenu");
    harness.clock.advanceBy(1);
    expect(menuState(harness)).toBe("idle");
  });

  it("C3-SCR-066 C3-SCR-068 C3-SCR-069 the configuration dialogue is not reachable: no state, no softkey labels and no device action after any press", () => {
    const harness = rig();
    openSub(harness, 12);
    const labels = snapshotOf(harness).context.hooks.modeSoftkeys;
    dialPress(harness);
    dialPress(harness);
    expect(Object.keys(snapshotOf(harness).context.ui).sort()).toEqual(
      ["highlight", "holdPending", "list", "menu", "softkeyMenu", "statusPhase"].sort(),
    );
    expect(snapshotOf(harness).context.hooks.modeSoftkeys).toBe(labels);
    expect(harness.actions.map((action) => action.type)).not.toContain("setupChanged");
  });
});

describe("C3-OPT-034 Back", () => {
  it("C3-OPT-034 UI21 NI24 in a submenu Back returns to the main menu with the parent item highlighted", () => {
    const harness = rig();
    openSub(harness, 6);
    click(harness, "back");
    expect(menuState(harness)).toBe("mainMenu");
    expect(list(harness)).toEqual({ item: 6, entry: undefined });
  });

  it("C3-OPT-034 UI18 NI25 in the main menu Back closes it and nothing is highlighted afterwards", () => {
    const harness = rig();
    openMain(harness);
    click(harness, "back");
    expect(menuState(harness)).toBe("idle");
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    expect(snapshotOf(harness).context.ui.list).toBeUndefined();
  });
});

describe("C3-OPT-035 Home", () => {
  it.each(["mainMenu", "subMenu"] as const)(
    "C3-OPT-035 UI23 NI26 a short Home press closes the %s and everything at once",
    (state) => {
      const harness = rig();
      if (state === "mainMenu") {
        openMain(harness);
      } else {
        openSub(harness, 2);
      }
      click(harness, "home");
      expect(menuState(harness)).toBe("idle");
      expect(snapshotOf(harness).context.ui.list).toBeUndefined();
    },
  );

  it.each(["mainMenu", "subMenu"] as const)(
    "C3-OPT-035 C3-OPT-009 NI07 NI32 Home held 3 s shows the notice and keeps the %s open",
    (state) => {
      const harness = rig();
      if (state === "mainMenu") {
        openMain(harness);
      } else {
        openSub(harness, 2);
      }
      const before = list(harness);
      hold(harness, "home", 3000);
      expect(noticeActive(harness)).toBe(true);
      expect(menuState(harness)).toBe(state);
      expect(list(harness)).toEqual(before);
    },
  );
});

describe("C3-OPT-036 the 30 s timeout", () => {
  it.each(["mainMenu", "subMenu"] as const)(
    "C3-OPT-036 UI22 NI27 closes the %s after 30 s without input, not 1 ms earlier",
    (state) => {
      const harness = rig();
      if (state === "mainMenu") {
        openMain(harness);
      } else {
        openSub(harness, 1);
      }
      harness.clock.advanceBy(TIMEOUT_MS - 1);
      expect(menuState(harness)).toBe(state);
      harness.clock.advanceBy(1);
      expect(menuState(harness)).toBe("idle");
      expect(snapshotOf(harness).context.ui.list).toBeUndefined();
    },
  );

  it("C3-OPT-036 every input restarts it: a jog detent, a jog press, a key press that has no function and a softkey with an empty label", () => {
    const harness = rig();
    openMain(harness);
    const inputs: readonly (() => void)[] = [
      (): void => {
        rotate(harness, 1);
      },
      (): void => {
        press(harness, "shock");
        release(harness, "shock");
      },
      (): void => {
        click(harness, "soft7");
      },
      (): void => {
        dialPress(harness);
        click(harness, "back");
      },
    ];
    for (const input of inputs) {
      harness.clock.advanceBy(TIMEOUT_MS - 1);
      expect(menuState(harness)).not.toBe("idle");
      input();
    }
    harness.clock.advanceBy(TIMEOUT_MS - 1);
    expect(menuState(harness)).toBe("mainMenu");
    harness.clock.advanceBy(1);
    expect(menuState(harness)).toBe("idle");
  });

  it.each([
    ["Event", "event"],
    ["Alarm", "alarm"],
    ["Browser", "browser"],
  ] as const)(
    "C3-OPT-036 NI32 the %s key, which shows the notice, restarts the timeout (short press and hold)",
    (_name, key) => {
      const harness = rig();
      openMain(harness);
      harness.clock.advanceBy(TIMEOUT_MS - 1);
      click(harness, key);
      harness.clock.advanceBy(TIMEOUT_MS - 1);
      expect(menuState(harness)).toBe("mainMenu");
      press(harness, key);
      harness.clock.advanceBy(2999);
      harness.clock.advanceBy(1);
      release(harness, key);
      harness.clock.advanceBy(TIMEOUT_MS - 1);
      expect(menuState(harness)).toBe("mainMenu");
      harness.clock.advanceBy(1);
      expect(menuState(harness)).toBe("idle");
    },
  );

  it("C3-OPT-036 patient and server events are no input: they do not restart the timeout", () => {
    const harness = rig();
    openMain(harness);
    harness.clock.advanceBy(TIMEOUT_MS - 1000);
    changePatient(harness, PACER_PATIENT);
    harness.clock.advanceBy(1000);
    expect(menuState(harness)).toBe("idle");
  });
});

describe("C3-OPT-037 the other controls while a menu is open", () => {
  it.each(["mainMenu", "subMenu"] as const)(
    "C3-OPT-037 UI32 NI28 a short Monitor press closes the %s",
    (state) => {
      const harness = rig();
      if (state === "mainMenu") {
        openMain(harness);
      } else {
        openSub(harness);
      }
      click(harness, "monitor");
      expect(menuState(harness)).toBe("idle");
    },
  );

  it.each(["mainMenu", "subMenu"] as const)(
    "C3-OPT-037 C3-OPT-010 UI33 a held Monitor key toggles the palette once and the %s stays open",
    (state) => {
      const harness = rig();
      if (state === "mainMenu") {
        openMain(harness);
      } else {
        openSub(harness);
      }
      const palette = paletteOf(snapshotOf(harness));
      hold(harness, "monitor", 3000);
      expect(paletteOf(snapshotOf(harness))).not.toBe(palette);
      expect(menuState(harness)).toBe(state);
      expect(noticeActive(harness)).toBe(false);
    },
  );

  it("C3-OPT-037 UI30 NI29 a softkey closes both menus and then runs its function: QRS/PT opens its softkey menu", () => {
    const harness = rig();
    openSub(harness, 4);
    click(harness, "soft1");
    expect(snapshotOf(harness).context.ui.list).toBeUndefined();
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeDefined();
  });

  it("C3-OPT-037 UI30 a softkey with an empty label has no function: the menu stays open", () => {
    const harness = rig();
    openMain(harness);
    click(harness, "soft7");
    expect(menuState(harness)).toBe("mainMenu");
  });

  it("C3-OPT-037 NI08 UI30 a softkey that shows the notice closes the menus first, then shows it", () => {
    const harness = rig();
    openSub(harness);
    click(harness, "soft3");
    expect(menuState(harness)).toBe("idle");
    expect(noticeActive(harness)).toBe(true);
  });

  it.each([
    ["aed", "aed"],
    ["analyse", "aed"],
    ["manual", "manual"],
    ["charge", "manual"],
    ["pacer", "pacer"],
  ] as const)(
    "C3-OPT-037 C3-OPT-040 UI31 NI30 the %s key closes both menus and then acts: mode %s; the menu is not restored",
    (key, mode) => {
      const harness = rig({ attachments: { pads: true } });
      openSub(harness, 2);
      click(harness, key);
      harness.clock.advanceBy(3000);
      expect(menuState(harness)).toBe("idle");
      expect(snapshotOf(harness).context.mode).toBe(mode);
      click(harness, "monitor");
      harness.clock.advanceBy(3000);
      expect(snapshotOf(harness).context.ui.list).toBeUndefined();
    },
  );

  it("C3-OPT-037 UI31 NI31 On/Off closes both menus and opens Power off? at the press", () => {
    const harness = rig();
    openSub(harness, 2);
    press(harness, "on");
    expect(menuState(harness)).toBe("idle");
    expect(lineItems(harness)).toContain("powerOff");
  });

  it.each(["mainMenu", "subMenu"] as const)(
    "C3-OPT-037 Shock acts as in monitoring mode, which is no effect: the %s stays open",
    (state) => {
      const harness = rig();
      if (state === "mainMenu") {
        openMain(harness);
      } else {
        openSub(harness);
      }
      harness.actions.length = 0;
      click(harness, "shock");
      expect(menuState(harness)).toBe(state);
      expect(harness.actions).toEqual([]);
    },
  );

  it.each(["event", "alarm", "browser"] as const)(
    "C3-OPT-037 C3-OPT-002 NI01 NI03 NI05 NI32 %s (short) shows the notice and both menus stay open",
    (key) => {
      const harness = rig();
      openSub(harness, 3);
      rotate(harness, 1);
      const before = list(harness);
      click(harness, key);
      expect(noticeActive(harness)).toBe(true);
      expect(menuState(harness)).toBe("subMenu");
      expect(list(harness)).toEqual(before);
    },
  );
});

describe("C3-OPT-039 the menus change nothing", () => {
  it("C3-OPT-039 opening, walking, opening a submenu, pressing the entries and closing the main menu changes no state, no device action and no tone", () => {
    const harness = rig();
    harness.clock.advanceBy(1000);
    const before = projectionOf(harness);
    openMain(harness);
    rotate(harness, 1, 5);
    dialPress(harness);
    rotate(harness, -1);
    dialPress(harness);
    click(harness, "back");
    click(harness, "back");
    expect(menuState(harness)).toBe("idle");
    expect(projectionOf(harness)).toEqual(before);
    expect(effectsOfType(harness, "playTone")).toHaveLength(
      before.sounds.filter((sound) => sound.startsWith("playTone")).length,
    );
  });

  it("C3-OPT-039 the monitoring background runs on under an open menu: the timers and the softkey line are those of monitoring mode", () => {
    const harness = rig();
    const labels = snapshotOf(harness).context.hooks.modeSoftkeys;
    openSub(harness, 6);
    harness.clock.advanceBy(10_000);
    expect(snapshotOf(harness).context.mode).toBe("monitoring");
    expect(snapshotOf(harness).context.hooks.modeSoftkeys).toBe(labels);
  });
});

describe("C3-OPT-040 only in monitoring mode, only one menu", () => {
  it("C3-OPT-040 only one menu is open at a time: the main menu opens only when no other menu is open", () => {
    const harness = rig();
    openMain(harness);
    expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeUndefined();
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
  });

  it("C3-OPT-040 switch-off closes the menu and a new switch-on starts without it", () => {
    const harness = rig();
    openSub(harness, 3);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    expect(inState(harness, "off")).toBe(true);
    click(harness, "on");
    harness.clock.advanceBy(21_100);
    expect(snapshotOf(harness).context.ui.list).toBeUndefined();
  });

  it.each(["mainMenu", "subMenu", "highlight", "contextMenu", "softkeyMenu"] as const)(
    "C3-OPT-040 OQ-824 D2 a pacer prompt that opens in monitoring mode closes the %s",
    (open) => {
      const harness = runningRig();
      click(harness, "monitor");
      switch (open) {
        case "mainMenu":
          openMain(harness);
          break;
        case "subMenu":
          openSub(harness, 2);
          break;
        case "highlight":
          rotate(harness, 1);
          break;
        case "contextMenu":
          rotate(harness, 1);
          dialPress(harness);
          break;
        case "softkeyMenu":
          click(harness, "soft1");
          break;
      }
      expect(menuState(harness)).not.toBe("idle");
      changePatient(harness, {
        attachments: { pads: true, ecgLeads: { set: "limb5", off: ["LL"] } },
      });
      expect(snapshotOf(harness).context.pacer.therapy).toBe("ecgPrompt");
      expect(menuState(harness)).toBe("idle");
      expect(snapshotOf(harness).context.ui.list).toBeUndefined();
      expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
      expect(snapshotOf(harness).context.ui.softkeyMenu).toBeUndefined();
    },
  );
});

describe("the leaves that other files name", () => {
  /** Opens the submenu of an item, walks to an entry and presses it. */
  function pressEntry(itemId: string, entryText: string): Harness {
    const harness = rig();
    const item = TREE.findIndex(([id]) => id === itemId);
    const entry = (TREE.at(item)?.[2] ?? []).indexOf(entryText);
    openSub(harness, item);
    rotate(harness, 1, entry);
    dialPress(harness);
    return harness;
  }

  it.each([
    { ids: "C3-PWR-044", item: "system", entry: "Info" },
    { ids: "C3-PWR-044", item: "printer", entry: "Curves" },
    { ids: "C3-PWR-044", item: "printer", entry: "Trend page" },
    { ids: "C3-PWR-080", item: "system", entry: "Login" },
    { ids: "C3-PWR-090", item: "system", entry: "Demo" },
    { ids: "C3-ALM-008", item: "alarms", entry: "Limits" },
    { ids: "C3-SCR-077 C3-SET-034", item: "signals", entry: "Views" },
  ] as const)(
    "$ids the leaf $item > $entry shows the Not Implemented notice and the menus stay open",
    ({ item, entry }) => {
      const harness = pressEntry(item, entry);
      expect(noticeActive(harness)).toBe(true);
      expect(menuState(harness)).toBe("subMenu");
    },
  );
});
