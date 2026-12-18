import { Show, createSignal } from "solid-js";

import type { MonitorNibpView, NibpFailureKind } from "@openresus/protocol";

import { useTranslator } from "../../../i18n/translator-context.js";
import { Button } from "../../../ui/Button.js";
import { Dialog } from "../../../ui/Dialog.js";
import { Select } from "../../../ui/Select.js";
import { FailNowDialog } from "./FailNowDialog.js";
import { armOptions, armValueOf, nibpLines, parseArmValue } from "./nibp-model.js";
import styles from "./nibp.module.css";

import type { NibpLines } from "./nibp-model.js";
import type { Component } from "solid-js";

/** Props of the NIBP dialog of the channel NIBP (MX-65, NX-01). */
export interface NibpDialogProps {
  readonly open: boolean;
  /** `conditions.nextNibpFailure` of the controlled monitor: the armed kind, `undefined` when none. */
  readonly armed: NibpFailureKind | undefined;
  /** `nibp` of the status view of the controlled monitor; `undefined` while it is off or has not reported. */
  readonly nibp: MonitorNibpView | undefined;
  /** Another command is in flight. */
  readonly busy: boolean;
  /** The panel is joined and a monitor is controlled; without them the content is hidden (NX-01, MX-68). */
  readonly available: boolean;
  readonly onClose: () => void;
  /** Sends `setNextNibpFailure` (`null` clears it); resolves `true` when the session accepted it. */
  readonly onArm: (kind: NibpFailureKind | null) => Promise<boolean>;
  /** Sends `failNibpNow`; resolves `true` when the session accepted it. */
  readonly onFailNow: (kind: NibpFailureKind) => Promise<boolean>;
}

/** Props of {@link ArmRow}. */
interface ArmRowProps {
  readonly armed: NibpFailureKind | undefined;
  readonly busy: boolean;
  readonly onArm: (kind: NibpFailureKind | null) => Promise<boolean>;
}

/** The arm select with the armed value, and the quiet "Cancel" while a failure is armed. */
const ArmRow: Component<ArmRowProps> = (props) => {
  const { t } = useTranslator();
  // Counts up when an arm was refused, so the select shows the armed value again.
  const [resync, setResync] = createSignal(0);
  const arm = (kind: NibpFailureKind | null): void => {
    void props.onArm(kind).then((accepted) => {
      if (!accepted) {
        setResync((count) => count + 1);
      }
    });
  };
  return (
    <div class={styles["armRow"]}>
      <div class={styles["selectCell"]}>
        <Select
          id="device-nibp-next-failure"
          block
          label={t("controlPanel.device.nibpGroup.nextLabel")}
          value={armValueOf(props.armed)}
          options={armOptions(t)}
          disabled={props.busy}
          resync={resync()}
          onChange={(value) => {
            const kind = parseArmValue(value);
            if (kind !== undefined) {
              arm(kind);
            }
          }}
        />
      </div>
      <Show when={props.armed !== undefined}>
        <Button
          label={t("controlPanel.device.nibpGroup.disarm")}
          accessibleName={t("controlPanel.device.nibpGroup.disarmName")}
          variant="quiet"
          disabled={props.busy}
          onClick={() => {
            arm(null);
          }}
        />
      </Show>
    </div>
  );
};

/** Props of {@link FailNowRow}. */
interface FailNowRowProps {
  readonly lines: NibpLines;
  readonly busy: boolean;
  readonly onOpen: () => void;
}

/** The "Fail now" row: the button and the lines about the measurement (MX-65). */
const FailNowRow: Component<FailNowRowProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["failRow"]}>
      <Button
        label={t("controlPanel.device.nibpGroup.failNow")}
        variant="secondary"
        disabled={props.busy || !props.lines.measuring}
        onClick={props.onOpen}
      />
      <p class={styles["lines"]} aria-live="polite">
        <Show when={props.lines.measuring}>
          <span class={styles["measuring"]}>{t("controlPanel.device.nibpGroup.measuring")}</span>
        </Show>
        <Show when={props.lines.intervalMin}>
          {(minutes) => (
            <span>{t("controlPanel.device.nibpGroup.interval", { minutes: minutes() })}</span>
          )}
        </Show>
      </p>
    </div>
  );
};

/**
 * "Blood pressure (NIBP)" (MX-65): "Next measurement fails" with the armed value from the
 * conditions and a quiet "Cancel" while armed, the secondary "Fail now" that is enabled only while
 * the device status says a measurement runs, the lines "Measuring…" and "Interval 5 min", the hint
 * about "Fail now" and "Done". While no monitor is controlled or the panel is not joined the
 * content is hidden and the reason stands in its place (NX-01).
 */
export const NibpDialog: Component<NibpDialogProps> = (props) => {
  const { t } = useTranslator();
  const [failOpen, setFailOpen] = createSignal(false);
  const lines = (): NibpLines => nibpLines(props.nibp);
  return (
    <>
      <Dialog
        open={props.open}
        title={t("controlPanel.device.nibpGroup.dialogTitle")}
        titleId="device-nibp-title"
        closeLabel={t("controlPanel.device.close")}
        onClose={props.onClose}
      >
        <Show
          when={props.available}
          fallback={<p class={styles["idle"]}>{t("controlPanel.device.afterConnect")}</p>}
        >
          <div class={styles["dialogBody"]}>
            <ArmRow armed={props.armed} busy={props.busy} onArm={props.onArm} />
            <FailNowRow
              lines={lines()}
              busy={props.busy}
              onOpen={() => {
                setFailOpen(true);
              }}
            />
            <p class={styles["idle"]}>{t("controlPanel.device.nibpGroup.failNowHint")}</p>
            <div class={styles["dialogActions"]}>
              <Button
                label={t("controlPanel.device.done")}
                variant="primary"
                onClick={props.onClose}
              />
            </div>
          </div>
        </Show>
      </Dialog>
      <FailNowDialog
        open={failOpen() && props.available}
        armed={props.armed}
        measuring={lines().measuring}
        busy={props.busy}
        onClose={() => {
          setFailOpen(false);
        }}
        onFail={props.onFailNow}
      />
    </>
  );
};
