import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { AppNavigator } from './AppNavigator';
import { navigationRef } from './navigationRef';
import { DrawerProvider } from '../context/DrawerContext';
import { SearchManager } from '../components/SearchManager';
import { MessagingManager } from '../components/MessagingManager';
import { LiveActivityManager } from '../components/LiveActivityManager';
import { NycReportManager } from '../components/NycReportManager';
import { AIChatBot } from '../components/AIChatBot';
import { AuthGate } from '../components/AuthGate';
import TabLevelSearchIndicator from '../components/TabLevelSearchIndicator';
import { useFCMListener } from '../hooks/useFCMListener';
import {
  flushPendingPush,
  handleForegroundPush,
  handleOpenedPush,
} from '../services/pushRouting';

export const RootStackNavigator = () => {
  // Tapped notifications deep-link into the app (chat, Searches, Requests);
  // a tap that launched the app waits until login lands (flushPendingPush on
  // every navigation state change).
  useFCMListener({
    onForegroundMessage: message =>
      handleForegroundPush(
        message?.data,
        message?.notification?.title,
        message?.notification?.body,
      ),
    onNotificationOpened: message => handleOpenedPush(message?.data),
  });
  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={flushPendingPush}
      onStateChange={flushPendingPush}
    >
      <DrawerProvider>
        <AppNavigator />
      </DrawerProvider>
      <SearchManager />
      <MessagingManager />
      <LiveActivityManager />
      <NycReportManager />
      <TabLevelSearchIndicator />
      <AIChatBot />
      <AuthGate />
    </NavigationContainer>
  );
};
