import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MegaMartLogo } from './MegaMartLogo';

interface DarkTabHeaderProps {
  selectedAddressText: string;
  onOpenAddressSelector: () => void;
  onOpenSearch: () => void;
}

/**
 * Shared espresso-brown brand header (logo, 10 MINS badge, delivery address, and search bar)
 * shown on Home, Cart, Orders, and Profile tabs.
 */
export const DarkTabHeader: React.FC<DarkTabHeaderProps> = ({
  selectedAddressText,
  onOpenAddressSelector,
  onOpenSearch,
}) => {
  return (
    <View style={styles.topHeader}>
      {/* Top Row: Mega Mart Logo Badge + Amber 10 MINS Pill */}
      <View style={styles.brandRow}>
        <MegaMartLogo variant="dark" />
        <View style={styles.etaPill}>
          <Text style={styles.etaPillText}>10 MINS</Text>
        </View>
      </View>

      {/* Address Selector Row */}
      <TouchableOpacity
        onPress={onOpenAddressSelector}
        activeOpacity={0.8}
        style={styles.addressRow}
      >
        <Text style={styles.addressPin}>📍</Text>
        <Text style={styles.addressText} numberOfLines={1}>
          {selectedAddressText || 'Indiranagar, Bengaluru - 560038'}
        </Text>
        <Text style={styles.addressChevron}>›</Text>
      </TouchableOpacity>

      {/* Crisp White Search Input */}
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={onOpenSearch}
        style={styles.searchBar}
      >
        <Text style={styles.searchIcon}>🔍</Text>
        <Text style={styles.searchPlaceholder}>
          Search for &apos;milk&apos;, &apos;chips&apos;, &apos;apples&apos;...
        </Text>
      </TouchableOpacity>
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
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
    marginBottom: 8,
    gap: 5,
  },
  addressPin: {
    fontSize: 12,
  },
  addressText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
    maxWidth: '82%',
  },
  addressChevron: {
    color: '#CBD5E1',
    fontSize: 15,
    fontWeight: '700',
    marginLeft: 2,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  searchIcon: {
    fontSize: 14,
    marginRight: 8,
  },
  searchPlaceholder: {
    color: '#94a3b8',
    fontSize: 12.5,
    fontWeight: '500',
  },
});
