import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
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
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appColors, typography, scaleWidth } from '../../global';
import type { AppScreenProps } from '../../types';
import {
  StaticMapImage,
  StreetViewImage,
} from '../../components/LocationMedia';
import { boroughName, getNycPropertyDetails } from '../../api/nyc.api';
import { useAppDispatch, useAppSelector } from '../../store';
import { jobStarted, nycJobSelector } from '../../slices/nycReport.slice';
import {
  openNycReport,
  reloadAndSeedChatbot,
  startNycReport,
} from '../../services/nycReports';
import {
  acrisDocumentUrl,
  bblString,
  isPendingStatus,
  lotKey,
  rowLatLng,
} from '../../utils/nyc';
import { getDocumentLabel } from '../../utils/nycDocumentTypes';
import { errorMessage, notify } from '../../utils/notify';
import { usePlanLimit } from '../../hooks/usePlanLimit';
import {
  ExplorePlanLimitModal,
  PlanLimitNotice,
} from '../../components/ExplorePlanLimitModal';
import {
  isMergedParcel,
  MergerNoticeBanner,
  PropertyMergerModal,
} from '../../components/NycMerger';

const gridBg = require('../../assets/images/grid-bg.png');
const icLock = require('../../assets/images/ic-lock.png');
const icDownload = require('../../assets/images/ic-download.png');
const icFile = require('../../assets/images/ic-file.png');

const NO_DEED = 'No deed found in records.';

// Placeholder rows shown blurred behind the "Data Locked" overlay (web
// AdvancedPropertyDetails `dummyDocuments`).
const DUMMY_DOCS = [
  { id: '20230000000001', type: getDocumentLabel('DEED'), date: '10/12/2023' },
  { id: '20230000000002', type: getDocumentLabel('MTGE'), date: '10/12/2023' },
  { id: '20210000000001', type: getDocumentLabel('SAT'), date: '04/05/2021' },
  { id: '20190000000001', type: getDocumentLabel('AGRE'), date: '08/21/2019' },
];

