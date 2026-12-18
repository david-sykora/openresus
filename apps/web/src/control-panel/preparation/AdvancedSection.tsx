import { createSignal, createUniqueId } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Disclosure } from "../../ui/Disclosure.js";
import { MoreSection } from "./MoreSection.js";
import { ProfileChoices } from "./ProfileChoices.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Component } from "solid-js";

/** Props of {@link AdvancedSection}. */
export interface AdvancedSectionProps {
  readonly client: InstructorSessionClient;
  readonly token: string;
}

/**
 * "Advanced" (SX-79): the section whose `h2` holds a toggle of at least 56 px; it is folded when
 * the page opens and its open state is not remembered. Its content is the choice of the settings
 * profile; it is mounted, and its lists are requested, only once the section is opened.
 */
export const AdvancedSection: Component<AdvancedSectionProps> = (props) => {
  const { t } = useTranslator();
  const regionId = createUniqueId();
  const headingId = createUniqueId();
  const [open, setOpen] = createSignal(false);
  return (
    <MoreSection labelledBy={headingId}>
      <Disclosure
        variant="section"
        label={t("controlPanel.preparation.advancedTitle")}
        open={open()}
        onToggle={setOpen}
        regionId={regionId}
        headingLevel="h2"
        headingId={headingId}
      >
        <ProfileChoices client={props.client} token={props.token} />
      </Disclosure>
    </MoreSection>
  );
};
