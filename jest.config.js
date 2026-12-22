module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/jest.setup.js'],
  fakeTimers: { enableGlobally: true },
  // Packages that ship untranspiled ESM / Flow / JSX.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-native-[a-z-]+|@react-navigation|react-redux|redux-persist|@reduxjs|immer|reselect|redux|react-native-[a-z-]+)/)',
  ],
};
