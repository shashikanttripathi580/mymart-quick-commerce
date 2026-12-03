// Web Audio API + Browser Notification + Vibration helpers for instant admin order alerts

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Unlocks Web Audio on user interaction so background Realtime order chimes can play.
 */
export async function unlockOrderAudio(): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

/**
 * Plays an unmistakable 3-note store chime using Web Audio API (no external audio assets needed).
 */
export async function playNewOrderRing(): Promise<void> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const now = ctx.currentTime;
    const notes = [
      { freq: 880, start: 0, duration: 0.14 },
      { freq: 1174.66, start: 0.16, duration: 0.14 },
      { freq: 1567.98, start: 0.32, duration: 0.3 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.28, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }
  } catch {
    // Browser autoplay policies block audio until the first user click/tap.
  }
}

/**
 * Triggers haptic vibration buzz on supported Android browsers.
 */
export function vibrateForNewOrder(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([220, 100, 220, 100, 360]);
    }
  } catch {
    // Ignore on unsupported browsers
  }
}

/**
 * Requests browser Notification permission if not already decided.
 */
export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'default') {
    try {
      return await Notification.requestPermission();
    } catch {
      return Notification.permission;
    }
  }
  return Notification.permission;
}

/**
 * Displays an OS / Chrome desktop or mobile notification for a newly placed order.
 */
export function showNewOrderBrowserNotification(params: {
  orderId: string;
  orderNumber: string;
  totalText: string;
  customerName?: string;
  onClick?: () => void;
}): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    const body = params.customerName
      ? `${params.customerName} placed an order of ${params.totalText}`
      : `New order received — ${params.totalText}`;

    const notification = new Notification(`New Order ${params.orderNumber}`, {
      body,
      icon: '/logo.png',
      tag: `megamart-order-${params.orderId}`,
      requireInteraction: true,
    });

    notification.onclick = () => {
      window.focus();
      notification.close();
      params.onClick?.();
    };
  } catch {
    // Ignore if Notification constructor fails in restricted contexts
  }
}
