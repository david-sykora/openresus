import { For, Show, createSignal, onCleanup, untrack } from "solid-js";

import type { Checklist } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { classNames } from "../../ui/class-names.js";
import { CategoryNote } from "../checklist/CategoryNote.js";
import { DiscardNoteDialog } from "../checklist/DiscardNoteDialog.js";
import { timeWord } from "../checklist/evidence-text.js";
import { useNoteDrafts } from "../checklist/note-drafts.js";
import { isScenarioChecklistId } from "../checklist/scenario-checklist.js";
import { createNoteGuard } from "../checklist/use-note-guard.js";
import { useNavigationGuard } from "../shell/navigation-guard.js";
import { summarise } from "./category-summary.js";
import styles from "./debriefing.module.css";
import { DebriefRow } from "./DebriefRow.js";

import type { CategoryModel } from "../checklist/checklist-categories.js";
import type { DebriefingState } from "./use-debriefing.js";
import type { Component } from "solid-js";

/** Props of {@link CategoryAccordion}. */
export interface CategoryAccordionProps {
  readonly state: DebriefingState;
  readonly checklist: Checklist;
  /** "Edit in the scenario": opens the panel "Tasks"; none for a session without a scenario. */
  readonly onShowScenario: (() => void) | undefined;
}

/** Props of one card. */
interface CardProps {
  readonly state: DebriefingState;
  readonly category: CategoryModel;
  readonly checklistId: string;
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly onShowScenario: (() => void) | undefined;
}

/** The expanded part of a card: the read-only rows, the note and the link to the panel "Tasks". */
const CardPanel: Component<CardProps> = (props) => {
  const { t } = useTranslator();
  const checklist = (): DebriefingState["checklist"] => props.state.checklist;
  const timeOf = (id: string): string | undefined => {
    const atMs = checklist()
      .evaluations()
      .find((entry) => entry.criterionId === id)?.atMs;
    return atMs === null || atMs === undefined ? undefined : timeWord(props.state.context(), atMs);
  };
  return (
    <div
      id={`debrief-panel-${props.category.id}`}
      class={styles["cardPanel"]}
      hidden={!props.expanded}
    >
      <ul class={styles["rows"]}>
        <For each={props.category.criteria}>
          {(criterion) => (
            <Show when={checklist().rows().get(criterion.id)}>
              {(row) => (
                <DebriefRow
                  row={row()}
                  time={timeOf(criterion.id)}
                  manualWord={t("controlPanel.debriefing.row.manualSource")}
                />
              )}
            </Show>
          )}
        </For>
      </ul>
      <div class={styles["noteGrid"]}>
        <span class={styles["noteHeading"]}>{t("controlPanel.debriefing.note.heading")}</span>
        <CategoryNote
          checklistId={props.checklistId}
          categoryId={props.category.id}
          categoryName={props.category.name}
          saved={checklist().notes().get(props.category.id) ?? ""}
          ready={checklist().ready()}
          onSave={checklist().saveNote}
        />
      </div>
      <Show when={props.onShowScenario}>
        {(show) => (
          <div class={styles["cardLink"]}>
            <Button
              variant="quiet"
              label={t("controlPanel.debriefing.edit.link")}
              accessibleName={`${t("controlPanel.debriefing.edit.link")} ${props.category.name}`}
              onClick={show()}
            />
          </div>
        )}
      </Show>
    </div>
  );
};

/** One card: the header button with the letter, the name, the summary and a chevron, then the panel. */
const Card: Component<CardProps> = (props) => {
  const summary = (): ReturnType<typeof summarise> =>
    summarise({
      context: props.state.context(),
      category: props.category,
      rows: props.state.checklist.rows(),
      evaluations: props.state.checklist.evaluations(),
      scenario: isScenarioChecklistId(props.checklistId),
    });
  return (
    <section class={styles["card"]}>
      <h3 class={styles["cardHeading"]}>
        <button
          type="button"
          id={`debrief-head-${props.category.id}`}
          class={styles["cardHead"]}
          aria-expanded={props.expanded}
          aria-controls={`debrief-panel-${props.category.id}`}
          onClick={() => {
            props.onToggle();
          }}
        >
          <span class={styles["letter"]}>{props.category.letter}</span>
          <span class={styles["cardText"]}>
            <span class={styles["cardName"]}>{props.category.name}</span>
            <span class={styles["summary"]}>
              <For each={summary().parts}>
                {(part, index) => (
                  <>
                    <Show when={index() > 0}>
                      <span aria-hidden="true">{" · "}</span>
                      <span class={styles["srOnly"]}>{", "}</span>
                    </Show>
                    <span class={classNames([part.danger ? styles["danger"] : undefined])}>
                      {part.text}
                    </span>
                  </>
                )}
              </For>
            </span>
          </span>
          <span
            class={classNames([styles["chevron"], props.expanded ? styles["open"] : undefined])}
            aria-hidden="true"
          />
        </button>
      </h3>
      <CardPanel {...props} />
    </section>
  );
};

/**
 * The category accordion: one card per category with a summary line, expanded to the read-only
 * rows, the category note and "Edit in the scenario" (DB-03). Several cards can be open. An unsaved
 * note is asked about before a navigation throws it away.
 */
export const CategoryAccordion: Component<CategoryAccordionProps> = (props) => {
  const guard = useNavigationGuard();
  const noteGuard = createNoteGuard({
    checklistId: untrack(() => props.checklist.id),
    memory: useNoteDrafts(),
    saved: () => props.state.checklist.notes(),
  });
  onCleanup(guard.register(noteGuard.intercept));
  const [open, setOpen] = createSignal<ReadonlySet<string>>(new Set());
  const toggle = (id: string): void => {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  };
  return (
    <div class={styles["accordion"]}>
      <For each={props.state.checklist.categories()}>
        {(category) => (
          <Card
            state={props.state}
            category={category}
            checklistId={props.checklist.id}
            expanded={open().has(category.id)}
            onToggle={() => {
              toggle(category.id);
            }}
            onShowScenario={props.onShowScenario}
          />
        )}
      </For>
      <DiscardNoteDialog guard={noteGuard} titleId="debrief-discard-title" />
    </div>
  );
};
