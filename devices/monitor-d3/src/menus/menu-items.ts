import type { MonitorD3Event } from "../machine/events.js";
import type {
  ButtonItem,
  MenuColumn,
  MenuId,
  MenuLabel,
  MenuRun,
  MenuView,
  NumericItem,
} from "./menu-types.js";

/** Builders of the item shapes that the menus share. */

/** A button that opens a submenu ( ` >>` in its label, D3-SCR-072). */
export function submenuItem(
  id: string,
  column: MenuColumn,
  row: number,
  label: MenuLabel,
  menu: MenuId,
): ButtonItem {
  return { kind: "button", id, column, row, label, action: { type: "submenu", menu } };
}

/** A button that runs a function of its owner. */
export function runItem(
  id: string,
  column: MenuColumn,
  row: number,
  label: MenuLabel,
  run: (view: MenuView) => MenuRun,
): ButtonItem {
  return { kind: "button", id, column, row, label, action: { type: "run", run } };
}

/** The run of a leaf that is not implemented: the notice, the panel and the focus stay (D3-OPT-034). */
const NOTICE_RUN: MenuRun = { events: [{ type: "notice.show" }], then: "stay" };

/** A leaf of the tree that shows the Not Implemented notice and does nothing else (D3-OPT-034, D3-OPT-062). */
export function noticeLeaf(
  id: string,
  column: MenuColumn,
  row: number,
  label: MenuLabel,
): ButtonItem {
  return { ...runItem(id, column, row, label, () => NOTICE_RUN), notice: true };
}

/** A run that raises events and closes the panel (a leaf with a function). */
export function closingRun(...events: readonly MonitorD3Event[]): MenuRun {
  return { events, then: "close" };
}

/** A numeric field whose value applies at each detent (`Brightness`, `Key Volume`; D3-OPT-038, D3-OPT-039). */
export function liveNumberItem(
  id: string,
  row: number,
  label: MenuLabel,
  range: Pick<NumericItem, "min" | "max" | "step">,
  access: Pick<NumericItem, "current" | "apply">,
): NumericItem {
  return {
    kind: "numeric",
    id,
    column: 1,
    row,
    label,
    ...range,
    ...access,
    applyAtEachDetent: true,
  };
}
