import { FALLBACK_LOCALE, catalogues, extractPlaceholders } from "@openresus/i18n";
import type {
  Catalogue,
  MessageTree,
  TranslateArguments,
  TranslationKey,
  TranslationParams,
  Translator,
} from "@openresus/i18n";

/** The argument lists of `t` for keys whose text has no placeholders. */
type PlainArguments = Extract<TranslateArguments<TranslationParams>, readonly [TranslationKey]>;

function findText(tree: MessageTree, path: readonly string[]): string | undefined {
  const [head, ...rest] = path;
  if (head === undefined) {
    return undefined;
  }
  const child = new Map(Object.entries(tree)).get(head);
  if (typeof child === "string") {
    return rest.length === 0 ? child : undefined;
  }
  return child === undefined ? undefined : findText(child, rest);
}

/**
 * Whether the text of `args[0]` can be shown without parameters. The generated
 * types know this per key, but a manifest only says `TranslationKey`, so the
 * answer is read from the source-language text.
 */
function isPlainArguments(
  args: readonly [TranslationKey],
  source: Catalogue,
): args is PlainArguments {
  const text = findText(source, args[0].split("."));
  return text !== undefined && extractPlaceholders(text).length === 0;
}

/**
 * The text of a device's `titleKey`. A key that needs parameters is a device
 * bug, so the key itself is shown to make it visible.
 *
 * @param translator - Translator of the page.
 * @param key - The manifest's translation key.
 */
export function titleText(translator: Translator, key: TranslationKey): string {
  const source = new Map(Object.entries(catalogues)).get(FALLBACK_LOCALE) ?? {};
  const args: readonly [TranslationKey] = [key];
  return isPlainArguments(args, source) ? translator.t(...args) : key;
}
