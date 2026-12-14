export const LEGACY_DEFAULT_PASSWORD = 'Cmds2027';

export interface PasswordRuleResult {
  id: string;
  label: string;
  passed: boolean;
}

export function generateRandomInitialPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const specials = '@#$%!*&_?';
  const all = upper + lower + digits + specials;

  const pick = (chars: string) => chars[Math.floor(Math.random() * chars.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(specials)];
  for (let i = chars.length; i < length; i++) {
    chars.push(pick(all));
  }
  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function evaluatePasswordStrength(password: string): {
  valid: boolean;
  rules: PasswordRuleResult[];
  firstError: string | null;
} {
  const rules: PasswordRuleResult[] = [
    {
      id: 'length',
      label: 'Al menos 8 caracteres',
      passed: password.length >= 8,
    },
    {
      id: 'upper',
      label: 'Al menos una letra mayúscula (A-Z)',
      passed: /[A-Z]/.test(password),
    },
    {
      id: 'lower',
      label: 'Al menos una letra minúscula (a-z)',
      passed: /[a-z]/.test(password),
    },
    {
      id: 'number',
      label: 'Al menos un número (0-9)',
      passed: /[0-9]/.test(password),
    },
    {
      id: 'special',
      label: 'Al menos un carácter especial (!@#$%^&*._-)',
      passed: /[^A-Za-z0-9]/.test(password),
    },
  ];

  const failed = rules.find((r) => !r.passed);
  return {
    valid: !failed,
    rules,
    firstError: failed ? `La contraseña debe cumplir: ${failed.label}.` : null,
  };
}
