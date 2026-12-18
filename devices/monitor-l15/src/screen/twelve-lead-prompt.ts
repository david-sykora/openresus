import { TWELVE_LEAD_PROMPT_FADE_MS } from "../machine/twelve-lead-constants.js";
import { PANEL } from "./panel-layout.js";
import { textWidthPx } from "./typography.js";

import type { PatientSex, PromptFade, TwelveLeadContext } from "../machine/twelve-lead-context.js";

/**
 * The geometry of the 12-lead age and sex prompts (SC-150, SC-151) where the specification is
 * silent (OQ-370): panel-local px, the rows of L15-SCR-120 (30 px pitch from y 48).
 */
export const PROMPT_LAYOUT = {
  /** The white value strip over the second row, x 13..465 (L15-SCR-120). */
  strip: { x: 13, width: 452, y: PANEL.rowTop + PANEL.rowPitch, height: PANEL.rowPitch },
  /** The value cell inside the strip: this far from the top and the bottom of the row. */
  cellInset: 3,
  /** The cell is this much wider than its text. */
  cellPadding: 16,
  /** Baseline of the value in the second row (y 78..108). */
  valueBaseline: PANEL.rowTop + PANEL.rowPitch + PANEL.rowBaseline,
  /** Baseline of the centred line in the first row (y 48..78). */
  lineBaseline: PANEL.rowTop + PANEL.rowBaseline,
  /** Baseline of the footer in the last row (the seventh row, y 228..258). */
  footerBaseline: PANEL.rowTop + 6 * PANEL.rowPitch + PANEL.rowBaseline,
} as const;

/** The text of the value cell when no value was turned: `---`. */
export const UNSET_VALUE_TEXT = "---";

/**
 * The width of the navy value cell: the text plus 16 px, never narrower than the cell of `---`
 * (OQ-370).
 *
 * @param text - The text of the value.
 * @returns The width in px, rounded to a whole px.
 */
export function valueCellWidth(text: string): number {
  const width = Math.max(textWidthPx("menuItem", text), textWidthPx("menuItem", UNSET_VALUE_TEXT));
  return Math.round(width + PROMPT_LAYOUT.cellPadding);
}

/** What one prompt shows besides its texts: the value and how opaque it is drawn. */
export interface PromptView {
  /** Which prompt. */
  readonly prompt: PromptFade["prompt"];
  /** The age the age prompt shows; `undefined` while its cell shows `---`. */
  readonly age: number | undefined;
  /** The sex the sex prompt shows; `undefined` while its cell shows `---`. The view translates the word. */
  readonly sex: PatientSex | undefined;
  /** Opacity 0 to 1 (UI14). */
  readonly opacity: number;
}

/**
 * The opacity of a prompt that fades in: it ramps from 0 to 1 over 300 ms from the moment it opens.
 *
 * @param sinceMs - Clock time at which it began to fade in.
 * @param nowMs - Clock time now.
 * @returns 0 to 1.
 */
export function fadeInOpacity(sinceMs: number, nowMs: number): number {
  return Math.min(1, Math.max(0, (nowMs - sinceMs) / TWELVE_LEAD_PROMPT_FADE_MS));
}

/**
 * The opacity of a prompt that fades out: it ramps from 1 to 0 over 300 ms from the moment it closes.
 *
 * @param sinceMs - Clock time at which it began to fade out.
 * @param nowMs - Clock time now.
 * @returns 0 to 1; 0 once the fade is over.
 */
export function fadeOutOpacity(sinceMs: number, nowMs: number): number {
  return 1 - fadeInOpacity(sinceMs, nowMs);
}

/**
 * The prompt that is open: its value and how far it has faded in.
 *
 * @param context - The 12-lead context.
 * @param openId - The ID of the open menu.
 * @param nowMs - Clock time now.
 * @returns The prompt; `undefined` when the open menu is no prompt.
 */
export function openPrompt(
  context: TwelveLeadContext,
  openId: string | undefined,
  nowMs: number,
): PromptView | undefined {
  const prompt = promptOfMenu(openId);
  if (prompt === undefined) {
    return undefined;
  }
  return {
    prompt,
    age: context.shownAge,
    sex: context.shownSex,
    opacity: fadeInOpacity(context.promptSinceMs ?? nowMs, nowMs),
  };
}

/**
 * The prompt that fades out: shown under the open prompt (age to sex) or alone, and not under another menu.
 *
 * @param context - The 12-lead context.
 * @param openId - The ID of the open menu; `undefined` when none is open.
 * @param nowMs - Clock time now.
 * @returns The prompt; `undefined` when none fades out or another menu has taken its place.
 */
export function fadingPrompt(
  context: TwelveLeadContext,
  openId: string | undefined,
  nowMs: number,
): PromptView | undefined {
  const { fade } = context;
  if (fade === undefined || (openId !== undefined && promptOfMenu(openId) === undefined)) {
    return undefined;
  }
  const opacity = fadeOutOpacity(fade.sinceMs, nowMs);
  if (opacity <= 0) {
    return undefined;
  }
  return { prompt: fade.prompt, age: context.shownAge, sex: context.shownSex, opacity };
}

function promptOfMenu(id: string | undefined): PromptFade["prompt"] | undefined {
  if (id === "twelveLeadAge") {
    return "age";
  }
  return id === "twelveLeadSex" ? "sex" : undefined;
}
