import type { SelectIntent } from "@openresus/device-sdk";

import { channelSelectionOf } from "./channel-dialog.js";
import { co2ScaleOf } from "./co2-menu.js";
import { qrsVolumeOf } from "./hr-menu.js";
import { nibpSelectionOf } from "./nibp-menu.js";
import { spo2SelectionOf } from "./spo2-menu.js";
import { transmitSelectionOf } from "./transmit-menu.js";

import type { Co2Scale } from "../monitoring/index.js";
import type { ChannelSelection, LowerChannel } from "./channel-dialog.js";
import type { NibpSelection } from "./nibp-menu.js";
import type { Spo2Selection } from "./spo2-menu.js";
import type { TransmitSelection } from "./transmit-menu.js";

/** The QRS volume was set in the HR area menu (UI18). */
export interface HrAreaSelection {
  readonly area: "hr";
  readonly volume: number;
}

/** A row of the SpO2 area menu was set (UI19). */
export interface Spo2AreaSelection {
  readonly area: "spo2";
  readonly selection: Spo2Selection;
}

/** A row of the NIBP area menu was used (UI20, UI21). */
export interface NibpAreaSelection {
  readonly area: "nibp";
  readonly selection: NibpSelection;
}

/** The scale of the CO2 area menu was chosen (UI25). */
export interface Co2AreaSelection {
  readonly area: "co2";
  readonly scale: Co2Scale;
}

/** The waveform of a channel was chosen (UI26). */
export interface ChannelAreaSelection {
  readonly area: "channel";
  readonly selection: ChannelSelection;
}

/** A row of the `Transmit` menu was used (TX02, TX09, TX11). */
export interface TransmitAreaSelection {
  readonly area: "transmit";
  readonly selection: TransmitSelection;
}

/** What a speed dial input did in an area menu: the setting that the machine is told about. */
export type AreaSelection =
  | HrAreaSelection
  | Spo2AreaSelection
  | NibpAreaSelection
  | Co2AreaSelection
  | ChannelAreaSelection
  | TransmitAreaSelection;

/** The menu a select intent came from. */
export interface SelectingMenu {
  /** The ID of the menu (`hr`, `spo2`, `nibp`, `co2` or `channel` for an area menu). */
  readonly id: string;
  /** The channel the `channel` dialog is for. */
  readonly channel?: LowerChannel | undefined;
}

/** Reads a select intent of one kind of area menu. */
type SelectionReader = (menu: SelectingMenu, intent: SelectIntent) => AreaSelection | undefined;

const readHr: SelectionReader = (_menu, { address, value }) => {
  const volume = qrsVolumeOf(address, value);
  return volume === undefined ? undefined : { area: "hr", volume };
};

const readSpo2: SelectionReader = (_menu, { address, value }) => {
  const selection = spo2SelectionOf(address, value);
  return selection === undefined ? undefined : { area: "spo2", selection };
};

const readNibp: SelectionReader = (_menu, { address, value }) => {
  const selection = nibpSelectionOf(address, value);
  return selection === undefined ? undefined : { area: "nibp", selection };
};

const readTransmit: SelectionReader = (_menu, { address, value }) => {
  const selection = transmitSelectionOf(address, value);
  return selection === undefined ? undefined : { area: "transmit", selection };
};

const readCo2: SelectionReader = (_menu, { address, value }) => {
  const scale = co2ScaleOf(address, value);
  return scale === undefined ? undefined : { area: "co2", scale };
};

const readChannel: SelectionReader = (menu, { address, value }) => {
  const selection =
    menu.channel === undefined ? undefined : channelSelectionOf(menu.channel, address, value);
  return selection === undefined ? undefined : { area: "channel", selection };
};

/** The reader of each area menu by menu ID. */
const READERS: ReadonlyMap<string, SelectionReader> = new Map<string, SelectionReader>([
  ["hr", readHr],
  ["spo2", readSpo2],
  ["nibp", readNibp],
  ["co2", readCo2],
  ["channel", readChannel],
  ["transmit", readTransmit],
]);

/**
 * Reads what a select intent of an area menu sets.
 *
 * @param menu - The menu the intent came from.
 * @param intent - The select intent of the SDK menu model.
 * @returns The setting; `undefined` for a menu that is no area menu or a value its row does not allow.
 */
export function areaSelectionOf(
  menu: SelectingMenu,
  intent: SelectIntent,
): AreaSelection | undefined {
  return READERS.get(menu.id)?.(menu, intent);
}
