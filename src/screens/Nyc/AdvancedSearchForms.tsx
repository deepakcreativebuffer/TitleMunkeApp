import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { appColors, typography, scaleWidth } from '../../global';
import { BOROUGHS, getStreetSuggestions } from '../../api/nyc.api';
import {
  DateRangeSheet,
  DayRange,
  formatDay,
} from '../../components/DateRangeSheet';

// The five web AdvancedSearch/forms/*SearchForm.jsx, as native forms. Each
// owns its values (kept while switching tabs) and calls onSearch with the
// exact payload the web posts.

export type AdvancedPayload = Record<string, string>;
type FormProps = { onSearch: (p: AdvancedPayload) => void; loading: boolean };

type Option = { id: string; label: string };
const ALL_BOROUGHS: Option[] = [
  { id: 'ALL', label: 'All Boroughs' },
  ...BOROUGHS,
];

const DOC_TYPES: Option[] = [
  { id: 'DEED', label: 'DEED' },
  { id: 'MTGE', label: 'MORTGAGE' },
  { id: 'OTHER', label: 'OTHER' },
  { id: 'UCC1', label: 'UCCS' },
];

const CLASS_CODES: Option[] = [
  { id: 'ALL', label: 'ALL' },
  { id: 'ALL_DEED', label: 'ALL DEED' },
  { id: 'ALL_MORT', label: 'ALL MORTGAGES' },
  { id: 'ALL_UCCS', label: 'ALL UCCS' },
  { id: 'OTHER', label: 'OTHER' },
];

// Web formatDateForPayload: both of its input formats end up dd/mm/yyyy.
const ddmmyyyy = (d: Date) =>
  `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
    2,
    '0',
  )}/${d.getFullYear()}`;

/* ------------------------------ pieces ------------------------------ */

const Label = ({ children }: { children: string }) => (
  <Text style={styles.label}>{children}</Text>
);

const Chips = ({
  options,
  value,
  onChange,
}: {
  options: Option[];
  value: string;
  onChange: (id: string) => void;
}) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    keyboardShouldPersistTaps="handled"
    contentContainerStyle={styles.chipRow}
  >
    {options.map(o => {
      const active = o.id === value;
      return (
        <TouchableOpacity
          key={o.id}
          activeOpacity={0.85}
          style={[styles.chip, active && styles.chipActive]}
          onPress={() => onChange(o.id)}
        >
          <Text style={[styles.chipText, active && styles.chipTextActive]}>
            {o.label}
          </Text>
        </TouchableOpacity>
      );
    })}
  </ScrollView>
);

const Field = ({
  value,
  onChangeText,
  placeholder,
  numeric,
  autoCapitalize = 'characters',
  right,
  onFocus,
  onBlur,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  numeric?: boolean;
  autoCapitalize?: 'none' | 'characters' | 'words';
  right?: React.ReactNode;
  onFocus?: () => void;
  onBlur?: () => void;
}) => (
  <View style={styles.input}>
    <TextInput
      style={styles.inputText}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={appColors.gray}
      keyboardType={numeric ? 'number-pad' : 'default'}
      autoCapitalize={autoCapitalize}
      autoCorrect={false}
      onFocus={onFocus}
      onBlur={onBlur}
      returnKeyType="done"
    />
    {right}
  </View>
);

const SubmitButton = ({
  disabled,
  loading,
  onPress,
}: {
  disabled: boolean;
  loading: boolean;
  onPress: () => void;
}) => (
  <TouchableOpacity
    activeOpacity={0.9}
    style={[styles.submit, (disabled || loading) && styles.submitOff]}
    disabled={disabled || loading}
    onPress={() => {
      Keyboard.dismiss();
      onPress();
    }}
  >
    {loading ? (
      <ActivityIndicator color={appColors.white} />
    ) : (
      <Text style={styles.submitText}>Search</Text>
    )}
  </TouchableOpacity>
);

// Start + End Date (both required on the web) as one calendar range field.
const DateRangeField = ({
  value,
  onChange,
}: {
  value: DayRange | null;
  onChange: (r: DayRange) => void;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.input}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
      >
        <Text style={[styles.inputText, !value && styles.placeholder]}>
          {value
            ? `${formatDay(value.from)}  →  ${formatDay(value.to)}`
            : 'Select start and end date'}
        </Text>
        <Text style={styles.calendarGlyph}>📅</Text>
      </TouchableOpacity>
      <DateRangeSheet
        visible={open}
        title="Recorded date range"
        initial={value}
        onClose={() => setOpen(false)}
        onApply={r => {
          onChange(r);
          setOpen(false);
        }}
      />
    </>
  );
};

