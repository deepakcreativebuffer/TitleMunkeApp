import React from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {appColors, typography, scaleWidth} from '../global';
import {PASSWORD_RULES} from '../utils/password';

/**
 * Live checklist of the web's password rules under a new-password field:
 * each rule turns green (✓) once met.
 */
export const PasswordRulesList = ({password}: {password: string}) => (
  <View style={styles.wrap}>
    {PASSWORD_RULES.map(r => {
      const ok = r.test(password);
      // "Allowed characters" only matters once it's actually broken.
      if (r.key === 'allowed' && (ok || !password)) {
        return null;
      }
      return (
        <Text key={r.key} style={[styles.rule, ok && styles.ok]}>
          {ok ? '✓' : '•'}  {r.label}
        </Text>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  wrap: {marginTop: scaleWidth(10)},
  rule: {...typography('regular', 12, 'gray'), marginTop: scaleWidth(3)},
  ok: {color: appColors.success},
});
