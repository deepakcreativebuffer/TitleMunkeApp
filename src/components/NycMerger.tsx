import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ScrollView,
} from 'react-native';
import { appColors, typography, scaleWidth } from '../global';

// Web AdvancedSearch/PropertyMergerModal.jsx: a parcel merged into another
// lot (child, `merge_info.is_merged`) or a lot that absorbed others (parent,
// `has_merged_children` + `merged_children`).

export type MergeInfo = {
  is_merged?: boolean;
  surviving_address?: string;
  surviving_bbl?: string | number;
  surviving_owner?: string;
  merger_document_id?: string;
  merger_recorded_date?: string;
  has_merged_children?: boolean;
  merged_children?: Array<{ block?: string; lot?: string; address?: string }>;
};

const bbl = (v?: string | number) => (v ? String(v).split('.')[0] : '');

export const isMergedParcel = (data: any): boolean =>
  data?.is_merged === true || data?.merge_info?.is_merged === true;

/** Persistent banner at the top of the property (both merger cases). */
export const MergerNoticeBanner = ({
  mergeInfo,
  onOpenModal,
}: {
  mergeInfo?: MergeInfo | null;
  onOpenModal?: () => void;
}) => {
  if (!mergeInfo) {
    return null;
  }
  if (mergeInfo.is_merged) {
    const surviving = mergeInfo.surviving_address || 'Surviving Property';
    return (
      <View style={styles.banner}>
        <Text style={styles.tag}>MERGER NOTICE</Text>
        <Text style={styles.bannerTitle}>Parcel Merged into {surviving}</Text>
        <Text style={styles.bannerText}>
          This lot underwent a lot merger/consolidation. Surviving BBL:{' '}
          <Text style={styles.strong}>
            {bbl(mergeInfo.surviving_bbl) || 'N/A'}
          </Text>
          {mergeInfo.surviving_owner ? (
            <Text>
              {' '}
              (Owner:{' '}
              <Text style={styles.strong}>{mergeInfo.surviving_owner}</Text>)
            </Text>
          ) : null}
          .
        </Text>
        {onOpenModal ? (
          <TouchableOpacity onPress={onOpenModal} style={styles.linkBtn}>
            <Text style={styles.link}>View Notice Details</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }
  const children = Array.isArray(mergeInfo.merged_children)
    ? mergeInfo.merged_children
    : [];
  if (mergeInfo.has_merged_children && children.length > 0) {
    const list = children
      .map(c => {
        const lot = c.block && c.lot ? `Block ${c.block}, Lot ${c.lot}` : '';
        return `${lot}${c.address ? ` (${c.address})` : ''}`.trim();
      })
      .filter(Boolean)
      .join('; ');
    return (
      <View style={styles.banner}>
        <Text style={styles.tag}>LOT CONSOLIDATION</Text>
        <Text style={styles.bannerTitle}>
          Historical Parcel(s) Merged into this Property
        </Text>
        <Text style={styles.bannerText}>
          This property parcel consolidated the following historical parcel(s):{' '}
          <Text style={styles.strong}>{list || 'Historical Lot(s)'}</Text>
          {mergeInfo.merger_recorded_date ? (
            <Text>
              {' '}
              (Recorded:{' '}
              <Text style={styles.strong}>
                {mergeInfo.merger_recorded_date}
              </Text>
              )
            </Text>
          ) : null}
          .
        </Text>
      </View>
    );
  }
  return null;
};

/** Pops up automatically when the opened parcel was merged into another. */
export const PropertyMergerModal = ({
  visible,
  onClose,
  mergeInfo,
  currentProperty,
}: {
  visible: boolean;
  onClose: () => void;
  mergeInfo?: MergeInfo | null;
  currentProperty?: any;
}) => {
  if (!mergeInfo?.is_merged) {
    return null;
  }
  const current = {
    address:
      currentProperty?.address ||
      currentProperty?.property_address ||
      'Searched Parcel',
    block: currentProperty?.block || 'N/A',
    lot: currentProperty?.lot || 'N/A',
    bbl: bbl(currentProperty?.bbl) || 'N/A',
  };
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View style={styles.card}>
              <View style={styles.head}>
                <Text style={styles.headTag}>
                  ⚠ PROPERTY MERGER / CONSOLIDATION DETECTED
                </Text>
                <Text style={styles.headTitle}>
                  This Parcel Was Merged Into a New Lot
                </Text>
                <Text style={styles.headText}>
                  NYC records indicate this property parcel was combined or
                  consolidated with adjacent lots.
                </Text>
              </View>
              <ScrollView
                style={styles.body}
                contentContainerStyle={styles.bodyContent}
              >
                <View style={styles.parcel}>
                  <Text style={styles.parcelTag}>
                    SEARCHED PARCEL (HISTORICAL)
                  </Text>
                  <Text style={styles.parcelAddr}>{current.address}</Text>
                  <Text style={styles.parcelLine}>
                    <Text style={styles.strong}>BLOCK / LOT: </Text>Block{' '}
                    {current.block}, Lot {current.lot}
                  </Text>
                  <Text style={styles.parcelLine}>
                    <Text style={styles.strong}>BBL: </Text>
                    {current.bbl}
                  </Text>
                  <Text style={styles.parcelFoot}>
                    Historical parcel before consolidation.
                  </Text>
                </View>
                <View style={[styles.parcel, styles.parcelActive]}>
                  <View style={styles.parcelTop}>
                    <Text style={[styles.parcelTag, styles.maroon]}>
                      CONSOLIDATED PROPERTY
                    </Text>
                    <Text style={styles.activeLot}>✓ ACTIVE LOT</Text>
                  </View>
                  <Text style={styles.parcelAddr}>
                    {mergeInfo.surviving_address || 'Address Not Available'}
                  </Text>
                  <Text style={styles.parcelLine}>
                    <Text style={styles.strong}>SURVIVING BBL: </Text>
                    {bbl(mergeInfo.surviving_bbl) || 'N/A'}
                  </Text>
                  <Text style={styles.parcelLine}>
                    <Text style={styles.strong}>OWNER / BUYER: </Text>
                    {mergeInfo.surviving_owner || 'N/A'}
                  </Text>
                  <Text style={styles.parcelLine}>
                    <Text style={styles.strong}>MERGER DATE: </Text>
                    {mergeInfo.merger_recorded_date || 'N/A'}
                  </Text>
                  <Text style={styles.parcelFoot}>
                    Consolidated parcel active in NYC records.
                  </Text>
                </View>
                <Text style={styles.notice}>
                  <Text style={styles.strong}>Notice: </Text>
                  This property was part of a recorded merger/consolidation. You
                  can continue below to view the historical recorded documents
                  and generate reports for this parcel.
                </Text>
                <TouchableOpacity
                  style={styles.cta}
                  activeOpacity={0.9}
                  onPress={onClose}
                >
                  <Text style={styles.ctaText}>
                    Continue with Current Parcel
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  strong: { fontWeight: '700', color: appColors.maroon },
  maroon: { color: appColors.maroon },
  banner: {
    backgroundColor: '#F5F0EC',
    borderWidth: 1,
    borderColor: '#EAE2DB',
    borderRadius: scaleWidth(14),
    padding: scaleWidth(14),
    marginBottom: scaleWidth(14),
  },
  tag: {
    alignSelf: 'flex-start',
    ...typography(700, 10, 'maroon'),
    fontWeight: '700',
    letterSpacing: 0.6,
    backgroundColor: 'rgba(76,13,13,0.1)',
    borderRadius: scaleWidth(6),
    overflow: 'hidden',
    paddingHorizontal: scaleWidth(8),
    paddingVertical: scaleWidth(2),
    marginBottom: scaleWidth(6),
  },
  bannerTitle: { ...typography(700, 14, 'maroon'), fontWeight: '700' },
  bannerText: {
    ...typography('regular', 12.5, 'gray'),
    marginTop: scaleWidth(4),
    lineHeight: scaleWidth(18),
  },
  linkBtn: { alignSelf: 'flex-end', marginTop: scaleWidth(6) },
  link: { ...typography(600, 12.5, 'maroon'), textDecorationLine: 'underline' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: scaleWidth(18),
  },
  card: {
    maxHeight: '88%',
    borderRadius: scaleWidth(16),
    overflow: 'hidden',
    backgroundColor: '#FAFAF8',
  },
  head: { backgroundColor: '#4C0D0D', padding: scaleWidth(18) },
  headTag: {
    ...typography(700, 9.5, 'white'),
    fontWeight: '700',
    letterSpacing: 0.6,
    color: '#E8D0A7',
    marginBottom: scaleWidth(6),
  },
  headTitle: { ...typography(700, 17, 'white'), fontWeight: '700' },
  headText: {
    ...typography('regular', 12, 'white'),
    color: 'rgba(255,255,255,0.8)',
    marginTop: scaleWidth(4),
  },
  body: { flexGrow: 0 },
  bodyContent: { padding: scaleWidth(16) },
  parcel: {
    backgroundColor: appColors.white,
    borderRadius: scaleWidth(12),
    borderWidth: 1,
    borderColor: '#EAE2DB',
    padding: scaleWidth(14),
    marginBottom: scaleWidth(12),
  },
  parcelActive: { borderColor: 'rgba(76,13,13,0.3)' },
  parcelTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  parcelTag: {
    ...typography(700, 10, 'gray'),
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  activeLot: { ...typography(700, 10, 'success'), fontWeight: '700' },
  parcelAddr: {
    ...typography(700, 14, 'maroon'),
    fontWeight: '700',
    marginTop: scaleWidth(6),
    marginBottom: scaleWidth(6),
  },
  parcelLine: { ...typography('regular', 12, 'gray'), marginTop: 2 },
  parcelFoot: {
    ...typography(500, 11, 'coffeeLight'),
    marginTop: scaleWidth(10),
    backgroundColor: '#F5F0EC',
    borderRadius: scaleWidth(8),
    overflow: 'hidden',
    padding: scaleWidth(8),
  },
  notice: {
    ...typography('regular', 12, 'gray'),
    lineHeight: scaleWidth(18),
    backgroundColor: '#F5F0EC',
    borderRadius: scaleWidth(10),
    overflow: 'hidden',
    padding: scaleWidth(12),
  },
  cta: {
    height: scaleWidth(46),
    borderRadius: scaleWidth(12),
    backgroundColor: '#4C0D0D',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: scaleWidth(14),
  },
  ctaText: { ...typography(600, 14, 'white'), fontWeight: '600' },
});
