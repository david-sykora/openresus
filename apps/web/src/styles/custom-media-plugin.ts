import type { Plugin, Result, Root } from "postcss";

/**
 * The same three queries as `tokens.css`. `breakpoints.test.tsx` checks the
 * two copies stay equal. CSS modules are compiled alone, so each file receives
 * the definitions before `postcss-custom-media` expands `@media (--split)`.
 */
export const CUSTOM_MEDIA = `@custom-media --split (min-width: 1100px);
@custom-media --wide (min-width: 1360px);
@custom-media --large (min-width: 1600px);
`;

function prependCustomMedia(root: Root, result: Result): void {
  const from = result.opts.from ?? "";
  if (!from.endsWith("tokens.css")) {
    root.prepend(CUSTOM_MEDIA);
  }
}

/** PostCSS plugin that shares the control-panel custom media with every file. */
export const injectCustomMedia: Plugin = {
  postcssPlugin: "openresus-inject-custom-media",
  Once(root, helpers): void {
    prependCustomMedia(root, helpers.result);
  },
};
