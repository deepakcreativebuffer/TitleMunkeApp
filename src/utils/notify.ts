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

// Readable message from an axios/backend error (web shows response.data.message).
export const errorMessage = (e: any, fallback: string): string =>
  e?.response?.data?.message || e?.message || fallback;
