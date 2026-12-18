/** Raised for invalid usage or a configuration the command cannot work with (exit code 2). */
export class I18nCodegenError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "I18nCodegenError";
  }
}
