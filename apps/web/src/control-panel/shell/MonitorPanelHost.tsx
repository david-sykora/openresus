import { Show, createResource } from "solid-js";

import { useMonitorPanel } from "../device/monitor-panel-state.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Component } from "solid-js";

/** Props of the lazily loaded panel "Monitor". */
export interface MonitorPanelHostProps {
  readonly client: InstructorSessionClient;
  readonly enabled: boolean;
  readonly onEditSettings: () => void;
}

/** Loads the panel "Monitor" with its device code once the chip has opened it (MX-72, MX-74). */
export const MonitorPanelHost: Component<MonitorPanelHostProps> = (props) => {
  const panel = useMonitorPanel();
  const [mod] = createResource(
    () => panel.wanted() || undefined,
    async () => import("../device/MonitorPanel.js"),
  );
  return (
    <Show when={mod()}>
      {(loaded) => {
        const Panel = loaded().MonitorPanel;
        return (
          <Panel
            client={props.client}
            enabled={props.enabled}
            onEditSettings={props.onEditSettings}
          />
        );
      }}
    </Show>
  );
};
