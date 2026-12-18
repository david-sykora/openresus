import { readFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

import { writeNotices } from "./write-notices.js";

/** Run by the server build (`apps/server/src/bundle`), which passes the file list on stdin. */
process.exitCode = writeNotices({
  args: process.argv.slice(2),
  fileList: readFileSync(process.stdin.fd, "utf8"),
  repositoryRoot: join(import.meta.dirname, "..", "..", "..", ".."),
  writeError: (line: string): void => {
    process.stderr.write(`${line}\n`);
  },
});
