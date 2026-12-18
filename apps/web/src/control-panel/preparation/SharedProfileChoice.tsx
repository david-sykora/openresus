import { Show } from "solid-js";

import type { DeviceId } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { ChoiceGroup } from "../../ui/ChoiceGroup.js";
import { sendDefaultProfile } from "./commands.js";
import { useLinkReason } from "./link-reason.js";
import { agreedProfileId, sharedProfileOptions } from "./profile-choice-model.js";
import styles from "./profile-choices.module.css";
import { modelsOfProfile } from "./use-setup-profiles.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ModelProfileList } from "./use-setup-profiles.js";
import type { Component } from "solid-js";

/** Props of {@link SharedProfileChoice}. */
export interface SharedProfileChoiceProps {
  readonly client: InstructorSessionClient;
  /** The monitor models of the registry. */
  readonly models: readonly DeviceId[];
  /** The profile list of each model that loaded. */
  readonly lists: readonly ModelProfileList[];
}

/**
 * The choice "Factory / ALS training" (SX-79): two columns of 48 px options, 400 px wide from
 * `--split`. A choice sends the session default of every monitor model that has the profile. It is
 * checked while the defaults of all models agree; when they differ no option is checked and the
 * line "The profiles differ between models." says so. The options are disabled while the panel
 * reconnects, with the banner as their description (SX-14).
 */
export const SharedProfileChoice: Component<SharedProfileChoiceProps> = (props) => {
  const { t } = useTranslator();
  const linkReason = useLinkReason();
  const options = (): ReturnType<typeof sharedProfileOptions> =>
    sharedProfileOptions(t, props.lists);
  const agreed = (): string | undefined =>
    agreedProfileId(props.client.sessionState()?.defaultSetupProfiles, props.models);
  const checked = (): string => {
    const id = agreed();
    return id !== undefined && options().some((option) => option.value === id) ? id : "";
  };
  const sendable = (): boolean => props.client.state() === "joined";
  return (
    <>
      <div class={styles["choice"]}>
        <ChoiceGroup
          label={t("controlPanel.preparation.profileGroup")}
          options={options().map((option) => ({
            ...option,
            disabled: !sendable(),
            describedBy: sendable() ? undefined : linkReason(),
          }))}
          value={checked()}
          columns={2}
          columnsSplit={2}
          height="comfortable"
          compact
          onChange={(profileId) => {
            for (const model of modelsOfProfile(props.models, props.lists, profileId)) {
              sendDefaultProfile(props.client, model, profileId);
            }
          }}
        />
      </div>
      <Show when={agreed() === undefined}>
        <p class={styles["line"]}>{t("controlPanel.preparation.profileDiffer")}</p>
      </Show>
    </>
  );
};
