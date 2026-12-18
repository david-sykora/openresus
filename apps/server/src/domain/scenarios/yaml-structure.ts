import { isAlias, isMap, isPair, isScalar, isSeq } from "yaml";

import type { Document } from "yaml";

/** Problems the structure of a parsed document can have, as the `yamlCode` of the problem. */
export type StructureCode = "ALIAS_NOT_ALLOWED" | "DUPLICATE_KEY";

/** The first structure problem of a document. */
export interface StructureProblem {
  readonly code: StructureCode;
  /** The offset in the text, from 0. */
  readonly offset: number;
}

/** Finds the first key that repeats an earlier one, with one set per map, so in linear time. */
function firstInMap(items: readonly unknown[]): StructureProblem | undefined {
  const keys = new Set<unknown>();
  for (const pair of items) {
    if (!isPair(pair)) {
      continue;
    }
    const { key, value } = pair;
    const inKey = firstInNode(key);
    if (inKey !== undefined) {
      return inKey;
    }
    if (isScalar(key)) {
      if (keys.has(key.value)) {
        return { code: "DUPLICATE_KEY", offset: key.range?.[0] ?? 0 };
      }
      keys.add(key.value);
    }
    const inValue = firstInNode(value);
    if (inValue !== undefined) {
      return inValue;
    }
  }
  return undefined;
}

function firstInNode(node: unknown): StructureProblem | undefined {
  if (isAlias(node)) {
    return { code: "ALIAS_NOT_ALLOWED", offset: node.range?.[0] ?? 0 };
  }
  if (isMap(node)) {
    return firstInMap(node.items);
  }
  if (isSeq(node)) {
    for (const item of node.items) {
      const inItem = firstInNode(item);
      if (inItem !== undefined) {
        return inItem;
      }
    }
  }
  return undefined;
}

/**
 * Finds the first alias or repeated key of a document, in the order of the text. Every node is
 * visited once. The `uniqueKeys` check of the library compares a key with every earlier key of its
 * map, which takes seconds for a map with tens of thousands of keys; this check replaces it.
 *
 * The recursion is as deep as the document, so the caller bounds the nesting first.
 *
 * @param document - The parsed document; its `errors` do not matter.
 * @returns The first problem, `undefined` when there is none.
 */
export function firstStructureProblem(document: Document.Parsed): StructureProblem | undefined {
  return firstInNode(document.contents);
}
