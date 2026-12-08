import { describe, expect, it } from "vitest";
import { passwordCriteria, passwordHint, passwordPolicyError } from "../password-policy";

// `App\Support\Auth\PasswordPolicy` (../sugu): 8 characters, a letter and a digit.
describe("account password rule (UAT-001)", () => {
  it.each([
    ["court1", "Le mot de passe doit contenir au moins 8 caractères."],
    ["abcdefgh", "Le mot de passe doit contenir au moins un chiffre."],
    ["12345678", "Le mot de passe doit contenir au moins une lettre."],
  ])("refuses %s in the server's words", (password, message) => {
    expect(passwordPolicyError(password)).toBe(message);
  });

  it.each(["motdepasse1", "Élève2026", "abcdefg1"])("accepts %s", (password) => {
    expect(passwordPolicyError(password)).toBeNull();
  });

  it("says the whole rule", () => {
    expect(passwordHint()).toBe("Au moins 8 caractères, dont une lettre et un chiffre.");
    expect(passwordHint({}, "en")).toBe("At least 8 characters, including a letter and a number.");
  });
});

// Courier and Lanabaga sign-ups: `Password::min(8)->numbers()->mixedCase()`.
describe("sign-up password rule", () => {
  it("asks for an upper-case and a lower-case letter", () => {
    expect(passwordPolicyError("motdepasse1", { mixedCase: true })).toBe("Le mot de passe doit contenir au moins une lettre majuscule.");
    expect(passwordPolicyError("MOTDEPASSE1", { mixedCase: true })).toBe("Le mot de passe doit contenir au moins une lettre minuscule.");
    expect(passwordPolicyError("Motdepasse1", { mixedCase: true })).toBeNull();
    expect(passwordHint({ mixedCase: true })).toBe("Au moins 8 caractères, dont une majuscule, une minuscule et un chiffre.");
  });

  it("lists each criterion with whether it is met", () => {
    expect(passwordCriteria("Motdepasse", { mixedCase: true }).map(({ key, met }) => [key, met])).toEqual([
      ["length", true],
      ["upper", true],
      ["lower", true],
      ["digit", false],
    ]);
  });
});
