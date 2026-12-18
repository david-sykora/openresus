import { For } from "solid-js";

import type { DeviceId, SessionDevice, SetupProfileSummary } from "@openresus/protocol";
import { SetupProfileIdSchema } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { ChoiceGroup } from "../../ui/ChoiceGroup.js";
import { statusOfInstance } from "../device/status-strip-model.js";
import { sendDefaultProfile } from "./commands.js";
import { defaultProfileId } from "./device-groups.js";
import { useLinkReason } from "./link-reason.js";
import { modelName } from "./model-name.js";
import { modelProfileOptions, pendingProfileLine } from "./profile-choice-model.js";
import styles from "./profile-choices.module.css";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Component } from "solid-js";

/** Props of {@link ModelProfileGroup}. */
export interface ModelProfileGroupProps {
  readonly client: InstructorSessionClient;
  readonly model: DeviceId;
  /** The listed profiles of the model. */
  readonly profiles: readonly SetupProfileSummary[];
  /** The connected devices of the model, whose own profile a choice also sets. */
  readonly devices: readonly SessionDevice[];
}

/**
 * Sets the session default of the model and the profile of each connected instance of it; an
 * instance applies it at its next power-on, as the panel "Monitor" does (SX-44, ST-08).
 */
function chooseProfile(
  client: InstructorSessionClient,
  model: DeviceId,
  devices: readonly SessionDevice[],
  profileId: string,
): void {
  sendDefaultProfile(client, model, profileId);
  const profile = SetupProfileIdSchema.safeParse(profileId);
  if (!profile.success) {
    return;
  }
  for (const device of devices) {
    void client.send({
      type: "setDeviceSetupProfile",
      deviceInstanceId: device.deviceInstanceId,
      profileId: profile.data,
    });
  }
}

/**
 * The choice of the profile of one connected monitor model, headed by the model name (SX-79, SX-44) in the
 * look of the shared choice: the
 * model's profiles, built-in and custom; the checked one is the session default of the model. A device
 * that waits for its next power-on to apply another profile says so under the choice.
 */
export const ModelProfileGroup: Component<ModelProfileGroupProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  const services = useServices();
  const linkReason = useLinkReason();
  const current = (): string =>
    defaultProfileId(props.client.sessionState()?.defaultSetupProfiles, props.model);
  const sendable = (): boolean => props.client.state() === "joined";
  const pendingLines = (): readonly string[] =>
    props.devices.flatMap((device) => {
      const line = pendingProfileLine(
        t,
        statusOfInstance(props.client.statuses(), device.deviceInstanceId),
        props.profiles,
      );
      return line === undefined ? [] : [line];
    });
  return (
    <div class={styles["modelGroup"]}>
      <div class={styles["choice"]}>
        <ChoiceGroup
          label={modelName(translator, props.model, services.devices)}
          options={modelProfileOptions(t, props.profiles, current()).map((option) => ({
            ...option,
            disabled: !sendable(),
            describedBy: sendable() ? undefined : linkReason(),
          }))}
          value={current()}
          columns={2}
          columnsSplit={2}
          height="comfortable"
          compact
          onChange={(profileId) => {
            chooseProfile(props.client, props.model, props.devices, profileId);
          }}
        />
      </div>
      <For each={pendingLines()}>{(line) => <p class={styles["line"]}>{line}</p>}</For>
    </div>
  );
};
