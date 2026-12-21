import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  ImageBackground,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appColors, typography, scaleWidth } from '../../global';
import type { AppScreenProps } from '../../types';
import {
  boroughName,
  extractNycResults,
  searchByAddress,
} from '../../api/nyc.api';
import {
  bblString,
  lotFromRow,
  rowAddress,
  rowBorough,
  rowLatLng,
} from '../../utils/nyc';
import { errorMessage } from '../../utils/notify';

const gridBg = require('../../assets/images/grid-bg.png');
const icPin = require('../../assets/images/ic-pin.png');
const icEye = require('../../assets/images/ic-eye.png');

/**
 * NYC quick-search results (web common/ny-search.jsx results table):
 * POST /api/search/address_new {address, boro, current_page: 1}.
 * Each row → "View Report" (NycProperty); map button shows all of them.
 */
export const NycSearchResultsScreen = ({
  navigation,
  route,
}: AppScreenProps<'NycSearchResults'>) => {
  const insets = useSafeAreaInsets();
  const { address, boro } = route.params;
  const [results, setResults] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    setResults(null);
    setError(null);
    try {
      const res = await searchByAddress({ address, boro, current_page: 1 });
      setResults(extractNycResults(res).results);
    } catch (e) {
      setError(errorMessage(e, 'Search failed. Please try again.'));
      setResults([]);
    }
  }, [address, boro]);

  useEffect(() => {
    run();
  }, [run]);

  const loading = results === null;
  const mappable = (results ?? []).filter(r => rowLatLng(r));

  const openMap = () =>
    navigation.navigate('SearchMap', {
      items: (results ?? []).map((r, i) => {
        const c = rowLatLng(r);
        return {
          id: String(r.id ?? bblString(r) ?? i),
          address: rowAddress(r),
          when: rowBorough(r),
          status: 'SUCCESS',
          latitude: c?.latitude,
          longitude: c?.longitude,
          nyc: lotFromRow(r) ?? undefined,
        };
      }),
    });

  return (
    <ImageBackground source={gridBg} resizeMode="cover" style={styles.bg}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={appColors.background}
      />
      <View style={[styles.header, { paddingTop: insets.top + scaleWidth(8) }]}>
        <TouchableOpacity
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          onPress={() => navigation.goBack()}
          style={styles.headerBtn}
        >
          <Text style={styles.backChevron}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Search Results</Text>
        <TouchableOpacity
          style={[
            styles.headerBtn,
            styles.mapBtn,
            !mappable.length && styles.dim,
          ]}
          disabled={!mappable.length}
          onPress={openMap}
        >
          <Image source={icPin} style={styles.mapIcon} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + scaleWidth(24) },
        ]}
      >
        <View style={styles.queryCard}>
          <Text style={styles.queryLabel}>{boroughName(boro)}</Text>
          <Text style={styles.queryText} numberOfLines={2}>
            {address}
          </Text>
        </View>

        {loading ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color={appColors.maroon} />
            <Text style={styles.loadingTitle}>
              Searching NY Property Records
            </Text>
            <Text style={styles.loadingText}>
              This may take a few moments as we query ACRIS and tax databases...
            </Text>
          </View>
        ) : error ? (
          <View style={styles.loadingCard}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={run}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : results!.length === 0 ? (
          <View style={styles.loadingCard}>
            <Text style={styles.loadingText}>
              No properties found matching your criteria.
            </Text>
          </View>
        ) : (
          results!.map((r, i) => {
            const lot = lotFromRow(r);
            const bbl = bblString(r);
            return (
              <TouchableOpacity
                key={String(r.id ?? bbl ?? i)}
                activeOpacity={0.85}
                style={styles.card}
                disabled={!lot}
                onPress={() => lot && navigation.navigate('NycProperty', lot)}
              >
                <Text style={styles.sr}>#{i + 1}</Text>
                <Text style={styles.addr}>{rowAddress(r)}</Text>
                <View style={styles.metaRow}>
                  <Text style={styles.meta}>{rowBorough(r)}</Text>
                  {bbl ? <Text style={styles.meta}>BBL {bbl}</Text> : null}
                </View>
                <View style={styles.viewRow}>
                  <Image source={icEye} style={styles.viewIcon} />
                  <Text style={styles.viewText}>
                    {lot ? 'View Report' : 'Lot details unavailable'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </ImageBackground>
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
  bg: { flex: 1, backgroundColor: appColors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: scaleWidth(16),
    paddingBottom: scaleWidth(10),
  },
  headerBtn: {
    width: scaleWidth(40),
    height: scaleWidth(40),
    alignItems: 'center',
    justifyContent: 'center',
  },
  backChevron: {
    fontSize: scaleWidth(34),
    color: appColors.coffeeDark,
    marginTop: -scaleWidth(4),
  },
  headerTitle: { ...typography(700, 18, 'coffeeDark'), fontWeight: '700' },
  mapBtn: { borderRadius: scaleWidth(12), backgroundColor: appColors.maroon },
  mapIcon: {
    width: scaleWidth(18),
    height: scaleWidth(18),
    tintColor: appColors.white,
  },
  dim: { opacity: 0.35 },
  scroll: { paddingHorizontal: scaleWidth(20) },
  queryCard: {
    backgroundColor: 'rgba(94,23,23,0.07)',
    borderRadius: scaleWidth(14),
    padding: scaleWidth(14),
    marginBottom: scaleWidth(14),
  },
  queryLabel: {
    ...typography(600, 11, 'coffeeLight'),
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  queryText: {
    ...typography(700, 15, 'coffeeDark'),
    fontWeight: '700',
    marginTop: 2,
  },
  loadingCard: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(18),
    paddingVertical: scaleWidth(40),
    paddingHorizontal: scaleWidth(20),
    alignItems: 'center',
    ...shadow,
  },
  loadingTitle: {
    ...typography(700, 16, 'maroon'),
    fontWeight: '700',
    marginTop: scaleWidth(14),
    textAlign: 'center',
  },
  loadingText: {
    ...typography('regular', 13, 'gray'),
    textAlign: 'center',
    marginTop: scaleWidth(6),
  },
  errorText: { ...typography(500, 14, 'error'), textAlign: 'center' },
  retryBtn: {
    marginTop: scaleWidth(14),
    backgroundColor: appColors.maroon,
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(18),
    paddingVertical: scaleWidth(10),
  },
  retryText: { ...typography(600, 14, 'white'), fontWeight: '600' },
  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    padding: scaleWidth(16),
    marginBottom: scaleWidth(12),
    ...shadow,
  },
  sr: { ...typography(500, 10, 'gray'), fontWeight: '500' },
  addr: {
    ...typography(700, 15, 'coffeeDark'),
    fontWeight: '700',
    marginTop: 2,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: scaleWidth(6) },
  meta: {
    ...typography('regular', 12, 'coffeeLight'),
    marginRight: scaleWidth(14),
  },
  viewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: scaleWidth(12),
    paddingTop: scaleWidth(12),
    borderTopWidth: 1,
    borderTopColor: 'rgba(61,32,20,0.07)',
  },
  viewIcon: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.maroon,
    marginRight: scaleWidth(8),
  },
  viewText: { ...typography(600, 13, 'maroon'), fontWeight: '600' },
});
