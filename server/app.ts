import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AiProviderType,
  AppTarget,
  AssistantHistoryTurn,
  ConsultationStatus,
  InventoryLog,
  LanguageCode,
  OrderItem,
  OrderStatus,
} from '../src/types/domain';
import {
  computeAnalyticsSummary,
  computeCustomerCrm,
  computeProductRatingStats,
  isValidPhoneInput,
  normalizePhoneDigits,
  sanitizeProductForPublic,
  sanitizeSlug,
} from '../src/utils/commerce';
import {
  fetchModelsForEndpoint,
  generateAdminProductAssist,
  routeAssistantChat,
  sanitizeProviderForAdmin,
  testAiProviderConnection,
  validateSafeProviderBaseUrl,
} from './aiRouter';
import {
  createSessionToken,
  hashPassword,
  verifyPassword,
  verifyPlainEnvPassword,
  verifySessionToken,
} from './auth';
import {
  checkAppUpdateForTarget,
  isSafeApkUrl,
  isValidGithubRepo,
  resolveEffectiveUpdatesConfig,
} from './appUpdates';
import { broadcastPush, getPushConfig, sendOrderStatusPush } from './push';
import { isSupabaseConfigured, store, UPLOADS_DIR } from './store';

const VALID_ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Dispatched',
  'Delivered',
  'Cancelled',
];

const VALID_CONSULTATION_STATUSES: ConsultationStatus[] = [
  'New',
  'Reviewed',
  'Scheduled',
  'Completed',
];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function resolveSiteBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/+$/, '');
  }
  const host = req.get('host');
  if (host) {
    return `${req.protocol}://${host}`;
  }
  return 'http://localhost:3000';
}

function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/') || trimmed.startsWith('/uploads/') || trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Unauthorized: Admin session required.' });
    return;
  }
  (req as Request & { adminEmail?: string }).adminEmail = payload.email;
  next();
}

