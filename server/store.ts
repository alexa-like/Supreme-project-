import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type {
  AiProviderConfig,
  AnalyticsEvent,
  AppUpdatesConfig,
  CategoryItem,
  Consultation,
  ConsultationStatus,
  DeliveryZone,
  FaqItem,
  GalleryItem,
  InventoryLog,
  Order,
  OrderStatus,
  OrderStatusHistoryEntry,
  Product,
  ProductReview,
  PushSubscriptionRecord,
  StoreSettings,
} from '../src/types/domain';
import { normalizePhoneDigits } from '../src/utils/commerce';
import { createInitialSeedState, type LocalDatabaseState } from './seed';

const IS_SERVERLESS = Boolean(
  process.env.VERCEL ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.LAMBDA_TASK_ROOT ||
    process.env.NETLIFY
);

const LOCAL_DATA_DIR = path.resolve(process.cwd(), 'data');
const TMP_DATA_DIR = path.join(os.tmpdir(), 'supreme_store_data');
const PLACEHOLDER_PRODUCT_IDS = new Set([
  'prod-hypertesb',
  'prod-protection-resin',
  'prod-black-soap-cleansing',
  'prod-spiritual-clarity-oil',
  'prod-agbo-jedi-bitters',
  'prod-space-cleansing-kit',
]);

let currentDataDir = IS_SERVERLESS ? TMP_DATA_DIR : LOCAL_DATA_DIR;
let currentDbFile = path.join(currentDataDir, 'store.json');
export let UPLOADS_DIR = path.join(currentDataDir, 'uploads');

let inMemoryState: LocalDatabaseState | null = null;

