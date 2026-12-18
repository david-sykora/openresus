import postcssCustomMedia from "postcss-custom-media";

import { injectCustomMedia } from "./src/styles/custom-media-plugin.ts";

export default {
  plugins: [injectCustomMedia, postcssCustomMedia({ preserve: false })],
};
