import * as webPush from 'web-push';
import type { PushSubscriptionRecord } from '../src/types/domain';
import { normalizePhoneDigits } from '../src/utils/commerce';

export interface PushStatusSummary {
  webPushConfigured: boolean;
  fcmConfigured: boolean;
  vapidPublicKey: string | null;
}

export function getPushConfig(): PushStatusSummary {
  const pub = process.env.VAPID_PUBLIC_KEY?.trim() || null;
  const priv = process.env.VAPID_PRIVATE_KEY?.trim() || null;
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:adebayoyekeen6@gmail.com';
  const fcm = process.env.FCM_SERVER_KEY?.trim() || null;

  const webPushConfigured = Boolean(pub && priv);
  if (webPushConfigured && pub && priv) {
    try {
      webPush.setVapidDetails(subject, pub, priv);
    } catch (err) {
      console.warn('Invalid VAPID configuration:', err);
    }
  }

  return {
    webPushConfigured,
    fcmConfigured: Boolean(fcm),
    vapidPublicKey: pub,
  };
}

export interface PushDispatchResult {
  sent: number;
  failed: number;
  webAttempted: number;
  fcmAttempted: number;
}

async function dispatchToRecords(
  records: PushSubscriptionRecord[],
  payload: { title: string; body: string; url?: string }
): Promise<PushDispatchResult> {
  const config = getPushConfig();
  const fcmServerKey = process.env.FCM_SERVER_KEY?.trim();

  let sent = 0;
  let failed = 0;
  let webAttempted = 0;
  let fcmAttempted = 0;

  for (const sub of records) {
    if (sub.kind === 'web' && sub.endpoint && sub.keys && config.webPushConfigured) {
      webAttempted += 1;
      try {
        await webPush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          JSON.stringify({
            title: payload.title,
            body: payload.body,
            url: payload.url || '/#track-order',
            icon: '/pwa-192x192.png',
          })
        );
        sent += 1;
      } catch {
        failed += 1;
      }
    } else if (sub.kind === 'fcm' && sub.fcmToken && fcmServerKey) {
      fcmAttempted += 1;
      try {
        const res = await fetch('https://fcm.googleapis.com/fcm/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `key=${fcmServerKey}`,
          },
          body: JSON.stringify({
            to: sub.fcmToken,
            notification: {
              title: payload.title,
              body: payload.body,
            },
            data: {
              url: payload.url || '/#track-order',
            },
          }),
        });
        if (res.ok) sent += 1;
        else failed += 1;
      } catch {
        failed += 1;
      }
    }
  }

  return { sent, failed, webAttempted, fcmAttempted };
}

export async function sendOrderStatusPush(
  subscriptions: PushSubscriptionRecord[],
  order: { trackingCode: string; customerPhone: string; status: string; waybillNumber?: string }
): Promise<PushDispatchResult> {
  const targetPhone = normalizePhoneDigits(order.customerPhone);
  const targetCode = order.trackingCode.trim().toUpperCase();

  const matching = subscriptions.filter((sub) => {
    const codeMatch = sub.trackingCode && sub.trackingCode.trim().toUpperCase() === targetCode;
    const phoneMatch = sub.customerPhone && normalizePhoneDigits(sub.customerPhone) === targetPhone;
    return Boolean(codeMatch || phoneMatch);
  });

  if (matching.length === 0) {
    return { sent: 0, failed: 0, webAttempted: 0, fcmAttempted: 0 };
  }

  const body = order.waybillNumber
    ? `Order ${order.trackingCode} is now ${order.status} (Waybill: ${order.waybillNumber}).`
    : `Order ${order.trackingCode} has been updated to ${order.status}.`;

  return dispatchToRecords(matching, {
    title: 'Supreme Talented · Order Update',
    body,
    url: `/?track=${encodeURIComponent(order.trackingCode)}#track-order`,
  });
}

export async function broadcastPush(
  subscriptions: PushSubscriptionRecord[],
  payload: { title: string; body: string; url?: string }
): Promise<PushDispatchResult> {
  return dispatchToRecords(subscriptions, payload);
}
