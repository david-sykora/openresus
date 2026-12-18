import { createSignal, createUniqueId } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { Dialog } from "../ui/Dialog.js";
import { MenuBody } from "./MenuBody.js";
import { MenuButton } from "./MenuButton.js";
import { TrainingLine } from "./TrainingLine.js";

import type { MenuView } from "./MenuBody.js";
import type { ConfirmingRow } from "./MenuRows.js";
import type { SoundSwitch } from "./use-sound-switch.js";
import type { Component } from "solid-js";

/** Props of {@link DeviceMenu}. */
export interface DeviceMenuProps {
  /** The name of the device model for the training line. */
  readonly deviceName: string;
  /** The code of the training. */
  readonly code: string;
  /** The sound state of the page. */
  readonly sound: SoundSwitch;
  /** Called after the menu closed: go to the picker of the same training (DM-08). */
  readonly onChangeDevice: () => void;
  /** Called after the menu closed and the participant confirmed: go to the home page (DM-09). */
  readonly onHome: () => void;
  /** Called after the menu closed and the participant confirmed: leave the training (DM-10). */
  readonly onLeave: () => void;
}

/**
 * The round menu button at the bottom-left corner of a device page and the dialog it opens (DM-01..DM-05,
 * ADR 0031). The menu belongs to the page: it knows nothing of the device. Home and Leave ask for
 * a confirmation first; Esc, the close action and a click outside close the whole dialog.
 */
export const DeviceMenu: Component<DeviceMenuProps> = (props) => {
  const { t } = useTranslator();
  const titleId = createUniqueId();
  const [open, setOpen] = createSignal(false);
  const [view, setView] = createSignal<MenuView>("rows");
  const [returnedFrom, setReturnedFrom] = createSignal<ConfirmingRow | undefined>(undefined);

  const close = (): void => {
    setOpen(false);
    setView("rows");
    setReturnedFrom(undefined);
  };
  const andClose = (action: () => void): (() => void) => {
    return (): void => {
      close();
      action();
    };
  };
  const ask = (row: ConfirmingRow): void => {
    setView(row);
  };
  const back = (row: ConfirmingRow): void => {
    setReturnedFrom(row);
    setView("rows");
  };

  return (
    <>
      <MenuButton
        expanded={open()}
        onOpen={() => {
          setOpen(true);
        }}
      />
      <Dialog
        open={open()}
        presentation="adaptive"
        title={t("common.deviceHost.menu.title")}
        titleId={titleId}
        closeLabel={t("common.deviceHost.menu.close")}
        onClose={close}
      >
        <TrainingLine deviceName={props.deviceName} code={props.code} />
        <MenuBody
          view={view()}
          focusRow={returnedFrom()}
          code={props.code}
          sound={props.sound}
          onChangeDevice={andClose(props.onChangeDevice)}
          onAsk={ask}
          onBack={back}
          onHome={andClose(props.onHome)}
          onLeave={andClose(props.onLeave)}
        />
      </Dialog>
    </>
  );
};
