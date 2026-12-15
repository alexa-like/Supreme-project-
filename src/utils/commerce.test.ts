import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrackingSteps,
  buildWhatsAppOrderUrl,
  buildWhatsAppPendingOrderReminderUrl,
  calculateCartTotals,
  computeAnalyticsSummary,
  computeCustomerCrm,
  computeLowStockProducts,
  computeProductRatingStats,
  estimateDeliveryZoneByRegion,
  filterAndSortProducts,
  formatNaira,
  isValidPhoneInput,
  normalizeWhatsAppNumber,
  sanitizeProductForPublic,
  sanitizeSlug,
} from './commerce';
import { pickLocalized } from './i18n';
import type {
  AnalyticsEvent,
  CategoryItem,
  Consultation,
  DeliveryZone,
  Order,
  Product,
  ProductReview,
} from '../types/domain';

const sampleProducts: Product[] = [
  {
    id: 'p1',
    slug: 'hypertesb',
    name: 'HypertesB',
    nameYo: 'Àgbo HypertesB',
    subtitle: 'Traditional Herbal Liquid Tonic',
    description: 'Traditional herbal product for wellness and balance.',
    price: 25000,
    costPrice: 12000,
    category: 'Healing',
    imageUrl: '/img/1.jpg',
    indications: ['Chronic Wellness', 'Ulcer', 'Typhoid'],
    usageGuide: 'Shake well before use.',
    sizeLabel: '750ml',
    stockCount: 18,
    lowStockThreshold: 5,
    featured: true,
    trending: true,
    active: true,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
  },
  {
    id: 'p2',
    slug: 'protection-resin',
    name: 'Imodoye Protection Resin',
    subtitle: 'Aromatic Protective Blend',
    description: 'Traditional botanical resins for spiritual protection.',
    price: 18500,
    costPrice: 8000,
    category: 'Protection',
    imageUrl: '/img/2.jpg',
    indications: ['Home Protection'],
    usageGuide: 'Burn small amount in clay vessel.',
    sizeLabel: '150g',
    stockCount: 4,
    lowStockThreshold: 5,
    featured: false,
    trending: false,
    active: true,
    createdAt: '2026-12-02T10:00:00Z',
    updatedAt: '2026-12-02T10:00:00Z',
  },
  {
    id: 'p3',
    slug: 'inactive-item',
    name: 'Archived Herb',
    description: 'Not currently active.',
    price: 9000,
    costPrice: 4000,
    category: 'Cleansing',
    imageUrl: '/img/3.jpg',
    indications: [],
    usageGuide: '',
    sizeLabel: '100g',
    stockCount: 0,
    featured: false,
    trending: false,
    active: false,
    createdAt: '2026-12-03T10:00:00Z',
    updatedAt: '2026-12-03T10:00:00Z',
  },
];

const sampleZones: DeliveryZone[] = [
  { id: 'southwest', name: 'Southwest Nigeria', eta: '1-2 days', fee: 2500, notes: '', active: true },
  { id: 'lagos', name: 'Lagos State', eta: '24 hours', fee: 3500, notes: '', active: true },
  { id: 'nigeria-other', name: 'Other Nigerian States', eta: '2-5 days', fee: 4500, notes: '', active: true },
  { id: 'international', name: 'International', eta: '7-14 days', fee: 28000, notes: '', active: true },
];

test('formatNaira formats Nigerian Naira cleanly', () => {
  assert.equal(formatNaira(25000), '₦25,000');
  assert.equal(formatNaira(0), '₦0');
});

test('calculateCartTotals computes subtotal, delivery, total, and itemCount', () => {
  const result = calculateCartTotals(
    [
      { price: 25000, quantity: 2 },
      { price: 18500, quantity: 1 },
    ],
    3500
  );
  assert.deepEqual(result, {
    subtotal: 68500,
    deliveryFee: 3500,
    total: 72000,
    itemCount: 3,
  });

  const emptyResult = calculateCartTotals([], 3500);
  assert.equal(emptyResult.total, 0);
  assert.equal(emptyResult.deliveryFee, 0);
});

