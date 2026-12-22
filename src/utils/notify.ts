import {Alert, Platform, ToastAndroid} from 'react-native';

// Lightweight stand-in for the web's toast: a toast on Android, a plain alert
// on iOS (no toast primitive there).
export const notify = (message: string, title?: string) => {
  if (Platform.OS === 'android') {
    ToastAndroid.show(title ? `${title}: ${message}` : message, ToastAndroid.LONG);
    return;
  }
  Alert.alert(title ?? message, title ? message : undefined);
};

// Readable message from an axios/backend error. Most handlers send
// `message`; the NYC/report (fourteenth-service) handlers send `msg`. Axios's
// own "Request failed with status code 400" / "Network Error" text means
// nothing to a user, so the caller's fallback is shown instead.
const AXIOS_GENERIC = /^(Request failed with status code \d+|Network Error|timeout of \d+ms exceeded)$/i;

export const errorMessage = (e: any, fallback: string): string => {
  const body = e?.response?.data;
  const fromBody = [body?.message, body?.msg].find(
    m => typeof m === 'string' && m.trim(),
  );
  if (fromBody) {
    return fromBody;
  }
  const own = typeof e?.message === 'string' ? e.message.trim() : '';
  return own && !AXIOS_GENERIC.test(own) ? own : fallback;
};
