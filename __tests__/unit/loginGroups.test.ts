import { configureStore } from '@reduxjs/toolkit';
// Load the slice first, as the app's store does (slice <-> thunks cycle).
import '../../src/store';
import { loginThunk } from '../../src/thunks/auth.thunks';
import { loginRequest } from '../../src/api';

jest.mock('../../src/api', () => ({
  ...jest.requireActual('../../src/api'),
  loginRequest: jest.fn(),
}));

// Jest runs on Node, which has Buffer.
declare const Buffer: any;

// Unsigned JWT carrying the given Cognito groups.
const jwt = (groups: string[]) => {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '');
  return `${b64({ alg: 'none' })}.${b64({ 'cognito:groups': groups })}.sig`;
};

const run = async () => {
  const store = configureStore({ reducer: (s = {}) => s });
  return store.dispatch(loginThunk({ email: ' a@b.com ', password: 'p' }) as any);
};

describe('loginThunk group gate', () => {
  it.each(['admin', 'agent', 'broker', 'organisation'])('lets %s in', async g => {
    (loginRequest as jest.Mock).mockResolvedValue({ data: { IdToken: jwt([g]) } });
    const action: any = await run();
    expect(action.type).toBe('user/login/fulfilled');
  });

  it('rejects users without an app group, like the web', async () => {
    (loginRequest as jest.Mock).mockResolvedValue({ data: { IdToken: jwt(['individual']) } });
    const action: any = await run();
    expect(action.type).toBe('user/login/rejected');
    expect(action.payload).toEqual({
      kind: 'error',
      email: 'a@b.com',
      message: 'User groups not available in the response. Please try again.',
    });
  });
});
