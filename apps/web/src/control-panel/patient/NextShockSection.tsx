import { For, Show, createEffect, createSignal } from "solid-js";

import type { PresetSummary, RhythmSummary, ShockOutcome } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { AdvancedSection } from "./AdvancedSection.js";
import {
  nextShockGroups,
  outcomeOfValue,
  previewText,
  valueOfOutcome,
} from "./next-shock-model.js";
import styles from "./patient.module.css";

import type { NextShockCatalogue, NextShockChoice, NextShockGroup } from "./next-shock-model.js";
import type { Component } from "solid-js";

/** Props of {@link NextShockSection} (SO-08). */
export interface NextShockSectionProps {
  readonly rhythms: readonly RhythmSummary[];
  readonly presets: readonly PresetSummary[];
  /** What the server says the next shock applies; `null` or `undefined` for nothing. */
  readonly outcome: ShockOutcome | null | undefined;
  /** The panel is not joined: select and link are disabled. */
  readonly disabled: boolean;
  /** A `setNextShockOutcome` is in flight: select and link are disabled and `aria-busy`. */
  readonly busy: boolean;
  /** Arms the outcome, or disarms it with `null`. */
  readonly onSet: (outcome: ShockOutcome | null) => void;
}

/** Props of {@link ChoiceOptions}. */
interface ChoiceOptionsProps {
  readonly choices: readonly NextShockChoice[];
  readonly selected: string;
}

const ChoiceOptions: Component<ChoiceOptionsProps> = (props) => (
  <For each={props.choices}>
    {(choice) => (
      <option value={choice.value} selected={choice.value === props.selected}>
        {choice.label}
      </option>
    )}
  </For>
);

/** Props of {@link GroupOptions}. */
interface GroupOptionsProps {
  readonly group: NextShockGroup;
  readonly selected: string;
}

const GroupOptions: Component<GroupOptionsProps> = (props) => (
  <Show
    when={props.group.label}
    fallback={<ChoiceOptions choices={props.group.choices} selected={props.selected} />}
  >
    {(label) => (
      <optgroup label={label()}>
        <ChoiceOptions choices={props.group.choices} selected={props.selected} />
      </optgroup>
    )}
  </Show>
);

/** Props of {@link OutcomeSelect}. */
interface OutcomeSelectProps {
  readonly catalogue: NextShockCatalogue;
  readonly outcome: ShockOutcome | null | undefined;
  readonly disabled: boolean;
  readonly busy: boolean;
  readonly onSet: (outcome: ShockOutcome | null) => void;
}

/** The select of the outcomes; it shows what the server says, also after a refused choice. */
const OutcomeSelect: Component<OutcomeSelectProps> = (props) => {
  const { t } = useTranslator();
  const [resync, setResync] = createSignal(0);
  const groups = (): readonly NextShockGroup[] => nextShockGroups(t, props.catalogue);
  const value = (): string => valueOfOutcome(props.outcome);
  let select: HTMLSelectElement | undefined;
  // The options are replaced when the catalogues arrive, and a refused choice leaves the browser
  // showing what the user picked: show what the server says again.
  createEffect(() => {
    const shown = value();
    if (select !== undefined && groups().length >= 0 && resync() >= 0) {
      select.value = shown;
    }
  });
  const pick = (chosen: string): void => {
    const outcome = outcomeOfValue(chosen, props.catalogue);
    if (outcome !== undefined) {
      props.onSet(outcome);
    }
    setResync((count) => count + 1);
  };
  return (
    <select
      ref={(element) => {
        select = element;
      }}
      class={styles["nextShockSelect"]}
      aria-label={t("controlPanel.patient.nextShockSelect")}
      aria-busy={props.busy}
      disabled={props.disabled || props.busy}
      onChange={(event) => {
        pick(event.currentTarget.value);
      }}
    >
      <For each={groups()}>{(group) => <GroupOptions group={group} selected={value()} />}</For>
    </select>
  );
};

/**
 * "After the next shock" inside "Advanced" of the rhythm column (MX-32): a select of the outcome
 * the next accepted shock applies once, a preview of the armed outcome and a link to cancel it
 * (SO-08, CR-15). The value is what the server says; after the shock it goes back to "no change" by
 * itself.
 */
export const NextShockSection: Component<NextShockSectionProps> = (props) => {
  const { t } = useTranslator();
  const catalogue = (): NextShockCatalogue => ({ rhythms: props.rhythms, presets: props.presets });
  const preview = (): string | undefined => previewText(t, catalogue(), props.outcome);
  return (
    <AdvancedSection title={t("controlPanel.patient.nextShock")}>
      <div class={styles["nextShockRow"]}>
        <Show when={preview()}>{(text) => <p class={styles["nextShockPreview"]}>{text()}</p>}</Show>
        <OutcomeSelect
          catalogue={catalogue()}
          outcome={props.outcome}
          disabled={props.disabled}
          busy={props.busy}
          onSet={props.onSet}
        />
        <Show when={preview()}>
          <Button
            label={t("controlPanel.patient.nextShockCancel")}
            variant="quiet"
            disabled={props.disabled}
            busy={props.busy}
            onClick={() => {
              props.onSet(null);
            }}
          />
        </Show>
      </div>
    </AdvancedSection>
  );
};
