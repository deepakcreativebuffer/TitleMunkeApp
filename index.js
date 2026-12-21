/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';

// Firebase needs a background handler registered before the app starts.
// Notification-type pushes are shown by the OS; taps are routed in
// RootStackNavigator (services/pushRouting). Skipped when Firebase isn't
// configured on this build (e.g. Android without google-services.json).
try {
  const { getApp, getApps } = require('@react-native-firebase/app');
  if (getApps().length) {
    const {
      getMessaging,
      setBackgroundMessageHandler,
    } = require('@react-native-firebase/messaging');
    setBackgroundMessageHandler(getMessaging(getApp()), async () => {});
  }
} catch {}

AppRegistry.registerComponent(appName, () => App);
