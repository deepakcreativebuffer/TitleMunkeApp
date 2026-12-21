import React, {useState} from 'react';
import {View, Text, StyleSheet, TouchableOpacity, ScrollView} from 'react-native';
import {appColors, typography, scaleWidth} from '../global';
import {DateRangeSheet, DayRange, formatDay} from './DateRangeSheet';

export type DateRange = {fromDatetime?: string; toDatetime?: string};

const PRESETS: {key: string; label: string; days: number | null}[] = [
  {key: 'all', label: 'All time', days: null},
  {key: '7', label: 'Last 7 days', days: 7},
  {key: '30', label: 'Last 30 days', days: 30},
  {key: '90', label: 'Last 90 days', days: 90},
];

// Whole local days → ISO, like the web DateFilter (00:00:00.000 → 23:59:59.999).
const toIsoRange = (from: Date, to: Date): DateRange => {
  const a = new Date(from);
  a.setHours(0, 0, 0, 0);
  const b = new Date(to);
  b.setHours(23, 59, 59, 999);
  return {fromDatetime: a.toISOString(), toDatetime: b.toISOString()};
};

const customLabel = (r: DayRange) => {
  const a = formatDay(r.from);
  const b = formatDay(r.to);
  return a === b ? a : `${a} – ${b}`;
};

/**
 * Mobile-friendly replacement for the web's dd/mm/yyyy date inputs — preset
 * range chips plus a "Custom" chip that opens a calendar sheet for any range.
 * Emits ISO `fromDatetime`/`toDatetime` (matching the API); `{}` = all time.
 */
export const RangeFilter = ({
  onChange,
}: {
  onChange: (range: DateRange) => void;
}) => {
  const [active, setActive] = useState('all');
  const [custom, setCustom] = useState<DayRange | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const pick = (preset: (typeof PRESETS)[number]) => {
    setActive(preset.key);
    if (preset.days == null) {
      onChange({});
      return;
    }
    const from = new Date();
    from.setDate(from.getDate() - preset.days);
    onChange(toIsoRange(from, new Date()));
  };

  const applyCustom = (r: DayRange) => {
    setSheetOpen(false);
    setCustom(r);
    setActive('custom');
    onChange(toIsoRange(r.from, r.to));
  };

  const customOn = active === 'custom' && !!custom;

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}>
        {PRESETS.map(p => {
          const on = active === p.key;
          return (
            <TouchableOpacity
              key={p.key}
              activeOpacity={0.85}
              onPress={() => pick(p)}
              style={[styles.chip, on && styles.chipOn]}>
              <Text style={[styles.text, on && styles.textOn]}>{p.label}</Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setSheetOpen(true)}
          style={[styles.chip, customOn && styles.chipOn]}>
          <Text style={[styles.text, customOn && styles.textOn]}>
            {customOn ? customLabel(custom) : 'Custom…'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
      <DateRangeSheet
        visible={sheetOpen}
        initial={custom}
        onClose={() => setSheetOpen(false)}
        onApply={applyCustom}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  row: {paddingVertical: scaleWidth(2)},
  chip: {
    paddingHorizontal: scaleWidth(16),
    paddingVertical: scaleWidth(9),
    borderRadius: scaleWidth(10),
    marginRight: scaleWidth(8),
    backgroundColor: appColors.white,
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
  },
  chipOn: {backgroundColor: appColors.maroon, borderColor: appColors.maroon},
  text: {...typography(500, 13, 'coffeeDark'), fontWeight: '500'},
  textOn: {color: appColors.white},
});
