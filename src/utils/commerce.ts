import type {
  AnalyticsEvent,
  AnalyticsSummary,
  CategoryItem,
  Consultation,
  CustomerCrmRecord,
  DeliveryZone,
  Order,
  OrderItem,
  OrderStatus,
  Product,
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

export function normalizePhoneDigits(raw: string): string {
  return normalizeWhatsAppNumber(raw);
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

export function buildWhatsAppPendingOrderReminderUrl(
  order: Pick<Order, 'customerName' | 'customerPhone' | 'trackingCode' | 'total' | 'status' | 'deliveryZoneName'>,
  businessName: string = 'Supreme Talented Spiritual Home'
): string {
  const cleanPhone = normalizeWhatsAppNumber(order.customerPhone);
  const message = [
    `Hello ${order.customerName}, greetings from ${businessName}.`,
    `We are following up regarding your order *${order.trackingCode}* (${formatNaira(order.total)}) for ${order.deliveryZoneName}, currently marked as *${order.status}*.`,
    `Kindly reply to confirm payment or preferred dispatch timing so our Ogbomoso team can ship promptly.`,
  ].join('\n');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export interface DeliveryRegionOption {
  label: string;
  zoneId: string;
  group: 'Southwest Nigeria' | 'Lagos State' | 'Other Nigerian States' | 'International';
}

export const DELIVERY_REGION_OPTIONS: DeliveryRegionOption[] = [
  { label: 'Oyo State (Ogbomoso / Ibadan)', zoneId: 'southwest', group: 'Southwest Nigeria' },
  { label: 'Ogun State (Abeokuta / Sagamu)', zoneId: 'southwest', group: 'Southwest Nigeria' },
  { label: 'Osun State (Osogbo / Ife)', zoneId: 'southwest', group: 'Southwest Nigeria' },
  { label: 'Ondo State (Akure / Ondo)', zoneId: 'southwest', group: 'Southwest Nigeria' },
  { label: 'Ekiti State (Ado-Ekiti)', zoneId: 'southwest', group: 'Southwest Nigeria' },
  { label: 'Lagos State — Mainland', zoneId: 'lagos', group: 'Lagos State' },
  { label: 'Lagos State — Island (Lekki / VI / Ikoyi)', zoneId: 'lagos', group: 'Lagos State' },
  { label: 'Abuja (FCT)', zoneId: 'nigeria-other', group: 'Other Nigerian States' },
  { label: 'Kwara State (Ilorin)', zoneId: 'nigeria-other', group: 'Other Nigerian States' },
  { label: 'Rivers State (Port Harcourt)', zoneId: 'nigeria-other', group: 'Other Nigerian States' },
  { label: 'Enugu / Anambra / Imo / Abia', zoneId: 'nigeria-other', group: 'Other Nigerian States' },
  { label: 'Edo / Delta (Benin / Warri)', zoneId: 'nigeria-other', group: 'Other Nigerian States' },
  { label: 'Kano / Kaduna / Northern States', zoneId: 'nigeria-other', group: 'Other Nigerian States' },
  { label: 'United Kingdom (UK)', zoneId: 'international', group: 'International' },
  { label: 'United States (USA)', zoneId: 'international', group: 'International' },
  { label: 'Canada', zoneId: 'international', group: 'International' },
  { label: 'Europe (EU / Schengen)', zoneId: 'international', group: 'International' },
  { label: 'UAE / Rest of World', zoneId: 'international', group: 'International' },
];

export function estimateDeliveryZoneByRegion(
  regionLabel: string,
  zones: DeliveryZone[]
): DeliveryZone | null {
  const activeZones = zones.filter((z) => z.active);
  if (activeZones.length === 0) return null;
  const matchedOption = DELIVERY_REGION_OPTIONS.find(
    (opt) => opt.label.toLowerCase() === regionLabel.trim().toLowerCase()
  );
  if (matchedOption) {
    const exactZone = activeZones.find((z) => z.id === matchedOption.zoneId);
    if (exactZone) return exactZone;
  }

  const lower = regionLabel.trim().toLowerCase();
  if (!lower) return null;
  if (lower.includes('lagos')) {
    return activeZones.find((z) => z.id === 'lagos') ?? activeZones[0];
  }
  if (/(oyo|ogbomoso|ibadan|ogun|abeokuta|osun|osogbo|ondo|akure|ekiti)/.test(lower)) {
    return activeZones.find((z) => z.id === 'southwest') ?? activeZones[0];
  }
  if (/(uk|united kingdom|london|usa|united states|canada|europe|germany|france|uae|dubai|international)/.test(lower)) {
    return activeZones.find((z) => z.id === 'international') ?? activeZones[0];
  }
  return activeZones.find((z) => z.id === 'nigeria-other') ?? activeZones[0];
}

export function filterAndSortProducts(
  products: Product[],
  opts: {
    category?: string;
    query?: string;
    sort?: 'featured' | 'price-asc' | 'price-desc' | 'name';
    includeInactive?: boolean;
    onlySavedIds?: string[];
  }
): Product[] {
  const q = (opts.query ?? '').trim().toLowerCase();
  const cat = opts.category ?? 'All';
  const savedSet = opts.onlySavedIds ? new Set(opts.onlySavedIds) : null;

  const filtered = products.filter((p) => {
    if (!opts.includeInactive && !p.active) return false;
    if (savedSet && !savedSet.has(p.id)) return false;
    if (cat !== 'All' && p.category !== cat) return false;
    if (!q) return true;
    const haystack = [
      p.name,
      p.nameYo ?? '',
      p.subtitle ?? '',
      p.subtitleYo ?? '',
      p.description,
      p.descriptionYo ?? '',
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
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'remedy'
  );
}

export function sanitizeProductForPublic(product: Product): Product {
  const { costPrice: _hiddenCost, ...rest } = product;
  return rest;
}

export function computeLowStockProducts(products: Product[]): Product[] {
  return products.filter((p) => {
    if (!p.active) return false;
    const threshold = p.lowStockThreshold ?? 5;
    return p.stockCount <= threshold;
  });
}

export interface TrackingMilestone {
  status: Exclude<OrderStatus, 'Cancelled'>;
  label: string;
  labelYo: string;
  completed: boolean;
  current: boolean;
  timestamp?: string;
  note?: string;
}

const PROGRESS_FLOW: Array<{ status: Exclude<OrderStatus, 'Cancelled'>; label: string; labelYo: string }> = [
  { status: 'Pending', label: 'Order Recorded', labelYo: 'A Ti Gba Àṣẹ' },
  { status: 'Confirmed', label: 'Confirmed & Packed', labelYo: 'Ìjẹ́rìísí & Ìdìpọ̀' },
  { status: 'Dispatched', label: 'In Transit', labelYo: 'Ní Ojú Ọ̀nà' },
  { status: 'Delivered', label: 'Delivered', labelYo: 'Ó Ti Dé' },
];

export function buildTrackingSteps(order: Partial<Order>): {
  steps: TrackingMilestone[];
  isCancelled: boolean;
} {
  const currentStatus = order.status ?? 'Pending';
  if (currentStatus === 'Cancelled') {
    return {
      isCancelled: true,
      steps: PROGRESS_FLOW.map((step, idx) => ({
        ...step,
        completed: idx === 0,
        current: false,
      })),
    };
  }
  const currentIndex = PROGRESS_FLOW.findIndex((s) => s.status === currentStatus);
  const historyMap = new Map<string, { timestamp: string; note?: string }>();
  for (const h of order.statusHistory ?? []) {
    historyMap.set(h.status, { timestamp: h.timestamp, note: h.note });
  }
  if (!historyMap.has('Pending') && order.createdAt) {
    historyMap.set('Pending', { timestamp: order.createdAt });
  }

  return {
    isCancelled: false,
    steps: PROGRESS_FLOW.map((step, idx) => {
      const historyEntry = historyMap.get(step.status);
      return {
        ...step,
        completed: idx <= currentIndex,
        current: idx === currentIndex,
        timestamp: historyEntry?.timestamp,
        note: historyEntry?.note,
      };
    }),
  };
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

export function computeCustomerCrm(
  orders: Order[],
  consultations: Consultation[]
): CustomerCrmRecord[] {
  const map = new Map<string, CustomerCrmRecord>();

  for (const order of orders) {
    const key = normalizePhoneDigits(order.customerPhone) || order.customerName.toLowerCase();
    const existing = map.get(key);
    const isCancelled = order.status === 'Cancelled';
    const orderSpend = isCancelled ? 0 : order.total;
    const isCompleted = order.status === 'Delivered';

    if (!existing) {
      map.set(key, {
        key,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        customerEmail: order.customerEmail,
        totalOrders: 1,
        completedOrders: isCompleted ? 1 : 0,
        lifetimeSpend: orderSpend,
        lastOrderAt: order.createdAt,
        lastTrackingCode: order.trackingCode,
        consultationCount: 0,
        preferredZoneName: order.deliveryZoneName,
      });
    } else {
      existing.totalOrders += 1;
      if (isCompleted) existing.completedOrders += 1;
      existing.lifetimeSpend += orderSpend;
      if (!existing.customerEmail && order.customerEmail) {
        existing.customerEmail = order.customerEmail;
      }
      if (new Date(order.createdAt).getTime() >= new Date(existing.lastOrderAt).getTime()) {
        existing.lastOrderAt = order.createdAt;
        existing.lastTrackingCode = order.trackingCode;
        existing.preferredZoneName = order.deliveryZoneName;
      }
    }
  }

  for (const c of consultations) {
    const key = normalizePhoneDigits(c.customerPhone) || c.customerName.toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        key,
        customerName: c.customerName,
        customerPhone: c.customerPhone,
        totalOrders: 0,
        completedOrders: 0,
        lifetimeSpend: 0,
        lastOrderAt: c.createdAt,
        consultationCount: 1,
      });
    } else {
      existing.consultationCount += 1;
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.lifetimeSpend !== a.lifetimeSpend) return b.lifetimeSpend - a.lifetimeSpend;
    if (b.totalOrders !== a.totalOrders) return b.totalOrders - a.totalOrders;
    return b.consultationCount - a.consultationCount;
  });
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
  referenceDate: Date = new Date(),
  categoriesList?: CategoryItem[]
): AnalyticsSummary {
  const validOrders = orders.filter((o) => o.status !== 'Cancelled');
  const totalRevenue = validOrders.reduce((sum, o) => sum + o.total, 0);
  const pendingOrders = orders.filter((o) => o.status === 'Pending' || o.status === 'Confirmed').length;
  const pageViews = events.filter((e) => e.eventType === 'page_view').length;
  const productViews = events.filter((e) => e.eventType === 'product_view').length;
  const whatsappClicks = events.filter((e) => e.eventType === 'whatsapp_click').length;
  const conversionRate = pageViews > 0 ? Number(((validOrders.length / pageViews) * 100).toFixed(1)) : 0;
  const ratingStats = computeProductRatingStats(reviews);
  const lowStockCount = computeLowStockProducts(products).length;

  const productMap = new Map<string, Product>();
  for (const p of products) {
    productMap.set(p.id, p);
  }

  const categoryNames = new Set<string>(
    categoriesList && categoriesList.length > 0
      ? categoriesList.map((c) => c.name)
      : ['Healing', 'Protection', 'Cleansing', 'Spiritual Blends']
  );
  for (const p of products) {
    if (p.category) categoryNames.add(p.category);
  }

  const catBuckets = new Map<string, { revenue: number; cost: number; units: number }>();
  for (const c of categoryNames) {
    catBuckets.set(c, { revenue: 0, cost: 0, units: 0 });
  }

  let totalCogs = 0;
  let totalItemRevenue = 0;

  for (const order of validOrders) {
    for (const item of order.items) {
      const prod = productMap.get(item.productId);
      const cat = prod?.category ?? 'Healing';
      if (!catBuckets.has(cat)) {
        catBuckets.set(cat, { revenue: 0, cost: 0, units: 0 });
      }
      // Estimate unit cost using explicit costPrice or fallback 50% of unitPrice so gross margin stays realistic
      const unitCost = prod?.costPrice !== undefined ? prod.costPrice : Math.round(item.unitPrice * 0.5);
      const lineCost = unitCost * item.quantity;
      totalCogs += lineCost;
      totalItemRevenue += item.lineTotal;

      const bucket = catBuckets.get(cat)!;
      bucket.revenue += item.lineTotal;
      bucket.cost += lineCost;
      bucket.units += item.quantity;
    }
  }

  const totalProfit = Math.max(0, totalItemRevenue - totalCogs);
  const profitMarginPercent =
    totalItemRevenue > 0 ? Number(((totalProfit / totalItemRevenue) * 100).toFixed(1)) : 0;

  const revenueByCategory = Array.from(catBuckets.entries()).map(([category, bucket]) => ({
    category,
    revenue: bucket.revenue,
    cost: bucket.cost,
    profit: Math.max(0, bucket.revenue - bucket.cost),
    units: bucket.units,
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
    totalCogs,
    totalProfit,
    profitMarginPercent,
    lowStockCount,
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
