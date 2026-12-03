import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';
import { Promotion } from '@mymart/shared';

interface BannerCarouselProps {
  promotions: Promotion[];
  onSelectPromotion?: (promo: Promotion) => void;
}

const { width } = Dimensions.get('window');
const CARD_WIDTH = width - 28;

const GRADIENT_THEMES = [
  { base: '#F97316', left: '#F59E0B', right: '#EC4899' },
  { base: '#059669', left: '#10B981', right: '#0EA5E9' },
  { base: '#7C3AED', left: '#6366F1', right: '#EC4899' },
];

export const BannerCarousel: React.FC<BannerCarouselProps> = ({
  promotions,
  onSelectPromotion,
}) => {
  const slides =
    promotions && promotions.length > 0
      ? promotions.map((p, idx) => ({
          id: p.id,
          tag: idx === 0 ? 'FREE DELIVERY ₹249+' : 'LIMITED TIME OFFER',
          title: p.title,
          subtitle: p.description || 'Up to 30% off fresh staples, dairy & snacks.',
          emoji: idx === 0 ? '🥦🍎🥛' : '🛒✨🍎',
          promo: p,
        }))
      : [
          {
            id: 'default-hero',
            tag: 'FREE DELIVERY ₹249+',
            title: 'Super Saver Grocery Week',
            subtitle: 'Up to 30% off fresh staples, dairy & snacks.',
            emoji: '🥦🍎🥛',
            promo: undefined,
          },
        ];

  return (
    <ScrollView
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      snapToInterval={CARD_WIDTH + 12}
      decelerationRate="fast"
      contentContainerStyle={styles.container}
    >
      {slides.map((slide, idx) => {
        const theme = GRADIENT_THEMES[idx % GRADIENT_THEMES.length];
        return (
          <TouchableOpacity
            key={slide.id}
            activeOpacity={0.92}
            onPress={() => slide.promo && onSelectPromotion && onSelectPromotion(slide.promo)}
            style={[
              styles.card,
              {
                backgroundColor: theme.base,
                marginRight: idx === slides.length - 1 ? 0 : 12,
              },
            ]}
          >
            {/* Multi-stop pure RN gradient glow layers (OTA-safe, zero native deps) */}
            <View style={[styles.leftGlow, { backgroundColor: theme.left }]} />
            <View style={[styles.rightGlow, { backgroundColor: theme.right }]} />

            <View style={styles.textBlock}>
              <View style={styles.tagPill}>
                <Text style={styles.tagText}>{slide.tag}</Text>
              </View>
              <Text style={styles.title} numberOfLines={2}>
                {slide.title}
              </Text>
              <Text style={styles.subtitle} numberOfLines={2}>
                {slide.subtitle}
              </Text>
            </View>

            <Text style={styles.emojiArt}>{slide.emoji}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 6,
  },
  card: {
    width: CARD_WIDTH,
    minHeight: 118,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 15,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  leftGlow: {
    position: 'absolute',
    top: -30,
    left: -20,
    width: '55%',
    height: 190,
    borderRadius: 90,
    opacity: 0.65,
  },
  rightGlow: {
    position: 'absolute',
    top: -20,
    right: -24,
    width: '52%',
    height: 185,
    borderRadius: 90,
    opacity: 0.78,
  },
  textBlock: {
    maxWidth: '72%',
    zIndex: 2,
  },
  tagPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 6,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 17,
    fontWeight: '900',
    color: '#ffffff',
    lineHeight: 21,
  },
  subtitle: {
    fontSize: 11.5,
    color: '#FFF7ED',
    fontWeight: '600',
    marginTop: 4,
    lineHeight: 16,
  },
  emojiArt: {
    position: 'absolute',
    right: 12,
    bottom: 10,
    fontSize: 32,
    zIndex: 2,
  },
});
