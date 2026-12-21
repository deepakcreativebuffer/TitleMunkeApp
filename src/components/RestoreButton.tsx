import React from 'react';
import {Text, StyleSheet, TouchableOpacity} from 'react-native';
import {typography, scaleWidth} from '../global';

// Row action shown instead of Delete for a DELETED user (web: ArchiveRestore
// icon, tooltip "Restore").
export const RestoreButton = ({onPress}: {onPress: () => void}) => (
  <TouchableOpacity style={styles.btn} activeOpacity={0.8} onPress={onPress}>
    <Text style={styles.glyph}>↺</Text>
    <Text style={styles.text}>Restore</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: scaleWidth(38),
    backgroundColor: 'rgba(30,135,75,0.10)',
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(14),
    marginLeft: scaleWidth(8),
  },
  glyph: {
    ...typography(700, 15, 'success'),
    fontWeight: '700',
    marginRight: scaleWidth(6),
  },
  text: {
    ...typography(600, 13, 'success'),
    fontWeight: '600',
  },
});
