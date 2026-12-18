import { Match, Switch } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { MenuConfirm } from "./MenuConfirm.js";
import { MenuRows } from "./MenuRows.js";

import type { ConfirmingRow } from "./MenuRows.js";
import type { SoundSwitch } from "./use-sound-switch.js";
import type { Component } from "solid-js";

/** What the dialog shows: the rows, or the confirmation of the row that disconnects the device. */
export type MenuView = "rows" | ConfirmingRow;

/** Props of {@link MenuBody}. */
export interface MenuBodyProps {
  readonly view: MenuView;
  /** The row that gets focus when the rows appear again after `Back`. */
  readonly focusRow: ConfirmingRow | undefined;
  readonly code: string;
  readonly sound: SoundSwitch;
  readonly onChangeDevice: () => void;
  /** Asks for the confirmation of a row. */
  readonly onAsk: (row: ConfirmingRow) => void;
  /** `Back` of the confirmation of a row. */
  readonly onBack: (row: ConfirmingRow) => void;
  readonly onHome: () => void;
  readonly onLeave: () => void;
}

/** The rows of the menu, or the confirmation that replaces them (DM-05, DM-09, DM-10). */
export const MenuBody: Component<MenuBodyProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Switch>
      <Match when={props.view === "rows"}>
        <MenuRows
          sound={props.sound}
          focusRow={props.focusRow}
          onChangeDevice={props.onChangeDevice}
          onHome={() => {
            props.onAsk("home");
          }}
          onLeave={() => {
            props.onAsk("leave");
          }}
        />
      </Match>
      <Match when={props.view === "home"}>
        <MenuConfirm
          heading={t("common.deviceHost.menu.homeTitle")}
          code={props.code}
          confirmLabel={t("common.deviceHost.menu.homeConfirm")}
          onBack={() => {
            props.onBack("home");
          }}
          onConfirm={props.onHome}
        />
      </Match>
      <Match when={props.view === "leave"}>
        <MenuConfirm
          heading={t("common.deviceHost.menu.leaveTitle")}
          code={props.code}
          confirmLabel={t("common.deviceHost.menu.leaveConfirm")}
          onBack={() => {
            props.onBack("leave");
          }}
          onConfirm={props.onLeave}
        />
      </Match>
    </Switch>
  );
};
