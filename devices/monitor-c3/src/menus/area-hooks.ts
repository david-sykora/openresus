import type { TranslationKey } from "@openresus/i18n";
import type { EcgLeadSet, MonitorC3Mode, MonitorC3SetupProfile } from "@openresus/protocol";

import { BLANK_LINE } from "./softkey-label.js";

import type { Ecg12Phase } from "../ecg12/index.js";
import type { MetronomeMenuView } from "../metronome/metronome-menu.js";
import type { Co2Phase, DisplaySettings, EcgCurveField } from "../monitoring/channel-state.js";
import type { LeadChoice } from "../monitoring/ecg-leads.js";
import type { NibpIntervalState, NibpMeas, NibpUiView } from "../nibp/nibp-model.js";
import type { PacerMenuView } from "../pacer/pacer-model.js";
import type { Volume } from "../sound/gain.js";
import type { SyncMenuView } from "../sync/sync-menu.js";
import type { TherapyMenuView } from "../therapy/manual-instruction.js";
import type { ContextRow } from "./context-menu.js";
import type { FieldId } from "./field-order.js";
import type { SoftkeyLabel } from "./softkey-label.js";
import type { SoftkeyMenuDefinition, SoftkeySlot } from "./softkey-menu.js";

/** What the monitoring channels contribute to the menus and the labels of the areas (04). */
export interface ChannelSettings {
  /** The display settings of the mission: gain, speeds, filter, unit and scale. */
  readonly display: DisplaySettings;
  /** The leads of the ECG curve fields in monitoring mode. */
  readonly leads: Readonly<Record<EcgCurveField, LeadChoice>>;
  /** The cable on the patient: the chest leads are offered with `twelveLead` only (C3-ECG-032). */
  readonly leadSet: EcgLeadSet;
  /** The applied volume of the QRS/pulse tone (C3-ECG-023). */
  readonly qrsVolume: Volume;
  /** The state of the CO2 sensor: `No Sensor` shows before the first attach (C3-CO2-001). */
  readonly co2Phase: Co2Phase;
}

/** What the NIBP contributes to the labels and the menus of the areas (04, 13-statechart "Softkey line resolution"). */
export interface NibpMenuView {
  /** The user interface: while it is open it owns the softkey line (order 9) and no softkey menu opens (UI24). */
  readonly ui: NibpUiView;
  readonly meas: NibpMeas;
  readonly interval: NibpIntervalState;
}

/** What the areas may look at when they define a menu. */
export interface MenuView {
  readonly mode: MonitorC3Mode;
  readonly setup: MonitorC3SetupProfile;
  readonly channels: ChannelSettings;
  readonly nibp: NibpMenuView;
  /** The stage of manual mode and what the panel shows of it (07). */
  readonly therapy: TherapyMenuView;
  /** The mode, the compression tone volume and the state of the CPR metronome (07). */
  readonly metronome: MetronomeMenuView;
  /** The stored sync mode, which the sync menu highlights when it opens (08). */
  readonly sync: SyncMenuView;
  /** The pacer panel and its prompts, also in monitoring mode, where a prompt shows in the message line (09). */
  readonly pacer: PacerMenuView;
  /** The state of the diagnostic ECG: while it is open it owns the softkey line (order 9) and no softkey menu opens (UI24, 10). */
  readonly ecg12: Ecg12Phase;
}

/**
 * The text of the instruction line of the AED, manual and pacer panel (C3-MSG-001 (c),
 * C3-MSG-019): exactly one text is shown at a time.
 */
export interface InstructionText {
  readonly textKey: TranslationKey;
  /** The jog-dial symbol stands before the text while the jog dial can change the shown value (C3-MSG-007). */
  readonly jogSymbol: boolean;
}

/** Where a text of an area stands in its field (C3-MSG-020). */
export type FieldTextPlace = "afterLabel" | "valuePosition";