const fmtNumber = (v: unknown, suffix = '') => {
  const n = Number(v);
  return v === null || v === undefined || v === '' || !isFinite(n)
    ? 'N/A'
    : `${n.toLocaleString('en-US')}${suffix}`;
};
const fmtMoney = (v: unknown) => {
  const n = Number(v);
  return v === null || v === undefined || v === '' || !isFinite(n)
    ? 'N/A'
    : `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
};
const txt = (v: unknown) =>
  v === null || v === undefined || String(v).trim() === '' ? 'N/A' : String(v);

const today = () =>
  new Date().toLocaleDateString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
  });

// Rows of the "Recorded Documents" table (web: acris real + personal property).
const recordedDocs = (data: any) => {
  const all = [
    ...(data?.acris_real_property?.documents ?? []),
    ...(data?.acris_personal_property?.documents ?? []),
  ];
  return all.map((d: any, i: number) => {
    const id = String(d?.document_id ?? d?.id_document ?? d?.doc_id ?? '');
    return {
      key: `${id || 'doc'}_${i}`,
      id,
      type:
        d?.doc_fullform || getDocumentLabel(d?.doc_type) || txt(d?.doc_type),
      date:
        d?.doc_date ||
        d?.docDate ||
        d?.document_date ||
        'N/A (Search in the document)',
    };
  });
};

const statusLabel = (s: string) =>
  isPendingStatus(s)
    ? 'In Progress'
    : s === 'FAILED'
    ? 'Failed'
    : 'Report Ready';

/**
 * NYC property details + report (web AdvancedSearch/AdvancedPropertyDetails):
 * POST /api/property/single_details, generate via
 * /report/generate-nyc-report-and-charge, status tracked in the nycReport
 * store (NycReportManager polls it), merger modal/banner, regenerate notice.
 */
export const NycPropertyScreen = ({
  navigation,
  route,
}: AppScreenProps<'NycProperty'>) => {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const lot = route.params;
  const key = lotKey(lot);
  const job = useAppSelector(nycJobSelector(key));
  const plan = usePlanLimit();

  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [mergerOpen, setMergerOpen] = useState(false);
  const [limitSignal, setLimitSignal] = useState(0);
  const mergerShown = useRef(false);
  const mountedAt = useRef(Date.now());

  const load = useCallback(async () => {
    setError(null);
    try {
      const res: any = await getNycPropertyDetails({
        boro: lot.boro,
        block: lot.block,
        lot: lot.lot,
        isGenratedfromDoc: !!lot.fromDoc,
      });
      const d = res?.data || res || {};
      setData(d);
      if (isMergedParcel(d) && !mergerShown.current) {
        mergerShown.current = true;
        setMergerOpen(true);
      }
    } catch (e) {
      setError(errorMessage(e, 'Failed to load property details.'));
      setData((prev: any) => prev ?? {});
    }
  }, [lot.boro, lot.block, lot.lot, lot.fromDoc]);

  useEffect(() => {
    load();
  }, [load]);

  // The background watcher finished this lot's job → show the fresh report.
  const finishedAt = job?.finishedAt;
  useEffect(() => {
    if (finishedAt && job?.status === 'SUCCESS') {
      load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishedAt]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const property = useMemo(() => data?.pluto || data || {}, [data]);
  const generating = job?.status === 'IN_PROGRESS';
  const reportAvailable = !!data?.is_already_present;
  const downloadLink: string | undefined =
    data?.search_history?.download_link ||
    (job?.status === 'SUCCESS' ? job.downloadLink : undefined);
  const showRegenerate =
    !!data?.search_history?.isRegeneratedNeeded &&
    reportAvailable &&
    !generating;
  const fromDoc = !!(lot.fromDoc || data?.isGenratedfromDoc);
  // Same badge rule as the web (AdvancedPropertyDetails): IN PROGRESS while a
  // job runs, FAILED only for a job that failed while this page was open,
  // otherwise SUCCESS when a report exists — never the stored status of an
  // old attempt (an earlier FAILED attempt must not mark the page Failed).
  const failedHere =
    job?.status === 'FAILED' &&
    (job.finishedAt ?? 0) >= mountedAt.current &&
    !reportAvailable;
  const status: string | null = generating
    ? 'IN_PROGRESS'
    : failedHere
    ? 'FAILED'
    : reportAvailable
    ? 'SUCCESS'
    : null;

  const address =
    property?.address || data?.address || lot.address || 'Address unavailable';
  const borough = boroughName(lot.boro);
  const bbl = bblString({
    ...property,
    bbl: property?.bbl ?? lot.bbl,
    boro: lot.boro,
    block: lot.block,
    lot: lot.lot,
  });
  const coords = rowLatLng(property) || rowLatLng(lot.property);
  const docs = useMemo(() => recordedDocs(data), [data]);
  const deed = data?.title_deed ?? property?.title_deed;

  const generate = useCallback(
    async (regenerating = false) => {
      if (!regenerating && plan.searchDisabled) {
        setLimitSignal(s => s + 1);
        return;
      }
      setStarting(true);
      try {
        const r = await startNycReport(lot, { regenerating });
        if (r.kind === 'started') {
          dispatch(
            jobStarted({
              key,
              searchId: r.searchId,
              boro: String(lot.boro),
              block: String(lot.block),
              lot: String(lot.lot),
              address: lot.address ?? address,
              fromDoc: !!lot.fromDoc,
              regenerating,
            }),
          );
          notify('Report generation started...');
        } else {
          const fresh = await reloadAndSeedChatbot(lot);
          if (fresh) {
            setData(fresh);
          } else {
            await load();
          }
          notify('Report generated successfully!');
        }
        plan.refresh();
      } catch (e) {
        notify(errorMessage(e, 'Failed to generate report. Please try again.'));
      } finally {
        setStarting(false);
      }
    },
    [plan, lot, key, address, dispatch, load],
  );

  const download = useCallback(async () => {
    if (!downloadLink) {
      return;
    }
    setDownloading(true);
    try {
      await openNycReport(downloadLink, `NYC_Report_${bbl || key}`);
    } catch (e) {
      notify(errorMessage(e, 'Could not open the report. Please try again.'));
    } finally {
      setDownloading(false);
    }
  }, [downloadLink, bbl, key]);

  const openAcris = (docId: string) =>
    navigation.navigate('WebPage', {
      url: acrisDocumentUrl(docId),
      title: 'ACRIS Document',
    });

  const openMap = () =>
    coords &&
    navigation.navigate('SearchMap', {
      items: [
        {
          id: key,
          address,
          when: borough,
          status: status ?? 'SUCCESS',
          latitude: coords.latitude,
          longitude: coords.longitude,
        },
      ],
    });

  const busy = generating || starting;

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
        <Text style={styles.headerTitle}>Property Details</Text>
        <View style={styles.headerBtn} />
      </View>

      {data === null ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={appColors.maroon} />
          <Text style={styles.loadingText}>Loading property details...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            // Room for the floating chat button.
            { paddingBottom: insets.bottom + scaleWidth(96) },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={appColors.maroon}
            />
          }
        >
          {error ? (
            <View style={styles.errorCard}>
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity onPress={load}>
                <Text style={styles.link}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <MergerNoticeBanner
            mergeInfo={data?.merge_info ?? (data?.is_merged ? data : null)}
            onOpenModal={() => setMergerOpen(true)}
          />

          {showRegenerate ? (
            <View style={styles.regenBanner}>
              <Text style={styles.regenTitle}>NYC Records Updated</Text>
              <Text style={styles.regenText}>
                New ACRIS or property documents have been recorded since your
                last search. Regenerate to obtain the latest title records.
              </Text>
              <TouchableOpacity
                style={[styles.primaryBtn, busy && styles.dim]}
                disabled={busy}
                onPress={() => generate(true)}
              >
                <Text style={styles.primaryText}>Regenerate Report</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Header card */}
          <View style={styles.card}>
            {status ? (
              <View
                style={[
                  styles.badge,
                  isPendingStatus(status)
                    ? styles.badgePending
                    : status === 'FAILED'
                    ? styles.badgeFailed
                    : styles.badgeOk,
                ]}
              >
                {isPendingStatus(status) ? (
                  <ActivityIndicator
                    size="small"
                    color={appColors.warning}
                    style={styles.badgeSpin}
                  />
                ) : null}
                <Text
                  style={[
                    styles.badgeText,
                    {
                      color: isPendingStatus(status)
                        ? appColors.warning
                        : status === 'FAILED'
                        ? appColors.error
                        : appColors.success,
                    },
                  ]}
                >
                  {statusLabel(status)}
                </Text>
              </View>
            ) : null}
            <Text style={styles.address}>{address}</Text>
            <Text style={styles.subline}>
              {borough} • New York City{bbl ? ` • BBL ${bbl}` : ''}
            </Text>
          </View>

          {/* Street view + map */}
          <View style={styles.mediaRow}>
            <StreetViewImage coords={coords} style={styles.media} />
            <TouchableOpacity
              style={styles.media}
              activeOpacity={0.85}
              disabled={!coords}
              onPress={openMap}
            >
              <StaticMapImage coords={coords} style={styles.mediaImg} />
            </TouchableOpacity>
          </View>

          {/* Overview (hidden for document-generated lots, like the web) */}
          {!fromDoc ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Property Overview</Text>
              {[
                ['Property', address],
                ['County / State', `${borough}, NY`],
                ['Municipality', 'New York City'],
                ['Block / Lot', `${lot.block} / ${lot.lot}`],
                [
                  'Zip Code',
                  txt(property?.zipcode || property?.zip || property?.postcode),
                ],
                [
                  'Current Owner',
                  txt(property?.ownername || property?.owner_name),
                ],
                ['Date of Search', today()],
                ['Type', txt(property?.bldgclass || property?.property_type)],
                [
                  'Year Built',
                  txt(property?.yearbuilt || property?.year_built),
                ],
                [
                  'Floors',
                  txt(
                    (property?.numfloors || property?.floors) != null
                      ? String(property?.numfloors || property?.floors).split(
                          '.',
                        )[0]
                      : undefined,
                  ),
                ],
                ['Units', txt(property?.unitstotal || property?.units)],
                ['Lot Area', fmtNumber(property?.lotarea, ' sq ft')],
                ['BBL', bbl || 'N/A'],
                ['Zoning', txt(property?.zonedist1 || property?.zoning)],
                ['Tax Assessment', fmtMoney(property?.assesstot)],
              ].map(([label, value]) => (
                <View key={label} style={styles.kv}>
                  <Text style={styles.kvLabel}>{label}</Text>
                  <Text style={styles.kvValue}>{value}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {reportAvailable && deed && deed !== NO_DEED ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Title Deed</Text>
              <Text style={styles.body}>{String(deed)}</Text>
            </View>
          ) : null}

          {/* Final report */}
          {downloadLink ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Reports</Text>
              <View style={styles.reportRow}>
                <Image source={icFile} style={styles.reportIcon} />
                <Text style={styles.reportName}>Final Property Report</Text>
                <TouchableOpacity
                  style={[styles.smallBtn, downloading && styles.dim]}
                  disabled={downloading}
                  onPress={download}
                >
                  {downloading ? (
                    <ActivityIndicator size="small" color={appColors.white} />
                  ) : (
                    <>
                      <Image source={icDownload} style={styles.smallIcon} />
                      <Text style={styles.smallText}>Download</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {/* Recorded documents */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Recorded Documents</Text>
            {showRegenerate ? (
              <TouchableOpacity onPress={() => generate(true)} disabled={busy}>
                <Text style={styles.regenInline}>
                  NYC records have been updated. Click to regenerate report.
                </Text>
              </TouchableOpacity>
            ) : null}

            {generating ? (
              <View style={styles.generating}>
                <ActivityIndicator color={appColors.maroon} />
                <Text style={styles.generatingTitle}>
                  Generating your report…
                </Text>
                <Text style={styles.generatingText}>
                  We're compiling ACRIS documents and tax records. This usually
                  takes a few minutes — you can leave this screen, we'll let you
                  know when it's ready.
                </Text>
              </View>
            ) : reportAvailable ? (
              docs.length === 0 ? (
                <Text style={styles.empty}>No recorded documents found.</Text>
              ) : (
                docs.map(d => (
                  <View key={d.key} style={styles.docRow}>
                    <View style={styles.docMain}>
                      <Text style={styles.docType}>{d.type}</Text>
                      <Text style={styles.docMeta}>
                        {d.id || 'N/A'} • {d.date}
                      </Text>
                    </View>
                    {d.id ? (
                      <TouchableOpacity onPress={() => openAcris(d.id)}>
                        <Text style={styles.link}>Open</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))
              )
            ) : (
              <View>
                <View style={styles.locked}>
                  {DUMMY_DOCS.map(d => (
                    <View key={d.id} style={styles.docRow}>
                      <View style={styles.docMain}>
                        <Text style={styles.docType}>{d.type}</Text>
                        <Text style={styles.docMeta}>
                          {d.id} • {d.date}
                        </Text>
                      </View>
                      <Text style={styles.link}>Open</Text>
                    </View>
                  ))}
                </View>
                <View style={styles.overlay}>
                  <Image source={icLock} style={styles.lockIcon} />
                  <Text style={styles.lockTag}>Data Locked</Text>
                  <Text style={styles.lockTitle}>Property Report</Text>
                  <Text style={styles.lockText}>
                    Generate a comprehensive, PDF compiling all tax assessments,
                    ACRIS documents, and verified ownership data.
                  </Text>
                  <Text style={styles.lockBullet}>
                    ✓ Title & Deed Verification
                  </Text>
                  <Text style={styles.lockBullet}>✓ Full ACRIS History</Text>
                  {plan.searchDisabled ? (
                    <View style={styles.noticeWrap}>
                      <PlanLimitNotice
                        onPress={() => setLimitSignal(s => s + 1)}
                      />
                    </View>
                  ) : null}
                  <TouchableOpacity
                    style={[
                      styles.primaryBtn,
                      styles.fullBtn,
                      (busy || plan.searchDisabled) && styles.dim,
                    ]}
                    disabled={busy}
                    onPress={() => generate(false)}
                  >
                    {starting ? (
                      <ActivityIndicator color={appColors.white} />
                    ) : (
                      <Text style={styles.primaryText}>Generate Now</Text>
                    )}
                  </TouchableOpacity>
                  <Text style={styles.lockFoot}>Instant delivery</Text>
                </View>
              </View>
            )}
          </View>
        </ScrollView>
      )}

      <PropertyMergerModal
        visible={mergerOpen}
        onClose={() => setMergerOpen(false)}
        mergeInfo={data?.merge_info ?? (data?.is_merged ? data : null)}
        currentProperty={{ address, block: lot.block, lot: lot.lot, bbl }}
      />
      <ExplorePlanLimitModal
        screen="NycProperty"
        limitReached={plan.limitReached && limitSignal > 0}
        openSignal={limitSignal}
      />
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: {
    ...typography('regular', 13, 'gray'),
    marginTop: scaleWidth(10),
  },
  scroll: { paddingHorizontal: scaleWidth(20) },
  dim: { opacity: 0.45 },
  link: { ...typography(600, 13, 'maroonLink'), fontWeight: '600' },
  errorCard: {
    backgroundColor: 'rgba(220,53,69,0.08)',
    borderRadius: scaleWidth(12),
    padding: scaleWidth(12),
    marginBottom: scaleWidth(12),
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  errorText: {
    ...typography(500, 13, 'error'),
    flex: 1,
    marginRight: scaleWidth(8),
  },
  regenBanner: {
    backgroundColor: 'rgba(169,130,28,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(169,130,28,0.35)',
    borderRadius: scaleWidth(14),
    padding: scaleWidth(14),
    marginBottom: scaleWidth(14),
  },
  regenTitle: { ...typography(700, 14, 'coffeeDark'), fontWeight: '700' },
  regenText: {
    ...typography('regular', 12.5, 'coffeeLight'),
    marginTop: 4,
    marginBottom: scaleWidth(10),
  },
  regenInline: {
    ...typography(600, 12.5, 'warning'),
    fontWeight: '600',
    marginBottom: scaleWidth(10),
    textDecorationLine: 'underline',
  },
  card: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(16),
    padding: scaleWidth(16),
    marginBottom: scaleWidth(14),
    ...shadow,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: scaleWidth(20),
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(4),
    marginBottom: scaleWidth(8),
  },
  badgeOk: { backgroundColor: 'rgba(30,135,75,0.1)' },
  badgePending: { backgroundColor: 'rgba(169,130,28,0.12)' },
  badgeFailed: { backgroundColor: 'rgba(220,53,69,0.1)' },
  badgeSpin: { marginRight: 6, transform: [{ scale: 0.7 }] },
  badgeText: { ...typography(700, 11, 'success'), fontWeight: '700' },
  address: { ...typography(700, 18, 'coffeeDark'), fontWeight: '700' },
  subline: { ...typography('regular', 12.5, 'coffeeLight'), marginTop: 4 },
  mediaRow: { flexDirection: 'row', marginBottom: scaleWidth(14) },
  media: {
    flex: 1,
    height: scaleWidth(120),
    borderRadius: scaleWidth(14),
    overflow: 'hidden',
    backgroundColor: 'rgba(85,0,0,0.06)',
    marginHorizontal: scaleWidth(4),
  },
  mediaImg: { width: '100%', height: '100%' },
  sectionTitle: {
    ...typography(700, 15, 'maroon'),
    fontWeight: '700',
    marginBottom: scaleWidth(10),
  },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: scaleWidth(7),
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(61,32,20,0.06)',
  },
  kvLabel: { ...typography(500, 12.5, 'gray'), flex: 1 },
  kvValue: {
    ...typography(600, 12.5, 'coffeeDark'),
    fontWeight: '600',
    flex: 1.4,
    textAlign: 'right',
  },
  body: { ...typography('regular', 13, 'coffeeDark'), lineHeight: 19 },
  reportRow: { flexDirection: 'row', alignItems: 'center' },
  reportIcon: {
    width: 20,
    height: 20,
    tintColor: appColors.maroon,
    marginRight: 10,
  },
  reportName: {
    ...typography(600, 13.5, 'coffeeDark'),
    fontWeight: '600',
    flex: 1,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: appColors.maroon,
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(12),
    height: scaleWidth(34),
    minWidth: scaleWidth(100),
    justifyContent: 'center',
  },
  smallIcon: {
    width: 14,
    height: 14,
    tintColor: appColors.white,
    marginRight: 6,
  },
  smallText: { ...typography(600, 12.5, 'white'), fontWeight: '600' },
  generating: { alignItems: 'center', paddingVertical: scaleWidth(24) },
  generatingTitle: {
    ...typography(700, 14, 'maroon'),
    fontWeight: '700',
    marginTop: 10,
  },
  generatingText: {
    ...typography('regular', 12.5, 'gray'),
    textAlign: 'center',
    marginTop: 6,
  },
  empty: {
    ...typography('regular', 13, 'gray'),
    textAlign: 'center',
    paddingVertical: 16,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: scaleWidth(10),
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(61,32,20,0.06)',
  },
  docMain: { flex: 1, marginRight: 10 },
  docType: { ...typography(600, 13, 'coffeeDark'), fontWeight: '600' },
  docMeta: { ...typography('regular', 11.5, 'gray'), marginTop: 2 },
  locked: { opacity: 0.12, minHeight: scaleWidth(360) },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: scaleWidth(8),
  },
  lockIcon: {
    width: 26,
    height: 26,
    tintColor: appColors.maroon,
    marginBottom: 6,
  },
  lockTag: {
    ...typography(700, 10, 'maroonLink'),
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  lockTitle: {
    ...typography(700, 16, 'coffeeDark'),
    fontWeight: '700',
    marginTop: 2,
  },
  lockText: {
    ...typography('regular', 12, 'coffeeLight'),
    textAlign: 'center',
    marginTop: 4,
  },
  lockBullet: {
    ...typography(600, 12, 'success'),
    fontWeight: '600',
    marginTop: 4,
  },
  noticeWrap: { alignSelf: 'stretch', marginTop: 8 },
  primaryBtn: {
    height: scaleWidth(44),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: scaleWidth(18),
  },
  fullBtn: { alignSelf: 'stretch', marginTop: scaleWidth(10) },
  primaryText: { ...typography(600, 14, 'white'), fontWeight: '600' },
  lockFoot: { ...typography(500, 11, 'gray'), marginTop: 6 },
});
