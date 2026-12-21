import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {appColors, typography, scaleWidth} from '../global';

const RESEND_COOLDOWN = 30; // seconds, same as the web

const errMsg = (e: any, fallback: string): string =>
  e?.response?.data?.message || e?.response?.data?.error || e?.message || fallback;

/**
 * Bottom sheet for an emailed code: used for unlocking a hard-locked account
 * (web "Account Locked" dialog) and for confirming an unverified e-mail (web
 * verify-email). Optionally sends the code when it opens, and rate-limits
 * "Resend" with a 30-second cooldown.
 */
export const AuthCodeSheet = ({
  visible,
  title,
  message,
  email,
  verifyLabel,
  sendOnOpen,
  onSend,
  onVerify,
  onClose,
}: {
  visible: boolean;
  title: string;
  message: string;
  email: string;
  verifyLabel: string;
  sendOnOpen?: boolean;
  onSend: () => Promise<unknown>;
  // Resolve to close the sheet (caller continues the flow); throw to show an error.
  onVerify: (code: string) => Promise<unknown>;
  onClose: () => void;
}) => {
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const sentForOpen = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = useCallback(async () => {
    if (sending || cooldown > 0) {
      return;
    }
    setSending(true);
    setError(null);
    try {
      await onSend();
      setInfo(`We sent a code to ${email}.`);
      setCooldown(RESEND_COOLDOWN);
    } catch (e) {
      setError(errMsg(e, 'Could not send the code. Please try again.'));
    } finally {
      setSending(false);
    }
  }, [sending, cooldown, onSend, email]);

  // Reset each time it opens; auto-send once if asked.
  useEffect(() => {
    if (!visible) {
      sentForOpen.current = false;
      return;
    }
    setCode('');
    setError(null);
    setInfo(sendOnOpen ? null : `We sent a code to ${email}.`);
    if (sendOnOpen && !sentForOpen.current) {
      sentForOpen.current = true;
      send();
    } else if (!sendOnOpen) {
      setCooldown(RESEND_COOLDOWN);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const verify = async () => {
    if (!code || verifying) {
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      await onVerify(code.trim());
    } catch (e) {
      setError(errMsg(e, 'That code did not work. Please try again.'));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, {paddingBottom: insets.bottom + scaleWidth(18)}]}>
          <View style={styles.handle} />
          <View style={styles.badge}>
            <Text style={styles.badgeIcon}>🔒</Text>
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.emailPill}>
            <Text style={styles.emailText} numberOfLines={1}>
              ✉︎  {email}
            </Text>
          </View>

          <Text style={styles.label}>VERIFICATION CODE</Text>
          <TextInput
            style={styles.codeInput}
            value={code}
            onChangeText={t => {
              setCode(t.replace(/\D/g, '').slice(0, 6));
              setError(null);
            }}
            placeholder="Enter 6-digit code"
            placeholderTextColor={appColors.gray}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {!error && info ? <Text style={styles.info}>{info}</Text> : null}

          <TouchableOpacity
            activeOpacity={0.9}
            style={[styles.primary, (!code || verifying) && styles.disabled]}
            disabled={!code || verifying}
            onPress={verify}>
            {verifying ? (
              <ActivityIndicator color={appColors.white} />
            ) : (
              <Text style={styles.primaryText}>{verifyLabel}</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.resend}
            disabled={sending || cooldown > 0}
            onPress={send}>
            {sending ? (
              <ActivityIndicator color={appColors.maroon} size="small" />
            ) : (
              <Text style={[styles.resendText, cooldown > 0 && styles.resendMuted]}>
                {cooldown > 0
                  ? `Resend available in ${cooldown}s`
                  : "Didn't receive a code? Resend"}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancel} onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: {flex: 1},
  backdrop: {flex: 1, backgroundColor: 'rgba(0,0,0,0.35)'},
  sheet: {
    backgroundColor: '#FFFAF3',
    borderTopLeftRadius: scaleWidth(24),
    borderTopRightRadius: scaleWidth(24),
    paddingHorizontal: scaleWidth(22),
    paddingTop: scaleWidth(10),
    alignItems: 'stretch',
  },
  handle: {
    alignSelf: 'center',
    width: scaleWidth(40),
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(61,32,20,0.15)',
    marginBottom: scaleWidth(16),
  },
  badge: {
    alignSelf: 'center',
    width: scaleWidth(54),
    height: scaleWidth(54),
    borderRadius: scaleWidth(27),
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#E8D9CC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeIcon: {fontSize: scaleWidth(24)},
  title: {
    ...typography(700, 20, 'coffeeDark'),
    fontWeight: '700',
    textAlign: 'center',
    marginTop: scaleWidth(12),
  },
  message: {
    ...typography('regular', 13, 'coffeeLight'),
    textAlign: 'center',
    lineHeight: scaleWidth(19),
    marginTop: scaleWidth(6),
  },
  emailPill: {
    alignSelf: 'center',
    maxWidth: '100%',
    marginTop: scaleWidth(12),
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(7),
    borderRadius: scaleWidth(20),
    backgroundColor: '#F5EDE4',
    borderWidth: 1,
    borderColor: '#E8D9CC',
  },
  emailText: {...typography(600, 13, 'coffeeDark'), fontWeight: '600'},
  label: {
    ...typography(600, 11, 'coffeeLight'),
    fontWeight: '600',
    letterSpacing: 1,
    marginTop: scaleWidth(20),
    marginBottom: scaleWidth(8),
  },
  codeInput: {
    height: scaleWidth(54),
    borderRadius: scaleWidth(12),
    borderWidth: 1.4,
    borderColor: '#E8D9CC',
    backgroundColor: appColors.white,
    textAlign: 'center',
    letterSpacing: 8,
    ...typography(700, 22, 'coffeeDark'),
    fontWeight: '700',
  },
  error: {
    ...typography(500, 13, 'error'),
    fontWeight: '500',
    textAlign: 'center',
    marginTop: scaleWidth(10),
  },
  info: {
    ...typography('regular', 12, 'gray'),
    textAlign: 'center',
    marginTop: scaleWidth(10),
  },
  primary: {
    height: scaleWidth(52),
    borderRadius: scaleWidth(14),
    backgroundColor: appColors.coffeeDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: scaleWidth(16),
  },
  disabled: {opacity: 0.55},
  primaryText: {...typography(600, 15, 'white'), fontWeight: '600'},
  resend: {alignItems: 'center', paddingVertical: scaleWidth(14)},
  resendText: {...typography(600, 13, 'maroonLink'), fontWeight: '600'},
  resendMuted: {color: appColors.gray},
  cancel: {alignItems: 'center', paddingBottom: scaleWidth(4)},
  cancelText: {...typography(500, 13, 'gray'), fontWeight: '500'},
});
