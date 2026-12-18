import { Show } from "solid-js";

import type { DeviceId, SessionDevice } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { defaultMonitorDeviceId, modelNamer } from "../preparation/default-monitor-model.js";
import { deviceBaseName, deviceListNames } from "../shell/device-title.js";
import { AddMonitorSheet } from "./AddMonitorSheet.js";
import { DeviceList } from "./DeviceList.js";
import { SelectedDevicePanel } from "./SelectedDevicePanel.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ProfileLoad } from "../settings/load-profile.js";
import type { ModelNamer } from "../shell/device-title.js";
import type { DeviceTabState } from "./use-device-tab-state.js";
import type { Component } from "solid-js";

/** Props of the content of the panel "Monitor". */
export interface DeviceTabViewProps {
  readonly state: DeviceTabState;
  readonly client: InstructorSessionClient;
  readonly enabled: boolean;
  readonly profileId: string;
  /** The values of the profile in force of the controlled device, for the summary chips. */
  readonly profileValues: ProfileLoad | undefined;
  /** "Edit…" and ⚙ open the settings editor, which the owner shows in the frame (MX-76, MX-94). */
  readonly onOpenEditor: () => void;
}

/** The name the list gives the controlled device (the cards repeat it in their heads). */
function controlledName(
  controlled: SessionDevice,
  devices: readonly SessionDevice[],
  modelName: ModelNamer,
): string {
  return (
    deviceListNames(devices, modelName).get(controlled.deviceInstanceId) ??
    deviceBaseName(controlled, modelName)
  );
}

/** The add-monitor sheet (PV-06). */
const Overlays: Component<DeviceTabViewProps> = (props) => {
  const state = (): DeviceTabState => props.state;
  return (
    <AddMonitorSheet
      request={state().sheet.request()}
      client={props.client}
      profiles={state().modelProfiles}
      sessionCode={state().code()}
      enabled={props.enabled}
      onChoose={state().sheet.choose}
      onClose={state().sheet.close}
    />
  );
};

/** Props of the cards of the controlled monitor. */
interface SectionsProps extends DeviceTabViewProps {
  readonly device: SessionDevice;
  readonly deviceName: string;
}

/** The power card of the controlled monitor and the profile card (PV-09). */
const Sections: Component<SectionsProps> = (props) => {
  const state = (): DeviceTabState => props.state;
  return (
    <SelectedDevicePanel
      device={props.device}
      client={props.client}
      deviceName={props.deviceName}
      statuses={props.client.statuses()}
      conditions={props.client.conditions()}
      profiles={state().profiles() ?? []}
      profileId={props.profileId}
      profileValues={props.profileValues}
      enabled={props.enabled}
      busy={state().busy()}
      handlers={state().handlers()}
      onClearRefusal={() => {
        state().setRefusal("");
      }}
      onEditSettings={props.onOpenEditor}
    />
  );
};

/**
 * The device list, the power card of the controlled monitor with the profile card and the
 * add-monitor sheet (PV-03, MX-69). While no monitor has joined the list says so and no cards are shown
 * (MP-12).
 */
export const DeviceTabView: Component<DeviceTabViewProps> = (props) => {
  const translator = useTranslator();
  const services = useServices();
  const state = (): DeviceTabState => props.state;
  const modelName = modelNamer(translator, services.devices);
  const addMonitor = (): void => {
    const model: DeviceId | undefined = defaultMonitorDeviceId(services.devices);
    if (model !== undefined) {
      state().sheet.open(model);
    }
  };
  return (
    <>
      <DeviceList
        client={props.client}
        devices={state().devices()}
        controlledId={state().selected()?.deviceInstanceId}
        profiles={state().modelProfiles}
        pending={state().pending}
        enabled={props.enabled}
        onControl={state().selectDevice}
        onSettings={(deviceInstanceId) => {
          state().selectDevice(deviceInstanceId);
          props.onOpenEditor();
        }}
        onAdd={addMonitor}
        onShowQr={state().sheet.showConnection}
      />
      <Show when={state().selected()}>
        {(device) => (
          <Sections
            {...props}
            device={device()}
            deviceName={controlledName(device(), state().devices(), modelName)}
          />
        )}
      </Show>
      <Overlays {...props} />
    </>
  );
};
