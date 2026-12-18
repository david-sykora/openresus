import { For, Show } from "solid-js";

import type { DeviceId, SessionDevice } from "@openresus/protocol";

import { findDeviceDefinition } from "../../devices/registry.js";
import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { Button } from "../../ui/Button.js";
import { modelNamer } from "../preparation/default-monitor-model.js";
import { deviceListNames } from "../shell/device-title.js";
import { profileIdOf } from "./device-rows.js";
import styles from "./device.module.css";
import { DeviceRow } from "./DeviceRow.js";
import { PendingSlotCard } from "./PendingSlotCard.js";
import { statusOfInstance } from "./status-strip-model.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ModelNamer } from "../shell/device-title.js";
import type { PendingSlot } from "./pending-devices.js";
import type { ModelProfiles } from "./use-model-profiles.js";
import type { PendingDevices } from "./use-pending-devices.js";
import type { Component } from "solid-js";

/** Props of {@link DeviceList}. */
export interface DeviceListProps {
  readonly client: InstructorSessionClient;
  readonly devices: readonly SessionDevice[];
  readonly controlledId: string | undefined;
  readonly profiles: ModelProfiles;
  readonly pending: PendingDevices;
  /** The panel is joined. */
  readonly enabled: boolean;
  readonly onControl: (deviceInstanceId: string) => void;
  readonly onSettings: (deviceInstanceId: string) => void;
  readonly onAdd: () => void;
  readonly onShowQr: (model: DeviceId) => void;
}

/** Props of the rows of the list. */
interface RowsProps extends DeviceListProps {
  readonly names: ReadonlyMap<string, string>;
  readonly modelName: ModelNamer;
}

/**
 * The legend under the list: what "Control" and "Open here" do, the two words in bold (PV-08).
 */
const Legend: Component = () => {
  const { t } = useTranslator();
  return (
    <p class={styles["legend"]}>
      <strong>{t("controlPanel.device.list.legendControlTerm")}</strong>{" "}
      {t("controlPanel.device.list.legendControl")}{" "}
      <strong>{t("controlPanel.device.list.legendOpenTerm")}</strong>{" "}
      {t("controlPanel.device.list.legendOpen")}
    </p>
  );
};

/** Props of the head row. */
interface ListHeadProps {
  readonly count: number;
  /** The panel is not joined: "+ Add a monitor" is disabled (MX-78). */
  readonly disabled: boolean;
  readonly onAdd: () => void;
}

/** The head row: the title, the muted count and "+ Add a monitor" (PV-03, MX-74). */
const ListHead: Component<ListHeadProps> = (props) => {
  const { t } = useTranslator();
  return (
    <header class={styles["listHead"]}>
      <div class={styles["listHeadText"]}>
        <h2 id="device-list-title" class={styles["listTitle"]}>
          {t("controlPanel.device.list.title")}
        </h2>
        <span class={styles["listCount"]}>
          <span aria-hidden="true">{"· "}</span>
          {t("controlPanel.device.list.count", { count: props.count })}
        </span>
      </div>
      <Button
        label={t("controlPanel.device.list.add")}
        variant="secondary"
        disabled={props.disabled}
        onClick={props.onAdd}
      />
    </header>
  );
};

/** One card per device of the session, in join order (PV-04). */
const DeviceRows: Component<RowsProps> = (props) => {
  const services = useServices();
  return (
    <For each={props.devices}>
      {(device) => (
        <li>
          <DeviceRow
            device={device}
            name={props.names.get(device.deviceInstanceId) ?? props.modelName(device.deviceId)}
            modelName={props.modelName(device.deviceId)}
            profileId={profileIdOf(
              device,
              props.client.sessionState()?.defaultSetupProfiles,
              device.deviceId,
            )}
            profiles={props.profiles.of(device.deviceId)}
            status={statusOfInstance(props.client.statuses(), device.deviceInstanceId)}
            definition={findDeviceDefinition(device.deviceId, services.devices)}
            controlled={device.deviceInstanceId === props.controlledId}
            joined={props.enabled}
            onControl={() => {
              props.onControl(device.deviceInstanceId);
            }}
            onSettings={() => {
              props.onSettings(device.deviceInstanceId);
            }}
          />
        </li>
      )}
    </For>
  );
};

/** The pending slots: a model the instructor opened the add-monitor sheet for (PV-07). */
const SlotRows: Component<RowsProps> = (props) => (
  <For each={props.pending.slots()}>
    {(slot: PendingSlot) => (
      <li>
        <PendingSlotCard
          modelName={props.modelName(slot.model)}
          ageMinutes={props.pending.ageMinutes(slot)}
          onShowQr={() => {
            props.onShowQr(slot.model);
          }}
          disabled={!props.enabled}
          onCancel={() => {
            props.pending.cancel(slot.model);
          }}
        />
      </li>
    )}
  </For>
);

/**
 * The monitors of the session (PV-03, PV-04, PV-07): a head row, one card per device of any model
 * in join order, the pending slots, the hint (under the rows, MX-74) and the legend. While the
 * session has no device the list says that no monitor is connected (MP-12).
 */
export const DeviceList: Component<DeviceListProps> = (props) => {
  const translator = useTranslator();
  const services = useServices();
  const modelName = modelNamer(translator, services.devices);
  const names = (): ReadonlyMap<string, string> => deviceListNames(props.devices, modelName);
  return (
    <section class={styles["list"]} aria-labelledby="device-list-title">
      <ListHead count={props.devices.length} disabled={!props.enabled} onAdd={props.onAdd} />
      <Show when={props.devices.length === 0}>
        <p class={styles["listHint"]}>{translator.t("controlPanel.device.list.empty")}</p>
      </Show>
      <ul class={styles["rows"]}>
        <DeviceRows {...props} names={names()} modelName={modelName} />
        <SlotRows {...props} names={names()} modelName={modelName} />
      </ul>
      <p class={styles["listHint"]}>{translator.t("controlPanel.device.list.hint")}</p>
      <Legend />
    </section>
  );
};
