import { useTranslator } from "../i18n/translator-context.js";
import { MenuIcon } from "./menu-icons.js";
import styles from "./MenuButton.module.css";

import type { Component } from "solid-js";

/** The icon of the menu button (DM-01). */
const BUTTON_ICON_SIZE = 20;

/** Props of {@link MenuButton}. */
export interface MenuButtonProps {
  /** Whether the menu is open: `aria-expanded` and the look of the open button (DM-02). */
  readonly expanded: boolean;
  /** Called when the button is activated. */
  readonly onOpen: () => void;
}

/**
 * The round menu button at the bottom-left corner of a device page (DM-01, DM-02): named `Menu`,
 * opens a dialog, 44 x 44 px, quiet at rest and fully visible on hover and keyboard focus.
 */
export const MenuButton: Component<MenuButtonProps> = (props) => {
  const { t } = useTranslator();
  return (
    <button
      type="button"
      class={styles["button"]}
      data-testid="device-menu-button"
      aria-label={t("common.deviceHost.menu.button")}
      aria-haspopup="dialog"
      aria-expanded={props.expanded}
      onClick={() => {
        props.onOpen();
      }}
    >
      <MenuIcon size={BUTTON_ICON_SIZE} />
    </button>
  );
};
