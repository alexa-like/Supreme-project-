export type LanguageCode = 'en' | 'yo';

export type ProductCategory = string;

export interface CategoryItem {
  id: string;
  slug: string;
  name: string;
  nameYo?: string;
  description?: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Dispatched'
  | 'Delivered'
  | 'Cancelled';

export type ConsultationStatus =
  | 'New'
  | 'Reviewed'
  | 'Scheduled'
  | 'Completed';

export interface Product {
  id: string;
  slug: string;
  name: string;
  nameYo?: string;
  subtitle?: string;
  subtitleYo?: string;
  description: string;
  descriptionYo?: string;
  price: number;
  costPrice?: number; // Admin-only wholesale/unit production cost (stripped from public storefront APIs)
  category: ProductCategory;
  imageUrl: string;
  indications: string[];
  usageGuide: string;
  usageGuideYo?: string;
  sizeLabel: string;
  stockCount: number;
  lowStockThreshold?: number;
  featured: boolean;
  trending: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryZone {
  id: string;
  name: string;
  eta: string;
  fee: number;
  notes: string;
  active: boolean;
}

export interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  sizeLabel: string;
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  timestamp: string;
  note?: string;
}

export interface Order {
  id: string;
  trackingCode: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  deliveryZoneId: string;
  deliveryZoneName: string;
  deliveryAddress: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: 'whatsapp_confirm' | 'bank_transfer' | 'pay_on_delivery';
  status: OrderStatus;
  waybillNumber?: string;
  courierName?: string;
  estimatedDeliveryEta?: string;
  statusHistory?: OrderStatusHistoryEntry[];
  notes?: string;
  source: 'web' | 'android';
  createdAt: string;
  updatedAt: string;
}

export interface Consultation {
  id: string;
  customerName: string;
  customerPhone: string;
  category: ProductCategory | 'General Wellness';
  preferredWindow: string;
  concernSummary: string;
  status: ConsultationStatus;
  createdAt: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
  active: boolean;
}

export interface GalleryItem {
  id: string;
  title: string;
  caption: string;
  mediaType: 'photo' | 'video';
  mediaUrl: string;
  createdAt: string;
}

export interface InventoryLog {
  id: string;
  productId: string;
  productName: string;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: 'restock' | 'order_confirmed' | 'manual_adjustment';
  note?: string;
  actorEmail?: string;
  createdAt: string;
}

export interface PushSubscriptionRecord {
  id: string;
  kind: 'web' | 'fcm';
  trackingCode?: string;
  customerPhone?: string;
  endpoint?: string;
  keys?: {
    p256dh: string;
    auth: string;
  };
  fcmToken?: string;
  platform: 'web' | 'android';
  createdAt: string;
}

export interface StoreSettings {
  businessName: string;
  labelBrandName: string;
  tagline: string;
  contactAddress: string;
  contactEmail: string;
  contactPhone: string;
  whatsappNumber: string;
  secondaryPhone: string;
  businessHours: string;
  sundayHours: string;
  googlePlaceId: string;
  googleReviewsEnabled: boolean;
  androidMinVersion: string;
  announcementText: string;
  updatedAt: string;
}

export interface AnalyticsEvent {
  id: string;
  eventType: 'page_view' | 'product_view' | 'whatsapp_click' | 'cart_add' | 'order_completed';
  path: string;
  productId?: string;
  source: 'web' | 'android';
  createdAt: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  reviewerName: string;
  location?: string;
  rating: number;
  title?: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface ProductRatingSummary {
  averageRating: number;
  reviewCount: number;
}

export interface CustomerCrmRecord {
  key: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  totalOrders: number;
  completedOrders: number;
  lifetimeSpend: number;
  lastOrderAt: string;
  lastTrackingCode?: string;
  consultationCount: number;
  preferredZoneName?: string;
}

export interface AnalyticsSummary {
  totalRevenue: number;
  totalCogs: number;
  totalProfit: number;
  profitMarginPercent: number;
  lowStockCount: number;
  totalOrders: number;
  pendingOrders: number;
  totalConsultations: number;
  totalReviews: number;
  averageRating: number;
  pageViews: number;
  productViews: number;
  whatsappClicks: number;
  conversionRate: number;
  revenueByCategory: Array<{
    category: string;
    revenue: number;
    cost: number;
    profit: number;
    units: number;
  }>;
  dailyTraffic: Array<{ date: string; views: number; orders: number }>;
  dailySales: Array<{ date: string; label: string; sales: number; orders: number; views: number }>;
}

export type AiProviderType = 'openai_compatible' | 'gemini';

export interface AiProviderConfig {
  id: string;
  name: string;
  providerType: AiProviderType;
  baseUrl: string;
  model: string;
  models: string[];
  apiKey: string;
  priority: number;
  active: boolean;
  timeoutMs: number;
  lastStatus?: 'ok' | 'error' | 'untested';
  lastLatencyMs?: number;
  lastError?: string;
  lastTestedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiProviderPublicView {
  id: string;
  name: string;
  providerType: AiProviderType;
  baseUrl: string;
  model: string;
  models: string[];
  hasApiKey: boolean;
  priority: number;
  active: boolean;
  timeoutMs: number;
  lastStatus?: 'ok' | 'error' | 'untested';
  lastLatencyMs?: number;
  lastError?: string;
  lastTestedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssistantHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantChatResponse {
  reply: string;
  recommendedProducts: Product[];
  language: LanguageCode;
  providerUsed: string;
  fallbackUsed: boolean;
  latencyMs: number;
}

export type AppTarget = 'customer' | 'admin';

export interface AppReleaseInfo {
  target: AppTarget;
  versionCode: number;
  versionName: string;
  apkUrl: string;
  releaseNotes: string;
  mandatory: boolean;
  publishedAt: string;
  fileSizeBytes?: number;
  source?: 'github_releases' | 'manual';
  tagName?: string;
}

export interface AppUpdatesConfig {
  githubRepo: string;
  autoSyncGithub: boolean;
  customer: AppReleaseInfo;
  admin: AppReleaseInfo;
  updatedAt: string;
}

export interface AppUpdateCheckResponse {
  target: AppTarget;
  currentVersionCode: number;
  updateAvailable: boolean;
  latest: AppReleaseInfo | null;
  checkedAt: string;
}

export interface StorefrontPayload {
  settings: StoreSettings;
  categories: CategoryItem[];
  products: Product[];
  deliveryZones: DeliveryZone[];
  faqs: FaqItem[];
  gallery: GalleryItem[];
  reviews: ProductReview[];
  vapidPublicKey?: string;
  assistantConfigured?: boolean;
  storageMode: 'supabase' | 'local';
}
