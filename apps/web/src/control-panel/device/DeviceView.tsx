import { createMemo } from "solid-js";

import type { DeviceId } from "@openresus/protocol";

import { findDeviceDefinition } from "../../devices/registry.js";
import { useServices } from "../../services/services-context.js";
import { LiveRegion } from "../../ui/LiveRegion.js";
import { useProfileTransport } from "../settings/profile-transport.js";
import { sessionProfileApi } from "../settings/session-profile-api.js";
import { profileIdOf } from "./device-rows.js";
import styles from "./device.module.css";
import { DeviceTabView } from "./DeviceTabView.js";
import { createProfileValues } from "./use-profile-values.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { DeviceTabState } from "./use-device-tab-state.js";
import type { Component } from "solid-js";

/** Props of {@link DeviceView}. */
export interface DeviceViewProps {
  readonly client: InstructorSessionClient;
  readonly state: DeviceTabState;
  readonly enabled: boolean;
  /** "Edit…" and ⚙ open the settings editor, which the owner shows in the frame (MX-76, MX-94). */
  readonly onOpenEditor: () => void;
}

/**
 * The device list, the power card of the controlled monitor and the profile card, with the
 * add-monitor dialog (PV-03, MX-74, MX-77): the content of the panel "Monitor".
 */
export const DeviceView: Component<DeviceViewProps> = (props) => {
  const services = useServices();
  const transport = useProfileTransport();
  const model = (): DeviceId | undefined => props.state.selected()?.deviceId;
  const profileId = (): string =>
    profileIdOf(
      props.state.selected(),
      props.client.sessionState()?.defaultSetupProfiles,
      model() ?? "",
    );
  const api = createMemo(() =>
    sessionProfileApi(services.sessionStore, transport, props.client.session()?.sessionId),
  );
  const values = createProfileValues({
    api,
    model,
    definition: () => {
      const id = model();
      return id === undefined ? undefined : findDeviceDefinition(id, services.devices);
    },
    profileId,
    revision: () => props.state.profilesRevision(),
  });
  return (
    <section class={styles["tab"]}>
      <LiveRegion message={props.state.refusal()} />
      <DeviceTabView
        state={props.state}
        client={props.client}
        enabled={props.enabled}
        profileId={profileId()}
        profileValues={values()}
        onOpenEditor={props.onOpenEditor}
      />
    </section>
  );
};
