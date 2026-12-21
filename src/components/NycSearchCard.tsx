import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { appColors, typography, scaleWidth } from '../global';
import type { AppStackParamList } from '../types';
import { BOROUGHS, getNycAddressSuggestions } from '../api/nyc.api';

const icPin = require('../assets/images/ic-pin.png');
const icSearch = require('../assets/images/ic-search.png');

// Web ny-search.jsx: borough + address (suggestions debounced 500ms), confirm
// checkbox, Search → results. Results open on their own screen in the app.
const DEBOUNCE_MS = 500;

const suggestionText = (s: any): string =>
  typeof s === 'string'
    ? s
    : s?.address || s?.PROPERTY_ADDRESS || s?.name || '';

export const NycSearchCard = () => {
  const nav = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const [boro, setBoro] = useState('1');
  const [address, setAddress] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqId = useRef(0);

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  const fetchSuggestions = useCallback(async (q: string, b: string) => {
    const id = ++reqId.current;
    setSuggestLoading(true);
    try {
      const res: any = await getNycAddressSuggestions({
        address_name: q,
        boro: b,
      });
      const list: any[] = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
        ? res
        : [];
      if (id === reqId.current) {
        setSuggestions(list.map(suggestionText).filter(Boolean).slice(0, 8));
      }
    } catch {
      if (id === reqId.current) {
        setSuggestions([]);
      }
    } finally {
      if (id === reqId.current) {
        setSuggestLoading(false);
      }
    }
  }, []);

  const onChangeAddress = (t: string) => {
    setAddress(t);
    setShowSuggestions(true);
    if (timer.current) {
      clearTimeout(timer.current);
    }
    if (!t.trim()) {
      reqId.current++;
      setSuggestions([]);
      setSuggestLoading(false);
      return;
    }
    timer.current = setTimeout(
      () => fetchSuggestions(t.trim(), boro),
      DEBOUNCE_MS,
    );
  };

  const onPickBoro = (b: string) => {
    setBoro(b);
    // Suggestions are per borough.
    reqId.current++;
    setSuggestions([]);
  };

  const onSearch = () => {
    if (!address.trim()) {
      setError('Please enter an address.');
      return;
    }
    if (!confirmed) {
      setError('Please confirm the address is correct.');
      return;
    }
    setError(null);
    setShowSuggestions(false);
    nav.navigate('NycSearchResults', { address: address.trim(), boro });
    // Web clears the form after a search.
    setAddress('');
    setConfirmed(false);
    setSuggestions([]);
  };

  return (
    <View style={styles.searchCard}>
      <Text style={styles.label}>Borough</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.boroRow}
        keyboardShouldPersistTaps="handled"
      >
        {BOROUGHS.map(b => {
          const active = b.id === boro;
          return (
            <TouchableOpacity
              key={b.id}
              activeOpacity={0.85}
              style={[styles.boroChip, active && styles.boroChipActive]}
              onPress={() => onPickBoro(b.id)}
            >
              <Text style={[styles.boroText, active && styles.boroTextActive]}>
                {b.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.addressWrap}>
        <View style={styles.addressInput}>
          <Image source={icPin} style={styles.pinIcon} />
          <TextInput
            style={styles.addressText}
            value={address}
            onChangeText={onChangeAddress}
            onFocus={() => setShowSuggestions(true)}
            autoCorrect={false}
            placeholder="Enter address here..."
            placeholderTextColor="rgba(142, 35, 35, 0.55)"
            returnKeyType="search"
            onSubmitEditing={onSearch}
          />
          {suggestLoading ? (
            <ActivityIndicator
              size="small"
              color={appColors.maroon}
              style={styles.suggestSpinner}
            />
          ) : null}
          <TouchableOpacity
            style={styles.inlineSearchBtn}
            activeOpacity={0.85}
            onPress={onSearch}
          >
            <Image source={icSearch} style={styles.inlineSearchIcon} />
          </TouchableOpacity>
        </View>
        {showSuggestions && suggestions.length > 0 ? (
          <View style={styles.suggestBox}>
            {suggestions.map((s, i) => (
              <TouchableOpacity
                key={`${s}-${i}`}
                activeOpacity={0.7}
                style={[styles.suggestRow, i > 0 && styles.suggestDivider]}
                onPress={() => {
                  setAddress(s);
                  setShowSuggestions(false);
                }}
              >
                <Image source={icPin} style={styles.suggestPin} />
                <Text style={styles.suggestText} numberOfLines={1}>
                  {s}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
      </View>
      <Text style={styles.formatHint}>Format: 123 Hill St</Text>

      <TouchableOpacity
        style={styles.confirmRow}
        activeOpacity={0.8}
        onPress={() => setConfirmed(c => !c)}
      >
        <View style={[styles.checkbox, confirmed && styles.checkboxOn]}>
          {confirmed ? <Text style={styles.checkboxMark}>✓</Text> : null}
        </View>
        <Text style={styles.confirmText}>I confirm the address is correct</Text>
      </TouchableOpacity>

      {error ? <Text style={styles.searchError}>{error}</Text> : null}

      <TouchableOpacity
        activeOpacity={0.9}
        style={[
          styles.searchBtn,
          (!address.trim() || !confirmed) && styles.searchBtnDisabled,
        ]}
        onPress={onSearch}
      >
        <Text style={styles.searchBtnText}>Search</Text>
        <Image source={icSearch} style={styles.searchBtnIcon} />
      </TouchableOpacity>

      <Text style={styles.note}>
        <Text style={styles.noteBold}>Note: </Text>
        NYC ACRIS may temporarily deny access due to network-level traffic
        restrictions. If this happens, try switching networks (e.g., Wi-Fi to
        mobile data).
      </Text>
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
  searchCard: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(20),
    padding: scaleWidth(18),
    ...shadow,
  },
  label: {
    ...typography(600, 12, 'coffeeLight'),
    fontWeight: '600',
    marginBottom: scaleWidth(8),
  },
  boroRow: { paddingBottom: scaleWidth(12) },
  boroChip: {
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(8),
    borderRadius: scaleWidth(10),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    marginRight: scaleWidth(8),
    backgroundColor: appColors.white,
  },
  boroChipActive: {
    backgroundColor: appColors.maroon,
    borderColor: appColors.maroon,
  },
  boroText: { ...typography(500, 13, 'coffeeDark'), fontWeight: '500' },
  boroTextActive: { color: appColors.white, fontWeight: '600' },
  addressWrap: { position: 'relative', zIndex: 20 },
  addressInput: {
    flexDirection: 'row',
    alignItems: 'center',
    height: scaleWidth(52),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(12),
    paddingHorizontal: scaleWidth(14),
  },
  suggestSpinner: { marginLeft: scaleWidth(6) },
  suggestBox: {
    position: 'absolute',
    top: scaleWidth(56),
    left: 0,
    right: 0,
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(12),
    borderWidth: 1,
    borderColor: appColors.inputBorder,
    paddingVertical: scaleWidth(4),
    zIndex: 30,
    elevation: 8,
    shadowColor: '#3d2014',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
  },
  suggestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: scaleWidth(11),
    paddingHorizontal: scaleWidth(14),
  },
  suggestDivider: { borderTopWidth: 1, borderTopColor: 'rgba(61,32,20,0.06)' },
  suggestPin: {
    width: scaleWidth(15),
    height: scaleWidth(15),
    tintColor: appColors.maroonLink,
    marginRight: scaleWidth(10),
  },
  suggestText: { flex: 1, ...typography('regular', 14, 'coffeeDark') },
  pinIcon: {
    width: scaleWidth(18),
    height: scaleWidth(18),
    tintColor: appColors.maroonLink,
    marginRight: scaleWidth(10),
  },
  addressText: {
    flex: 1,
    ...typography('regular', 15, 'coffeeDark'),
    padding: 0,
  },
  inlineSearchBtn: {
    width: scaleWidth(40),
    height: scaleWidth(40),
    borderRadius: scaleWidth(10),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: scaleWidth(8),
    marginRight: -scaleWidth(6),
  },
  inlineSearchIcon: {
    width: scaleWidth(18),
    height: scaleWidth(18),
    tintColor: appColors.white,
    resizeMode: 'contain',
  },
  formatHint: {
    ...typography('regular', 12, 'gray'),
    marginTop: scaleWidth(12),
  },
  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: scaleWidth(14),
    marginBottom: scaleWidth(16),
  },
  checkbox: {
    width: scaleWidth(22),
    height: scaleWidth(22),
    borderRadius: scaleWidth(6),
    borderWidth: 1.8,
    borderColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scaleWidth(10),
  },
  checkboxOn: { backgroundColor: appColors.maroon },
  checkboxMark: {
    color: appColors.white,
    fontSize: scaleWidth(13),
    fontWeight: '700',
    lineHeight: scaleWidth(16),
  },
  confirmText: { ...typography('regular', 13, 'coffeeDark') },
  searchError: {
    ...typography('regular', 12, 'error'),
    marginBottom: scaleWidth(10),
  },
  searchBtn: {
    height: scaleWidth(52),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.maroon,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnDisabled: { opacity: 0.6 },
  searchBtnText: {
    ...typography(600, 16, 'white'),
    fontWeight: '600',
    marginRight: scaleWidth(8),
  },
  searchBtnIcon: {
    width: scaleWidth(18),
    height: scaleWidth(18),
    tintColor: appColors.white,
  },
  note: {
    ...typography('regular', 11.5, 'gray'),
    textAlign: 'center',
    marginTop: scaleWidth(12),
    lineHeight: scaleWidth(16),
  },
  noteBold: { color: appColors.maroon, fontWeight: '700' },
});
