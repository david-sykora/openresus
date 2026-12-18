import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import { SetupProfileIdSchema, emptyConditionsView } from "@openresus/protocol";
import type {
  DeviceConditionsEnvelope,
  DeviceId,
  DeviceInstanceId,
  DeviceStatusEnvelope,
  MonitorConditionsView,
  SessionDevice,
  SetupProfileSummary,
} from "@openresus/protocol";

import { findDeviceDefinition } from "../../devices/registry.js";
import { useServices } from "../../services/services-context.js";
import { sessionCapabilities } from "../shell/session-capabilities.js";
import { hasBatteryLevelHints } from "./battery-levels.js";
import { conditionsOfInstance } from "./conditions-of.js";
import { deviceColumnActions } from "./device-column-actions.js";
import { DeviceSections } from "./DeviceSections.js";
import { ProfileCard } from "./ProfileCard.js";
import { reportedPowerOf } from "./reported-power.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ProfileLoad } from "../settings/load-profile.js";
import type { DeviceCommandHandlers } from "./device-commands.js";
import type { Component } from "solid-js";

/** Props of the cards of the controlled monitor: power and profile (PV-05, PV-09). */
export interface SelectedDevicePanelProps {
  /** The controlled device. */
  readonly device: SessionDevice;
  readonly client: InstructorSessionClient;
  /** The name the list gives the device, which the cards repeat in their heads (PV-09). */
  readonly deviceName: string;
  readonly statuses: readonly DeviceStatusEnvelope[];
  readonly conditions: readonly DeviceConditionsEnvelope[];
  readonly profiles: readonly SetupProfileSummary[];
  /** The profile in force: the device's own, else the session default of its model. */
  readonly profileId: string;
  /** The values of the profile in force, for the summary chips. */
  readonly profileValues: ProfileLoad | undefined;
  readonly enabled: boolean;
  readonly busy: boolean;
  readonly handlers: DeviceCommandHandlers;
  readonly onClearRefusal: () => void;
  readonly onEditSettings: () => void;
}

/**
 * The conditions view of the selected instance; before the first `device:conditions` arrives, the
 * view in which the instructor set nothing for the model's slots.
 */
function conditionsFor(
  instanceId: DeviceInstanceId,
  conditions: readonly DeviceConditionsEnvelope[],
  deviceId: string,
): MonitorConditionsView {
  return conditionsOfInstance(conditions, instanceId) ?? emptyConditionsView(deviceId);
}

function sendProfileChange(
  client: InstructorSessionClient,
  device: SessionDevice,
  profileId: string,
): void {
  const profile = SetupProfileIdSchema.safeParse(profileId);
  if (!profile.success) {
    return;
  }
  void client.send({
    type: "setDeviceSetupProfile",
    deviceInstanceId: device.deviceInstanceId,
    profileId: profile.data,
  });
}

/**
 * The power card of the controlled monitor and the profile card (PV-03, PV-09, MX-69, MX-74). The
 * panel "Monitor" shows them only while a monitor has joined (MP-12). While the
 * controlled monitor is not connected "Power" and "Edit…" are disabled and say so (MX-74).
 */
export const SelectedDevicePanel: Component<SelectedDevicePanelProps> = (props) => {
  const services = useServices();
  const modelId = (): DeviceId => props.device.deviceId;
  const definition = (): AnyDeviceDefinition | undefined =>
    findDeviceDefinition(modelId(), services.devices);
  const id = (): DeviceInstanceId => props.device.deviceInstanceId;
  const actions = (): ReturnType<typeof deviceColumnActions> =>
    deviceColumnActions({
      client: props.client,
      deviceInstanceId: id(),
      enabled: props.enabled,
      busy: props.busy,
      handlers: props.handlers,
      onClearRefusal: props.onClearRefusal,
    });
  return (
    <>
      <DeviceSections
        deviceName={props.deviceName}
        model={modelId()}
        conditions={conditionsFor(id(), props.conditions, modelId())}
        slotLabelKeys={definition()?.batterySlotLabelKeys}
        reportedPower={reportedPowerOf(props.statuses, id())}
        disabled={!props.enabled || !props.device.connected}
        unavailable={!props.device.connected}
        busy={props.busy}
        levelHints={hasBatteryLevelHints(modelId())}
        {...actions()}
      />
      <ProfileCard
        deviceName={props.deviceName}
        model={modelId()}
        capabilities={sessionCapabilities(props.client.sessionState())}
        definition={definition()}
        profileId={props.profileId}
        profiles={props.profiles}
        values={props.profileValues}
        enabled={props.enabled}
        editDisabled={!props.device.connected}
        onSelect={(next) => {
          sendProfileChange(props.client, props.device, next);
        }}
        onEdit={props.onEditSettings}
      />
    </>
  );
};
