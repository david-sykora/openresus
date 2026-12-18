import type { MonitorC3Mode } from "@openresus/protocol";

import { MENU_VOLUME_MIN } from "../metronome/metronome-menu.js";
import { isMetronomeRunning } from "../metronome/metronome-model.js";
import { leadIiValidOf, pacerMenuViewOf } from "../pacer/pacer-view.js";
import { therapyMenuViewOf } from "../therapy/manual-instruction.js";

import type { MenuView } from "../menus/area-hooks.js";
import type { MetronomeMenuView } from "../metronome/metronome-menu.js";
import type { MachineContext } from "./context.js";

/**
 * The mode whose screen is on display: the mode of the device, except while manual mode switches to
 * its panel, when the screen of the previous mode stays for 1.5 s (C3-MAN-004, 13-statechart
 * "Screen resolution").
 *
 * @param context - The context of the machine.
 * @returns The mode to draw.
 */
export function shownModeOf(context: MachineContext): MonitorC3Mode {
  const { therapy } = context;
  return therapy.phase === "entering" ? therapy.enteringFrom : context.mode;
}

/**
 * The mode whose screen is drawn now: the mode on display ({@link shownModeOf}), except that after
 * the AED key from monitoring mode the screen of monitoring mode stays for 0.7 s (C3-AED-004,
 * OQ-674, 13-statechart "Screen resolution", layer 2). The state and the inputs follow the mode of
 * the device from the key press, not this one.
 *
 * @param context - The context of the machine.
 * @returns The mode to draw.
 */
export function drawnModeOf(context: MachineContext): MonitorC3Mode {
  const mode = shownModeOf(context);
  return mode === "aed" && context.therapy.aed?.reveal === "previous" ? "monitoring" : mode;
}

/**
 * The therapy panel and its softkey row are drawn: in AED mode from 1.8 s after the AED key from
 * monitoring mode, between 0.7 s and 1.8 s the area stays empty (C3-AED-004, OQ-803).
 *
 * @param context - The context of the machine.
 * @returns `false` while only the curve fields of AED mode are drawn.
 */
export function isPanelDrawn(context: MachineContext): boolean {
  return !(shownModeOf(context) === "aed" && context.therapy.aed?.reveal === "curves");
}

/** The metronome part of the menu view: its mode, the compression tone volume the row `Volume <n>` shows, and whether it runs. */
function metronomeViewOf(context: MachineContext): MetronomeMenuView {
  const { compression } = context.sound.volumes;
  return {
    mode: context.metronome.mode,
    // `off` cannot occur: the setup allows 3 to 10 for the compression tone (C3-SET-108); it only narrows the type.
    volume: compression === "off" ? MENU_VOLUME_MIN : compression,
    running: isMetronomeRunning(context.metronome),
  };
}

/**
 * What the areas may look at when they define a menu or a label: the mode, the setup in force, the
 * settings of the monitoring channels (04), the stage of manual mode (07) and of AED mode (06), the state of the CPR
 * metronome (07), the stored sync mode (08), the pacer (09) and the diagnostic ECG (10).
 *
 * @param context - The context of the machine.
 * @param mode - The mode to define for; the mode on display when omitted (the start-up draws the labels of the start mode).
 * @returns The view.
 */
export function menuViewOf(
  context: MachineContext,
  mode: MonitorC3Mode = shownModeOf(context),
): MenuView {
  const { monitoring } = context;
  return {
    mode,
    setup: context.setup,
    channels: {
      display: monitoring.display,
      leads: monitoring.ecg.leads,
      leadSet: context.patient?.attachments.ecgLeads.set ?? "none",
      qrsVolume: context.sound.volumes.qrs,
      co2Phase: monitoring.co2.phase,
    },
    nibp: { ui: context.nibp.ui, meas: context.nibp.meas, interval: context.nibp.interval },
    therapy: therapyMenuViewOf(
      context.therapy,
      context.therapyCableConnected,
      context.setup.defib.aedEnergyLocked,
    ),
    metronome: metronomeViewOf(context),
    sync: { mode: context.sync.mode },
    pacer: pacerMenuViewOf(context.pacer, {
      cableConnected: context.therapyCableConnected,
      leadIiValid: leadIiValidOf(context.patient),
      hr: context.monitoring.ecg.hr,
    }),
    ecg12: context.ecg12.phase,
  };
}
