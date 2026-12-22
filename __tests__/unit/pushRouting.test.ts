import {
  handleForegroundPush,
  handleOpenedPush,
  targetForPush,
} from '../../src/services/pushRouting';
import { navigationRef } from '../../src/navigators/navigationRef';
import { notify } from '../../src/utils/notify';

jest.mock('../../src/store', () => ({
  store: { getState: jest.fn(() => ({ user: { token: 'tok' } })) },
}));
jest.mock('../../src/utils/notify', () => ({ notify: jest.fn() }));
jest.mock('../../src/navigators/navigationRef', () => ({
  navigationRef: {
    isReady: jest.fn(() => true),
    getRootState: jest.fn(() => ({ index: 0, routes: [{ name: 'TabNavigator' }] })),
    dispatch: jest.fn(),
  },
}));

const nav = navigationRef as unknown as {
  isReady: jest.Mock;
  getRootState: jest.Mock;
  dispatch: jest.Mock;
};

beforeEach(() => jest.clearAllMocks());

describe('targetForPush', () => {
  it('routes chat pushes to the conversation', () => {
    expect(targetForPush({ conversationId: '42' })).toEqual({
      kind: 'chat',
      conversationId: 42,
    });
    expect(targetForPush({ conversationId: '42', groupId: '7' })).toEqual({
      kind: 'chat',
      conversationId: 42,
      groupId: 7,
    });
  });
  it('routes broadcasts, searches and requests to their tabs', () => {
    expect(targetForPush({ broadcastListId: '1' })).toEqual({ kind: 'tab', screen: 'Messages' });
    expect(targetForPush({ type: 'search_completed' })).toEqual({ kind: 'tab', screen: 'SearchHistory' });
    expect(targetForPush({ type: 'request_to_join_broker' })).toEqual({ kind: 'tab', screen: 'Requests' });
    expect(targetForPush({ type: 'accept_request_to_leave_organisation' })).toEqual({
      kind: 'tab',
      screen: 'Requests',
    });
  });
  it('ignores unknown or empty payloads', () => {
    expect(targetForPush(undefined)).toBeNull();
    expect(targetForPush({ type: 'something_else' })).toBeNull();
    expect(targetForPush({ conversationId: 'abc' })).toBeNull();
  });
});

describe('handleOpenedPush', () => {
  it('navigates immediately when signed in and in the app', () => {
    handleOpenedPush({ conversationId: '9' });
    expect(nav.dispatch).toHaveBeenCalledTimes(1);
    expect(nav.dispatch.mock.calls[0][0].payload).toMatchObject({
      name: 'Chat',
      params: { conversationId: 9 },
    });
  });
  it('waits while on a pre-auth screen', () => {
    nav.getRootState.mockReturnValueOnce({ index: 0, routes: [{ name: 'LoginScreen' }] });
    handleOpenedPush({ type: 'search_completed' });
    expect(nav.dispatch).not.toHaveBeenCalled();
  });
});

describe('handleForegroundPush', () => {
  it('shows an in-app notice only for requests', () => {
    handleForegroundPush({ type: 'request_to_join_broker' }, 'New request', 'Join');
    expect(notify).toHaveBeenCalledWith('Join', 'New request');
    (notify as jest.Mock).mockClear();
    handleForegroundPush({ conversationId: '1' }, 't', 'b');
    handleForegroundPush({ type: 'search_completed' }, 't', 'b');
    expect(notify).not.toHaveBeenCalled();
  });
});
