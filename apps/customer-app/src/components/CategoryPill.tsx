import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { Category } from '@mymart/shared';

interface CategoryPillProps {
  category?: Category;
  label?: string;
  isSelected?: boolean;
  onPress: () => void;
}

export const CategoryPill: React.FC<CategoryPillProps> = ({
  category,
  label,
  isSelected = false,
  onPress,
}) => {
  const displayLabel = label ?? category?.name ?? '';

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[styles.pill, isSelected ? styles.pillSelected : styles.pillDefault]}
    >
      {category?.image_url ? (
        <View style={styles.thumbWrapper}>
          <Image
            source={{ uri: category.image_url }}
            style={styles.thumbImage}
            resizeMode="cover"
          />
        </View>
      ) : null}
      <Text
        style={[styles.label, isSelected ? styles.labelSelected : styles.labelDefault]}
        numberOfLines={1}
      >
        {displayLabel}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
    gap: 6,
  },
  pillDefault: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  pillSelected: {
    backgroundColor: '#059669',
    borderWidth: 1,
    borderColor: '#059669',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  thumbWrapper: {
    width: 20,
    height: 20,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#f1f5f9',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
  labelDefault: {
    color: '#334155',
  },
  labelSelected: {
    color: '#ffffff',
  },
});