/* ------------------------------- forms ------------------------------ */

export const StreetForm = ({ onSearch, loading }: FormProps) => {
  const [boro, setBoro] = useState('1');
  const [streetName, setStreetName] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [fetching, setFetching] = useState(false);
  const [show, setShow] = useState(false);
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
    setFetching(true);
    try {
      const res: any = await getStreetSuggestions({ street_name: q, boro: b });
      const list: any[] = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.data)
        ? res.data.data
        : Array.isArray(res)
        ? res
        : [];
      if (id === reqId.current) {
        setSuggestions(
          list
            .map(s =>
              typeof s === 'string'
                ? s
                : s?.street_name ||
                  s?.streetName ||
                  s?.address ||
                  Object.values(s ?? {})[0] ||
                  '',
            )
            .map(String)
            .filter(Boolean)
            .slice(0, 8),
        );
      }
    } catch {
      if (id === reqId.current) {
        setSuggestions([]);
      }
    } finally {
      if (id === reqId.current) {
        setFetching(false);
      }
    }
  }, []);

  const onChange = (t: string) => {
    setStreetName(t);
    setShow(true);
    if (timer.current) {
      clearTimeout(timer.current);
    }
    if (!t.trim()) {
      reqId.current++;
      setSuggestions([]);
      setFetching(false);
      return;
    }
    timer.current = setTimeout(() => fetchSuggestions(t.trim(), boro), 500);
  };

  return (
    <View>
      <Label>Borough *</Label>
      <Chips
        options={BOROUGHS}
        value={boro}
        onChange={b => {
          setBoro(b);
          reqId.current++;
          setSuggestions([]);
        }}
      />
      <Label>Street Name *</Label>
      <View style={styles.suggestWrap}>
        <Field
          value={streetName}
          onChangeText={onChange}
          placeholder="e.g. 5TH AVENUE"
          onFocus={() => setShow(true)}
          onBlur={() => setTimeout(() => setShow(false), 200)}
          right={
            fetching ? (
              <ActivityIndicator size="small" color={appColors.maroon} />
            ) : null
          }
        />
        {show && suggestions.length > 0 ? (
          <View style={styles.suggestBox}>
            {suggestions.map((s, i) => (
              <TouchableOpacity
                key={`${s}_${i}`}
                style={[styles.suggestRow, i > 0 && styles.suggestDivider]}
                onPress={() => {
                  setStreetName(s);
                  setShow(false);
                  Keyboard.dismiss();
                }}
              >
                <Text style={styles.suggestText} numberOfLines={1}>
                  {s}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
      </View>
      <SubmitButton
        loading={loading}
        disabled={!streetName.trim()}
        onPress={() => {
          setShow(false);
          onSearch({ boro, streetName: streetName.trim() });
        }}
      />
    </View>
  );
};

export const BblForm = ({ onSearch, loading }: FormProps) => {
  const [boro, setBoro] = useState('1');
  const [block, setBlock] = useState('');
  const [lot, setLot] = useState('');
  const digits = (t: string) => t.replace(/\D/g, '');
  return (
    <View>
      <Label>Borough *</Label>
      <Chips options={BOROUGHS} value={boro} onChange={setBoro} />
      <View style={styles.row}>
        <View style={styles.half}>
          <Label>Block *</Label>
          <Field
            value={block}
            onChangeText={t => setBlock(digits(t))}
            placeholder="e.g. 835"
            numeric
          />
        </View>
        <View style={styles.half}>
          <Label>Lot *</Label>
          <Field
            value={lot}
            onChangeText={t => setLot(digits(t))}
            placeholder="e.g. 1"
            numeric
          />
        </View>
      </View>
      <SubmitButton
        loading={loading}
        disabled={!block || !lot}
        onPress={() => onSearch({ boro, block, lot })}
      />
    </View>
  );
};

export const ZipForm = ({ onSearch, loading }: FormProps) => {
  const [boro, setBoro] = useState('1');
  const [zipcodes, setZipcodes] = useState('');
  const [bldClasses, setBldClasses] = useState('');
  return (
    <View>
      <Label>Borough *</Label>
      <Chips options={BOROUGHS} value={boro} onChange={setBoro} />
      <Label>Zipcode(s) *</Label>
      <Field
        value={zipcodes}
        onChangeText={setZipcodes}
        placeholder="e.g. 10019, 10036"
      />
      <Label>Bldg Classes</Label>
      <Field
        value={bldClasses}
        onChangeText={setBldClasses}
        placeholder="e.g. R4, C1"
      />
      <SubmitButton
        loading={loading}
        disabled={!zipcodes.trim()}
        onPress={() =>
          onSearch({
            boro,
            zipcodes: zipcodes.trim(),
            bldClasses: bldClasses.trim(),
          })
        }
      />
    </View>
  );
};

export const DocumentForm = ({ onSearch, loading }: FormProps) => {
  const [docType, setDocType] = useState('');
  const [boro, setBoro] = useState('1');
  const [range, setRange] = useState<DayRange | null>(null);
  return (
    <View>
      <Label>Doc Type *</Label>
      <Chips options={DOC_TYPES} value={docType} onChange={setDocType} />
      <Label>Borough</Label>
      <Chips options={ALL_BOROUGHS} value={boro} onChange={setBoro} />
      <Label>Start Date * / End Date *</Label>
      <DateRangeField value={range} onChange={setRange} />
      <SubmitButton
        loading={loading}
        disabled={!docType || !range}
        onPress={() =>
          range &&
          onSearch({
            docType,
            boro: boro === 'ALL' ? '' : boro,
            startDate: ddmmyyyy(range.from),
            endDate: ddmmyyyy(range.to),
          })
        }
      />
    </View>
  );
};

export const PartyNameForm = ({ onSearch, loading }: FormProps) => {
  const [name, setName] = useState('');
  const [classCode, setClassCode] = useState('ALL');
  const [boro, setBoro] = useState('1');
  const [range, setRange] = useState<DayRange | null>(null);
  return (
    <View>
      <Label>Party Name *</Label>
      <Field
        value={name}
        onChangeText={setName}
        placeholder="e.g. SMITH JOHN"
      />
      <Label>Class Code</Label>
      <Chips options={CLASS_CODES} value={classCode} onChange={setClassCode} />
      <Label>Borough</Label>
      <Chips options={ALL_BOROUGHS} value={boro} onChange={setBoro} />
      <Label>Start Date * / End Date *</Label>
      <DateRangeField value={range} onChange={setRange} />
      <SubmitButton
        loading={loading}
        disabled={!name.trim() || !range}
        onPress={() =>
          range &&
          onSearch({
            name: name.trim(),
            class_code_description: classCode,
            boro: boro === 'ALL' ? '' : boro,
            startDate: ddmmyyyy(range.from),
            endDate: ddmmyyyy(range.to),
          })
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  label: {
    ...typography(600, 12, 'coffeeLight'),
    fontWeight: '600',
    marginBottom: scaleWidth(8),
    marginTop: scaleWidth(4),
  },
  chipRow: { paddingBottom: scaleWidth(12) },
  chip: {
    paddingHorizontal: scaleWidth(14),
    paddingVertical: scaleWidth(8),
    borderRadius: scaleWidth(10),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    marginRight: scaleWidth(8),
    backgroundColor: appColors.white,
  },
  chipActive: {
    backgroundColor: appColors.maroon,
    borderColor: appColors.maroon,
  },
  chipText: { ...typography(500, 13, 'coffeeDark'), fontWeight: '500' },
  chipTextActive: { color: appColors.white, fontWeight: '600' },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    height: scaleWidth(50),
    borderWidth: 1.4,
    borderColor: appColors.inputBorder,
    borderRadius: scaleWidth(12),
    paddingHorizontal: scaleWidth(14),
    marginBottom: scaleWidth(12),
    backgroundColor: '#FCF9F5',
  },
  inputText: {
    flex: 1,
    ...typography('regular', 15, 'coffeeDark'),
    padding: 0,
  },
  placeholder: { color: appColors.gray },
  calendarGlyph: { fontSize: scaleWidth(16), marginLeft: scaleWidth(8) },
  row: { flexDirection: 'row', marginHorizontal: -scaleWidth(5) },
  half: { flex: 1, marginHorizontal: scaleWidth(5) },
  suggestWrap: { position: 'relative', zIndex: 20 },
  suggestBox: {
    position: 'absolute',
    top: scaleWidth(54),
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
    paddingVertical: scaleWidth(11),
    paddingHorizontal: scaleWidth(14),
  },
  suggestDivider: { borderTopWidth: 1, borderTopColor: 'rgba(61,32,20,0.06)' },
  suggestText: { ...typography('regular', 14, 'coffeeDark') },
  submit: {
    height: scaleWidth(50),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: scaleWidth(4),
  },
  submitOff: { opacity: 0.5 },
  submitText: { ...typography(600, 16, 'white'), fontWeight: '600' },
});
