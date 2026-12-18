import { and, not, or, stateIn } from "xstate";

import { isEcg12Open } from "../ecg12/index.js";
import { softkeyMenuFor } from "../menus/area-hooks.js";
import { highlightedRow, pressOnRow } from "../menus/context-menu.js";
import { highlightedEntry } from "../menus/softkey-menu.js";
import { METRONOME_OFF_LABEL_KEY, METRONOME_OFF_SLOT } from "../metronome/metronome-menu.js";
import { blocksNotice, holdsJog, isPacerActive, isPromptOpen } from "../pacer/pacer-model.js";
import { hasNoSupply, isPowerExhausted } from "../power/battery-model.js";
import { ownsJog } from "../therapy/aed-energy.js";
import { codeWithDigit } from "./code-entry.js";
import { CODE_LENGTH } from "./constants.js";
import { ecg12TakesInput } from "./ecg12-input.js";
import { holdKeyOf, softkeySlotOf } from "./keys.js";
import { menuViewOf } from "./menu-view.js";
import { keyActsInMode, keyChangesMode } from "./mode-keys.js";

import type { MachineContext } from "./context.js";
import type { MachineEvent } from "./machine-event.js";

/** The context and event a guard sees. */
interface GuardArgs {
  readonly context: MachineContext;
  readonly event: MachineEvent;
}

/** The catalogue keys of the monitoring labels that show the Not Implemented notice (NI08, NI09, NI11, C3-SCR-044); `D-ECG` opens the diagnostic ECG (NI10 is retired, DG01). */
const NOTICE_LABEL_KEYS: ReadonlySet<string> = new Set([
  "device.monitorC3.softkey.views",
  "device.monitorC3.softkey.trend",
  "device.monitorC3.softkey.ltEcg",
]);

/** The catalogue key of the label `D-ECG` of the monitoring line (C3-SCR-044). */
const ECG12_LABEL_KEY = "device.monitorC3.softkey.ecg12";

function slotOfEvent(args: GuardArgs): ReturnType<typeof softkeySlotOf> {
  return softkeySlotOf(args.event.type);
}

/** Whether the label of a softkey is greyed, which means it has no function (C3-SCR-042, MO06). */
function isGreyed(context: MachineContext, slot: number): boolean {
  const label = context.hooks.modeSoftkeys(menuViewOf(context)).at(slot - 1);
  return label?.kind === "text" && label.greyed === true;
}

