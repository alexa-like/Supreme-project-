import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppOrderUrl,
  calculateCartTotals,
  computeAnalyticsSummary,
  computeProductRatingStats,
  filterAndSortProducts,
  formatNaira,
  isValidPhoneInput,
  normalizeWhatsAppNumber,
  sanitizeSlug,
} from './commerce';
import type { AnalyticsEvent, Consultation, Order, Product, ProductReview } from '../types/domain';

const sampleProducts: Product[] = [
  {
    id: 'p1',
    slug: 'hypertesb',
    name: 'HypertesB',
    subtitle: 'Traditional Herbal Liquid Tonic',
    description: 'Traditional herbal product for wellness and balance.',
    price: 25000,
    category: 'Healing',
    imageUrl: '/img/1.jpg',
    indications: ['Chronic Wellness', 'Ulcer', 'Typhoid'],
    usageGuide: 'Shake well before use.',
    sizeLabel: '750ml',
    stockCount: 18,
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
    category: 'Protection',
    imageUrl: '/img/2.jpg',
    indications: ['Home Protection'],
    usageGuide: 'Burn small amount in clay vessel.',
    sizeLabel: '150g',
    stockCount: 10,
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

test('buildWhatsAppOrderUrl produces valid encoded wa.me link with tracking code', () => {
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
});

test('filterAndSortProducts hides inactive items by default and matches indications', () => {
  const active = filterAndSortProducts(sampleProducts, {});
  assert.equal(active.length, 2);

  const byIndication = filterAndSortProducts(sampleProducts, { query: 'typhoid' });
  assert.equal(byIndication.length, 1);
  assert.equal(byIndication[0].id, 'p1');

  const byCategory = filterAndSortProducts(sampleProducts, { category: 'Protection' });
  assert.equal(byCategory.length, 1);
  assert.equal(byCategory[0].id, 'p2');
});

test('isValidPhoneInput validates phone length properly', () => {
  assert.equal(isValidPhoneInput('08033663222'), true);
  assert.equal(isValidPhoneInput('12345'), false);
});

test('sanitizeSlug produces URL-safe lowercase slugs', () => {
  assert.equal(sanitizeSlug('Hypertes B Tonic!'), 'hypertes-b-tonic');
});

test('computeAnalyticsSummary aggregates revenue, dailySales, conversion, and reviews excluding cancelled orders', () => {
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
    new Date('2026-12-15T12:00:00Z')
  );
  assert.equal(summary.totalRevenue, 53500);
  assert.equal(summary.totalOrders, 2);
  assert.equal(summary.pendingOrders, 1);
  assert.equal(summary.totalReviews, 2);
  assert.equal(summary.averageRating, 4.5);
  assert.equal(summary.pageViews, 2);
  assert.equal(summary.whatsappClicks, 1);
  assert.equal(summary.conversionRate, 50);
  assert.equal(summary.dailySales.length, 14);
  const dec14 = summary.dailySales.find((d) => d.date === '2026-12-14');
  assert.ok(dec14);
  assert.equal(dec14.sales, 53500);
  assert.equal(dec14.orders, 1);
  assert.equal(dec14.views, 2);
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
