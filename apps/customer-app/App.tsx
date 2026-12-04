import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Platform,
  BackHandler,
  ToastAndroid,
} from 'react-native';
import * as Updates from 'expo-updates';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Product, Category, CustomerAddress } from '@mymart/shared';
import { AuthProvider, useCustomerAuth } from './src/context/AuthContext';
import { useCartStore } from './src/store/cartStore';
import { getCustomerAddresses } from './src/lib/api';

// Screens & Modals
import { HomeScreen } from './src/screens/HomeScreen';
import { CategoriesScreen } from './src/screens/CategoriesScreen';
import { CartScreen } from './src/screens/CartScreen';
import { OrdersListScreen } from './src/screens/OrdersListScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ProductDetailModal } from './src/screens/ProductDetailModal';
import { SearchScreen } from './src/screens/SearchScreen';
import { CheckoutScreen } from './src/screens/CheckoutScreen';
import { OrderTrackingScreen } from './src/screens/OrderTrackingScreen';
import { AddressManageModal } from './src/screens/AddressManageModal';
import { AuthModal } from './src/screens/AuthModal';
import { DarkTabHeader } from './src/components/DarkTabHeader';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 30, // 30 seconds
      retry: 1,
    },
  },
});

type TabType = 'home' | 'categories' | 'cart' | 'orders' | 'profile';

const CACHED_ADDRESS_KEY = 'mymart-active-address';

