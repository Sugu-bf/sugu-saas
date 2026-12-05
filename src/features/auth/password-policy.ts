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

export const PASSWORD_MIN_LENGTH = 8;

export interface PasswordRuleOptions {
  /** The sign-up rule: an upper-case and a lower-case letter, not just a letter. */
  mixedCase?: boolean;
}

/** The rule, said once, as a hint under the field. */
export const PASSWORD_HINT = "Au moins 8 caractères, dont une lettre et un chiffre.";
export const MIXED_CASE_PASSWORD_HINT = "Au moins 8 caractères, dont une majuscule, une minuscule et un chiffre.";

export function passwordHint(options: PasswordRuleOptions = {}): string {
  return options.mixedCase ? MIXED_CASE_PASSWORD_HINT : PASSWORD_HINT;
}

export interface PasswordCriterion {
  key: "length" | "letter" | "upper" | "lower" | "digit";
  label: string;
  met: boolean;
}

/** Each condition of the rule and whether the password meets it, in the order they are said. */
export function passwordCriteria(password: string, options: PasswordRuleOptions = {}): PasswordCriterion[] {
  const length: PasswordCriterion = { key: "length", label: `Au moins ${PASSWORD_MIN_LENGTH} caractères`, met: [...password].length >= PASSWORD_MIN_LENGTH };
  const digit: PasswordCriterion = { key: "digit", label: "Un chiffre", met: /\p{N}/u.test(password) };
  if (options.mixedCase) {
    return [
      length,
      { key: "upper", label: "Une lettre majuscule", met: /\p{Lu}/u.test(password) },
      { key: "lower", label: "Une lettre minuscule", met: /\p{Ll}/u.test(password) },
      digit,
    ];
  }
  return [length, { key: "letter", label: "Une lettre", met: /\p{L}/u.test(password) }, digit];
}

const ERROR: Record<PasswordCriterion["key"], string> = {
  length: `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`,
  letter: "Le mot de passe doit contenir au moins une lettre.",
  upper: "Le mot de passe doit contenir au moins une lettre majuscule.",
  lower: "Le mot de passe doit contenir au moins une lettre minuscule.",
  digit: "Le mot de passe doit contenir au moins un chiffre.",
};

/** The first condition the password misses, in the server's words; null when it meets the rule. */
export function passwordPolicyError(password: string, options: PasswordRuleOptions = {}): string | null {
  const missed = passwordCriteria(password, options).find((criterion) => !criterion.met);
  return missed ? ERROR[missed.key] : null;
}
