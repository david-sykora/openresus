import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { MENU_PANEL } from "../panel-layout.js";
import { MENU_COLOURS } from "../theme.js";
import { TEXT_STYLES } from "../typography.js";
import { CharacterEntry } from "./CharacterEntry.js";
import { CommandList } from "./CommandList.js";
import { ConfirmDialog } from "./ConfirmDialog.js";
import { DropDown } from "./DropDown.js";
import { FullScreenPanel } from "./FullScreenPanel.js";
import { LabelValueList } from "./LabelValueList.js";
import { MenuPanel } from "./MenuPanel.js";
import { PasscodeEntry } from "./PasscodeEntry.js";
import { ValueBar } from "./ValueBar.js";

import type { JSX } from "solid-js";

afterEach(cleanup);

function inSvg(content: () => JSX.Element): ReturnType<typeof render> {
  return render(() => <svg>{content()}</svg>);
}

describe("MenuPanel", () => {
  it("L15-SCR-120 places the panel at x 163, y 155 and shows the title", () => {
    const view = inSvg(() => <MenuPanel title="Options / Patient" />);
    const panel = view.getByTestId("menu-panel");
    expect(panel.getAttribute("transform")).toBe(
      `translate(${String(MENU_PANEL.x)} ${String(MENU_PANEL.y)})`,
    );
    expect(panel.textContent).toBe("Options / Patient");
  });

  it("L15-SCR-112 draws the frame in black and the body in the menu colour", () => {
    const rects = inSvg(() => <MenuPanel title="T" />)
      .getByTestId("menu-panel")
      .querySelectorAll("rect");
    expect(rects[0]?.getAttribute("fill")).toBe(MENU_COLOURS.frame);
    expect(rects[1]?.getAttribute("fill")).toBe(MENU_COLOURS.body);
  });

  it("L15-SCR-112 takes another body colour for a dialog", () => {
    const rects = inSvg(() => <MenuPanel title="T" body="#123456" />)
      .getByTestId("menu-panel")
      .querySelectorAll("rect");
    expect(rects[1]?.getAttribute("fill")).toBe("#123456");
  });
});

describe("CommandList", () => {
  const items = ["One", "Two", "Three", "Four", "Five"];

  it("L15-SCR-121 fills the left column first, then the right", () => {
    const view = inSvg(() => <CommandList items={items} highlighted={undefined} />);
    const texts = [...view.container.querySelectorAll("text")];
    const x = (label: string): number =>
      Number(texts.find((text) => text.textContent === label)?.getAttribute("x"));
    expect(x("One")).toBe(x("Two"));
    expect(x("Four")).toBeGreaterThan(x("Three"));
    expect(x("Four")).toBe(x("Five"));
  });

  it("L15-SCR-051 selects one row white with a frame", () => {
    const view = inSvg(() => <CommandList items={items} highlighted={1} />);
    expect(view.getAllByTestId("selected-row")).toHaveLength(1);
    expect(view.getAllByTestId("row")).toHaveLength(items.length - 1);
  });
});

describe("LabelValueList", () => {
  const rows = [
    { label: "Mode", value: "Auto" },
    { label: "Close", value: undefined },
  ];

  it("L15-SCR-122 shows the labels and the values", () => {
    const view = inSvg(() => <LabelValueList rows={rows} selected={undefined} editable={false} />);
    expect(view.container.textContent).toBe("ModeAutoClose");
  });

  it("L15-SCR-122 draws the marker for an editable selected value", () => {
    const view = inSvg(() => <LabelValueList rows={rows} selected={0} editable />);
    expect(view.queryByTestId("edit-marker")).not.toBeNull();
  });

  it("L15-SCR-122 draws no marker for an action row or a value that cannot be changed", () => {
    expect(
      inSvg(() => <LabelValueList rows={rows} selected={1} editable />).queryByTestId(
        "edit-marker",
      ),
    ).toBeNull();
    cleanup();
    expect(
      inSvg(() => <LabelValueList rows={rows} selected={0} editable={false} />).queryByTestId(
        "edit-marker",
      ),
    ).toBeNull();
  });
});

