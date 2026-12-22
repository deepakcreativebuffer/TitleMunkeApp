import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Modal,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
  Linking,
  Image,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appColors, typography, scaleWidth } from '../global';
import { useAppDispatch, useAppSelector } from '../store';
import {
  isAuthenticatedSelector,
  userProfileSelector,
  userRoleSelector,
  currentSearchSelector,
  regionSelector,
  setRegion,
  Region,
} from '../slices';
import { askChatbot } from '../api/chat.api';
import { needsSigning, resolveFileUrl } from '../api/files.api';
import { getChatIdentity, getMyRoleDetails } from '../services/roleDetails';
import { isAdminRole } from '../utils';
import { navigationRef } from '../navigators/navigationRef';

const icChatBot = require('../assets/images/ic-chatbot.png');

// Pre-auth / onboarding screens where the chat button must never appear.
const HIDDEN_ROUTES = [
  'SplashScreen',
  'OnboardingScreen',
  'LoginScreen',
  'ForgotPassword',
  'AccountLocked',
  'SearchMap',
  'NearbyMap',
  'Messages',
  'Chat',
  'NewChat',
  'NewGroup',
  'GroupInfo',
  'ContactInfo',
  'DocumentViewer',
];

// Extra lift for the launcher on screens with their own sticky footer (e.g.
// the property report's "Download ZIP" bar), so it never covers that button.
let fabLift = 0;
const liftListeners = new Set<() => void>();
const subscribeLift = (cb: () => void) => {
  liftListeners.add(cb);
  return () => {
    liftListeners.delete(cb);
  };
};
const getLift = () => fabLift;
export const useChatFabLift = (px: number) => {
  useEffect(() => {
    fabLift = px;
    liftListeners.forEach(l => l());
    return () => {
      fabLift = 0;
      liftListeners.forEach(l => l());
    };
  }, [px]);
};

// Active TOP-LEVEL route name ('TabNavigator', 'NearbySearch', 'LoginScreen'…).
// The floating tab bar only exists inside 'TabNavigator'.
const getTopRoute = (): string | undefined => {
  if (!navigationRef.isReady()) {
    return undefined;
  }
  const state = navigationRef.getRootState();
  return state?.routes?.[state.index]?.name;
};

interface ChatMessage {
  from: 'bot' | 'user';
  text: string;
  source?: string;
}

const GREETING: ChatMessage = {
  from: 'bot',
  text: "Hi 👋 I'm your AI Property Assistant! Type an address, PIN, or question below to begin your search.",
};

const REGION_LABEL: Record<Region, string> = {
  pa: 'Pennsylvania',
  ny: 'New York',
};