test('normalizeWhatsAppNumber converts Nigerian 080... to 23480...', () => {
  assert.equal(normalizeWhatsAppNumber('08033663222'), '2348033663222');
  assert.equal(normalizeWhatsAppNumber('+234 803 366 3222'), '2348033663222');
});

test('buildWhatsAppOrderUrl & pending order reminder produce valid encoded wa.me links', () => {
  const url = buildWhatsAppOrderUrl('08033663222', {
    trackingCode: 'ST-482910',
    customerName: 'Amina Bello',
    deliveryZoneName: 'Lagos (Local)',
    deliveryAddress: '14 Allen Avenue, Ikeja',
    items: [
      {
        productId: 'p1',
        productName: 'HypertesB',
        quantity: 1,
        unitPrice: 25000,
        lineTotal: 25000,
        sizeLabel: '750ml',
      },
    ],
    total: 28500,
  });
  assert.ok(url.startsWith('https://wa.me/2348033663222?text='));
  assert.ok(decodeURIComponent(url).includes('ST-482910'));
  assert.ok(decodeURIComponent(url).includes('HypertesB'));

  const reminderUrl = buildWhatsAppPendingOrderReminderUrl({
    customerName: 'Tunde',
    customerPhone: '08051122334',
    trackingCode: 'ST-778899',
    total: 53500,
    status: 'Pending',
    deliveryZoneName: 'Lagos State',
  });
  assert.ok(reminderUrl.startsWith('https://wa.me/2348051122334?text='));
  assert.ok(decodeURIComponent(reminderUrl).includes('ST-778899'));
});

test('filterAndSortProducts hides inactive items, matches Yoruba titles, and filters wishlist IDs', () => {
  const active = filterAndSortProducts(sampleProducts, {});
  assert.equal(active.length, 2);

  const byIndication = filterAndSortProducts(sampleProducts, { query: 'typhoid' });
  assert.equal(byIndication.length, 1);
  assert.equal(byIndication[0].id, 'p1');

  const byYoruba = filterAndSortProducts(sampleProducts, { query: 'àgbo' });
  assert.equal(byYoruba.length, 1);
  assert.equal(byYoruba[0].id, 'p1');

  const savedOnly = filterAndSortProducts(sampleProducts, { onlySavedIds: ['p2'] });
  assert.equal(savedOnly.length, 1);
  assert.equal(savedOnly[0].id, 'p2');
});

test('estimateDeliveryZoneByRegion maps Nigerian states and international hubs accurately', () => {
  assert.equal(estimateDeliveryZoneByRegion('Lagos State — Island (Lekki / VI / Ikoyi)', sampleZones)?.id, 'lagos');
  assert.equal(estimateDeliveryZoneByRegion('Oyo State (Ogbomoso / Ibadan)', sampleZones)?.id, 'southwest');
  assert.equal(estimateDeliveryZoneByRegion('Abuja (FCT)', sampleZones)?.id, 'nigeria-other');
  assert.equal(estimateDeliveryZoneByRegion('United Kingdom (UK)', sampleZones)?.id, 'international');
});

test('pickLocalized uses Yoruba text when available and falls back to English', () => {
  assert.equal(pickLocalized('HypertesB', 'Àgbo HypertesB', 'yo'), 'Àgbo HypertesB');
  assert.equal(pickLocalized('HypertesB', '', 'yo'), 'HypertesB');
  assert.equal(pickLocalized('HypertesB', 'Àgbo HypertesB', 'en'), 'HypertesB');
});

test('sanitizeProductForPublic strips costPrice from public responses', () => {
  const safe = sanitizeProductForPublic(sampleProducts[0]);
  assert.equal('costPrice' in safe, false);
  assert.equal(safe.price, 25000);
});

test('computeLowStockProducts identifies active products at or below lowStockThreshold', () => {
  const low = computeLowStockProducts(sampleProducts);
  assert.equal(low.length, 1);
  assert.equal(low[0].id, 'p2');
});

