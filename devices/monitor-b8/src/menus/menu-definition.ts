import type { TranslationKey } from "@openresus/i18n";
import type { EcgLeadSet, MonitorB8SetupProfile } from "@openresus/protocol";

import type { LimitField, LimitSetting } from "../alarm/alarm-settings.js";
import type { DisplayedValues } from "../alarm/displayed-values.js";
import type {
  AlarmLimitsEvent,
  AudioActivateAllEvent,
  AudioPauseAllEvent,
  NibpKeyEvent,
  TwelveLeadOpenEvent,
} from "../machine/key-events.js";
import type { NibpSignals } from "../nibp/nibp-signals.js";

/**
 * The data model of a menu (B8-SCR-052 to B8-SCR-078): a menu is data, one pure reducer
 * (`panel-reducer.ts` and `panel-values.ts`) interpret it and the components only draw its state (UI-41). A menu has a
 * title, optional submenu tabs, tabs and pages of controls that its owner places by column `x` and
 * row (B8-SCR-071).
 */

/** The text of a choice of a list, spinner or selection key: a catalogue key, or a number and unit as written. */
export interface KeyChoice {
  readonly kind: "key";
  readonly key: TranslationKey;
}

/** A choice whose text is a formatted value (`2.5 min`) and needs no translation. */
export interface PlainChoice {
  readonly kind: "text";
  readonly text: string;
}

/** One value of a list, spinner, volume spinner or selection key. */
export type ChoiceText = KeyChoice | PlainChoice;

/** A button shows the Not Implemented notice (B8-OPT-022, B8-OPT-064). */
export interface NoticeOutcome {
  readonly kind: "notice";
}

/** The events a button raises for a function that is not the panel's own (B8-NBP-012, B8-OPT-052, B8-ALM-169, B8-ALM-166). */
export type ButtonEvent =
  | TwelveLeadOpenEvent
  | NibpKeyEvent
  | AudioPauseAllEvent
  | AudioActivateAllEvent
  | AlarmLimitsEvent;

/** A button raises an event of a function that is not the panel's own: a NIBP function (B8-NBP-012), the 12-lead view (B8-OPT-052), an audio key or a limit button (B8-ALM-166, B8-ALM-169). */
export interface EventOutcome {
  readonly kind: "event";
  readonly event: ButtonEvent;
}

/** A button opens a submenu in the same panel; `Previous Menu` returns (B8-SCR-076, B8-SCR-077). */
export interface SubmenuOutcome {
  readonly kind: "submenu";
  readonly menu: string;
}

/** A bar opens the menu of its parameter at its alarm tab, in place of the open panel, and puts the focus on a control of it (B8-ALM-165, UI04). */
export interface OpenOutcome {
  readonly kind: "open";
  readonly menu: string;
  readonly submenu: string | undefined;
  readonly tab: string;
  /** The control that takes the focus; the first control of the page when `undefined`. */
  readonly focus: string | undefined;
}

/** A group key selects the group whose rows the page lists (B8-ALM-167). */
export interface GroupOutcome {
  readonly kind: "group";
  readonly group: string;
}

/** What a button or a selection key does when it acts (B8-SCR-083). */
export type ButtonOutcome =
  NoticeOutcome | EventOutcome | SubmenuOutcome | OpenOutcome | GroupOutcome;

/** A small white icon left of a control: the person of `Admit/ Discharge` (B8-OPT-021), the stopwatch of NIBP Auto and the cuff of `Start Manual NIBP` (B8-NBP-070, OQ-1451). */
export type ControlIcon = "person" | "stopwatch" | "cuff";

/** The width and height of a control that is not 158 x 58 px (the bars and scales of the alarm pages, OQ-1479). */
export interface ControlSize {
  readonly width: number;
  readonly height: number;
}