/** The guards of the statechart (13-statechart, "Transition tables"). */
export const machineGuards = {
  /**
   * No power prompt takes this input: a power-off prompt or the code entry takes its keys first
   * (Input routing, X24). The power-down count takes only the On/Off press, every other input acts
   * normally (C3-PWR-048). While manual mode switches to its panel every input but On/Off is ignored
   * (Input routing, order 9; C3-MAN-004, OM10, MA38). The pacer region reads its keys with this
   * guard, because a pacer prompt is its own.
   */
  noPowerPrompt: and([
    or([stateIn("#promptNone"), and([stateIn("#promptPowerDown"), not("isOnPress")])]),
    or([not("manualEntering"), "isOnPress"]),
  ]),
  /**
   * No prompt and no open 12-lead ECG takes this input: a power prompt or a pacer prompt takes its keys
   * first (Input routing, orders 4 to 7), and the open 12-lead ECG takes its softkeys, the jog dial,
   * Back, the short press of Monitor and Home and the keys of the other modes before every region
   * but the power prompts (order 10; DG22, DG23, DG24).
   */
  inputFree: and(["noPowerPrompt", not("pacerPromptOpen"), "ecg12Free"]),
  /** The open 12-lead ECG does not take this input (Input routing, order 10); always true while it is closed. */
  ecg12Free: ({ context, event }: GuardArgs): boolean => !ecg12TakesInput(context, event),
  /** The region `ecg12` is not `closed` (13-statechart, `ecg12Open`; C3-L12-008, C3-L12-047). */
  ecg12Open: ({ context }: GuardArgs): boolean => isEcg12Open(context.ecg12),
  /**
   * The power-down count has no use for a manual-mode key that needs the access code: it has no
   * effect and the count goes on, so the 12-lead ECG stays open (Input routing, order 6; OQ-578).
   */
  countBlocksCode: and([stateIn("#promptPowerDown"), "manualCodeRequired"]),
  isOnPress: ({ event }: GuardArgs): boolean => event.type === "press.on",

  /** C3-PWR-085, OQ-558: the manual-mode code is required and was not entered in this mission. */
  manualCodeRequired: ({ context }: GuardArgs): boolean =>
    context.setup.access.manualDefibCodeRequired && !context.unlocked,
  powerExhausted: ({ context }: GuardArgs): boolean =>
    isPowerExhausted(context.slots, context.mains),
  noSupply: ({ context }: GuardArgs): boolean => hasNoSupply(context.slots, context.mains),
  powerDownAboveOne: ({ context }: GuardArgs): boolean => context.powerDownCount > 1,
  startsInMonitoring: ({ context }: GuardArgs): boolean => context.startMode === "monitoring",
  startsInAed: ({ context }: GuardArgs): boolean => context.startMode === "aed",
  startsInManual: ({ context }: GuardArgs): boolean => context.startMode === "manual",
  selfTestFails: ({ context }: GuardArgs): boolean =>
    context.setup.simulation.selfTestResult === "fail",
  /** C3-PWR-095: the profile that becomes active at this switch-on (the pending one, else the one in force) starts instantly. */
  instantStart: ({ context }: GuardArgs): boolean =>
    (context.pending?.profile ?? context.setup).simulation.startMode === "instant",
  /** C3-PWR-095: the mission in progress started instantly, so no start-up sequence ran and the self-test counts as passed. */
  instantMission: ({ context }: GuardArgs): boolean =>
    context.setup.simulation.startMode === "instant",
  darkPalette: ({ context }: GuardArgs): boolean => context.setup.display.colours === "inverted",
  monitoringMode: ({ context }: GuardArgs): boolean => context.mode === "monitoring",
  voicePlaying: ({ context }: GuardArgs): boolean => context.sound.voice.playing !== undefined,

  /** The pacer is active: its intensity is above 0 mA and it is not switched off, whatever its state (C3-PAC-097, OQ-733). */
  pacerActive: ({ context }: GuardArgs): boolean => isPacerActive(context.pacer),
  /** A pacer prompt is open: `Pause pacing?`, `Continue pacing?`, `Switch off pacer?` or the FIX prompt (C3-PAC-095, OQ-731). */
  pacerPromptOpen: ({ context }: GuardArgs): boolean => isPromptOpen(context.pacer),
  /** `Switch off pacer?` was confirmed for the AED or Analyse key (PA37, OM13). */
  defibToAed: ({ event }: GuardArgs): boolean =>
    event.type === "pacer.defibConfirmed" && (event.target === "aed" || event.target === "analyse"),
  /** `Switch off pacer?` was confirmed for the Manual or Charge key (PA37, OM13). */
  defibToManual: ({ event }: GuardArgs): boolean =>
    event.type === "pacer.defibConfirmed" &&
    (event.target === "manual" || event.target === "charge"),
  /** Manual mode is switching to its panel: the 1.5 s of `manual.entering` (C3-MAN-004, OQ-681). */
  manualEntering: ({ context }: GuardArgs): boolean => context.therapy.phase === "entering",
  /** The pads are plugged into the device (instructor condition "therapy cable", MD-11). */
  cableConnected: ({ context }: GuardArgs): boolean => context.therapyCableConnected,
  /** The NIBP user interface is open (monitoring mode only, NB01, NB03): it owns the jog dial (C3-CTL-035). */
  nibpUiOpen: ({ context }: GuardArgs): boolean => context.nibp.ui !== "closed",
  /**
   * The jog dial belongs to a value or is swallowed: the AED energy while its selection is active
   * (AE37, AE38), the manual energy while the jog dial is assigned to it, and the hold (Async and
   * sync) and abort stages of a shock (Jog-dial routing, orders 4 and 5; C3-CTL-038, C3-AED-065,
   * MA39), and in pacer mode a selected pacer field, the mode selection and the placement picture
   * (C3-PAC-093).
   */
  jogAssignedToValue: ({ context }: GuardArgs): boolean => {
    const { therapy } = context;
    if (context.mode === "pacer") {
      return holdsJog(context.pacer);
    }
    if (context.mode === "aed") {
      return (
        therapy.aed !== undefined &&
        ownsJog(therapy.aed, context.therapyCableConnected, context.setup.defib.aedEnergyLocked)
      );
    }
    return (
      context.mode === "manual" &&
      (therapy.jogOnEnergy ||
        therapy.phase === "shockHold" ||
        therapy.phase === "syncHold" ||
        therapy.phase === "aborting")
    );
  },

  /** C3-CTL-054: the key was released before its hold timer fired. */
  shortPress: ({ context, event }: GuardArgs): boolean => {
    const key = holdKeyOf(event.type);
    return key !== undefined && context.ui.holdPending.includes(key);
  },
  /** UI31, UI36: the key has a function in the current mode. */
  keyActs: ({ context, event }: GuardArgs): boolean =>
    keyActsInMode(event.type, menuViewOf(context)),
  keyChangesMode: ({ context, event }: GuardArgs): boolean =>
    keyChangesMode(event.type, context.mode),

  /** C3-SCR-049: the highlighted field has a context menu. */
  fieldHasMenu: ({ context }: GuardArgs): boolean => {
    const { highlight } = context.ui;
    return (
      highlight !== undefined &&
      context.hooks.contextMenu(highlight, menuViewOf(context)) !== undefined
    );
  },
  /**
   * C3-OPT-016, NI14: the Not Implemented notice may be shown. The start-up sequence and the
   * shutdown image lie outside the state `on`, so the region never sees them; the rest is that no
   * pacer prompt and no placement picture is shown (`blocksNotice`, C3-PAC-094).
   */
  noticeAllowed: ({ context }: GuardArgs): boolean => !blocksNotice(context.pacer),
  /** DG01, DG02: the softkey of the press carries the label `D-ECG`, which is never greyed (C3-L12-004, C3-SCR-044). */
  softkeyIsEcg12: ({ context, event }: GuardArgs): boolean => {
    const slot = softkeySlotOf(event.type);
    const label =
      slot === undefined ? undefined : context.hooks.modeSoftkeys(menuViewOf(context)).at(slot - 1);
    return label?.kind === "text" && label.greyed !== true && label.textKey === ECG12_LABEL_KEY;
  },
  /** NI08, NI09, NI11: the softkey of the press carries a label whose function is the notice (`Views`, `Trend`, `LT-ECG`). */
  softkeyShowsNotice: ({ context, event }: GuardArgs): boolean => {
    const slot = softkeySlotOf(event.type);
    const label =
      slot === undefined ? undefined : context.hooks.modeSoftkeys(menuViewOf(context)).at(slot - 1);
    return label?.kind === "text" && label.greyed !== true && NOTICE_LABEL_KEYS.has(label.textKey);
  },
  /** The main menu or a submenu is open (NI32, C3-OPT-036). */
  listMenuOpen: ({ context }: GuardArgs): boolean => context.ui.list !== undefined,
  /** C3-OPT-026: the main menu is defined. */
  hasMainMenu: ({ context }: GuardArgs): boolean => context.hooks.mainMenu.length > 0,
  rowPressEdits: ({ context }: GuardArgs): boolean =>
    context.ui.menu !== undefined && pressOnRow(context.ui.menu) === "edit",
  rowPressActs: ({ context }: GuardArgs): boolean =>
    context.ui.menu !== undefined && pressOnRow(context.ui.menu) === "action",
  rowPressNotices: ({ context }: GuardArgs): boolean =>
    context.ui.menu !== undefined && pressOnRow(context.ui.menu) === "notice",
  /** UI12: the confirmed row is one that closes the menu (ECG lead, gain, sweep speed). */
  rowClosesMenu: ({ context }: GuardArgs): boolean =>
    context.ui.menu !== undefined && highlightedRow(context.ui.menu)?.kind === "closingValue",

  /** UI24: the softkey opens a softkey context menu in this mode. */
  softkeyOpensMenu: ({ context, event }: GuardArgs): boolean => {
    const slot = softkeySlotOf(event.type);
    return (
      slot !== undefined &&
      !isGreyed(context, slot) &&
      softkeyMenuFor(context.hooks, menuViewOf(context), slot) !== undefined
    );
  },
  /** UI30: the softkey has a label that is not greyed, so it has a function (C3-CTL-031, MO06). */
  softkeyLabelled: ({ context, event }: GuardArgs): boolean => {
    const slot = softkeySlotOf(event.type);
    const label =
      slot === undefined ? undefined : context.hooks.modeSoftkeys(menuViewOf(context)).at(slot - 1);
    return (
      label !== undefined &&
      label.kind !== "blank" &&
      !(label.kind === "text" && label.greyed === true)
    );
  },
  /** UI35: the softkey changes the softkey labels. */
  softkeyChangesLabels: ({ context, event }: GuardArgs): boolean => {
    const slot = softkeySlotOf(event.type);
    return (
      slot !== undefined &&
      !isGreyed(context, slot) &&
      context.hooks.changesLabels(menuViewOf(context), slot)
    );
  },
  /** CP20: softkey 7 reads `Metr. off` (monitoring mode, metronome running, NIBP interface closed) and is not greyed (C3-CPR-023). */
  metronomeOffLabelled: ({ context }: GuardArgs): boolean => {
    const label = context.hooks.modeSoftkeys(menuViewOf(context)).at(METRONOME_OFF_SLOT - 1);
    return (
      label?.kind === "text" && label.textKey === METRONOME_OFF_LABEL_KEY && label.greyed !== true
    );
  },
  /** UI25: the softkey is the one that opened the open softkey menu. */
  softkeyOfOpenMenu: ({ context, event }: GuardArgs): boolean =>
    context.ui.softkeyMenu !== undefined &&
    slotOfEvent({ context, event }) === context.ui.softkeyMenu.definition.slot,
  /** CP07: the highlighted entry holds a number in edit. */
  entryHasNumber: ({ context }: GuardArgs): boolean =>
    context.ui.softkeyMenu !== undefined &&
    highlightedEntry(context.ui.softkeyMenu)?.edit !== undefined,

  /** PW35: the fourth digit completes the code and it is the right one. */
  codeCorrect: ({ context, event }: GuardArgs): boolean => {
    const code = codeWithDigit(context, event.type);
    return code.length === CODE_LENGTH && code === context.setup.access.manualDefibCode;
  },
  /** PW36: the fourth digit completes a wrong code. */
  codeWrong: ({ context, event }: GuardArgs): boolean => {
    const code = codeWithDigit(context, event.type);
    return code.length === CODE_LENGTH && code !== context.setup.access.manualDefibCode;
  },
};

/** The combinations of guards that the regions use more than once. */
export const combinedGuards = {
  /** The navigation keys act on the field highlight: no value owns the jog dial, and the NIBP interface and the 12-lead ECG are closed (`navigates`). */
  navigates: and([not("nibpUiOpen"), not("jogAssignedToValue"), not("ecg12Open")]),
};
