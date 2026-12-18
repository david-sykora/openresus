import { Show, untrack } from "solid-js";

import type { SessionDevice } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { useControlledDevice } from "../device/controlled-device.js";
import { useDeviceState } from "../device/shared-device-tab-state.js";
import { modelNamer } from "../preparation/default-monitor-model.js";
import { useProfileTransport } from "./profile-transport.js";
import { sessionProfileApi } from "./session-profile-api.js";
import { SettingsEditor } from "./SettingsEditor.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ViewDensity } from "../shell/view-density.js";
import type { ProfileApi } from "./profile-api.js";
import type { Component } from "solid-js";

/** Props of {@link SettingsFrame}. */
export interface SettingsFrameProps {
  readonly client: InstructorSessionClient;
  readonly density: ViewDensity;
  /** The panel is joined to the session. */
  readonly enabled: boolean;
}

/** What the settings editor needs to open: the instance and the profile service. */
interface EditorTarget {
  readonly device: SessionDevice;
  readonly api: ProfileApi;
}

/**
 * The content of the frame while the settings editor is open (MX-94): the editor of the controlled
 * monitor, which closes with the device state's editor switch (ST-01, ST-06). The head of the
 * frame, with "Back to the run" and the title, is the frame's.
 */
export const SettingsFrame: Component<SettingsFrameProps> = (props) => {
  const translator = useTranslator();
  const services = useServices();
  const transport = useProfileTransport();
  const state = useDeviceState(
    untrack(() => props.client),
    useControlledDevice(),
  );
  const target = (): EditorTarget | undefined => {
    const device = state.editing() ? state.selected() : undefined;
    const api = sessionProfileApi(
      services.sessionStore,
      transport,
      props.client.session()?.sessionId,
    );
    return device === undefined || api === undefined ? undefined : { device, api };
  };
  return (
    <Show when={target()}>
      {(editor) => (
        <SettingsEditor
          client={props.client}
          device={editor().device}
          api={editor().api}
          profiles={state.profiles() ?? []}
          modelNameOf={modelNamer(translator, services.devices)}
          density={props.density}
          enabled={props.enabled}
          onProfilesChanged={state.refreshProfiles}
          onClose={state.closeEditor}
        />
      )}
    </Show>
  );
};
