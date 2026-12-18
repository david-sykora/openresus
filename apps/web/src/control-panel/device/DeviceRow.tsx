import { For, Show } from "solid-js";

import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import type { MonitorStatusView, SessionDevice, SetupProfileSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { IconButton } from "../../ui/IconButton.js";
import { ItemCard } from "../../ui/ItemCard.js";
import { StatusBadge } from "../../ui/StatusBadge.js";
import { shortInstanceId } from "../shell/device-title.js";
import { modeLabelOf, startModeLabelOf, statusProfileName } from "./device-labels.js";
import { connectionOf, pillOf, profileNameOf, rowStatusParts } from "./device-rows.js";
import styles from "./device.module.css";
import { ModelTile } from "./ModelTile.js";
import { pacerBadgeText } from "./pacer-badge.js";
import { statusStripBadges, statusStripFields } from "./status-strip-model.js";

import type { RowStatusParts } from "./device-rows.js";
import type { Component } from "solid-js";

/** Props of {@link DeviceRow}. */
export interface DeviceRowProps {
  readonly device: SessionDevice;
  /** The bold name: the device's label, else the model name (with the short id when it is shared). */
  readonly name: string;
  readonly modelName: string;
  /** The profile of the device: its own, else the session default of its model. */
  readonly profileId: string;
  /** The listed profiles of the device's model, once loaded. */
  readonly profiles: readonly SetupProfileSummary[] | undefined;
  readonly status: MonitorStatusView | undefined;
  readonly definition: AnyDeviceDefinition | undefined;
  /** The device the panel controls (PV-05). */
  readonly controlled: boolean;
  /** The panel is joined; the SYNC and PACER badges show only then (PS-04), and "Control" and ⚙ work only then (MX-78). */
  readonly joined: boolean;
  readonly onControl: () => void;
  readonly onSettings: () => void;
}

/** The mode, the energy and a waiting profile as the status strip words them (PV-04, ST-08). */
function useStateParts(props: DeviceRowProps): () => RowStatusParts {
  const { t } = useTranslator();
  return () =>
    rowStatusParts(
      statusStripFields({
        connected: props.device.connected,
        status: props.status,
        definition: props.definition,
        profiles: props.profiles ?? [],
        profileName: (summary, id) =>
          summary === undefined && (props.profiles?.length ?? 0) > 0
            ? profileNameOf(t, id, props.profiles)
            : statusProfileName(t, summary, id),
        formatPendingProfile: (active, pending) =>
          t("controlPanel.device.status.pendingProfile", { active, pending }),
        modeLabel: (mode) => modeLabelOf(t, mode),
        startModeLabel: (mode) => startModeLabelOf(t, mode),
        energyUnit: t("controlPanel.device.status.joules"),
      }),
      props.status,
    );
}

/** The SYNC and PACER badges; a disconnected device shows its last reported ones in the warning tone (PS-04). */
const RowBadges: Component<DeviceRowProps> = (props) => {
  const { t } = useTranslator();
  const badges = (): ReturnType<typeof statusStripBadges> =>
    props.joined
      ? statusStripBadges({
          status: props.status,
          syncLabel: t("controlPanel.device.status.sync"),
          syncModeLabel: (mode) =>
            mode === "autoSync"
              ? t("controlPanel.device.status.syncAuto")
              : t("controlPanel.device.status.syncMode"),
          pacerLabel: (pacer) => pacerBadgeText(t, pacer),
        })
      : [];
  return (
    <For each={badges()}>
      {(badge) => (
        <StatusBadge
          label={badge.label}
          tone={props.device.connected && badge.warn !== true ? "ok" : "warn"}
        />
      )}
    </For>
  );
};

/** The muted line under the name: model, short instance id (mono), profile, mode and energy. */
const DetailLine: Component<DeviceRowProps> = (props) => {
  const { t } = useTranslator();
  const parts = useStateParts(props);
  return (
    <p class={styles["rowLine"]}>
      <span>{props.modelName}</span>
      <span aria-hidden="true">{" · "}</span>
      <span class={styles["mono"]}>{shortInstanceId(props.device)}</span>
      <span aria-hidden="true">{" · "}</span>
      <span data-analytics-mask="">
        {parts().pendingProfile ?? profileNameOf(t, props.profileId, props.profiles)}
      </span>
      <For each={parts().modeAndEnergy}>
        {(part) => (
          <>
            <span aria-hidden="true">{" · "}</span>
            <span>{part}</span>
          </>
        )}
      </For>
    </p>
  );
};

/**
 * One monitor of the session (PV-04): a model tile, the bold name and the muted line, the status
 * pill, "Controlling" on the controlled device or "Control" on the others, and the settings button.
 * The card of the controlled device has the accent edge (UI-29, UI-32).
 */
export const DeviceRow: Component<DeviceRowProps> = (props) => {
  const { t } = useTranslator();
  const pill = (): ReturnType<typeof pillOf> => pillOf(connectionOf(props.device, props.status));
  return (
    <ItemCard selected={props.controlled} label={props.name}>
      <div class={styles["rowMain"]}>
        <ModelTile />
        <div class={styles["rowText"]}>
          <p class={styles["rowName"]} data-muted={props.device.connected ? undefined : "true"}>
            {props.name}
          </p>
          <DetailLine {...props} />
        </div>
      </div>
      <div class={styles["rowSide"]}>
        <RowBadges {...props} />
        <StatusBadge tone={pill().tone} label={t(pill().key)} />
        <Show when={props.controlled}>
          <StatusBadge tone="selected" label={t("controlPanel.device.row.controlled")} />
        </Show>
        <Show when={!props.controlled}>
          <Button
            label={t("controlPanel.device.row.control")}
            accessibleName={t("controlPanel.device.row.controlName", { name: props.name })}
            variant="secondary"
            disabled={!props.joined}
            onClick={props.onControl}
          />
        </Show>
        <IconButton
          label={t("controlPanel.device.row.settingsName", { name: props.name })}
          disabled={!props.joined}
          onClick={props.onSettings}
        >
          {"⚙"}
        </IconButton>
      </div>
    </ItemCard>
  );
};
