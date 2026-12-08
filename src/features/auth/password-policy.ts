// ============================================================
// Password rules, checked before sending: the server stays the
// judge, this only spares a round trip and says the rule upfront
// (UAT-001: « 8 caractères minimum » was shown, the server then
// refused a password without a digit).
//
// - The account rule (`App\Support\Auth\PasswordPolicy`: invitation,
//   reset, change): 8 characters, a letter and a digit.
// - The sign-ups of a courier and of a Lanabaga (`Password::min(8)
//   ->numbers()->mixedCase()`): 8 characters, an upper-case letter,
//   a lower-case letter and a digit.
//
// Letters and digits are Unicode ones, as Laravel counts them.
// ============================================================

import { errorsTranslator } from "@/lib/i18n/runtime";

export const PASSWORD_MIN_LENGTH = 8;

export interface PasswordRuleOptions {
  /** The sign-up rule: an upper-case and a lower-case letter, not just a letter. */
  mixedCase?: boolean;
}

/** The rule, said once, as a hint under the field (`errors.password.*`, in the language of the page). */
export function passwordHint(options: PasswordRuleOptions = {}, locale?: string): string {
  const t = errorsTranslator(locale);
  return options.mixedCase ? t("password.hintMixedCase", { min: PASSWORD_MIN_LENGTH }) : t("password.hint", { min: PASSWORD_MIN_LENGTH });
}

export interface PasswordCriterion {
  key: "length" | "letter" | "upper" | "lower" | "digit";
  label: string;
  met: boolean;
}

/** Each condition of the rule and whether the password meets it, in the order they are said. */
export function passwordCriteria(password: string, options: PasswordRuleOptions = {}, locale?: string): PasswordCriterion[] {
  const t = errorsTranslator(locale);
  const length: PasswordCriterion = { key: "length", label: t("password.criteria.length", { min: PASSWORD_MIN_LENGTH }), met: [...password].length >= PASSWORD_MIN_LENGTH };
  const digit: PasswordCriterion = { key: "digit", label: t("password.criteria.digit"), met: /\p{N}/u.test(password) };
  if (options.mixedCase) {
    return [
      length,
      { key: "upper", label: t("password.criteria.upper"), met: /\p{Lu}/u.test(password) },
      { key: "lower", label: t("password.criteria.lower"), met: /\p{Ll}/u.test(password) },
      digit,
    ];
  }
  return [length, { key: "letter", label: t("password.criteria.letter"), met: /\p{L}/u.test(password) }, digit];
}

/** The first condition the password misses, in the server's words; null when it meets the rule. */
export function passwordPolicyError(password: string, options: PasswordRuleOptions = {}, locale?: string): string | null {
  const missed = passwordCriteria(password, options, locale).find((criterion) => !criterion.met);
  if (!missed) return null;
  const t = errorsTranslator(locale);
  return t(`password.error.${missed.key}`, { min: PASSWORD_MIN_LENGTH });
}
