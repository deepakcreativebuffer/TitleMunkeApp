import React, {useState, useCallback, useMemo, useEffect} from 'react';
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
  Alert,
  Modal,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {appColors, typography, scaleWidth} from '../../global';
import {AppScreenProps} from '../../types';
import {useAppSelector} from '../../store';
import {currentSearchSelector} from '../../slices';
import {useFetch} from '../../hooks';
import {cleanSearchMessage} from '../../utils';
import {
  buildNotices,
  dateRecordedDisplay,
  docLabel,
  isReportPdf,
} from '../../utils/propertyReport';
import {getSearchStatus} from '../../api/userAdmin.api';
import {resolveFileUrl, needsSigning} from '../../api/files.api';
import {previewLocalFile, saveLocalFile} from '../../utils/documents';
import {useChatFabLift} from '../../components/AIChatBot';
import {
  fetchReportDocument,
  fetchReportZip,
  fileErrorMessage,
  ReportNotReadyError,
} from '../../services/reportFiles';
import {
  coordsFrom,
  StaticMapImage,
  StreetViewImage,
} from '../../components/LocationMedia';

const repBg = require('../../assets/images/report-bg.png');
const icChevron = require('../../assets/images/ic-chevron.png');
const icDownload = require('../../assets/images/ic-download.png');
const icProfile = require('../../assets/images/ic-profile.png');
const icDollar = require('../../assets/images/ic-dollar.png');
const icAward = require('../../assets/images/ic-award.png');
const icEye = require('../../assets/images/ic-eye.png');

type TabKey = 'Overview' | 'Map' | 'Documents';
const TABS: TabKey[] = ['Overview', 'Map', 'Documents'];

// Status badge colours, same as the web (property-details.jsx).
const STATUS_COLORS: Record<string, {bg: string; fg: string}> = {
  SUCCESS: {bg: '#E9F3E9', fg: '#1E8221'},
  Unconfirmed: {bg: '#FFF3D9', fg: '#A2781E'},
  IN_PROGRESS: {bg: '#FFF6E2', fg: '#FFA200'},
};
const FAILED_COLORS = {bg: '#FFE3E2', fg: '#FF5F59'};

const str = (v: unknown): string =>
  v === null || v === undefined || v === '' ? '—' : String(v);

