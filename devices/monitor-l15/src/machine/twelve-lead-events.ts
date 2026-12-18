import type { ReportId } from "@openresus/protocol";

import type { MenuId } from "../menus/index.js";

/** The timeout closed a menu (`timer.menuTimeout` of UI14); the 12-lead prompts accept the value they show (AQ07). */
export interface MenuTimeoutEvent {
  readonly type: "ui.menuTimeout";
  /** The menu that timed out. */
  readonly id: MenuId;
}

/** The shared 12-lead view is due to open with the record that was just made (`timer.printStart` of AQ15, L15-L12-007). */
export interface PrintStartEvent {
  readonly type: "timer.printStart";
  /** The record to show. */
  readonly reportId: ReportId;
}
