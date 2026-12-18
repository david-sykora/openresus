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

function isTree(value: unknown): value is MessageTree {
  return typeof value === "object" && value !== null;
}

function findText(tree: MessageTree, path: readonly string[]): string | undefined {
  const [head, ...rest] = path;
  if (head === undefined || !Object.hasOwn(tree, head)) {
    return undefined;
  }
  const child: unknown = Reflect.get(tree, head);
  if (typeof child === "string") {
    return rest.length === 0 ? child : undefined;
  }
  return isTree(child) ? findText(child, rest) : undefined;
}

/** Whether the text of `args[0]` can be shown without parameters, read from the source-language text. */
function isPlainArguments(
  args: readonly [TranslationKey],
  source: Catalogue,
): args is PlainArguments {
  const text = findText(source, args[0].split("."));
  return text !== undefined && extractPlaceholders(text).length === 0;
}

/**
 * The text of a key chosen at run time (a menu row, a control name). A key whose
 * text needs parameters is a bug of the caller, so the key itself is shown to
 * make it visible.
 *
 * @param translator - Translator of the session language.
 * @param key - A translation key.
 * @returns The translated text.
 */
export function plainText(translator: Translator, key: TranslationKey): string {
  const source = new Map(Object.entries(catalogues)).get(FALLBACK_LOCALE) ?? {};
  const args: readonly [TranslationKey] = [key];
  return isPlainArguments(args, source) ? translator.t(...args) : key;
}
