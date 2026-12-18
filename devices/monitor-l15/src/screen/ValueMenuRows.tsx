import { Show, createMemo } from "solid-js";

import { sourceOfChannel } from "../menus/index.js";
import { valueMenuModel } from "./menu-rows.js";
import { DropDown } from "./panels/DropDown.js";
import { LabelValueList } from "./panels/LabelValueList.js";
import { useScreen } from "./screen-context.js";

import type { DefinedMenu } from "../menus/index.js";
import type { Component } from "solid-js";

/** Props of {@link ValueMenuRows}. */
interface ValueMenuRowsProps {
  readonly menu: DefinedMenu;
}

/**
 * The rows of an area menu (SC-072, SC-074, SC-075, SC-078, SC-079): a label / value list
 * (L15-SCR-122) with a value bar (L15-SCR-124) for the volume rows and, while a choice row is open,
 * the drop-down over its value column (L15-SCR-123). The model is worked out by `valueMenuModel`;
 * this component only draws it.
 */
export const ValueMenuRows: Component<ValueMenuRowsProps> = (props) => {
  const screen = useScreen();
  const model = createMemo(() => {
    const { context } = screen.snapshot();
    const { channel } = props.menu;
    return valueMenuModel(props.menu, {
      i18n: screen.i18n,
      co2Unit: context.setup.monitoring.co2Units,
      channelSource: channel === undefined ? undefined : sourceOfChannel(context.settings, channel),
    });
  });
  return (
    <>
      <LabelValueList rows={model().rows} selected={model().selected} editable={model().editing} />
      <Show when={model().dropDown}>
        {(dropDown) => (
          <DropDown
            entries={dropDown().entries}
            highlighted={dropDown().highlighted}
            offset={dropDown().offset}
            top={dropDown().top}
          />
        )}
      </Show>
    </>
  );
};