/** What every control has: the id, the column `x`, the row and whether it takes input. */
export interface ControlBase {
  /** Unique in its menu. */
  readonly id: string;
  /** Left edge in logical px (B8-SCR-071). */
  readonly x: number;
  /** The row, counted from 0; a fraction places the control between two rows of the grid (B8-SCR-071). */
  readonly row: number;
  /** A disabled control takes no input and the knob skips it (B8-SCR-075). */
  readonly enabled: boolean;
  /** The size when it is not the 158 x 58 px of B8-SCR-071; the grid size when omitted. */
  readonly size?: ControlSize;
  /** The table row the control belongs to: the row is highlighted while one of its controls has the focus (B8-ALM-181). */
  readonly rowId?: string;
}

/** A button (B8-SCR-073). */
export interface ButtonControl extends ControlBase {
  readonly kind: "button";
  /** The label; none for the next-page key, which shows a triangle instead (B8-ALM-166). */
  readonly labelKey: TranslationKey | undefined;
  /** A right-pointing triangle in the middle of the button, in place of a label (B8-ALM-166, OQ-1479). */
  readonly glyph?: "next";
  /** The chevron of a button that opens a menu (B8-SCR-073). */
  readonly chevron: boolean;
  readonly icon: ControlIcon | undefined;
  readonly outcome: ButtonOutcome;
}

/** A selection key, 137 px high, with a state below its label (B8-SCR-073). */
export interface SelectionControl extends ControlBase {
  readonly kind: "selection";
  readonly labelKey: TranslationKey;
  /** The field label left of the key (`NIBP Auto`, B8-NBP-070); `undefined` for none. */
  readonly heading: TranslationKey | undefined;
  /** The icon left of the key. */
  readonly icon: ControlIcon | undefined;
  /** The states the owner shows below the line; the value of the control selects one. */
  readonly choices: readonly ChoiceText[];
  readonly outcome: ButtonOutcome;
}

/** A symbol of a field: the heart right of `Beat Source` (B8-ECG-051), the pale asterisk after the label of `Cuff Size` (B8-NBP-070, OQ-1451) and the bell left of an alarm volume spinner, white or in the colour of the low priority (B8-ALM-169). */
export type ControlSymbol = "heart" | "asterisk" | "bell" | "bellLow";

/** A drop-down list, a spinner or a volume spinner: a label left of a field that holds one of several choices. */
export interface ChoiceControl extends ControlBase {
  readonly kind: "list" | "spinner" | "volume";
  readonly labelKey: TranslationKey | undefined;
  readonly choices: readonly ChoiceText[];
  /** A touch or knob press shows the Not Implemented notice instead of opening the list (B8-ECG-054, B8-CO2-015). */
  readonly notice: boolean;
  /** A symbol of the field. */
  readonly symbol: ControlSymbol | undefined;
  /** The gap between the field label and the field in px when it is not the 6 px of B8-SCR-072 (`Alarm Light`/`%`, B8-ALM-169). */
  readonly labelGap?: number;
}

/** A check box: its value is 0 or 1 (B8-SCR-073). */
export interface CheckboxControl extends ControlBase {
  readonly kind: "checkbox";
  /** The label right of the box; none in a table column that has its own heading (B8-ALM-180). */
  readonly labelKey: TranslationKey | undefined;
}

/** A radio button: the value of its group is the number of the selected option (B8-SCR-073). */
export interface RadioControl extends ControlBase {
  readonly kind: "radio";
  readonly labelKey: TranslationKey;
  /** The value id that the radio buttons of one group share. */
  readonly group: string;
  /** The value of the group when this button is selected. */
  readonly option: number;
  /** The label of the group, drawn like a field label left of the first button of the group. */
  readonly heading: TranslationKey | undefined;
}

/** A bar of `Alarm Limits`: the limits of one alarm and the displayed value (B8-ALM-162 to B8-ALM-165). */
export interface BarControl extends ControlBase {
  readonly kind: "bar";
  readonly field: LimitField;
  /** The two-line label on top of the bar. */
  readonly labelKey: TranslationKey;
  /** Opens the menu of the parameter at its alarm tab (B8-ALM-165). */
  readonly outcome: OpenOutcome;
}

