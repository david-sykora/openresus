import {
  createMenuState,
  highlightedItem as definedHighlight,
  menuReducer,
} from "@openresus/device-sdk";
import type { MenuEvent, MenuIntent, MenuState } from "@openresus/device-sdk";
import type { EcgLeadSet } from "@openresus/protocol";

import { areaSelectionOf } from "./area-selection.js";
import { channelDialogState } from "./channel-dialog.js";
import { co2MenuState } from "./co2-menu.js";
import { cprMenu } from "./cpr-menu.js";
import { hrMenuState } from "./hr-menu.js";
import { createLeadMenu, createSizeMenu, stepList } from "./list-menu.js";
import { nibpMenuState } from "./nibp-menu.js";
import { OPTIONS_MENU, OPTIONS_ROW_TARGETS } from "./options-menu.js";
import { spo2MenuState, spo2SelectionClosesMenu } from "./spo2-menu.js";
import { transmitMenuState, transmitSendBlocked } from "./transmit-menu.js";

import type { CprSetting } from "../metronome/index.js";
import type { Ch1Source, Co2Scale } from "../monitoring/index.js";
import type { AreaSelection } from "./area-selection.js";
import type { ChannelSource, LowerChannel } from "./channel-dialog.js";
import type { ListMenu } from "./list-menu.js";
import type { MenuId } from "./menu-catalogue.js";
import type { NibpMenuValues } from "./nibp-menu.js";
import type { Spo2MenuValues } from "./spo2-menu.js";
import type { TransmitMenuValues } from "./transmit-menu.js";

/** A menu that is defined by an SDK menu definition and navigates with the speed dial. */
export interface DefinedMenu {
  readonly kind: "defined";
  readonly id: MenuId;
  readonly state: MenuState;
  /** The channel the `channel` dialog is for (SC-079); absent for every other menu. */
  readonly channel?: LowerChannel;
  /** Whether the `Transmit` menu can send a 12-lead (L15-REP-021); absent for every other menu. */
  readonly twelveLeadAvailable?: boolean;
}

/**
 * A menu without rows and without dial input. The screen draws it as the `Not Implemented` panel
 * (L15-OPT-008): the menus of features that are not in 1.0 (docs/ideas.md) are reached only
 * through it. HOME and the timeout close it.
 */
export interface PlaceholderMenu {
  readonly kind: "placeholder";
  readonly id: MenuId;
}

/** The menu that is open. */
export type OpenMenu = DefinedMenu | PlaceholderMenu | ListMenu;

/** What the `Lead` and `Size` menus open with: the state of channel 1 and the cable. */
export interface MenuOpenContext {
  /** What channel 1 shows. */
  readonly channel1: Ch1Source;
  /** The connected ECG cable. */
  readonly cableSet: EcgLeadSet;
  /** Index of the current ECG size. */
  readonly sizeIndex: number;
  /** The setting the metronome runs with; the `CPR Metronome` menu highlights it. */
  readonly cprSetting: CprSetting;
  /** The pacer is on: the `Lead` menu has no `Paddles` entry (L15-PAC-032, OQ-161). */
  readonly pacing: boolean;
}

/** The context of a device that has not started: channel 1 on `II`, no cable, size `x1.0`, adult no airway. */
const NEUTRAL_CONTEXT: MenuOpenContext = {
  channel1: "II",
  cableSet: "none",
  sizeIndex: 2,
  cprSetting: "adultNoAirway",
  pacing: false,
};

/** The values the area menus open with (SC-072, SC-074, SC-075, SC-078, SC-079). */
export interface AreaMenuContext {
  /** The QRS volume, 0 to 10 (L15-ECG-008). */
  readonly qrsVolume: number;
  readonly spo2: Spo2MenuValues;
  readonly co2Scale: Co2Scale;
  readonly nibp: NibpMenuValues;
  /** The channel the speed dial outlined when the channel dialog opens. */
  readonly channel: LowerChannel;
  /** What that channel is set to. */
  readonly channelSource: ChannelSource;
  /** The values the `Transmit` menu opens with (SC-160). */
  readonly transmit: TransmitMenuValues;
}

