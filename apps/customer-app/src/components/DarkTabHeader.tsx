import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MegaMartLogo } from './MegaMartLogo';

interface DarkTabHeaderProps {
  children?: React.ReactNode;
}

/**
 * Shared espresso-brown brand header matching HomeScreen across primary dark-header tabs.
 */
export const DarkTabHeader: React.FC<DarkTabHeaderProps> = ({ children }) => {
  return (
    <View style={styles.topHeader}>
      <View style={styles.brandRow}>
        <MegaMartLogo variant="dark" />
        <View style={styles.etaPill}>
          <Text style={styles.etaPillText}>10 MINS</Text>
        </View>
      </View>
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  topHeader: {
    backgroundColor: '#362520',
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 11,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(16, 185, 129, 0.25)',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  etaPill: {
    backgroundColor: '#FACC15',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  etaPillText: {
    color: '#0f172a',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
});