describe("DropDown", () => {
  const entries = Array.from({ length: 10 }, (_, index) => `Entry ${String(index)}`);

  it("L15-SCR-123 shows at most seven entries and highlights one in navy", () => {
    const view = inSvg(() => <DropDown entries={entries} highlighted={2} offset={0} top={48} />);
    expect(view.container.querySelectorAll("text")).toHaveLength(7);
    expect(view.getByTestId("drop-down-highlight").getAttribute("fill")).toBe(
      MENU_COLOURS.highlight,
    );
  });

  it("L15-SCR-123 shows the down triangle while more entries follow", () => {
    const view = inSvg(() => <DropDown entries={entries} highlighted={0} offset={0} top={48} />);
    expect(view.queryByTestId("more-below")).not.toBeNull();
  });

  it("L15-SCR-123 shows the up triangle at the end of a scrolled list", () => {
    const view = inSvg(() => <DropDown entries={entries} highlighted={9} offset={3} top={48} />);
    expect(view.queryByTestId("more-below")).toBeNull();
    expect(view.queryByTestId("more-above")).not.toBeNull();
  });

  it("L15-SCR-123 shows no triangle for a short list", () => {
    const view = inSvg(() => (
      <DropDown entries={entries.slice(0, 3)} highlighted={0} offset={0} top={48} />
    ));
    expect(view.queryByTestId("more-below")).toBeNull();
    expect(view.queryByTestId("more-above")).toBeNull();
  });
});

describe("ValueBar", () => {
  it("L15-SCR-124 draws 11 steps and fills the steps up to the value", () => {
    const view = inSvg(() => <ValueBar value={5} bottom={80} />);
    const steps = [...view.getByTestId("value-bar").querySelectorAll("rect")];
    expect(steps).toHaveLength(11);
    expect(steps.filter((step) => step.getAttribute("data-filled") === "true")).toHaveLength(6);
  });

  it("L15-SCR-124 makes the steps rise from 11 to 40 px", () => {
    const steps = [
      ...inSvg(() => <ValueBar value={0} bottom={80} />)
        .getByTestId("value-bar")
        .querySelectorAll("rect"),
    ];
    expect(Number(steps[0]?.getAttribute("height"))).toBe(11);
    expect(Number(steps[10]?.getAttribute("height"))).toBe(40);
  });
});

describe("CharacterEntry", () => {
  const commands = ["End", "Space", "Back", "Done", "Clear", "Cancel"];

  it("L15-SCR-125 shows the field, the letters, the digits and six commands", () => {
    const view = inSvg(() => (
      <CharacterEntry
        title="Patient"
        field="Last Name:"
        text="AB"
        maxLength={8}
        highlighted={0}
        commands={commands}
      />
    ));
    const content = view.container.textContent;
    expect(content).toContain("Last Name:");
    expect(content).toContain("XYZ");
    expect(content).toContain("9");
    for (const command of commands) {
      expect(content).toContain(command);
    }
  });

  it("L15-SCR-125 puts the block cursor after the entered text", () => {
    const view = inSvg(() => (
      <CharacterEntry
        title="P"
        field="Name:"
        text="AB"
        maxLength={8}
        highlighted={undefined}
        commands={commands}
      />
    ));
    expect(view.getAllByTestId("entry-cursor")).toHaveLength(1);
    expect(view.queryByTestId("entry-highlight")).toBeNull();
  });

  it("L15-SCR-125 highlights a letter and a command in navy", () => {
    const letter = inSvg(() => (
      <CharacterEntry
        title="P"
        field="N:"
        text=""
        maxLength={4}
        highlighted={3}
        commands={commands}
      />
    ));
    expect(letter.getByTestId("entry-highlight")).toBeTruthy();
    cleanup();
    const command = inSvg(() => (
      <CharacterEntry
        title="P"
        field="N:"
        text=""
        maxLength={4}
        highlighted={38}
        commands={commands}
      />
    ));
    expect(command.queryByTestId("entry-highlight")).toBeNull();
    const fills = [...command.container.querySelectorAll("rect")].map((rect) =>
      rect.getAttribute("fill"),
    );
    expect(fills).toContain(MENU_COLOURS.highlight);
  });
});

describe("PasscodeEntry", () => {
  it("L15-SCR-126 shows the prompt and four digits in a box of 120 by 49 px", () => {
    const view = inSvg(() => (
      <PasscodeEntry
        title="Service"
        prompt="Enter passcode"
        digits={["1", "2", "", ""]}
        active={2}
      />
    ));
    const box = view.getByTestId("passcode-box");
    expect(box.getAttribute("width")).toBe("120");
    expect(box.getAttribute("height")).toBe("49");
    expect(view.getAllByTestId("passcode-underline")).toHaveLength(4);
    expect(view.container.textContent).toContain("Enter passcode");
    expect(view.container.textContent).toContain("12");
  });
});