export const PropertyReportScreen = ({
  navigation,
  route,
}: AppScreenProps<'PropertyReport'>) => {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabKey>('Overview');
  // Keep the floating chat button above the sticky Download ZIP footer.
  useChatFabLift(tab === 'Documents' ? scaleWidth(74) : 0);
  const [busy, setBusy] = useState<string | null>(null);

  // Open a document inside the app (native QuickLook / view intent).
  // We download first (with the loader), then dismiss the loader, then present
  // the viewer — iOS can't present QuickLook while an RN Modal is on screen.
  const handleView = useCallback(async (doc: any) => {
    if (!doc?.url) {
      Alert.alert('Unavailable', 'This document has no file to open.');
      return;
    }
    setBusy('Opening document…');
    try {
      // Private bucket: signed URL → cached local copy (see reportFiles).
      const file = await fetchReportDocument(doc.url, doc.name || doc.title);
      setBusy(null);
      setTimeout(() => previewLocalFile(file), 350);
    } catch (e: any) {
      setBusy(null);
      Alert.alert(
        'Unable to open',
        fileErrorMessage(e, 'Could not open this document.'),
      );
    }
  }, []);

  const search = useAppSelector(currentSearchSelector);
  const searchId = route.params?.searchId;
  const liveStatus =
    searchId && search.searchId === searchId ? search.status : null;

  // Fetch the full property detail from the backend.
  const fetcher = useCallback(
    () => (searchId ? getSearchStatus(searchId) : Promise.resolve(null)),
    [searchId],
  );
  // Re-fetch when the in-flight search status flips (e.g. → SUCCESS).
  const {
    data: d,
    loading,
    error,
    reload,
  } = useFetch<any>(fetcher, [searchId, liveStatus]);

  // Like the web, poll every 5s while the report is still being built so the
  // progress, documents and notices fill in live.
  const remoteInProgress = d?.status === 'IN_PROGRESS';
  useEffect(() => {
    if (!remoteInProgress) {
      return;
    }
    const t = setInterval(reload, 5000);
    return () => clearInterval(t);
  }, [remoteInProgress, reload]);

  const view = useMemo(() => {
    const ps = d?.propertySummary ?? d?.property_summary ?? {};
    const own = ps?.property_information_and_current_ownership ?? {};
    const city = (own.municipality ?? '').replace(/^city of\s+/i, '').trim();
    const county = (own.county_and_state ?? '').split(',')[0]?.trim();
    const docs = (Array.isArray(d?.documents) ? d.documents : []).filter(
      isReportPdf,
    );
    return {
      // No default: a failed load must not show a SUCCESS badge.
      status: (d?.status ?? liveStatus ?? '') as string,
      // The live search's own poll is the freshest source when it's this one.
      percent: Number(
        (liveStatus ? search.percent : null) ?? d?.percent_completion ?? 0,
      ),
      message: cleanSearchMessage(d?.status_message),
      addressLine: str(d?.address ?? route.params?.address),
      title:
        d?.address && own.county_and_state
          ? `${d.address}, ${own.county_and_state}`
          : str(d?.address ?? route.params?.address),
      searchedOn: str(ps['Date of Search'] ?? route.params?.when),
      searchId: str(d?.searchId ?? searchId),
      location: str(own.property_information ?? d?.address),
      // Map lots only from real API fields (no dummy fallback).
      lots: str(ps.lots ?? ps.Lots ?? ps.LOTS ?? own.lots ?? ps.lot),
      // Area is derived from the real municipality + county; '—' otherwise.
      area: city && county ? `${city}, ${county} County` : '—',
      property: str(d?.address),
      countyState: str(own.county_and_state),
      municipality: str(own.municipality),
      pin: str(ps.PIN ?? ps.pin),
      span: str(d?.span_of_search),
      dateOfSearch: str(ps['Date of Search']),
      currentOwner: str(own.current_owner),
      taxAssessment: str(ps['Tax Assessment']),
      titleDeed: str(own.title_deed),
      // Web shows Street View + map from the record's lat/lng.
      coords: coordsFrom(d?.latitude, d?.longitude),
      streetView: d?.street_view as string | undefined,
      parcelMap: d?.parcel_map as string | undefined,
      downloadLink: (d?.downloadLink ?? d?.download_link ?? d?.zip_url) as
        | string
        | undefined,
      // PDF documents only (hides ocr_results_*.txt). Order = Sr. No.
      documents: docs,
      // "Notices" (manual-review items) with Sr. No. resolved against docs.
      notices: buildNotices(ps, docs),
    };
  }, [d, liveStatus, search.percent, route.params, searchId]);

  // Download the report ZIP (web: "Download All as ZIP"): signed URL →
  // local file → iOS share sheet / Android Downloads, plus the DOWNLOAD audit
  // log. If this record has no link yet, it's looked up from the search status.
  const handleDownload = useCallback(async () => {
    setBusy('Preparing download…');
    try {
      const {file} = await fetchReportZip({
        rawLink: view.downloadLink,
        searchId: searchId ?? (view.searchId !== '—' ? view.searchId : null),
        address: view.addressLine,
      });
      setBusy(null);
      setTimeout(() => {
        saveLocalFile(file).catch(err =>
          Alert.alert('Download failed', fileErrorMessage(err, 'Could not save the file.')),
        );
      }, 350);
    } catch (e: any) {
      setBusy(null);
      if (e instanceof ReportNotReadyError) {
        Alert.alert('Not ready', e.message);
      } else {
        Alert.alert('Download failed', fileErrorMessage(e, 'Could not download the file.'));
      }
    }
  }, [view.downloadLink, view.searchId, view.addressLine, searchId]);

  // Street view / parcel map images are S3 objects too: resolve signed URLs
  // (unsigned links render as broken images). Falls back to the placeholder.
  const [mapImages, setMapImages] = useState<{
    streetView?: string;
    parcelMap?: string;
  }>({});
  useEffect(() => {
    let cancelled = false;
    const sign = async (u?: string) => {
      if (!u) {
        return undefined;
      }
      try {
        return await resolveFileUrl(u);
      } catch {
        return undefined;
      }
    };
    setMapImages({
      streetView: needsSigning(view.streetView) ? undefined : view.streetView,
      parcelMap: needsSigning(view.parcelMap) ? undefined : view.parcelMap,
    });
    Promise.all([sign(view.streetView), sign(view.parcelMap)]).then(
      ([streetView, parcelMap]) => {
        if (!cancelled) {
          setMapImages({streetView, parcelMap});
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [view.streetView, view.parcelMap]);

  const inProgress = view.status === 'IN_PROGRESS';
  const isSuccess = view.status === 'SUCCESS';
  const statusColors = STATUS_COLORS[view.status] ?? FAILED_COLORS;

  const openMap = () =>
    view.coords &&
    navigation.navigate('SearchMap', {
      items: [
        {
          id: String(searchId ?? view.searchId),
          address: view.addressLine,
          when: view.searchedOn,
          status: view.status || 'SUCCESS',
          searchId,
          latitude: view.coords.latitude,
          longitude: view.coords.longitude,
        },
      ],
    });

  const GRID: {label: string; value: string}[] = [
    {label: 'LOCATION', value: view.location},
    {label: 'LOTS', value: view.lots},
    {label: 'AREA', value: view.area},
    {label: 'PROPERTY', value: view.property},
    {label: 'COUNTY, STATE', value: view.countyState},
    {label: 'MUNICIPALITY', value: view.municipality},
    {label: 'PIN/PARCEL', value: view.pin},
    {label: 'SPAN OF SEARCH', value: view.span},
    {label: 'DATE OF SEARCH', value: view.dateOfSearch},
  ];

  const FINDINGS = [
    {icon: icProfile, label: 'CURRENT OWNER', value: view.currentOwner},
    {icon: icDollar, label: 'TAX ASSESSMENT', value: view.taxAssessment},
    {icon: icAward, label: 'TITLE DEED', value: view.titleDeed},
  ];

  return (
    <ImageBackground source={repBg} resizeMode="cover" style={styles.bg}>
      <StatusBar barStyle="dark-content" translucent={false} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          {paddingTop: insets.top + scaleWidth(10)},
          {
            paddingBottom:
              // Room for the sticky footer and the floating chat button.
              tab === 'Documents'
                ? insets.bottom + scaleWidth(170)
                : insets.bottom + scaleWidth(96),
          },
        ]}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.iconBtn}
            activeOpacity={0.8}
            // Go back to wherever the report was opened from (Search page,
            // dashboard recents, search history, …). Only fall back to the
            // Searches tab when there's no back stack — e.g. the report was
            // opened cold from a push notification / deep link.
            onPress={() =>
              navigation.canGoBack()
                ? navigation.goBack()
                : navigation.navigate('TabNavigator', {screen: 'SearchHistory'})
            }>
            <Image source={icChevron} style={styles.backIcon} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Property Report</Text>
          <TouchableOpacity
            style={styles.iconBtn}
            activeOpacity={0.8}
            onPress={handleDownload}>
            <Image source={icDownload} style={styles.headerDownload} />
          </TouchableOpacity>
        </View>

        {/* Property card */}
        <View style={styles.propCard}>
          <View style={styles.propTop}>
            <Text style={styles.propAddr}>{view.title}</Text>
            {view.status ? (
              <View
                style={[styles.statusPill, {backgroundColor: statusColors.bg}]}>
                <Text style={[styles.statusText, {color: statusColors.fg}]}>
                  {inProgress ? 'IN PROGRESS' : view.status}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.searchedOn}>
            Searched on: <Text style={styles.searchedOnB}>{view.searchedOn}</Text>
            {'  ·  '}ID: {view.searchId}
          </Text>
          {inProgress ? (
            <Text style={styles.liveMsg}>
              {view.message || 'Search in progress…'}
              {view.percent ? `  ·  ${view.percent}%` : ''}
            </Text>
          ) : null}
        </View>

        {/* Tabs */}
        <View style={styles.tabs}>
          {TABS.map(t => {
            const active = tab === t;
            return (
              <TouchableOpacity
                key={t}
                activeOpacity={0.9}
                onPress={() => setTab(t)}
                style={[styles.tab, active && styles.tabActive]}>
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {t}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading && !d ? (
          <ActivityIndicator
            color={appColors.maroon}
            style={{marginTop: scaleWidth(40)}}
          />
        ) : error && !d ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity
              style={styles.retryBtn}
              activeOpacity={0.85}
              onPress={reload}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : tab === 'Map' ? (
          <>
            {/* Street view: Google panorama at the property (web StreetView);
                the report's own street-view image if there are no coords. */}
            <Text style={styles.sectionTitle}>Street View</Text>
            <View style={styles.mapCard}>
              {!view.coords && mapImages.streetView ? (
                <Image
                  source={{uri: mapImages.streetView}}
                  style={styles.mapImg}
                  resizeMode="cover"
                  blurRadius={inProgress ? 20 : 0}
                />
              ) : (
                <StreetViewImage
                  coords={view.coords}
                  style={styles.mapImg}
                  blurRadius={inProgress ? 20 : 0}
                />
              )}
            </View>

            {/* Map (web GoogleMapView); tap for the full map */}
            <Text style={styles.sectionTitle}>Map</Text>
            <TouchableOpacity
              style={styles.mapCard}
              activeOpacity={0.85}
              disabled={!view.coords}
              onPress={openMap}>
              <StaticMapImage
                coords={view.coords}
                style={styles.mapImg}
                blurRadius={inProgress ? 20 : 0}
              />
            </TouchableOpacity>

            {/* Parcel map, when the report includes one */}
            {mapImages.parcelMap ? (
              <>
                <Text style={styles.sectionTitle}>Parcel Map</Text>
                <View style={styles.mapCard}>
                  <Image
                    source={{uri: mapImages.parcelMap}}
                    style={styles.mapImg}
                    resizeMode="cover"
                    blurRadius={inProgress ? 20 : 0}
                  />
                </View>
              </>
            ) : null}
          </>
        ) : tab === 'Overview' ? (
          <View>
            {/* Like the web: results stay hidden until the search succeeds. */}
            <View style={!isSuccess && styles.dimmed} pointerEvents={isSuccess ? 'auto' : 'none'}>
              {/* Description grid */}
              <Text style={[styles.sectionTitle, {marginTop: scaleWidth(4)}]}>
                Description
              </Text>
              <View style={styles.grid}>
                {GRID.map(cell => (
                  <View key={cell.label} style={styles.gridCell}>
                    <Text style={styles.gridLabel}>{cell.label}</Text>
                    <Text style={styles.gridValue}>{cell.value}</Text>
                  </View>
                ))}
              </View>

              {/* Key findings */}
              <Text style={styles.sectionTitle}>Key Findings</Text>
              {FINDINGS.map(f => (
                <View key={f.label} style={styles.findCard}>
                  <View style={styles.findIconWrap}>
                    <Image source={f.icon} style={styles.findIcon} />
                  </View>
                  <View style={styles.findBody}>
                    <Text style={styles.findLabel}>{f.label}</Text>
                    <Text style={styles.findValue}>{f.value}</Text>
                  </View>
                </View>
              ))}

              {/* Notices (propertySummary.review_items) */}
              {view.notices.length > 0 ? (
                <View style={styles.noticeCard}>
                  <View style={styles.noticeHead}>
                    <Text style={styles.noticeHeadText}>
                      ⚠︎  {view.notices.length === 1 ? 'NOTICE' : 'NOTICES'}
                    </Text>
                    {view.notices.length > 1 ? (
                      <View style={styles.noticeCount}>
                        <Text style={styles.noticeCountText}>
                          {view.notices.length} items
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {view.notices.map((n, i) => (
                    <View
                      key={`notice-${i}`}
                      style={[styles.noticeRow, i > 0 && styles.noticeDivider]}>
                      <Text style={styles.noticeTitle}>{n.title}</Text>
                      <View style={styles.noticeAction}>
                        <View style={styles.noticeDot} />
                        <Text style={styles.noticeActionText}>{n.action}</Text>
                      </View>
                      {n.desc ? (
                        <Text style={styles.noticeDesc}>{n.desc}</Text>
                      ) : null}
                      <View style={styles.noticeMeta}>
                        <Text style={styles.noticeMetaText}>
                          Sr. No. <Text style={styles.noticeMetaVal}>{n.srNo}</Text>
                        </Text>
                        <Text style={styles.noticeMetaText}>
                          Document{' '}
                          <Text style={styles.noticeMetaVal}>{n.documentName}</Text>
                        </Text>
                        <Text style={styles.noticeMetaText}>
                          Recorded{' '}
                          <Text style={styles.noticeMetaVal}>{n.recordedDate}</Text>
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            {/* "Processing… X%" overlay while the search runs (web parity). */}
            {inProgress ? (
              <View style={styles.processingOverlay} pointerEvents="none">
                <View style={styles.processingCard}>
                  <ActivityIndicator color={appColors.maroon} />
                  <Text style={styles.processingTitle}>
                    Processing… {Math.round(view.percent)}%
                  </Text>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {width: `${Math.min(100, Math.max(4, view.percent))}%`},
                      ]}
                    />
                  </View>
                  {view.message ? (
                    <Text style={styles.processingMsg} numberOfLines={3}>
                      {view.message}
                    </Text>
                  ) : null}
                </View>
              </View>
            ) : null}
          </View>
        ) : (
          /* Documents */
          <View style={styles.docsCard}>
            <View style={styles.docsHead}>
              <Text style={styles.docsTitle}>Documents</Text>
              <View style={styles.totalPill}>
                <Text style={styles.totalText}>
                  {view.documents.length} TOTAL
                </Text>
              </View>
            </View>
            {view.documents.length === 0 ? (
              inProgress ? (
                <ActivityIndicator
                  color={appColors.maroon}
                  style={{paddingVertical: scaleWidth(20)}}
                />
              ) : (
                <Text style={styles.docEmpty}>No documents available.</Text>
              )
            ) : (
              view.documents.map((doc: any, i: number) => (
                <View key={`${doc.url}-${i}`}>
                  {i > 0 ? <View style={styles.docDivider} /> : null}
                  <View style={styles.docRow}>
                    {/* Sr. No. — the number notices refer to */}
                    <View style={styles.docIconWrap}>
                      <Text style={styles.docSrNo}>{i + 1}</Text>
                    </View>
                    <View style={styles.docBody}>
                      <Text style={styles.docTitle} numberOfLines={1}>
                        {docLabel(doc, i)}
                      </Text>
                      <Text style={styles.docSub} numberOfLines={1}>
                        Recorded {dateRecordedDisplay(doc)}
                        {doc.name ? `  ·  ${doc.name}` : ''}
                      </Text>
                    </View>
                    <TouchableOpacity
                      hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
                      onPress={() => handleView(doc)}>
                      <Image source={icEye} style={styles.docEye} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
            {inProgress && view.documents.length > 0 ? (
              <View style={styles.docMore}>
                <ActivityIndicator size="small" color={appColors.maroon} />
                <Text style={styles.docMoreText}>Processing more documents…</Text>
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* Documents footer */}
      {tab === 'Documents' ? (
        <View
          style={[styles.footer, {paddingBottom: insets.bottom + scaleWidth(12)}]}>
          {/* CSV export removed (same as web): report files are private now
              and the old fallback saved the ZIP under a .csv name. */}
          <TouchableOpacity
            activeOpacity={0.9}
            style={[styles.dlBtn, styles.dlFilled, inProgress && styles.dlPending]}
            onPress={handleDownload}>
            <Image source={icDownload} style={styles.dlIconLight} />
            <Text style={styles.dlTextLight}>Download ZIP</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Busy overlay while downloading / opening a file */}
      <Modal visible={!!busy} transparent animationType="fade">
        <View style={styles.busyOverlay}>
          <View style={styles.busyCard}>
            <ActivityIndicator color={appColors.maroon} size="large" />
            <Text style={styles.busyText}>{busy}</Text>
          </View>
        </View>
      </Modal>
    </ImageBackground>
  );
};

const shadow = {
  shadowColor: '#3d2014',
  shadowOffset: {width: 0, height: 8},
  shadowOpacity: 0.08,
  shadowRadius: 16,
  elevation: 3,
};

const styles = StyleSheet.create({
  bg: {flex: 1, backgroundColor: appColors.background},
  scroll: {paddingHorizontal: scaleWidth(20)},

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(16),
  },
  iconBtn: {
    width: scaleWidth(42),
    height: scaleWidth(42),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  backIcon: {
    width: scaleWidth(17),
    height: scaleWidth(17),
    tintColor: appColors.coffeeDark,
    transform: [{scaleX: -1}],
  },
  headerDownload: {
    width: scaleWidth(19),
    height: scaleWidth(19),
    tintColor: appColors.coffeeDark,
  },
  headerTitle: {
    ...typography(700, 18, 'coffeeDark'),
    fontWeight: '700',
  },

  propCard: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(18),
    padding: scaleWidth(16),
    ...shadow,
  },
  propTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  propAddr: {
    flex: 1,
    ...typography(700, 18, 'coffeeDark'),
    fontWeight: '700',
    marginRight: scaleWidth(10),
  },
  statusPill: {
    backgroundColor: 'rgba(30,135,75,0.12)',
    borderRadius: scaleWidth(8),
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(5),
  },
  statusText: {
    ...typography(700, 11, 'success'),
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  searchedOn: {
    ...typography('regular', 12, 'gray'),
    marginTop: scaleWidth(8),
  },
  searchedOnB: {
    ...typography(600, 12, 'coffeeDark'),
    fontWeight: '600',
  },
  liveMsg: {
    ...typography(500, 12, 'coffeeLight'),
    fontWeight: '500',
    marginTop: scaleWidth(8),
  },

  tabs: {
    flexDirection: 'row',
    backgroundColor: 'rgba(61,32,20,0.06)',
    borderRadius: scaleWidth(14),
    padding: scaleWidth(4),
    marginTop: scaleWidth(16),
    marginBottom: scaleWidth(16),
  },
  tab: {
    flex: 1,
    height: scaleWidth(40),
    borderRadius: scaleWidth(10),
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabActive: {backgroundColor: appColors.white, ...shadow, shadowOpacity: 0.1},
  tabText: {...typography(600, 14, 'gray'), fontWeight: '600'},
  tabTextActive: {color: appColors.maroon},

  mapCard: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    overflow: 'hidden',
    ...shadow,
  },
  mapImg: {width: '100%', height: scaleWidth(200)},
  errorBox: {alignItems: 'center', marginTop: scaleWidth(40)},
  errorText: {
    ...typography(500, 14, 'error'),
    textAlign: 'center',
    marginBottom: scaleWidth(12),
  },
  retryBtn: {
    paddingHorizontal: scaleWidth(22),
    paddingVertical: scaleWidth(10),
    borderRadius: scaleWidth(10),
    backgroundColor: appColors.maroon,
  },
  retryText: {...typography(600, 14, 'white'), fontWeight: '600'},

  sectionTitle: {
    ...typography(700, 16, 'coffeeDark'),
    fontWeight: '700',
    marginTop: scaleWidth(20),
    marginBottom: scaleWidth(12),
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    padding: scaleWidth(16),
    ...shadow,
  },
  gridCell: {
    width: '50%',
    marginBottom: scaleWidth(16),
    paddingRight: scaleWidth(10),
  },
  gridLabel: {
    ...typography(600, 10, 'gray'),
    fontWeight: '600',
    letterSpacing: 0.6,
    marginBottom: scaleWidth(4),
  },
  gridValue: {
    ...typography(600, 13, 'coffeeDark'),
    fontWeight: '600',
  },

  findCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(14),
    padding: scaleWidth(14),
    marginBottom: scaleWidth(10),
    ...shadow,
  },
  findIconWrap: {
    width: scaleWidth(38),
    height: scaleWidth(38),
    borderRadius: scaleWidth(11),
    backgroundColor: 'rgba(85,0,0,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scaleWidth(12),
  },
  findIcon: {width: scaleWidth(18), height: scaleWidth(18), tintColor: appColors.maroon},
  findBody: {flex: 1},
  findLabel: {
    ...typography(600, 10, 'gray'),
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  findValue: {
    ...typography(700, 14, 'coffeeDark'),
    fontWeight: '700',
    marginTop: scaleWidth(3),
  },

  dimmed: {opacity: 0.08},
  processingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingTop: scaleWidth(70),
  },
  processingCard: {
    width: '86%',
    alignItems: 'center',
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(18),
    paddingVertical: scaleWidth(20),
    paddingHorizontal: scaleWidth(18),
    ...shadow,
  },
  processingTitle: {
    ...typography(700, 18, 'maroon'),
    fontWeight: '700',
    marginTop: scaleWidth(10),
  },
  progressTrack: {
    alignSelf: 'stretch',
    height: scaleWidth(6),
    borderRadius: scaleWidth(3),
    backgroundColor: 'rgba(85,0,0,0.1)',
    marginTop: scaleWidth(12),
    overflow: 'hidden',
  },
  progressFill: {height: '100%', backgroundColor: appColors.maroon},
  processingMsg: {
    ...typography(500, 12, 'coffeeLight'),
    fontWeight: '500',
    textAlign: 'center',
    marginTop: scaleWidth(10),
  },

  noticeCard: {
    marginTop: scaleWidth(6),
    borderRadius: scaleWidth(14),
    backgroundColor: '#FFF8EC',
    borderWidth: 1,
    borderColor: '#E8D0A7',
    borderLeftWidth: 4,
    borderLeftColor: '#A2781E',
    overflow: 'hidden',
  },
  noticeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(9),
    backgroundColor: 'rgba(255,243,217,0.7)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(232,208,167,0.7)',
  },
  noticeHeadText: {
    ...typography(700, 11, 'coffeeDark'),
    fontWeight: '700',
    letterSpacing: 0.8,
    color: '#7A5A1E',
  },
  noticeCount: {
    borderRadius: scaleWidth(10),
    borderWidth: 1,
    borderColor: '#E8D0A7',
    backgroundColor: '#FFF8EC',
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(2),
  },
  noticeCountText: {
    ...typography(600, 11, 'coffeeDark'),
    fontWeight: '600',
    color: '#7A5A1E',
  },
  noticeRow: {paddingHorizontal: scaleWidth(12), paddingVertical: scaleWidth(11)},
  noticeDivider: {borderTopWidth: 1, borderTopColor: 'rgba(232,208,167,0.6)'},
  noticeTitle: {...typography(700, 13, 'maroon'), fontWeight: '700'},
  noticeAction: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: scaleWidth(6),
    borderRadius: scaleWidth(10),
    borderWidth: 1,
    borderColor: '#E8D0A7',
    backgroundColor: 'rgba(255,255,255,0.8)',
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(2),
  },
  noticeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#A2781E',
    marginRight: scaleWidth(5),
  },
  noticeActionText: {
    ...typography(500, 11, 'coffeeDark'),
    fontWeight: '500',
    color: '#A2781E',
  },
  noticeDesc: {
    ...typography('regular', 12, 'coffeeDark'),
    color: '#5D4135',
    marginTop: scaleWidth(6),
    lineHeight: scaleWidth(17),
  },
  noticeMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: scaleWidth(6),
  },
  noticeMetaText: {
    ...typography('regular', 11, 'gray'),
    marginRight: scaleWidth(12),
    marginTop: scaleWidth(2),
  },
  noticeMetaVal: {...typography(600, 11, 'maroon'), fontWeight: '600'},

  docsCard: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    padding: scaleWidth(16),
    ...shadow,
  },
  docsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: scaleWidth(6),
  },
  docsTitle: {...typography(700, 16, 'coffeeDark'), fontWeight: '700'},
  totalPill: {
    backgroundColor: 'rgba(61,32,20,0.06)',
    borderRadius: scaleWidth(8),
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(4),
  },
  totalText: {
    ...typography(600, 10, 'gray'),
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  docEmpty: {
    ...typography(500, 13, 'gray'),
    fontWeight: '500',
    textAlign: 'center',
    paddingVertical: scaleWidth(20),
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: scaleWidth(12),
  },
  docIconWrap: {
    width: scaleWidth(38),
    height: scaleWidth(38),
    borderRadius: scaleWidth(11),
    backgroundColor: 'rgba(85,0,0,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: scaleWidth(12),
  },
  docSrNo: {...typography(700, 14, 'maroon'), fontWeight: '700'},
  docMore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: scaleWidth(12),
    borderTopWidth: 1,
    borderTopColor: 'rgba(61,32,20,0.07)',
  },
  docMoreText: {
    ...typography(500, 12, 'coffeeLight'),
    fontWeight: '500',
    marginLeft: scaleWidth(8),
  },
  docBody: {flex: 1, marginRight: scaleWidth(8)},
  docTitle: {...typography(600, 14, 'coffeeDark'), fontWeight: '600'},
  docSub: {...typography('regular', 12, 'gray'), marginTop: scaleWidth(3)},
  docEye: {width: scaleWidth(19), height: scaleWidth(19), tintColor: appColors.gray},
  docDivider: {
    height: 1,
    backgroundColor: 'rgba(61,32,20,0.07)',
    marginLeft: scaleWidth(50),
  },

  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    paddingHorizontal: scaleWidth(20),
    paddingTop: scaleWidth(12),
    backgroundColor: 'rgba(255,253,246,0.96)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(61,32,20,0.06)',
  },
  dlBtn: {
    flex: 1,
    height: scaleWidth(50),
    borderRadius: scaleWidth(12),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dlPending: {opacity: 0.55},
  dlFilled: {backgroundColor: appColors.maroon},
  dlIconLight: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.white,
    marginRight: scaleWidth(8),
  },
  dlTextLight: {...typography(600, 14, 'white'), fontWeight: '600'},
  busyOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20,8,4,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  busyCard: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    paddingVertical: scaleWidth(26),
    paddingHorizontal: scaleWidth(34),
    alignItems: 'center',
    minWidth: scaleWidth(180),
  },
  busyText: {
    ...typography(500, 14, 'coffeeDark'),
    fontWeight: '500',
    marginTop: scaleWidth(14),
  },
});
