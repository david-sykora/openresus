import { createEffect, createMemo, createResource, createSignal } from "solid-js";

import type { SetupFieldChange } from "@openresus/device-sdk";
import type { DeviceId } from "@openresus/protocol";

import { NO_FIELD_ERRORS, fieldErrorsFromIssues } from "./field-errors.js";
import { loadProfile } from "./load-profile.js";
import { writePath } from "./profile-path.js";
import { changedPaths } from "./setup-form-model.js";

import type { RememberedDraft } from "./draft-memory.js";
import type { FieldErrors } from "./field-errors.js";
import type { JsonValue } from "./json-value.js";
import type { ProfileLoad } from "./load-profile.js";
import type { ProfileApi } from "./profile-api.js";
import type { FormField } from "./setup-form-model.js";
import type { Accessor, Setter } from "solid-js";
import type { ZodType } from "zod";

/** Inputs of {@link createProfileDraft}. */
export interface ProfileDraftInput {
  readonly api: ProfileApi;
  /** The model of the editor; its profiles are the ones that load (FD-03). */
  readonly deviceId: DeviceId;
  /** The setup profile schema of the model. */
  readonly schema: ZodType;
  /** The descriptors of the form. */
  readonly fields: readonly FormField[];
  /** The profile the draft starts from. */
  readonly profileId: Accessor<string>;
  /** An unsaved draft of that profile that replaces the loaded values once, after a layout change. */
  readonly restored: RememberedDraft | undefined;
}

/** The profile being edited: what was loaded, what the instructor changed, and whether it is valid. */
export interface ProfileDraft {
  /** The outcome of loading the selected profile; `undefined` while it loads. */
  readonly loaded: Accessor<ProfileLoad | undefined>;
  /** The profile as saved. */
  readonly base: Accessor<JsonValue | undefined>;
  /** The profile with the instructor's changes. */
  readonly draft: Accessor<JsonValue | undefined>;
  /** The latest draft that satisfied the schema; the draft itself while it does. */
  readonly validDraft: Accessor<JsonValue | undefined>;
  /** Paths of the fields the draft changes. */
  readonly changed: Accessor<ReadonlySet<string>>;
  /** Errors of the draft (schema) and of the last save (server), placed on fields. */
  readonly errors: Accessor<FieldErrors>;
  /** True when the draft satisfies the schema and the server accepted it. */
  readonly valid: Accessor<boolean>;
  /** Sets the value of one field. */
  readonly setValue: (path: string, value: JsonValue) => void;
  /** Applies the changes of a shortcut. */
  readonly applyChanges: (changes: readonly SetupFieldChange[]) => void;
  /** Loads the selected profile again and replaces the draft with it. */
  readonly reload: () => void;
  /** Throws the changes away. */
  readonly reset: () => void;
  /** Takes the draft as the saved profile, after a save. */
  readonly markSaved: () => void;
  /** Shows what the server rejected; cleared by the next change. */
  readonly setServerErrors: (errors: FieldErrors) => void;
}

/** The signals of a draft. */
interface DraftSignals {
  readonly base: Accessor<JsonValue | undefined>;
  readonly setBase: Setter<JsonValue | undefined>;
  readonly draft: Accessor<JsonValue | undefined>;
  readonly setDraft: Setter<JsonValue | undefined>;
  readonly serverErrors: Accessor<FieldErrors>;
  readonly setServerErrors: Setter<FieldErrors>;
}

function createSignals(): DraftSignals {
  const [base, setBase] = createSignal<JsonValue | undefined>();
  const [draft, setDraft] = createSignal<JsonValue | undefined>();
  const [serverErrors, setServerErrors] = createSignal<FieldErrors>(NO_FIELD_ERRORS);
  return { base, setBase, draft, setDraft, serverErrors, setServerErrors };
}

type SchemaResult = ReturnType<ZodType["safeParse"]> | undefined;

/** The errors of the schema and of the last save, placed on fields. */
function createErrors(
  parsed: Accessor<SchemaResult>,
  serverErrors: Accessor<FieldErrors>,
  paths: readonly string[],
): Accessor<FieldErrors> {
  const schemaErrors = createMemo<FieldErrors>(() => {
    const result = parsed();
    return result === undefined || result.success
      ? NO_FIELD_ERRORS
      : fieldErrorsFromIssues(result.error.issues, paths);
  });
  return createMemo<FieldErrors>(() => {
    const own = schemaErrors();
    const server = serverErrors();
    return {
      byPath: new Map([...server.byPath, ...own.byPath]),
      unplaced: own.unplaced || server.unplaced,
    };
  });
}

/** The edits of a draft. */
type DraftEdits = Pick<
  ProfileDraft,
  "setValue" | "applyChanges" | "reset" | "markSaved" | "setServerErrors"
>;

function createEdits(signals: DraftSignals): DraftEdits {
  const edit = (change: (current: JsonValue) => JsonValue): void => {
    const current = signals.draft();
    if (current !== undefined) {
      signals.setDraft(change(current));
      signals.setServerErrors(NO_FIELD_ERRORS);
    }
  };
  return {
    setValue: (path, value): void => {
      edit((current) => writePath(current, path, value));
    },
    applyChanges: (changes): void => {
      edit((current) =>
        changes.reduce((profile, change) => writePath(profile, change.path, change.value), current),
      );
    },
    reset: (): void => {
      signals.setDraft(signals.base());
      signals.setServerErrors(NO_FIELD_ERRORS);
    },
    markSaved: (): void => {
      signals.setBase(signals.draft());
      signals.setServerErrors(NO_FIELD_ERRORS);
    },
    setServerErrors: signals.setServerErrors,
  };
}

/**
 * Loads a profile and keeps the draft of its edit (ST-05). The draft starts as the profile,
 * every change is checked with the schema, and a new profile id reloads and replaces the draft.
 *
 * @param input - Service, schema, descriptors and the selected profile id.
 * @returns The draft.
 */
export function createProfileDraft(input: ProfileDraftInput): ProfileDraft {
  const [resource, { refetch }] = createResource(input.profileId, (profileId) =>
    loadProfile(input.api, input.schema, profileId, input.deviceId),
  );
  const signals = createSignals();
  const loaded = (): ProfileLoad | undefined => (resource.loading ? undefined : resource());
  let restored = input.restored;
  createEffect(() => {
    const result = loaded();
    if (result !== undefined && result.kind !== "failed") {
      const keep = restored?.profileId === input.profileId() ? restored : undefined;
      restored = undefined;
      signals.setBase(result.profile);
      signals.setDraft(keep?.draft ?? result.profile);
      signals.setServerErrors(NO_FIELD_ERRORS);
    }
  });
  const parsed = createMemo<SchemaResult>(() => {
    const current = signals.draft();
    return current === undefined ? undefined : input.schema.safeParse(current);
  });
  const errors = createErrors(
    parsed,
    signals.serverErrors,
    input.fields.map((field) => field.path),
  );
  return {
    ...createEdits(signals),
    reload: (): void => {
      void refetch();
    },
    loaded,
    base: signals.base,
    draft: signals.draft,
    validDraft: createMemo<JsonValue | undefined>(
      (previous) => (parsed()?.success === true ? signals.draft() : (previous ?? signals.base())),
      undefined,
    ),
    changed: createMemo((): ReadonlySet<string> => {
      const [current, saved] = [signals.draft(), signals.base()];
      return current === undefined || saved === undefined
        ? new Set<string>()
        : changedPaths(input.fields, current, saved);
    }),
    errors,
    valid: (): boolean =>
      parsed()?.success === true && errors().byPath.size === 0 && !errors().unplaced,
  };
}
