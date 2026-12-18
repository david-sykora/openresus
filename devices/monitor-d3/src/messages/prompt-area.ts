/** The marked event shows in the prompt area for this long from the mark (D3-MSG-004, D3-EVT-009). */
export const EVENT_MARK_MS = 5000;

/** An event marked with the Event key (D3-MSG-004). */
export interface EventMark {
  /** What the mark shows, for example `Generic 16:08:45`: the name and the time of the mark. */
  readonly text: string;
  /** The clock time of the mark. */
  readonly markedAt: number;
}

/** A prompt of 04 that applies now (`Learning ECG`, `CO2 Zeroing`, `CO2 Startup`). */
export interface PromptEntry {
  /** The catalogue key of the text, for example `learningEcg`. */
  readonly key: string;
  /** The clock time at which the prompt started. */
  readonly startedAt: number;
}

/** What the prompt area needs to choose its text (D3-MSG-004). */
export interface PromptAreaInput {
  /** The Not Implemented notice is shown (the notice region of the machine). */
  readonly noticeShown: boolean;
  /** The last marked event, if any; it shows for 5 s from its mark. */
  readonly mark: EventMark | undefined;
  /** The prompts of 04 that apply now. */
  readonly prompts: readonly PromptEntry[];
  /** The clock time. */
  readonly nowMs: number;
}

/** The notice is on top of the prompt area. */
export interface NoticeContent {
  readonly source: "notice";
}

/** A marked event is on top. */
export interface MarkContent {
  readonly source: "mark";
  readonly mark: EventMark;
}

/** The most recently started prompt of 04 is on top. */
export interface PromptContent {
  readonly source: "prompt";
  readonly prompt: PromptEntry;
}

/** What the prompt area shows. */
export type PromptAreaContent = NoticeContent | MarkContent | PromptContent;

/**
 * The text of the prompt area by precedence (D3-MSG-004, OQ-2381): the notice, then a marked event
 * during its 5 s, then the most recently started prompt of 04 that still applies, then nothing. A
 * text that is hidden keeps its own timer, because every timer is read from the clock and its own
 * start: the mark shows again when it comes on top before its 5 s have run out, and the notice
 * is a state of the machine with its own timer.
 *
 * @param input - The notice, the mark, the prompts and the clock.
 * @returns What the prompt area shows, or `undefined` for nothing.
 */
export function selectPromptArea(input: PromptAreaInput): PromptAreaContent | undefined {
  if (input.noticeShown) {
    return { source: "notice" };
  }
  if (input.mark !== undefined && input.nowMs < input.mark.markedAt + EVENT_MARK_MS) {
    return { source: "mark", mark: input.mark };
  }
  const newest = input.prompts.reduce<PromptEntry | undefined>(
    (best, prompt) => (best === undefined || prompt.startedAt >= best.startedAt ? prompt : best),
    undefined,
  );
  return newest === undefined ? undefined : { source: "prompt", prompt: newest };
}
