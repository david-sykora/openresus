import { onMount } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { DeviceIcon, HomeIcon, LeaveIcon, SoundIcon } from "./menu-icons.js";
import { MenuRow } from "./MenuRow.js";
import styles from "./MenuRows.module.css";

import type { SoundSwitch } from "./use-sound-switch.js";
import type { Component } from "solid-js";

/** The icon size of a row (DM-05). */
const ROW_ICON_SIZE = 22;

/** The two rows that open a confirmation; focus returns to one of them after `Back` (DM-09, DM-10). */
export type ConfirmingRow = "home" | "leave";

/** Props of {@link MenuRows}. */
export interface MenuRowsProps {
  readonly sound: SoundSwitch;
  /** The row that gets focus when the rows appear again after a confirmation. */
  readonly focusRow?: ConfirmingRow | undefined;
  readonly onChangeDevice: () => void;
  readonly onHome: () => void;
  readonly onLeave: () => void;
}

/**
 * The four rows of the device menu in order: the sound switch, change device, home page and leave
 * the training (DM-05). Every row is a button, so Tab reaches them in this order.
 */
export const MenuRows: Component<MenuRowsProps> = (props) => {
  const { t } = useTranslator();
  let homeRow: HTMLButtonElement | undefined;
  let leaveRow: HTMLButtonElement | undefined;
  onMount(() => {
    if (props.focusRow === "home") {
      homeRow?.focus();
    } else if (props.focusRow === "leave") {
      leaveRow?.focus();
    }
  });
  return (
    <ul class={styles["rows"]}>
      <MenuRow
        label={t("common.deviceHost.menu.sound")}
        icon={<SoundIcon size={ROW_ICON_SIZE} />}
        switchState={{
          on: props.sound.on(),
          word: props.sound.on()
            ? t("common.deviceHost.menu.soundOn")
            : t("common.deviceHost.menu.soundOff"),
        }}
        onActivate={props.sound.toggle}
      />
      <MenuRow
        label={t("common.deviceHost.menu.changeDevice")}
        icon={<DeviceIcon size={ROW_ICON_SIZE} />}
        chevron
        onActivate={props.onChangeDevice}
      />
      <MenuRow
        label={t("common.deviceHost.menu.home")}
        icon={<HomeIcon size={ROW_ICON_SIZE} />}
        chevron
        rowRef={(element) => {
          homeRow = element;
        }}
        onActivate={props.onHome}
      />
      <MenuRow
        label={t("common.deviceHost.menu.leave")}
        icon={<LeaveIcon size={ROW_ICON_SIZE} />}
        tone="danger"
        rowRef={(element) => {
          leaveRow = element;
        }}
        onActivate={props.onLeave}
      />
    </ul>
  );
};
