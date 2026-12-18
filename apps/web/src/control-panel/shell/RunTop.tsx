import { createSignal } from "solid-js";

import { useMonitorPanel } from "../device/monitor-panel-state.js";
import { MonitorPanelHost } from "./MonitorPanelHost.js";
import { MoreMenu } from "./MoreMenu.js";
import { showPacingDialog } from "./pacing-dialog-state.js";
import { RunHeader } from "./RunHeader.js";
import { ShareDialog } from "./ShareDialog.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { AreaFrameState } from "./area-frame-state.js";
import type { PacingDialogState } from "./pacing-dialog-state.js";
import type { PacingIndicatorView } from "./pacing-indicator-model.js";
import type { Component } from "solid-js";

/** Props of {@link RunTop}. */
export interface RunTopProps {
  readonly client: InstructorSessionClient;
  /** The panel is joined to the session. */
  readonly enabled: boolean;
  /** The frame over the content area (MX-94). */
  readonly frame: AreaFrameState;
  /** The texts of the pacing chip; `undefined` while no device paces. */
  readonly pill: PacingIndicatorView | undefined;
  /** The state of the Pacing dialog the pacing chip opens. */
  readonly pacing: PacingDialogState;
}

/**
 * The header of the run screen with what its chips and its menu open (MX-71..MX-73, MX-76): the
 * panel "Monitor" and the dialog "Connection QR" are drawn here once, over the screen and the
 * frame. "Edit…" and ⚙ of the panel close it and show the settings editor in the frame; an editor
 * or a note that holds unsaved work is asked first, and the request waits for the answer (MX-94).
 */
export const RunTop: Component<RunTopProps> = (props) => {
  const monitorPanel = useMonitorPanel();
  const [qrOpen, setQrOpen] = createSignal(false);
  return (
    <>
      <RunHeader
        client={props.client}
        pacing={props.pill}
        menu={
          <MoreMenu
            client={props.client}
            enabled={props.enabled}
            onShowDebriefing={props.frame.showDebriefing}
            onRunEnded={props.frame.showDebriefing}
          />
        }
        onShowPacing={() => {
          showPacingDialog(props.pacing);
        }}
        onShowMonitor={monitorPanel.show}
        onShowQr={() => {
          setQrOpen(true);
        }}
      />
      <MonitorPanelHost
        client={props.client}
        enabled={props.enabled}
        onEditSettings={() => {
          monitorPanel.hide();
          props.frame.showSettings();
        }}
      />
      <ShareDialog
        open={qrOpen()}
        code={props.client.session()?.sessionCode ?? ""}
        onClose={() => {
          setQrOpen(false);
        }}
      />
    </>
  );
};
