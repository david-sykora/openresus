import { Match, Switch } from "solid-js";

import { InlineAlert } from "../../ui/InlineAlert.js";
import { ImportErrors } from "./ImportErrors.js";

import type { ImportProblem } from "./import-problem.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link ImportProblemView}. */
export interface ImportProblemViewProps {
  readonly problem: ImportProblem;
  /** The button "Choose another file" of the error block of an invalid file. */
  readonly action: JSX.Element;
}

/**
 * What an upload that came to nothing says (SI-65, SI-66): the alert block with the problems of an
 * invalid file and its button, or one alert line for a refusal or a file that cannot be read.
 */
export const ImportProblemView: Component<ImportProblemViewProps> = (props) => {
  return (
    <Switch>
      <Match when={props.problem.kind === "invalid" ? props.problem : undefined}>
        {(invalid) => <ImportErrors problem={invalid()} action={props.action} />}
      </Match>
      <Match when={props.problem.kind === "refused" ? props.problem : undefined}>
        {(refused) => <InlineAlert tone="error" text={refused().text} />}
      </Match>
    </Switch>
  );
};
