import { assertEvent } from "xstate";

import { recordIdFrom, TWELVE_LEAD_WINDOW_MS } from "@openresus/device-sdk/twelve-lead";

import { base } from "../base-setup.js";
import { sessionTimeFromMs } from "../session-time.js";
import { autoTransmits } from "../transmission-guards.js";
import {
  TWELVE_LEAD_DEFAULT_AGE_YEARS,
  TWELVE_LEAD_PRINT_START_MS,
} from "../twelve-lead-constants.js";
import {
  TWELVE_LEAD_DEFAULT_SEX,
  afterPowerOff,
  turnedAge,
  turnedSex,
} from "../twelve-lead-context.js";

import type { MenuId } from "../../menus/index.js";
import type { MachineContext } from "../context.js";
import type { PromptFade, TwelveLeadContext } from "../twelve-lead-context.js";

/** The menu of a prompt (UI09). */
function menuOf(prompt: PromptFade["prompt"]): MenuId {
  return prompt === "age" ? "twelveLeadAge" : "twelveLeadSex";
}

/** The ID of the delayed event that opens the shared 12-lead view (AQ15). */
export const PRINT_START_TIMER_ID = "printStart";

/** The part of the context the actions of the acquisition region change. */
interface TwelveLeadPatch {
  readonly twelveLead: TwelveLeadContext;
}

/** The patch that gives the context another 12-lead context. */
function withTwelveLead(twelveLead: TwelveLeadContext): TwelveLeadPatch {
  return { twelveLead };
}

/** The 12-lead context when a prompt opens: the time it began to fade in is kept for the screen (UI14). */
function promptOpened(context: MachineContext): TwelveLeadContext {
  return { ...context.twelveLead, promptSinceMs: context.clock.now() };
}

/** The part of the context a closing prompt changes. */
interface PromptClosed {
  readonly menu: MachineContext["menu"];
  readonly twelveLead: TwelveLeadContext;
}

/**
 * UI14: a prompt closes and begins to fade out. A menu that is still the prompt is closed here (a
 * stopped 12-lead); the timeout has closed its own already. When a key opens another menu in the
 * same step, the screen draws no fading prompt under it.
 */
function promptClosed(context: MachineContext, prompt: PromptFade["prompt"]): PromptClosed {
  const { menu, twelveLead } = context;
  return {
    menu: menu?.id === menuOf(prompt) ? undefined : menu,
    twelveLead: {
      ...twelveLead,
      promptSinceMs: undefined,
      fade:
        twelveLead.promptSinceMs === undefined
          ? twelveLead.fade
          : { prompt, sinceMs: context.clock.now() },
    },
  };
}

