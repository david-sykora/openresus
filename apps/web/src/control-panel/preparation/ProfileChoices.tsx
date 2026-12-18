import { For, Show, untrack } from "solid-js";

import { hasTherapy } from "@openresus/protocol";
import type { SessionDevice } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { classNames } from "../../ui/class-names.js";
import { InlineAlert } from "../../ui/InlineAlert.js";
import { connectedMonitorModels } from "../layout/session-monitor.js";
import { sessionCapabilities } from "../shell/session-capabilities.js";
import { monitorModelIds } from "./default-monitor-model.js";
import { ModelProfileGroup } from "./ModelProfileGroup.js";
import styles from "./profile-choices.module.css";
import { SharedProfileChoice } from "./SharedProfileChoice.js";
import { createSetupProfiles } from "./use-setup-profiles.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Component } from "solid-js";

/** Props of {@link ProfileChoices}. */
export interface ProfileChoicesProps {
  readonly client: InstructorSessionClient;
  /** The instructor token, for the profile lists. Never logged. */
  readonly token: string;
}

/**
 * The content of "Advanced" (SX-79, SX-43, SX-44): the shared choice "Factory / ALS training",
 * which sets the session default of every monitor model, the line that says what a profile is, and,
 * for each connected monitor model, a choice of its own profiles. The shared choice has no checked
 * option while the models' defaults differ, and says so. Until a device is connected a line tells
 * that more profiles come with it.
 */
export const ProfileChoices: Component<ProfileChoicesProps> = (props) => {
  const { t } = useTranslator();
  const services = useServices();
  const models = (): ReturnType<typeof monitorModelIds> => monitorModelIds(services.devices);
  const devices = (): readonly SessionDevice[] => props.client.sessionState()?.devices ?? [];
  const connected = (): ReturnType<typeof connectedMonitorModels> =>
    connectedMonitorModels(devices(), services.devices);
  const profiles = createSetupProfiles(
    untrack(() => props.client),
    () => props.token,
    models,
  );
  return (
    <div class={styles["choices"]}>
      <SharedProfileChoice client={props.client} models={models()} lists={profiles.lists() ?? []} />
      <p class={classNames([styles["line"], styles["help"]])}>
        {hasTherapy(sessionCapabilities(props.client.sessionState()))
          ? t("controlPanel.preparation.profileHelp")
          : t("controlPanel.preparation.profileHelpPatientMonitor")}
      </p>
      <Show when={profiles.unavailable()}>
        <InlineAlert tone="error" text={t("controlPanel.preparation.profilesUnavailable")} />
      </Show>
      <For each={connected()}>
        {(model) => (
          <Show when={profiles.lists()?.find((entry) => entry.model === model)}>
            {(list) => (
              <ModelProfileGroup
                client={props.client}
                model={model}
                profiles={list().profiles}
                devices={devices().filter(
                  (device) => device.connected && device.deviceId === model,
                )}
              />
            )}
          </Show>
        )}
      </For>
      <Show when={connected().length === 0}>
        <p class={styles["line"]}>{t("controlPanel.preparation.profileLater")}</p>
      </Show>
    </div>
  );
};
