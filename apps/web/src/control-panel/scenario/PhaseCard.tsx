import { For, Show, createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Card } from "../../ui/Card.js";
import { NoteBody, NoteOpenButton, createNoteEditor } from "../checklist/CategoryNote.js";
import { CheckRow } from "../checklist/CheckRow.js";
import styles from "./scenario-view.module.css";
import { cardCountsOf, visibleCriteria } from "./view-model.js";

import type { CategoryNoteProps, NoteEditor } from "../checklist/CategoryNote.js";
import type { ChecklistState } from "../checklist/use-checklist.js";
import type { CardCounts, PhaseCardModel } from "./view-model.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link PhaseCard}. */
export interface PhaseCardProps {
  readonly card: PhaseCardModel;
  readonly checklistId: string;
  readonly state: ChecklistState;
  /** The yellow notes of the tasks, by task id. */
  readonly notes: ReadonlyMap<string, string>;
  /** The "condition for the transition" texts of the tasks, by task id (the current phase). */
  readonly conditions: ReadonlyMap<string, string>;
  /** The badge beside the title ("Current phase · 1:20"), the current card only. */
  readonly badge?: string | undefined;
  /** The muted line under the title ("more tasks outside the phases …"), the extra cards only. */
  readonly subtitle?: string | undefined;
  /** The description of the phase, the current card only. */
  readonly description?: string | undefined;
  /** The transition block, the current card only. */
  readonly children?: JSX.Element;
}

/** The note of the card and its editor. */
interface NoteParts {
  readonly note: CategoryNoteProps;
  readonly editor: NoteEditor;
}

/** The note of the card, with getters so the editor, which keeps the object, always reads the current props. */
function notePartsOf(props: PhaseCardProps): NoteParts {
  const note: CategoryNoteProps = {
    get checklistId(): string {
      return props.checklistId;
    },
    get categoryId(): CategoryNoteProps["categoryId"] {
      return props.card.categoryId;
    },
    get categoryName(): string {
      return props.card.title;
    },
    get saved(): string {
      return props.state.notes().get(props.card.categoryId) ?? "";
    },
    get ready(): boolean {
      return props.state.ready();
    },
    onSave: (id, text) => props.state.saveNote(id, text),
  };
  return { note, editor: createNoteEditor(note) };
}

/** Props of the head. */
interface HeadProps {
  readonly props: PhaseCardProps;
  readonly counts: CardCounts;
  readonly parts: NoteParts;
}

/** The head: the 36 px box, the title with its badge or line, the count and "Note…". */
const Head: Component<HeadProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["cardHead"]}>
      <span class={styles["letter"]} aria-hidden="true">
        {props.props.card.letter}
      </span>
      <span class={styles["cardTitle"]} aria-hidden="true">
        <span class={styles["cardName"]}>{props.props.card.title}</span>
        <Show when={props.props.badge}>
          {(badge) => <span class={styles["cardBadge"]}>{badge()}</span>}
        </Show>
        <Show when={props.props.subtitle}>
          {(subtitle) => <span class={styles["cardSub"]}>{subtitle()}</span>}
        </Show>
      </span>
      <span
        class={styles["count"]}
        aria-label={t("controlPanel.checklist.count", {
          met: String(props.counts.met),
          total: String(props.counts.total),
        })}
      >
        {`${String(props.counts.met)}/${String(props.counts.total)}`}
      </span>
      <NoteOpenButton note={props.parts.note} editor={props.parts.editor} />
    </div>
  );
};

/** Props of the list of tasks. */
interface TasksProps {
  readonly props: PhaseCardProps;
  readonly showAll: boolean;
}

/** The rows of the tasks the card shows. */
const Tasks: Component<TasksProps> = (props) => {
  const criteria = (): ReturnType<typeof visibleCriteria> =>
    visibleCriteria(props.props.card, props.props.state.rows(), props.showAll);
  return (
    <ul class={styles["rows"]}>
      <For each={criteria()}>
        {(criterion) => (
          <Show when={props.props.state.rows().get(criterion.id)}>
            {(row) => (
              <CheckRow
                row={row()}
                disabled={!props.props.state.ready()}
                note={props.props.notes.get(criterion.id)}
                condition={props.props.conditions.get(criterion.id)}
                onTap={() => {
                  props.props.state.tap(criterion.id);
                }}
              />
            )}
          </Show>
        )}
      </For>
    </ul>
  );
};

/**
 * A card of the panel "Tasks" (SV-01, SV-03): a phase (the current one with its description and the
 * transition block, a past one dimmed and showing only the tasks not met or late with "Show all")
 * or a group of extra tasks. The head has the 36 px box, the title, the count and "Note…"; the note
 * of the category stays under it.
 */
export const PhaseCard: Component<PhaseCardProps> = (props) => {
  const { t } = useTranslator();
  const parts = notePartsOf(props);
  const [showAll, setShowAll] = createSignal(false);
  const counts = (): CardCounts => cardCountsOf(props.card, props.state.rows());
  const hidden = (): number =>
    props.card.criteria.length - visibleCriteria(props.card, props.state.rows(), false).length;
  return (
    <div class={styles["cardWrap"]} data-kind={props.card.kind}>
      <Card variant="flat" title={props.card.title} titleHidden>
        <Head props={props} counts={counts()} parts={parts} />
        <Show when={props.description}>
          {(description) => (
            <p class={styles["description"]} title={description()}>
              {description()}
            </p>
          )}
        </Show>
        <NoteBody note={parts.note} editor={parts.editor} />
        <Tasks props={props} showAll={showAll()} />
        <Show when={props.card.kind === "past" && (hidden() > 0 || showAll())}>
          <div class={styles["showAll"]}>
            <Button
              variant="quiet"
              compact
              label={
                showAll()
                  ? t("controlPanel.scenario.view.showOpen")
                  : t("controlPanel.scenario.view.showAll")
              }
              accessibleName={`${
                showAll()
                  ? t("controlPanel.scenario.view.showOpen")
                  : t("controlPanel.scenario.view.showAll")
              } ${props.card.title}`}
              onClick={() => {
                setShowAll(!showAll());
              }}
            />
          </div>
        </Show>
        {props.children}
      </Card>
    </div>
  );
};
