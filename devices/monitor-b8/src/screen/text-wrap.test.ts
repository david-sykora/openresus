import { describe, expect, it } from "vitest";

import { messageBox } from "./layout.js";
import { messageCapTops, messageLines } from "./text-wrap.js";

/** A fake text measure: every character is 10 px wide, so the box of 152 px holds 15 characters. */
function measure(text: string): number {
  return text.length * 10;
}

describe("MonitorB8 message box text", () => {
  it("B8-SCR-016 B8-MSG-003 a text with explicit line breaks keeps them, even where it would fit on one line", () => {
    expect(messageLines("Not\nImplemented", measure)).toEqual(["Not", "Implemented"]);
    expect(messageLines("Case\nended", measure)).toEqual(["Case", "ended"]);
    expect(messageLines("a\nb\nc", measure)).toEqual(["a", "b", "c"]);
  });

  it("B8-SCR-016 B8-MSG-003 OQ-1044 a text of one word is one line, a text with spaces is two lines even where it would fit on one", () => {
    expect(messageLines("Asystole", measure)).toEqual(["Asystole"]);
    expect(messageLines("123456789012345", measure)).toEqual(["123456789012345"]);
    expect(messageLines("limits changed", measure)).toEqual(["limits", "changed"]);
  });

  it("B8-SCR-016 B8-MSG-003 OQ-1044 the boxes of two lines break at the space that makes the wider line narrowest", () => {
    expect(messageLines("Case ended", measure)).toEqual(["Case", "ended"]);
    expect(messageLines("NIBP alarm limits changed", measure)).toEqual([
      "NIBP alarm",
      "limits changed",
    ]);
    expect(messageLines("No SpO2 pulse", measure)).toEqual(["No SpO2", "pulse"]);
    expect(messageLines("Check sample line", measure)).toEqual(["Check", "sample line"]);
    expect(messageLines("NIBP air leakage", measure)).toEqual(["NIBP air", "leakage"]);
    expect(messageLines("T1 high", measure)).toEqual(["T1", "high"]);
    expect(messageLines("SpO2 low", measure)).toEqual(["SpO2", "low"]);
  });

  it("B8-SCR-016 OQ-1044 on a tie the earlier space is taken", () => {
    // `aa | bb cc` and `aa bb | cc` are both 50 px wide at the wider line.
    expect(messageLines("aa bb cc", measure)).toEqual(["aa", "bb cc"]);
  });

  it("B8-SCR-016 OQ-1044 when the wider line of the best split does not fit the box the text is broken greedily at the last space that fits, in at most three lines", () => {
    expect(messageLines("aaaaaaaaaa bbbbbbbbbb cccccccccc", measure)).toEqual([
      "aaaaaaaaaa",
      "bbbbbbbbbb",
      "cccccccccc",
    ]);
    expect(messageLines("aaaa bbbb cccc dddd eeee ffff gggg hhhh iiii", measure)).toEqual([
      "aaaa bbbb cccc",
      "dddd eeee ffff",
      "gggg hhhh iiii",
    ]);
  });

  it("B8-SCR-016 the width is a parameter: the same text breaks differently in a narrower box", () => {
    expect(messageLines("aaaa bbbb cccc", measure, 90)).toEqual(["aaaa", "bbbb cccc"]);
    expect(messageLines("aaaa bbbb cccc", measure, 89)).toEqual(["aaaa", "bbbb", "cccc"]);
  });

  it("B8-SCR-016 a word wider than the box stays alone on its line", () => {
    expect(messageLines("abcdefghijklmnopqrst uv", measure)).toEqual([
      "abcdefghijklmnopqrst",
      "uv",
    ]);
  });

  it("B8-SCR-016 a message has at most three lines: what would be a fourth line stays on the third", () => {
    expect(
      messageLines("aaaaaaaaaaaaaa bbbbbbbbbbbbbb cccccccccccccc dddddddddddddd", measure),
    ).toEqual(["aaaaaaaaaaaaaa", "bbbbbbbbbbbbbb", "cccccccccccccc dddddddddddddd"]);
    expect(messageLines("a\nb\nc\nd", measure)).toEqual(["a", "b", "c d"]);
  });

  it("B8-SCR-016 the block of lines is centred vertically in the box with a line pitch of 28 px", () => {
    const box = messageBox(1);
    // One line: the 13 px capitals of the box height 97 start at 8 + (97 - 13) / 2 = 50.
    expect(messageCapTops(1, box.top, box.height, 13)).toEqual([50]);
    // Two lines: 28 + 13 = 41 px block, 8 + (97 - 41) / 2 = 36.
    expect(messageCapTops(2, box.top, box.height, 13)).toEqual([36, 64]);
    // Three lines: 56 + 13 = 69 px block, 8 + 14 = 22.
    expect(messageCapTops(3, box.top, box.height, 13)).toEqual([22, 50, 78]);
  });
});
