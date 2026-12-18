import { For } from "solid-js";

import { classNames } from "../ui/class-names.js";
import styles from "./FeatureList.module.css";

import type { Component } from "solid-js";

/** Props of {@link FeatureList}. */
export interface FeatureListProps {
  readonly items: readonly string[];
  /** Short items (a word or two) share two columns, the last one across both. */
  readonly short?: boolean;
  /** Extra class of the owner, for its place in the layout of a step. */
  readonly class?: string | undefined;
}

/** A list of short features with plain bullets (LL-21, LL-23). */
export const FeatureList: Component<FeatureListProps> = (props) => {
  return (
    <ul
      class={classNames([
        styles["features"],
        props.short === true ? styles["short"] : undefined,
        props.class,
      ])}
    >
      <For each={props.items}>{(item) => <li class={styles["feature"]}>{item}</li>}</For>
    </ul>
  );
};
