export type ProductCategory =
  | 'Healing'
  | 'Protection'
  | 'Cleansing'
  | 'Spiritual Blends';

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
  subtitle?: string;
  description: string;
  price: number;
  category: ProductCategory;
  imageUrl: string;
  indications: string[];
  usageGuide: string;
  sizeLabel: string;
  stockCount: number;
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

export interface AnalyticsSummary {
  totalRevenue: number;
  totalOrders: number;
  pendingOrders: number;
  totalConsultations: number;
  totalReviews: number;
  averageRating: number;
  pageViews: number;
  productViews: number;
  whatsappClicks: number;
  conversionRate: number;
  revenueByCategory: Array<{ category: ProductCategory; revenue: number; units: number }>;
  dailyTraffic: Array<{ date: string; views: number; orders: number }>;
  dailySales: Array<{ date: string; label: string; sales: number; orders: number; views: number }>;
}

export interface StorefrontPayload {
  settings: StoreSettings;
  products: Product[];
  deliveryZones: DeliveryZone[];
  faqs: FaqItem[];
  gallery: GalleryItem[];
  reviews: ProductReview[];
  storageMode: 'supabase' | 'local';
}
