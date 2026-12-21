import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { appColors, typography, scaleWidth } from '../global';
import type { AppStackParamList } from '../types';
import { searchStatusMeta } from '../utils';
import { useNycHistory } from '../hooks/useNycHistory';

const icPin = require('../assets/images/ic-pin.png');

/**
 * Recent New York searches under the dashboard / Search card when the NY
 * region is selected (the PA list stays PA-only, like the web).
 */
export const NyRecentSearches = ({ limit = 5 }: { limit?: number }) => {
  const nav = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { rows, loading } = useNycHistory();
  const recent = rows.slice(0, limit);

  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.title}>Recent NY Searches</Text>
        <TouchableOpacity
          onPress={() =>
            nav.navigate('TabNavigator', { screen: 'SearchHistory' })
          }
        >
          <Text style={styles.viewAll}>View all</Text>
        </TouchableOpacity>
      </View>

      {loading && recent.length === 0 ? (
        <ActivityIndicator color={appColors.maroon} style={styles.loader} />
      ) : recent.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No recent NY searches yet.</Text>
        </View>
      ) : (
        recent.map(r => {
          const meta = r.status ? searchStatusMeta(r.status) : null;
          return (
            <TouchableOpacity
              key={r.id}
              activeOpacity={0.85}
              style={styles.card}
              disabled={!r.lot}
              onPress={() => r.lot && nav.navigate('NycProperty', r.lot)}
            >
              <View style={styles.pinWrap}>
                <Image source={icPin} style={styles.pin} />
              </View>
              <View style={styles.body}>
                <Text style={styles.addr} numberOfLines={1}>
                  {r.address}
                </Text>
                <Text style={styles.when} numberOfLines={1}>
                  {r.borough} · {r.when}
                </Text>
              </View>
              {meta ? (
                <View style={[styles.pill, { backgroundColor: meta.bg }]}>
                  <Text style={[styles.pillText, { color: meta.color }]}>
                    {meta.label}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })
      )}
    </View>
  );
};

const shadow = {
  shadowColor: '#3d2014',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: scaleWidth(22),
    marginBottom: scaleWidth(12),
  },
  title: { ...typography(700, 16, 'coffeeDark'), fontWeight: '700' },
  viewAll: { ...typography(600, 13, 'maroonLink'), fontWeight: '600' },
  loader: { marginTop: scaleWidth(20) },
  empty: { alignItems: 'center', paddingVertical: scaleWidth(24) },
  emptyText: { ...typography(500, 13, 'gray'), fontWeight: '500' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    padding: scaleWidth(14),
    marginBottom: scaleWidth(10),
    ...shadow,
  },
  pinWrap: {
    width: scaleWidth(40),
    height: scaleWidth(40),
    borderRadius: scaleWidth(12),
    backgroundColor: 'rgba(94,23,23,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scaleWidth(12),
  },
  pin: {
    width: scaleWidth(20),
    height: scaleWidth(20),
    tintColor: appColors.maroon,
  },
  body: { flex: 1 },
  addr: { ...typography(600, 14, 'coffeeDark'), fontWeight: '600' },
  when: { ...typography('regular', 12, 'gray'), marginTop: scaleWidth(3) },
  pill: {
    borderRadius: scaleWidth(8),
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(5),
    marginLeft: scaleWidth(8),
  },
  pillText: {
    ...typography(600, 11, 'success'),
    fontWeight: '600',
    letterSpacing: 0.5,
  },
});
