import React, {useEffect, useState} from 'react';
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
  ScrollView,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {appColors, typography, scaleWidth} from '../global';
import {isStrongPassword} from '../utils/password';
import {PasswordRulesList} from './PasswordRulesList';

/**
 * "Set a new password" step for invited users whose account still has the
 * temporary password (Cognito NEW_PASSWORD_REQUIRED; web ResetPassword).
 * Shows the web's password rules as a live checklist.
 */
export const NewPasswordSheet = ({
  visible,
  email,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  email: string;
  // Throw (Error.message) to show an error in the sheet.
  onSubmit: (password: string) => Promise<unknown>;
  onClose: () => void;
}) => {
  const insets = useSafeAreaInsets();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [secure, setSecure] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setPassword('');
      setConfirm('');
      setError(null);
    }
  }, [visible]);

  const strong = isStrongPassword(password);
  const matches = !!confirm && confirm === password;
  const canSave = strong && matches && !saving;

  const save = async () => {
    if (!canSave) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(password);
    } catch (e: any) {
      setError(typeof e === 'string' ? e : e?.message || 'Could not set the password.');
    } finally {
      setSaving(false);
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
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>Set your password</Text>
            <Text style={styles.message}>
              Welcome to Title Munke! Choose a new password for{' '}
              <Text style={styles.bold}>{email}</Text> to finish signing in.
            </Text>

            <Text style={styles.label}>NEW PASSWORD</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={t => {
                  setPassword(t);
                  setError(null);
                }}
                secureTextEntry={secure}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="newPassword"
                placeholder="New password"
                placeholderTextColor={appColors.gray}
                autoFocus
              />
              <TouchableOpacity hitSlop={10} onPress={() => setSecure(s => !s)}>
                <Text style={styles.toggle}>{secure ? 'Show' : 'Hide'}</Text>
              </TouchableOpacity>
            </View>

            <PasswordRulesList password={password} />

            <Text style={styles.label}>CONFIRM PASSWORD</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={confirm}
                onChangeText={t => {
                  setConfirm(t);
                  setError(null);
                }}
                secureTextEntry={secure}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="newPassword"
                placeholder="Re-enter password"
                placeholderTextColor={appColors.gray}
                onSubmitEditing={save}
              />
            </View>
            {confirm && !matches ? (
              <Text style={styles.fieldError}>Passwords do not match.</Text>
            ) : null}

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <TouchableOpacity
              activeOpacity={0.9}
              style={[styles.primary, !canSave && styles.disabled]}
              disabled={!canSave}
              onPress={save}>
              {saving ? (
                <ActivityIndicator color={appColors.white} />
              ) : (
                <Text style={styles.primaryText}>Set password & log in</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancel} onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: {flex: 1},
  backdrop: {flex: 1, backgroundColor: 'rgba(0,0,0,0.35)'},
  sheet: {
    maxHeight: '90%',
    backgroundColor: '#FFFAF3',
    borderTopLeftRadius: scaleWidth(24),
    borderTopRightRadius: scaleWidth(24),
    paddingHorizontal: scaleWidth(22),
    paddingTop: scaleWidth(10),
  },
  handle: {
    alignSelf: 'center',
    width: scaleWidth(40),
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(61,32,20,0.15)',
    marginBottom: scaleWidth(16),
  },
  title: {...typography(700, 20, 'coffeeDark'), fontWeight: '700'},
  message: {
    ...typography('regular', 13, 'coffeeLight'),
    lineHeight: scaleWidth(19),
    marginTop: scaleWidth(6),
  },
  bold: {fontWeight: '700'},
  label: {
    ...typography(600, 11, 'coffeeLight'),
    fontWeight: '600',
    letterSpacing: 1,
    marginTop: scaleWidth(18),
    marginBottom: scaleWidth(8),
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: scaleWidth(52),
    borderRadius: scaleWidth(12),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    backgroundColor: appColors.white,
    paddingHorizontal: scaleWidth(14),
  },
  input: {flex: 1, ...typography('regular', 15, 'coffeeDark'), padding: 0},
  toggle: {...typography(600, 13, 'maroonLink'), fontWeight: '600'},
  fieldError: {...typography('regular', 12, 'error'), marginTop: scaleWidth(6)},
  error: {
    ...typography(500, 13, 'error'),
    fontWeight: '500',
    textAlign: 'center',
    marginTop: scaleWidth(12),
  },
  primary: {
    height: scaleWidth(52),
    borderRadius: scaleWidth(14),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: scaleWidth(18),
  },
  disabled: {opacity: 0.55},
  primaryText: {...typography(600, 15, 'white'), fontWeight: '600'},
  cancel: {alignItems: 'center', paddingVertical: scaleWidth(14)},
  cancelText: {...typography(500, 13, 'gray'), fontWeight: '500'},
});