/** Actions of the acquisition region (AQ01 to AQ18). */
export const twelveLeadActions = {
  /** AQ03, AQ04: a 12-lead begins; the prompts show `---` and the noise acceptance of an earlier 12-lead is gone. */
  beginTwelveLead: base.assign(({ context }) =>
    withTwelveLead({
      ...context.twelveLead,
      shownAge: undefined,
      shownSex: undefined,
      fade: undefined,
      noiseAccepted: false,
    }),
  ),

  /** AQ03: the age prompt opens. */
  openAgePrompt: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTwelveLead(promptOpened(context)));
    enqueue.raise({ type: "ui.open", id: menuOf("age") });
  }),

  /** AQ06: the sex prompt opens. */
  openSexPrompt: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTwelveLead(promptOpened(context)));
    enqueue.raise({ type: "ui.open", id: menuOf("sex") });
  }),

  /** UI14: the age prompt closes. */
  closeAgePrompt: base.assign(({ context }) => promptClosed(context, "age")),

  /** UI14: the sex prompt closes. */
  closeSexPrompt: base.assign(({ context }) => promptClosed(context, "sex")),

  /** AQ05: a detent of the speed dial changes the age (OQ-080). */
  turnAge: base.assign(({ context, event }) => {
    assertEvent(event, "dial.rotate");
    const { twelveLead } = context;
    return withTwelveLead({ ...twelveLead, shownAge: turnedAge(twelveLead.shownAge, event.delta) });
  }),

  /** AQ08: a detent of the speed dial changes the sex (OQ-368). */
  turnSex: base.assign(({ context }) => {
    const { twelveLead } = context;
    return withTwelveLead({ ...twelveLead, shownSex: turnedSex(twelveLead.shownSex) });
  }),

  /** AQ06, AQ07: the age is accepted; a cell that still shows `---` gives 50, marked as default (OQ-366). */
  acceptAge: base.assign(({ context }) => {
    const { twelveLead } = context;
    return withTwelveLead({
      ...twelveLead,
      patientAge: twelveLead.shownAge ?? TWELVE_LEAD_DEFAULT_AGE_YEARS,
      ageEntered: twelveLead.shownAge !== undefined,
    });
  }),

  /** AQ09, AQ07: the sex is accepted; a cell that still shows `---` gives male, marked as default; both values are stored for the later 12-leads of the patient record (OQ-366, OQ-371). */
  acceptSex: base.assign(({ context }) => {
    const { twelveLead } = context;
    return withTwelveLead({
      ...twelveLead,
      patientSex: twelveLead.shownSex ?? TWELVE_LEAD_DEFAULT_SEX,
      sexEntered: twelveLead.shownSex !== undefined,
      stored: true,
    });
  }),

  /** AQ12: 12-LEAD accepts the noisy data. */
  acceptNoise: base.assign(({ context }) =>
    withTwelveLead({ ...context.twelveLead, noiseAccepted: true }),
  ),

  /** AQ12, AQ14: the window of the record ends when `Analyzing 12-Lead` starts (L15-L12-015, OQ-360). */
  endWindow: base.assign(({ context }) =>
    withTwelveLead({ ...context.twelveLead, windowEndMs: context.clock.now() }),
  ),

  /**
   * AQ15: the 12-lead is complete. The count goes up, the runtime is told to freeze the window and keep
   * the record, the log line is written and, with auto print on, the view opens 1 s later.
   */
  finishTwelveLead: base.enqueueActions(({ context, enqueue }) => {
    const { twelveLead } = context;
    const nowMs = context.clock.now();
    const reportId = recordIdFrom(twelveLead.idRng);
    enqueue.assign(
      withTwelveLead({ ...twelveLead, twelveLeadCount: twelveLead.twelveLeadCount + 1 }),
    );
    enqueue.emit({
      type: "recordTwelveLead",
      reportId,
      windowStartMs: sessionTimeFromMs(twelveLead.windowEndMs - TWELVE_LEAD_WINDOW_MS),
      at: sessionTimeFromMs(nowMs),
      wallEpochMs: context.wallClock.nowEpochMs(),
      ageYears: twelveLead.patientAge,
      ageDefaulted: !twelveLead.ageEntered,
      sex: twelveLead.patientSex,
      sexDefaulted: !twelveLead.sexEntered,
    });
    enqueue.emit({ type: "logEvent", text: "12-lead", atMs: nowMs });
    if (autoTransmits(context)) {
      /** L15-SET-080, AQ15: the finished 12-lead goes to the default site without the menu. */
      const site = context.setup.transmission.defaultSite;
      if (site !== null) {
        enqueue.raise({ type: "tx.start", report: "twelveLead", site });
      }
    }
    if (context.setup.twelveLead.autoPrint) {
      enqueue.cancel(PRINT_START_TIMER_ID);
      enqueue.raise(
        { type: "timer.printStart", reportId },
        { id: PRINT_START_TIMER_ID, delay: TWELVE_LEAD_PRINT_START_MS },
      );
    }
  }),

  /** AQ15, L15-SET-083, TL-12: the shared 12-lead view opens with the record. */
  openTwelveLeadView: base.emit(({ event }) => {
    assertEvent(event, "timer.printStart");
    return { type: "openTwelveLead", reportId: event.reportId };
  }),

  /** TOP11, TOP12: the prompts, their fade and the window go; the stored age and sex stay for a power on within 30 s (TOP01). */
  clearTwelveLeadAtPowerOff: base.assign(({ context }) =>
    withTwelveLead(afterPowerOff(context.twelveLead)),
  ),
};
