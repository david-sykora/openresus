import type {
  AreaSelection,
  NibpSelection,
  Spo2Selection,
  TransmitSelection,
} from "../menus/index.js";
import type { MachineEvent } from "./events.js";

/**
 * The event the machine receives for a setting of an area menu (UI18 to UI21, UI25, UI26): the
 * same event that the key or the region of the setting takes, so the menu has no behaviour of its
 * own (UI-41).
 *
 * @param selection - What the speed dial set in the menu.
 * @returns The event for the regions.
 */
export function eventOfSelection(selection: AreaSelection): MachineEvent {
  switch (selection.area) {
    case "hr":
      return { type: "ui.qrsVolume", volume: selection.volume };
    case "co2":
      return { type: "ui.co2Scale", scale: selection.scale };
    case "spo2":
      return spo2EventOf(selection.selection);
    case "nibp":
      return nibpEventOf(selection.selection);
    case "channel":
      return { type: "ui.channel", ...selection.selection };
    case "transmit":
      return transmitEventOf(selection.selection);
  }
}

function transmitEventOf(selection: TransmitSelection): MachineEvent {
  switch (selection.row) {
    case "send":
      return { type: "tx.send" };
    case "cancel":
      return { type: "tx.cancel" };
    case "report":
      return { type: "ui.transmitReport", report: selection.report };
    case "site":
      return { type: "ui.transmitSite", site: selection.site };
  }
}

function spo2EventOf(selection: Spo2Selection): MachineEvent {
  switch (selection.row) {
    case "parameter":
      return { type: "spo2.parameter", parameter: selection.parameter };
    case "volume":
      return { type: "ui.spo2Setting", setting: "volume", value: selection.volume };
    case "sensitivity":
      return { type: "ui.spo2Setting", setting: "sensitivity", value: selection.sensitivity };
    case "averaging":
      return { type: "ui.spo2Setting", setting: "averaging", value: selection.averagingS };
  }
}

function nibpEventOf(selection: NibpSelection): MachineEvent {
  switch (selection.row) {
    case "start":
      return { type: "nibp.start" };
    case "interval":
      return { type: "ui.nibpInterval", minutes: selection.minutes };
    case "initialPressure":
      return { type: "ui.nibpInitialPressure", mmHg: selection.mmHg };
  }
}
