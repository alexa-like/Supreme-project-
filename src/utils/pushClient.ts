import { apiUrl } from './api';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function subscribeToWebPush(opts: {
  vapidPublicKey?: string;
  trackingCode?: string;
  customerPhone?: string;
}): Promise<{ ok: boolean; message: string }> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return { ok: false, message: 'Push notifications are not supported in this browser.' };
  }

  if (!opts.vapidPublicKey) {
    return {
      ok: false,
      message: 'Web Push VAPID key is not configured on the server yet. See Operations Launch Kit.',
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { ok: false, message: 'Notification permission was declined.' };
    }

    const registration = await navigator.serviceWorker.ready;
    if (!registration.pushManager) {
      return { ok: false, message: 'Browser push manager unavailable.' };
    }

    const existing = await registration.pushManager.getSubscription();
    const keyArray = urlBase64ToUint8Array(opts.vapidPublicKey);
    const subscription =
      existing ||
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyArray.buffer as ArrayBuffer,
      }));

    const res = await fetch(apiUrl('/api/push/subscribe'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        trackingCode: opts.trackingCode,
        customerPhone: opts.customerPhone,
      }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { ok: false, message: data.error || 'Failed to register push notifications.' };
    }

    return { ok: true, message: 'Order alerts enabled on this device.' };
  } catch {
    return { ok: false, message: 'Could not enable notifications right now.' };
  }
}

interface CapacitorPushPlugin {
  requestPermissions?: () => Promise<{ receive: string }>;
  register?: () => Promise<void>;
  addListener?: (eventName: string, cb: (data: { value?: string }) => void) => void;
}

export async function registerCapacitorPushBridge(): Promise<void> {
  if (typeof window === 'undefined') return;
  const cap = (window as unknown as {
    Capacitor?: { Plugins?: { PushNotifications?: CapacitorPushPlugin } };
  }).Capacitor;
  const plugin = cap?.Plugins?.PushNotifications;
  if (!plugin?.requestPermissions || !plugin?.register) return;

  try {
    const perm = await plugin.requestPermissions();
    if (perm.receive !== 'granted') return;

    plugin.addListener?.('registration', (tokenEvent) => {
      if (!tokenEvent.value) return;
      void fetch(apiUrl('/api/mobile/push-token'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tokenEvent.value }),
      }).catch(() => undefined);
    });

    await plugin.register();
  } catch {
    // Graceful no-op outside native push runtime
  }
}
