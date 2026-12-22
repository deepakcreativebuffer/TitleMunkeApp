import {errorMessage} from '../../src/utils/notify';

const axiosErr = (status: number, data?: unknown) => ({
  message: `Request failed with status code ${status}`,
  response: {status, data},
});

describe('errorMessage', () => {
  it('uses the backend message', () => {
    expect(errorMessage(axiosErr(400, {message: 'Plan limit reached'}), 'x')).toBe(
      'Plan limit reached',
    );
  });

  it('uses msg (NYC / report handlers)', () => {
    expect(errorMessage(axiosErr(422, {error: 1, msg: 'Validation failed'}), 'x')).toBe(
      'Validation failed',
    );
  });

  it('hides axios generic text behind the fallback', () => {
    expect(errorMessage(axiosErr(400, {}), 'Failed to load property details.')).toBe(
      'Failed to load property details.',
    );
    expect(errorMessage({message: 'Network Error'}, 'Offline?')).toBe('Offline?');
  });

  it('keeps app-thrown messages', () => {
    expect(errorMessage(new Error('Failed to generate report'), 'x')).toBe(
      'Failed to generate report',
    );
  });
});