export function createExpressApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '7mb' }));

  // Permissive CORS for Web & Android Capacitor client apps
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Normalize incoming URLs across standard Express server, Vercel Serverless, and rewrites
  app.use((req, _res, next) => {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const vercelPathParam = parsedUrl.searchParams.get('__vercel_path');

    if (vercelPathParam && vercelPathParam.startsWith('/')) {
      parsedUrl.searchParams.delete('__vercel_path');
      const remainingSearch = parsedUrl.searchParams.toString();
      req.url = `${vercelPathParam}${remainingSearch ? `?${remainingSearch}` : ''}`;
    } else {
      const originalHeaderPath =
        (req.headers['x-rewrite-url'] as string) ||
        (req.headers['x-original-url'] as string) ||
        (req.headers['x-forwarded-uri'] as string) ||
        '';

      if (originalHeaderPath && originalHeaderPath.startsWith('/')) {
        const cleanHeaderPath = originalHeaderPath.split('?')[0];
        req.url = `${cleanHeaderPath}${parsedUrl.search}`;
      }
    }

    // Clean up any accidental /api/index.ts or /api/index prefixes
    req.url = req.url.replace(/^\/api\/index(?:\.ts|\.js)?/, '/api');

    next();
  });

  // Base API health/ping route
  app.get('/api', (_req, res) => {
    res.json({
      name: 'Supreme Talented API',
      status: 'online',
      storageMode: isSupabaseConfigured() ? 'supabase' : 'local',
      timestamp: new Date().toISOString(),
    });
  });

  // Serve local uploaded images safely when Supabase Storage is not configured
  app.get('/uploads/:filename', (req, res) => {
    const cleanName = path.basename(String(req.params.filename || ''));
    if (!cleanName || cleanName !== req.params.filename) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }
    const target = path.resolve(UPLOADS_DIR, cleanName);
    if (!target.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(target)) {
      res.status(404).json({ error: 'Image not found' });
      return;
    }
    res.sendFile(target);
  });

  // Dynamic SEO Sitemap & Robots.txt
  app.get('/sitemap.xml', async (req, res) => {
    try {
      const baseUrl = resolveSiteBaseUrl(req);
      const products = await store.getProducts(false);
      const nowIso = new Date().toISOString().slice(0, 10);

      const urlEntries = [
        `<url><loc>${escapeXml(baseUrl)}/</loc><lastmod>${nowIso}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>`,
        ...products.map(
          (p) =>
            `<url><loc>${escapeXml(`${baseUrl}/?product=${encodeURIComponent(p.slug)}`)}</loc><lastmod>${escapeXml(
              (p.updatedAt || nowIso).slice(0, 10)
            )}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`
        ),
      ].join('');

      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urlEntries}</urlset>`
      );
    } catch {
      res.status(500).send('Failed to generate sitemap');
    }
  });

  app.get('/robots.txt', (req, res) => {
    const baseUrl = resolveSiteBaseUrl(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/admin/',
        `Sitemap: ${baseUrl}/sitemap.xml`,
      ].join('\n')
    );
  });

  // Android App Links verification endpoint
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const packageName =
      process.env.ANDROID_PACKAGE_ID?.trim() || 'com.supremetalented.spiritualhome';
    const rawSha = process.env.ANDROID_APP_SHA256?.trim() || '';
    const fingerprints = rawSha
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    res.setHeader('Content-Type', 'application/json');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints:
            fingerprints.length > 0
              ? fingerprints
              : ['REPLACE_WITH_PLAY_STORE_APP_SIGNING_SHA256'],
        },
      },
    ]);
  });

  // Health & system capability check
  app.get('/api/health', async (_req, res) => {
    const pushConfig = getPushConfig();
    res.json({
      ok: true,
      storageMode: isSupabaseConfigured() ? 'supabase' : 'local',
      webPushConfigured: pushConfig.webPushConfigured,
      fcmConfigured: pushConfig.fcmConfigured,
      timestamp: new Date().toISOString(),
    });
  });

  // Public Storefront bootstrap payload (strips admin-only costPrice!)
  app.get('/api/storefront', async (_req, res) => {
    try {
      const [settings, categories, products, deliveryZones, faqs, gallery, reviews, aiProviders] =
        await Promise.all([
          store.getSettings(),
          store.getCategories(false),
          store.getProducts(false),
          store.getDeliveryZones(),
          store.getFaqs(),
          store.getGallery(),
          store.getReviews(),
          store.getAiProviders(),
        ]);
      const pushConfig = getPushConfig();
      const assistantConfigured =
        aiProviders.some((p) => p.active) ||
        (aiProviders.length === 0 && Boolean(process.env.GEMINI_API_KEY?.trim()));
      res.json({
        settings,
        categories,
        products: products.map(sanitizeProductForPublic),
        deliveryZones: deliveryZones.filter((z) => z.active),
        faqs: faqs.filter((f) => f.active),
        gallery,
        reviews,
        vapidPublicKey: pushConfig.vapidPublicKey ?? undefined,
        assistantConfigured,
        storageMode: isSupabaseConfigured() ? 'supabase' : 'local',
      });
    } catch (err) {
      console.error('GET /api/storefront failed', err);
      res.status(500).json({ error: 'Failed to load storefront data.' });
    }
  });

  // Bilingual Business Q&A & Product Recommendation Assistant
  app.post('/api/assistant/chat', async (req, res) => {
    try {
      const body = req.body ?? {};
      const message = String(body.message ?? '').trim();
      const language: LanguageCode = body.language === 'yo' ? 'yo' : 'en';
      if (!message || message.length > 700) {
        res.status(400).json({
          error: 'Please enter a short question (1–700 characters) about our herbal products or orders.',
        });
        return;
      }

      const rawHistory: unknown[] = Array.isArray(body.history) ? body.history : [];
      const history: AssistantHistoryTurn[] = rawHistory
        .slice(-10)
        .filter(
          (item: unknown): item is { role?: unknown; content?: unknown } =>
            Boolean(item && typeof item === 'object')
        )
        .map((item: { role?: unknown; content?: unknown }): AssistantHistoryTurn => ({
          role: item.role === 'assistant' ? 'assistant' : 'user',
          content: String(item.content ?? '').trim().slice(0, 700),
        }))
        .filter((item: AssistantHistoryTurn) => item.content.length > 0);

      const result = await routeAssistantChat({
        message,
        history,
        language,
      });

      res.json({
        ...result,
        recommendedProducts: result.recommendedProducts.map(sanitizeProductForPublic),
      });
    } catch (err) {
      console.error('POST /api/assistant/chat failed', err);
      res.status(500).json({ error: 'Assistant request failed. Please try again.' });
    }
  });

  // Dedicated Mobile App (APK / AAB) Live Sync Bootstrap Endpoint
  app.get('/api/mobile/bootstrap', async (_req, res) => {
    try {
      const [settings, categories, products, deliveryZones, faqs, reviews] = await Promise.all([
        store.getSettings(),
        store.getCategories(false),
        store.getProducts(false),
        store.getDeliveryZones(),
        store.getFaqs(),
        store.getReviews(),
      ]);
      res.json({
        appName: settings.businessName,
        minSupportedVersion: settings.androidMinVersion,
        syncTimestamp: new Date().toISOString(),
        whatsappNumber: settings.whatsappNumber,
        announcement: settings.announcementText,
        categories: categories.map((c) => c.name),
        categoryItems: categories,
        products: products.map(sanitizeProductForPublic),
        deliveryZones: deliveryZones.filter((z) => z.active),
        faqs: faqs.filter((f) => f.active),
        reviews,
      });
    } catch (err) {
      console.error('GET /api/mobile/bootstrap failed', err);
      res.status(500).json({ error: 'Failed to load mobile bootstrap.' });
    }
  });

  // Public In-App Update Check Endpoint (Customer App & Admin App)
  app.get('/api/app/updates/check', async (req, res) => {
    try {
      const target: AppTarget = req.query.target === 'admin' ? 'admin' : 'customer';
      const rawCode = Number(req.query.currentVersionCode ?? 0);
      const currentVersionCode = Number.isFinite(rawCode) && rawCode >= 0 ? Math.floor(rawCode) : 0;
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';

      const result = await checkAppUpdateForTarget({
        target,
        currentVersionCode,
        forceRefresh,
      });
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Failed to check for app updates.' });
    }
  });

  app.get('/api/products', async (_req, res) => {
    try {
      const products = await store.getProducts(false);
      res.json(products.map(sanitizeProductForPublic));
    } catch {
      res.status(500).json({ error: 'Failed to fetch products.' });
    }
  });

  app.get('/api/products/:id', async (req, res) => {
    try {
      const product = await store.getProductById(req.params.id);
      if (!product || !product.active) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json(sanitizeProductForPublic(product));
    } catch {
      res.status(500).json({ error: 'Failed to fetch product.' });
    }
  });

  app.get('/api/products/:id/reviews', async (req, res) => {
    try {
      const product = await store.getProductById(req.params.id);
      if (!product || !product.active) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const reviews = await store.getReviews(product.id);
      const stats = computeProductRatingStats(reviews);
      res.json({ reviews, ...stats });
    } catch {
      res.status(500).json({ error: 'Failed to load product reviews.' });
    }
  });

  app.post('/api/products/:id/reviews', async (req, res) => {
    try {
      const product = await store.getProductById(req.params.id);
      if (!product || !product.active) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }

      const body = req.body ?? {};
      const reviewerName = String(body.reviewerName ?? '').trim();
      const location = body.location ? String(body.location).trim().slice(0, 80) : undefined;
      const title = body.title ? String(body.title).trim().slice(0, 100) : undefined;
      const comment = String(body.comment ?? '').trim();
      const rawRating = Number(body.rating);

      if (reviewerName.length < 2 || reviewerName.length > 80) {
        res.status(400).json({ error: 'Please enter your name (2–80 characters).' });
        return;
      }
      if (!Number.isInteger(rawRating) || rawRating < 1 || rawRating > 5) {
        res.status(400).json({ error: 'Please select a star rating between 1 and 5.' });
        return;
      }
      if (comment.length < 8 || comment.length > 800) {
        res.status(400).json({ error: 'Please share a testimonial between 8 and 800 characters.' });
        return;
      }

      const created = await store.createReview({
        productId: product.id,
        reviewerName,
        location: location || undefined,
        rating: rawRating,
        title: title || undefined,
        comment,
        verifiedPurchase: false,
      });

      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: 'Failed to submit review. Please try again.' });
    }
  });

  // Public Order Placement (server-authoritative pricing & delivery calculation)
  app.post('/api/orders', async (req, res) => {
    try {
      const body = req.body ?? {};
      const customerName = String(body.customerName ?? '').trim();
      const customerPhone = String(body.customerPhone ?? '').trim();
      const customerEmail = body.customerEmail ? String(body.customerEmail).trim() : undefined;
      const deliveryZoneId = String(body.deliveryZoneId ?? '').trim();
      const deliveryAddress = String(body.deliveryAddress ?? '').trim();
      const notes = body.notes ? String(body.notes).trim().slice(0, 500) : undefined;
      const source = body.source === 'android' ? 'android' : 'web';
      const paymentMethod =
        body.paymentMethod === 'bank_transfer' || body.paymentMethod === 'pay_on_delivery'
          ? body.paymentMethod
          : 'whatsapp_confirm';

      if (customerName.length < 2) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (!isValidPhoneInput(customerPhone)) {
        res.status(400).json({ error: 'Please enter a valid WhatsApp or phone number.' });
        return;
      }
      if (deliveryAddress.length < 5) {
        res.status(400).json({ error: 'Please enter a complete delivery address.' });
        return;
      }

      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) {
        res.status(400).json({ error: 'Your cart is empty.' });
        return;
      }

      const [catalog, zones] = await Promise.all([
        store.getProducts(false),
        store.getDeliveryZones(),
      ]);

      const zone = zones.find((z) => z.id === deliveryZoneId && z.active);
      if (!zone) {
        res.status(400).json({ error: 'Please select a valid delivery zone.' });
        return;
      }

      const orderItems: OrderItem[] = [];
      const quantitiesByProduct = new Map<string, number>();
      let subtotal = 0;

      for (const entry of rawItems) {
        const productId = String(entry?.productId ?? '');
        const quantity = Number(entry?.quantity ?? 0);
        if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
          res.status(400).json({ error: 'Invalid cart item quantity.' });
          return;
        }
        const productQuantity = (quantitiesByProduct.get(productId) ?? 0) + quantity;
        if (productQuantity > 50) {
          res.status(400).json({ error: 'A maximum of 50 units per product can be ordered.' });
          return;
        }
        quantitiesByProduct.set(productId, productQuantity);
        const product = catalog.find((p) => p.id === productId);
        if (!product) {
          res.status(400).json({ error: 'One or more products are no longer available.' });
          return;
        }
        const lineTotal = product.price * quantity;
        subtotal += lineTotal;
        orderItems.push({
          productId: product.id,
          productName: product.name,
          quantity,
          unitPrice: product.price,
          lineTotal,
          sizeLabel: product.sizeLabel,
        });
      }

      const trackingCode = `ST-${crypto.randomInt(100000, 999999)}`;
      const created = await store.createOrder({
        trackingCode,
        customerName,
        customerPhone,
        customerEmail,
        deliveryZoneId: zone.id,
        deliveryZoneName: zone.name,
        deliveryAddress,
        items: orderItems,
        subtotal,
        deliveryFee: zone.fee,
        total: subtotal + zone.fee,
        paymentMethod,
        status: 'Pending',
        estimatedDeliveryEta: zone.eta,
        notes,
        source,
      });

      await store.recordAnalyticsEvent({
        eventType: 'order_completed',
        path: '/checkout',
        source,
      });

      res.status(201).json(created);
    } catch (err) {
      console.error('POST /api/orders failed', err);
      res.status(500).json({ error: 'Could not place order. Please try again.' });
    }
  });

  app.get('/api/orders/track/:code', async (req, res) => {
    try {
      const code = String(req.params.code ?? '').trim();
      if (!code || code.length < 4) {
        res.status(400).json({ error: 'Enter a valid tracking code (e.g. ST-482910).' });
        return;
      }
      const order = await store.findOrderByTrackingCode(code);
      if (!order) {
        res.status(404).json({ error: 'No order found matching that tracking code.' });
        return;
      }
      res.json({
        trackingCode: order.trackingCode,
        customerName: order.customerName,
        deliveryZoneName: order.deliveryZoneName,
        items: order.items,
        subtotal: order.subtotal,
        deliveryFee: order.deliveryFee,
        total: order.total,
        status: order.status,
        waybillNumber: order.waybillNumber,
        courierName: order.courierName,
        estimatedDeliveryEta: order.estimatedDeliveryEta,
        statusHistory: order.statusHistory,
        paymentMethod: order.paymentMethod,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      });
    } catch {
      res.status(500).json({ error: 'Failed to track order.' });
    }
  });

  // Returning Customer Order Lookup (verified via phone + one valid tracking code on file)
  app.post('/api/orders/lookup', async (req, res) => {
    try {
      const phone = String(req.body?.phone ?? '').trim();
      const trackingCode = String(req.body?.trackingCode ?? '').trim().toUpperCase();

      if (!isValidPhoneInput(phone)) {
        res.status(400).json({ error: 'Enter a valid WhatsApp or phone number.' });
        return;
      }
      if (trackingCode.length < 4) {
        res.status(400).json({ error: 'Enter one of your previous tracking codes (e.g. ST-482910).' });
        return;
      }

      const verifiedOrder = await store.findOrderByTrackingCode(trackingCode);
      if (
        !verifiedOrder ||
        normalizePhoneDigits(verifiedOrder.customerPhone) !== normalizePhoneDigits(phone)
      ) {
        res.status(404).json({
          error: 'Phone number and tracking code did not match an order on file.',
        });
        return;
      }

      const allForPhone = await store.findOrdersByPhone(phone);
      const safeOrders = allForPhone.map((o) => ({
        trackingCode: o.trackingCode,
        customerName: o.customerName,
        deliveryZoneId: o.deliveryZoneId,
        deliveryZoneName: o.deliveryZoneName,
        items: o.items,
        subtotal: o.subtotal,
        deliveryFee: o.deliveryFee,
        total: o.total,
        status: o.status,
        waybillNumber: o.waybillNumber,
        courierName: o.courierName,
        estimatedDeliveryEta: o.estimatedDeliveryEta,
        statusHistory: o.statusHistory,
        paymentMethod: o.paymentMethod,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
      }));

      res.json({
        customerName: verifiedOrder.customerName,
        orders: safeOrders,
      });
    } catch {
      res.status(500).json({ error: 'Could not verify customer orders right now.' });
    }
  });

  // Web Push & Capacitor FCM Token Registration
  app.get('/api/push/vapid-public-key', (_req, res) => {
    const cfg = getPushConfig();
    res.json({
      vapidPublicKey: cfg.vapidPublicKey,
      webPushConfigured: cfg.webPushConfigured,
      fcmConfigured: cfg.fcmConfigured,
    });
  });

  app.post('/api/push/subscribe', async (req, res) => {
    try {
      const sub = req.body?.subscription;
      const trackingCode = req.body?.trackingCode
        ? String(req.body.trackingCode).trim().toUpperCase()
        : undefined;
      const customerPhone = req.body?.customerPhone
        ? String(req.body.customerPhone).trim()
        : undefined;

      if (!sub || typeof sub.endpoint !== 'string' || !sub.keys?.p256dh || !sub.keys?.auth) {
        res.status(400).json({ error: 'Invalid Web Push subscription payload.' });
        return;
      }

      const saved = await store.upsertPushSubscription({
        kind: 'web',
        endpoint: String(sub.endpoint),
        keys: {
          p256dh: String(sub.keys.p256dh),
          auth: String(sub.keys.auth),
        },
        trackingCode,
        customerPhone,
        platform: 'web',
      });

      res.status(201).json({ ok: true, id: saved.id });
    } catch {
      res.status(500).json({ error: 'Failed to save push subscription.' });
    }
  });

  app.post('/api/mobile/push-token', async (req, res) => {
    try {
      const token = String(req.body?.token ?? '').trim();
      const trackingCode = req.body?.trackingCode
        ? String(req.body.trackingCode).trim().toUpperCase()
        : undefined;
      const customerPhone = req.body?.customerPhone
        ? String(req.body.customerPhone).trim()
        : undefined;

      if (token.length < 10) {
        res.status(400).json({ error: 'Invalid FCM registration token.' });
        return;
      }

      const saved = await store.upsertPushSubscription({
        kind: 'fcm',
        fcmToken: token,
        trackingCode,
        customerPhone,
        platform: 'android',
      });

      res.status(201).json({ ok: true, id: saved.id });
    } catch {
      res.status(500).json({ error: 'Failed to register mobile push token.' });
    }
  });

  app.post('/api/consultations', async (req, res) => {
    try {
      const body = req.body ?? {};
      const customerName = String(body.customerName ?? '').trim();
      const customerPhone = String(body.customerPhone ?? '').trim();
      const category = String(body.category ?? 'General Wellness').trim();
      const preferredWindow = String(body.preferredWindow ?? 'Morning (8am – 12pm)').trim();
      const concernSummary = String(body.concernSummary ?? '').trim();

      if (customerName.length < 2) {
        res.status(400).json({ error: 'Please enter your name.' });
        return;
      }
      if (!isValidPhoneInput(customerPhone)) {
        res.status(400).json({ error: 'Please enter a valid WhatsApp or phone number.' });
        return;
      }
      if (concernSummary.length < 8) {
        res.status(400).json({ error: 'Please briefly describe what wellness support you are looking for.' });
        return;
      }

      const categories = await store.getCategories(true);
      const validCategoryNames = new Set(categories.map((c) => c.name));
      const safeCategory =
        category === 'General Wellness' || validCategoryNames.has(category)
          ? category
          : 'General Wellness';

      const created = await store.createConsultation({
        customerName,
        customerPhone,
        category: safeCategory,
        preferredWindow,
        concernSummary: concernSummary.slice(0, 800),
      });

      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: 'Failed to submit consultation request.' });
    }
  });

  app.post('/api/analytics/event', async (req, res) => {
    try {
      const body = req.body ?? {};
      const allowed = new Set([
        'page_view',
        'product_view',
        'whatsapp_click',
        'cart_add',
        'order_completed',
      ]);
      const eventType = String(body.eventType ?? '');
      if (!allowed.has(eventType)) {
        res.status(400).json({ error: 'Invalid event type.' });
        return;
      }
      await store.recordAnalyticsEvent({
        eventType: eventType as 'page_view',
        path: String(body.path ?? '/').slice(0, 120),
        productId: body.productId ? String(body.productId).slice(0, 64) : undefined,
        source: body.source === 'android' ? 'android' : 'web',
      });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to log analytics event.' });
    }
  });

  // ==========================================
  // SECURE ADMIN AUTHENTICATION & SESSION API
  // ==========================================
  app.get('/api/admin/status', async (req, res) => {
    try {
      const envPass = process.env.ADMIN_PASSWORD?.trim();
      const stored = await store.getAdminCredential();
      const token = getBearerToken(req);
      const session = verifySessionToken(token);

      res.json({
        authenticated: Boolean(session),
        adminEmail: session?.email ?? null,
        needsSetup: !envPass && !stored,
        envManaged: Boolean(envPass),
        storageMode: isSupabaseConfigured() ? 'supabase' : 'local',
      });
    } catch {
      res.status(500).json({ error: 'Failed to verify admin status.' });
    }
  });

  // One-time bootstrap claim when ADMIN_PASSWORD env var is unset and no admin credential exists yet
  app.post('/api/admin/claim', async (req, res) => {
    try {
      const envPass = process.env.ADMIN_PASSWORD?.trim();
      if (envPass) {
        res.status(403).json({ error: 'Admin password is managed by server environment configuration.' });
        return;
      }
      const existing = await store.getAdminCredential();
      if (existing) {
        res.status(409).json({ error: 'Admin access has already been claimed. Please sign in.' });
        return;
      }

      const email = String(req.body?.email ?? 'adebayoyekeen6@gmail.com').trim().toLowerCase();
      const password = String(req.body?.password ?? '');
      if (!email.includes('@')) {
        res.status(400).json({ error: 'Enter a valid admin email address.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters.' });
        return;
      }

      const hash = hashPassword(password);
      await store.saveAdminCredential(email, hash);
      const token = createSessionToken(email);
      res.status(201).json({ token, adminEmail: email });
    } catch (err) {
      console.error('POST /api/admin/claim failed', err);
      res.status(500).json({ error: 'Failed to initialize admin credentials.' });
    }
  });

  app.post('/api/admin/login', async (req, res) => {
    try {
      const password = String(req.body?.password ?? '');
      const emailInput = String(req.body?.email ?? 'adebayoyekeen6@gmail.com').trim().toLowerCase();
      if (!password) {
        res.status(400).json({ error: 'Password is required.' });
        return;
      }

      const envPass = process.env.ADMIN_PASSWORD?.trim();
      if (envPass) {
        if (!verifyPlainEnvPassword(password, envPass)) {
          res.status(401).json({ error: 'Invalid admin credentials.' });
          return;
        }
        const token = createSessionToken(emailInput);
        res.json({ token, adminEmail: emailInput });
        return;
      }

      const stored = await store.getAdminCredential();
      if (!stored) {
        res.status(409).json({ error: 'Admin setup required first.', needsSetup: true });
        return;
      }

      if (!verifyPassword(password, stored.passwordHash)) {
        res.status(401).json({ error: 'Invalid admin password.' });
        return;
      }

      const token = createSessionToken(stored.email);
      res.json({ token, adminEmail: stored.email });
    } catch {
      res.status(500).json({ error: 'Login failed.' });
    }
  });

  // ==========================================
  // PROTECTED SAAS ADMIN DASHBOARD ENDPOINTS
  // ==========================================
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    try {
      const [
        categories,
        products,
        orders,
        consultations,
        deliveryZones,
        faqs,
        gallery,
        reviews,
        inventoryLogs,
        pushSubscriptions,
        settings,
        events,
        aiProviders,
      ] = await Promise.all([
        store.getCategories(true),
        store.getProducts(true),
        store.getOrders(),
        store.getConsultations(),
        store.getDeliveryZones(),
        store.getFaqs(),
        store.getGallery(),
        store.getReviews(),
        store.getInventoryLogs(60),
        store.getPushSubscriptions(),
        store.getSettings(),
        store.getAnalyticsEvents(),
        store.getAiProviders(),
      ]);

      const analytics = computeAnalyticsSummary(
        events,
        orders,
        products,
        consultations,
        reviews,
        new Date(),
        categories
      );
      const customers = computeCustomerCrm(orders, consultations);
      const pushConfig = getPushConfig();

      res.json({
        categories,
        products,
        orders,
        consultations,
        deliveryZones,
        faqs,
        gallery,
        reviews,
        inventoryLogs,
        customers,
        settings,
        analytics,
        aiProviders: aiProviders.map(sanitizeProviderForAdmin),
        pushStats: {
          webCount: pushSubscriptions.filter((s) => s.kind === 'web').length,
          fcmCount: pushSubscriptions.filter((s) => s.kind === 'fcm').length,
          webPushConfigured: pushConfig.webPushConfigured,
          fcmConfigured: pushConfig.fcmConfigured,
          androidShaConfigured: Boolean(process.env.ANDROID_APP_SHA256?.trim()),
        },
        storageMode: isSupabaseConfigured() ? 'supabase' : 'local',
      });
    } catch {
      res.status(500).json({ error: 'Failed to load admin overview.' });
    }
  });

  // Dynamic Categories CRUD
  app.post('/api/admin/categories', requireAdmin, async (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const nameYo = req.body?.nameYo ? String(req.body.nameYo).trim() : undefined;
      const description = req.body?.description ? String(req.body.description).trim() : undefined;
      if (name.length < 2) {
        res.status(400).json({ error: 'Category name must be at least 2 characters.' });
        return;
      }
      const existing = await store.getCategories(true);
      if (existing.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        res.status(409).json({ error: 'A category with that name already exists.' });
        return;
      }
      const created = await store.createCategory({
        slug: sanitizeSlug(name),
        name,
        nameYo,
        description,
        active: req.body?.active !== false,
      });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: 'Failed to create category.' });
    }
  });

  app.patch('/api/admin/categories/:id', requireAdmin, async (req, res) => {
    try {
      const patch: Record<string, unknown> = {};
      if (req.body?.name !== undefined) {
        const name = String(req.body.name).trim();
        if (name.length < 2) {
          res.status(400).json({ error: 'Category name too short.' });
          return;
        }
        patch.name = name;
        patch.slug = sanitizeSlug(name);
      }
      if (req.body?.nameYo !== undefined) patch.nameYo = String(req.body.nameYo).trim();
      if (req.body?.description !== undefined) patch.description = String(req.body.description).trim();
      if (req.body?.active !== undefined) patch.active = Boolean(req.body.active);
      if (req.body?.sortOrder !== undefined) patch.sortOrder = Number(req.body.sortOrder);

      const updated = await store.updateCategory(req.params.id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      res.json(updated);
    } catch {
      res.status(500).json({ error: 'Failed to update category.' });
    }
  });

  app.delete('/api/admin/categories/:id', requireAdmin, async (req, res) => {
    try {
      const ok = await store.deleteCategory(req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete category.' });
    }
  });

  app.post('/api/admin/upload', requireAdmin, async (req, res) => {
    try {
      const dataUrl = String(req.body?.dataUrl ?? '');
      const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: 'Please upload a valid PNG, JPEG, or WebP image.' });
        return;
      }
      const mimeType = match[1] as 'image/png' | 'image/jpeg' | 'image/webp';
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.byteLength === 0 || buffer.byteLength > 4 * 1024 * 1024) {
        res.status(400).json({ error: 'Image size must be under 4MB.' });
        return;
      }
      const saved = await store.saveUploadedImage(buffer, mimeType);
      res.status(201).json(saved);
    } catch {
      res.status(500).json({ error: 'Image upload failed.' });
    }
  });

  app.post('/api/admin/ai-assist/product', requireAdmin, async (req, res) => {
    try {
      const body = req.body ?? {};
      const kind = body.kind === 'image_brief' ? 'image_brief' : body.kind === 'description' ? 'description' : null;
      const name = String(body.name ?? '').trim().slice(0, 160);
      const category = String(body.category ?? '').trim().slice(0, 100);
      const description = String(body.description ?? '').trim().slice(0, 2500);
      const imageGoal = String(body.imageGoal ?? '').trim().slice(0, 800);
      const indications = Array.isArray(body.indications)
        ? body.indications.map((item: unknown) => String(item).trim().slice(0, 100)).filter(Boolean).slice(0, 12)
        : [];
      if (!kind || name.length < 2) {
        res.status(400).json({ error: 'Choose a product and an assistance type.' });
        return;
      }
      if (kind === 'description' && description.length < 10) {
        res.status(400).json({ error: 'Write a few product details before asking AI to enhance them.' });
        return;
      }
      if (kind === 'image_brief' && imageGoal.length < 5) {
        res.status(400).json({ error: 'Describe the image change you want.' });
        return;
      }
      const result = await generateAdminProductAssist({
        kind,
        name,
        category,
        description,
        imageGoal,
        indications,
        usageGuide: String(body.usageGuide ?? '').trim().slice(0, 1000),
        price: Number.isFinite(Number(body.price)) ? Number(body.price) : undefined,
      });
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Product AI assistance failed.';
      res.status(503).json({ error: message });
    }
  });

  app.post('/api/admin/products', requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const name = String(b.name ?? '').trim();
      const nameYo = b.nameYo ? String(b.nameYo).trim() : undefined;
      const subtitle = b.subtitle ? String(b.subtitle).trim() : undefined;
      const subtitleYo = b.subtitleYo ? String(b.subtitleYo).trim() : undefined;
      const description = String(b.description ?? '').trim();
      const descriptionYo = b.descriptionYo ? String(b.descriptionYo).trim() : undefined;
      const price = Number(b.price);
      const costPrice = b.costPrice !== undefined && b.costPrice !== '' ? Math.max(0, Number(b.costPrice)) : 0;
      const category = String(b.category ?? 'Healing').trim();
      const imageUrl = String(b.imageUrl ?? '').trim();
      const sizeLabel = String(b.sizeLabel ?? 'Standard').trim() || 'Standard';
      const usageGuide = String(b.usageGuide ?? '').trim();
      const usageGuideYo = b.usageGuideYo ? String(b.usageGuideYo).trim() : undefined;
      const stockCount = Math.max(0, Math.floor(Number(b.stockCount ?? 20)));
      const lowStockThreshold = Math.max(0, Math.floor(Number(b.lowStockThreshold ?? 5)));
      const indications = Array.isArray(b.indications)
        ? b.indications.map((s: unknown) => String(s).trim()).filter(Boolean)
        : String(b.indications ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

      if (name.length < 2) {
        res.status(400).json({ error: 'Product name must be at least 2 characters.' });
        return;
      }
      if (description.length < 10) {
        res.status(400).json({ error: 'Add a product description of at least 10 characters.' });
        return;
      }
      if (!Number.isFinite(price) || price <= 0) {
        res.status(400).json({ error: 'Enter a valid price in Naira.' });
        return;
      }

      const categories = await store.getCategories(true);
      const validNames = new Set(categories.map((c) => c.name));
      if (!validNames.has(category)) {
        res.status(400).json({ error: 'Select an existing category or add it first.' });
        return;
      }
      if (!imageUrl || !isSafeMediaUrl(imageUrl)) {
        res.status(400).json({ error: 'Upload a product image or provide a valid image URL.' });
        return;
      }

      const created = await store.createProduct({
        slug: `${sanitizeSlug(name)}-${crypto.randomInt(100, 999)}`,
        name,
        nameYo,
        subtitle,
        subtitleYo,
        description,
        descriptionYo,
        price,
        costPrice,
        category,
        imageUrl,
        indications,
        usageGuide: usageGuide || 'Use as directed on packaging or message WhatsApp for guidance.',
        usageGuideYo,
        sizeLabel,
        stockCount,
        lowStockThreshold,
        featured: Boolean(b.featured),
        trending: Boolean(b.trending),
        active: b.active !== false,
      });

      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: 'Failed to create product.' });
    }
  });

  app.patch('/api/admin/products/:id', requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const patch: Record<string, unknown> = {};
      if (b.name !== undefined) patch.name = String(b.name).trim();
      if (b.nameYo !== undefined) patch.nameYo = String(b.nameYo).trim();
      if (b.subtitle !== undefined) patch.subtitle = String(b.subtitle).trim();
      if (b.subtitleYo !== undefined) patch.subtitleYo = String(b.subtitleYo).trim();
      if (b.description !== undefined) patch.description = String(b.description).trim();
      if (b.descriptionYo !== undefined) patch.descriptionYo = String(b.descriptionYo).trim();
      if (b.price !== undefined) {
        const price = Number(b.price);
        if (!Number.isFinite(price) || price <= 0) {
          res.status(400).json({ error: 'Invalid price.' });
          return;
        }
        patch.price = price;
      }
      if (b.costPrice !== undefined) {
        patch.costPrice = Math.max(0, Number(b.costPrice));
      }
      if (b.category !== undefined) {
        const categories = await store.getCategories(true);
        const validNames = new Set(categories.map((c) => c.name));
        if (!validNames.has(String(b.category))) {
          res.status(400).json({ error: 'Invalid category.' });
          return;
        }
        patch.category = String(b.category);
      }
      if (b.imageUrl !== undefined) {
        if (!isSafeMediaUrl(String(b.imageUrl))) {
          res.status(400).json({ error: 'Invalid image URL.' });
          return;
        }
        patch.imageUrl = String(b.imageUrl).trim();
      }
      if (b.sizeLabel !== undefined) patch.sizeLabel = String(b.sizeLabel).trim();
      if (b.usageGuide !== undefined) patch.usageGuide = String(b.usageGuide).trim();
      if (b.usageGuideYo !== undefined) patch.usageGuideYo = String(b.usageGuideYo).trim();
      if (b.stockCount !== undefined) patch.stockCount = Math.max(0, Math.floor(Number(b.stockCount)));
      if (b.lowStockThreshold !== undefined) {
        patch.lowStockThreshold = Math.max(0, Math.floor(Number(b.lowStockThreshold)));
      }
      if (b.featured !== undefined) patch.featured = Boolean(b.featured);
      if (b.trending !== undefined) patch.trending = Boolean(b.trending);
      if (b.active !== undefined) patch.active = Boolean(b.active);
      if (b.indications !== undefined) {
        patch.indications = Array.isArray(b.indications)
          ? b.indications.map((s: unknown) => String(s).trim()).filter(Boolean)
          : String(b.indications)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
      }

      const updated = await store.updateProduct(req.params.id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json(updated);
    } catch {
      res.status(500).json({ error: 'Failed to update product.' });
    }
  });

  app.post('/api/admin/products/:id/stock', requireAdmin, async (req, res) => {
    try {
      const delta = Math.round(Number(req.body?.delta ?? 0));
      const reasonRaw = String(req.body?.reason ?? 'restock');
      const reason: InventoryLog['reason'] =
        reasonRaw === 'order_confirmed' || reasonRaw === 'manual_adjustment'
          ? reasonRaw
          : 'restock';
      const note = req.body?.note ? String(req.body.note).trim().slice(0, 200) : undefined;
      if (!Number.isFinite(delta) || delta === 0) {
        res.status(400).json({ error: 'Provide a non-zero stock quantity change.' });
        return;
      }
      const actorEmail = (req as Request & { adminEmail?: string }).adminEmail;
      const result = await store.adjustProductStock({
        productId: req.params.id,
        delta,
        reason,
        note,
        actorEmail,
      });
      if (!result) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Failed to adjust stock.' });
    }
  });

  app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => {
    try {
      const ok = await store.deleteProduct(req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete product.' });
    }
  });

  app.patch('/api/admin/orders/:id', requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const status = b.status !== undefined ? (String(b.status) as OrderStatus) : undefined;
      if (status !== undefined && !VALID_ORDER_STATUSES.includes(status)) {
        res.status(400).json({ error: 'Invalid order status.' });
        return;
      }

      const actorEmail = (req as Request & { adminEmail?: string }).adminEmail;
      const result = await store.updateOrderDetails(req.params.id, {
        status,
        waybillNumber: b.waybillNumber !== undefined ? String(b.waybillNumber).trim() : undefined,
        courierName: b.courierName !== undefined ? String(b.courierName).trim() : undefined,
        estimatedDeliveryEta:
          b.estimatedDeliveryEta !== undefined ? String(b.estimatedDeliveryEta).trim() : undefined,
        note: b.note ? String(b.note).trim().slice(0, 240) : undefined,
        actorEmail,
      });
      if (!result) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      if (result.statusChanged) {
        const subs = await store.getPushSubscriptions();
        await sendOrderStatusPush(subs, {
          trackingCode: result.order.trackingCode,
          customerPhone: result.order.customerPhone,
          status: result.order.status,
          waybillNumber: result.order.waybillNumber,
        }).catch(() => undefined);
      }

      res.json(result.order);
    } catch {
      res.status(500).json({ error: 'Failed to update order.' });
    }
  });

  app.post('/api/admin/push/broadcast', requireAdmin, async (req, res) => {
    try {
      const title = String(req.body?.title ?? '').trim();
      const body = String(req.body?.body ?? '').trim();
      const url = req.body?.url ? String(req.body.url).trim() : '/#catalog';

      if (title.length < 3 || body.length < 5) {
        res.status(400).json({ error: 'Notification title and message body are required.' });
        return;
      }

      const subs = await store.getPushSubscriptions();
      const result = await broadcastPush(subs, { title, body, url });
      res.json({ ok: true, totalSubscribers: subs.length, ...result });
    } catch {
      res.status(500).json({ error: 'Failed to send broadcast notification.' });
    }
  });

  app.patch('/api/admin/consultations/:id', requireAdmin, async (req, res) => {
    try {
      const status = String(req.body?.status ?? '') as ConsultationStatus;
      if (!VALID_CONSULTATION_STATUSES.includes(status)) {
        res.status(400).json({ error: 'Invalid consultation status.' });
        return;
      }
      const updated = await store.updateConsultationStatus(req.params.id, status);
      if (!updated) {
        res.status(404).json({ error: 'Consultation not found.' });
        return;
      }
      res.json(updated);
    } catch {
      res.status(500).json({ error: 'Failed to update consultation.' });
    }
  });

  app.put('/api/admin/delivery-zones/:id', requireAdmin, async (req, res) => {
    try {
      const fee = Number(req.body?.fee);
      const eta = String(req.body?.eta ?? '').trim();
      const active = req.body?.active !== false;
      if (!Number.isFinite(fee) || fee < 0) {
        res.status(400).json({ error: 'Invalid delivery fee.' });
        return;
      }
      const updated = await store.updateDeliveryZone(req.params.id, {
        ...(eta ? { eta } : {}),
        fee,
        active,
      });
      if (!updated) {
        res.status(404).json({ error: 'Delivery zone not found.' });
        return;
      }
      res.json(updated);
    } catch {
      res.status(500).json({ error: 'Failed to update delivery zone.' });
    }
  });

  app.post('/api/admin/faqs', requireAdmin, async (req, res) => {
    try {
      const question = String(req.body?.question ?? '').trim();
      const answer = String(req.body?.answer ?? '').trim();
      if (question.length < 5 || answer.length < 5) {
        res.status(400).json({ error: 'Question and answer are required.' });
        return;
      }
      const created = await store.createFaq({ question, answer });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: 'Failed to add FAQ.' });
    }
  });

  app.delete('/api/admin/faqs/:id', requireAdmin, async (req, res) => {
    try {
      const ok = await store.deleteFaq(req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'FAQ not found.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete FAQ.' });
    }
  });

  app.post('/api/admin/gallery', requireAdmin, async (req, res) => {
    try {
      const title = String(req.body?.title ?? '').trim();
      const caption = String(req.body?.caption ?? '').trim();
      const mediaUrl = String(req.body?.mediaUrl ?? '').trim();
      if (title.length < 2 || !isSafeMediaUrl(mediaUrl)) {
        res.status(400).json({ error: 'Title and valid image URL are required.' });
        return;
      }
      const created = await store.createGalleryItem({ title, caption, mediaUrl });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: 'Failed to add gallery item.' });
    }
  });

  app.delete('/api/admin/gallery/:id', requireAdmin, async (req, res) => {
    try {
      const ok = await store.deleteGalleryItem(req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'Gallery item not found.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete gallery item.' });
    }
  });

  app.delete('/api/admin/reviews/:id', requireAdmin, async (req, res) => {
    try {
      const ok = await store.deleteReview(req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'Review not found.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete review.' });
    }
  });

  app.put('/api/admin/settings', requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const updated = await store.updateSettings({
        ...(b.businessName !== undefined ? { businessName: String(b.businessName).trim() } : {}),
        ...(b.tagline !== undefined ? { tagline: String(b.tagline).trim() } : {}),
        ...(b.contactAddress !== undefined ? { contactAddress: String(b.contactAddress).trim() } : {}),
        ...(b.contactEmail !== undefined ? { contactEmail: String(b.contactEmail).trim() } : {}),
        ...(b.contactPhone !== undefined ? { contactPhone: String(b.contactPhone).trim() } : {}),
        ...(b.whatsappNumber !== undefined ? { whatsappNumber: String(b.whatsappNumber).trim() } : {}),
        ...(b.businessHours !== undefined ? { businessHours: String(b.businessHours).trim() } : {}),
        ...(b.sundayHours !== undefined ? { sundayHours: String(b.sundayHours).trim() } : {}),
        ...(b.googlePlaceId !== undefined ? { googlePlaceId: String(b.googlePlaceId).trim() } : {}),
        ...(b.googleReviewsEnabled !== undefined ? { googleReviewsEnabled: Boolean(b.googleReviewsEnabled) } : {}),
        ...(b.androidMinVersion !== undefined ? { androidMinVersion: String(b.androidMinVersion).trim() } : {}),
        ...(b.announcementText !== undefined ? { announcementText: String(b.announcementText).trim() } : {}),
      });
      res.json(updated);
    } catch {
      res.status(500).json({ error: 'Failed to update settings.' });
    }
  });

  // AI Providers CRUD, Priority Ordering, Model Discovery & Health Tests
  app.get('/api/admin/ai-providers', requireAdmin, async (_req, res) => {
    try {
      const providers = await store.getAiProviders();
      res.json(providers.map(sanitizeProviderForAdmin));
    } catch {
      res.status(500).json({ error: 'Failed to load AI providers.' });
    }
  });

  app.post('/api/admin/ai-providers/models', requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const providerType: AiProviderType =
        b.providerType === 'gemini' ? 'gemini' : 'openai_compatible';
      let baseUrl = String(b.baseUrl ?? '').trim();
      let apiKey = String(b.apiKey ?? '').trim();

      if (b.providerId && !apiKey) {
        const list = await store.getAiProviders();
        const existing = list.find((p) => p.id === String(b.providerId));
        if (existing) {
          apiKey = existing.apiKey;
          if (!baseUrl) baseUrl = existing.baseUrl;
        }
      }

      const result = await fetchModelsForEndpoint({ providerType, baseUrl, apiKey });
      if (result.error && result.models.length === 0) {
        res.status(400).json({ error: result.error, models: [] });
        return;
      }
      const requestedModel = String(b.model ?? '').trim();
      const verifiedModel = result.models.includes(requestedModel) ? requestedModel : result.models[0];
      let modelVerified = false;
      let verificationError: string | undefined;
      if (verifiedModel) {
        const stored = b.providerId
          ? (await store.getAiProviders()).find((provider) => provider.id === String(b.providerId))
          : undefined;
        const probe = {
          id: stored?.id ?? 'unsaved-model-probe',
          name: stored?.name ?? 'New provider model check',
          providerType,
          baseUrl: providerType === 'openai_compatible' ? (baseUrl || stored?.baseUrl || '') : '',
          model: verifiedModel,
          models: [verifiedModel],
          apiKey: apiKey || stored?.apiKey || '',
          priority: stored?.priority ?? 1,
          active: true,
          timeoutMs: Math.min(stored?.timeoutMs ?? 8000, 10000),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        const probeResult = await testAiProviderConnection(probe);
        modelVerified = probeResult.ok;
        verificationError = probeResult.error;
      }
      res.json({ ...result, verifiedModel, modelVerified, verificationError });
    } catch {
      res.status(500).json({ error: 'Failed to fetch available models.', models: [] });
    }
  });

  app.post('/api/admin/ai-providers', requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const name = String(b.name ?? '').trim();
      const providerType: AiProviderType =
        b.providerType === 'gemini' ? 'gemini' : 'openai_compatible';
      const rawBaseUrl = String(b.baseUrl ?? '').trim();
      const requestedModels = Array.isArray(b.models)
        ? b.models.map((item: unknown) => String(item).trim()).filter(Boolean)
        : [];
      const modelInput = String(b.model ?? '').trim();
      const models = Array.from(new Set([modelInput, ...requestedModels].filter(Boolean))).slice(0, 20);
      const model = models[0] ?? '';
      const apiKey = String(b.apiKey ?? '').trim();
      const active = b.active !== false;
      const timeoutMs = Math.max(2000, Math.min(25000, Number(b.timeoutMs ?? 8000)));

      if (name.length < 2) {
        res.status(400).json({ error: 'Provider label must be at least 2 characters.' });
        return;
      }
      if (!model) {
        res.status(400).json({ error: 'Model name is required.' });
        return;
      }

      let normalizedBaseUrl = '';
      if (providerType === 'openai_compatible') {
        const check = validateSafeProviderBaseUrl(rawBaseUrl);
        if (!check.valid) {
          res.status(400).json({ error: check.error || 'Invalid Base URL.' });
          return;
        }
        normalizedBaseUrl = check.normalized;
        if (!apiKey) {
          res.status(400).json({ error: 'API key is required for this endpoint.' });
          return;
        }
      } else if (!apiKey && !process.env.GEMINI_API_KEY?.trim()) {
        res.status(400).json({ error: 'Enter a Gemini API key (or configure GEMINI_API_KEY on the server).' });
        return;
      }

      const created = await store.createAiProvider({
        name,
        providerType,
        baseUrl: normalizedBaseUrl,
        model,
        models,
        apiKey,
        active,
        timeoutMs,
      });

      res.status(201).json(sanitizeProviderForAdmin(created));
    } catch {
      res.status(500).json({ error: 'Failed to add AI provider.' });
    }
  });

  app.post('/api/admin/ai-providers/reorder', requireAdmin, async (req, res) => {
    try {
      const rawIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
      const orderedIds = rawIds.map((id: unknown) => String(id).trim()).filter(Boolean);
      if (orderedIds.length === 0) {
        res.status(400).json({ error: 'orderedIds array is required.' });
        return;
      }
      const updated = await store.reorderAiProviders(orderedIds);
      res.json(updated.map(sanitizeProviderForAdmin));
    } catch {
      res.status(500).json({ error: 'Failed to reorder providers.' });
    }
  });

  app.patch('/api/admin/ai-providers/:id', requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const existingList = await store.getAiProviders();
      const existing = existingList.find((p) => p.id === req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'AI provider not found.' });
        return;
      }

      const nextType: AiProviderType =
        b.providerType !== undefined
          ? b.providerType === 'gemini'
            ? 'gemini'
            : 'openai_compatible'
          : existing.providerType;

      const patch: Record<string, unknown> = {
        providerType: nextType,
      };

      if (b.name !== undefined) {
        const name = String(b.name).trim();
        if (name.length < 2) {
          res.status(400).json({ error: 'Provider label must be at least 2 characters.' });
          return;
        }
        patch.name = name;
      }
      if (b.models !== undefined) {
        const models = Array.isArray(b.models)
          ? Array.from(new Set(b.models.map((item: unknown) => String(item).trim()).filter(Boolean))).slice(0, 20)
          : [];
        if (models.length === 0) {
          res.status(400).json({ error: 'Add at least one valid model.' });
          return;
        }
        patch.models = models;
        patch.model = models[0];
      } else if (b.model !== undefined) {
        const model = String(b.model).trim();
        if (!model) {
          res.status(400).json({ error: 'Model name is required.' });
          return;
        }
        patch.model = model;
        patch.models = [model];
      }
      if (b.baseUrl !== undefined) {
        if (nextType === 'openai_compatible') {
          const check = validateSafeProviderBaseUrl(String(b.baseUrl));
          if (!check.valid) {
            res.status(400).json({ error: check.error || 'Invalid Base URL.' });
            return;
          }
          patch.baseUrl = check.normalized;
        } else {
          patch.baseUrl = '';
        }
      }
      if (b.apiKey !== undefined && String(b.apiKey).trim().length > 0) {
        patch.apiKey = String(b.apiKey).trim();
      }
      if (b.active !== undefined) patch.active = Boolean(b.active);
      if (b.timeoutMs !== undefined) {
        patch.timeoutMs = Math.max(2000, Math.min(25000, Number(b.timeoutMs)));
      }

      const updated = await store.updateAiProvider(req.params.id, patch);
      if (!updated) {
        res.status(404).json({ error: 'AI provider not found.' });
        return;
      }
      res.json(sanitizeProviderForAdmin(updated));
    } catch {
      res.status(500).json({ error: 'Failed to update AI provider.' });
    }
  });

  app.post('/api/admin/ai-providers/:id/test', requireAdmin, async (req, res) => {
    try {
      const list = await store.getAiProviders();
      const target = list.find((p) => p.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'AI provider not found.' });
        return;
      }
      const result = await testAiProviderConnection(target);
      const refreshedList = await store.getAiProviders();
      const refreshed = refreshedList.find((p) => p.id === target.id) ?? target;
      res.json({
        ...result,
        provider: sanitizeProviderForAdmin(refreshed),
      });
    } catch {
      res.status(500).json({ error: 'Failed to test provider connection.' });
    }
  });

  app.delete('/api/admin/ai-providers/:id', requireAdmin, async (req, res) => {
    try {
      const ok = await store.deleteAiProvider(req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'AI provider not found.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete AI provider.' });
    }
  });

  // ==========================================
  // ADMIN MOBILE APP UPDATES & RELEASE SYNC
  // ==========================================
  app.get('/api/admin/app-updates', requireAdmin, async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const [saved, effective] = await Promise.all([
        store.getAppUpdatesConfig(),
        resolveEffectiveUpdatesConfig(forceRefresh),
      ]);
      res.json({ saved, effective });
    } catch {
      res.status(500).json({ error: 'Failed to load app update configuration.' });
    }
  });

  app.post('/api/admin/app-updates/sync', requireAdmin, async (_req, res) => {
    try {
      const effective = await resolveEffectiveUpdatesConfig(true);
      const saved = await store.getAppUpdatesConfig();
      res.json({ saved, effective });
    } catch {
      res.status(500).json({ error: 'Failed to sync releases from GitHub.' });
    }
  });

  app.put('/api/admin/app-updates', requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const patch: Record<string, unknown> = {};

      if (b.githubRepo !== undefined) {
        const repo = String(b.githubRepo).trim();
        if (repo && !isValidGithubRepo(repo)) {
          res.status(400).json({ error: 'GitHub repository must be in owner/repo format.' });
          return;
        }
        patch.githubRepo = repo;
      }
      if (b.autoSyncGithub !== undefined) {
        patch.autoSyncGithub = Boolean(b.autoSyncGithub);
      }

      for (const channel of ['customer', 'admin'] as const) {
        const raw = b[channel];
        if (raw && typeof raw === 'object') {
          const r = raw as Record<string, unknown>;
          const apkUrl = r.apkUrl !== undefined ? String(r.apkUrl).trim() : undefined;
          if (apkUrl && !isSafeApkUrl(apkUrl)) {
            res.status(400).json({ error: `${channel} APK URL must be a valid https:// link.` });
            return;
          }
          const nextChannel: Record<string, unknown> = {};
          if (r.versionCode !== undefined) {
            const vc = Math.max(1, Math.floor(Number(r.versionCode) || 1));
            nextChannel.versionCode = vc;
          }
          if (r.versionName !== undefined) {
            nextChannel.versionName = String(r.versionName).trim() || '1.0.1';
          }
          if (apkUrl !== undefined) {
            nextChannel.apkUrl = apkUrl;
          }
          if (r.releaseNotes !== undefined) {
            nextChannel.releaseNotes = String(r.releaseNotes).trim();
          }
          if (r.mandatory !== undefined) {
            nextChannel.mandatory = Boolean(r.mandatory);
          }
          if (apkUrl) {
            nextChannel.publishedAt = new Date().toISOString();
            nextChannel.source = 'manual';
          }
          patch[channel] = nextChannel;
        }
      }

      const saved = await store.updateAppUpdatesConfig(patch);
      const effective = await resolveEffectiveUpdatesConfig(false);
      res.json({ saved, effective });
    } catch {
      res.status(500).json({ error: 'Failed to save app update settings.' });
    }
  });

  return app;
}