/** A vertical scale with the marker of the displayed value, in a column of an `Alarms` tab (B8-ALM-182). */
export interface ScaleControl extends ControlBase {
  readonly kind: "scale";
  readonly field: LimitField;
  /** The unit under the scale (`%`, `/min`, `mmHg`, `°C`). */
  readonly unitKey: TranslationKey;
}

/** A text that takes no input: a heading, the name of a table row, or the displayed value of a row (`Value /min`, B8-ALM-181). */
export interface TextControl extends ControlBase {
  readonly kind: "text";
  /** The text; empty for a value that shows the displayed value of `field`. */
  readonly labelKey: TranslationKey | undefined;
  /** The alarm whose displayed value the text shows, `---` for none. */
  readonly field: LimitField | undefined;
  readonly align: "start" | "middle";
}

/** The band behind a table row: filled while one of its controls has the focus (B8-ALM-181). */
export interface BandControl extends ControlBase {
  readonly kind: "band";
}

/** A control of a page. */
export type ControlDefinition =
  | ButtonControl
  | SelectionControl
  | ChoiceControl
  | CheckboxControl
  | RadioControl
  | BarControl
  | ScaleControl
  | TextControl
  | BandControl;

/** The controls that take input: every kind except a text, a scale and a band. */
export type InputControl = Exclude<ControlDefinition, ScaleControl | TextControl | BandControl>;

/**
 * Whether a control takes input: a text, a scale and a band only show something (B8-ALM-181,
 * B8-ALM-182), so they are no focus targets and the knob skips them.
 *
 * @param control - The control.
 * @returns `true` for a control that a touch or the knob can act on.
 */
export function takesInput(control: ControlDefinition): control is InputControl {
  return control.kind !== "text" && control.kind !== "scale" && control.kind !== "band";
}

/** A tab: its label, whether it shows the notice instead of being selected, and its page (B8-SCR-069, B8-OPT-060). */
export interface TabDefinition {
  readonly id: string;
  readonly labelKey: TranslationKey;
  /** A release or knob press shows the notice and the selection stays (B8-OPT-060, B8-OPT-062). */
  readonly notice: boolean;
  /** A disabled tab takes no touch, the knob skips it and it shows no notice (B8-SCR-075). */
  readonly enabled: boolean;
  readonly controls: readonly ControlDefinition[];
}

/** A submenu tab of the first row of a two-row menu, with the tabs of its page (B8-SCR-070). */
export interface SubmenuDefinition {
  readonly id: string;
  readonly labelKey: TranslationKey;
  readonly notice: boolean;
  /** Always `true`: a submenu tab is never disabled; the field keeps the tabs uniform. */
  readonly enabled: boolean;
  readonly tabs: readonly TabDefinition[];
}

/**
 * What an owner shows in a panel besides the structure: the current value of every value control
 * (the index of its choice, 0 or 1 for a check box, the selected option of a radio group) and the
 * controls whose function is running (B8-SCR-074).
 */
export interface PanelValues {
  readonly numbers: ReadonlyMap<string, number>;
  readonly active: ReadonlySet<string>;
  /** The limits of every parameter alarm, for the bars of `Alarm Limits` (B8-ALM-163, B8-ALM-164). */
  readonly limits?: ReadonlyMap<LimitField, LimitSetting>;
  /**
   * The displayed values for the value lines, markers and `Value /min` cells (B8-ALM-163,
   * B8-ALM-181, B8-ALM-182); like `progress` the screen adds them, because they follow its clock.
   */
  readonly displayed?: DisplayedValues;
  /**
   * The filled fraction, 0 to 1, of the progress bar inside a selection key, by control id (B8-NBP-012);
   * it follows the clock of the screen, so the screen adds it to the values of the owner.
   */
  readonly progress?: ReadonlyMap<string, number>;
}

