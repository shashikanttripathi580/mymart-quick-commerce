import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface MegaMartLogoProps {
  compact?: boolean;
}

/**
 * Pure React Native rendering of the Mega Mart brand mark:
 * 3 slanted vertical bars (Red, Orange, Forest Green) + 2 silver-white cart wheels + "ega Mart".
 */
export const MegaMartLogo: React.FC<MegaMartLogoProps> = ({ compact = false }) => {
  return (
    <View style={styles.wrapper}>
      {/* Stylized 3-Stripe Cart M */}
      <View style={styles.markContainer}>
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
        <View style={styles.wordmarkCol}>
          <Text style={styles.wordmark}>
            ega <Text style={styles.wordmarkBold}>Mart</Text>
          </Text>
          <View style={styles.pillBar} />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  markContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingRight: 2,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2.5,
  },
  bar: {
    width: 6,
    height: 22,
    borderRadius: 1.5,
    transform: [{ skewX: '-14deg' }],
  },
  barRed: {
    backgroundColor: '#B91C1C',
  },
  barOrange: {
    backgroundColor: '#F95715',
  },
  barGreen: {
    backgroundColor: '#0F7B3E',
  },
  wheelsRow: {
    flexDirection: 'row',
    gap: 5,
    marginTop: -2,
    marginRight: 2,
  },
  wheel: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelHub: {
    width: 3.5,
    height: 3.5,
    borderRadius: 1.75,
    backgroundColor: '#FFFFFF',
  },
  wordmarkCol: {
    marginLeft: 1,
    justifyContent: 'center',
  },
  wordmark: {
    fontSize: 19,
    fontWeight: '800',
    color: '#109648',
    letterSpacing: -0.5,
    lineHeight: 22,
  },
  wordmarkBold: {
    color: '#16A34A',
    fontWeight: '900',
  },
  pillBar: {
    alignSelf: 'flex-end',
    width: 38,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    marginTop: 1,
  },
});
