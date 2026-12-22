import { emailError, nameError, TEAM_STRENGTHS } from '../../src/utils/userForm';

describe('nameError (web newAgentSchema / baseUserSchema)', () => {
  it('accepts 4–45 letters and spaces', () => {
    expect(nameError('John Marks')).toBeNull();
    expect(nameError('  Anna  ')).toBeNull();
  });
  it('rejects short, long and non-letter names with the web messages', () => {
    expect(nameError('Jo')).toBe('Name must be at least 4 characters.');
    expect(nameError('a'.repeat(46))).toBe('Name must be at most 45 characters');
    expect(nameError('John2')).toBe('Name must contain only letters');
    expect(nameError("O'Neil")).toBe('Name must contain only letters');
  });
});

describe('emailError', () => {
  it('requires a valid email', () => {
    expect(emailError('')).toBe('Email is required');
    expect(emailError('nope')).toBe('Invalid email format');
    expect(emailError(' a@b.co ')).toBeNull();
  });
});

it('team strength options match the web TEAMS list', () => {
  expect(TEAM_STRENGTHS).toEqual(['2', '5', '10', '10+', '50+', '100+']);
});
