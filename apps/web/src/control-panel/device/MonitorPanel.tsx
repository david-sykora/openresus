import { Show, untrack } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Dialog } from "../../ui/Dialog.js";
import { useControlledDevice } from "./controlled-device.js";
import { DeviceView } from "./DeviceView.js";
import { useMonitorPanel } from "./monitor-panel-state.js";
import { useDeviceState } from "./shared-device-tab-state.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Component } from "solid-js";

/** Props of {@link MonitorPanel}. */
export interface MonitorPanelProps {
  readonly client: InstructorSessionClient;
  /** The panel is joined to the session; without it every command is disabled (MX-78). */
  readonly enabled: boolean;
  /**
   * "Edit…" or ⚙ was pressed: the owner closes the panel and shows the settings editor in the frame
   * (MX-76, MX-94).
   */
  readonly onEditSettings: () => void;
}

/** The open panel with the monitors, the power and the profile (MX-77). */
const OpenPanel: Component<MonitorPanelProps> = (props) => {
  const { t } = useTranslator();
  const panel = useMonitorPanel();
  const state = useDeviceState(
    untrack(() => props.client),
    useControlledDevice(),
  );
  return (
    <Dialog
      open
      presentation="panel"
      title={t("controlPanel.device.panel.title")}
      titleId="monitor-panel-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={panel.hide}
    >
      <DeviceView
        client={props.client}
        state={state}
        enabled={props.enabled}
        onOpenEditor={props.onEditSettings}
      />
    </Dialog>
  );
};

/**
 * The panel "Monitor" (MX-74): the `panel` presentation of the dialog (from the right at 620 px
 * from 700 px of the window, over the window below it) with the monitors of the training, "+ Add a
 * monitor", the power and the setup profile of the controlled monitor. It is built only while it is
 * open. It opens read-only while the panel is not joined (MX-78).
 */
export const MonitorPanel: Component<MonitorPanelProps> = (props) => {
  const panel = useMonitorPanel();
  return (
    <Show when={panel.open()}>
      <OpenPanel {...props} />
    </Show>
  );
};
