import { machineSetup } from "../machine-setup.js";
import { dialFreeGuard, outlineMenuGuard } from "./dial-holders.js";
import { notImplementedKeys, transmitKey } from "./not-implemented-rows.js";

/**
 * The `ui` region (UI01 to UI33, UI44): the outline on the home screen and the open
 * menu. The menu itself is driven by the menu engine (`menus/`); an input
 * restarts the menu timeout by re-entering the `menu` state.
 */
export const uiRegion = machineSetup.createStateConfig({
  initial: "home",
  on: {
    /** UI09: a menu already open is replaced. */
    "ui.open": { target: ".menu", actions: "openRequestedMenu" },
    /** UI26: a channel dialog set the source of channel 2 or 3. */
    "ui.channel": { actions: "setChannelSource" },
    /** EV01, PR01, PR05: the keys of the backlog features open the `Not Implemented` panel. */
    ...notImplementedKeys,
    /** TX01: TRANSMIT opens the `Transmit` menu. */
    ...transmitKey,
    "press.options": [
      /** The control matrix of the dialogs of the Manual access: no effect. */
      { guard: "dialogOpen" },
      /** UI08: no effect in the AED protocol. */
      { guard: "aedProtocolState" },
      /** UI07: opens the Options menu. */
      { target: ".menu", actions: "openOptionsMenu" },
    ],
  },
  states: {
    home: {
      initial: "noOutline",
      states: {
        noOutline: {
          entry: "clearOutline",
          on: {
            /** UI01: the first detent in either direction outlines channel 1. */
            "dial.rotate": { guard: dialFreeGuard, target: "outlined", actions: "startOutline" },
          },
        },
        outlined: {
          on: {
            /** UI02: one area per detent, clamped at the ends. */
            "dial.rotate": { guard: dialFreeGuard, actions: "moveOutline" },
            /**
             * UI03: opens the menu of the area. UI04: P1, P2 and the wireless tile open the
             * `Not Implemented` panel. UI05: the other areas have no menu, no effect.
             */
            "dial.press": {
              guard: outlineMenuGuard,
              target: "#monitorL15.on.ui.menu",
              actions: "openOutlinedMenu",
            },
            /** UI06: HOME removes the outline. */
            "press.home": [{ guard: "dialogOpen" }, { target: "noOutline" }],
          },
        },
      },
    },
    menu: {
      /** UI10, UI27 to UI33: HOME, the timeout, a close request or a menu that closed itself go home. */
      always: { guard: "menuClosed", target: "home.noOutline" },
      after: { menuTimeout: { target: "home.noOutline", actions: "closeMenuByTimeout" } },
      on: {
        "dial.rotate": { target: "menu", reenter: true, actions: "turnMenu" },
        "dial.press": [
          /** UI44: a press does nothing in the `Not Implemented` panel, the timeout runs on. */
          { guard: "notImplementedOpen" },
          { target: "menu", reenter: true, actions: "pressMenu" },
        ],
        /** L15-ECG-002, L15-ECG-003: LEAD and SIZE move inside their menus, which restarts the timeout. */
        "press.lead": { target: "menu", reenter: true },
        "press.size": { target: "menu", reenter: true },
        "press.home": { actions: "closeMenu" },
        "menu.close": { actions: "closeMenu" },
        /** X16, M05: in Manual mode CHARGE and ENERGY SELECT close an open menu and act. */
        "press.charge": { guard: "manualMode", actions: "closeMenu" },
        "press.energyUp": { guard: "manualMode", actions: "closeMenu" },
        "press.energyDown": { guard: "manualMode", actions: "closeMenu" },
      },
    },
  },
});