/** The values of a device that has not started: the defaults of the power on, no source on channel 2. */
const NEUTRAL_AREAS: AreaMenuContext = {
  qrsVolume: 0,
  spo2: { parameter: "spo2", volume: 0, sensitivity: "normal", averagingS: 8 },
  co2Scale: "autoscale",
  nibp: { interval: "off", initialPressureMmHg: 160 },
  channel: "channel2",
  channelSource: "none",
  transmit: { report: "twelveLead", site: undefined, sites: [], twelveLeadAvailable: false },
};

/** Makes the state of an area menu from the values it opens with. */
type AreaStateFactory = (areas: AreaMenuContext) => MenuState;

const hrState: AreaStateFactory = (areas) => hrMenuState(areas.qrsVolume);
const spo2State: AreaStateFactory = (areas) => spo2MenuState(areas.spo2);
const nibpState: AreaStateFactory = (areas) => nibpMenuState(areas.nibp);
const co2State: AreaStateFactory = (areas) => co2MenuState(areas.co2Scale);

/** The state of each area menu other than the channel dialog, by menu ID. */
const AREA_STATES: ReadonlyMap<MenuId, AreaStateFactory> = new Map<MenuId, AreaStateFactory>([
  ["hr", hrState],
  ["spo2", spo2State],
  ["nibp", nibpState],
  ["co2", co2State],
]);

/** Opens one menu that needs more than the area values: `Options`, `CPR Metronome`, `Transmit`, the channel dialog, `Lead` and `Size`. */
type MenuOpener = (context: MenuOpenContext, areas: AreaMenuContext) => OpenMenu;

const OPENERS: ReadonlyMap<MenuId, MenuOpener> = new Map<MenuId, MenuOpener>([
  [
    "options",
    (): OpenMenu => ({ kind: "defined", id: "options", state: createMenuState(OPTIONS_MENU) }),
  ],
  [
    "cpr",
    (context): OpenMenu => ({
      kind: "defined",
      id: "cpr",
      state: createMenuState(cprMenu(context.cprSetting)),
    }),
  ],
  [
    "transmit",
    (_context, areas): OpenMenu => ({
      kind: "defined",
      id: "transmit",
      state: transmitMenuState(areas.transmit),
      twelveLeadAvailable: areas.transmit.twelveLeadAvailable,
    }),
  ],
  [
    "channel",
    (_context, areas): OpenMenu => ({
      kind: "defined",
      id: "channel",
      state: channelDialogState(areas.channel, areas.channelSource),
      channel: areas.channel,
    }),
  ],
  [
    "lead",
    (context): OpenMenu => createLeadMenu(context.cableSet, context.channel1, context.pacing),
  ],
  ["size", (context): OpenMenu => createSizeMenu(context.sizeIndex)],
]);

/**
 * Opens a menu.
 *
 * @param id - The menu to open.
 * @param context - The state `Lead`, `Size` and `CPR Metronome` open with; the other menus ignore it.
 * @param areas - The values the HR, SpO2, NIBP, CO2 and channel menus open with.
 * @returns The `Lead` and `Size` menus as list menus with the current entry
 * highlighted, the `Options`, `CPR Metronome` and area menus as defined menus
 * with their first row (or the active setting) highlighted, every other menu
 * as a placeholder.
 */
export function openMenu(
  id: MenuId,
  context: MenuOpenContext = NEUTRAL_CONTEXT,
  areas: AreaMenuContext = NEUTRAL_AREAS,
): OpenMenu {
  const opener = OPENERS.get(id);
  if (opener !== undefined) {
    return opener(context, areas);
  }
  const areaState = AREA_STATES.get(id)?.(areas);
  return areaState === undefined
    ? { kind: "placeholder", id }
    : { kind: "defined", id, state: areaState };
}