/**
 * A text an area draws inside one of its fields: `STIM` and `No Sensor` after the label of a
 * curve field, `No` / `Sensor` in the value position of a parameter field (C3-MSG-020). A text
 * with a line break (`\n`) is shown on several centred lines.
 */
export interface FieldText {
  readonly place: FieldTextPlace;
  readonly textKey: TranslationKey;
}

/** An item of the main menu or an entry of a submenu: its id and the catalogue text (C3-OPT-027, C3-OPT-031). */
export interface ListMenuItem {
  readonly id: string;
  readonly textKey: TranslationKey;
}

/**
 * What the areas contribute to the menu engine and to the screen. The engine owns the highlight,
 * the open and close rules and the timeouts (C3-SCR-046 to C3-SCR-073); the content comes from the
 * areas: the context menus of the fields, the softkey menus of QRS, metronome and sync, the labels
 * of the softkey line of each mode, the main menu tree (`menus/main-menu.ts`), and the texts of the
 * instruction line and of the fields. The device uses `DEVICE_AREA_HOOKS` of
 * `menus/device-hooks.ts`; {@link NO_AREA_HOOKS} leaves every hook empty.
 */
export interface AreaHooks {
  /** The rows of the context menu of a field; `undefined` when the field has none (C3-SCR-049). */
  readonly contextMenu: (field: FieldId, view: MenuView) => readonly ContextRow[] | undefined;
  /** The items of the main menu from top to bottom; empty while no area has defined it (C3-OPT-026, C3-OPT-027). */
  readonly mainMenu: readonly ListMenuItem[];
  /** The entries of the submenu of a main-menu item, given by its id (C3-OPT-031). */
  readonly subMenu: (item: string) => readonly ListMenuItem[];
  /** The softkey context menus in the state of the view: the metronome menu opens on the running mode (C3-CPR-001). */
  readonly softkeyMenus: (view: MenuView) => readonly SoftkeyMenuDefinition[];
  /** The seven labels of the softkey line of a mode when no prompt or menu replaces them (C3-SCR-040). */
  readonly modeSoftkeys: (view: MenuView) => readonly SoftkeyLabel[];
  /** The text of the instruction line of the panel of a mode; `undefined` when it shows none (C3-MSG-019). */
  readonly instructionText: (view: MenuView) => InstructionText | undefined;
  /** The texts of an area inside a curve or parameter field (C3-MSG-020). */
  readonly curveAreaText: (field: FieldId, view: MenuView) => readonly FieldText[];
  /** Whether a softkey changes the softkey labels in the state of the view, which closes an open softkey menu without applying (UI35). */
  readonly changesLabels: (view: MenuView, slot: SoftkeySlot) => boolean;
}

/** The hooks while no area has contributed anything. */
export const NO_AREA_HOOKS: AreaHooks = {
  contextMenu: () => undefined,
  mainMenu: [],
  subMenu: () => [],
  softkeyMenus: () => [],
  modeSoftkeys: () => BLANK_LINE,
  instructionText: () => undefined,
  curveAreaText: () => [],
  changesLabels: () => false,
};

/**
 * Finds the softkey menu a softkey opens in a mode and setup (UI24, MO06). While the NIBP user
 * interface or the 12-lead ECG is open their softkeys belong to them and none opens a menu (UI24,
 * C3-NBP-004, C3-L12-016).
 *
 * @param hooks - The hooks of the areas.
 * @param view - The mode and the setup.
 * @param slot - The softkey.
 * @returns The definition, or `undefined` when the softkey opens no menu there.
 */
export function softkeyMenuFor(
  hooks: AreaHooks,
  view: MenuView,
  slot: SoftkeySlot,
): SoftkeyMenuDefinition | undefined {
  if (view.nibp.ui !== "closed" || view.ecg12 !== "closed") {
    return undefined;
  }
  return hooks
    .softkeyMenus(view)
    .find(
      (definition) =>
        definition.slot === slot &&
        definition.modes.includes(view.mode) &&
        (definition.enabledBy?.(view.setup) ?? true),
    );
}
