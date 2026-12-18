/** The UI states of a menu panel (02, "UI state transitions"): `panel` is PANEL, `list` LIST and `edit` EDIT. */
export type PanelMode = "panel" | "list" | "edit";

/**
 * The state of the open menu panel (B8-SCR-052, B8-SCR-092): which menu, which submenu tab and tab
 * are selected, and whether a drop-down list or a spinner edit belongs to it. The panel has no
 * state while no menu is open (MAIN).
 */
export interface PanelState {
  /** The id of the open menu. */
  readonly menu: string;
  /** The selected submenu tab; `undefined` in a menu without submenu tabs (B8-SCR-070). */
  readonly submenu: string | undefined;
  /** The selected tab; `undefined` in a menu without tabs (B8-SCR-069). */
  readonly tab: string | undefined;
  /** The group of `Alarm Priorities` that is selected; `undefined` for the factory group (B8-ALM-167). */
  readonly group?: string | undefined;
  readonly mode: PanelMode;
  /** The control whose list is open or whose value is edited; `undefined` in PANEL. */
  readonly control: string | undefined;
  /** The highlighted row of an open list (B8-SCR-087). */
  readonly highlight: number;
  /** The first visible row of an open list (B8-SCR-086). */
  readonly scroll: number;
  /** The panel this menu was opened from; `Previous Menu` returns to it (B8-SCR-077). */
  readonly parent: PanelState | undefined;
  /** The control of the parent that opened this menu; it takes the focus on return. */
  readonly openedBy: string | undefined;
}
