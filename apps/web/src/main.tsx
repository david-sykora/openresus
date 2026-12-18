// Must stay the first import: Zod reads its jitless setting when a schema is created, and
// schemas are created while the imported modules are evaluated (see zod-config.ts).
import "./zod-config.js";

import { render } from "solid-js/web";

import { App } from "./App.js";

import "./styles/reset.css";
import "./styles/tokens.css";

const root = document.getElementById("root");
if (root === null) {
  throw new Error('index.html has no element with id "root"');
}

render(() => <App />, root);
