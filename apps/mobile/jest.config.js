module.exports = {
  preset: 'jest-expo',
  // Worklets 0.10 resolves its JS implementation in Jest instead of native JSI.
  resolver: 'react-native-worklets/jest/resolver',
  // Native form/router renders can exceed five seconds on Windows CI.
  testTimeout: 30000,
  setupFilesAfterEnv: [
    'react-native-gesture-handler/jestSetup.js',
    '<rootDir>/jest.setup.ts',
  ],
  testPathIgnorePatterns: ['/node_modules/', '/dist/'],
};