test('buildTrackingSteps builds 4 milestones and handles Cancelled orders', () => {
  const dispatched = buildTrackingSteps({
    status: 'Dispatched',
    createdAt: '2026-12-10T09:00:00Z',
    statusHistory: [
      { status: 'Pending', timestamp: '2026-12-10T09:00:00Z' },
      { status: 'Confirmed', timestamp: '2026-12-10T11:00:00Z' },
      { status: 'Dispatched', timestamp: '2026-12-11T08:00:00Z', note: 'GIGL Waybill #991' },
    ],
  });
  assert.equal(dispatched.isCancelled, false);
  assert.equal(dispatched.steps[2].completed, true);
  assert.equal(dispatched.steps[2].current, true);
  assert.equal(dispatched.steps[2].note, 'GIGL Waybill #991');
  assert.equal(dispatched.steps[3].completed, false);

  const cancelled = buildTrackingSteps({ status: 'Cancelled' });
  assert.equal(cancelled.isCancelled, true);
});

test('computeCustomerCrm aggregates orders and consultations by normalized phone', () => {
  const orders: Order[] = [
    {
      id: 'o1',
      trackingCode: 'ST-100001',
      customerName: 'Tunde',
      customerPhone: '08033663222',
      deliveryZoneId: 'lagos',
      deliveryZoneName: 'Lagos',
      deliveryAddress: 'Ikeja',
      items: [],
      subtotal: 50000,
      deliveryFee: 3500,
      total: 53500,
      paymentMethod: 'whatsapp_confirm',
      status: 'Delivered',
      source: 'web',
      createdAt: '2026-12-14T12:00:00Z',
      updatedAt: '2026-12-14T12:00:00Z',
    },
    {
      id: 'o2',
      trackingCode: 'ST-100002',
      customerName: 'Tunde',
      customerPhone: '+2348033663222',
      deliveryZoneId: 'lagos',
      deliveryZoneName: 'Lagos',
      deliveryAddress: 'Ikeja',
      items: [],
      subtotal: 20000,
      deliveryFee: 3500,
      total: 23500,
      paymentMethod: 'bank_transfer',
      status: 'Pending',
      source: 'android',
      createdAt: '2026-12-15T12:00:00Z',
      updatedAt: '2026-12-15T12:00:00Z',
    },
  ];
  const consultations: Consultation[] = [
    {
      id: 'c1',
      customerName: 'Tunde',
      customerPhone: '08033663222',
      category: 'Healing',
      preferredWindow: 'Morning',
      concernSummary: 'Dosage check',
      status: 'New',
      createdAt: '2026-12-13T09:00:00Z',
    },
  ];
  const crm = computeCustomerCrm(orders, consultations);
  assert.equal(crm.length, 1);
  assert.equal(crm[0].totalOrders, 2);
  assert.equal(crm[0].completedOrders, 1);
  assert.equal(crm[0].lifetimeSpend, 77000);
  assert.equal(crm[0].consultationCount, 1);
});

test('isValidPhoneInput validates phone length properly', () => {
  assert.equal(isValidPhoneInput('08033663222'), true);
  assert.equal(isValidPhoneInput('12345'), false);
});

test('sanitizeSlug produces URL-safe lowercase slugs', () => {
  assert.equal(sanitizeSlug('Hypertes B Tonic!'), 'hypertes-b-tonic');
});

