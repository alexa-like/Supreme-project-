import type {
  AnalyticsEvent,
  AnalyticsSummary,
  Consultation,
  Order,
  OrderItem,
  Product,
  ProductCategory,
  ProductRatingSummary,
  ProductReview,
} from '../types/domain';

export function formatNaira(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₦${Math.round(safe).toLocaleString('en-NG')}`;
}

export function calculateCartTotals(
  items: Array<{ price: number; quantity: number }>,
  deliveryFee: number
): { subtotal: number; deliveryFee: number; total: number; itemCount: number } {
  const subtotal = items.reduce((sum, item) => {
    const qty = Math.max(0, Math.floor(item.quantity));
    const unit = Math.max(0, item.price);
    return sum + unit * qty;
  }, 0);
  const itemCount = items.reduce((sum, item) => sum + Math.max(0, Math.floor(item.quantity)), 0);
  const safeDelivery = subtotal > 0 ? Math.max(0, deliveryFee) : 0;
  return {
    subtotal,
    deliveryFee: safeDelivery,
    total: subtotal + safeDelivery,
    itemCount,
  };
}

export function normalizeWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppOrderUrl(
  whatsappNumber: string,
  payload: {
    trackingCode: string;
    customerName: string;
    deliveryZoneName: string;
    deliveryAddress: string;
    items: OrderItem[];
    total: number;
  }
): string {
  const cleanPhone = normalizeWhatsAppNumber(whatsappNumber);
  const lines = payload.items
    .map((item) => `- ${item.productName} (${item.sizeLabel}) x${item.quantity}: ${formatNaira(item.lineTotal)}`)
    .join('\n');
  const message = [
    `Hello Supreme Talented Spiritual Home,`,
    `I placed order *${payload.trackingCode}*.`,
    ``,
    `Items:`,
    lines,
    ``,
    `Total (incl. delivery): ${formatNaira(payload.total)}`,
    `Delivery Zone: ${payload.deliveryZoneName}`,
    `Address: ${payload.deliveryAddress}`,
    `Name: ${payload.customerName}`,
  ].join('\n');

  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppProductUrl(
  whatsappNumber: string,
  productName: string,
  price: number
): string {
  const cleanPhone = normalizeWhatsAppNumber(whatsappNumber);
  const message = `Hello Supreme Talented Spiritual Home, I would like to order *${productName}* (${formatNaira(price)}). Please share payment and dispatch details.`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function filterAndSortProducts(
  products: Product[],
  opts: {
    category?: string;
    query?: string;
    sort?: 'featured' | 'price-asc' | 'price-desc' | 'name';
    includeInactive?: boolean;
  }
): Product[] {
  const q = (opts.query ?? '').trim().toLowerCase();
  const cat = opts.category ?? 'All';

  const filtered = products.filter((p) => {
    if (!opts.includeInactive && !p.active) return false;
    if (cat !== 'All' && p.category !== cat) return false;
    if (!q) return true;
    const haystack = [
      p.name,
      p.subtitle ?? '',
      p.description,
      p.category,
      ...p.indications,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  const sorted = [...filtered];
  switch (opts.sort) {
    case 'price-asc':
      sorted.sort((a, b) => a.price - b.price);
      break;
    case 'price-desc':
      sorted.sort((a, b) => b.price - a.price);
      break;
    case 'name':
      sorted.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case 'featured':
    default:
      sorted.sort((a, b) => {
        const scoreA = (a.trending ? 2 : 0) + (a.featured ? 1 : 0);
        const scoreB = (b.trending ? 2 : 0) + (b.featured ? 1 : 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      break;
  }
  return sorted;
}

export function isValidPhoneInput(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'remedy';
}

export function computeProductRatingStats(
  reviews: ProductReview[]
): ProductRatingSummary & { distribution: Array<{ stars: number; count: number }> } {
  if (reviews.length === 0) {
    return {
      averageRating: 0,
      reviewCount: 0,
      distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: 0 })),
    };
  }
  const counts = new Map<number, number>([
    [5, 0],
    [4, 0],
    [3, 0],
    [2, 0],
    [1, 0],
  ]);
  let sum = 0;
  for (const r of reviews) {
    const clamped = Math.min(5, Math.max(1, Math.round(r.rating)));
    sum += clamped;
    counts.set(clamped, (counts.get(clamped) ?? 0) + 1);
  }
  return {
    averageRating: Number((sum / reviews.length).toFixed(1)),
    reviewCount: reviews.length,
    distribution: [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: counts.get(stars) ?? 0,
    })),
  };
}

function formatShortDayLabel(isoDay: string): string {
  const parsed = new Date(`${isoDay}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDay.slice(5);
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function computeAnalyticsSummary(
  events: AnalyticsEvent[],
  orders: Order[],
  products: Product[],
  consultations: Consultation[],
  reviews: ProductReview[] = [],
  referenceDate: Date = new Date()
): AnalyticsSummary {
  const validOrders = orders.filter((o) => o.status !== 'Cancelled');
  const totalRevenue = validOrders.reduce((sum, o) => sum + o.total, 0);
  const pendingOrders = orders.filter((o) => o.status === 'Pending' || o.status === 'Confirmed').length;
  const pageViews = events.filter((e) => e.eventType === 'page_view').length;
  const productViews = events.filter((e) => e.eventType === 'product_view').length;
  const whatsappClicks = events.filter((e) => e.eventType === 'whatsapp_click').length;
  const conversionRate = pageViews > 0 ? Number(((validOrders.length / pageViews) * 100).toFixed(1)) : 0;
  const ratingStats = computeProductRatingStats(reviews);

  const productCategoryMap = new Map<string, ProductCategory>();
  for (const p of products) {
    productCategoryMap.set(p.id, p.category);
  }

  const categories: ProductCategory[] = ['Healing', 'Protection', 'Cleansing', 'Spiritual Blends'];
  const catBuckets = new Map<ProductCategory, { revenue: number; units: number }>();
  for (const c of categories) {
    catBuckets.set(c, { revenue: 0, units: 0 });
  }

  for (const order of validOrders) {
    for (const item of order.items) {
      const cat = productCategoryMap.get(item.productId) ?? 'Healing';
      const bucket = catBuckets.get(cat)!;
      bucket.revenue += item.lineTotal;
      bucket.units += item.quantity;
    }
  }

  const revenueByCategory = categories.map((category) => ({
    category,
    revenue: catBuckets.get(category)!.revenue,
    units: catBuckets.get(category)!.units,
  }));

  const dayMap = new Map<string, { views: number; orders: number; sales: number }>();
  for (let offset = 13; offset >= 0; offset--) {
    const d = new Date(referenceDate.getTime() - offset * 86400000).toISOString().slice(0, 10);
    dayMap.set(d, { views: 0, orders: 0, sales: 0 });
  }

  for (const ev of events) {
    const day = ev.createdAt.slice(0, 10);
    if (!dayMap.has(day)) dayMap.set(day, { views: 0, orders: 0, sales: 0 });
    if (ev.eventType === 'page_view') dayMap.get(day)!.views += 1;
  }
  for (const ord of validOrders) {
    const day = ord.createdAt.slice(0, 10);
    if (!dayMap.has(day)) dayMap.set(day, { views: 0, orders: 0, sales: 0 });
    dayMap.get(day)!.orders += 1;
    dayMap.get(day)!.sales += ord.total;
  }

  const sortedDays = Array.from(dayMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));

  const dailyTraffic = sortedDays.slice(-7).map(([date, stats]) => ({
    date,
    views: stats.views,
    orders: stats.orders,
  }));

  const dailySales = sortedDays.slice(-14).map(([date, stats]) => ({
    date,
    label: formatShortDayLabel(date),
    sales: stats.sales,
    orders: stats.orders,
    views: stats.views,
  }));

  return {
    totalRevenue,
    totalOrders: orders.length,
    pendingOrders,
    totalConsultations: consultations.length,
    totalReviews: ratingStats.reviewCount,
    averageRating: ratingStats.averageRating,
    pageViews,
    productViews,
    whatsappClicks,
    conversionRate,
    revenueByCategory,
    dailyTraffic,
    dailySales,
  };
}
