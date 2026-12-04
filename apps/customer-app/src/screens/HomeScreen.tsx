import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Product, Category, formatPaiseToRupees } from '@mymart/shared';
import {
  getActiveCategories,
  getActiveProducts,
  getActivePromotions,
  getStoreSettings,
} from '../lib/api';
import { ProductCard } from '../components/ProductCard';
import { CategoryPill } from '../components/CategoryPill';
import { BannerCarousel } from '../components/BannerCarousel';
import { MegaMartLogo } from '../components/MegaMartLogo';
import { useCartStore } from '../store/cartStore';

interface HomeScreenProps {
  onSelectProduct: (product: Product) => void;
  onOpenSearch: () => void;
  onOpenCart: () => void;
  onSelectCategory: (category: Category) => void;
  onOpenAddressSelector: () => void;
  selectedAddressText: string;
  selectedCategoryId?: string | null;
  onChangeSelectedCategoryId?: (categoryId: string | null) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onSelectProduct,
  onOpenSearch,
  onOpenCart,
  onOpenAddressSelector,
  selectedAddressText,
  selectedCategoryId: controlledCategoryId,
  onChangeSelectedCategoryId,
}) => {
  const { getTotalCount, getSubtotalPaise } = useCartStore();
  const totalCount = getTotalCount();
  const subtotal = getSubtotalPaise();
  const [internalCategoryId, setInternalCategoryId] = useState<string | null>(null);
  const selectedCategoryId =
    controlledCategoryId !== undefined ? controlledCategoryId : internalCategoryId;
  const setSelectedCategoryId = (
    next: string | null | ((prev: string | null) => string | null)
  ) => {
    const resolved = typeof next === 'function' ? next(selectedCategoryId) : next;
    if (onChangeSelectedCategoryId) {
      onChangeSelectedCategoryId(resolved);
    } else {
      setInternalCategoryId(resolved);
    }
  };

  const { data: storeSettings, refetch: refetchSettings } = useQuery({
    queryKey: ['store-settings'],
    queryFn: getStoreSettings,
  });

  const { data: categories, isLoading: loadingCategories, refetch: refetchCategories } = useQuery({
    queryKey: ['active-categories'],
    queryFn: getActiveCategories,
  });

  const { data: promotions, refetch: refetchPromos } = useQuery({
    queryKey: ['active-promotions'],
    queryFn: getActivePromotions,
  });

  const { data: products, isLoading: loadingProducts, refetch: refetchProducts } = useQuery({
    queryKey: ['active-products'],
    queryFn: () => getActiveProducts(),
  });

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetchSettings(), refetchCategories(), refetchPromos(), refetchProducts()]);
    setRefreshing(false);
  };

  const displayedProducts = useMemo(() => {
    const all = products || [];
    if (!selectedCategoryId) {
      return all;
    }
    return all.filter((p) => p.category_id === selectedCategoryId);
  }, [products, selectedCategoryId]);

  const activeCategoryName = useMemo(() => {
    if (!selectedCategoryId) return null;
    return categories?.find((c) => c.id === selectedCategoryId)?.name || 'Category';
  }, [categories, selectedCategoryId]);

  return (
    <View style={styles.container}>
      {/* Unified Espresso Storefront Header matching Mega Mart web preview */}
      <View style={styles.topHeader}>
        {/* Top Row: Mega Mart Logo Badge + Amber 10 MINS Pill */}
        <View style={styles.brandRow}>
          <MegaMartLogo variant="dark" />
          <View style={styles.etaPill}>
            <Text style={styles.etaPillText}>10 MINS</Text>
          </View>
        </View>

        {/* Address Selector Row inside dark header */}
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

        {/* Crisp White Search Input inside dark header */}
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

      {/* Main Scrollable Storefront Body */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Store Closed Banner if applicable */}
        {storeSettings && !storeSettings.is_store_open && (
          <View style={styles.storeClosedBanner}>
            <Text style={styles.storeClosedTitle}>Store Temporarily Closed</Text>
            <Text style={styles.storeClosedText}>
              We are currently not accepting new delivery orders. Browsing is available.
            </Text>
          </View>
        )}

        {/* Vibrant Hero Promo Banner */}
        <BannerCarousel promotions={promotions || []} />

        {/* Explore Categories Horizontal Pill Chips */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionCapsTitle}>EXPLORE CATEGORIES</Text>
            {selectedCategoryId && (
              <TouchableOpacity onPress={() => setSelectedCategoryId(null)}>
                <Text style={styles.clearFilterText}>Clear Filter</Text>
              </TouchableOpacity>
            )}
          </View>

          {loadingCategories ? (
            <ActivityIndicator color="#059669" style={{ marginVertical: 10 }} />
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoriesScroll}
            >
              <CategoryPill
                label="All Items"
                isSelected={selectedCategoryId === null}
                onPress={() => setSelectedCategoryId(null)}
              />
              {categories?.map((cat) => (
                <CategoryPill
                  key={cat.id}
                  category={cat}
                  isSelected={selectedCategoryId === cat.id}
                  onPress={() =>
                    setSelectedCategoryId((prev) => (prev === cat.id ? null : cat.id))
                  }
                />
              ))}
            </ScrollView>
          )}
        </View>

        {/* Featured Groceries 2-Column Grid */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionCapsTitle}>
              {activeCategoryName
                ? `${activeCategoryName.toUpperCase()} (${displayedProducts.length})`
                : `FEATURED GROCERIES (${displayedProducts.length})`}
            </Text>
          </View>

          {loadingProducts ? (
            <ActivityIndicator color="#059669" style={{ marginVertical: 24 }} />
          ) : displayedProducts.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>No products found in this category.</Text>
            </View>
          ) : (
            <View style={styles.productGrid}>
              {displayedProducts.map((prod) => (
                <View key={prod.id} style={styles.gridItem}>
                  <ProductCard
                    product={prod}
                    onPress={() => onSelectProduct(prod)}
                    width="100%"
                  />
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Floating Bottom Cart Bar */}
      {totalCount > 0 && (
        <View style={styles.floatingCartContainer}>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={onOpenCart}
            style={styles.floatingCartBar}
          >
            <View>
              <Text style={styles.cartCountText}>
                {totalCount} {totalCount === 1 ? 'ITEM' : 'ITEMS'}
              </Text>
              <Text style={styles.cartTotalText}>{formatPaiseToRupees(subtotal)}</Text>
            </View>

            <View style={styles.cartActionWrapper}>
              <Text style={styles.cartActionText}>View Cart</Text>
              <Text style={styles.cartArrowText}>→</Text>
            </View>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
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
  scrollContent: {
    paddingBottom: 95,
  },
  storeClosedBanner: {
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    borderRadius: 14,
    padding: 12,
    marginHorizontal: 14,
    marginTop: 12,
  },
  storeClosedTitle: {
    color: '#e11d48',
    fontWeight: '900',
    fontSize: 13,
  },
  storeClosedText: {
    color: '#9f1239',
    fontSize: 11,
    marginTop: 2,
  },
  sectionBlock: {
    marginTop: 14,
  },
  sectionHeaderRow: {
    paddingHorizontal: 14,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionCapsTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.8,
  },
  clearFilterText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#059669',
  },
  categoriesScroll: {
    paddingHorizontal: 14,
    paddingVertical: 2,
  },
  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 10,
  },
  gridItem: {
    width: '50%',
    paddingHorizontal: 4,
  },
  emptyBox: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 12.5,
    color: '#64748b',
    fontWeight: '600',
  },
  floatingCartContainer: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
  },
  floatingCartBar: {
    backgroundColor: '#059669',
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  cartCountText: {
    color: '#dcfce7',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  cartTotalText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
  },
  cartActionWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cartActionText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },
  cartArrowText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
