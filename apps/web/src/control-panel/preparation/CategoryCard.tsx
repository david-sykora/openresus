import { createUniqueId } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Disclosure } from "../../ui/Disclosure.js";
import { ScenarioRows } from "./ScenarioRows.js";

import type { ScenarioSectionContext } from "./scenario-context.js";
import type { ScenarioGroup } from "./scenario-list-model.js";
import type { ScenarioSectionState } from "./use-scenario-section.js";
import type { Component } from "solid-js";

/** Props of {@link CategoryCard}. */
export interface CategoryCardProps {
  readonly ctx: ScenarioSectionContext;
  readonly section: ScenarioSectionState;
  readonly group: ScenarioGroup;
  readonly open: boolean;
  readonly onToggle: () => void;
}

/**
 * One category of the list as a folding card (SX-62): its name in sentence case, the number of its
 * scenarios ("1 scenario", "2 scenarios", by the plural rules of the language) and, open, a button
 * row per scenario. A row is disabled while a command is in flight, and while the panel is not
 * joined, except the chosen scenario's row, which sends nothing and only returns to the card.
 */
export const CategoryCard: Component<CategoryCardProps> = (props) => {
  const { t } = useTranslator();
  const regionId = createUniqueId();
  return (
    <Disclosure
      variant="card"
      headingLevel="h3"
      label={t(`controlPanel.scenario.picker.category.${props.group.category}`)}
      meta={t("controlPanel.preparation.scenario.count", { count: props.group.items.length })}
      regionId={regionId}
      open={props.open}
      onToggle={props.onToggle}
    >
      <ScenarioRows ctx={props.ctx} section={props.section} items={props.group.items} />
    </Disclosure>
  );
};
