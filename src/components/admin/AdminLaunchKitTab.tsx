import {
  Bell,
  BookOpen,
  CheckCircle2,
  Database,
  ExternalLink,
  Printer,
  Send,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { StoreSettings } from '../../types/domain';
import { apiUrl, getApiBaseUrl } from '../../utils/api';
import { AdminAppUpdatesPanel } from './AdminAppUpdatesPanel';

interface AdminLaunchKitTabProps {
  adminToken: string;
  storageMode: 'supabase' | 'local';
  settings: StoreSettings;
  pushStats: {
    webCount: number;
    fcmCount: number;
    webPushConfigured: boolean;
    fcmConfigured: boolean;
    androidShaConfigured: boolean;
  };
  onBanner: (message: string) => void;
}

export function AdminLaunchKitTab({
  adminToken,
  storageMode,
  settings,
  pushStats,
  onBanner,
}: AdminLaunchKitTabProps) {
  const [pushTitle, setPushTitle] = useState('Fresh HypertesB Batch Now Available');
  const [pushBody, setPushBody] = useState(
    'Our newly bottled Ogbomoso herbal formulations are ready for 24-hour Lagos and nationwide dispatch.'
  );
  const [pushUrl, setPushUrl] = useState('/#catalog');
  const [sendingPush, setSendingPush] = useState(false);

  const origin =
    getApiBaseUrl() ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://supreme-talented.vercel.app');

  async function handleBroadcastPush(e: FormEvent) {
    e.preventDefault();
    setSendingPush(true);
    try {
      const res = await fetch(apiUrl('/api/admin/push/broadcast'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: pushTitle,
          body: pushBody,
          url: pushUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onBanner(data.error || 'Failed to dispatch push notification.');
        return;
      }
      onBanner(
        `Push broadcast processed across ${data.totalSubscribers} subscriber(s): ${data.sent} sent, ${data.failed} failed.`
      );
    } catch {
      onBanner('Network error dispatching push broadcast.');
    } finally {
      setSendingPush(false);
    }
  }

  return (
    <div className="space-y-6">
      <AdminAppUpdatesPanel adminToken={adminToken} onBanner={onBanner} />

      {/* 1. Push Notification Broadcaster (Web Push VAPID + Android FCM) */}
      <div className="no-print rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2 text-[#143326]">
            <Bell className="h-5 w-5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Web Push & Android FCM Alert Broadcaster
              </h2>
              <p className="text-xs text-slate-500">
                Automatic notifications fire when you update an order status. Use this form for restock or seasonal announcements.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 font-mono-num text-xs">
            <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
              Web Subscribers: {pushStats.webCount}
            </span>
            <span className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
              Android FCM: {pushStats.fcmCount}
            </span>
          </div>
        </div>

        <form onSubmit={handleBroadcastPush} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Notification Title
              </label>
              <input
                type="text"
                required
                value={pushTitle}
                onChange={(e) => setPushTitle(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Target Path</label>
              <input
                type="text"
                value={pushUrl}
                onChange={(e) => setPushUrl(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono-num text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Message</label>
            <textarea
              rows={2}
              required
              value={pushBody}
              onChange={(e) => setPushBody(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              VAPID Web Push:{' '}
              <strong>{pushStats.webPushConfigured ? 'Ready' : 'Add VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY'}</strong>{' '}
              · Android FCM:{' '}
              <strong>{pushStats.fcmConfigured ? 'Ready' : 'Optional FCM_SERVER_KEY'}</strong>
            </p>
            <button
              type="submit"
              disabled={sendingPush}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {sendingPush ? 'Sending...' : 'Send Restock Broadcast'}
            </button>
          </div>
        </form>
      </div>

      {/* 2. Domain, SEO, OpenGraph & Android Readiness Checklist */}
      <div className="no-print grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center gap-2 text-[#143326]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Launch Readiness & Environment Status
            </h2>
          </div>

          <ul className="mt-4 divide-y divide-slate-100 text-xs">
            <li className="flex items-center justify-between gap-4 py-2.5">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-slate-400" />
                <span className="font-medium text-slate-800">Database & Image Storage Mode</span>
              </div>
              <span
                className={`font-semibold ${
                  storageMode === 'supabase' ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {storageMode === 'supabase' ? 'Supabase Connected' : 'Local Preview Storage'}
              </span>
            </li>

            <li className="flex items-center justify-between gap-4 py-2.5">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-slate-400" />
                <span className="font-medium text-slate-800">Web Push (VAPID) Keys</span>
              </div>
              <span
                className={`font-semibold ${
                  pushStats.webPushConfigured ? 'text-emerald-700' : 'text-slate-600'
                }`}
              >
                {pushStats.webPushConfigured ? 'Configured' : 'Set VAPID_* in env'}
              </span>
            </li>

            <li className="flex items-center justify-between gap-4 py-2.5">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-slate-400" />
                <span className="font-medium text-slate-800">Android App Links SHA-256</span>
              </div>
              <span
                className={`font-semibold ${
                  pushStats.androidShaConfigured ? 'text-emerald-700' : 'text-slate-600'
                }`}
              >
                {pushStats.androidShaConfigured ? 'Verified Fingerprint Set' : 'Set ANDROID_APP_SHA256'}
              </span>
            </li>

            <li className="flex items-center justify-between gap-4 py-2.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="font-medium text-slate-800">SEO Sitemap, Robots & App Links</span>
              </div>
              <div className="flex items-center gap-3 font-mono-num">
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#143326] underline"
                >
                  sitemap.xml <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="/robots.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#143326] underline"
                >
                  robots.txt <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="/.well-known/assetlinks.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#143326] underline"
                >
                  assetlinks <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </li>
          </ul>

          <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3 font-mono-num text-[11px] text-slate-700">
            Mobile Sync API: {origin}/api/mobile/bootstrap
          </div>
        </div>

        {/* Social Share OpenGraph Preview Card */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-5">
          <h2 className="text-base font-semibold text-slate-900">WhatsApp & Social Preview</h2>
          <p className="mt-1 text-xs text-slate-500">
            How links appear when shared on WhatsApp, Facebook, or Twitter/X.
          </p>
          <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-[#FAF8F4]">
            <img
              src="/src/assets/images/og_supreme_talented_1797364670882.jpg"
              alt="OpenGraph share preview banner"
              referrerPolicy="no-referrer"
              className="aspect-video w-full object-cover"
            />
            <div className="p-3">
              <p className="font-display text-sm font-semibold text-[#143326]">
                {settings.businessName}
              </p>
              <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{settings.tagline}</p>
              <p className="mt-1 font-mono-num text-[10px] text-slate-400">{origin}</p>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Printable Client & Staff Operations Handover Guide */}
      <div className="print-sheet rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2 text-[#143326]">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Staff Operations & Client Handover Guide
              </h2>
              <p className="text-xs text-slate-500">
                Daily workflow SOP for {settings.businessName} ({settings.contactAddress})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print Handover Guide
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 text-xs text-slate-700 sm:grid-cols-2">
          <div className="rounded-md border border-slate-200 p-4 space-y-1.5">
            <p className="font-semibold text-slate-900">1. Daily Order & Dispatch Routine</p>
            <p>• Check Pending orders in Admin Orders and click WhatsApp Reminder if payment is awaiting confirmation.</p>
            <p>• Change status to Confirmed once paid — stock deducts automatically and logs to Inventory Audit.</p>
            <p>• Enter Courier Name + Waybill Number, mark Dispatched (sends customer push alert), and print Parcel Waybill.</p>
          </div>

          <div className="rounded-md border border-slate-200 p-4 space-y-1.5">
            <p className="font-semibold text-slate-900">2. Catalog, Yoruba Fields & QR Stickers</p>
            <p>• Add categories or bilingual Yoruba titles/usage guides inside the Products tab anytime.</p>
            <p>• Set Cost Price per unit and Low-Stock Threshold to monitor true profit margin and restock warnings.</p>
            <p>• Print 6-up QR stickers to place directly on HypertesB and black soap packaging.</p>
          </div>

          <div className="rounded-md border border-slate-200 p-4 space-y-1.5">
            <p className="font-semibold text-slate-900">3. Production Deployment (Vercel + Supabase)</p>
            <p>• Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_PASSWORD, and run supabase/schema.sql.</p>
            <p>• Optional: Run npx web-push generate-vapid-keys and paste VAPID_* env vars for browser notifications.</p>
          </div>

          <div className="rounded-md border border-slate-200 p-4 space-y-1.5">
            <p className="font-semibold text-slate-900">4. Separate Customer & Admin Android APKs</p>
            <p>• Customer Storefront APK + Play Store AAB (com.supremetalented.spiritualhome) builds via .github/workflows/build-android.yml.</p>
            <p>• Private Admin Console APK-only (com.supremetalented.admin) builds via .github/workflows/build-admin-apk.yml using npm run build:admin.</p>
            <p>• Set BACKEND_API_URL in GitHub Repository Variables (or enter your Vercel URL in-app) and ANDROID_APP_SHA256 for verified App Links.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
