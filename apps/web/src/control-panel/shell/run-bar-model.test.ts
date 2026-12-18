import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { createFakeClock } from "@openresus/kernel";
import { RunStateSchema, SessionStateSchema } from "@openresus/protocol";
import type { RunState } from "@openresus/protocol";

import { sessionStateWire } from "../../session/fixtures.test-support.js";
import { createFakeInstructorClient } from "../client/fake-instructor-client.test-support.js";
import { runBarKind, runBarOf } from "./run-bar-model.js";

import type { EventHistoryState } from "../client/event-log-store.js";
import type {
  InstructorLinkState,
  InstructorSessionClient,
} from "../client/instructor-session-client.js";

const en = createTranslator({ locale: "en", catalogues });
const cs = createTranslator({ locale: "cs", catalogues });
const uk = createTranslator({ locale: "uk", catalogues });

function run(overrides: Readonly<Record<string, unknown>> = {}): RunState {
  return RunStateSchema.parse({
    phase: "running",
    startedAtMs: 0,
    endedAtMs: null,
    cycleStartedAtMs: 0,
    paused: false,
    pausedTotalMs: 0,
    pauseStartedAtMs: null,
    ...overrides,
  });
}

function ended(endedAtMs: number, pausedTotalMs = 0): RunState {
  return run({ phase: "ended", endedAtMs, pausedTotalMs });
}

/** The part of the client the model reads. */
function clientWith(
  state: RunState | undefined,
  history: EventHistoryState = "ready",
): InstructorSessionClient {
  const session =
    state === undefined ? undefined : SessionStateSchema.parse(sessionStateWire({ run: state }));
  return {
    ...createFakeInstructorClient({ clock: createFakeClock(), startedAtMs: null, history }).client,
    sessionState: () => session,
  };
}

describe("MX-83 MX-85 which bar of the shell stands", () => {
  it.each([
    ["joined", run(), undefined],
    ["connecting", run(), undefined],
    ["closed", run(), "lost"],
    ["refused", run(), "lost"],
    ["full", run(), "lost"],
    ["full", ended(5_000), "lost"],
    ["reconnecting", run(), "offline"],
    ["joined", ended(5_000), "ended"],
    ["reconnecting", ended(5_000), "offline"],
    ["joined", undefined, undefined],
    ["reconnecting", undefined, "offline"],
  ] as const)(
    "MX-85 link %s with %j gives %s (the lost connection comes first)",
    (link, state, kind) => {
      expect(runBarKind(link satisfies InstructorLinkState, "ready", state)).toBe(kind);
    },
  );

  it("MX-83 a run in preparation has no bar", () => {
    expect(
      runBarKind(
        "joined",
        "ready",
        run({ phase: "preparation", startedAtMs: null, cycleStartedAtMs: null }),
      ),
    ).toBeUndefined();
  });

  it.each([
    ["joined", "failed", run(), "unread"],
    ["joined", "failed", undefined, "unread"],
    ["joined", "failed", ended(5_000), "unread"],
    ["reconnecting", "failed", run(), "offline"],
    ["joined", "loading", run(), undefined],
    ["joined", "loading", ended(5_000), "ended"],
  ] as const)(
    "MX-130 link %s and a record that is %s with %j gives %s",
    (link, history, state, kind) => {
      expect(runBarKind(link, history, state)).toBe(kind);
    },
  );
});

describe("MX-83 MX-85 the words of the bar", () => {
  it("MX-85 says the connection is lost in cs, en and uk", () => {
    expect(runBarOf(cs.t, "reconnecting", clientWith(run()))).toEqual({
      kind: "offline",
      text: "Spojení přerušeno – obnovuji…",
    });
    expect(runBarOf(en.t, "reconnecting", clientWith(run()))?.kind).toBe("offline");
    expect(runBarOf(uk.t, "reconnecting", clientWith(run()))?.kind).toBe("offline");
  });

  it("MX-85 asks for a reload once the connection is over for good, and names a full training", () => {
    expect(runBarOf(en.t, "refused", clientWith(run()))).toEqual({
      kind: "lost",
      text: "The connection to the training ended. Reload the page to join again.",
      action: "Reload",
    });
    expect(runBarOf(en.t, "closed", clientWith(run()))?.text).toBe(
      "The connection to the training ended. Reload the page to join again.",
    );
    expect(runBarOf(cs.t, "full", clientWith(run()))).toEqual({
      kind: "lost",
      text: "Trénink už má nejvíc ovládacích panelů. Zavřete jiný a načtěte tuto stránku znovu.",
      action: "Načíst znovu",
    });
    expect(runBarOf(uk.t, "full", clientWith(run()))).toMatchObject({ action: "Перезавантажити" });
  });

  it("MX-130 says that the record could not be loaded in cs, en and uk", () => {
    expect(runBarOf(en.t, "joined", clientWith(run(), "failed"))).toEqual({
      kind: "unread",
      text: "The run record could not be loaded, so the evaluation cannot be changed.",
    });
    expect(runBarOf(cs.t, "joined", clientWith(run(), "failed"))?.text).toBe(
      "Záznam běhu se nepodařilo načíst, hodnocení nelze upravovat.",
    );
    expect(runBarOf(uk.t, "joined", clientWith(run(), "failed"))?.text).toBe(
      "Запис прогону не вдалося завантажити, тому оцінювання не можна змінити.",
    );
  });

  it("MX-83 gives the run time of the end without paused time in cs, en and uk", () => {
    const state = ended(760_000, 0);
    expect(runBarOf(cs.t, "joined", clientWith(state))).toEqual({
      kind: "ended",
      text: "Běh ukončen · 12:40 · trénink zůstává otevřený",
      action: "Otevřít debriefing",
    });
    expect(runBarOf(en.t, "joined", clientWith(state))).toMatchObject({
      text: "Run ended · 12:40 · the training stays open",
      action: "Open debriefing",
    });
    expect(runBarOf(uk.t, "joined", clientWith(state))).toMatchObject({
      text: "Прогін завершено · 12:40 · тренування залишається відкритим",
      action: "Відкрити дебрифінг",
    });
  });

  it.each([
    [0, 0, "0:00"],
    [1_000, 0, "0:01"],
    [59_000, 0, "0:59"],
    [60_000, 0, "1:00"],
    [3_599_000, 0, "59:59"],
    [3_600_000, 0, "1:00:00"],
    [20_000, 10_000, "0:10"],
  ] as const)("MX-83 an end at %s ms with %s ms paused reads %s", (endedAtMs, paused, time) => {
    expect(runBarOf(en.t, "joined", clientWith(ended(endedAtMs, paused)))).toMatchObject({
      text: `Run ended · ${time} · the training stays open`,
    });
  });

  it("MX-83 has no bar for a running run, and none before the state arrived", () => {
    expect(runBarOf(en.t, "joined", clientWith(run()))).toBeUndefined();
    expect(runBarOf(en.t, "joined", clientWith(undefined))).toBeUndefined();
  });
});
