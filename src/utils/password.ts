// Password policy — same as the web (ResetPassword / sign-up):
// /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#.])[A-Za-z\d@$!%*?&#.]{8,}$/
export const PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#.])[A-Za-z\d@$!%*?&#.]{8,}$/;

export const PASSWORD_SPECIALS = '@$!%*?&#.';

export type PasswordRule = {key: string; label: string; test: (p: string) => boolean};

// One entry per requirement, for a live checklist under the field.
export const PASSWORD_RULES: PasswordRule[] = [
  {key: 'len', label: 'At least 8 characters', test: p => p.length >= 8},
  {key: 'upper', label: 'An uppercase letter', test: p => /[A-Z]/.test(p)},
  {key: 'lower', label: 'A lowercase letter', test: p => /[a-z]/.test(p)},
  {key: 'digit', label: 'A number', test: p => /\d/.test(p)},
  {
    key: 'special',
    label: `A special character (${PASSWORD_SPECIALS})`,
    test: p => /[@$!%*?&#.]/.test(p),
  },
  {
    key: 'allowed',
    label: 'Only letters, numbers and the special characters above',
    test: p => /^[A-Za-z\d@$!%*?&#.]*$/.test(p),
  },
];

export const isStrongPassword = (p: string) => PASSWORD_REGEX.test(p);

export const PASSWORD_HINT =
  'Password must be 8 characters long, include uppercase, lowercase, number, and special character.';

// First rule a password breaks, with the web's messages (formSchema
// signupSchema); null when it's valid. Use for submit-time validation.
export const passwordError = (p: string): string | null => {
  if (p.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[a-z]/.test(p)) {
    return 'Password must contain at least one lowercase letter.';
  }
  if (!/[A-Z]/.test(p)) {
    return 'Password must contain at least one uppercase letter.';
  }
  if (!/\d/.test(p)) {
    return 'Password must contain at least one number.';
  }
  if (!/[@$!%*?&#.]/.test(p)) {
    return 'Password must contain at least one special character.';
  }
  if (!/^[A-Za-z\d@$!%*?&#.]*$/.test(p)) {
    return `Password can only use letters, numbers and ${PASSWORD_SPECIALS}`;
  }
  return null;
};
