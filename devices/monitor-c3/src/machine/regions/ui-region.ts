import { and } from "xstate";

import { machineSetup } from "../machine-setup.js";

/** Everything closes, an unconfirmed value is discarded, the highlight goes (UI23, UI30, UI31, UI41). */
const CLOSE_ALL = ["stopMenuTimers", "closeAllMenus"] as const;

/** UI23, UI32, UI40: a short press of Home or Monitor closes every menu. */
const closeOnShortPress = {
  guard: and(["inputFree", "shortPress"]),
  target: "#uiIdle",
  actions: CLOSE_ALL,
} as const;
/** PA52, Input routing order 7: a pacer prompt closes at the release of Monitor, which then acts as always. */
const closeOnMonitorRelease = {
  guard: and(["noPowerPrompt", "shortPress"]),
  target: "#uiIdle",
  actions: CLOSE_ALL,
} as const;
/** UI31: a key with a function in the current mode closes the menu first, then acts. */
const closeOnKey = {
  guard: and(["inputFree", "keyActs"]),
  target: "#uiIdle",
  actions: CLOSE_ALL,
} as const;
/** UI41: a mode change closes every menu. */
const closeOnModeChange = { target: "#uiIdle", actions: CLOSE_ALL } as const;
/** UI22, UI18: the menu timeout or Back closes the menu, the highlight goes with it. */
const closeAndIdle = { target: "#uiIdle", actions: CLOSE_ALL } as const;

/** The keys and events that close a parameter, curve, main or submenu (UI23, UI31, UI32, UI40, UI41). */
const CLOSERS = {
  "release.home": closeOnShortPress,
  "release.monitor": closeOnMonitorRelease,
  "press.on": closeOnKey,
  "press.aed": closeOnKey,
  "press.analyse": closeOnKey,
  "press.manual": closeOnKey,
  "press.charge": closeOnKey,
  "press.shock": closeOnKey,
  "press.pacer": closeOnKey,
  "mode.enterMonitoring": closeOnModeChange,
  "mode.enterAed": closeOnModeChange,
  "mode.enterManual": closeOnModeChange,
  "mode.enterPacer": closeOnModeChange,
} as const;

/** UI24, UI30: a softkey that opens a menu opens it, any other labelled softkey closes the menu and acts. */
const softkeyWhileOpen = [
  {
    guard: and(["inputFree", "softkeyOpensMenu"]),
    target: "softkeyMenu",
    actions: ["stopMenuTimers", "openSoftkeyMenu"],
  },
  { guard: and(["inputFree", "softkeyLabelled"]), target: "#uiIdle", actions: CLOSE_ALL },
] as const;

const SOFTKEYS_WHILE_OPEN = {
  "press.soft1": softkeyWhileOpen,
  "press.soft2": softkeyWhileOpen,
  "press.soft3": softkeyWhileOpen,
  "press.soft4": softkeyWhileOpen,
  "press.soft5": softkeyWhileOpen,
  "press.soft6": softkeyWhileOpen,
  "press.soft7": softkeyWhileOpen,
} as const;

/** UI24: a softkey that opens a softkey context menu opens it. */
const openSoftkeyMenuOnPress = {
  guard: and(["inputFree", "softkeyOpensMenu"]),
  target: "softkeyMenu",
  actions: "openSoftkeyMenu",
} as const;

/**
 * UI25, UI29, UI35: in an open softkey menu the softkey of the menu steps it, another menu's softkey
 * applies this menu and opens its own, a softkey that changes the labels closes the menu without
 * applying; any other softkey acts below and the menu stays open with its timer running.
 */
const softkeyInSoftkeyMenu = [
  {
    guard: and(["inputFree", "softkeyOfOpenMenu"]),
    target: ".browse",
    actions: "stepSoftkeyMenu",
  },
  {
    guard: and(["inputFree", "softkeyOpensMenu"]),
    target: ".browse",
    actions: ["applySoftkeyMenu", "openSoftkeyMenu"],
  },
  {
    guard: and(["inputFree", "softkeyChangesLabels"]),
    target: "#uiIdle",
    actions: "closeSoftkeyMenu",
  },
] as const;

/** UI36: a key that changes the mode and On/Off close a softkey menu without applying it. */
const closeSoftkeyMenuOnKey = {
  guard: and(["inputFree", "keyChangesMode"]),
  target: "#uiIdle",
  actions: "closeSoftkeyMenu",
} as const;

/** UI27, MO03, CP06: the timeout and a jog press apply the highlighted entry and close the menu. */
const applyAndClose = {
  target: "#uiIdle",
  actions: ["applySoftkeyMenu", "closeSoftkeyMenu"],
} as const;

/** UI28: Back and a short press of Home or Monitor close a softkey menu without applying it. */
const closeSoftkeyMenuOnShortPress = {
  guard: and(["inputFree", "shortPress"]),
  target: "#uiIdle",
  actions: "closeSoftkeyMenu",
} as const;

