/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

test('renders correctly', async () => {
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });
  expect(tree?.toJSON()).toBeTruthy();
  // Let the splash timer / rehydrate settle, then tear down cleanly.
  await ReactTestRenderer.act(async () => {
    jest.runOnlyPendingTimers();
  });
  await ReactTestRenderer.act(async () => {
    tree?.unmount();
  });
});
