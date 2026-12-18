import { Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { ItemCard } from "../../ui/ItemCard.js";
import { StatusBadge } from "../../ui/StatusBadge.js";
import styles from "./device.module.css";
import { ModelTile } from "./ModelTile.js";

import type { Component } from "solid-js";

/** Props of {@link PendingSlotCard}. */
export interface PendingSlotCardProps {
  /** The name of the model that is awaited. */
  readonly modelName: string;
  /** Whole minutes since the link was made; `undefined` for the slot of a session without a device. */
  readonly ageMinutes: number | undefined;
  /** "Show QR" opens the add-monitor sheet at the connection section. */
  readonly onShowQr: () => void;
  /** The panel is not joined: "Cancel" is disabled; "Show QR" only shows (MX-78). */
  readonly disabled?: boolean | undefined;
  /** "Cancel" removes the slot; `undefined` for the placeholder slot, which has none (PV-07). */
  readonly onCancel: (() => void) | undefined;
}

/**
 * A monitor that is awaited (PV-07): a dashed card without a surface with a dashed icon tile, the
 * model and "waiting to connect", how long ago the link was made, the pill "Pending", "Show QR" and
 * the quiet "Cancel".
 */
export const PendingSlotCard: Component<PendingSlotCardProps> = (props) => {
  const { t } = useTranslator();
  const title = (): string => t("controlPanel.device.pending.title", { model: props.modelName });
  return (
    <ItemCard dashed label={title()}>
      <div class={styles["rowMain"]}>
        <ModelTile dashed />
        <div class={styles["rowText"]}>
          <p class={styles["rowName"]}>{title()}</p>
          <Show when={props.ageMinutes !== undefined}>
            <p class={styles["rowLine"]}>
              {t("controlPanel.device.pending.age", { minutes: String(props.ageMinutes) })}
            </p>
          </Show>
        </div>
      </div>
      <div class={styles["rowSide"]}>
        <StatusBadge tone="warn" label={t("controlPanel.device.pending.pill")} />
        <Button
          label={t("controlPanel.device.pending.showQr")}
          accessibleName={t("controlPanel.device.pending.showQrName", { model: props.modelName })}
          variant="secondary"
          onClick={props.onShowQr}
        />
        <Show when={props.onCancel}>
          {(cancel) => (
            <Button
              label={t("controlPanel.device.pending.cancel")}
              accessibleName={t("controlPanel.device.pending.cancelName", {
                model: props.modelName,
              })}
              variant="quiet"
              disabled={props.disabled === true}
              onClick={cancel()}
            />
          )}
        </Show>
      </div>
    </ItemCard>
  );
};