function stepPlaceholder(menu: PlaceholderMenu, event: MenuEvent): OpenMenu | undefined {
  return event.type === "home" || event.type === "timeout" ? undefined : menu;
}

/** What an input did to the open menu. */
export interface MenuStep {
  /** The menu after the input; `undefined` when it closed. */
  readonly menu: OpenMenu | undefined;
  /** The settings the input changed in an area menu, in order (UI18 to UI21, UI25, UI26). */
  readonly selections: readonly AreaSelection[];
}

/** The settings of an area menu that a select intent changed (none for every other row). */
function selectionsOf(menu: DefinedMenu, intent: MenuIntent): readonly AreaSelection[] {
  const selection = intent.type === "select" ? areaSelectionOf(menu, intent) : undefined;
  return selection === undefined ? [] : [selection];
}

/** The menu a select intent of the `Options` menu opens (UI27 to UI32). */
function optionsTargetOf(intent: MenuIntent): readonly MenuId[] {
  const target =
    intent.type === "select" ? OPTIONS_ROW_TARGETS.get(intent.path.join("/")) : undefined;
  return target === undefined ? [] : [target];
}

/** A press on `Send` of the `Transmit` menu while it is greyed does nothing (L15-REP-021, OQ-379). */
function pressesBlockedSend(menu: DefinedMenu, event: MenuEvent): boolean {
  const row = definedHighlight(menu.state);
  return (
    menu.id === "transmit" &&
    event.type === "press" &&
    row?.id === "send" &&
    menu.state.editing === undefined &&
    transmitSendBlocked(menu.state, menu.twelveLeadAvailable ?? false)
  );
}

function stepDefined(menu: DefinedMenu, event: MenuEvent): MenuStep {
  if (pressesBlockedSend(menu, event)) {
    return { menu, selections: [] };
  }
  const reduction = menuReducer(menu.state, event);
  const selections = reduction.intents.flatMap((intent) => selectionsOf(menu, intent));
  const closed =
    reduction.intents.some((intent) => intent.type === "close") || selections.some(closesMenu);
  if (closed) {
    return { menu: undefined, selections };
  }
  const target = reduction.intents.flatMap(optionsTargetOf).at(0);
  return {
    menu: target === undefined ? { ...menu, state: reduction.state } : openMenu(target),
    selections,
  };
}

/** `COHb` and `MetHb` close the whole menu (UI19); `Send` and `Cancel...` close the `Transmit` menu (TX02, TX03, TX09). */
function closesMenu(selection: AreaSelection): boolean {
  if (selection.area === "transmit") {
    return selection.selection.row === "send" || selection.selection.row === "cancel";
  }
  return selection.area === "spo2" && spo2SelectionClosesMenu(selection.selection);
}

/**
 * Applies one input to the open menu (L15-SCR-051, L15-CTL-053) and reports the settings of an
 * area menu that it changed.
 *
 * @param menu - The open menu.
 * @param event - A dial turn or press, HOME, or the menu timeout.
 * @returns The menu after the input and the selections the machine must be told about.
 */
export function stepMenuWithSelections(menu: OpenMenu, event: MenuEvent): MenuStep {
  switch (menu.kind) {
    case "placeholder":
      return { menu: stepPlaceholder(menu, event), selections: [] };
    case "list":
      return { menu: stepList(menu, event), selections: [] };
    case "defined":
      return stepDefined(menu, event);
  }
}

/**
 * Applies one input to the open menu (L15-SCR-051, L15-CTL-053).
 *
 * @param menu - The open menu.
 * @param event - A dial turn or press, HOME, or the menu timeout.
 * @returns The menu after the input: the same menu with the highlight moved, the
 * menu a selected row opens (UI27 to UI32), or `undefined` when the menu closed
 * (HOME, timeout, `User Test`, UI33, or `COHb` and `MetHb`, UI19).
 */
export function stepMenu(menu: OpenMenu, event: MenuEvent): OpenMenu | undefined {
  return stepMenuWithSelections(menu, event).menu;
}