/** PA52, Input routing order 7: the short release of Monitor closes a pacer prompt and then the softkey menu. */
const closeSoftkeyMenuOnMonitorRelease = {
  guard: and(["noPowerPrompt", "shortPress"]),
  target: "#uiIdle",
  actions: "closeSoftkeyMenu",
} as const;

const menuPart = machineSetup.createStateConfig({
  initial: "idle",
  on: {
    /**
     * OQ-824, C3-OPT-040: a pacer prompt that opens in monitoring mode closes every open menu
     * and the highlight (the main menu, a submenu, the context menus and the softkey context menu).
     */
    "notice.blocked": { guard: "monitoringMode", target: "#uiIdle", actions: CLOSE_ALL },
    /**
     * NI32, C3-OPT-036, C3-SCR-072: every key press restarts the 30 s of the main menu and its
     * submenu, also a press that has no function there (the states below handle the presses that
     * have one).
     */
    "press.*": {
      guard: and(["inputFree", "listMenuOpen"]),
      actions: "restartListMenuTimer",
    },
  },
  states: {
    /** C3-SCR-046, C3-CTL-035: nothing highlighted, no menu. */
    idle: {
      id: "uiIdle",
      on: {
        /** UI01: the first detent highlights curve field 1. */
        "dial.rotate": {
          guard: and(["inputFree", "navigates"]),
          target: "highlight",
          actions: "moveHighlight",
        },
        /** UI05: a jog press in monitoring mode opens the main menu. */
        "dial.press": {
          guard: and(["inputFree", "monitoringMode", "navigates", "hasMainMenu"]),
          target: "mainMenu",
          actions: "openMainMenu",
        },
        "press.soft1": openSoftkeyMenuOnPress,
        "press.soft2": openSoftkeyMenuOnPress,
        "press.soft3": openSoftkeyMenuOnPress,
        "press.soft4": openSoftkeyMenuOnPress,
        "press.soft5": openSoftkeyMenuOnPress,
        "press.soft6": openSoftkeyMenuOnPress,
        "press.soft7": openSoftkeyMenuOnPress,
      },
    },
    /** C3-SCR-047, C3-SCR-048: one field highlighted. */
    highlight: {
      on: {
        ...CLOSERS,
        ...SOFTKEYS_WHILE_OPEN,
        "dial.rotate": { guard: and(["inputFree", "navigates"]), actions: "moveHighlight" },
        "dial.press": {
          guard: and(["inputFree", "navigates", "fieldHasMenu"]),
          target: "contextMenu",
          actions: "openFieldMenu",
        },
        "timer.highlight": closeAndIdle,
        "press.back": { guard: "inputFree", ...closeAndIdle },
      },
    },
    /** C3-SCR-049 to C3-SCR-055: the parameter or curve context menu. */
    contextMenu: {
      on: {
        ...CLOSERS,
        ...SOFTKEYS_WHILE_OPEN,
        "dial.rotate": { guard: "inputFree", actions: "moveMenuRow" },
        "dial.press": [
          {
            guard: and(["inputFree", "rowPressEdits"]),
            target: "contextEdit",
            actions: "startRowEdit",
          },
          {
            guard: and(["inputFree", "rowPressActs"]),
            target: "highlight",
            actions: ["runRowAction", "closeFieldMenu"],
          },
          { guard: and(["inputFree", "rowPressNotices"]), actions: "askForNotice" },
        ],
        "press.back": { guard: "inputFree", target: "highlight", actions: "closeFieldMenu" },
        "ui.menu.close": { target: "highlight", actions: "closeFieldMenu" },
        "timer.menu": closeAndIdle,
      },
    },
    /** C3-SCR-051: a value row in edit. */
    contextEdit: {
      on: {
        ...CLOSERS,
        ...SOFTKEYS_WHILE_OPEN,
        "dial.rotate": { guard: "inputFree", actions: "stepRowEdit" },
        "dial.press": [
          {
            guard: and(["inputFree", "rowClosesMenu"]),
            target: "highlight",
            actions: "confirmRowEdit",
          },
          { guard: "inputFree", target: "contextMenu", actions: "confirmRowEdit" },
        ],
        "press.back": { guard: "inputFree", target: "contextMenu", actions: "discardRowEdit" },
        "ui.menu.close": { target: "highlight", actions: "closeFieldMenu" },
        "timer.menu": closeAndIdle,
      },
    },
    /** C3-SCR-061: the main menu, in monitoring mode only. */
    mainMenu: {
      on: {
        ...CLOSERS,
        ...SOFTKEYS_WHILE_OPEN,
        "dial.rotate": { guard: "inputFree", actions: "moveMainItem" },
        "dial.press": { guard: "inputFree", target: "subMenu", actions: "openSubMenu" },
        "press.back": { guard: "inputFree", ...closeAndIdle },
        "timer.menu": closeAndIdle,
      },
    },
    /** C3-SCR-064: a submenu left of the main menu. */
    subMenu: {
      on: {
        ...CLOSERS,
        ...SOFTKEYS_WHILE_OPEN,
        "dial.rotate": { guard: "inputFree", actions: "moveSubEntry" },
        "dial.press": { guard: "inputFree", actions: "askForNotice" },
        "press.back": { guard: "inputFree", target: "mainMenu", actions: "closeSubMenu" },
        "timer.menu": closeAndIdle,
      },
    },
    /** C3-SCR-056 to C3-SCR-060: a softkey context menu. */
    softkeyMenu: {
      initial: "browse",
      on: {
        "press.soft1": softkeyInSoftkeyMenu,
        "press.soft2": softkeyInSoftkeyMenu,
        "press.soft3": softkeyInSoftkeyMenu,
        "press.soft4": softkeyInSoftkeyMenu,
        "press.soft5": softkeyInSoftkeyMenu,
        "press.soft6": softkeyInSoftkeyMenu,
        "press.soft7": softkeyInSoftkeyMenu,
        "press.on": { guard: "inputFree", target: "#uiIdle", actions: "closeSoftkeyMenu" },
        "press.aed": closeSoftkeyMenuOnKey,
        "press.analyse": closeSoftkeyMenuOnKey,
        "press.manual": closeSoftkeyMenuOnKey,
        "press.charge": closeSoftkeyMenuOnKey,
        "press.pacer": closeSoftkeyMenuOnKey,
        "release.home": closeSoftkeyMenuOnShortPress,
        "release.monitor": closeSoftkeyMenuOnMonitorRelease,
        "mode.enterMonitoring": { target: "#uiIdle", actions: "closeSoftkeyMenu" },
        "mode.enterAed": { target: "#uiIdle", actions: "closeSoftkeyMenu" },
        "mode.enterManual": { target: "#uiIdle", actions: "closeSoftkeyMenu" },
        "mode.enterPacer": { target: "#uiIdle", actions: "closeSoftkeyMenu" },
        "timer.softkeyMenu": applyAndClose,
      },
      states: {
        browse: {
          on: {
            "dial.rotate": { guard: "inputFree", actions: "rotateSoftkeyMenu" },
            "dial.press": [
              {
                guard: and(["inputFree", "entryHasNumber"]),
                target: "volumeEdit",
                actions: "startSoftkeyNumberEdit",
              },
              { guard: "inputFree", ...applyAndClose },
            ],
            "press.back": { guard: "inputFree", target: "#uiIdle", actions: "closeSoftkeyMenu" },
          },
        },
        /** CP07 to CP11: the row `Volume <n>` in edit. */
        volumeEdit: {
          on: {
            "dial.rotate": { guard: "inputFree", actions: "stepSoftkeyNumberEdit" },
            "dial.press": {
              guard: "inputFree",
              target: "#uiIdle",
              actions: ["confirmSoftkeyNumber", "closeSoftkeyMenu"],
            },
            "press.back": {
              guard: "inputFree",
              target: "browse",
              actions: "leaveSoftkeyNumberEdit",
            },
            "timer.softkeyMenu": { target: "#uiIdle", actions: "closeSoftkeyMenu" },
          },
        },
      },
    },
  },
});

