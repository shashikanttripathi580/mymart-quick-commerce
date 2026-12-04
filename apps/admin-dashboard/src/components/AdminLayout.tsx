import React, { useState, useEffect, useRef, useCallback } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Layers,
  Tags,
  Sparkles,
  Settings,
  LogOut,
  Menu,
  X,
  Store,
  ChevronRight,
  ShieldCheck,
  Zap,
  Smartphone,
  Bell,
  BellOff,
  ArrowRight,
} from 'lucide-react';
import { Order, formatPaiseToRupees } from '@mymart/shared';
import { useAuth } from '../context/AuthContext';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  getStoreSettings,
  updateStoreSettings,
  getOrders,
  subscribeToOrders,
} from '../lib/api';
import {
  unlockOrderAudio,
  playNewOrderRing,
  vibrateForNewOrder,
  requestBrowserNotificationPermission,
  showNewOrderBrowserNotification,
} from '../lib/order-alerts';
import { MegaMartLogo } from './MegaMartLogo';

export const AdminLayout: React.FC = () => {
  const { profile, logout, isDemoMode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isStoreOpen, setIsStoreOpen] = useState(true);
  const [isTogglingStore, setIsTogglingStore] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(true);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    return localStorage.getItem('megamart_sound_alerts') !== 'false';
  });
  const [alertQueue, setAlertQueue] = useState<Order[]>([]);
  const seenOrderIdsRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Live count of unconfirmed ('placed') orders for sidebar badge
  const { data: placedOrders = [] } = useQuery({
    queryKey: ['orders', 'placed'],
    queryFn: () => getOrders('placed'),
    refetchInterval: 30000,
  });
  const placedCount = placedOrders.length;

  useEffect(() => {
    placedOrders.forEach((o) => seenOrderIdsRef.current.add(o.id));
  }, [placedOrders]);

  // Silently unlock Web Audio on first click/tap anywhere in the dashboard
  useEffect(() => {
    const handleFirstInteraction = () => {
      if (soundEnabledRef.current) {
        void unlockOrderAudio();
      }
    };
    window.addEventListener('pointerdown', handleFirstInteraction, { once: true });
    return () => window.removeEventListener('pointerdown', handleFirstInteraction);
  }, []);

  useEffect(() => {
    getStoreSettings()
      .then((settings) => {
        setIsStoreOpen(settings.is_store_open);
      })
      .catch(console.error);

    if (isSupabaseConfigured && !isDemoMode) {
      const channel = supabase.channel('system_status');
      channel.subscribe((status) => {
        setRealtimeConnected(status === 'SUBSCRIBED');
      });
      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [isDemoMode]);

  const handleToggleSoundAlerts = async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    localStorage.setItem('megamart_sound_alerts', String(next));
    if (next) {
      await unlockOrderAudio();
      await requestBrowserNotificationPermission();
      await playNewOrderRing();
    }
  };

  const dismissAlert = useCallback((orderId: string) => {
    setAlertQueue((prev) => prev.filter((o) => o.id !== orderId));
  }, []);

  const handleViewAlertOrder = useCallback(
    (orderId: string) => {
      dismissAlert(orderId);
      navigate(`/orders?id=${orderId}`);
    },
    [dismissAlert, navigate]
  );

  // Global Realtime listener for new customer orders across all admin pages
  useEffect(() => {
    const unsubscribe = subscribeToOrders(
      (newOrder) => {
        queryClient.invalidateQueries({ queryKey: ['orders'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });

        if (!newOrder?.id || seenOrderIdsRef.current.has(newOrder.id)) {
          return;
        }
        seenOrderIdsRef.current.add(newOrder.id);

        setAlertQueue((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)]);

        if (soundEnabledRef.current) {
          void playNewOrderRing();
          vibrateForNewOrder();
        }

        const customerName =
          typeof newOrder.address_snapshot === 'object' && newOrder.address_snapshot
            ? (newOrder.address_snapshot as { full_name?: string; recipient_name?: string })
                .full_name ||
              (newOrder.address_snapshot as { recipient_name?: string }).recipient_name
            : undefined;

        showNewOrderBrowserNotification({
          orderId: newOrder.id,
          orderNumber: newOrder.order_number || 'New Order',
          totalText: formatPaiseToRupees(newOrder.total_paise || 0),
          customerName,
          onClick: () => handleViewAlertOrder(newOrder.id),
        });
      },
      (updatedOrder) => {
        queryClient.invalidateQueries({ queryKey: ['orders'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });

        if (updatedOrder?.id && updatedOrder.order_status !== 'placed') {
          setAlertQueue((prev) => prev.filter((o) => o.id !== updatedOrder.id));
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [queryClient, handleViewAlertOrder]);

  // Repeat chime & vibrate every 8s while unacknowledged new orders remain
  useEffect(() => {
    if (alertQueue.length === 0 || !soundEnabled) return;

    const interval = window.setInterval(() => {
      void playNewOrderRing();
      vibrateForNewOrder();
    }, 8000);

    return () => window.clearInterval(interval);
  }, [alertQueue.length, soundEnabled]);

  // Flash browser tab title when new orders are waiting
  useEffect(() => {
    const baseTitle = 'Mega Mart - Owner & Admin Dashboard';
    if (alertQueue.length === 0) {
      document.title = baseTitle;
      return;
    }

    let toggle = false;
    const timer = window.setInterval(() => {
      toggle = !toggle;
      document.title = toggle
        ? `(${alertQueue.length}) NEW ORDER! - Mega Mart`
        : baseTitle;
    }, 1000);

    return () => {
      window.clearInterval(timer);
      document.title = baseTitle;
    };
  }, [alertQueue.length]);

  const handleToggleStore = async () => {
    setIsTogglingStore(true);
    try {
      const newStatus = !isStoreOpen;
      await updateStoreSettings({ is_store_open: newStatus });
      setIsStoreOpen(newStatus);
    } catch (err) {
      console.error('Failed to toggle store status:', err);
    } finally {
      setIsTogglingStore(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/', label: 'Overview', icon: LayoutDashboard, exact: true },
    { to: '/orders', label: 'Orders', icon: ShoppingBag, badge: placedCount },
    { to: '/products', label: 'Products', icon: Package },
    { to: '/categories', label: 'Categories', icon: Tags },
    { to: '/inventory', label: 'Inventory', icon: Layers },
    { to: '/offers', label: 'Offers & Banners', icon: Sparkles },
    { to: '/settings', label: 'Store Settings', icon: Settings },
    { to: '/customer-preview', label: 'Customer App', icon: Smartphone },
  ];

  const latestAlert = alertQueue[0];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar for Desktop */}
      <aside className="hidden md:flex flex-col w-64 bg-slate-900 text-white flex-shrink-0 md:sticky md:top-0 md:h-screen overflow-hidden border-r border-slate-800">
        {/* Brand Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <MegaMartLogo size="md" variant="dark" />
            <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
              Owner
            </span>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 min-h-0 px-3 py-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.exact}
              className={({ isActive }) =>
                `flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl font-medium text-sm transition-all ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`
              }
            >
              <div className="flex items-center gap-3">
                <item.icon className="w-4 h-4 flex-shrink-0" />
                <span>{item.label}</span>
              </div>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="px-2 py-0.5 text-[11px] font-extrabold rounded-full bg-rose-500 text-white animate-pulse">
                  {item.badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Store Open/Close Switch in Sidebar */}
        <div className="px-3.5 py-3 mx-3 mb-2.5 rounded-xl bg-slate-800/80 border border-slate-700/60 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Store className="w-4 h-4 text-slate-400" />
              <span className="text-xs font-semibold text-slate-300">Store Status</span>
            </div>
            <button
              onClick={handleToggleStore}
              disabled={isTogglingStore}
              className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                isStoreOpen ? 'bg-emerald-500' : 'bg-slate-600'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  isStoreOpen ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Current:</span>
            <span
              className={`font-bold ${
                isStoreOpen ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {isStoreOpen ? 'Accepting Orders' : 'Store Closed'}
            </span>
          </div>
        </div>

        {/* User Info & Logout */}
        <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between bg-slate-950/40 flex-shrink-0">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 rounded-full bg-emerald-700 text-white flex items-center justify-center font-bold text-xs uppercase flex-shrink-0">
              {profile?.full_name?.charAt(0) || 'A'}
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-semibold text-white truncate">
                {profile?.full_name || 'Admin'}
              </p>
              <p className="text-[11px] text-slate-400 truncate flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-400" /> Owner Account
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Log Out"
            className="p-2 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-8 flex items-center justify-between sticky top-0 z-30 shadow-xs">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-6 h-6" />
            </button>

            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-500">
              <span className="text-slate-400">Mega Mart Dashboard</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
              <span className="text-slate-800 font-semibold capitalize">
                {location.pathname.replace('/', '') || 'Overview'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 md:gap-3">
            {/* Sound & Browser Alerts Toggle */}
            <button
              type="button"
              onClick={handleToggleSoundAlerts}
              title={
                soundEnabled
                  ? 'Order sound & popup alerts enabled (click to mute or test)'
                  : 'Order sound alerts muted (click to enable)'
              }
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border transition ${
                soundEnabled
                  ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                  : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
              }`}
            >
              {soundEnabled ? (
                <Bell className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <BellOff className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? 'Order Alerts On' : 'Alerts Muted'}
              </span>
            </button>

            {/* View Customer App Live Link */}
            <NavLink
              to="/customer-preview"
              target="_blank"
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition shadow-sm"
              title="Open Customer Mobile App View in new tab"
            >
              <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
              <span>Customer App</span>
            </NavLink>

            {/* Realtime Connection Status Pill */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                realtimeConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              <span className="relative flex h-2 w-2">
                {realtimeConnected && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                )}
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    realtimeConnected ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                ></span>
              </span>
              <span className="hidden sm:inline">
                {realtimeConnected ? 'Supabase Realtime Live' : 'Reconnecting...'}
              </span>
              <span className="sm:hidden">{realtimeConnected ? 'Live' : '...'}</span>
            </div>

            {/* Demo Mode Badge if active */}
            {isDemoMode && (
              <span className="text-xs font-bold bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full border border-amber-300 flex items-center gap-1">
                <Zap className="w-3 h-3 text-amber-600" /> Demo Mode
              </span>
            )}

            {/* Mobile Store Status Pill */}
            <button
              onClick={handleToggleStore}
              disabled={isTogglingStore}
              className={`md:hidden px-2.5 py-1 rounded-full text-xs font-bold border flex items-center gap-1 ${
                isStoreOpen
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                  : 'bg-rose-50 text-rose-700 border-rose-300'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isStoreOpen ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
              {isStoreOpen ? 'Open' : 'Closed'}
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 md:p-8 overflow-y-auto">
          <Outlet />
        </main>
      </div>

      {/* Floating New Order Alert Popup Card (works on every admin page) */}
      {latestAlert && (
        <div className="fixed top-20 right-4 left-4 sm:left-auto sm:w-96 z-50 bg-slate-900 text-white rounded-2xl shadow-2xl border-2 border-emerald-500 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0 animate-pulse">
                <Bell className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400">
                  New Order Arrived {alertQueue.length > 1 ? `(+${alertQueue.length - 1} more)` : ''}
                </p>
                <p className="text-base font-black text-white">
                  {latestAlert.order_number} • {formatPaiseToRupees(latestAlert.total_paise || 0)}
                </p>
              </div>
            </div>
            <button
              onClick={() => dismissAlert(latestAlert.id)}
              title="Silence & dismiss"
              className="p-1 text-slate-400 hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              onClick={() => handleViewAlertOrder(latestAlert.id)}
              className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition"
            >
              <span>View &amp; Accept Order</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => dismissAlert(latestAlert.id)}
              className="py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Mobile Sidebar Modal */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative flex flex-col w-72 bg-slate-900 text-white h-full z-10 p-4">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <MegaMartLogo size="sm" variant="dark" />
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            <nav className="flex-1 min-h-0 py-4 space-y-1.5 overflow-y-auto">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.exact}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm transition-all ${
                      isActive
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`
                  }
                >
                  <div className="flex items-center gap-3">
                    <item.icon className="w-5 h-5" />
                    <span>{item.label}</span>
                  </div>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="px-2 py-0.5 text-[11px] font-extrabold rounded-full bg-rose-500 text-white">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>
            <div className="pt-4 border-t border-slate-800">
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-rose-400 hover:bg-slate-800 rounded-xl transition"
              >
                <LogOut className="w-4 h-4" /> Log Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
