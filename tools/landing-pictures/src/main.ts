import process from "node:process";

import { runCli } from "./cli.js";
import { readSet } from "./read-set.js";

process.exitCode = await runCli(process.argv.slice(2), {
  readSet,
  write: (text) => {
    process.stdout.write(text);
  },
});
