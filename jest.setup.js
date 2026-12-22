/* eslint-env jest */
// Native modules have no JS implementation under Jest: stub them.

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map();
  const api = {
    getItem: jest.fn(async k => (store.has(k) ? store.get(k) : null)),
    setItem: jest.fn(async (k, v) => void store.set(k, v)),
    removeItem: jest.fn(async k => void store.delete(k)),
    clear: jest.fn(async () => store.clear()),
    getAllKeys: jest.fn(async () => [...store.keys()]),
    multiGet: jest.fn(async ks => ks.map(k => [k, store.get(k) ?? null])),
    multiSet: jest.fn(async kv => kv.forEach(([k, v]) => store.set(k, v))),
    multiRemove: jest.fn(async ks => ks.forEach(k => store.delete(k))),
  };
  return { __esModule: true, default: api, ...api };
});

jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

jest.mock('@react-native-firebase/app', () => ({
  getApps: () => [],
  getApp: jest.fn(),
}));
jest.mock('@react-native-firebase/messaging', () => ({
  getMessaging: jest.fn(),
  setBackgroundMessageHandler: jest.fn(),
  onMessage: jest.fn(() => () => {}),
  onNotificationOpenedApp: jest.fn(() => () => {}),
  getInitialNotification: jest.fn(() => Promise.resolve(null)),
  getToken: jest.fn(() => Promise.resolve('test-token')),
  requestPermission: jest.fn(() => Promise.resolve(1)),
  onTokenRefresh: jest.fn(() => () => {}),
  AuthorizationStatus: { AUTHORIZED: 1, PROVISIONAL: 2 },
}));

jest.mock('@react-native-community/geolocation', () => ({
  getCurrentPosition: jest.fn(),
  watchPosition: jest.fn(),
  clearWatch: jest.fn(),
  requestAuthorization: jest.fn(),
  setRNConfiguration: jest.fn(),
}));

jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(),
  types: {},
  errorCodes: {},
  isErrorWithCode: () => false,
}));

jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn(),
  launchImageLibrary: jest.fn(),
}));

jest.mock('react-native-audio-recorder-player', () =>
  jest.fn().mockImplementation(() => ({
    startRecorder: jest.fn(),
    stopRecorder: jest.fn(),
    startPlayer: jest.fn(),
    stopPlayer: jest.fn(),
    addRecordBackListener: jest.fn(),
    removeRecordBackListener: jest.fn(),
    addPlayBackListener: jest.fn(),
    removePlayBackListener: jest.fn(),
  })),
);

jest.mock('react-native-blob-util', () => ({
  fs: { dirs: {}, writeFile: jest.fn(), exists: jest.fn() },
  config: jest.fn(() => ({ fetch: jest.fn() })),
  fetch: jest.fn(),
  android: { actionViewIntent: jest.fn() },
  ios: { openDocument: jest.fn(), previewDocument: jest.fn() },
}));

jest.mock('react-native-webview', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: View, WebView: View };
});

jest.mock('react-native-maps', () => {
  const { View } = require('react-native');
  const Mock = props => require('react').createElement(View, props);
  return {
    __esModule: true,
    default: Mock,
    Marker: Mock,
    Polygon: Mock,
    Circle: Mock,
    PROVIDER_GOOGLE: 'google',
  };
});

jest.mock('react-native-emoji-selector', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: View, Categories: {} };
});
