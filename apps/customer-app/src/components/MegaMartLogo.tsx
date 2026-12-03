import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface MegaMartLogoProps {
  compact?: boolean;
  variant?: 'dark' | 'light';
}

/**
 * Pure React Native rendering of the Mega Mart brand mark:
 * Dark rounded square badge containing the 3 slanted cart bars + 2 wheels,
 * paired with "Mega Mart" wordmark.
 */
export const MegaMartLogo: React.FC<MegaMartLogoProps> = ({
  compact = false,
  variant = 'dark',
}) => {
  const isDark = variant === 'dark';

  return (
    <View style={styles.wrapper}>
      {/* Icon Badge matching storefront & web preview */}
      <View style={[styles.iconBadge, isDark ? styles.iconBadgeDark : styles.iconBadgeLight]}>
        <View style={styles.barsRow}>
          <View style={[styles.bar, styles.barRed]} />
          <View style={[styles.bar, styles.barOrange]} />
          <View style={[styles.bar, styles.barGreen]} />
        </View>
        <View style={styles.wheelsRow}>
          <View style={styles.wheel}>
            <View style={styles.wheelHub} />
          </View>
          <View style={styles.wheel}>
            <View style={styles.wheelHub} />
          </View>
        </View>
      </View>

      {/* Wordmark */}
      {!compact && (
        <Text style={styles.wordmark}>
          <Text style={styles.wordmarkMega}>Mega </Text>
          <Text style={isDark ? styles.wordmarkMartDark : styles.wordmarkMartLight}>Mart</Text>
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 2,
  },
  iconBadgeDark: {
    backgroundColor: '#291B17',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  iconBadgeLight: {
    backgroundColor: '#362520',
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
  },
  bar: {
    width: 4.5,
    height: 14,
    borderRadius: 1.5,
    transform: [{ skewX: '-14deg' }],
  },
  barRed: {
    backgroundColor: '#DC2626',
  },
  barOrange: {
    backgroundColor: '#F97316',
  },
  barGreen: {
    backgroundColor: '#16A34A',
  },
  wheelsRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 1,
    marginRight: 2,
  },
  wheel: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.5,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelHub: {
    width: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
  },
  wordmark: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  wordmarkMega: {
    color: '#22C55E',
  },
  wordmarkMartDark: {
    color: '#FFFFFF',
  },
  wordmarkMartLight: {
    color: '#0F172A',
  },
});
