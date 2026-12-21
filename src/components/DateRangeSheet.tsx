import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appColors, typography, scaleWidth } from '../global';

export type DayRange = { from: Date; to: Date };

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const sameDay = (a?: Date | null, b?: Date | null) =>
  !!a &&
  !!b &&
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const dayKey = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export const formatDay = (d: Date) =>
  d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

/**
 * Bottom-sheet calendar for picking a custom date range (the app's version of
 * the web DateFilter's two date inputs). Pure JS, no native picker. First tap
 * sets the start date, second tap the end (taps before the start restart the
 * selection). Future days are disabled.
 */
export const DateRangeSheet = ({
  visible,
  initial,
  onClose,
  onApply,
  title = 'Custom date range',
}: {
  title?: string;
  visible: boolean;
  initial?: DayRange | null;
  onClose: () => void;
  onApply: (range: DayRange) => void;
}) => {
  const insets = useSafeAreaInsets();
  const today = useMemo(() => new Date(), []);
  const [from, setFrom] = useState<Date | null>(initial?.from ?? null);
  const [to, setTo] = useState<Date | null>(initial?.to ?? null);
  const [month, setMonth] = useState(() => {
    const base = initial?.to ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  // Re-seed only when the sheet opens (not on every parent re-render).
  useEffect(() => {
    if (visible) {
      setFrom(initial?.from ?? null);
      setTo(initial?.to ?? null);
      const base = initial?.to ?? new Date();
      setMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const days = new Date(
      month.getFullYear(),
      month.getMonth() + 1,
      0,
    ).getDate();
    const out: (Date | null)[] = Array(first.getDay()).fill(null);
    for (let d = 1; d <= days; d++) {
      out.push(new Date(month.getFullYear(), month.getMonth(), d));
    }
    while (out.length % 7) {
      out.push(null);
    }
    return out;
  }, [month]);

  const isFutureMonth =
    month.getFullYear() > today.getFullYear() ||
    (month.getFullYear() === today.getFullYear() &&
      month.getMonth() >= today.getMonth());

  const onDay = (d: Date) => {
    if (!from || to || dayKey(d) < dayKey(from)) {
      setFrom(d);
      setTo(null);
    } else {
      setTo(d);
    }
  };

  // Never past the current month (future days can't be picked anyway).
  const shiftMonth = (n: number) =>
    setMonth(m => {
      const next = new Date(m.getFullYear(), m.getMonth() + n, 1);
      const cap = new Date(today.getFullYear(), today.getMonth(), 1);
      return next > cap ? cap : next;
    });

  const canApply = !!from;
  const summary = from
    ? `${formatDay(from)}  →  ${to ? formatDay(to) : 'pick end date'}`
    : 'Pick a start date';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          { paddingBottom: insets.bottom + scaleWidth(16) },
        ]}
      >
        <View style={styles.handle} />
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.summary}>{summary}</Text>

        <View style={styles.monthRow}>
          {/* « » jump a year (ACRIS records go back decades) */}
          <View style={styles.navGroup}>
            <TouchableOpacity hitSlop={8} onPress={() => shiftMonth(-12)}>
              <Text style={styles.nav}>«</Text>
            </TouchableOpacity>
            <TouchableOpacity hitSlop={8} onPress={() => shiftMonth(-1)}>
              <Text style={[styles.nav, styles.navGap]}>‹</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.monthText}>
            {month.toLocaleDateString('en-US', {
              month: 'long',
              year: 'numeric',
            })}
          </Text>
          <View style={styles.navGroup}>
            <TouchableOpacity
              hitSlop={8}
              disabled={isFutureMonth}
              onPress={() => shiftMonth(1)}
            >
              <Text
                style={[
                  styles.nav,
                  styles.navGap,
                  isFutureMonth && styles.navOff,
                ]}
              >
                ›
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              hitSlop={8}
              disabled={isFutureMonth}
              onPress={() => shiftMonth(12)}
            >
              <Text style={[styles.nav, isFutureMonth && styles.navOff]}>
                »
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.grid}>
          {WEEKDAYS.map((w, i) => (
            <Text key={`w${i}`} style={[styles.cell, styles.weekday]}>
              {w}
            </Text>
          ))}
          {cells.map((d, i) => {
            if (!d) {
              return <View key={`e${i}`} style={styles.cell} />;
            }
            const future = dayKey(d) > dayKey(today);
            const isEnd = sameDay(d, from) || sameDay(d, to);
            const inRange =
              !!from &&
              !!to &&
              dayKey(d) > dayKey(from) &&
              dayKey(d) < dayKey(to);
            return (
              <TouchableOpacity
                key={d.toISOString()}
                disabled={future}
                activeOpacity={0.7}
                onPress={() => onDay(d)}
                style={[styles.cell, inRange && styles.inRange]}
              >
                <View style={[styles.dayDot, isEnd && styles.dayEnd]}>
                  <Text
                    style={[
                      styles.dayText,
                      future && styles.dayFuture,
                      sameDay(d, today) && !isEnd && styles.dayToday,
                      isEnd && styles.dayTextEnd,
                    ]}
                  >
                    {d.getDate()}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.btn, styles.btnGhost]}
            onPress={onClose}
          >
            <Text style={styles.btnGhostText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.btn, styles.btnFilled, !canApply && styles.btnOff]}
            disabled={!canApply}
            onPress={() => from && onApply({ from, to: to ?? from })}
          >
            <Text style={styles.btnFilledText}>Apply</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const CELL = `${100 / 7}%` as const;

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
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
    marginBottom: scaleWidth(14),
  },
  title: { ...typography(700, 17, 'coffeeDark'), fontWeight: '700' },
  summary: {
    ...typography(500, 13, 'gray'),
    fontWeight: '500',
    marginTop: scaleWidth(4),
  },
  navGroup: { flexDirection: 'row', alignItems: 'center' },
  navGap: { marginHorizontal: scaleWidth(2) },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: scaleWidth(16),
    marginBottom: scaleWidth(8),
  },
  nav: {
    ...typography(600, 26, 'maroon'),
    fontWeight: '600',
    paddingHorizontal: scaleWidth(8),
  },
  navOff: { opacity: 0.25 },
  monthText: { ...typography(700, 15, 'coffeeDark'), fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: CELL,
    height: scaleWidth(40),
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekday: {
    ...typography(600, 11, 'gray'),
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: scaleWidth(40),
  },
  inRange: { backgroundColor: 'rgba(94,23,23,0.08)' },
  dayDot: {
    width: scaleWidth(34),
    height: scaleWidth(34),
    borderRadius: scaleWidth(17),
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayEnd: { backgroundColor: appColors.maroon },
  dayText: { ...typography(500, 14, 'coffeeDark'), fontWeight: '500' },
  dayTextEnd: { color: appColors.white, fontWeight: '700' },
  dayToday: { color: appColors.maroon, fontWeight: '700' },
  dayFuture: { opacity: 0.25 },
  actions: { flexDirection: 'row', marginTop: scaleWidth(16) },
  btn: {
    flex: 1,
    height: scaleWidth(48),
    borderRadius: scaleWidth(12),
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnGhost: {
    marginRight: scaleWidth(10),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
  },
  btnGhostText: { ...typography(600, 14, 'coffeeDark'), fontWeight: '600' },
  btnFilled: { backgroundColor: appColors.maroon },
  btnFilledText: { ...typography(600, 14, 'white'), fontWeight: '600' },
  btnOff: { opacity: 0.5 },
});
