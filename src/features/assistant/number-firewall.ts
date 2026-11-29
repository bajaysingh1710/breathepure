/**
 * The number firewall: reports every numeral (written in digits) in generated
 * text that is not among the cited facts, so a model cannot invent a figure
 * or attach a real figure to the wrong claim. Applied by ./reply-issues.ts.
 */

/** Names that contain digits without being quantities, however a model spaces them ("PM 2.5", "N-95"). */
const NAMES = /\b(?:PM[ -]?2\.5|PM[ -]?10|N[ -]?95|CO2e?|MERV[ -]?13)(?![\w.])/gi;
/** A numeral, with any thousands separators or decimal part. */
const NUMERAL = /\d+(?:[.,]\d+)*/g;

/** The numerals in a text, normalised ("1,200.50" reads as "1200.5"); names such as PM2.5 are not numerals. */
export function numbersIn(text: string): string[] {
  const numerals = text.replace(NAMES, ' ').match(NUMERAL) ?? [];
  return numerals.map((numeral) => String(Number(numeral.replace(/,/g, ''))));
}

/** The numerals in `text` that are not among `allowed`. */
export function unsupportedNumbers(text: string, allowed: ReadonlySet<string>): string[] {
  return numbersIn(text).filter((numeral) => !allowed.has(numeral));
}

/** Fact ids cited by a statement that do not exist in the brief's fact table. */
export function unknownFactIds(
  cited: readonly string[],
  facts: ReadonlyMap<string, string>,
): string[] {
  return cited.filter((id) => !facts.has(id));
}

/** Numerals in `text` that do not appear in the facts cited by `cited`. */
export function strayNumbersInClaim(
  text: string,
  cited: readonly string[],
  facts: ReadonlyMap<string, string>,
): string[] {
  const sourceText = cited.map((id) => facts.get(id) ?? '').join('\n');
  return unsupportedNumbers(text, new Set(numbersIn(sourceText)));
}
