import { Show } from "solid-js";

import { TwelveLeadPrompt } from "./panels/TwelveLeadPrompt.js";
import { useScreen } from "./screen-context.js";
import { UNSET_VALUE_TEXT, fadingPrompt, openPrompt } from "./twelve-lead-prompt.js";

import type { PromptView } from "./twelve-lead-prompt.js";
import type { Component } from "solid-js";

/** Props of {@link PromptPanel}. */
interface PromptPanelProps {
  readonly view: PromptView;
}

/** The text of the value cell: `---` until the dial was turned, then the age or the sex. */
function useValueText(view: () => PromptView): () => string {
  const screen = useScreen();
  return () => {
    const { prompt, age, sex } = view();
    if (prompt === "age") {
      return age === undefined ? UNSET_VALUE_TEXT : String(age);
    }
    return sex === undefined
      ? UNSET_VALUE_TEXT
      : screen.i18n.t(
          sex === "female"
            ? "device.monitorL15.menu.twelveLeadPrompt.value.female"
            : "device.monitorL15.menu.twelveLeadPrompt.value.male",
        );
  };
}

/** One prompt, SC-150 or SC-151, with the opacity of its fade. */
const PromptPanel: Component<PromptPanelProps> = (props) => {
  const screen = useScreen();
  const value = useValueText(() => props.view);
  const age = (): boolean => props.view.prompt === "age";
  return (
    <TwelveLeadPrompt
      title={screen.i18n.t(
        age()
          ? "device.monitorL15.menu.twelveLeadAge.title"
          : "device.monitorL15.menu.twelveLeadSex.title",
      )}
      line={screen.i18n.t(
        age()
          ? "device.monitorL15.menu.twelveLeadAge.line"
          : "device.monitorL15.menu.twelveLeadSex.line",
      )}
      value={value()}
      footer={screen.i18n.t("device.monitorL15.menu.twelveLeadPrompt.footer")}
      opacity={props.view.opacity}
    />
  );
};

/**
 * The 12-lead age and sex prompts (SC-150, SC-151, L15-L12-003, UI14): the open prompt, and under
 * it the prompt that fades out (age to sex, or a prompt that closed). It draws nothing while no
 * prompt shows or fades, and no fading prompt under another menu.
 */
export const TwelveLeadPromptLayer: Component = () => {
  const screen = useScreen();
  const openId = (): string | undefined => screen.snapshot().context.menu?.id;
  const fading = (): PromptView | undefined =>
    fadingPrompt(screen.snapshot().context.twelveLead, openId(), screen.nowMs());
  const open = (): PromptView | undefined =>
    openPrompt(screen.snapshot().context.twelveLead, openId(), screen.nowMs());
  return (
    <>
      <Show when={fading()}>{(view) => <PromptPanel view={view()} />}</Show>
      <Show when={open()}>{(view) => <PromptPanel view={view()} />}</Show>
    </>
  );
};
