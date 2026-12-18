/** A group of messages; a plural message is a group whose keys are plural categories. */
export interface MessageTree {
  readonly [key: string]: string | MessageTree;
}

/** The messages of one locale: namespaces (file names) as the first levels of the tree. */
export type Catalogue = MessageTree;

/** The catalogues of all available locales, by locale tag (`en`, `cs`, ...). */
export type Catalogues = Readonly<Record<string, Catalogue>>;

/** A message: one text, or one text per plural category (`other` is always present). */
export type Message = string | ReadonlyMap<string, string>;