function normalizeSupabaseUrl(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

const resilientSupabaseFetch: typeof fetch = async (input, init) => {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    if (init?.signal) {
      if (init.signal.aborted) {
        controller.abort();
      } else {
        init.signal.addEventListener('abort', () => controller.abort(), { once: true });
      }
    }
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    console.warn('Supabase fetch failed, falling back to local store:', err);
    return new Response(
      JSON.stringify({
        message: err instanceof Error ? err.message : 'Supabase network error',
        code: 'SUPABASE_FETCH_ERROR',
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
};

function getSupabaseAdminClient(): SupabaseClient | null {
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  try {
    return createClient(url, key, {
      auth: { persistSession: false },
      global: { fetch: resilientSupabaseFetch },
    });
  } catch (err) {
    console.warn('Invalid Supabase configuration, falling back to local store:', err);
    return null;
  }
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    normalizeSupabaseUrl(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      (process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim())
  );
}

function ensureLocalDirs(): boolean {
  try {
    if (!fs.existsSync(currentDataDir)) fs.mkdirSync(currentDataDir, { recursive: true });
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    return true;
  } catch {
    if (currentDataDir !== TMP_DATA_DIR) {
      try {
        currentDataDir = TMP_DATA_DIR;
        currentDbFile = path.join(currentDataDir, 'store.json');
        UPLOADS_DIR = path.join(currentDataDir, 'uploads');
        if (!fs.existsSync(currentDataDir)) fs.mkdirSync(currentDataDir, { recursive: true });
        if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

function hydrateLocalState(parsed: Partial<LocalDatabaseState>): LocalDatabaseState {
  const seed = createInitialSeedState();
  const categories =
    Array.isArray(parsed.categories) && parsed.categories.length > 0
      ? parsed.categories
      : seed.categories;

  const products = (Array.isArray(parsed.products) ? parsed.products : seed.products)
    .filter((product) => !PLACEHOLDER_PRODUCT_IDS.has(product.id))
    .map((p) => {
    const seedMatch = seed.products.find((sp) => sp.id === p.id || sp.slug === p.slug);
    return {
      ...p,
      costPrice: p.costPrice ?? seedMatch?.costPrice ?? Math.round(p.price * 0.45),
      lowStockThreshold: p.lowStockThreshold ?? seedMatch?.lowStockThreshold ?? 5,
      nameYo: p.nameYo ?? seedMatch?.nameYo,
      subtitleYo: p.subtitleYo ?? seedMatch?.subtitleYo,
      descriptionYo: p.descriptionYo ?? seedMatch?.descriptionYo,
      usageGuideYo: p.usageGuideYo ?? seedMatch?.usageGuideYo,
    };
  });

  const orders = (Array.isArray(parsed.orders) ? parsed.orders : seed.orders).map((o) => {
    const seedMatch = seed.orders.find((so) => so.id === o.id || so.trackingCode === o.trackingCode);
    return {
      ...o,
      waybillNumber: o.waybillNumber ?? seedMatch?.waybillNumber,
      courierName: o.courierName ?? seedMatch?.courierName,
      estimatedDeliveryEta: o.estimatedDeliveryEta ?? seedMatch?.estimatedDeliveryEta,
      statusHistory:
        Array.isArray(o.statusHistory) && o.statusHistory.length > 0
          ? o.statusHistory
          : seedMatch?.statusHistory ?? [{ status: o.status, timestamp: o.createdAt }],
    };
  });

  return {
    categories,
    products,
    deliveryZones: Array.isArray(parsed.deliveryZones) ? parsed.deliveryZones : seed.deliveryZones,
    orders,
    consultations: Array.isArray(parsed.consultations) ? parsed.consultations : seed.consultations,
    faqs: Array.isArray(parsed.faqs) ? parsed.faqs : seed.faqs,
    gallery: Array.isArray(parsed.gallery) ? parsed.gallery : seed.gallery,
    reviews: Array.isArray(parsed.reviews) ? parsed.reviews : seed.reviews,
    inventoryLogs: Array.isArray(parsed.inventoryLogs) ? parsed.inventoryLogs : seed.inventoryLogs,
    pushSubscriptions: Array.isArray(parsed.pushSubscriptions) ? parsed.pushSubscriptions : [],
    analyticsEvents: Array.isArray(parsed.analyticsEvents) ? parsed.analyticsEvents : seed.analyticsEvents,
    settings: parsed.settings ? { ...seed.settings, ...parsed.settings } : seed.settings,
    adminCredential: parsed.adminCredential ?? null,
    aiProviders: Array.isArray(parsed.aiProviders) ? parsed.aiProviders : [],
    appUpdates: parsed.appUpdates
      ? {
          ...seed.appUpdates!,
          ...parsed.appUpdates,
          customer: { ...seed.appUpdates!.customer, ...(parsed.appUpdates.customer ?? {}) },
          admin: { ...seed.appUpdates!.admin, ...(parsed.appUpdates.admin ?? {}) },
        }
      : seed.appUpdates,
  };
}

function readLocalState(): LocalDatabaseState {
  if (inMemoryState) {
    return inMemoryState;
  }

  const dirsOk = ensureLocalDirs();
  if (!dirsOk) {
    inMemoryState = createInitialSeedState();
    return inMemoryState;
  }

  try {
    if (!fs.existsSync(currentDbFile)) {
      const initial = createInitialSeedState();
      try {
        fs.writeFileSync(currentDbFile, JSON.stringify(initial, null, 2), 'utf8');
      } catch {
        // Read-only filesystem on Vercel
      }
      inMemoryState = initial;
      return inMemoryState;
    }
    const raw = fs.readFileSync(currentDbFile, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalDatabaseState>;
    inMemoryState = hydrateLocalState(parsed);
    return inMemoryState;
  } catch {
    const fallback = createInitialSeedState();
    try {
      fs.writeFileSync(currentDbFile, JSON.stringify(fallback, null, 2), 'utf8');
    } catch {
      // Ignore write failure in serverless
    }
    inMemoryState = fallback;
    return inMemoryState;
  }
}

function writeLocalState(state: LocalDatabaseState): void {
  inMemoryState = state;
  const dirsOk = ensureLocalDirs();
  if (!dirsOk) return;

  try {
    const tmpFile = `${currentDbFile}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpFile, currentDbFile);
  } catch (err) {
    console.warn('writeLocalState skipped disk sync (in-memory state active):', err);
  }
}

// Mapper helpers for Supabase snake_case rows <-> domain camelCase objects
function mapCategoryRow(row: Record<string, unknown>): CategoryItem {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    nameYo: row.name_yo ? String(row.name_yo) : undefined,
    description: row.description ? String(row.description) : undefined,
    sortOrder: Number(row.sort_order ?? 0),
    active: row.active !== false,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapProductRow(row: Record<string, unknown>): Product {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    nameYo: row.name_yo ? String(row.name_yo) : undefined,
    subtitle: row.subtitle ? String(row.subtitle) : undefined,
    subtitleYo: row.subtitle_yo ? String(row.subtitle_yo) : undefined,
    description: String(row.description ?? ''),
    descriptionYo: row.description_yo ? String(row.description_yo) : undefined,
    price: Number(row.price ?? 0),
    costPrice: row.cost_price !== undefined && row.cost_price !== null ? Number(row.cost_price) : undefined,
    category: String(row.category ?? 'Healing'),
    imageUrl: String(row.image_url ?? ''),
    indications: Array.isArray(row.indications) ? row.indications.map(String) : [],
    usageGuide: String(row.usage_guide ?? ''),
    usageGuideYo: row.usage_guide_yo ? String(row.usage_guide_yo) : undefined,
    sizeLabel: String(row.size_label ?? 'Standard'),
    stockCount: Number(row.stock_count ?? 0),
    lowStockThreshold:
      row.low_stock_threshold !== undefined && row.low_stock_threshold !== null
        ? Number(row.low_stock_threshold)
        : 5,
    featured: Boolean(row.featured),
    trending: Boolean(row.trending),
    active: row.active !== false,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapOrderRow(row: Record<string, unknown>): Order {
  return {
    id: String(row.id),
    trackingCode: String(row.tracking_code),
    customerName: String(row.customer_name),
    customerPhone: String(row.customer_phone),
    customerEmail: row.customer_email ? String(row.customer_email) : undefined,
    deliveryZoneId: String(row.delivery_zone_id),
    deliveryZoneName: String(row.delivery_zone_name),
    deliveryAddress: String(row.delivery_address),
    items: Array.isArray(row.items) ? (row.items as Order['items']) : [],
    subtotal: Number(row.subtotal ?? 0),
    deliveryFee: Number(row.delivery_fee ?? 0),
    total: Number(row.total ?? 0),
    paymentMethod: (row.payment_method as Order['paymentMethod']) ?? 'whatsapp_confirm',
    status: (row.status as OrderStatus) ?? 'Pending',
    waybillNumber: row.waybill_number ? String(row.waybill_number) : undefined,
    courierName: row.courier_name ? String(row.courier_name) : undefined,
    estimatedDeliveryEta: row.estimated_delivery_eta ? String(row.estimated_delivery_eta) : undefined,
    statusHistory: Array.isArray(row.status_history)
      ? (row.status_history as OrderStatusHistoryEntry[])
      : undefined,
    notes: row.notes ? String(row.notes) : undefined,
    source: row.source === 'android' ? 'android' : 'web',
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapSettingsRow(row: Record<string, unknown>, fallback: StoreSettings): StoreSettings {
  return {
    businessName: String(row.business_name ?? fallback.businessName),
    labelBrandName: String(row.label_brand_name ?? fallback.labelBrandName),
    tagline: String(row.tagline ?? fallback.tagline),
    contactAddress: String(row.contact_address ?? fallback.contactAddress),
    contactEmail: String(row.contact_email ?? fallback.contactEmail),
    contactPhone: String(row.contact_phone ?? fallback.contactPhone),
    whatsappNumber: String(row.whatsapp_number ?? fallback.whatsappNumber),
    secondaryPhone: String(row.secondary_phone ?? fallback.secondaryPhone),
    businessHours: String(row.business_hours ?? fallback.businessHours),
    sundayHours: String(row.sunday_hours ?? fallback.sundayHours),
    googlePlaceId: String(row.google_place_id ?? fallback.googlePlaceId),
    googleReviewsEnabled: Boolean(row.google_reviews_enabled),
    androidMinVersion: String(row.android_min_version ?? fallback.androidMinVersion),
    announcementText: String(row.announcement_text ?? fallback.announcementText),
    updatedAt: String(row.updated_at ?? fallback.updatedAt),
  };
}

function getProviderEncryptionKey(): Buffer {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (!secret) throw new Error('Provider credential encryption is not configured.');
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptProviderApiKey(value: string): string {
  const key = value.trim();
  if (!key || key.startsWith('enc:v1:')) return key;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getProviderEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${Buffer.concat([iv, tag, encrypted]).toString('base64')}`;
}

function decryptProviderApiKey(value: unknown): string {
  const stored = String(value ?? '');
  if (!stored.startsWith('enc:v1:')) return stored;
  const payload = Buffer.from(stored.slice(7), 'base64');
  if (payload.length < 29) throw new Error('Stored provider credential is invalid.');
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const encrypted = payload.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', getProviderEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

function mapAiProviderRow(row: Record<string, unknown>): AiProviderConfig {
  const statusRaw = String(row.last_status ?? 'untested');
  const model = String(row.model ?? '');
  const models = Array.isArray(row.models)
    ? row.models.map(String).map((item) => item.trim()).filter(Boolean)
    : [];
  return {
    id: String(row.id),
    name: String(row.name),
    providerType: row.provider_type === 'gemini' ? 'gemini' : 'openai_compatible',
    baseUrl: String(row.base_url ?? ''),
    model,
    models: models.length ? models : model ? [model] : [],
    apiKey: decryptProviderApiKey(row.api_key),
    priority: Number(row.priority ?? 1),
    active: row.active !== false,
    timeoutMs: Math.max(2000, Math.min(25000, Number(row.timeout_ms ?? 8000))),
    lastStatus: statusRaw === 'ok' || statusRaw === 'error' ? statusRaw : 'untested',
    lastLatencyMs:
      row.last_latency_ms !== undefined && row.last_latency_ms !== null
        ? Number(row.last_latency_ms)
        : undefined,
    lastError: row.last_error ? String(row.last_error) : undefined,
    lastTestedAt: row.last_tested_at ? String(row.last_tested_at) : undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export const store = {
  async getCategories(includeInactive = false): Promise<CategoryItem[]> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      let query = sb.from('categories').select('*').order('sort_order', { ascending: true });
      if (!includeInactive) query = query.eq('active', true);
      const { data, error } = await query;
      if (!error && data && data.length > 0) {
        return data.map((r) => mapCategoryRow(r as Record<string, unknown>));
      }
    }
    const list = [...readLocalState().categories].sort((a, b) => a.sortOrder - b.sortOrder);
    return includeInactive ? list : list.filter((c) => c.active);
  },

  async createCategory(
    input: Omit<CategoryItem, 'id' | 'createdAt' | 'sortOrder'>
  ): Promise<CategoryItem> {
    const state = readLocalState();
    const category: CategoryItem = {
      ...input,
      id: `cat-${crypto.randomUUID().slice(0, 8)}`,
      sortOrder: state.categories.length + 1,
      createdAt: new Date().toISOString(),
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('categories')
        .insert({
          id: category.id,
          slug: category.slug,
          name: category.name,
          name_yo: category.nameYo ?? null,
          description: category.description ?? null,
          sort_order: category.sortOrder,
          active: category.active,
        })
        .select()
        .single();
      if (!error && data) return mapCategoryRow(data as Record<string, unknown>);
    }

    state.categories.push(category);
    writeLocalState(state);
    return category;
  },

  async updateCategory(id: string, patch: Partial<CategoryItem>): Promise<CategoryItem | null> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const dbPatch: Record<string, unknown> = {};
      if (patch.name !== undefined) dbPatch.name = patch.name;
      if (patch.slug !== undefined) dbPatch.slug = patch.slug;
      if (patch.nameYo !== undefined) dbPatch.name_yo = patch.nameYo;
      if (patch.description !== undefined) dbPatch.description = patch.description;
      if (patch.sortOrder !== undefined) dbPatch.sort_order = patch.sortOrder;
      if (patch.active !== undefined) dbPatch.active = patch.active;

      const { data, error } = await sb.from('categories').update(dbPatch).eq('id', id).select().single();
      if (!error && data) return mapCategoryRow(data as Record<string, unknown>);
    }

    const state = readLocalState();
    const idx = state.categories.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    state.categories[idx] = { ...state.categories[idx], ...patch, id };
    writeLocalState(state);
    return state.categories[idx];
  },

  async deleteCategory(id: string): Promise<boolean> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from('categories').delete().eq('id', id);
      if (!error) return true;
    }

    const state = readLocalState();
    const before = state.categories.length;
    state.categories = state.categories.filter((c) => c.id !== id);
    if (state.categories.length === before) return false;
    writeLocalState(state);
    return true;
  },

  async getProducts(includeInactive = false): Promise<Product[]> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      let query = sb.from('products').select('*').order('created_at', { ascending: false });
      if (!includeInactive) query = query.eq('active', true);
      const { data, error } = await query;
      if (!error && data && data.length > 0) {
        return data.map((r) => mapProductRow(r as Record<string, unknown>));
      }
    }
    const local = readLocalState();
    return includeInactive ? local.products : local.products.filter((p) => p.active);
  },

  async getProductById(idOrSlug: string): Promise<Product | null> {
    const list = await this.getProducts(true);
    return list.find((p) => p.id === idOrSlug || p.slug === idOrSlug) ?? null;
  },

  async createProduct(input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): Promise<Product> {
    const now = new Date().toISOString();
    const product: Product = {
      ...input,
      id: `prod-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: now,
      updatedAt: now,
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('products')
        .insert({
          slug: product.slug,
          name: product.name,
          name_yo: product.nameYo ?? null,
          subtitle: product.subtitle ?? null,
          subtitle_yo: product.subtitleYo ?? null,
          description: product.description,
          description_yo: product.descriptionYo ?? null,
          price: product.price,
          cost_price: product.costPrice ?? 0,
          category: product.category,
          image_url: product.imageUrl,
          indications: product.indications,
          usage_guide: product.usageGuide,
          usage_guide_yo: product.usageGuideYo ?? null,
          size_label: product.sizeLabel,
          stock_count: product.stockCount,
          low_stock_threshold: product.lowStockThreshold ?? 5,
          featured: product.featured,
          trending: product.trending,
          active: product.active,
        })
        .select()
        .single();
      if (!error && data) return mapProductRow(data as Record<string, unknown>);
    }

    const state = readLocalState();
    state.products.unshift(product);
    writeLocalState(state);
    return product;
  },

  async updateProduct(id: string, patch: Partial<Product>): Promise<Product | null> {
    const now = new Date().toISOString();
    const sb = getSupabaseAdminClient();
    if (sb) {
      const dbPatch: Record<string, unknown> = { updated_at: now };
      if (patch.name !== undefined) dbPatch.name = patch.name;
      if (patch.nameYo !== undefined) dbPatch.name_yo = patch.nameYo;
      if (patch.slug !== undefined) dbPatch.slug = patch.slug;
      if (patch.subtitle !== undefined) dbPatch.subtitle = patch.subtitle;
      if (patch.subtitleYo !== undefined) dbPatch.subtitle_yo = patch.subtitleYo;
      if (patch.description !== undefined) dbPatch.description = patch.description;
      if (patch.descriptionYo !== undefined) dbPatch.description_yo = patch.descriptionYo;
      if (patch.price !== undefined) dbPatch.price = patch.price;
      if (patch.costPrice !== undefined) dbPatch.cost_price = patch.costPrice;
      if (patch.category !== undefined) dbPatch.category = patch.category;
      if (patch.imageUrl !== undefined) dbPatch.image_url = patch.imageUrl;
      if (patch.indications !== undefined) dbPatch.indications = patch.indications;
      if (patch.usageGuide !== undefined) dbPatch.usage_guide = patch.usageGuide;
      if (patch.usageGuideYo !== undefined) dbPatch.usage_guide_yo = patch.usageGuideYo;
      if (patch.sizeLabel !== undefined) dbPatch.size_label = patch.sizeLabel;
      if (patch.stockCount !== undefined) dbPatch.stock_count = patch.stockCount;
      if (patch.lowStockThreshold !== undefined) dbPatch.low_stock_threshold = patch.lowStockThreshold;
      if (patch.featured !== undefined) dbPatch.featured = patch.featured;
      if (patch.trending !== undefined) dbPatch.trending = patch.trending;
      if (patch.active !== undefined) dbPatch.active = patch.active;

      const { data, error } = await sb.from('products').update(dbPatch).eq('id', id).select().single();
      if (!error && data) return mapProductRow(data as Record<string, unknown>);
    }

    const state = readLocalState();
    const idx = state.products.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    state.products[idx] = { ...state.products[idx], ...patch, id, updatedAt: now };
    writeLocalState(state);
    return state.products[idx];
  },

  async deleteProduct(id: string): Promise<boolean> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from('products').delete().eq('id', id);
      if (!error) return true;
    }

    const state = readLocalState();
    const before = state.products.length;
    state.products = state.products.filter((p) => p.id !== id);
    if (state.products.length === before) return false;
    writeLocalState(state);
    return true;
  },

  async getInventoryLogs(limit = 50): Promise<InventoryLog[]> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('inventory_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (!error && data) {
        return data.map((r) => ({
          id: String(r.id),
          productId: String(r.product_id),
          productName: String(r.product_name),
          delta: Number(r.delta),
          previousStock: Number(r.previous_stock),
          newStock: Number(r.new_stock),
          reason: r.reason as InventoryLog['reason'],
          note: r.note ? String(r.note) : undefined,
          actorEmail: r.actor_email ? String(r.actor_email) : undefined,
          createdAt: String(r.created_at),
        }));
      }
    }
    return readLocalState().inventoryLogs.slice(0, limit);
  },

  async adjustProductStock(input: {
    productId: string;
    delta: number;
    reason: InventoryLog['reason'];
    note?: string;
    actorEmail?: string;
  }): Promise<{ product: Product; log: InventoryLog } | null> {
    const current = await this.getProductById(input.productId);
    if (!current) return null;

    const previousStock = current.stockCount;
    const newStock = Math.max(0, previousStock + Math.round(input.delta));
    const actualDelta = newStock - previousStock;

    const updated = await this.updateProduct(current.id, { stockCount: newStock });
    if (!updated) return null;

    const log: InventoryLog = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      productId: current.id,
      productName: current.name,
      delta: actualDelta,
      previousStock,
      newStock,
      reason: input.reason,
      note: input.note,
      actorEmail: input.actorEmail,
      createdAt: new Date().toISOString(),
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      await sb.from('inventory_logs').insert({
        product_id: log.productId,
        product_name: log.productName,
        delta: log.delta,
        previous_stock: log.previousStock,
        new_stock: log.newStock,
        reason: log.reason,
        note: log.note ?? null,
        actor_email: log.actorEmail ?? null,
      });
    } else {
      const state = readLocalState();
      state.inventoryLogs.unshift(log);
      if (state.inventoryLogs.length > 200) {
        state.inventoryLogs = state.inventoryLogs.slice(0, 200);
      }
      writeLocalState(state);
    }

    return { product: updated, log };
  },

  async getDeliveryZones(): Promise<DeliveryZone[]> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from('delivery_zones').select('*');
      if (!error && data && data.length > 0) {
        return data.map((r) => ({
          id: String(r.id),
          name: String(r.name),
          eta: String(r.eta),
          fee: Number(r.fee ?? 0),
          notes: String(r.notes ?? ''),
          active: r.active !== false,
        }));
      }
    }
    return readLocalState().deliveryZones;
  },

  async updateDeliveryZone(id: string, patch: Partial<DeliveryZone>): Promise<DeliveryZone | null> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('delivery_zones')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (!error && data) {
        return {
          id: String(data.id),
          name: String(data.name),
          eta: String(data.eta),
          fee: Number(data.fee ?? 0),
          notes: String(data.notes ?? ''),
          active: data.active !== false,
        };
      }
    }
    const state = readLocalState();
    const idx = state.deliveryZones.findIndex((z) => z.id === id);
    if (idx === -1) return null;
    state.deliveryZones[idx] = { ...state.deliveryZones[idx], ...patch, id };
    writeLocalState(state);
    return state.deliveryZones[idx];
  },

  async getOrders(): Promise<Order[]> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) return data.map((r) => mapOrderRow(r as Record<string, unknown>));
    }
    return readLocalState().orders;
  },

  async findOrderByTrackingCode(code: string): Promise<Order | null> {
    const normalized = code.trim().toUpperCase();
    const orders = await this.getOrders();
    return orders.find((o) => o.trackingCode.toUpperCase() === normalized) ?? null;
  },

  async findOrdersByPhone(phone: string): Promise<Order[]> {
    const target = normalizePhoneDigits(phone);
    if (!target) return [];
    const orders = await this.getOrders();
    return orders
      .filter((o) => normalizePhoneDigits(o.customerPhone) === target)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async createOrder(orderInput: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>): Promise<Order> {
    const now = new Date().toISOString();
    const order: Order = {
      ...orderInput,
      statusHistory: orderInput.statusHistory ?? [
        { status: orderInput.status, timestamp: now, note: 'Order logged at checkout.' },
      ],
      id: `ord-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: now,
      updatedAt: now,
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('orders')
        .insert({
          tracking_code: order.trackingCode,
          customer_name: order.customerName,
          customer_phone: order.customerPhone,
          customer_email: order.customerEmail ?? null,
          delivery_zone_id: order.deliveryZoneId,
          delivery_zone_name: order.deliveryZoneName,
          delivery_address: order.deliveryAddress,
          items: order.items,
          subtotal: order.subtotal,
          delivery_fee: order.deliveryFee,
          total: order.total,
          payment_method: order.paymentMethod,
          status: order.status,
          waybill_number: order.waybillNumber ?? null,
          courier_name: order.courierName ?? null,
          estimated_delivery_eta: order.estimatedDeliveryEta ?? null,
          status_history: order.statusHistory ?? [],
          notes: order.notes ?? null,
          source: order.source,
        })
        .select()
        .single();
      if (!error && data) return mapOrderRow(data as Record<string, unknown>);
    }

    const state = readLocalState();
    state.orders.unshift(order);
    writeLocalState(state);
    return order;
  },

  async updateOrderDetails(
    id: string,
    patch: {
      status?: OrderStatus;
      waybillNumber?: string;
      courierName?: string;
      estimatedDeliveryEta?: string;
      note?: string;
      actorEmail?: string;
    }
  ): Promise<{ order: Order; statusChanged: boolean } | null> {
    const orders = await this.getOrders();
    const existing = orders.find((o) => o.id === id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const nextStatus = patch.status ?? existing.status;
    const statusChanged = nextStatus !== existing.status;

    const nextHistory: OrderStatusHistoryEntry[] = [...(existing.statusHistory ?? [])];
    if (nextHistory.length === 0) {
      nextHistory.push({ status: existing.status, timestamp: existing.createdAt });
    }
    if (statusChanged || patch.note) {
      nextHistory.push({
        status: nextStatus,
        timestamp: now,
        note: patch.note || (patch.waybillNumber ? `Waybill: ${patch.waybillNumber}` : undefined),
      });
    }

    const updatedOrder: Order = {
      ...existing,
      status: nextStatus,
      waybillNumber: patch.waybillNumber !== undefined ? patch.waybillNumber : existing.waybillNumber,
      courierName: patch.courierName !== undefined ? patch.courierName : existing.courierName,
      estimatedDeliveryEta:
        patch.estimatedDeliveryEta !== undefined
          ? patch.estimatedDeliveryEta
          : existing.estimatedDeliveryEta,
      statusHistory: nextHistory,
      updatedAt: now,
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('orders')
        .update({
          status: updatedOrder.status,
          waybill_number: updatedOrder.waybillNumber ?? null,
          courier_name: updatedOrder.courierName ?? null,
          estimated_delivery_eta: updatedOrder.estimatedDeliveryEta ?? null,
          status_history: updatedOrder.statusHistory,
          updated_at: now,
        })
        .eq('id', id)
        .select()
        .single();
      if (!error && data) {
        if (statusChanged && (nextStatus === 'Confirmed' || nextStatus === 'Dispatched')) {
          const alreadyDeducted = (existing.statusHistory ?? []).some(
            (h) => h.status === 'Confirmed' || h.status === 'Dispatched' || h.status === 'Delivered'
          );
          if (!alreadyDeducted) {
            for (const item of existing.items) {
              await this.adjustProductStock({
                productId: item.productId,
                delta: -item.quantity,
                reason: 'order_confirmed',
                note: `Order ${existing.trackingCode} ${nextStatus.toLowerCase()}`,
                actorEmail: patch.actorEmail,
              });
            }
          }
        }
        return { order: mapOrderRow(data as Record<string, unknown>), statusChanged };
      }
    }

    const state = readLocalState();
    const idx = state.orders.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    state.orders[idx] = updatedOrder;
    writeLocalState(state);

    if (statusChanged && (nextStatus === 'Confirmed' || nextStatus === 'Dispatched')) {
      const alreadyDeducted = (existing.statusHistory ?? []).some(
        (h) => h.status === 'Confirmed' || h.status === 'Dispatched' || h.status === 'Delivered'
      );
      if (!alreadyDeducted) {
        for (const item of existing.items) {
          await this.adjustProductStock({
            productId: item.productId,
            delta: -item.quantity,
            reason: 'order_confirmed',
            note: `Order ${existing.trackingCode} ${nextStatus.toLowerCase()}`,
            actorEmail: patch.actorEmail,
          });
        }
      }
    }

    return { order: updatedOrder, statusChanged };
  },

  async getConsultations(): Promise<Consultation[]> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('consultations')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        return data.map((r) => ({
          id: String(r.id),
          customerName: String(r.customer_name),
          customerPhone: String(r.customer_phone),
          category: String(r.category),
          preferredWindow: String(r.preferred_window),
          concernSummary: String(r.concern_summary),
          status: r.status as ConsultationStatus,
          createdAt: String(r.created_at),
        }));
      }
    }
    return readLocalState().consultations;
  },

  async createConsultation(
    input: Omit<Consultation, 'id' | 'createdAt' | 'status'>
  ): Promise<Consultation> {
    const item: Consultation = {
      ...input,
      id: `con-${crypto.randomUUID().slice(0, 8)}`,
      status: 'New',
      createdAt: new Date().toISOString(),
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('consultations')
        .insert({
          customer_name: item.customerName,
          customer_phone: item.customerPhone,
          category: item.category,
          preferred_window: item.preferredWindow,
          concern_summary: item.concernSummary,
          status: item.status,
        })
        .select()
        .single();
      if (!error && data) {
        return {
          id: String(data.id),
          customerName: String(data.customer_name),
          customerPhone: String(data.customer_phone),
          category: String(data.category),
          preferredWindow: String(data.preferred_window),
          concernSummary: String(data.concern_summary),
          status: data.status as ConsultationStatus,
          createdAt: String(data.created_at),
        };
      }
    }

    const state = readLocalState();
    state.consultations.unshift(item);
    writeLocalState(state);
    return item;
  },

  async updateConsultationStatus(id: string, status: ConsultationStatus): Promise<Consultation | null> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('consultations')
        .update({ status })
        .eq('id', id)
        .select()
        .single();
      if (!error && data) {
        return {
          id: String(data.id),
          customerName: String(data.customer_name),
          customerPhone: String(data.customer_phone),
          category: String(data.category),
          preferredWindow: String(data.preferred_window),
          concernSummary: String(data.concern_summary),
          status: data.status as ConsultationStatus,
          createdAt: String(data.created_at),
        };
      }
    }

    const state = readLocalState();
    const idx = state.consultations.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    state.consultations[idx] = { ...state.consultations[idx], status };
    writeLocalState(state);
    return state.consultations[idx];
  },

  async getFaqs(): Promise<FaqItem[]> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from('faqs').select('*').order('sort_order', { ascending: true });
      if (!error && data && data.length > 0) {
        return data.map((r) => ({
          id: String(r.id),
          question: String(r.question),
          answer: String(r.answer),
          sortOrder: Number(r.sort_order ?? 0),
          active: r.active !== false,
        }));
      }
    }
    return readLocalState().faqs;
  },

  async createFaq(input: { question: string; answer: string }): Promise<FaqItem> {
    const state = readLocalState();
    const faq: FaqItem = {
      id: `faq-${crypto.randomUUID().slice(0, 8)}`,
      question: input.question,
      answer: input.answer,
      sortOrder: state.faqs.length + 1,
      active: true,
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('faqs')
        .insert({
          question: faq.question,
          answer: faq.answer,
          sort_order: faq.sortOrder,
          active: true,
        })
        .select()
        .single();
      if (!error && data) {
        return {
          id: String(data.id),
          question: String(data.question),
          answer: String(data.answer),
          sortOrder: Number(data.sort_order ?? 0),
          active: data.active !== false,
        };
      }
    }

    state.faqs.push(faq);
    writeLocalState(state);
    return faq;
  },

  async deleteFaq(id: string): Promise<boolean> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from('faqs').delete().eq('id', id);
      if (!error) return true;
    }
    const state = readLocalState();
    const before = state.faqs.length;
    state.faqs = state.faqs.filter((f) => f.id !== id);
    if (state.faqs.length === before) return false;
    writeLocalState(state);
    return true;
  },

  async getGallery(): Promise<GalleryItem[]> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('gallery_items')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data && data.length > 0) {
        return data.map((r) => ({
          id: String(r.id),
          title: String(r.title),
          caption: String(r.caption ?? ''),
          mediaType: r.media_type === 'video' ? 'video' : 'photo',
          mediaUrl: String(r.media_url),
          createdAt: String(r.created_at),
        }));
      }
    }
    return readLocalState().gallery;
  },

  async createGalleryItem(input: {
    title: string;
    caption: string;
    mediaUrl: string;
  }): Promise<GalleryItem> {
    const item: GalleryItem = {
      id: `gal-${crypto.randomUUID().slice(0, 8)}`,
      title: input.title,
      caption: input.caption,
      mediaType: 'photo',
      mediaUrl: input.mediaUrl,
      createdAt: new Date().toISOString(),
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('gallery_items')
        .insert({
          title: item.title,
          caption: item.caption,
          media_type: 'photo',
          media_url: item.mediaUrl,
        })
        .select()
        .single();
      if (!error && data) {
        return {
          id: String(data.id),
          title: String(data.title),
          caption: String(data.caption ?? ''),
          mediaType: 'photo',
          mediaUrl: String(data.media_url),
          createdAt: String(data.created_at),
        };
      }
    }

    const state = readLocalState();
    state.gallery.unshift(item);
    writeLocalState(state);
    return item;
  },

  async deleteGalleryItem(id: string): Promise<boolean> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from('gallery_items').delete().eq('id', id);
      if (!error) return true;
    }
    const state = readLocalState();
    const before = state.gallery.length;
    state.gallery = state.gallery.filter((g) => g.id !== id);
    if (state.gallery.length === before) return false;
    writeLocalState(state);
    return true;
  },

  async getSettings(): Promise<StoreSettings> {
    const local = readLocalState();
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from('store_settings').select('*').eq('id', 'default').single();
      if (!error && data) return mapSettingsRow(data as Record<string, unknown>, local.settings);
    }
    return local.settings;
  },

  async updateSettings(patch: Partial<StoreSettings>): Promise<StoreSettings> {
    const now = new Date().toISOString();
    const state = readLocalState();
    const next: StoreSettings = { ...state.settings, ...patch, updatedAt: now };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from('store_settings').upsert({
        id: 'default',
        business_name: next.businessName,
        label_brand_name: next.labelBrandName,
        tagline: next.tagline,
        contact_address: next.contactAddress,
        contact_email: next.contactEmail,
        contact_phone: next.contactPhone,
        whatsapp_number: next.whatsappNumber,
        secondary_phone: next.secondaryPhone,
        business_hours: next.businessHours,
        sunday_hours: next.sundayHours,
        google_place_id: next.googlePlaceId,
        google_reviews_enabled: next.googleReviewsEnabled,
        android_min_version: next.androidMinVersion,
        announcement_text: next.announcementText,
        updated_at: now,
      });
      if (!error) return next;
    }

    state.settings = next;
    writeLocalState(state);
    return next;
  },

  async getPushSubscriptions(): Promise<PushSubscriptionRecord[]> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from('push_subscriptions').select('*');
      if (!error && data) {
        return data.map((r) => ({
          id: String(r.id),
          kind: r.kind === 'fcm' ? 'fcm' : 'web',
          trackingCode: r.tracking_code ? String(r.tracking_code) : undefined,
          customerPhone: r.customer_phone ? String(r.customer_phone) : undefined,
          endpoint: r.endpoint ? String(r.endpoint) : undefined,
          keys: r.keys as PushSubscriptionRecord['keys'],
          fcmToken: r.fcm_token ? String(r.fcm_token) : undefined,
          platform: r.platform === 'android' ? 'android' : 'web',
          createdAt: String(r.created_at),
        }));
      }
    }
    return readLocalState().pushSubscriptions;
  },

  async upsertPushSubscription(
    input: Omit<PushSubscriptionRecord, 'id' | 'createdAt'>
  ): Promise<PushSubscriptionRecord> {
    const identifier =
      input.kind === 'web'
        ? crypto.createHash('sha256').update(input.endpoint || '').digest('hex').slice(0, 16)
        : crypto.createHash('sha256').update(input.fcmToken || '').digest('hex').slice(0, 16);

    const record: PushSubscriptionRecord = {
      ...input,
      id: `push-${identifier}`,
      createdAt: new Date().toISOString(),
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from('push_subscriptions').upsert({
        id: record.id,
        kind: record.kind,
        tracking_code: record.trackingCode ?? null,
        customer_phone: record.customerPhone ?? null,
        endpoint: record.endpoint ?? null,
        keys: record.keys ?? null,
        fcm_token: record.fcmToken ?? null,
        platform: record.platform,
        created_at: record.createdAt,
      });
      if (!error) return record;
    }

    const state = readLocalState();
    const existingIdx = state.pushSubscriptions.findIndex((s) => s.id === record.id);
    if (existingIdx >= 0) {
      state.pushSubscriptions[existingIdx] = record;
    } else {
      state.pushSubscriptions.unshift(record);
    }
    writeLocalState(state);
    return record;
  },

  async getAnalyticsEvents(): Promise<AnalyticsEvent[]> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('analytics_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);
      if (!error && data) {
        return data.map((r) => ({
          id: String(r.id),
          eventType: r.event_type as AnalyticsEvent['eventType'],
          path: String(r.path ?? '/'),
          productId: r.product_id ? String(r.product_id) : undefined,
          source: r.source === 'android' ? 'android' : 'web',
          createdAt: String(r.created_at),
        }));
      }
    }
    return readLocalState().analyticsEvents;
  },

  async recordAnalyticsEvent(
    input: Omit<AnalyticsEvent, 'id' | 'createdAt'>
  ): Promise<void> {
    const event: AnalyticsEvent = {
      ...input,
      id: `ev-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from('analytics_events').insert({
        event_type: event.eventType,
        path: event.path,
        product_id: event.productId ?? null,
        source: event.source,
      });
      if (!error) return;
    }

    const state = readLocalState();
    state.analyticsEvents.unshift(event);
    if (state.analyticsEvents.length > 1000) {
      state.analyticsEvents = state.analyticsEvents.slice(0, 1000);
    }
    writeLocalState(state);
  },

  async getAdminCredential(): Promise<{ email: string; passwordHash: string } | null> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('admin_credentials')
        .select('*')
        .eq('id', 'primary')
        .single();
      if (!error && data && data.password_hash) {
        return { email: String(data.email), passwordHash: String(data.password_hash) };
      }
    }
    return readLocalState().adminCredential;
  },

  async saveAdminCredential(email: string, passwordHash: string): Promise<void> {
    const now = new Date().toISOString();
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from('admin_credentials').upsert({
        id: 'primary',
        email,
        password_hash: passwordHash,
        updated_at: now,
      });
      if (!error) return;
    }
    const state = readLocalState();
    state.adminCredential = { email, passwordHash, updatedAt: now };
    writeLocalState(state);
  },

  async getReviews(productId?: string): Promise<ProductReview[]> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      let query = sb
        .from('product_reviews')
        .select('*')
        .order('created_at', { ascending: false });
      if (productId) {
        query = query.eq('product_id', productId);
      }
      const { data, error } = await query;
      if (!error && data) {
        return data.map((r) => ({
          id: String(r.id),
          productId: String(r.product_id),
          reviewerName: String(r.reviewer_name),
          location: r.location ? String(r.location) : undefined,
          rating: Math.min(5, Math.max(1, Number(r.rating ?? 5))),
          title: r.title ? String(r.title) : undefined,
          comment: String(r.comment ?? ''),
          verifiedPurchase: Boolean(r.verified_purchase),
          createdAt: String(r.created_at),
        }));
      }
    }

    const list = readLocalState().reviews ?? [];
    const sorted = [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return productId ? sorted.filter((r) => r.productId === productId) : sorted;
  },

  async createReview(
    input: Omit<ProductReview, 'id' | 'createdAt'>
  ): Promise<ProductReview> {
    const review: ProductReview = {
      ...input,
      id: `rev-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('product_reviews')
        .insert({
          product_id: review.productId,
          reviewer_name: review.reviewerName,
          location: review.location ?? null,
          rating: review.rating,
          title: review.title ?? null,
          comment: review.comment,
          verified_purchase: review.verifiedPurchase,
        })
        .select()
        .single();
      if (!error && data) {
        return {
          id: String(data.id),
          productId: String(data.product_id),
          reviewerName: String(data.reviewer_name),
          location: data.location ? String(data.location) : undefined,
          rating: Math.min(5, Math.max(1, Number(data.rating ?? 5))),
          title: data.title ? String(data.title) : undefined,
          comment: String(data.comment ?? ''),
          verifiedPurchase: Boolean(data.verified_purchase),
          createdAt: String(data.created_at),
        };
      }
    }

    const state = readLocalState();
    state.reviews = [review, ...(state.reviews ?? [])];
    writeLocalState(state);
    return review;
  },

  async deleteReview(id: string): Promise<boolean> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from('product_reviews').delete().eq('id', id);
      if (!error) return true;
    }
    const state = readLocalState();
    const list = state.reviews ?? [];
    const next = list.filter((r) => r.id !== id);
    if (next.length === list.length) return false;
    state.reviews = next;
    writeLocalState(state);
    return true;
  },

  async saveUploadedImage(
    buffer: Buffer,
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp'
  ): Promise<{ url: string; storage: 'supabase' | 'local' }> {
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const fileName = `${crypto.randomUUID()}.${ext}`;

    const sb = getSupabaseAdminClient();
    if (sb) {
      const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'product-images';
      const { error } = await sb.storage.from(bucket).upload(fileName, buffer, {
        contentType: mimeType,
        upsert: false,
      });
      if (!error) {
        const { data } = sb.storage.from(bucket).getPublicUrl(fileName);
        if (data?.publicUrl) {
          return { url: data.publicUrl, storage: 'supabase' };
        }
      }
    }

    const dirsOk = ensureLocalDirs();
    if (dirsOk) {
      try {
        const targetPath = path.resolve(UPLOADS_DIR, fileName);
        if (targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          fs.writeFileSync(targetPath, buffer);
          return { url: `/uploads/${fileName}`, storage: 'local' };
        }
      } catch (err) {
        console.warn('Disk upload failed, falling back to base64 data URI:', err);
      }
    }

    return {
      url: `data:${mimeType};base64,${buffer.toString('base64')}`,
      storage: 'local',
    };
  },

  async getAiProviders(): Promise<AiProviderConfig[]> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('ai_providers')
        .select('*')
        .order('priority', { ascending: true });
      if (error || !data) throw new Error('AI provider storage is unavailable.');
      if (data) {
        const rows = data as Array<Record<string, unknown>>;
        const providers = rows.map(mapAiProviderRow);
        for (const row of rows) {
          const storedKey = String(row.api_key ?? '');
          if (storedKey && !storedKey.startsWith('enc:v1:')) {
            await sb.from('ai_providers').update({ api_key: encryptProviderApiKey(storedKey) }).eq('id', String(row.id));
          }
        }
        return providers;
      }
    }
    const state = readLocalState();
    const list = [...(state.aiProviders ?? [])].sort((a, b) => a.priority - b.priority);
    let migratedPlaintextKey = false;
    const providers = list.map((provider) => {
      const storedKey = String(provider.apiKey ?? '');
      if (storedKey && !storedKey.startsWith('enc:v1:')) migratedPlaintextKey = true;
      return {
        ...provider,
        models: provider.models?.length ? provider.models : provider.model ? [provider.model] : [],
        apiKey: decryptProviderApiKey(storedKey),
      };
    });
    if (migratedPlaintextKey) {
      state.aiProviders = providers.map((provider) => ({ ...provider, apiKey: encryptProviderApiKey(provider.apiKey) }));
      writeLocalState(state);
    }
    return providers;
  },

  async createAiProvider(
    input: Omit<AiProviderConfig, 'id' | 'priority' | 'createdAt' | 'updatedAt'>
  ): Promise<AiProviderConfig> {
    const existing = await this.getAiProviders();
    const now = new Date().toISOString();
    const maxPriority = existing.reduce((max, p) => Math.max(max, p.priority), 0);
    const provider: AiProviderConfig = {
      ...input,
      id: `aip-${crypto.randomUUID().slice(0, 8)}`,
      priority: maxPriority + 1,
      lastStatus: input.lastStatus ?? 'untested',
      createdAt: now,
      updatedAt: now,
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('ai_providers')
        .insert({
          id: provider.id,
          name: provider.name,
          provider_type: provider.providerType,
          base_url: provider.baseUrl,
          model: provider.model,
          models: provider.models,
          api_key: encryptProviderApiKey(provider.apiKey),
          priority: provider.priority,
          active: provider.active,
          timeout_ms: provider.timeoutMs,
          last_status: provider.lastStatus ?? 'untested',
          created_at: now,
          updated_at: now,
        })
        .select()
        .single();
      if (error || !data) throw new Error('AI provider could not be saved to shared storage.');
      return mapAiProviderRow(data as Record<string, unknown>);
    }

    const state = readLocalState();
    const storedProvider = { ...provider, apiKey: encryptProviderApiKey(provider.apiKey) };
    state.aiProviders = [...(state.aiProviders ?? []), storedProvider].sort(
      (a, b) => a.priority - b.priority
    );
    writeLocalState(state);
    return provider;
  },

  async updateAiProvider(
    id: string,
    patch: Partial<AiProviderConfig>
  ): Promise<AiProviderConfig | null> {
    const now = new Date().toISOString();
    const sb = getSupabaseAdminClient();
    if (sb) {
      const dbPatch: Record<string, unknown> = { updated_at: now };
      if (patch.name !== undefined) dbPatch.name = patch.name;
      if (patch.providerType !== undefined) dbPatch.provider_type = patch.providerType;
      if (patch.baseUrl !== undefined) dbPatch.base_url = patch.baseUrl;
      if (patch.model !== undefined) dbPatch.model = patch.model;
      if (patch.models !== undefined) dbPatch.models = patch.models;
      if (patch.apiKey !== undefined) dbPatch.api_key = encryptProviderApiKey(patch.apiKey);
      if (patch.priority !== undefined) dbPatch.priority = patch.priority;
      if (patch.active !== undefined) dbPatch.active = patch.active;
      if (patch.timeoutMs !== undefined) dbPatch.timeout_ms = patch.timeoutMs;
      if (patch.lastStatus !== undefined) dbPatch.last_status = patch.lastStatus;
      if (patch.lastLatencyMs !== undefined) dbPatch.last_latency_ms = patch.lastLatencyMs;
      if (patch.lastError !== undefined) dbPatch.last_error = patch.lastError;
      if (patch.lastTestedAt !== undefined) dbPatch.last_tested_at = patch.lastTestedAt;

      const { data, error } = await sb
        .from('ai_providers')
        .update(dbPatch)
        .eq('id', id)
        .select()
        .single();
      if (error || !data) throw new Error('AI provider changes could not be saved to shared storage.');
      return mapAiProviderRow(data as Record<string, unknown>);
    }

    const state = readLocalState();
    const list = state.aiProviders ?? [];
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    const storedKey = patch.apiKey !== undefined
      ? encryptProviderApiKey(patch.apiKey)
      : list[idx].apiKey;
    list[idx] = { ...list[idx], ...patch, apiKey: storedKey, id, updatedAt: now };
    state.aiProviders = [...list].sort((a, b) => a.priority - b.priority);
    writeLocalState(state);
    const updated = state.aiProviders.find((p) => p.id === id);
    return updated ? { ...updated, apiKey: decryptProviderApiKey(updated.apiKey) } : null;
  },

  async deleteAiProvider(id: string): Promise<boolean> {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from('ai_providers').delete().eq('id', id);
      if (error) throw new Error('AI provider could not be removed from shared storage.');
      return true;
    }
    const state = readLocalState();
    const list = state.aiProviders ?? [];
    const next = list.filter((p) => p.id !== id);
    if (next.length === list.length) return false;
    state.aiProviders = next.map((p, index) => ({ ...p, priority: index + 1 }));
    writeLocalState(state);
    return true;
  },

  async reorderAiProviders(orderedIds: string[]): Promise<AiProviderConfig[]> {
    const current = await this.getAiProviders();
    const map = new Map(current.map((p) => [p.id, p]));
    const ordered: AiProviderConfig[] = [];

    for (const id of orderedIds) {
      const item = map.get(id);
      if (item) {
        ordered.push(item);
        map.delete(id);
      }
    }
    for (const remaining of map.values()) {
      ordered.push(remaining);
    }

    const now = new Date().toISOString();
    const normalized = ordered.map((item, idx) => ({
      ...item,
      priority: idx + 1,
      updatedAt: now,
    }));

    const sb = getSupabaseAdminClient();
    if (sb) {
      for (const item of normalized) {
        await sb
          .from('ai_providers')
          .update({ priority: item.priority, updated_at: now })
          .eq('id', item.id);
      }
      return normalized;
    }

    const state = readLocalState();
    state.aiProviders = normalized.map((provider) => ({
      ...provider,
      apiKey: encryptProviderApiKey(provider.apiKey),
    }));
    writeLocalState(state);
    return normalized;
  },

  async recordAiProviderOutcome(
    id: string,
    outcome: { status: 'ok' | 'error'; latencyMs?: number; error?: string }
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.updateAiProvider(id, {
      lastStatus: outcome.status,
      lastLatencyMs: outcome.latencyMs,
      lastError: outcome.status === 'ok' ? '' : outcome.error?.slice(0, 240) ?? 'Request failed',
      lastTestedAt: now,
    });
  },

  async getAppUpdatesConfig(): Promise<AppUpdatesConfig> {
    const local = readLocalState();
    const fallback = local.appUpdates ?? createInitialSeedState().appUpdates!;
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('app_updates')
        .select('*')
        .eq('id', 'default')
        .single();
      if (!error && data) {
        const row = data as Record<string, unknown>;
        return {
          githubRepo: String(row.github_repo ?? fallback.githubRepo),
          autoSyncGithub: row.auto_sync_github !== false,
          customer: {
            ...fallback.customer,
            ...((row.customer_release as Record<string, unknown>) ?? {}),
            target: 'customer',
          },
          admin: {
            ...fallback.admin,
            ...((row.admin_release as Record<string, unknown>) ?? {}),
            target: 'admin',
          },
          updatedAt: String(row.updated_at ?? fallback.updatedAt),
        };
      }
    }
    return fallback;
  },

  async updateAppUpdatesConfig(
    patch: Partial<{
      githubRepo: string;
      autoSyncGithub: boolean;
      customer: Partial<AppUpdatesConfig['customer']>;
      admin: Partial<AppUpdatesConfig['admin']>;
    }>
  ): Promise<AppUpdatesConfig> {
    const now = new Date().toISOString();
    const current = await this.getAppUpdatesConfig();
    const next: AppUpdatesConfig = {
      githubRepo: patch.githubRepo !== undefined ? patch.githubRepo : current.githubRepo,
      autoSyncGithub:
        patch.autoSyncGithub !== undefined ? patch.autoSyncGithub : current.autoSyncGithub,
      customer: {
        ...current.customer,
        ...(patch.customer ?? {}),
        target: 'customer',
      },
      admin: {
        ...current.admin,
        ...(patch.admin ?? {}),
        target: 'admin',
      },
      updatedAt: now,
    };

    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from('app_updates').upsert({
        id: 'default',
        github_repo: next.githubRepo,
        auto_sync_github: next.autoSyncGithub,
        customer_release: next.customer,
        admin_release: next.admin,
        updated_at: now,
      });
      if (!error) return next;
    }

    const state = readLocalState();
    state.appUpdates = next;
    writeLocalState(state);
    return next;
  },
};
