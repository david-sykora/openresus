import { createMemo } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { contextMenuBox, fittingWidth } from "./menu-layout.js";
import { contextMenuTexts, contextRowViews, rowHasSymbol } from "./menu-rows.js";
import { MenuBox } from "./MenuBox.js";

import type { ContextMenuModel } from "../machine/index.js";
import type { PaletteName } from "./theme.js";
import type { Component } from "solid-js";

/** Props of {@link ContextMenu}. */
export interface ContextMenuProps {
  readonly model: ContextMenuModel;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/**
 * The parameter or curve context menu over its field (C3-SCR-049 to C3-SCR-055, C3-SCR-101): the
 * rows the owning area defined, the first one highlighted when the menu opens, a width that fits
 * the longest row and the position of C3-SCR-053.
 */
export const ContextMenu: Component<ContextMenuProps> = (props) => {
  const rows = createMemo(() => contextRowViews(props.model, props.i18n));
  // The width depends on the rows and their values, not on the highlight, so it is worked out
  // again only when the rows change.
  const definitions = createMemo(() => props.model.rows);
  const width = createMemo(() =>
    fittingWidth(contextMenuTexts(definitions(), props.i18n), definitions().some(rowHasSymbol)),
  );
  return (
    <MenuBox
      testId="context-menu"
      box={contextMenuBox(props.model.field, width(), props.model.rows.length)}
      rows={rows()}
      palette={props.palette}
    />
  );
};