/** Values of a menu that shows none. */
export const NO_VALUES: PanelValues = { numbers: new Map(), active: new Set() };

/** What the live menus read besides the settings: the cable on the patient (B8-ECG-003) and the NIBP state (B8-NBP-012). */
export interface MenuScene {
  readonly leadSet: EcgLeadSet;
  readonly settings: MonitorB8SetupProfile;
  /** Whether a measurement, NIBP Auto and STAT run: the labels and the active look of the NIBP buttons follow it. */
  readonly nibp: NibpSignals;
  /** `Apnea (CO2)` is switched on; the setup profile has no field for it (B8-ALM-184, OQ-1477). */
  readonly apneaAlarmOn: boolean;
  /** `Undo Settings` can be used: `Auto Limits` or `Default Limits` ran in this opening of the panel (B8-ALM-166, B8-ALM-194). */
  readonly undoAvailable: boolean;
  /** The group of `Alarm Priorities` that is selected; `undefined` for the factory group (B8-ALM-167). */
  readonly group: string | undefined;
}

/** A value set by a list, a spinner step, a check box or a radio button (B8-SCR-078). */
export interface ValueChange {
  /** The id of the control, or of the radio group. */
  readonly control: string;
  /** The index of the choice, 0 or 1 for a check box, the selected option of a radio group. */
  readonly value: number;
}

/** What the owner of a menu does with a value that was set. */
export interface ValueOutcome {
  /** The settings in force after the change; the same object when nothing changes. */
  readonly settings: MonitorB8SetupProfile;
  /** The control shows the Not Implemented notice and the value stays (B8-SPO-025, B8-SPO-027, B8-CO2-015). */
  readonly notice: boolean;
  /** The `Beat Volume` that was set: `tone-beat` plays once at it (B8-SND-014). */
  readonly beatVolume: number | undefined;
  /** The `Completed NIBP Volume` that was set: `tone-nibp-done` plays once at it (B8-SND-014, B8-NBP-072). */
  readonly nibpVolume: number | undefined;
  /** The alarm volume that was set: one pass of its tone plays at the new volume (B8-ALM-170, B8-SND-014). */
  readonly alarmPreview?: AlarmVolumePreview;
  /** `Apnea (CO2)` was switched on or off; it lives beside the settings (B8-ALM-184, OQ-1477). */
  readonly apneaAlarm?: boolean;
}

/** The volume of an alarm tone that was set and the tone that previews it (B8-ALM-170). */
export interface AlarmVolumePreview {
  readonly preview: "alarmHighMedium" | "alarmLow";
  readonly volume: number;
}

/**
 * A menu: a title, submenu tabs (or none), tabs (or none) and the controls of a page. A menu with
 * submenus keeps its tabs inside them; a menu with neither keeps the controls of its one page in
 * `controls` (B8-SCR-069, B8-SCR-070).
 */
export interface MenuDefinition {
  readonly id: string;
  readonly titleKey: TranslationKey;
  readonly submenus: readonly SubmenuDefinition[];
  readonly tabs: readonly TabDefinition[];
  readonly controls: readonly ControlDefinition[];
  /** The help text of the footer; the area stays empty without it (B8-SCR-076, OQ-1061). */
  readonly helpKey: TranslationKey | undefined;
  /** The values the owner shows, read from the settings in force; none when omitted. */
  readonly valuesOf:
    ((settings: MonitorB8SetupProfile, scene: MenuScene) => PanelValues) | undefined;
  /** Applies a value that was set to the settings in force (B8-SCR-078); a menu without it changes nothing. */
  readonly apply:
    | ((settings: MonitorB8SetupProfile, change: ValueChange, scene: MenuScene) => ValueOutcome)
    | undefined;
  /** The menu for the live scene, for example the lead lists of the cable; the menu itself when omitted. */
  readonly adapt: ((scene: MenuScene) => MenuDefinition) | undefined;
}

/** Finds a menu by its id. */
export type MenuLookup = (id: string) => MenuDefinition | undefined;
