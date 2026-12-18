import type { Translator } from "@openresus/i18n";

import { fittingWidth, softkeyMenuBox } from "./menu-layout.js";
import { softkeyMenuTexts, softkeyRowViews } from "./menu-rows.js";
import { MenuBox } from "./MenuBox.js";

import type { SoftkeyMenuModel } from "../machine/index.js";
import type { PaletteName } from "./theme.js";
import type { Component } from "solid-js";

/** Props of {@link SoftkeyMenu}. */
export interface SoftkeyMenuProps {
  readonly model: SoftkeyMenuModel;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/**
 * A softkey context menu: a vertical list standing on the softkey line above its softkey, its
 * bottom frame at y 455, the entries in the order of the owning area with the first entry of the
 * model at the top (C3-SCR-057, C3-SCR-055).
 */
export const SoftkeyMenu: Component<SoftkeyMenuProps> = (props) => (
  <MenuBox
    testId="softkey-menu"
    box={softkeyMenuBox(
      props.model.menuId,
      props.model.slot,
      fittingWidth(softkeyMenuTexts(props.model, props.i18n), false),
      props.model.items.length,
    )}
    rows={softkeyRowViews(props.model, props.i18n)}
    palette={props.palette}
  />
);
