import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { appColors, typography, scaleWidth } from '../global';
import { useAppDispatch, useAppSelector } from '../store';
import { isNYRegionSelector, setRegion } from '../slices';

/**
 * Pennsylvania / New York switch (web dashboard "State Toggle", stored as
 * search_region_is_ny). The same persisted region drives the search card,
 * recent searches, the history tab and the chatbot.
 */
export const RegionToggle = () => {
  const dispatch = useAppDispatch();
  const isNY = useAppSelector(isNYRegionSelector);
  return (
    <View style={styles.wrap}>
      {(['pa', 'ny'] as const).map(r => {
        const active = (r === 'ny') === isNY;
        return (
          <TouchableOpacity
            key={r}
            activeOpacity={0.85}
            style={[styles.seg, active && styles.segActive]}
            onPress={() => dispatch(setRegion(r))}
          >
            <Text style={[styles.text, active && styles.textActive]}>
              {r === 'pa' ? 'Pennsylvania' : 'New York'}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    backgroundColor: 'rgba(94,23,23,0.07)',
    borderRadius: scaleWidth(14),
    padding: scaleWidth(4),
    marginBottom: scaleWidth(14),
  },
  seg: {
    flex: 1,
    height: scaleWidth(38),
    borderRadius: scaleWidth(11),
    alignItems: 'center',
    justifyContent: 'center',
  },
  segActive: {
    backgroundColor: appColors.maroon,
    shadowColor: '#3d2014',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 2,
  },
  text: { ...typography(600, 14, 'maroon'), fontWeight: '600' },
  textActive: { color: appColors.white },
});
