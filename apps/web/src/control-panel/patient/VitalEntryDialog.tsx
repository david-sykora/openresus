import { Match, Show, Switch, createEffect, createSignal } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";
import styles from "./patient.module.css";
import { pressureEntryBounds } from "./unit-conversion.js";
import { syncEntryDraft, tryApplyEntry } from "./vital-entry-model.js";

import type { EntryDraftState, VitalEntryRequest } from "./vital-entry-model.js";
import type { Component } from "solid-js";

export type { VitalEntryRequest } from "./vital-entry-model.js";

/** Props of {@link VitalEntryDialog}. */
export interface VitalEntryDialogProps {
  readonly request: VitalEntryRequest | undefined;
  /** The label of the button that applies the typed value: "Apply", and "Prepare" while drafts are collected (MX-54). */
  readonly applyLabel: string;
  readonly onClose: () => void;
}

interface FieldProps {
  readonly label: string;
  readonly value: string;
  readonly onInput: (value: string) => void;
}

interface BodyProps {
  readonly request: VitalEntryRequest;
  readonly draft: string;
  readonly draftDia: string;
  readonly onDraft: (value: string) => void;
  readonly onDraftDia: (value: string) => void;
}

type Translate = Translator["t"];

function entryHint(t: Translate, request: VitalEntryRequest | undefined): string {
  if (request?.kind === "bloodPressure") {
    const bounds = pressureEntryBounds(request.unit);
    const max = [bounds.systolic.max, bounds.diastolic.max].map((value) =>
      request.unit === "kPa" ? value.toFixed(1) : String(value),
    );
    return t("controlPanel.patient.entryHint", { min: "0", max: max.join(" / ") });
  }
  if (request?.kind === "single") {
    return t("controlPanel.patient.entryHint", {
      min: String(request.bounds.min),
      max: String(request.bounds.max),
    });
  }
  return "";
}

/** The text of the error state: the range, and for NIBP the order of the two pressures. */
function entryError(t: Translate, request: VitalEntryRequest | undefined): string {
  const hint = entryHint(t, request);
  return request?.kind === "bloodPressure"
    ? `${hint} · ${t("controlPanel.patient.entryDiastolicLimit")}`
    : hint;
}

function entryTitle(t: Translate, request: VitalEntryRequest | undefined): string {
  if (request?.kind === "bloodPressure") {
    return t("controlPanel.patient.entryTitle", { name: t("controlPanel.patient.bp") });
  }
  if (request?.kind === "single") {
    return t("controlPanel.patient.entryTitle", { name: request.name });
  }
  return "";
}

const EntryField: Component<FieldProps> = (props) => {
  return (
    <label class={styles["entryField"]}>
      <span>{props.label}</span>
      <input
        class={styles["entryInput"]}
        value={props.value}
        onInput={(event) => {
          props.onInput(event.currentTarget.value);
        }}
      />
    </label>
  );
};

const EntryBody: Component<BodyProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Switch>
      <Match when={props.request.kind === "bloodPressure"}>
        <EntryField
          label={t("controlPanel.patient.systolic")}
          value={props.draft}
          onInput={props.onDraft}
        />
        <EntryField
          label={t("controlPanel.patient.diastolic")}
          value={props.draftDia}
          onInput={props.onDraftDia}
        />
      </Match>
      <Match when={props.request.kind === "single" ? props.request.name : undefined}>
        {(name) => <EntryField label={name()} value={props.draft} onInput={props.onDraft} />}
      </Match>
    </Switch>
  );
};

/** Typed vital entry dialog. */
export const VitalEntryDialog: Component<VitalEntryDialogProps> = (props) => {
  const { t } = useTranslator();
  const [draft, setDraft] = createSignal("");
  const [draftDia, setDraftDia] = createSignal("");
  const [invalid, setInvalid] = createSignal(false);
  const state: EntryDraftState = { draft, draftDia, setDraft, setDraftDia, setInvalid };
  createEffect(() => {
    syncEntryDraft(props.request, state);
  });
  const clear = (setter: (value: string) => void, value: string): void => {
    setter(value);
    setInvalid(false);
  };
  return (
    <Dialog
      open={props.request !== undefined}
      presentation="adaptive"
      title={entryTitle(t, props.request)}
      titleId="patient-vital-entry"
      closeLabel={t("controlPanel.shell.close")}
      onClose={() => {
        props.onClose();
      }}
    >
      <Show when={props.request}>
        {(request) => (
          <EntryBody
            request={request()}
            draft={draft()}
            draftDia={draftDia()}
            onDraft={(value) => {
              clear(setDraft, value);
            }}
            onDraftDia={(value) => {
              clear(setDraftDia, value);
            }}
          />
        )}
      </Show>
      <Show
        when={invalid()}
        fallback={<p class={styles["entryHint"]}>{entryHint(t, props.request)}</p>}
      >
        <p class={styles["entryError"]} role="alert">
          {entryError(t, props.request)}
        </p>
      </Show>
      <Button
        label={props.applyLabel}
        variant="ink"
        onClick={() => {
          const request = props.request;
          if (request !== undefined) {
            tryApplyEntry(request, draft(), draftDia(), setInvalid, props.onClose);
          }
        }}
      />
    </Dialog>
  );
};
