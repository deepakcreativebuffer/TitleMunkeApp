import React, {useMemo, useState} from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {appColors, typography, scaleWidth} from '../global';
import {US_STATES} from '../utils/usStates';

const icChevron = require('../assets/images/ic-chevron.png');

/**
 * US state field (web: "Select State" dropdown over US_STATES). Tapping opens
 * a searchable bottom-sheet list; the field looks like the app's text inputs.
 */
export const StatePicker = ({
  value,
  onChange,
  disabled,
  placeholder = 'Select State',
}: {
  value?: string | null;
  onChange: (state: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) => {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? US_STATES.filter(s => s.toLowerCase().includes(q)) : US_STATES;
  }, [query]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.8}
        disabled={disabled}
        style={[styles.field, disabled && styles.fieldDisabled]}
        onPress={() => setOpen(true)}>
        <Text
          style={[styles.fieldText, !value && styles.placeholder]}
          numberOfLines={1}>
          {value || placeholder}
        </Text>
        <Image source={icChevron} style={styles.chevron} />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={close} />
          <View style={[styles.sheet, {paddingBottom: insets.bottom + scaleWidth(8)}]}>
            <View style={styles.handle} />
            <Text style={styles.title}>Select State</Text>
            <TextInput
              style={styles.search}
              value={query}
              onChangeText={setQuery}
              placeholder="Search states…"
              placeholderTextColor={appColors.gray}
              autoCorrect={false}
            />
            <FlatList
              data={items as readonly string[]}
              keyExtractor={s => s}
              keyboardShouldPersistTaps="handled"
              style={styles.list}
              ListEmptyComponent={<Text style={styles.empty}>No matching state</Text>}
              renderItem={({item}) => {
                const active = item === value;
                return (
                  <TouchableOpacity
                    style={styles.row}
                    activeOpacity={0.7}
                    onPress={() => {
                      onChange(item);
                      close();
                    }}>
                    <Text style={[styles.rowText, active && styles.rowTextActive]}>
                      {item}
                    </Text>
                    {active ? <Text style={styles.check}>✓</Text> : null}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  flex: {flex: 1},
  field: {
    height: scaleWidth(52),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(12),
    paddingHorizontal: scaleWidth(14),
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appColors.white,
  },
  fieldDisabled: {backgroundColor: 'rgba(0,0,0,0.03)'},
  fieldText: {flex: 1, ...typography('regular', 15, 'coffeeDark')},
  placeholder: {color: appColors.gray},
  chevron: {
    width: scaleWidth(14),
    height: scaleWidth(14),
    tintColor: appColors.gray,
    transform: [{rotate: '90deg'}],
  },
  backdrop: {flex: 1, backgroundColor: 'rgba(0,0,0,0.35)'},
  sheet: {
    height: '70%',
    backgroundColor: appColors.white,
    borderTopLeftRadius: scaleWidth(22),
    borderTopRightRadius: scaleWidth(22),
    paddingHorizontal: scaleWidth(20),
    paddingTop: scaleWidth(10),
  },
  handle: {
    alignSelf: 'center',
    width: scaleWidth(40),
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(61,32,20,0.15)',
    marginBottom: scaleWidth(12),
  },
  title: {...typography(700, 17, 'coffeeDark'), fontWeight: '700'},
  search: {
    height: scaleWidth(46),
    borderRadius: scaleWidth(12),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    paddingHorizontal: scaleWidth(14),
    marginTop: scaleWidth(12),
    marginBottom: scaleWidth(6),
    ...typography('regular', 15, 'coffeeDark'),
  },
  list: {flex: 1},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: scaleWidth(13),
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(61,32,20,0.06)',
  },
  rowText: {...typography('regular', 15, 'coffeeDark')},
  rowTextActive: {color: appColors.maroon, fontWeight: '700'},
  check: {...typography(700, 15, 'maroon'), fontWeight: '700'},
  empty: {
    ...typography('regular', 14, 'gray'),
    textAlign: 'center',
    paddingVertical: scaleWidth(24),
  },
});
