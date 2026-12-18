import { Show, createEffect, createSignal, on, untrack } from "solid-js";

import type { NibpFailureKind } from "@openresus/protocol";

import { useTranslator } from "../../../i18n/translator-context.js";
import { Button } from "../../../ui/Button.js";
import { Dialog } from "../../../ui/Dialog.js";
import { Select } from "../../../ui/Select.js";
import { failNowOptions, parseFailNowValue, preselectedFailNowKind } from "./nibp-model.js";
import styles from "./nibp.module.css";

import type { Accessor, Component } from "solid-js";

/** Props of the "Fail now" dialog (NX-01). */
export interface FailNowDialogProps {
  readonly open: boolean;
  /** The armed kind; the dialog starts with it when it opens. */
  readonly armed: NibpFailureKind | undefined;
  /** A measurement is running; "Fail" works only then. */
  readonly measuring: boolean;
  /** Another command is in flight. */
  readonly busy: boolean;
  readonly onClose: () => void;
  /** Sends `failNibpNow`; the dialog closes after it. */
  readonly onFail: (kind: NibpFailureKind) => Promise<boolean>;
}

/** The chosen kind: the preselected one at the start and whenever the dialog opens. */
function createKind(
  props: FailNowDialogProps,
): [Accessor<NibpFailureKind>, (kind: NibpFailureKind) => void] {
  const [kind, setKind] = createSignal<NibpFailureKind>(
    untrack(() => preselectedFailNowKind(props.armed)),
  );
  createEffect(
    on(
      () => props.open,
      (open) => {
        if (open) {
          setKind(preselectedFailNowKind(props.armed));
        }
      },
    ),
  );
  return [kind, setKind];
}

/**
 * The small dialog of "Fail now": the kind select and "Fail" (primary) beside "Cancel" (quiet).
 * When the measurement ends while the dialog is open it stays open, "Fail" is disabled and a muted
 * line says that no measurement is running.
 */
export const FailNowDialog: Component<FailNowDialogProps> = (props) => {
  const { t } = useTranslator();
  const [kind, setKind] = createKind(props);
  const canFail = (): boolean => props.measuring && !props.busy;
  return (
    <Dialog
      open={props.open}
      title={t("controlPanel.device.nibpGroup.failNow")}
      titleId="device-nibp-fail-title"
      closeLabel={t("controlPanel.device.close")}
      onClose={props.onClose}
    >
      <div class={styles["dialogBody"]}>
        <Select
          id="device-nibp-fail-kind"
          block
          label={t("controlPanel.device.nibpGroup.dialogKind")}
          value={kind()}
          options={failNowOptions(t)}
          onChange={(value) => {
            const next = parseFailNowValue(value);
            if (next !== undefined) {
              setKind(next);
            }
          }}
        />
        <Show when={!props.measuring}>
          <p class={styles["idle"]}>{t("controlPanel.device.nibpGroup.dialogIdle")}</p>
        </Show>
        <div class={styles["dialogActions"]}>
          <Button
            label={t("controlPanel.device.nibpGroup.dialogCancel")}
            variant="quiet"
            onClick={props.onClose}
          />
          <Button
            label={t("controlPanel.device.nibpGroup.dialogFail")}
            variant="primary"
            disabled={!canFail()}
            onClick={() => {
              void props.onFail(kind());
              props.onClose();
            }}
          />
        </div>
      </div>
    </Dialog>
  );
};
