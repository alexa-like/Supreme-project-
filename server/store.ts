import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AnalyticsEvent,
  Consultation,
  ConsultationStatus,
  DeliveryZone,
  FaqItem,
  GalleryItem,
  Order,
  OrderStatus,
  Product,
  ProductReview,
  StoreSettings,
} from '../src/types/domain';
import { createInitialSeedState, type LocalDatabaseState } from './seed';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'store.json');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

function getSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_ANON_KEY?.trim())
  );
}

function ensureLocalDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function readLocalState(): LocalDatabaseState {
  ensureLocalDirs();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialSeedState();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as LocalDatabaseState;
    if (!Array.isArray(parsed.reviews)) {
      parsed.reviews = createInitialSeedState().reviews;
    }
    return parsed;
  } catch {
    const fallback = createInitialSeedState();
    fs.writeFileSync(DB_FILE, JSON.stringify(fallback, null, 2), 'utf8');
    return fallback;
  }
}

function writeLocalState(state: LocalDatabaseState): void {
  ensureLocalDirs();
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

// Mapper helpers for Supabase snake_case rows <-> domain camelCase objects
function mapProductRow(row: Record<string, unknown>): Product {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    subtitle: row.subtitle ? String(row.subtitle) : undefined,
    description: String(row.description ?? ''),
    price: Number(row.price ?? 0),
    category: row.category as Product['category'],
    imageUrl: String(row.image_url ?? ''),
    indications: Array.isArray(row.indications) ? row.indications.map(String) : [],
    usageGuide: String(row.usage_guide ?? ''),
    sizeLabel: String(row.size_label ?? 'Standard'),
    stockCount: Number(row.stock_count ?? 0),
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

export const store = {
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
          subtitle: product.subtitle ?? null,
          description: product.description,
          price: product.price,
          category: product.category,
          image_url: product.imageUrl,
          indications: product.indications,
          usage_guide: product.usageGuide,
          size_label: product.sizeLabel,
          stock_count: product.stockCount,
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
      if (patch.slug !== undefined) dbPatch.slug = patch.slug;
      if (patch.subtitle !== undefined) dbPatch.subtitle = patch.subtitle;
      if (patch.description !== undefined) dbPatch.description = patch.description;
      if (patch.price !== undefined) dbPatch.price = patch.price;
      if (patch.category !== undefined) dbPatch.category = patch.category;
      if (patch.imageUrl !== undefined) dbPatch.image_url = patch.imageUrl;
      if (patch.indications !== undefined) dbPatch.indications = patch.indications;
      if (patch.usageGuide !== undefined) dbPatch.usage_guide = patch.usageGuide;
      if (patch.sizeLabel !== undefined) dbPatch.size_label = patch.sizeLabel;
      if (patch.stockCount !== undefined) dbPatch.stock_count = patch.stockCount;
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

  async createOrder(orderInput: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>): Promise<Order> {
    const now = new Date().toISOString();
    const order: Order = {
      ...orderInput,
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
          notes: order.notes ?? null,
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

  async updateOrderStatus(id: string, status: OrderStatus): Promise<Order | null> {
    const now = new Date().toISOString();
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb
        .from('orders')
        .update({ status, updated_at: now })
        .eq('id', id)
        .select()
        .single();
      if (!error && data) return mapOrderRow(data as Record<string, unknown>);
    }

    const state = readLocalState();
    const idx = state.orders.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    state.orders[idx] = { ...state.orders[idx], status, updatedAt: now };
    writeLocalState(state);
    return state.orders[idx];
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
          category: r.category as Consultation['category'],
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
          category: data.category as Consultation['category'],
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
          category: data.category as Consultation['category'],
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

    ensureLocalDirs();
    const targetPath = path.resolve(UPLOADS_DIR, fileName);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      throw new Error('Invalid upload target path');
    }
    fs.writeFileSync(targetPath, buffer);
    return { url: `/uploads/${fileName}`, storage: 'local' };
  },
};
