import { LandingPicturesError } from "./landing-pictures-error.js";
import { compareSets, describePicture } from "./set-compare.js";

import type { PictureInfo } from "./picture-check.js";

/** What the command line needs from the outside: reading a folder and writing text. */
export interface CliPorts {
  readonly readSet: (directory: string) => Promise<readonly PictureInfo[]>;
  readonly write: (text: string) => void;
}

const USAGE = "Usage: main.ts list <folder> | main.ts compare <first folder> <second folder>\n";

/** Prints the pictures of a folder. */
async function list(directory: string, ports: CliPorts): Promise<number> {
  const set = await ports.readSet(directory);
  ports.write(`${set.map(describePicture).join("\n")}\n`);
  return 0;
}

/** Prints the differences between two folders; the exit code is 1 when there are any. */
async function compare(first: string, second: string, ports: CliPorts): Promise<number> {
  const differences = compareSets(await ports.readSet(first), await ports.readSet(second));
  ports.write(
    differences.length === 0
      ? "The two sets have the same file names and dimensions.\n"
      : `${differences.join("\n")}\n`,
  );
  return differences.length === 0 ? 0 : 1;
}

/** Runs the command the arguments name, or `undefined` when they name none. */
async function dispatch(args: readonly string[], ports: CliPorts): Promise<number | undefined> {
  const [command, first, second] = args;
  if (command === "list" && first !== undefined && args.length === 2) {
    return list(first, ports);
  }
  if (command === "compare" && first !== undefined && second !== undefined && args.length === 3) {
    return compare(first, second, ports);
  }
  return undefined;
}

/**
 * Runs the command line of the tool: `list` prints the names and sizes of a set, `compare` checks
 * that two runs agree on names and dimensions.
 *
 * @returns The exit code: 0 when the command succeeded and the sets agree, 1 otherwise.
 */
export async function runCli(args: readonly string[], ports: CliPorts): Promise<number> {
  try {
    const code = await dispatch(args, ports);
    if (code !== undefined) {
      return code;
    }
  } catch (error: unknown) {
    // A folder that cannot be read or a file that is not WebP is reported as a failed command.
    if (error instanceof LandingPicturesError || (error instanceof Error && "code" in error)) {
      ports.write(`${error.message}\n`);
      return 1;
    }
    throw error;
  }
  ports.write(USAGE);
  return 1;
}
