import { useEffect, useRef } from 'react';
import type { FirebaseMessagingTypes } from '@react-native-firebase/messaging';

type Message = FirebaseMessagingTypes.RemoteMessage;

type Props = {
  onForegroundMessage?: (message: Message) => void;
  // Tapped while the app was in the background, or launched it from killed.
  onNotificationOpened?: (message: Message) => void;
};

// Messaging instance + modular API, or null when Firebase isn't configured on
// this build (e.g. Android without google-services.json): push is then simply
// off instead of crashing the app.
const getMessagingApi = () => {
  try {
    const { getApp, getApps } = require('@react-native-firebase/app');
    if (!getApps().length) {
      return null;
    }
    const m = require('@react-native-firebase/messaging');
    return { m, messaging: m.getMessaging(getApp()) };
  } catch {
    return null;
  }
};

export const useFCMListener = ({
  onForegroundMessage,
  onNotificationOpened,
}: Props = {}) => {
  // Latest callbacks without re-subscribing (and without re-reading the
  // initial notification) on every render.
  const fg = useRef(onForegroundMessage);
  const opened = useRef(onNotificationOpened);
  fg.current = onForegroundMessage;
  opened.current = onNotificationOpened;

  useEffect(() => {
    const api = getMessagingApi();
    if (!api) {
      return;
    }
    const { m, messaging } = api;
    const unsubForeground = m.onMessage(messaging, (msg: Message) =>
      fg.current?.(msg),
    );
    const unsubOpened = m.onNotificationOpenedApp(messaging, (msg: Message) =>
      opened.current?.(msg),
    );
    m.getInitialNotification(messaging)
      .then((msg: Message | null) => msg && opened.current?.(msg))
      .catch(() => {});
    return () => {
      unsubForeground();
      unsubOpened();
    };
  }, []);
};