// ---- Answer formatting (web renderFormattedText) ----
// **bold**, [label](url), bare http(s)/www links. URL-ish labels and bare
// links render as "Source URL ↗"; "Proof URL:" / "Source URL:" prefixes are
// stripped.
const LINK_RE =
  /(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))|(https?:\/\/[^\s<]+[^<.,:;"')\]\s])|(www\.[^\s<]+[^<.,:;"')\]\s])/gi;

// Source files often live in the private report bucket: sign S3 links first
// (raw ones return 403), open anything else as-is.
const openLink = async (url: string) => {
  try {
    const target = needsSigning(url) ? await resolveFileUrl(url) : url;
    await Linking.openURL(target);
  } catch {
    Alert.alert('Unable to open', 'This source link could not be opened.');
  }
};

const renderBold = (str: string, key: string, style: any) => {
  if (!str.includes('**')) {
    return str;
  }
  return str.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length >= 4 ? (
      <Text key={`${key}-b${i}`} style={style}>
        {part.slice(2, -2)}
      </Text>
    ) : (
      part
    ),
  );
};

const FormattedText = ({ text, isUser }: { text: string; isUser: boolean }) => {
  const clean = (text || '').replace(/(?:Proof|Source)\s*URL\s*:\s*/gi, '');
  const linkStyle = isUser ? styles.linkUser : styles.linkBot;
  const parts: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  LINK_RE.lastIndex = 0;
  while ((m = LINK_RE.exec(clean)) !== null) {
    if (m.index > last) {
      parts.push(
        renderBold(clean.slice(last, m.index), `t${last}`, styles.bold),
      );
    }
    let url = '';
    let label = 'Source URL ↗';
    if (m[1]) {
      url = m[3];
      const raw = m[2] ?? '';
      const lower = raw.toLowerCase();
      const urlLabel =
        !raw ||
        /^(https?:\/\/|www\.)/i.test(raw) ||
        lower.includes('proof url') ||
        lower.includes('source url');
      if (!urlLabel) {
        label = raw.replace(/\*\*/g, '');
      }
    } else if (m[4]) {
      url = m[4];
    } else if (m[5]) {
      url = `https://${m[5]}`;
    }
    parts.push(
      <Text key={`l${m.index}`} style={linkStyle} onPress={() => openLink(url)}>
        {label}
      </Text>,
    );
    last = LINK_RE.lastIndex;
  }
  if (last < clean.length) {
    parts.push(renderBold(clean.slice(last), `t${last}`, styles.bold));
  }
  return <Text style={isUser ? styles.textUser : styles.textBot}>{parts}</Text>;
};

// Floating "Munke Assist" chatbot, mirroring the web widget. Mounted once at the
// app root; only shows when the user is authenticated.
export const AIChatBot = () => {
  const insets = useSafeAreaInsets();
  const isAuthenticated = useAppSelector(isAuthenticatedSelector);
  const profile = useAppSelector(userProfileSelector);
  const userType = useAppSelector(userRoleSelector);
  const search = useAppSelector(currentSearchSelector);
  // The in-progress bar is only on screen while a search is actively running —
  // match that exactly so the chat button doesn't float when no bar is shown.
  const searchBarVisible = !!search.searchId && search.status === 'IN_PROGRESS';
  const userId = profile?.sub ?? '';
  const dispatch = useAppDispatch();
  const region = useAppSelector(regionSelector);

  // Track the active top-level route so we can hide on certain screens and know
  // whether the floating tab bar is on screen.
  const [topRoute, setTopRoute] = useState<string | undefined>(getTopRoute);
  useEffect(() => {
    const update = () => setTopRoute(getTopRoute());
    update();
    const unsub = navigationRef.addListener('state', update);
    return unsub;
  }, []);

  // Bottom offset: above the in-progress search bar if a search is running;
  // else above the floating tab bar on tab screens; else near the bottom edge
  // (stack screens like Nearby Search have no tab bar).
  const hasTabBar = topRoute === 'TabNavigator';
  // Use the same base the tab bar uses (max(insets, 12)) so the gap above the
  // tab bar / search bar is identical on every device (Pro vs non-Pro).
  const tabBase = Math.max(insets.bottom, scaleWidth(12));
  // Lift above the in-progress bar when it's showing; the bar sits at
  // tabBase + 74 on tab screens / insets + 14 on stack screens, and is ~60 tall.
  const fabBottom = searchBarVisible
    ? hasTabBar
      ? tabBase + scaleWidth(138)
      : insets.bottom + scaleWidth(78)
    : hasTabBar
    ? tabBase + scaleWidth(74)
    : insets.bottom + scaleWidth(24);

  const lift = useSyncExternalStore(subscribeLift, getLift);

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const [pending, setPending] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  // A different user must never see the previous user's conversation; warm
  // up their DB id (web user context) so the first question carries it.
  useEffect(() => {
    setMessages([GREETING]);
    setInput('');
    setPending(false);
    if (userId) {
      getMyRoleDetails();
    }
  }, [userId]);

  // PA ⇄ NY: same persisted region the rest of the app will use (web
  // `search_region_is_ny`). Tell the user which dataset answers from now on.
  const switchRegion = useCallback(
    (next: Region) => {
      if (next === region || pending) {
        return;
      }
      dispatch(setRegion(next));
      setMessages(prev => [
        ...prev,
        {
          from: 'bot',
          text: `Switched to ${REGION_LABEL[next]}. I'll answer using ${
            next === 'ny' ? 'New York City' : 'Pennsylvania'
          } property records.`,
        },
      ]);
    },
    [region, pending, dispatch],
  );

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() =>
        scrollRef.current?.scrollToEnd({ animated: true }),
      );
    }
  }, [messages, open]);

  const handleSend = useCallback(async () => {
    const question = input.trim();
    if (!question || pending) {
      return;
    }
    setMessages(prev => [...prev, { from: 'user', text: question }]);
    setInput('');
    setPending(true);
    try {
      // userType + DB id (`user_db_id || id`), else the Cognito sub.
      const who = await getChatIdentity();
      const data = await askChatbot({ region, question, ...who });
      setMessages(prev => [
        ...prev,
        {
          from: 'bot',
          text:
            data?.answer ||
            "Sorry, I couldn't get a response right now. Please try again.",
          source: data?.source_file_url,
        },
      ]);
    } catch {
      setMessages(prev => [
        ...prev,
        {
          from: 'bot',
          text: '⚠️ There was a problem reaching the server. Please try again later.',
        },
      ]);
    } finally {
      setPending(false);
    }
  }, [input, pending, region]);

  // Hidden for admins, like the web Layout (`userType !== 'admin'`).
  if (
    !isAuthenticated ||
    isAdminRole(userType) ||
    (topRoute && HIDDEN_ROUTES.includes(topRoute))
  ) {
    return null;
  }

  return (
    <>
      {/* Floating launcher button */}
      <TouchableOpacity
        activeOpacity={0.9}
        style={[styles.fab, { bottom: fabBottom + lift }]}
        onPress={() => setOpen(true)}
      >
        <Image source={icChatBot} style={styles.fabIcon} />
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setOpen(false)}>
          <View style={styles.backdrop} />
        </TouchableWithoutFeedback>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.kav}
          pointerEvents="box-none"
        >
          <View
            style={[
              styles.panel,
              { marginBottom: insets.bottom + scaleWidth(16) },
            ]}
          >
            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.headerTitle}>Munke Assist</Text>
              {/* PA / NY data source (same switch as the web's region) */}
              <View style={styles.regionToggle}>
                {(['pa', 'ny'] as Region[]).map(r => {
                  const on = region === r;
                  return (
                    <TouchableOpacity
                      key={r}
                      activeOpacity={0.85}
                      disabled={pending}
                      onPress={() => switchRegion(r)}
                      style={[styles.regionChip, on && styles.regionChipOn]}
                    >
                      <Text
                        style={[styles.regionText, on && styles.regionTextOn]}
                      >
                        {r.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TouchableOpacity
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                onPress={() => setOpen(false)}
              >
                <Text style={styles.headerClose}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Messages */}
            <ScrollView
              ref={scrollRef}
              style={styles.messages}
              contentContainerStyle={styles.messagesContent}
              keyboardShouldPersistTaps="handled"
            >
              {messages.map((m, i) => (
                <View
                  key={i}
                  style={[
                    styles.row,
                    m.from === 'user' ? styles.rowRight : styles.rowLeft,
                  ]}
                >
                  <View
                    style={[
                      styles.bubble,
                      m.from === 'user' ? styles.bubbleUser : styles.bubbleBot,
                    ]}
                  >
                    <FormattedText text={m.text} isUser={m.from === 'user'} />
                    {m.from === 'bot' && m.source ? (
                      <View style={styles.sourceRow}>
                        <Text
                          style={styles.sourceLink}
                          onPress={() => openLink(m.source!)}
                        >
                          Source URL ↗
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              ))}
              {pending ? (
                <View style={[styles.row, styles.rowLeft]}>
                  <View style={[styles.bubble, styles.bubbleBot]}>
                    <ActivityIndicator color={appColors.maroon} size="small" />
                  </View>
                </View>
              ) : null}
            </ScrollView>

            {/* Input */}
            <View style={styles.inputBar}>
              <TextInput
                style={styles.input}
                value={input}
                onChangeText={setInput}
                placeholder={`Ask about ${REGION_LABEL[region]} properties…`}
                placeholderTextColor={appColors.gray}
                returnKeyType="send"
                onSubmitEditing={handleSend}
                editable={!pending}
              />
              <TouchableOpacity
                activeOpacity={0.9}
                style={[styles.sendBtn, pending && styles.sendBtnDisabled]}
                disabled={pending}
                onPress={handleSend}
              >
                <Text style={styles.sendText}>Send</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: scaleWidth(18),
    width: scaleWidth(56),
    height: scaleWidth(56),
    borderRadius: scaleWidth(28),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#3d2014',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 6,
    zIndex: 999,
  },
  fabIcon: {
    width: scaleWidth(30),
    height: scaleWidth(30),
    tintColor: appColors.white,
    resizeMode: 'contain',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  kav: { flex: 1, justifyContent: 'flex-end' },
  panel: {
    marginHorizontal: scaleWidth(14),
    height: scaleWidth(440),
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(18),
    overflow: 'hidden',
    shadowColor: '#3d2014',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  header: {
    backgroundColor: appColors.maroon,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: scaleWidth(16),
    paddingVertical: scaleWidth(13),
  },
  headerTitle: { flex: 1, ...typography(700, 16, 'white'), fontWeight: '700' },
  regionToggle: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: scaleWidth(9),
    padding: 2,
    marginRight: scaleWidth(14),
  },
  regionChip: {
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(4),
    borderRadius: scaleWidth(7),
  },
  regionChipOn: { backgroundColor: appColors.white },
  regionText: {
    ...typography(700, 11, 'white'),
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  regionTextOn: { color: appColors.maroon },
  headerClose: { color: appColors.white, fontSize: scaleWidth(16) },
  messages: { flex: 1, backgroundColor: appColors.white },
  messagesContent: { padding: scaleWidth(14), gap: scaleWidth(10) },
  row: { flexDirection: 'row' },
  rowLeft: { justifyContent: 'flex-start' },
  rowRight: { justifyContent: 'flex-end' },
  bubble: {
    maxWidth: '80%',
    borderRadius: scaleWidth(16),
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(9),
  },
  bubbleUser: {
    backgroundColor: appColors.maroon,
    borderBottomRightRadius: scaleWidth(4),
  },
  bubbleBot: {
    backgroundColor: '#F5F0EC',
    borderBottomLeftRadius: scaleWidth(4),
  },
  textUser: {
    ...typography('regular', 14, 'white'),
    lineHeight: scaleWidth(20),
  },
  textBot: {
    ...typography('regular', 14, 'coffeeDark'),
    lineHeight: scaleWidth(20),
  },
  bold: { fontWeight: '700' },
  // Same link colours as the web widget.
  linkBot: {
    color: '#2563eb',
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  linkUser: {
    color: '#fef08a',
    fontWeight: '500',
    textDecorationLine: 'underline',
  },
  sourceRow: {
    marginTop: scaleWidth(8),
    paddingTop: scaleWidth(6),
    borderTopWidth: 1,
    borderTopColor: 'rgba(156,163,175,0.5)',
  },
  sourceLink: {
    ...typography(600, 12, 'coffeeDark'),
    fontWeight: '600',
    color: '#2563eb',
    textDecorationLine: 'underline',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(10),
    borderTopWidth: 1,
    borderTopColor: 'rgba(61,32,20,0.08)',
    backgroundColor: appColors.white,
  },
  input: {
    flex: 1,
    height: scaleWidth(44),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(12),
    ...typography('regular', 14, 'coffeeDark'),
    marginRight: scaleWidth(8),
  },
  sendBtn: {
    height: scaleWidth(44),
    paddingHorizontal: scaleWidth(18),
    borderRadius: scaleWidth(10),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.6 },
  sendText: { ...typography(600, 14, 'white'), fontWeight: '600' },
});