describe("PasscodeEntry measures", () => {
  function entry(): ReturnType<typeof render> {
    return inSvg(() => (
      <PasscodeEntry
        title="Service"
        prompt="Enter passcode"
        digits={["0", "0", "0", "0"]}
        active={0}
      />
    ));
  }

  it("L15-SCR-126 shows the prompt in white", () => {
    const prompt = [...entry().container.querySelectorAll("text")].find(
      (element) => element.textContent === "Enter passcode",
    );
    expect(prompt?.getAttribute("fill")).toBe(MENU_COLOURS.highlightText);
  });

  it("L15-SCR-126 draws the white box without a frame", () => {
    const box = entry().getByTestId("passcode-box");
    expect(box.getAttribute("fill")).toBe(MENU_COLOURS.selectedRow);
    expect(box.getAttribute("stroke")).toBeNull();
  });

  it("L15-SCR-126 sets the bold digits at the cap height of 5.8 % of the panel width", () => {
    const digit = [...entry().container.querySelectorAll("text")].find(
      (element) => element.textContent === "0",
    );
    expect(digit?.getAttribute("font-size")).toBe(String(TEXT_STYLES.passcodeDigit.sizePx));
    const share = TEXT_STYLES.passcodeDigit.heightPx / MENU_PANEL.width;
    expect(Math.abs(share / 0.058 - 1)).toBeLessThan(0.05);
  });
});

describe("PasscodeEntry cells", () => {
  it("L15-SCR-126 draws the active digit white on a navy cell", () => {
    const view = inSvg(() => (
      <PasscodeEntry
        title="Service"
        prompt="Enter passcode"
        digits={["0", "5", "0", "0"]}
        active={1}
      />
    ));
    const cells = view.getAllByTestId("passcode-active");
    expect(cells).toHaveLength(1);
    expect(cells[0]?.getAttribute("fill")).toBe(MENU_COLOURS.highlight);
    expect(cells[0]?.getAttribute("x")).toBe("208.5");
    expect(cells[0]?.getAttribute("width")).toBe("30");
  });

  it("L15-SCR-126 shows an accepted digit as a dot and the message under the box", () => {
    const view = inSvg(() => (
      <PasscodeEntry
        title="Service"
        prompt="Enter passcode"
        digits={["0", "0", "0", "0"]}
        active={2}
        accepted={2}
        message="Incorrect--Try again"
      />
    ));
    expect(view.getAllByTestId("passcode-dot")).toHaveLength(2);
    expect(view.container.textContent).toContain("Incorrect--Try again");
  });
});

describe("ConfirmDialog", () => {
  function dialog(selected: "yes" | "no"): ReturnType<typeof render> {
    return inSvg(() => (
      <ConfirmDialog
        title="Confirm"
        lines={["Delete the record?", "This cannot be undone."]}
        yes="Yes"
        no="No"
        selected={selected}
        footer="Push Speed Dial to confirm"
      />
    ));
  }

  it("L15-SCR-127 shows the lines, both buttons and the footer", () => {
    const content = dialog("yes").container.textContent;
    expect(content).toContain("Delete the record?");
    expect(content).toContain("This cannot be undone.");
    expect(content).toContain("Push Speed Dial to confirm");
    expect(dialog("no").getAllByTestId("dialog-button")).toHaveLength(2);
  });

  it("L15-SCR-127 marks the selected button white and the other grey", () => {
    const buttons = dialog("no").getAllByTestId("dialog-button");
    expect(buttons[0]?.getAttribute("data-selected")).toBe("false");
    expect(buttons[0]?.querySelector("rect")?.getAttribute("fill")).toBe(MENU_COLOURS.buttonGrey);
    expect(buttons[1]?.getAttribute("data-selected")).toBe("true");
    expect(buttons[1]?.querySelector("rect")?.getAttribute("fill")).toBe(MENU_COLOURS.selectedRow);
  });

  it("L15-SCR-112 uses the confirmation body colour", () => {
    cleanup();
    const rects = dialog("yes").getByTestId("menu-panel").querySelectorAll("rect");
    expect(rects[1]?.getAttribute("fill")).toBe(MENU_COLOURS.confirmBody);
  });
});

describe("FullScreenPanel", () => {
  const rows = [
    { label: "A", value: "1" },
    { label: "B", value: undefined },
    { label: "C", value: "3" },
  ];

  it("L15-SCR-130 covers the whole 640 by 480 screen and shows the title and the rows", () => {
    const view = inSvg(() => <FullScreenPanel title="Archives" rows={rows} footer={undefined} />);
    const cover = view.getByTestId("full-screen-panel").querySelector("rect");
    expect(cover?.getAttribute("width")).toBe("640");
    expect(cover?.getAttribute("height")).toBe("480");
    expect(view.container.textContent).toBe("ArchivesA 1BC 3");
  });

  it("L15-SCR-130 shows the footer when there is one", () => {
    const view = inSvg(() => <FullScreenPanel title="T" rows={[]} footer="Turn power off" />);
    expect(view.container.textContent).toContain("Turn power off");
  });
});