/**
 * The keys with a held action and the time block (UI34, UI37 to UI39): a press starts the 3 s hold
 * timer unless a prompt holds the keys, a release before the timer is a short press (guard
 * `shortPress` in the other part), the timer marks the hold as done.
 */
const keysPart = machineSetup.createStateConfig({
  initial: "watching",
  states: {
    watching: {
      on: {
        // A pacer prompt closes at the short release of Monitor and Home, so the hold of these two keys is timed under it (PA52, C3-PAC-083).
        "press.monitor": { guard: "noPowerPrompt", actions: "startKeyHold" },
        "press.home": { guard: "noPowerPrompt", actions: "startKeyHold" },
        "press.browser": { guard: "inputFree", actions: "startKeyHold" },
        "press.event": { guard: "inputFree", actions: "startKeyHold" },
        "press.alarm": { guard: "inputFree", actions: "startKeyHold" },
        "release.monitor": { actions: "endKeyHold" },
        "release.home": { actions: "endKeyHold" },
        "release.browser": { actions: "endKeyHold" },
        "release.event": { actions: "endKeyHold" },
        "release.alarm": { actions: "endKeyHold" },
        "timer.hold.monitor": { actions: "markKeyHeld" },
        "timer.hold.home": { actions: "markKeyHeld" },
        "timer.hold.browser": { actions: "markKeyHeld" },
        "timer.hold.event": { actions: "markKeyHeld" },
        "timer.hold.alarm": { actions: "markKeyHeld" },
        /** UI34: the time block switches between the time of day and the mission time. */
        "timer.statusPhase": { actions: "toggleStatusPhase" },
      },
    },
  },
});

/** The region `ui` (UI01 to UI42, MO01 to MO14, CP01 to CP12, SY01 to SY08): menus, highlight and held keys. */
export const uiRegion = machineSetup.createStateConfig({
  type: "parallel",
  states: { menu: menuPart, keys: keysPart },
});
