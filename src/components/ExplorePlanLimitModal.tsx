import React, {useCallback, useEffect, useState} from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Image,
  Linking,
} from 'react-native';
import {useIsFocused} from '@react-navigation/native';
import {appColors, typography, scaleWidth} from '../global';
import {ENV} from '../static';

const icLock = require('../assets/images/ic-lock.png');
const icShield = require('../assets/images/ic-shield.png');
const icSearch = require('../assets/images/ic-search.png');

// Screens the user said "Maybe Later" on, for this app session (the web keeps
// it dismissed for the current page).
const dismissed = new Set<string>();

/**
 * Web Modal/ExplorePlanLimitModal: "Search Limit Reached" for an Explore Plan
 * user who used their 1 free search. Shown on the dashboard / search screens
 * while they are focused. Billing isn't in the app (plan decision D2), so the
 * upgrade button opens the Title Munke website.
 */
export const ExplorePlanLimitModal = ({
  screen,
  limitReached,
  openSignal = 0,
}: {
  // Stable id of the hosting screen (dismissal is remembered per screen).
  screen: string;
  limitReached: boolean;
  // Bump to reopen it after a dismissal (e.g. tapping the limit notice).
  openSignal?: number;
}) => {
  const focused = useIsFocused();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(focused && limitReached && !dismissed.has(screen));
  }, [focused, limitReached, screen]);

  useEffect(() => {
    if (openSignal > 0 && limitReached) {
      dismissed.delete(screen);
      setOpen(true);
    }
  }, [openSignal, limitReached, screen]);

  const close = useCallback(() => {
    dismissed.add(screen);
    setOpen(false);
  }, [screen]);

  const upgrade = useCallback(() => {
    close();
    Linking.openURL(ENV.websiteUrl).catch(() => {});
  }, [close]);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <TouchableWithoutFeedback onPress={close}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={close}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>

              <View style={styles.banner}>
                <View style={styles.bannerIcon}>
                  <Image source={icLock} style={styles.bannerImg} />
                </View>
                <Text style={styles.badge}>
                  EXPLORE PLAN • 1 OF 1 FREE SEARCHES USED
                </Text>
                <Text style={styles.title}>Search Limit Reached</Text>
                <Text style={styles.subtitle}>
                  Upgrade your plan to unlock more property searches and full
                  title records
                </Text>
              </View>

              <View style={styles.body}>
                <Text style={styles.lead}>
                  You have used the{' '}
                  <Text style={styles.leadBold}>1 free property search</Text>{' '}
                  included with your Explore Plan.
                </Text>

                <View style={styles.option}>
                  <Image source={icSearch} style={styles.optionIcon} />
                  <View style={styles.flex}>
                    <Text style={styles.optionTitle}>Pay as You Go</Text>
                    <Text style={styles.optionText}>
                      Pay only for the searches you run — no subscription
                      needed.
                    </Text>
                  </View>
                </View>
                <View style={styles.option}>
                  <Image source={icShield} style={styles.optionIcon} />
                  <View style={styles.flex}>
                    <Text style={styles.optionTitle}>Subscription Plan</Text>
                    <Text style={styles.optionText}>
                      Enjoy unlimited monthly searches and complete platform
                      features.
                    </Text>
                  </View>
                </View>

                <Text style={styles.webNote}>
                  Plans are managed on the Title Munke website under Settings →
                  Billing.
                </Text>

                <TouchableOpacity
                  style={styles.cta}
                  activeOpacity={0.9}
                  onPress={upgrade}>
                  <Text style={styles.ctaText}>Continue to Upgrade  →</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.later} onPress={close}>
                  <Text style={styles.laterText}>Maybe Later</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: {flex: 1},
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: scaleWidth(20),
  },
  card: {
    width: '100%',
    maxWidth: 430,
    borderRadius: scaleWidth(18),
    overflow: 'hidden',
    backgroundColor: appColors.white,
  },
  closeBtn: {
    position: 'absolute',
    top: scaleWidth(12),
    right: scaleWidth(12),
    width: scaleWidth(28),
    height: scaleWidth(28),
    borderRadius: scaleWidth(14),
    backgroundColor: 'rgba(0,0,0,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  closeText: {color: '#D7C4B6', fontSize: scaleWidth(13), fontWeight: '700'},
  banner: {
    backgroundColor: '#3B1F15',
    paddingVertical: scaleWidth(22),
    paddingHorizontal: scaleWidth(22),
    alignItems: 'center',
  },
  bannerIcon: {
    width: scaleWidth(48),
    height: scaleWidth(48),
    borderRadius: scaleWidth(24),
    backgroundColor: '#5D3A2C',
    borderWidth: 1,
    borderColor: 'rgba(215,196,182,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: scaleWidth(10),
  },
  bannerImg: {width: scaleWidth(22), height: scaleWidth(22), tintColor: '#E8D1C5'},
  badge: {
    fontSize: scaleWidth(9.5),
    fontWeight: '700',
    letterSpacing: 0.6,
    color: '#E8D1C5',
    backgroundColor: 'rgba(255,249,246,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(232,209,197,0.2)',
    borderRadius: scaleWidth(10),
    overflow: 'hidden',
    paddingHorizontal: scaleWidth(10),
    paddingVertical: scaleWidth(3),
    marginBottom: scaleWidth(8),
  },
  title: {...typography(700, 20, 'white'), fontWeight: '700'},
  subtitle: {
    ...typography('regular', 12, 'white'),
    color: '#D7C4B6',
    textAlign: 'center',
    marginTop: scaleWidth(4),
    maxWidth: 280,
  },
  body: {padding: scaleWidth(18)},
  lead: {
    ...typography('regular', 13, 'coffeeDark'),
    textAlign: 'center',
    lineHeight: scaleWidth(19),
    marginBottom: scaleWidth(12),
  },
  leadBold: {fontWeight: '700'},
  option: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: scaleWidth(12),
    borderRadius: scaleWidth(12),
    backgroundColor: '#FAF7F2',
    borderWidth: 1,
    borderColor: '#EAE2DB',
    marginBottom: scaleWidth(8),
  },
  optionIcon: {
    width: scaleWidth(16),
    height: scaleWidth(16),
    tintColor: appColors.maroon,
    marginRight: scaleWidth(10),
    marginTop: 2,
  },
  optionTitle: {...typography(700, 13, 'coffeeDark'), fontWeight: '700'},
  optionText: {
    ...typography('regular', 12, 'coffeeLight'),
    marginTop: 2,
    lineHeight: scaleWidth(16),
  },
  webNote: {
    ...typography('regular', 11.5, 'gray'),
    textAlign: 'center',
    marginTop: scaleWidth(4),
  },
  cta: {
    height: scaleWidth(46),
    borderRadius: scaleWidth(12),
    backgroundColor: appColors.maroon,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: scaleWidth(14),
  },
  ctaText: {...typography(600, 14, 'white'), fontWeight: '600'},
  later: {alignSelf: 'center', paddingVertical: scaleWidth(10)},
  laterText: {...typography(600, 13, 'coffeeLight'), fontWeight: '600'},
});

/** Inline notice under a disabled search box; tapping reopens the modal. */
export const PlanLimitNotice = ({onPress}: {onPress: () => void}) => (
  <TouchableOpacity
    style={noticeStyles.box}
    activeOpacity={0.85}
    onPress={onPress}>
    <Image source={icLock} style={noticeStyles.icon} />
    <Text style={noticeStyles.text}>
      You've used your Explore Plan free search.{' '}
      <Text style={noticeStyles.link}>Upgrade to search again</Text>
    </Text>
  </TouchableOpacity>
);

const noticeStyles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8EC',
    borderWidth: 1,
    borderColor: '#E8D0A7',
    borderRadius: scaleWidth(10),
    paddingHorizontal: scaleWidth(12),
    paddingVertical: scaleWidth(10),
    marginBottom: scaleWidth(12),
  },
  icon: {
    width: scaleWidth(15),
    height: scaleWidth(15),
    tintColor: '#A2781E',
    marginRight: scaleWidth(8),
  },
  text: {...typography('regular', 12.5, 'coffeeDark'), flex: 1, color: '#7A5A1E'},
  link: {fontWeight: '700', textDecorationLine: 'underline'},
});
