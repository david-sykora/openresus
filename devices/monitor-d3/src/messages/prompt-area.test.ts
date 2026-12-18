import { describe, expect, it } from "vitest";

import { EVENT_MARK_MS, selectPromptArea } from "./prompt-area.js";

import type { EventMark, PromptAreaInput, PromptEntry } from "./prompt-area.js";

const MARK: EventMark = { text: "Generic 16:08:45", markedAt: 10_000 };
const LEARNING: PromptEntry = { key: "learningEcg", startedAt: 4000 };
const ZEROING: PromptEntry = { key: "co2Zeroing", startedAt: 8000 };

/** An input at a time with nothing else; tests change the fields they need. */
function input(fields: Partial<PromptAreaInput>): PromptAreaInput {
  return { noticeShown: false, mark: undefined, prompts: [], nowMs: 11_000, ...fields };
}

describe("MonitorD3 prompt area precedence", () => {
  it("D3-MSG-004 OQ-2381 shows nothing without a notice, a mark or a prompt", () => {
    expect(selectPromptArea(input({}))).toBeUndefined();
  });

  it.each([
    ["the notice", { noticeShown: true, mark: MARK, prompts: [LEARNING] }, "notice"],
    ["the notice alone", { noticeShown: true }, "notice"],
    ["a mark in its 5 s over a prompt", { mark: MARK, prompts: [LEARNING] }, "mark"],
    ["a mark alone", { mark: MARK }, "mark"],
    ["a prompt without a mark", { prompts: [LEARNING] }, "prompt"],
    [
      "a prompt under a mark that has run out",
      { mark: MARK, prompts: [LEARNING], nowMs: 15_000 },
      "prompt",
    ],
    ["the notice over a prompt", { noticeShown: true, prompts: [LEARNING] }, "notice"],
  ] as const)("D3-MSG-004 OQ-2381 shows %s", (_name, fields, source) => {
    expect(selectPromptArea(input(fields))?.source).toBe(source);
  });

  it("D3-MSG-004 OQ-2381 shows the most recently started prompt of 04 that applies, whatever the order of the list", () => {
    expect(selectPromptArea(input({ prompts: [LEARNING, ZEROING] }))).toEqual({
      source: "prompt",
      prompt: ZEROING,
    });
    expect(selectPromptArea(input({ prompts: [ZEROING, LEARNING] }))).toEqual({
      source: "prompt",
      prompt: ZEROING,
    });
  });

  it("D3-MSG-004 OQ-2381 a prompt that started at the same time as another: the later in the list wins, so the choice is stable", () => {
    const same: PromptEntry = { key: "co2Startup", startedAt: 4000 };
    expect(selectPromptArea(input({ prompts: [LEARNING, same] }))).toEqual({
      source: "prompt",
      prompt: same,
    });
  });

  it("D3-MSG-004 OQ-2381 a mark shows for 5 s from its mark: at 14 999 ms it shows, at 15 000 ms it is gone", () => {
    expect(EVENT_MARK_MS).toBe(5000);
    expect(selectPromptArea(input({ mark: MARK, nowMs: 14_999 }))?.source).toBe("mark");
    expect(selectPromptArea(input({ mark: MARK, nowMs: 15_000 }))).toBeUndefined();
    expect(selectPromptArea(input({ mark: MARK, nowMs: 10_000 }))?.source).toBe("mark");
  });

  it("D3-MSG-004 OQ-2381 D3-OPT-002 a hidden mark keeps its timer: under the notice 3 s of its 5 s run, then it shows again for the rest", () => {
    const underNotice = input({ noticeShown: true, mark: MARK, nowMs: 11_000 });
    expect(selectPromptArea(underNotice)?.source).toBe("notice");
    expect(selectPromptArea({ ...underNotice, noticeShown: false, nowMs: 13_999 })?.source).toBe(
      "mark",
    );
    expect(selectPromptArea({ ...underNotice, noticeShown: false, nowMs: 15_000 })).toBeUndefined();
  });

  it("D3-MSG-004 OQ-2381 a hidden mark that ran out under the notice does not come back when the notice ends", () => {
    const afterNotice = input({ mark: MARK, prompts: [LEARNING], nowMs: 16_000 });
    expect(selectPromptArea(afterNotice)).toEqual({ source: "prompt", prompt: LEARNING });
  });

  it("D3-MSG-004 OQ-2381 a prompt hidden by a mark shows again when the mark has run out", () => {
    const base = input({ mark: MARK, prompts: [ZEROING] });
    expect(selectPromptArea({ ...base, nowMs: 12_000 })?.source).toBe("mark");
    expect(selectPromptArea({ ...base, nowMs: 15_000 })).toEqual({
      source: "prompt",
      prompt: ZEROING,
    });
  });
});
