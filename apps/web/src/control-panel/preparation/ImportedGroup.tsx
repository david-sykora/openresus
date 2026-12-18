import { createUniqueId } from "solid-js";

import type { ScenarioListItem } from "@openresus/scenario-engine/authoring";

import { useTranslator } from "../../i18n/translator-context.js";
import { Disclosure } from "../../ui/Disclosure.js";
import { ScenarioRows } from "./ScenarioRows.js";

import type { ScenarioSectionContext } from "./scenario-context.js";
import type { ScenarioSectionState } from "./use-scenario-section.js";
import type { Component } from "solid-js";

/** Props of {@link ImportedGroup}. */
export interface ImportedGroupProps {
  readonly ctx: ScenarioSectionContext;
  readonly section: ScenarioSectionState;
  /** The imports of the training that the search leaves and a connected monitor can run, newest first. */
  readonly items: readonly ScenarioListItem[];
  readonly open: boolean;
  readonly onToggle: () => void;
}

/**
 * The group "Uploaded from a file" (SI-67): a folding card like a category (SX-62), first in the
 * list and open by default, with the count and a row per imported scenario ("Choose" / "Chosen"). A
 * tap chooses the scenario again without a new upload.
 */
export const ImportedGroup: Component<ImportedGroupProps> = (props) => {
  const { t } = useTranslator();
  const regionId = createUniqueId();
  return (
    <Disclosure
      variant="card"
      headingLevel="h3"
      label={t("controlPanel.preparation.scenario.import.groupTitle")}
      meta={t("controlPanel.preparation.scenario.count", { count: props.items.length })}
      regionId={regionId}
      open={props.open}
      onToggle={props.onToggle}
    >
      <ScenarioRows ctx={props.ctx} section={props.section} items={props.items} />
    </Disclosure>
  );
};
