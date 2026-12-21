import { CommonActions } from '@react-navigation/native';
import { navigationRef } from '../navigators/navigationRef';
import { store } from '../store';
import { notify } from '../utils/notify';

// Where a tapped push notification takes the user. Payloads come from the
// backend (TITLEMUNKE):
//  - chat (websocket-service sendPushNotificationToUsers): data.conversationId
//    (+ messageId / groupId), or data.broadcastListId for broadcasts
//  - snsMessage handler: data.type = search_completed |
//    (accept_)request_to_(join|leave)_(broker|organisation), data.uri
//    carevation://…/<id>
// search_completed carries the SearchHistory row id (not the search_id the
// report screen needs), so it opens the Searches tab, where it is the newest
// row.

type PushData = Record<string, string | object | undefined> | undefined;

type Target =
  | { kind: 'chat'; conversationId: number; groupId?: number }
  | { kind: 'tab'; screen: 'Messages' | 'SearchHistory' | 'Requests' };

const str = (v: unknown) => (typeof v === 'string' ? v : '');

export const targetForPush = (data: PushData): Target | null => {
  if (!data) {
    return null;
  }
  const type = str(data.type).toLowerCase();
  const uri = str(data.uri).toLowerCase();

  const conversationId = Number(str(data.conversationId));
  if (Number.isFinite(conversationId) && conversationId > 0) {
    const groupId = Number(str(data.groupId));
    return {
      kind: 'chat',
      conversationId,
      ...(groupId > 0 ? { groupId } : {}),
    };
  }
  if (data.broadcastListId) {
    return { kind: 'tab', screen: 'Messages' };
  }
  if (type === 'search_completed' || uri.includes('search-details')) {
    return { kind: 'tab', screen: 'SearchHistory' };
  }
  if (/request_to_(join|leave)_/.test(type) || uri.includes('request-to-')) {
    return { kind: 'tab', screen: 'Requests' };
  }
  return null;
};

// Screens a signed-out user sits on; we wait until they are past them.
const PRE_AUTH = new Set([
  'SplashScreen',
  'OnboardingScreen',
  'LoginScreen',
  'ForgotPassword',
  'AccountLocked',
]);

let pending: Target | null = null;

const go = (t: Target) => {
  if (t.kind === 'chat') {
    navigationRef.dispatch(
      CommonActions.navigate('Chat', {
        conversationId: t.conversationId,
        ...(t.groupId ? { groupId: t.groupId, isGroup: true } : {}),
      }),
    );
  } else {
    navigationRef.dispatch(
      CommonActions.navigate('TabNavigator', { screen: t.screen }),
    );
  }
};

// Navigate to the pending target once the navigator is mounted, the user is
// signed in and the app is past splash/login. Called after every navigation
// state change, so a push tapped on a cold start (before login finishes) is
// honoured as soon as the user lands in the app.
export const flushPendingPush = () => {
  if (!pending || !navigationRef.isReady()) {
    return;
  }
  if (!store.getState().user?.token) {
    return;
  }
  const root = navigationRef.getRootState();
  const top = root?.routes?.[root.index ?? 0]?.name;
  if (!top || PRE_AUTH.has(top)) {
    return;
  }
  const t = pending;
  pending = null;
  go(t);
};

// A notification was tapped (background or killed app).
export const handleOpenedPush = (data: PushData) => {
  const t = targetForPush(data);
  if (!t) {
    return;
  }
  pending = t;
  flushPendingPush();
};

// A push arrived while the app is open. The OS shows nothing in the
// foreground, so surface it in-app — except chat, which MessagingManager
// already shows live over the WebSocket (unread badges), and search
// completion, which SearchManager already reports.
export const handleForegroundPush = (
  data: PushData,
  title?: string,
  body?: string,
) => {
  const t = targetForPush(data);
  if (!t || t.kind === 'chat' || t.screen !== 'Requests') {
    return;
  }
  if (title || body) {
    notify(body || '', title);
  }
};