test('computeAnalyticsSummary aggregates revenue, COGS, profit margin, dynamic categories, and dailySales', () => {
  const categories: CategoryItem[] = [
    { id: 'c1', slug: 'healing', name: 'Healing', sortOrder: 1, active: true, createdAt: '2026-12-01T00:00:00Z' },
    { id: 'c2', slug: 'protection', name: 'Protection', sortOrder: 2, active: true, createdAt: '2026-12-01T00:00:00Z' },
    { id: 'c3', slug: 'herbal-tonics', name: 'Herbal Tonics & Roots', sortOrder: 3, active: true, createdAt: '2026-12-01T00:00:00Z' },
  ];
  const orders: Order[] = [
    {
      id: 'o1',
      trackingCode: 'ST-100001',
      customerName: 'Tunde',
      customerPhone: '08033663222',
      deliveryZoneId: 'lagos',
      deliveryZoneName: 'Lagos',
      deliveryAddress: 'Ikeja',
      items: [
        {
          productId: 'p1',
          productName: 'HypertesB',
          quantity: 2,
          unitPrice: 25000,
          lineTotal: 50000,
          sizeLabel: '750ml',
        },
      ],
      subtotal: 50000,
      deliveryFee: 3500,
      total: 53500,
      paymentMethod: 'whatsapp_confirm',
      status: 'Confirmed',
      source: 'web',
      createdAt: '2026-12-14T12:00:00Z',
      updatedAt: '2026-12-14T12:00:00Z',
    },
    {
      id: 'o2',
      trackingCode: 'ST-100002',
      customerName: 'Cancelled User',
      customerPhone: '08033663222',
      deliveryZoneId: 'lagos',
      deliveryZoneName: 'Lagos',
      deliveryAddress: 'Lekki',
      items: [],
      subtotal: 10000,
      deliveryFee: 3500,
      total: 13500,
      paymentMethod: 'whatsapp_confirm',
      status: 'Cancelled',
      source: 'web',
      createdAt: '2026-12-14T13:00:00Z',
      updatedAt: '2026-12-14T13:00:00Z',
    },
  ];
  const events: AnalyticsEvent[] = [
    { id: 'e1', eventType: 'page_view', path: '/', source: 'web', createdAt: '2026-12-14T10:00:00Z' },
    { id: 'e2', eventType: 'page_view', path: '/', source: 'android', createdAt: '2026-12-14T11:00:00Z' },
    { id: 'e3', eventType: 'whatsapp_click', path: '/', source: 'web', createdAt: '2026-12-14T11:05:00Z' },
  ];
  const consultations: Consultation[] = [];
  const reviews: ProductReview[] = [
    {
      id: 'r1',
      productId: 'p1',
      reviewerName: 'Yemi',
      rating: 5,
      comment: 'Very effective herbal tonic.',
      verifiedPurchase: true,
      createdAt: '2026-12-14T09:00:00Z',
    },
    {
      id: 'r2',
      productId: 'p1',
      reviewerName: 'Seyi',
      rating: 4,
      comment: 'Delivered fast to Lagos.',
      verifiedPurchase: false,
      createdAt: '2026-12-14T09:30:00Z',
    },
  ];

  const summary = computeAnalyticsSummary(
    events,
    orders,
    sampleProducts,
    consultations,
    reviews,
    new Date('2026-12-15T12:00:00Z'),
    categories
  );
  assert.equal(summary.totalRevenue, 53500);
  assert.equal(summary.totalCogs, 24000);
  assert.equal(summary.totalProfit, 26000);
  assert.equal(summary.profitMarginPercent, 52);
  assert.equal(summary.lowStockCount, 1);
  assert.equal(summary.totalOrders, 2);
  assert.equal(summary.pendingOrders, 1);
  assert.equal(summary.totalReviews, 2);
  assert.equal(summary.averageRating, 4.5);
  assert.equal(summary.pageViews, 2);
  assert.equal(summary.whatsappClicks, 1);
  assert.equal(summary.conversionRate, 50);
  assert.ok(summary.revenueByCategory.some((r) => r.category === 'Herbal Tonics & Roots'));
});

test('computeProductRatingStats computes average, count, and star distribution', () => {
  const empty = computeProductRatingStats([]);
  assert.equal(empty.averageRating, 0);
  assert.equal(empty.reviewCount, 0);

  const stats = computeProductRatingStats([
    {
      id: '1',
      productId: 'p1',
      reviewerName: 'A',
      rating: 5,
      comment: 'Great',
      verifiedPurchase: true,
      createdAt: '2026-12-14T00:00:00Z',
    },
    {
      id: '2',
      productId: 'p1',
      reviewerName: 'B',
      rating: 3,
      comment: 'Good',
      verifiedPurchase: false,
      createdAt: '2026-12-14T00:00:00Z',
    },
  ]);
  assert.equal(stats.averageRating, 4);
  assert.equal(stats.reviewCount, 2);
  assert.equal(stats.distribution.find((d) => d.stars === 5)?.count, 1);
  assert.equal(stats.distribution.find((d) => d.stars === 3)?.count, 1);
});
