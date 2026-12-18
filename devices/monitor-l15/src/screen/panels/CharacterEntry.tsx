// Not wired in 1.0: the character entry (L15-SCR-125) is opened by `Options / Patient`, which is
// backlog (L15-OPT-001, docs/ideas.md). Kept with its tests for that work.
import { For, Show } from "solid-js";

import {
  CHARACTER_COMMANDS_PER_COLUMN,
  CHARACTER_DIGITS,
  CHARACTER_LETTERS,
} from "../character-set.js";
import { CHARACTER_ENTRY, PANEL } from "../panel-layout.js";
import { ScreenText } from "../ScreenText.js";
import { MENU_COLOURS } from "../theme.js";
import { MenuPanel } from "./MenuPanel.js";
import { PanelRow } from "./PanelRow.js";

import type { Component } from "solid-js";

/** Props of {@link CharacterEntry}. */
export interface CharacterEntryProps {
  readonly title: string;
  /** The field label, for example `Last Name:`. */
  readonly field: string;
  /** The text entered so far. */
  readonly text: string;
  /** Number of character slots shown as underscores. */
  readonly maxLength: number;
  /**
   * The highlighted element: 0..25 letters, 26..36 digits and hyphen, then the
   * three commands of the left column and the three of the right column.
   */
  readonly highlighted: number | undefined;
  /** The six command labels: left column top to bottom, then right column. */
  readonly commands: readonly string[];
}

interface Cell {
  readonly index: number;
  readonly glyph: string;
  readonly x: number;
  readonly width: number;
  readonly top: number;
}

function cellsOf(glyphs: string, firstIndex: number, top: number): readonly Cell[] {
  const characters = Array.from(glyphs);
  const width = CHARACTER_ENTRY.width / characters.length;
  return characters.map((glyph, index) => ({
    index: firstIndex + index,
    glyph,
    x: CHARACTER_ENTRY.x + index * width,
    width,
    top,
  }));
}

const GLYPH_CELLS: readonly Cell[] = [
  ...cellsOf(CHARACTER_LETTERS, 0, CHARACTER_ENTRY.alphabetRowTop),
  ...cellsOf(CHARACTER_DIGITS, CHARACTER_LETTERS.length, CHARACTER_ENTRY.digitRowTop),
];
const FIRST_COMMAND = CHARACTER_LETTERS.length + CHARACTER_DIGITS.length;
const FIELD_VALUE_X =
  CHARACTER_ENTRY.x + CHARACTER_ENTRY.fieldTextInset + CHARACTER_ENTRY.fieldValueOffset;
const SLOT_PITCH = CHARACTER_ENTRY.underscoreWidth + CHARACTER_ENTRY.underscoreGap;
/** A column of the panel: left edge and width. */
interface CommandColumn {
  readonly x: number;
  readonly width: number;
}

const COLUMNS: readonly CommandColumn[] = [PANEL.leftColumn, PANEL.rightColumn];

/** Props of the field line. */
interface FieldLineProps {
  readonly field: string;
  readonly text: string;
  readonly maxLength: number;
}

