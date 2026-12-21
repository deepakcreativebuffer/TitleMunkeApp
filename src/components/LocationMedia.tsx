import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  ActivityIndicator,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { appColors, typography, scaleWidth } from '../global';
import { ENV } from '../config/env';

const icPin = require('../assets/images/ic-pin.png');

export type Coords = { latitude: number; longitude: number };

// lat/lng from any record shape the backend returns ({latitude, longitude},
// {lat, lng}, strings…); null when missing or not a real coordinate.
export const coordsFrom = (lat: unknown, lng: unknown): Coords | null => {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (
    lat === null ||
    lat === undefined ||
    lat === '' ||
    lng === null ||
    lng === undefined ||
    lng === '' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    (latitude === 0 && longitude === 0)
  ) {
    return null;
  }
  return { latitude, longitude };
};

export const staticMapUrl = ({ latitude, longitude }: Coords) =>
  'https://maps.googleapis.com/maps/api/staticmap' +
  `?center=${latitude},${longitude}&zoom=17&size=400x300&scale=2` +
  `&markers=color:red%7C${latitude},${longitude}&key=${ENV.googleMapsApiKey}`;

const Unavailable = ({ text }: { text: string }) => (
  <View style={styles.empty}>
    <Image source={icPin} style={styles.icon} />
    <Text style={styles.emptyText}>{text}</Text>
  </View>
);

// Street View Static image, only if Google has a panorama there (metadata
// check); otherwise "Street view unavailable", like the web's StreetView.
export const StreetViewImage = ({
  coords,
  style,
  blurRadius,
}: {
  coords: Coords | null;
  style?: StyleProp<ViewStyle>;
  blurRadius?: number;
}) => {
  const [ok, setOk] = useState<boolean | null>(null);
  const loc = coords ? `${coords.latitude},${coords.longitude}` : '';
  useEffect(() => {
    let alive = true;
    if (!loc) {
      setOk(false);
      return;
    }
    setOk(null);
    fetch(
      `https://maps.googleapis.com/maps/api/streetview/metadata?location=${loc}&key=${ENV.googleMapsApiKey}`,
    )
      .then(r => r.json())
      .then(j => alive && setOk(j?.status === 'OK'))
      .catch(() => alive && setOk(false));
    return () => {
      alive = false;
    };
  }, [loc]);
  return (
    <View style={[styles.box, style]}>
      {ok ? (
        <Image
          style={styles.img}
          blurRadius={blurRadius}
          source={{
            uri: `https://maps.googleapis.com/maps/api/streetview?size=400x300&scale=2&location=${loc}&key=${ENV.googleMapsApiKey}`,
          }}
        />
      ) : ok === null ? (
        <View style={styles.empty}>
          <ActivityIndicator color={appColors.maroon} />
        </View>
      ) : (
        <Unavailable text="Street view unavailable" />
      )}
    </View>
  );
};

// Google static map with a pin; "Map location unavailable" without coords.
export const StaticMapImage = ({
  coords,
  style,
  blurRadius,
}: {
  coords: Coords | null;
  style?: StyleProp<ViewStyle>;
  blurRadius?: number;
}) => (
  <View style={[styles.box, style]}>
    {coords ? (
      <Image
        style={styles.img}
        blurRadius={blurRadius}
        source={{ uri: staticMapUrl(coords) }}
      />
    ) : (
      <Unavailable text="Map location unavailable" />
    )}
  </View>
);

const styles = StyleSheet.create({
  box: { overflow: 'hidden', backgroundColor: '#F5F0EC' },
  img: { width: '100%', height: '100%' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  icon: {
    width: scaleWidth(22),
    height: scaleWidth(22),
    tintColor: appColors.coffeeLight,
    marginBottom: scaleWidth(6),
  },
  emptyText: { ...typography(500, 12, 'coffeeLight') },
});
