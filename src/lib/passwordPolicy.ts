export const DEFAULT_PASSWORD = 'Cmds2027';

export interface PasswordRuleResult {
  id: string;
  label: string;
  passed: boolean;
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
    {
      id: 'notDefault',
      label: `Distinta a la clave predeterminada (${DEFAULT_PASSWORD})`,
      passed: password.trim().toLowerCase() !== DEFAULT_PASSWORD.toLowerCase(),
    },
  ];

  const failed = rules.find((r) => !r.passed);
  return {
    valid: !failed,
    rules,
    firstError: failed ? `La contraseña debe cumplir: ${failed.label}.` : null,
  };
}
