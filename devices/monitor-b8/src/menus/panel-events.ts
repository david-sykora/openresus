/**
 * The machine events of the menu panels. Touch and knob input becomes one of them through the focus
 * targets of the panel (`panel-targets.ts`), and `panel-reducer.ts` interprets them.
 */

/** The two rows of tabs of a menu panel: submenu tabs and tabs (B8-SCR-069, B8-SCR-070). */
export type TabLevel = "submenu" | "tab";

/**
 * A menu is asked for (UI01, UI02, UI04): by a menu-bar key, by a window, or by a control that
 * opens a submenu. A menu that is already open stays unchanged unless a tab is named (B8-SCR-090).
 */
export interface PanelOpenEvent {
  readonly type: "panel.open";
  readonly menu: string;
  /** The submenu tab to select; the first one when omitted. */
  readonly submenu?: string;
  /** The tab to select; the first one when omitted. */
  readonly tab?: string;
}

/** A tab is selected by a release or a knob press (B8-SCR-084). */
export interface PanelTabEvent {
  readonly type: "panel.tab";
  readonly level: TabLevel;
  readonly id: string;
}

/** A control acts: a button or selection key runs, a list opens, a spinner enters the edit state, a check box toggles, a radio button is selected (B8-SCR-083). */
export interface PanelActivateEvent {
  readonly type: "panel.activate";
  readonly control: string;
}

/** The exit key acts: `Close` closes, `Previous Menu` returns to the parent page (B8-SCR-077). */
export interface PanelExitEvent {
  readonly type: "panel.exit";
}

/** A release on a row of the open list applies it and closes the list (UI06, B8-SCR-087). */
export interface PanelListRowEvent {
  readonly type: "panel.listRow";
  /** The index of the choice. */
  readonly row: number;
}

/** A release on a scroll arrow of the open list scrolls one row (B8-SCR-087). */
export interface PanelListScrollEvent {
  readonly type: "panel.listScroll";
  readonly delta: -1 | 1;
}

/** A release outside the open list closes it without a change (UI07, B8-SCR-087). */
export interface PanelListDismissEvent {
  readonly type: "panel.listDismiss";
}

/** A release on a triangle of a spinner steps its value once (B8-SCR-085). */
export interface PanelStepEvent {
  readonly type: "panel.step";
  readonly control: string;
  readonly delta: -1 | 1;
}

/**
 * A value was set by a list, a spinner step, a check box or a radio button and applies at once
 * (B8-SCR-078). The owner of the menu applies it to the settings.
 */
export interface PanelValueSetEvent {
  readonly type: "panel.valueSet";
  /** The id of the control, or of the radio group. */
  readonly control: string;
  /** The index of the choice, 0 or 1 for a check box, the selected option of a radio group. */
  readonly value: number;
}

/** The events a focus target of the panel raises. */
export type PanelEvent =
  | PanelOpenEvent
  | PanelTabEvent
  | PanelActivateEvent
  | PanelExitEvent
  | PanelListRowEvent
  | PanelListScrollEvent
  | PanelListDismissEvent
  | PanelStepEvent;
