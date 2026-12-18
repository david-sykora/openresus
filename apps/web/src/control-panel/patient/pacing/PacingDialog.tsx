import { createMemo } from "solid-js";

import { useTranslator } from "../../../i18n/translator-context.js";
import { useServices } from "../../../services/services-context.js";
import { Dialog } from "../../../ui/Dialog.js";
import { modelNamer } from "../../preparation/default-monitor-model.js";
import { deviceListNames } from "../../shell/device-title.js";
import { canCaptureMechanically } from "./mechanical-capture.js";
import { captureState, pacingRows } from "./pacing-readout.js";
import styles from "./pacing.module.css";
import { PacingControls } from "./PacingControls.js";
import { PacingReadout } from "./PacingReadout.js";
import { createPacingForm } from "./use-pacing-form.js";

import type { InstructorSessionClient } from "../../client/instructor-session-client.js";
import type { PacingDialogState } from "../../shell/pacing-dialog-state.js";
import type { PacingRow } from "./pacing-readout.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link PacingDialog} (MX-33). */
export interface PacingDialogProps {
  readonly client: InstructorSessionClient;
  /** The panel is joined. */
  readonly enabled: boolean;
  /** Whether the dialog is open; the run screen owns it. */
  readonly state: PacingDialogState;
}

/** The names of the devices of the session for a list; a device without a label is named after its model (FX-06). */
function createDeviceNames(
  client: Accessor<InstructorSessionClient>,
): Accessor<ReadonlyMap<string, string>> {
  const translator = useTranslator();
  const services = useServices();
  return createMemo(() =>
    deviceListNames(
      client().sessionState()?.devices ?? [],
      modelNamer(translator, services.devices),
    ),
  );
}

/** Props of the content of the dialog. */
interface PacingDialogContentProps {
  readonly client: InstructorSessionClient;
  readonly enabled: boolean;
}

/**
 * The pacing readout of every device, the capture of the patient and the controls of the pacing
 * response. It is built only while the dialog is open, so the form starts from the snapshot at
 * every opening and "Cancel" and a close both leave nothing behind (PS-01, PS-02).
 */
const PacingDialogContent: Component<PacingDialogContentProps> = (props) => {
  const { t } = useTranslator();
  const names = createDeviceNames(() => props.client);
  const rows = createMemo<readonly PacingRow[]>(() =>
    pacingRows(props.client.sessionState()?.devices ?? [], props.client.statuses(), names()),
  );
  const form = createPacingForm({
    client: () => props.client,
    enabled: () => props.enabled,
    refusalText: () => t("controlPanel.shell.refusedCommand"),
  });
  return (
    <div class={styles["dialogBody"]}>
      <PacingReadout rows={rows()} capture={captureState(props.client.snapshot()?.flags)} />
      <PacingControls
        state={form}
        enabled={props.enabled}
        mechanicalPossible={canCaptureMechanically(props.client.snapshot()?.rhythm)}
      />
    </div>
  );
};

/**
 * "Pacing": the readout and the controls of the pacing response in the adaptive `Dialog` (MX-33).
 * It is drawn once by the run screen, opened by the header chip and by the row of the rhythm
 * column, and never opens by itself.
 */
export const PacingDialog: Component<PacingDialogProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.state.open()}
      presentation="adaptive"
      title={t("controlPanel.patient.pacing.title")}
      titleId="pacing-dialog-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={() => {
        props.state.setOpen(false);
      }}
    >
      <PacingDialogContent client={props.client} enabled={props.enabled} />
    </Dialog>
  );
};
