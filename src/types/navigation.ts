import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { NavigatorScreenParams } from '@react-navigation/native';
import type { NearbyProperty } from '../data/nearbyProperties';

// Bottom-tab routes (the tabs inside TabNavigator).
export type TabParamList = {
  Home: undefined;
  SearchHistory: undefined;
  AdvancedSearch: undefined;
  Messages: undefined;
  NearbySearch: undefined;
  Requests: undefined;
};

export type AppStackParamList = {
  SplashScreen: undefined;
  OnboardingScreen: undefined;
  // `unlocked` = returning from AccountLocked after a successful unlock.
  LoginScreen: { unlocked?: boolean } | undefined;
  ForgotPassword: undefined;
  AccountLocked: { email: string };
  TabNavigator: NavigatorScreenParams<TabParamList> | undefined;
  PropertyReport: { address: string; when: string; searchId?: string };
  SearchProgress: undefined;
  SearchMap: {
    items: Array<{
      id: string;
      address: string;
      when: string;
      status: string;
      searchId?: string;
      latitude?: number;
      longitude?: number;
      // NYC rows open the NYC property screen instead of the PA report.
      nyc?: NycLotParam;
    }>;
  };
  // NYC quick search results (web common/ny-search.jsx results table).
  NycSearchResults: { address: string; boro: string };
  // NYC property details + report (web AdvancedPropertyDetails).
  NycProperty: NycLotParam;
  // NYC Advanced Search (web /<role>/advanced-search).
  AdvancedSearch: undefined;
  FlaggedProperties: undefined;
  // Dashboard "View More" business list (web */dashboard/*-business).
  BusinessList: {
    kind: 'adminOrg' | 'adminBroker' | 'adminAgent' | 'orgBroker' | 'orgAgent';
    filter?: string;
  };
  NycDataUpdates: undefined;
  NearbySearch: undefined;
  NearbyMap: {
    property?: NearbyProperty;
    properties?: NearbyProperty[];
    title?: string;
  };
  Messages: undefined;
  Chat: {
    // Existing conversation (from the list / groups). Absent for a brand-new
    // 1-1 chat, where `toUserId` is provided instead and the conversation is
    // created on the first message.
    conversationId?: number;
    toUserId?: number;
    title?: string;
    isGroup?: boolean;
    groupId?: number;
  };
  NewChat: undefined;
  NewGroup: undefined;
  GroupInfo: { conversationId: number; groupId: number; title?: string };
  ContactInfo: { conversationId: number; title?: string };
  DocumentViewer: {
    url: string;
    name?: string;
    type?: string;
    fileKey?: string;
    isImage?: boolean;
  };
  WebPage: { url: string; title: string };
  Agents: undefined;
  AddAgent: { agent?: AgentFormParam } | undefined;
  EditProfile: undefined;
  ChangePassword: undefined;
  AiGovernance: undefined;
  AdvancedSettings: undefined;
  AgentDetails: { agentId: string; name?: string };
  // Header + the user's property searches (web broker-property-search).
  // kind 'organisation' = admin "View Organisation's Searches".
  BrokerDetails: {
    brokerId: string;
    name?: string;
    kind?: 'broker' | 'organisation';
  };
  OrgDetails: { orgId: string; name?: string };
  AdminBrokerDetails: { brokerId: string; name?: string };
  Search: undefined;
  Requests: undefined;
  Settings: undefined;
  Logs: undefined;
  OrgUsers: undefined;
  AdminUsers: undefined;
  AddOrgUser: {
    kind: 'broker' | 'agent' | 'organisation' | 'admin';
    user?: OrgUserParam;
  };
  // Add new screen routes here
};

// A NYC tax lot (borough / block / lot), plus what the list row already knew
// (web passes the row as router state for the lat/lng + borough fallbacks).
export type NycLotParam = {
  boro: string;
  block: string;
  lot: string;
  bbl?: string;
  address?: string;
  // Opened from a Document search (web ?fromDoc=true): overview hidden.
  fromDoc?: boolean;
  property?: Record<string, unknown>;
};

// User payload passed to the Add/Edit org-user screen (edit mode when present).
export type OrgUserParam = {
  id: string;
  name: string;
  email: string;
  teamStrength?: string | number;
  searchLimit?: string;
  brokerId?: string;
};

// Agent payload passed to the Add/Edit Agent screen (edit mode when present).
export type AgentFormParam = {
  id: string;
  name: string;
  email: string;
  searchLimit: string;
};

// Helper type for screen props
export type AppScreenProps<T extends keyof AppStackParamList> =
  NativeStackScreenProps<AppStackParamList, T>;

// Nested stack inside the Home tab
export type HomeStackParamList = {
  Dashboard: undefined;
  SearchHistory: undefined;
};

export type HomeScreenProps<T extends keyof HomeStackParamList> =
  NativeStackScreenProps<HomeStackParamList, T>;
