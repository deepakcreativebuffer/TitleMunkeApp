import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  ImageBackground,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {appColors, typography, scaleWidth} from '../../global';
import {AppScreenProps} from '../../types';
import {requestUnlock, verifyUnlock} from '../../api/auth.api';

const gridBg = require('../../assets/images/grid-bg.png');
const logo = require('../../assets/images/logo.png');
const icLock = require('../../assets/images/ic-lock.png');
const icMail = require('../../assets/images/ic-mail.png');
const icChevron = require('../../assets/images/ic-chevron.png');

type Status = {type: 'success' | 'error'; text: string} | null;

const errMsg = (e: any, fallback: string): string =>
  e?.response?.data?.message || e?.message || fallback;

/**
 * Hard-lock unlock screen — the app version of the web's "Account Locked"
 * dialog (SubscriptionLogin). Shown after 10 failed logins (backend /login
 * returns `isHardLocked`). Same APIs and steps as the web:
 *   1. on open → POST /login/request-unlock {email}  (emails a 6-digit code)
 *   2. "Verify & Unlock" → POST /login/verify-unlock {email, code}
 *   3. success → back to Login: "Verification successful. You can log in now."
 * Like the web dialog there is no close button.
 */
export const AccountLockedScreen = ({
  navigation,
  route,
}: AppScreenProps<'AccountLocked'>) => {
  const insets = useSafeAreaInsets();
  const email = route.params.email;
  const [code, setCode] = useState('');
  const [requesting, setRequesting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const requestedRef = useRef(false);

  const handleRequestUnlock = useCallback(async () => {
    if (requesting) {
      return;
    }
    setRequesting(true);
    setStatus(null);
    try {
      await requestUnlock(email);
      setStatus({type: 'success', text: 'Verification code sent successfully.'});
    } catch (e) {
      setStatus({
        type: 'error',
        text: errMsg(e, 'Failed to send verification code.'),
      });
    } finally {
      setRequesting(false);
    }
  }, [email, requesting]);

  // Auto-request the code once when the screen opens (web: on modal open).
  useEffect(() => {
    if (!requestedRef.current) {
      requestedRef.current = true;
      handleRequestUnlock();
    }
  }, [handleRequestUnlock]);

  const handleVerifyUnlock = async () => {
    if (!code) {
      setStatus({type: 'error', text: 'Please enter the verification code.'});
      return;
    }
    setVerifying(true);
    setStatus(null);
    try {
      await verifyUnlock(email, code.trim());
      // Back to the login form, which shows the success message.
      navigation.popTo('LoginScreen', {unlocked: true});
    } catch (e) {
      setStatus({type: 'error', text: errMsg(e, 'Verification failed.')});
    } finally {
      setVerifying(false);
    }
  };

  return (
    <ImageBackground source={gridBg} resizeMode="cover" style={styles.bg}>
      <StatusBar barStyle="dark-content" backgroundColor={appColors.background} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scroll,
            {paddingTop: insets.top + scaleWidth(30)},
            {paddingBottom: insets.bottom + scaleWidth(24)},
          ]}>
          <View style={styles.card}>
            {/* Header accent bar */}
            <View style={styles.accent} />

            <View style={styles.body}>
              {/* Icon + logo */}
              <View style={styles.iconCircle}>
                <Image source={icLock} style={styles.icon} />
              </View>
              <Image source={logo} style={styles.logo} resizeMode="contain" />

              <Text style={styles.title}>Account Locked</Text>
              <Text style={styles.message}>
                Your account has been locked after 10 failed attempts.{'\n'}A
                verification code has been sent to your email.
              </Text>

              {/* Email badge */}
              <View style={styles.emailBadge}>
                <Image source={icMail} style={styles.mailIcon} />
                <Text style={styles.emailText} numberOfLines={1}>
                  {email}
                </Text>
              </View>

              <View style={styles.divider} />

              {/* Code input */}
              <Text style={styles.label}>Verification Code</Text>
              <TextInput
                style={styles.codeInput}
                value={code}
                onChangeText={t => {
                  setCode(t.replace(/\D/g, '').slice(0, 6));
                  if (status?.type === 'error') {
                    setStatus(null);
                  }
                }}
                placeholder="Enter 6-digit code"
                placeholderTextColor="#C4B09A"
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={6}
                returnKeyType="done"
                onSubmitEditing={handleVerifyUnlock}
              />

              {status ? (
                <Text
                  style={[
                    styles.status,
                    status.type === 'error' ? styles.statusError : styles.statusOk,
                  ]}>
                  {status.text}
                </Text>
              ) : null}

              <TouchableOpacity
                activeOpacity={0.9}
                style={[styles.verifyBtn, (verifying || !code) && styles.disabled]}
                disabled={verifying || !code}
                onPress={handleVerifyUnlock}>
                {verifying ? (
                  <>
                    <Text style={styles.verifyText}>Verifying</Text>
                    <ActivityIndicator
                      color={appColors.white}
                      size="small"
                      style={styles.btnSpinner}
                    />
                  </>
                ) : (
                  <>
                    <Text style={styles.verifyText}>Verify & Unlock</Text>
                    <Image source={icChevron} style={styles.verifyChevron} />
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.resend}
                disabled={requesting}
                onPress={handleRequestUnlock}>
                {requesting ? (
                  <View style={styles.row}>
                    <Text style={styles.resendText}>Sending code</Text>
                    <ActivityIndicator
                      color={appColors.coffeeLight}
                      size="small"
                      style={styles.btnSpinner}
                    />
                  </View>
                ) : (
                  <Text style={styles.resendText}>
                    Didn't receive a code? Resend
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ImageBackground>
  );
};

const styles = StyleSheet.create({
  flex: {flex: 1},
  bg: {flex: 1, backgroundColor: appColors.background},
  scroll: {flexGrow: 1, justifyContent: 'center', paddingHorizontal: scaleWidth(20)},
  card: {
    backgroundColor: '#FFFAF3',
    borderRadius: scaleWidth(20),
    borderWidth: 1,
    borderColor: '#E8D9CC',
    overflow: 'hidden',
    shadowColor: '#3d2014',
    shadowOffset: {width: 0, height: 12},
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 6,
  },
  accent: {height: 6, backgroundColor: appColors.coffeeDark},
  body: {
    paddingHorizontal: scaleWidth(24),
    paddingTop: scaleWidth(22),
    paddingBottom: scaleWidth(26),
    alignItems: 'stretch',
  },
  iconCircle: {
    alignSelf: 'center',
    width: scaleWidth(56),
    height: scaleWidth(56),
    borderRadius: scaleWidth(28),
    backgroundColor: '#FFF0E6',
    borderWidth: 1,
    borderColor: '#E8D9CC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {width: scaleWidth(26), height: scaleWidth(26), tintColor: appColors.coffeeDark},
  logo: {
    alignSelf: 'center',
    width: scaleWidth(48),
    height: scaleWidth(48),
    marginTop: scaleWidth(12),
  },
  title: {
    ...typography(700, 20, 'coffeeDark'),
    fontWeight: '700',
    textAlign: 'center',
    marginTop: scaleWidth(18),
  },
  message: {
    ...typography('regular', 14, 'coffeeLight'),
    textAlign: 'center',
    lineHeight: scaleWidth(21),
    marginTop: scaleWidth(8),
  },
  emailBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: '100%',
    marginTop: scaleWidth(12),
    paddingHorizontal: scaleWidth(16),
    paddingVertical: scaleWidth(8),
    borderRadius: scaleWidth(20),
    backgroundColor: '#F5EDE4',
    borderWidth: 1,
    borderColor: '#E8D9CC',
  },
  mailIcon: {
    width: scaleWidth(14),
    height: scaleWidth(14),
    tintColor: appColors.coffeeLight,
    marginRight: scaleWidth(8),
  },
  emailText: {flexShrink: 1, ...typography(600, 14, 'coffeeDark'), fontWeight: '600'},
  divider: {height: 1, backgroundColor: '#E8D9CC', marginVertical: scaleWidth(20)},
  label: {
    ...typography(500, 12, 'coffeeLight'),
    fontWeight: '500',
    marginBottom: scaleWidth(6),
  },
  codeInput: {
    height: scaleWidth(54),
    borderRadius: scaleWidth(12),
    borderWidth: 1,
    borderColor: '#E8D9CC',
    backgroundColor: appColors.white,
    textAlign: 'center',
    letterSpacing: 6,
    ...typography(700, 20, 'coffeeDark'),
    fontWeight: '700',
  },
  status: {
    ...typography(500, 13, 'coffeeDark'),
    fontWeight: '500',
    textAlign: 'center',
    marginTop: scaleWidth(10),
  },
  statusError: {color: appColors.error},
  statusOk: {color: appColors.success},
  verifyBtn: {
    flexDirection: 'row',
    height: scaleWidth(48),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.coffeeDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: scaleWidth(16),
  },
  disabled: {opacity: 0.55},
  verifyText: {...typography(600, 15, 'white'), fontWeight: '600'},
  verifyChevron: {
    width: scaleWidth(14),
    height: scaleWidth(14),
    tintColor: appColors.white,
    marginLeft: scaleWidth(8),
  },
  btnSpinner: {marginLeft: scaleWidth(8)},
  resend: {alignItems: 'center', paddingVertical: scaleWidth(12), marginTop: scaleWidth(4)},
  row: {flexDirection: 'row', alignItems: 'center'},
  resendText: {...typography(500, 13, 'coffeeLight'), fontWeight: '500'},
});