export function CustomerApp() {
  const [activeTab, setActiveTab] = useState<TabType>('home');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [checkoutScreenOpen, setCheckoutScreenOpen] = useState(false);
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(null);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [selectedCategoryFromHome, setSelectedCategoryFromHome] = useState<Category | null>(null);
  const [selectedAddress, setSelectedAddress] = useState<CustomerAddress | null>(null);
  const [cachedAddress, setCachedAddress] = useState<CustomerAddress | null>(null);
  const [cacheLoaded, setCacheLoaded] = useState(false);
  const [homeCategoryId, setHomeCategoryId] = useState<string | null>(null);

  const tabHistoryRef = useRef<TabType[]>(['home']);
  const lastBackPressRef = useRef<number>(0);
  const addressModalBackRef = useRef<(() => boolean) | null>(null);
  const backActionRef = useRef<() => boolean>(() => false);

  const { getTotalCount } = useCartStore();
  const cartTotalCount = getTotalCount();
  const { isAuthenticated, loading: authLoading } = useCustomerAuth();

  const { data: savedAddresses, isLoading: addressesLoading } = useQuery({
    queryKey: ['customer-addresses'],
    queryFn: getCustomerAddresses,
    enabled: isAuthenticated,
  });

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(CACHED_ADDRESS_KEY)
      .then((raw) => {
        if (mounted && raw) {
          setCachedAddress(JSON.parse(raw) as CustomerAddress);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setCacheLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      setSelectedAddress(null);
      setCachedAddress(null);
      void AsyncStorage.removeItem(CACHED_ADDRESS_KEY);
    }
  }, [authLoading, isAuthenticated]);

  const resolvedSelected =
    selectedAddress && savedAddresses
      ? savedAddresses.find((a) => a.id === selectedAddress.id) || null
      : selectedAddress;

  const liveAddress =
    resolvedSelected ||
    (isAuthenticated
      ? savedAddresses?.find((a) => a.is_default) || savedAddresses?.[0] || null
      : null);

  useEffect(() => {
    if (!authLoading && isAuthenticated && !addressesLoading) {
      if (liveAddress) {
        setCachedAddress(liveAddress);
        void AsyncStorage.setItem(CACHED_ADDRESS_KEY, JSON.stringify(liveAddress));
      } else {
        setCachedAddress(null);
        void AsyncStorage.removeItem(CACHED_ADDRESS_KEY);
      }
    }
  }, [authLoading, isAuthenticated, addressesLoading, liveAddress]);

  const activeAddress =
    !authLoading && isAuthenticated && !addressesLoading
      ? liveAddress
      : isAuthenticated || authLoading
      ? cachedAddress
      : null;
  const isAddressResolving = !cacheLoaded || authLoading || (isAuthenticated && addressesLoading);
  const addressHeaderText = activeAddress
    ? `${activeAddress.area}, ${activeAddress.city} - ${activeAddress.pincode}`
    : isAddressResolving
    ? 'Loading delivery address...'
    : isAuthenticated
    ? 'Tap to add delivery address'
    : 'Indiranagar, Bengaluru - 560038';

  // Immediately fetch & apply new EAS OTA updates on launch so UI fixes show up right away
  useEffect(() => {
    let active = true;
    const syncOtaUpdate = async () => {
      if (__DEV__ || !Updates.isEnabled) return;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (active && result.isAvailable) {
          await Updates.fetchUpdateAsync();
          if (active) {
            await Updates.reloadAsync();
          }
        }
      } catch {
        // Ignore offline/update check failures silently
      }
    };
    void syncOtaUpdate();
    return () => {
      active = false;
    };
  }, []);

  const navigateToTab = (tab: TabType) => {
    setSearchModalOpen(false);
    setCheckoutScreenOpen(false);
    setTrackingOrderId(null);

    if (tab === 'home') {
      if (activeTab === 'home') {
        setHomeCategoryId(null);
      }
      tabHistoryRef.current = ['home'];
      setActiveTab('home');
      return;
    }

    if (tab !== activeTab) {
      const stack = tabHistoryRef.current;
      if (stack[stack.length - 1] !== tab) {
        tabHistoryRef.current = [...stack.slice(-29), tab];
      }
      setActiveTab(tab);
    }
  };

  backActionRef.current = () => {
    if (authModalOpen) {
      setAuthModalOpen(false);
      return true;
    }

    if (addressModalOpen) {
      if (addressModalBackRef.current?.()) {
        return true;
      }
      setAddressModalOpen(false);
      return true;
    }

    if (selectedProduct) {
      setSelectedProduct(null);
      return true;
    }

    if (searchModalOpen) {
      setSearchModalOpen(false);
      return true;
    }

    if (checkoutScreenOpen) {
      setCheckoutScreenOpen(false);
      return true;
    }

    if (trackingOrderId) {
      setTrackingOrderId(null);
      return true;
    }

    if (tabHistoryRef.current.length > 1) {
      tabHistoryRef.current = tabHistoryRef.current.slice(0, -1);
      const prevTab = tabHistoryRef.current[tabHistoryRef.current.length - 1] || 'home';
      setActiveTab(prevTab);
      return true;
    }

    if (activeTab !== 'home') {
      tabHistoryRef.current = ['home'];
      setActiveTab('home');
      return true;
    }

    if (homeCategoryId !== null) {
      setHomeCategoryId(null);
      return true;
    }

    const now = Date.now();
    if (now - lastBackPressRef.current < 2000) {
      return false;
    }

    lastBackPressRef.current = now;
    if (Platform.OS === 'android') {
      ToastAndroid.show('Press back again to exit', ToastAndroid.SHORT);
    }
    return true;
  };

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () =>
      backActionRef.current()
    );
    return () => subscription.remove();
  }, []);

  const handleSelectCategory = (cat: Category) => {
    setSelectedCategoryFromHome(cat);
    navigateToTab('categories');
  };

  const handleOrderPlaced = (orderId: string, _orderNumber: string) => {
    setSearchModalOpen(false);
    setCheckoutScreenOpen(false);
    tabHistoryRef.current = ['home', 'orders'];
    setActiveTab('orders');
    setTrackingOrderId(orderId);
  };

  const isDarkHeaderVisible =
    activeTab !== 'categories' &&
    !searchModalOpen &&
    !checkoutScreenOpen &&
    !trackingOrderId;

  return (
    <SafeAreaView style={[styles.safeArea, isDarkHeaderVisible && styles.safeAreaDarkHeader]}>
      <StatusBar
        barStyle={isDarkHeaderVisible ? 'light-content' : 'dark-content'}
        backgroundColor={isDarkHeaderVisible ? '#362520' : '#ffffff'}
        translucent={false}
      />
      <View style={styles.container}>
        {/* Shared Espresso Storefront Header down through Search on Home, Cart, Orders, Profile */}
        {isDarkHeaderVisible && (
          <DarkTabHeader
            selectedAddressText={addressHeaderText}
            onOpenAddressSelector={() => setAddressModalOpen(true)}
            onOpenSearch={() => setSearchModalOpen(true)}
          />
        )}

        {/* Main Content Area (Active Tab, or Search / Checkout / Tracking above the bottom Tab Bar) */}
        <View style={styles.content}>
          {searchModalOpen ? (
            <SearchScreen
              onClose={() => setSearchModalOpen(false)}
              onSelectProduct={(p) => {
                setSelectedProduct(p);
              }}
            />
          ) : checkoutScreenOpen ? (
            <CheckoutScreen
              onBack={() => setCheckoutScreenOpen(false)}
              onOrderPlaced={handleOrderPlaced}
              onManageAddresses={() => setAddressModalOpen(true)}
              onRequireAuth={() => setAuthModalOpen(true)}
            />
          ) : trackingOrderId ? (
            <OrderTrackingScreen
              orderId={trackingOrderId}
              onBackToHome={() => {
                setTrackingOrderId(null);
                setActiveTab('home');
              }}
            />
          ) : (
            <>
              {activeTab === 'home' && (
                <HomeScreen
                  onSelectProduct={(p) => setSelectedProduct(p)}
                  onOpenCart={() => navigateToTab('cart')}
                  onSelectCategory={handleSelectCategory}
                  selectedCategoryId={homeCategoryId}
                  onChangeSelectedCategoryId={setHomeCategoryId}
                />
              )}

              {activeTab === 'categories' && (
                <CategoriesScreen
                  initialCategoryId={selectedCategoryFromHome?.id}
                  onSelectProduct={(p) => setSelectedProduct(p)}
                  onOpenCart={() => navigateToTab('cart')}
                />
              )}

              {activeTab === 'cart' && (
                <CartScreen
                  onProceedToCheckout={() => setCheckoutScreenOpen(true)}
                  onExploreProducts={() => navigateToTab('home')}
                />
              )}

              {activeTab === 'orders' && (
                <OrdersListScreen
                  onTrackOrder={(id) => setTrackingOrderId(id)}
                  onExploreProducts={() => navigateToTab('home')}
                  onOpenCart={() => navigateToTab('cart')}
                  onOpenAuth={() => setAuthModalOpen(true)}
                />
              )}

              {activeTab === 'profile' && (
                <ProfileScreen
                  onOpenOrders={() => navigateToTab('orders')}
                  onOpenAddresses={() => setAddressModalOpen(true)}
                  onOpenAuth={() => setAuthModalOpen(true)}
                />
              )}
            </>
          )}
        </View>

        {/* Bottom Tab Bar — always anchored at the bottom */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigateToTab('home')}
            style={styles.tabItem}
          >
            <Text style={[styles.tabIcon, activeTab === 'home' && styles.tabIconActive]}>
              🏠
            </Text>
            <Text style={[styles.tabLabel, activeTab === 'home' && styles.tabLabelActive]}>
              Home
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigateToTab('categories')}
            style={styles.tabItem}
          >
            <Text style={[styles.tabIcon, activeTab === 'categories' && styles.tabIconActive]}>
              🏷️
            </Text>
            <Text
              style={[styles.tabLabel, activeTab === 'categories' && styles.tabLabelActive]}
            >
              Categories
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigateToTab('cart')}
            style={styles.tabItem}
          >
            <View style={styles.cartTabIconWrapper}>
              <Text style={[styles.tabIcon, activeTab === 'cart' && styles.tabIconActive]}>
                🛒
              </Text>
              {cartTotalCount > 0 && (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeText}>{cartTotalCount}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.tabLabel, activeTab === 'cart' && styles.tabLabelActive]}>
              Cart
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigateToTab('orders')}
            style={styles.tabItem}
          >
            <Text style={[styles.tabIcon, activeTab === 'orders' && styles.tabIconActive]}>
              📦
            </Text>
            <Text style={[styles.tabLabel, activeTab === 'orders' && styles.tabLabelActive]}>
              Orders
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigateToTab('profile')}
            style={styles.tabItem}
          >
            <Text style={[styles.tabIcon, activeTab === 'profile' && styles.tabIconActive]}>
              👤
            </Text>
            <Text style={[styles.tabLabel, activeTab === 'profile' && styles.tabLabelActive]}>
              Profile
            </Text>
          </TouchableOpacity>
        </View>

        {/* True Bottom-Sheet Overlay Modals (position: 'absolute' over entire screen) */}
        {selectedProduct && (
          <ProductDetailModal
            product={selectedProduct}
            onClose={() => setSelectedProduct(null)}
            onOpenCart={() => {
              setSelectedProduct(null);
              navigateToTab('cart');
            }}
          />
        )}

        {/* Address Manage Modal */}
        {addressModalOpen && (
          <AddressManageModal
            onClose={() => setAddressModalOpen(false)}
            onSelectAddress={(addr) => {
              setSelectedAddress(addr);
              setAddressModalOpen(false);
            }}
            backHandlerRef={addressModalBackRef}
          />
        )}

        {/* Authentication Modal */}
        {authModalOpen && (
          <AuthModal
            onClose={() => setAuthModalOpen(false)}
            onSuccess={() => setAuthModalOpen(false)}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CustomerApp />
      </AuthProvider>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  safeAreaDarkHeader: {
    backgroundColor: '#362520',
  },
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  content: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    height: 60,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'space-around',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 8,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  tabIcon: {
    fontSize: 20,
    marginBottom: 2,
  },
  tabIconActive: {
    transform: [{ scale: 1.15 }],
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94a3b8',
  },
  tabLabelActive: {
    color: '#16a34a',
    fontWeight: '900',
  },
  cartTabIconWrapper: {
    position: 'relative',
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -10,
    backgroundColor: '#16a34a',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
  },
});