const FieldLine: Component<FieldLineProps> = (props) => (
  <>
    <PanelRow
      x={CHARACTER_ENTRY.x}
      y={CHARACTER_ENTRY.fieldRowTop}
      width={CHARACTER_ENTRY.width}
      height={CHARACTER_ENTRY.rowPitch}
      selected={false}
    />
    <ScreenText
      textClass="menuItem"
      x={CHARACTER_ENTRY.x + CHARACTER_ENTRY.fieldTextInset}
      y={CHARACTER_ENTRY.fieldRowTop + CHARACTER_ENTRY.fieldBaseline}
      fill={MENU_COLOURS.text}
    >
      {props.field}
    </ScreenText>
    <For each={Array.from({ length: props.maxLength }, (_, slot) => slot)}>
      {(slot) => (
        <>
          <Show when={slot === Array.from(props.text).length}>
            <rect
              x={FIELD_VALUE_X + slot * SLOT_PITCH}
              y={CHARACTER_ENTRY.fieldRowTop + CHARACTER_ENTRY.cursorTop}
              width={CHARACTER_ENTRY.cursorWidth}
              height={CHARACTER_ENTRY.cursorHeight}
              fill={MENU_COLOURS.highlight}
              data-testid="entry-cursor"
            />
          </Show>
          <rect
            x={FIELD_VALUE_X + slot * SLOT_PITCH}
            y={CHARACTER_ENTRY.fieldRowTop + CHARACTER_ENTRY.underscoreTop}
            width={CHARACTER_ENTRY.underscoreWidth}
            height={PANEL.rowLine}
            fill={MENU_COLOURS.frame}
          />
          <Show when={Array.from(props.text).at(slot)}>
            {(glyph) => (
              <ScreenText
                textClass="menuItem"
                x={FIELD_VALUE_X + slot * SLOT_PITCH + CHARACTER_ENTRY.underscoreWidth / 2}
                y={CHARACTER_ENTRY.fieldRowTop + CHARACTER_ENTRY.fieldBaseline}
                anchor="middle"
                fill={MENU_COLOURS.text}
              >
                {glyph()}
              </ScreenText>
            )}
          </Show>
        </>
      )}
    </For>
  </>
);

/** Props of the glyph rows. */
interface HighlightProps {
  readonly highlighted: number | undefined;
}

const GlyphRows: Component<HighlightProps> = (props) => (
  <For each={GLYPH_CELLS}>
    {(cell) => (
      <>
        <Show when={props.highlighted === cell.index}>
          <rect
            x={cell.x}
            y={cell.top}
            width={cell.width}
            height={CHARACTER_ENTRY.rowPitch}
            fill={MENU_COLOURS.highlight}
            data-testid="entry-highlight"
          />
        </Show>
        <ScreenText
          textClass="menuItem"
          x={cell.x + cell.width / 2}
          y={cell.top + CHARACTER_ENTRY.fieldBaseline}
          anchor="middle"
          fill={props.highlighted === cell.index ? MENU_COLOURS.highlightText : MENU_COLOURS.text}
        >
          {cell.glyph}
        </ScreenText>
      </>
    )}
  </For>
);

/** Props of the command columns. */
interface CommandCellsProps extends HighlightProps {
  readonly commands: readonly string[];
}

const CommandCells: Component<CommandCellsProps> = (props) => (
  <For each={props.commands}>
    {(label, index) => {
      const column = (): CommandColumn =>
        COLUMNS.at(Math.floor(index() / CHARACTER_COMMANDS_PER_COLUMN)) ?? PANEL.leftColumn;
      const top = (): number =>
        CHARACTER_ENTRY.commandsTop + (index() % CHARACTER_COMMANDS_PER_COLUMN) * PANEL.rowPitch;
      const active = (): boolean => props.highlighted === FIRST_COMMAND + index();
      return (
        <>
          <PanelRow
            x={column().x}
            y={top()}
            width={column().width}
            height={PANEL.rowPitch}
            selected={false}
            fill={active() ? MENU_COLOURS.highlight : undefined}
          />
          <ScreenText
            textClass="menuItem"
            x={column().x + CHARACTER_ENTRY.fieldTextInset}
            y={top() + PANEL.rowBaseline}
            fill={active() ? MENU_COLOURS.highlightText : MENU_COLOURS.text}
          >
            {label}
          </ScreenText>
        </>
      );
    }}
  </For>
);

/**
 * The character entry panel (L15-SCR-125): a field line with underscores and
 * a block cursor, a row of letters, a row of digits and two columns of three
 * commands, rows of 35 px. The highlighted element is navy with white text.
 */
export const CharacterEntry: Component<CharacterEntryProps> = (props) => (
  <MenuPanel title={props.title}>
    <FieldLine field={props.field} text={props.text} maxLength={props.maxLength} />
    <GlyphRows highlighted={props.highlighted} />
    <CommandCells highlighted={props.highlighted} commands={props.commands} />
  </MenuPanel>
);
