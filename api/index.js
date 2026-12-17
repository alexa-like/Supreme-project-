// server/app.ts
import express from "express";
import crypto3 from "node:crypto";
import fs2 from "node:fs";
import path2 from "node:path";

// src/utils/commerce.ts
function normalizeWhatsAppNumber(raw) {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}
function normalizePhoneDigits(raw) {
  return normalizeWhatsAppNumber(raw);
}
function isValidPhoneInput(phone) {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}
function sanitizeSlug(input) {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "remedy";
}
function sanitizeProductForPublic(product) {
  const { costPrice: _hiddenCost, ...rest } = product;
  return rest;
}
function computeLowStockProducts(products) {
  return products.filter((p) => {
    if (!p.active) return false;
    const threshold = p.lowStockThreshold ?? 5;
    return p.stockCount <= threshold;
  });
}
function computeProductRatingStats(reviews) {
  if (reviews.length === 0) {
    return {
      averageRating: 0,
      reviewCount: 0,
      distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: 0 }))
    };
  }
  const counts = /* @__PURE__ */ new Map([
    [5, 0],
    [4, 0],
    [3, 0],
    [2, 0],
    [1, 0]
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
      count: counts.get(stars) ?? 0
    }))
  };
}
function computeCustomerCrm(orders, consultations) {
  const map = /* @__PURE__ */ new Map();
  for (const order of orders) {
    const key = normalizePhoneDigits(order.customerPhone) || order.customerName.toLowerCase();
    const existing = map.get(key);
    const isCancelled = order.status === "Cancelled";
    const orderSpend = isCancelled ? 0 : order.total;
    const isCompleted = order.status === "Delivered";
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
        preferredZoneName: order.deliveryZoneName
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
        consultationCount: 1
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
function formatShortDayLabel(isoDay) {
  const parsed = /* @__PURE__ */ new Date(`${isoDay}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDay.slice(5);
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC"
  });
}
function computeAnalyticsSummary(events, orders, products, consultations, reviews = [], referenceDate = /* @__PURE__ */ new Date(), categoriesList) {
  const validOrders = orders.filter((o) => o.status !== "Cancelled");
  const totalRevenue = validOrders.reduce((sum, o) => sum + o.total, 0);
  const pendingOrders = orders.filter((o) => o.status === "Pending" || o.status === "Confirmed").length;
  const pageViews = events.filter((e) => e.eventType === "page_view").length;
  const productViews = events.filter((e) => e.eventType === "product_view").length;
  const whatsappClicks = events.filter((e) => e.eventType === "whatsapp_click").length;
  const conversionRate = pageViews > 0 ? Number((validOrders.length / pageViews * 100).toFixed(1)) : 0;
  const ratingStats = computeProductRatingStats(reviews);
  const lowStockCount = computeLowStockProducts(products).length;
  const productMap = /* @__PURE__ */ new Map();
  for (const p of products) {
    productMap.set(p.id, p);
  }
  const categoryNames = new Set(
    categoriesList && categoriesList.length > 0 ? categoriesList.map((c) => c.name) : ["Healing", "Protection", "Cleansing", "Spiritual Blends"]
  );
  for (const p of products) {
    if (p.category) categoryNames.add(p.category);
  }
  const catBuckets = /* @__PURE__ */ new Map();
  for (const c of categoryNames) {
    catBuckets.set(c, { revenue: 0, cost: 0, units: 0 });
  }
  let totalCogs = 0;
  let totalItemRevenue = 0;
  for (const order of validOrders) {
    for (const item of order.items) {
      const prod = productMap.get(item.productId);
      const cat = prod?.category ?? "Healing";
      if (!catBuckets.has(cat)) {
        catBuckets.set(cat, { revenue: 0, cost: 0, units: 0 });
      }
      const unitCost = prod?.costPrice !== void 0 ? prod.costPrice : Math.round(item.unitPrice * 0.5);
      const lineCost = unitCost * item.quantity;
      totalCogs += lineCost;
      totalItemRevenue += item.lineTotal;
      const bucket = catBuckets.get(cat);
      bucket.revenue += item.lineTotal;
      bucket.cost += lineCost;
      bucket.units += item.quantity;
    }
  }
  const totalProfit = Math.max(0, totalItemRevenue - totalCogs);
  const profitMarginPercent = totalItemRevenue > 0 ? Number((totalProfit / totalItemRevenue * 100).toFixed(1)) : 0;
  const revenueByCategory = Array.from(catBuckets.entries()).map(([category, bucket]) => ({
    category,
    revenue: bucket.revenue,
    cost: bucket.cost,
    profit: Math.max(0, bucket.revenue - bucket.cost),
    units: bucket.units
  }));
  const dayMap = /* @__PURE__ */ new Map();
  for (let offset = 13; offset >= 0; offset--) {
    const d = new Date(referenceDate.getTime() - offset * 864e5).toISOString().slice(0, 10);
    dayMap.set(d, { views: 0, orders: 0, sales: 0 });
  }
  for (const ev of events) {
    const day = ev.createdAt.slice(0, 10);
    if (!dayMap.has(day)) dayMap.set(day, { views: 0, orders: 0, sales: 0 });
    if (ev.eventType === "page_view") dayMap.get(day).views += 1;
  }
  for (const ord of validOrders) {
    const day = ord.createdAt.slice(0, 10);
    if (!dayMap.has(day)) dayMap.set(day, { views: 0, orders: 0, sales: 0 });
    dayMap.get(day).orders += 1;
    dayMap.get(day).sales += ord.total;
  }
  const sortedDays = Array.from(dayMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  const dailyTraffic = sortedDays.slice(-7).map(([date, stats]) => ({
    date,
    views: stats.views,
    orders: stats.orders
  }));
  const dailySales = sortedDays.slice(-14).map(([date, stats]) => ({
    date,
    label: formatShortDayLabel(date),
    sales: stats.sales,
    orders: stats.orders,
    views: stats.views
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
    dailySales
  };
}

// server/aiRouter.ts
import { GoogleGenAI } from "@google/genai";
import net from "node:net";

// server/store.ts
import { createClient } from "@supabase/supabase-js";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

// server/seed.ts
function createInitialSeedState() {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const dayAgo = (days) => new Date(Date.now() - days * 864e5).toISOString();
  const categories = [
    {
      id: "cat-healing",
      slug: "healing",
      name: "Healing",
      nameYo: "\xCCw\xF2s\xE0n",
      description: "Restorative herbal tonics, roots, and internal wellness formulations.",
      sortOrder: 1,
      active: true,
      createdAt: dayAgo(20)
    },
    {
      id: "cat-protection",
      slug: "protection",
      name: "Protection",
      nameYo: "\xC0\xE0b\xF2",
      description: "Traditional aromatic resins and safeguarding herbal preparations.",
      sortOrder: 2,
      active: true,
      createdAt: dayAgo(20)
    },
    {
      id: "cat-cleansing",
      slug: "cleansing",
      name: "Cleansing",
      nameYo: "\xCCw\u1EB9\u0300n\xF9m\u1ECD\u0301",
      description: "Herbal black soaps, moringa scrubs, and refreshing purification baths.",
      sortOrder: 3,
      active: true,
      createdAt: dayAgo(20)
    },
    {
      id: "cat-spiritual-blends",
      slug: "spiritual-blends",
      name: "Spiritual Blends",
      nameYo: "\xC0d\xE0l\xF9 \u1EB8\u0300m\xED",
      description: "Anointing oils, incense bundles, and devotion preparations.",
      sortOrder: 4,
      active: true,
      createdAt: dayAgo(20)
    },
    {
      id: "cat-herbal-tonics",
      slug: "herbal-tonics-roots",
      name: "Herbal Tonics & Roots",
      nameYo: "\xC0gbo & Gb\xF2\u01F9gb\xF2",
      description: "Concentrated root decoctions and bitter infusions.",
      sortOrder: 5,
      active: true,
      createdAt: dayAgo(18)
    }
  ];
  const products = [
    {
      id: "prod-hypertesb",
      slug: "hypertesb",
      name: "HypertesB",
      nameYo: "\xC0gbo HypertesB Imodoye",
      subtitle: "Imodoye Traditional Liquid Herbal Elixir",
      subtitleYo: "\xC0gbo \xCCb\xEDl\u1EB9\u0300 Gidi L\xE1ti Ogb\xF3m\u1ECD\u0300\u1E63\u1ECD\u0301",
      description: "Our flagship herbal formulation prepared in Ogbomoso from hand-selected Nigerian roots, barks, and leaves for holistic vitality, internal balance, and traditional restorative support.",
      descriptionYo: "\xC0gbo p\xE0t\xE0k\xEC wa t\xED a p\xE8s\xE8 n\xED Ogb\xF3m\u1ECD\u0300\u1E63\u1ECD\u0301 p\u1EB9\u0300l\xFA gb\xF2\u01F9gb\xF2, \xE8\xE8po igi, \xE0ti ew\xE9ko N\xE0\xECj\xEDr\xED\xE0 f\xFAn okun ara, \xECd\u1ECD\u0300gba in\xFA, \xE0ti \xECw\xF2s\xE0n p\xEDp\xE9.",
      price: 25e3,
      costPrice: 11500,
      category: "Healing",
      imageUrl: "/src/assets/images/product_hypertesb_elixir_1797360491527.jpg",
      indications: [
        "Chronic Wellness Support",
        "Blood Sugar Balance",
        "Jedi Jedi Care",
        "Cardiovascular Support",
        "Respiratory Relief",
        "Wound & Internal Recovery",
        "Fibroid Support",
        "Typhoid & Ulcer Care"
      ],
      usageGuide: "Shake bottle well before each serving. Take 2 tablespoons morning and evening after meals, or follow personalised dosage guidance shared via WhatsApp consultation.",
      usageGuideYo: "Mi \xECg\xF2 n\xE1\xE0 d\xE1ad\xE1a k\xED o t\xF3 mu. Mu \u1E63\xEDb\xED \u0144l\xE1 m\xE9j\xEC l\xE1\xE0\xE1r\u1ECD\u0300 \xE0ti l\xE1l\u1EB9\u0301 l\u1EB9\u0301y\xECn o\xFAnj\u1EB9, t\xE0b\xED t\u1EB9\u0300l\xE9 \xECt\u1ECD\u0301s\u1ECD\u0301n\xE0 WhatsApp wa.",
      sizeLabel: "750ml Bottle",
      stockCount: 42,
      lowStockThreshold: 8,
      featured: true,
      trending: true,
      active: true,
      createdAt: dayAgo(14),
      updatedAt: now
    },
    {
      id: "prod-protection-resin",
      slug: "imodoye-protection-resin-blend",
      name: "Imodoye Protection Resin & Herb Blend",
      nameYo: "T\xF9r\xE0r\xED \xC0\xE0b\xF2 Imodoye",
      subtitle: "Sacred Aromatic Shield Preparation",
      subtitleYo: "\xC0d\xE0l\xF9 T\xF9r\xE0r\xED \xC0ti Ew\xE9ko \xC0\xE0b\xF2",
      description: "Ethically harvested traditional African resins, dried sage, and protective botanicals prepared according to ancestral Yoruba methods for personal peace and household safeguarding.",
      descriptionYo: "T\xF9r\xE0r\xED il\u1EB9\u0300 Ad\xFAl\xE1w\u1ECD\u0300 \xE0ti ew\xE9ko gb\xEDgb\u1EB9 t\xED a \u1E63e n\xED \u1ECD\u0300n\xE0 \xECb\xEDl\u1EB9\u0300 Yor\xF9b\xE1 f\xFAn \xE0l\xE0\xE1f\xED\xE0 \u1ECDk\xE0n \xE0ti \xE0\xE0b\xF2 il\xE9.",
      price: 18500,
      costPrice: 8200,
      category: "Protection",
      imageUrl: "/src/assets/images/product_protection_blend_1797360491131.jpg",
      indications: [
        "Spiritual Shielding",
        "Home Atmosphere Peace",
        "Nighttime Restfulness",
        "Travel Protection"
      ],
      usageGuide: "Place a small spoonful onto glowing charcoal or an incense burner at dawn or dusk while setting clear peaceful intentions.",
      usageGuideYo: "Fi \xECw\u1ECD\u0300n \u1E63\xEDb\xED k\xE9ker\xE9 s\xF3r\xED \xE8\xE9d\xFA gb\xF3n\xE1 n\xED \xE0\xE1r\u1ECD\u0300 t\xE0b\xED \xECr\u1ECD\u0300l\u1EB9\u0301 p\u1EB9\u0300l\xFA \xE0d\xFAr\xE0 \xE0l\xE0\xE1f\xED\xE0.",
      sizeLabel: "150g Jar & Pouch",
      stockCount: 28,
      lowStockThreshold: 5,
      featured: true,
      trending: false,
      active: true,
      createdAt: dayAgo(11),
      updatedAt: now
    },
    {
      id: "prod-black-soap-cleansing",
      slug: "ogbomoso-black-soap-moringa-cleanse",
      name: "Ogbomoso Herbal Black Soap & Moringa Scrub",
      nameYo: "\u1ECC\u1E63\u1EB9 D\xFAd\xFA Ogb\xF3m\u1ECD\u0300\u1E63\u1ECD\u0301 & Ew\xE9 Moringa",
      subtitle: "Pure Botanical Skin & Aura Cleansing",
      subtitleYo: "\u1ECC\u1E63\u1EB9 \xCCw\u1EB9\u0300n\xF9m\u1ECD\u0301 Ara \xC0ti \u1EB8\u0300m\xED",
      description: "Cold-crafted traditional Ose Dudu infused with neem, moringa leaf powder, raw shea butter, and camwood for deep skin renewal and refreshing spiritual cleansing.",
      descriptionYo: "\u1ECC\u1E63\u1EB9 d\xFAd\xFA \xECb\xEDl\u1EB9\u0300 t\xED a p\xF2 m\u1ECD\u0301 ew\xE9 d\u1ECD\u0301g\u1ECD\u0301y\xE1r\xF2, moringa, \xF2r\xED gidi, \xE0ti os\xF9n f\xFAn \xECw\u1EB9\u0300n\xF9m\u1ECD\u0301 ara \xE0ti \xECtura.",
      price: 12e3,
      costPrice: 5200,
      category: "Cleansing",
      imageUrl: "/src/assets/images/product_cleansing_herbs_1797360491145.jpg",
      indications: [
        "Deep Skin Detox",
        "Spiritual Bath Cleansing",
        "Blemish & Irritation Relief",
        "Refreshing Renewal"
      ],
      usageGuide: "Lather gently in warm water using a natural sponge, allow botanicals to rest on the skin for 2 minutes, then rinse thoroughly.",
      usageGuideYo: "F\u1ECD ara r\u1EB9 p\u1EB9\u0300l\xFA omi gb\xF3n\xE1 \xE0ti k\xE0nr\xECnk\xE0n \xECb\xEDl\u1EB9\u0300, j\u1EB9\u0301 k\xED \xF3 d\xFAr\xF3 f\xFAn \xEC\u1E63\u1EB9\u0301j\xFA m\xE9j\xEC k\xED o t\xF3 sanra.",
      sizeLabel: "400g Twin Pack",
      stockCount: 35,
      lowStockThreshold: 6,
      featured: true,
      trending: false,
      active: true,
      createdAt: dayAgo(9),
      updatedAt: now
    },
    {
      id: "prod-spiritual-clarity-oil",
      slug: "ancestral-spiritual-clarity-oil",
      name: "Ancestral Spiritual Clarity Infusion Oil",
      nameYo: "\xD2r\xF3r\xF3 \xCCt\xFAs\xEDl\u1EB9\u0300 & \xC0d\xFAr\xE0",
      subtitle: "Cold-Infused Botanical & Frankincense Drops",
      subtitleYo: "\xD2r\xF3r\xF3 Ew\xE9ko \xC0ti Frankincense",
      description: "Slow-macerated botanical carrier oil blended with pure frankincense tears, dried aromatic petals, and sacred herbs to promote mental calm, prayer focus, and favour.",
      descriptionYo: "\xD2r\xF3r\xF3 \xE0d\xE1nid\xE1 t\xED a r\u1EB9\u0300 p\u1EB9\u0300l\xFA frankincense \xE0ti ew\xE9ko m\xEDm\u1ECD\u0301 f\xFAn \xECb\xE0l\u1EB9\u0300 \u1ECDk\xE0n, \xE0d\xFAr\xE0, \xE0ti ojurere.",
      price: 22e3,
      costPrice: 9800,
      category: "Spiritual Blends",
      imageUrl: "/src/assets/images/product_spiritual_oil_1797360491374.jpg",
      indications: [
        "Prayer & Meditation Focus",
        "Mental Calmness",
        "Anointing & Blessing",
        "Restorative Sleep"
      ],
      usageGuide: "Apply 2\u20133 drops to palms, wrists, or forehead before morning devotion or quiet reflection. External use only.",
      usageGuideYo: "Fi \xECk\xE1n m\xE9j\xEC s\xED m\u1EB9\u0301ta pa \xE0t\u1EB9\u0301l\u1EB9w\u1ECD\u0301 t\xE0b\xED iw\xE1j\xFA or\xED r\u1EB9 \u1E63\xE1\xE1j\xFA \xE0d\xFAr\xE0 \xE0\xE1r\u1ECD\u0300.",
      sizeLabel: "50ml Amber Dropper",
      stockCount: 19,
      lowStockThreshold: 5,
      featured: false,
      trending: true,
      active: true,
      createdAt: dayAgo(7),
      updatedAt: now
    },
    {
      id: "prod-agbo-jedi-bitters",
      slug: "agbo-jedi-digestive-bitters",
      name: "Agbo Jedi Digestive Bitters",
      nameYo: "\xC0gbo J\u1EB9\u0300d\xEDj\u1EB9\u0300d\xED & \xCCf\u1ECD\u0300n\xFA",
      subtitle: "Concentrated Root & Bark Infusion",
      subtitleYo: "\xC0gbo Gb\xF2\u01F9gb\xF2 K\xEDkoro Gidi",
      description: "Traditional bitter root decoction formulated for gut comfort, occasional indigestion, piles (jedi jedi), and natural internal cleansing without synthetic preservatives.",
      descriptionYo: "\xC0gbo gb\xF2\u01F9gb\xF2 \xECb\xEDl\u1EB9\u0300 t\xED \xF3 m\xFAn\xE1d\xF3ko f\xFAn \xECtura ik\xF9n, j\u1EB9\u0300d\xEDj\u1EB9\u0300d\xED, \xE0ti \xECf\u1ECD\u0300n\xFA \xE0d\xE1nid\xE1 l\xE1\xEC s\xED \xE0d\xE0l\xF9.",
      price: 14500,
      costPrice: 6400,
      category: "Herbal Tonics & Roots",
      imageUrl: "/src/assets/images/product_hypertesb_elixir_1797360491527.jpg",
      indications: [
        "Jedi Jedi Relief",
        "Digestive Comfort",
        "Internal Bitters Detox"
      ],
      usageGuide: "Take 1 shot glass (30ml) diluted with warm water once daily after dinner.",
      usageGuideYo: "Mu \xECw\u1ECD\u0300n 30ml p\u1EB9\u0300l\xFA omi gb\xF3n\xE1 l\u1EB9\u0301\u1EB9\u0300kan l\xF3j\xFAm\u1ECD\u0301 l\u1EB9\u0301y\xECn o\xFAnj\u1EB9 al\u1EB9\u0301.",
      sizeLabel: "500ml Bottle",
      stockCount: 31,
      lowStockThreshold: 6,
      featured: false,
      trending: false,
      active: true,
      createdAt: dayAgo(5),
      updatedAt: now
    },
    {
      id: "prod-space-cleansing-kit",
      slug: "sacred-home-cleansing-incense-set",
      name: "Sacred Home & Shop Cleansing Bundle",
      nameYo: "\xC8t\xF2 \xCCw\u1EB9\u0300n\xF9m\u1ECD\u0301 Il\xE9 & \u1E62\u1ECD\u0301\u1ECD\u0300b\xF9",
      subtitle: "Complete Space Purification Kit",
      subtitleYo: "\xC0k\xF3j\u1ECD T\xF9r\xE0r\xED \xC0ti Omi \xCCw\u1EB9\u0300n\xF9m\u1ECD\u0301",
      description: "Combines aromatic protective resin, dried botanical leaves, and cleansing wash concentrate for clearing stagnant energy in homes, offices, and shops.",
      descriptionYo: "\xC0k\xF3j\u1ECDp\u1ECD\u0300 t\xF9r\xE0r\xED \xE0\xE0b\xF2, ew\xE9 gb\xEDgb\u1EB9, \xE0ti omi \xECw\u1EB9\u0300n\xF9m\u1ECD\u0301 f\xFAn t\xEDt\xFAn il\xE9, \u1ECD\u0301f\xED\xECs\xEC, t\xE0b\xED \u1E63\u1ECD\u0301\u1ECD\u0300b\xF9 \u1E63e.",
      price: 28e3,
      costPrice: 13e3,
      category: "Spiritual Blends",
      imageUrl: "/src/assets/images/product_protection_blend_1797360491131.jpg",
      indications: [
        "New Home & Shop Blessing",
        "Atmosphere Purification",
        "Peace & Clarity"
      ],
      usageGuide: "Follow the enclosed step-by-step morning preparation guide or message our herbalist on WhatsApp for personalised direction.",
      sizeLabel: "Complete 3-Piece Set",
      stockCount: 4,
      lowStockThreshold: 5,
      featured: false,
      trending: false,
      active: true,
      createdAt: dayAgo(3),
      updatedAt: now
    }
  ];
  const deliveryZones = [
    {
      id: "southwest",
      name: "Southwest Nigeria (Ogbomoso, Ibadan, Osogbo, Abeokuta)",
      eta: "1\u20132 business days",
      fee: 2500,
      notes: "Direct dispatch from Ile Olubere, Masifa Area, Ogbomoso.",
      active: true
    },
    {
      id: "lagos",
      name: "Lagos State (Mainland & Island)",
      eta: "Same day / 24 hours",
      fee: 3500,
      notes: "Express courier dispatch Monday\u2013Saturday.",
      active: true
    },
    {
      id: "nigeria-other",
      name: "Other Nigerian States (Abuja, PH, Kano, Enugu & more)",
      eta: "2\u20135 business days",
      fee: 4500,
      notes: "Tracked interstate park & doorstep courier delivery.",
      active: true
    },
    {
      id: "international",
      name: "International Dispatch (UK, US, Canada, Europe)",
      eta: "7\u201314 business days",
      fee: 28e3,
      notes: "DHL / international air freight in protective tamper-sealed packaging.",
      active: true
    }
  ];
  const faqs = [
    {
      id: "faq-1",
      question: "Are Supreme Talented Spiritual Home remedies 100% natural?",
      answer: "Yes. Every herbal tonic, black soap, resin, and oil blend is prepared from ethically harvested African roots, barks, leaves, and natural resins without synthetic preservatives or artificial colourants.",
      sortOrder: 1,
      active: true
    },
    {
      id: "faq-2",
      question: "How do I get personalised dosage or spiritual guidance before ordering?",
      answer: "You can book a brief consultation directly on this platform or tap any WhatsApp button to message +2348033663222. Our herbal practitioner will recommend the most suitable blend for your needs.",
      sortOrder: 2,
      active: true
    },
    {
      id: "faq-3",
      question: "How fast is delivery from Ogbomoso across Nigeria and abroad?",
      answer: "Orders placed Monday\u2013Saturday before 3:00 PM are processed the same business day. Lagos deliveries arrive within 24 hours, Southwest states in 1\u20132 days, other Nigerian states in 2\u20135 business days, and international parcels in 7\u201314 business days.",
      sortOrder: 3,
      active: true
    },
    {
      id: "faq-4",
      question: "Can I track my order after checking out?",
      answer: "Yes. Every order receives a unique tracking code (such as ST-482910) immediately at checkout. Enter that code in the Track Order section to see real-time confirmation and dispatch updates.",
      sortOrder: 4,
      active: true
    }
  ];
  const gallery = [
    {
      id: "gal-1",
      title: "Ogbomoso Botanical Apothecary Table",
      caption: "Freshly harvested roots, barks, and infused tinctures prepared in Masifa Area, Ogbomoso.",
      mediaType: "photo",
      mediaUrl: "/src/assets/images/hero_botanical_apothecary_1797360489986.jpg",
      createdAt: dayAgo(10)
    },
    {
      id: "gal-2",
      title: "HypertesB Small-Batch Bottling",
      caption: "Our signature herbal tonic sealed in protective containers for nationwide dispatch.",
      mediaType: "photo",
      mediaUrl: "/src/assets/images/product_hypertesb_elixir_1797360491527.jpg",
      createdAt: dayAgo(8)
    },
    {
      id: "gal-3",
      title: "Artisanal Black Soap & Moringa Craft",
      caption: "Traditional cleansing bars cured with raw botanical powders.",
      mediaType: "photo",
      mediaUrl: "/src/assets/images/product_cleansing_herbs_1797360491145.jpg",
      createdAt: dayAgo(6)
    }
  ];
  const orders = [
    {
      id: "ord-seed-1",
      trackingCode: "ST-482910",
      customerName: "Adebisi Ogunleye",
      customerPhone: "08051122334",
      customerEmail: "adebisi.o@example.com",
      deliveryZoneId: "lagos",
      deliveryZoneName: "Lagos State (Mainland & Island)",
      deliveryAddress: "24 Admiralty Way, Lekki Phase 1, Lagos",
      items: [
        {
          productId: "prod-hypertesb",
          productName: "HypertesB",
          quantity: 2,
          unitPrice: 25e3,
          lineTotal: 5e4,
          sizeLabel: "750ml Bottle"
        }
      ],
      subtotal: 5e4,
      deliveryFee: 3500,
      total: 53500,
      paymentMethod: "whatsapp_confirm",
      status: "Dispatched",
      waybillNumber: "GIGL-OGB-99412",
      courierName: "GIG Logistics Express",
      estimatedDeliveryEta: "24 hours",
      statusHistory: [
        { status: "Pending", timestamp: dayAgo(2), note: "Order logged from storefront." },
        { status: "Confirmed", timestamp: dayAgo(2), note: "Payment verified & bottle sealed." },
        { status: "Dispatched", timestamp: dayAgo(1), note: "Handed to GIG Logistics Express (GIGL-OGB-99412)." }
      ],
      notes: "Call on arrival at gate.",
      source: "web",
      createdAt: dayAgo(2),
      updatedAt: dayAgo(1)
    },
    {
      id: "ord-seed-2",
      trackingCode: "ST-719304",
      customerName: "Chinedu Okafor",
      customerPhone: "08094455667",
      deliveryZoneId: "nigeria-other",
      deliveryZoneName: "Other Nigerian States (Abuja, PH, Kano, Enugu & more)",
      deliveryAddress: "Plot 12 Wuse II, Abuja FCT",
      items: [
        {
          productId: "prod-protection-resin",
          productName: "Imodoye Protection Resin & Herb Blend",
          quantity: 1,
          unitPrice: 18500,
          lineTotal: 18500,
          sizeLabel: "150g Jar & Pouch"
        },
        {
          productId: "prod-spiritual-clarity-oil",
          productName: "Ancestral Spiritual Clarity Infusion Oil",
          quantity: 1,
          unitPrice: 22e3,
          lineTotal: 22e3,
          sizeLabel: "50ml Amber Dropper"
        }
      ],
      subtotal: 40500,
      deliveryFee: 4500,
      total: 45e3,
      paymentMethod: "bank_transfer",
      status: "Confirmed",
      estimatedDeliveryEta: "2\u20135 business days",
      statusHistory: [
        { status: "Pending", timestamp: dayAgo(1), note: "Order placed via Android app." },
        { status: "Confirmed", timestamp: dayAgo(0), note: "Bank transfer verified; scheduled for Abuja dispatch." }
      ],
      source: "android",
      createdAt: dayAgo(1),
      updatedAt: dayAgo(0)
    },
    {
      id: "ord-seed-3",
      trackingCode: "ST-305118",
      customerName: "Folake Adeyemi",
      customerPhone: "08037788990",
      deliveryZoneId: "southwest",
      deliveryZoneName: "Southwest Nigeria (Ogbomoso, Ibadan, Osogbo, Abeokuta)",
      deliveryAddress: "Ring Road, Ibadan, Oyo State",
      items: [
        {
          productId: "prod-black-soap-cleansing",
          productName: "Ogbomoso Herbal Black Soap & Moringa Scrub",
          quantity: 2,
          unitPrice: 12e3,
          lineTotal: 24e3,
          sizeLabel: "400g Twin Pack"
        }
      ],
      subtotal: 24e3,
      deliveryFee: 2500,
      total: 26500,
      paymentMethod: "whatsapp_confirm",
      status: "Delivered",
      waybillNumber: "SW-IBD-4102",
      courierName: "Ogbomoso-Ibadan Express Rider",
      estimatedDeliveryEta: "1\u20132 business days",
      statusHistory: [
        { status: "Pending", timestamp: dayAgo(4) },
        { status: "Confirmed", timestamp: dayAgo(4) },
        { status: "Dispatched", timestamp: dayAgo(3) },
        { status: "Delivered", timestamp: dayAgo(3), note: "Signed by recipient at Ring Road." }
      ],
      source: "web",
      createdAt: dayAgo(4),
      updatedAt: dayAgo(3)
    },
    {
      id: "ord-seed-4",
      trackingCode: "ST-614209",
      customerName: "Kemi Adepoju",
      customerPhone: "08081234560",
      deliveryZoneId: "lagos",
      deliveryZoneName: "Lagos State (Mainland & Island)",
      deliveryAddress: "12 Adeola Odeku, Victoria Island, Lagos",
      items: [
        {
          productId: "prod-hypertesb",
          productName: "HypertesB",
          quantity: 1,
          unitPrice: 25e3,
          lineTotal: 25e3,
          sizeLabel: "750ml Bottle"
        },
        {
          productId: "prod-agbo-jedi-bitters",
          productName: "Agbo Jedi Digestive Bitters",
          quantity: 1,
          unitPrice: 14500,
          lineTotal: 14500,
          sizeLabel: "500ml Bottle"
        }
      ],
      subtotal: 39500,
      deliveryFee: 3500,
      total: 43e3,
      paymentMethod: "bank_transfer",
      status: "Delivered",
      courierName: "DHL Domestic Express",
      statusHistory: [
        { status: "Pending", timestamp: dayAgo(5) },
        { status: "Confirmed", timestamp: dayAgo(5) },
        { status: "Dispatched", timestamp: dayAgo(4) },
        { status: "Delivered", timestamp: dayAgo(4) }
      ],
      source: "web",
      createdAt: dayAgo(5),
      updatedAt: dayAgo(4)
    },
    {
      id: "ord-seed-5",
      trackingCode: "ST-892411",
      customerName: "Babatunde Lawal",
      customerPhone: "08035554422",
      deliveryZoneId: "southwest",
      deliveryZoneName: "Southwest Nigeria (Ogbomoso, Ibadan, Osogbo, Abeokuta)",
      deliveryAddress: "Bodija Estate, Ibadan, Oyo State",
      items: [
        {
          productId: "prod-space-cleansing-kit",
          productName: "Sacred Home & Shop Cleansing Bundle",
          quantity: 1,
          unitPrice: 28e3,
          lineTotal: 28e3,
          sizeLabel: "Complete 3-Piece Set"
        }
      ],
      subtotal: 28e3,
      deliveryFee: 2500,
      total: 30500,
      paymentMethod: "pay_on_delivery",
      status: "Delivered",
      statusHistory: [
        { status: "Pending", timestamp: dayAgo(6) },
        { status: "Confirmed", timestamp: dayAgo(6) },
        { status: "Dispatched", timestamp: dayAgo(5) },
        { status: "Delivered", timestamp: dayAgo(5) }
      ],
      source: "android",
      createdAt: dayAgo(6),
      updatedAt: dayAgo(5)
    }
  ];
  const reviews = [
    {
      id: "rev-seed-1",
      productId: "prod-hypertesb",
      reviewerName: "Adebisi Ogunleye",
      location: "Lekki, Lagos",
      rating: 5,
      title: "Authentic Ogbomoso preparation, fast dispatch",
      comment: "Received my second bottle of HypertesB within 24 hours in Lagos. Sealed cleanly and the WhatsApp guidance on morning dosage was clear and attentive.",
      verifiedPurchase: true,
      createdAt: dayAgo(2)
    },
    {
      id: "rev-seed-2",
      productId: "prod-hypertesb",
      reviewerName: "Alhaji Sulaiman",
      location: "Ibadan, Oyo State",
      rating: 5,
      title: "Steady internal relief after two weeks",
      comment: "Pure traditional herbs with no artificial taste. I also appreciated speaking directly with the practitioner at Masifa Area before ordering for my father.",
      verifiedPurchase: true,
      createdAt: dayAgo(6)
    },
    {
      id: "rev-seed-3",
      productId: "prod-protection-resin",
      reviewerName: "Chinedu Okafor",
      location: "Wuse II, Abuja",
      rating: 5,
      title: "Calming natural aroma for evening devotion",
      comment: "The resin and sage blend burns evenly and leaves a peaceful scent throughout our home. Delivery to Abuja arrived intact.",
      verifiedPurchase: true,
      createdAt: dayAgo(3)
    },
    {
      id: "rev-seed-4",
      productId: "prod-black-soap-cleansing",
      reviewerName: "Folake Adeyemi",
      location: "Ibadan, Oyo State",
      rating: 4,
      title: "Gentle botanical cleanse without harshness",
      comment: "Rich lather with genuine shea butter and moringa leaf. Leaves skin smooth and refreshed after daily baths.",
      verifiedPurchase: true,
      createdAt: dayAgo(4)
    }
  ];
  const consultations = [
    {
      id: "con-seed-1",
      customerName: "Ibrahim Musa",
      customerPhone: "08023344556",
      category: "Healing",
      preferredWindow: "Afternoon (12pm \u2013 4pm)",
      concernSummary: "Seeking guidance on HypertesB dosage alongside ulcer care.",
      status: "New",
      createdAt: dayAgo(1)
    },
    {
      id: "con-seed-2",
      customerName: "Funke Akindele-Bello",
      customerPhone: "08167788991",
      category: "Spiritual Blends",
      preferredWindow: "Morning (8am \u2013 12pm)",
      concernSummary: "Opening a new retail store in Ikeja and want the Space Cleansing Bundle.",
      status: "Scheduled",
      createdAt: dayAgo(2)
    }
  ];
  const inventoryLogs = [
    {
      id: "inv-seed-1",
      productId: "prod-hypertesb",
      productName: "HypertesB",
      delta: 20,
      previousStock: 24,
      newStock: 44,
      reason: "restock",
      note: "Fresh Masifa herbal apothecary bottling batch",
      createdAt: dayAgo(3)
    },
    {
      id: "inv-seed-2",
      productId: "prod-hypertesb",
      productName: "HypertesB",
      delta: -2,
      previousStock: 44,
      newStock: 42,
      reason: "order_confirmed",
      note: "Order ST-482910 confirmed",
      createdAt: dayAgo(2)
    }
  ];
  const analyticsEvents = [];
  for (let d = 6; d >= 0; d--) {
    const viewsCount = 14 + (6 - d) * 4;
    for (let i = 0; i < viewsCount; i++) {
      analyticsEvents.push({
        id: `ev-pv-${d}-${i}`,
        eventType: "page_view",
        path: i % 3 === 0 ? "/products" : "/",
        source: i % 4 === 0 ? "android" : "web",
        createdAt: dayAgo(d)
      });
    }
    analyticsEvents.push({
      id: `ev-wa-${d}`,
      eventType: "whatsapp_click",
      path: "/products",
      productId: "prod-hypertesb",
      source: d % 2 === 0 ? "web" : "android",
      createdAt: dayAgo(d)
    });
    analyticsEvents.push({
      id: `ev-prod-${d}`,
      eventType: "product_view",
      path: "/products/hypertesb",
      productId: "prod-hypertesb",
      source: "web",
      createdAt: dayAgo(d)
    });
  }
  const settings = {
    businessName: "Supreme Talented Spiritual Home",
    labelBrandName: "Imodoye Supreme Talented Spiritual Home",
    tagline: "Traditional Nigerian herbal wellness rooted in ancestral wisdom \u2014 delivered nationwide.",
    contactAddress: "Ile Olubere, Masifa Area, Ogbomoso, Oyo State, Nigeria",
    contactEmail: "adebayoyekeen6@gmail.com",
    contactPhone: "2348033663222",
    whatsappNumber: "2348033663222",
    secondaryPhone: "08066159510",
    businessHours: "Monday \u2013 Saturday: 8:00 AM \u2013 8:00 PM",
    sundayHours: "Sunday: Closed (WhatsApp enquiries only)",
    googlePlaceId: "/g/11nvgx1lq_",
    googleReviewsEnabled: false,
    androidMinVersion: "1.0.0",
    announcementText: "Nationwide Nigeria & International Dispatch \xB7 Direct WhatsApp Guidance on +234 803 366 3222",
    updatedAt: now
  };
  return {
    categories,
    products,
    deliveryZones,
    orders,
    consultations,
    faqs,
    gallery,
    reviews,
    inventoryLogs,
    pushSubscriptions: [],
    analyticsEvents,
    settings,
    adminCredential: null,
    aiProviders: [],
    appUpdates: {
      githubRepo: process.env.GITHUB_REPO?.trim() || "alexa-like/Supreme-project-",
      autoSyncGithub: true,
      customer: {
        target: "customer",
        versionCode: 1,
        versionName: "1.0.1",
        apkUrl: "",
        releaseNotes: "Initial Supreme Talented Customer Android release.",
        mandatory: false,
        publishedAt: now,
        source: "manual"
      },
      admin: {
        target: "admin",
        versionCode: 1,
        versionName: "1.0.1",
        apkUrl: "",
        releaseNotes: "Initial Supreme Admin Operations Android release.",
        mandatory: false,
        publishedAt: now,
        source: "manual"
      },
      updatedAt: now
    }
  };
}

// server/store.ts
var IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT || process.env.NETLIFY
);
var LOCAL_DATA_DIR = path.resolve(process.cwd(), "data");
var TMP_DATA_DIR = path.join(os.tmpdir(), "supreme_store_data");
var currentDataDir = IS_SERVERLESS ? TMP_DATA_DIR : LOCAL_DATA_DIR;
var currentDbFile = path.join(currentDataDir, "store.json");
var UPLOADS_DIR = path.join(currentDataDir, "uploads");
var inMemoryState = null;
function normalizeSupabaseUrl(raw) {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}
var resilientSupabaseFetch = async (input, init) => {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8e3);
    if (init?.signal) {
      if (init.signal.aborted) {
        controller.abort();
      } else {
        init.signal.addEventListener("abort", () => controller.abort(), { once: true });
      }
    }
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    console.warn("Supabase fetch failed, falling back to local store:", err);
    return new Response(
      JSON.stringify({
        message: err instanceof Error ? err.message : "Supabase network error",
        code: "SUPABASE_FETCH_ERROR"
      }),
      {
        status: 503,
        headers: { "Content-Type": "application/json" }
      }
    );
  }
};
function getSupabaseAdminClient() {
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  try {
    return createClient(url, key, {
      auth: { persistSession: false },
      global: { fetch: resilientSupabaseFetch }
    });
  } catch (err) {
    console.warn("Invalid Supabase configuration, falling back to local store:", err);
    return null;
  }
}
function isSupabaseConfigured() {
  return Boolean(
    normalizeSupabaseUrl(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) && (process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim())
  );
}
function ensureLocalDirs() {
  try {
    if (!fs.existsSync(currentDataDir)) fs.mkdirSync(currentDataDir, { recursive: true });
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    return true;
  } catch {
    if (currentDataDir !== TMP_DATA_DIR) {
      try {
        currentDataDir = TMP_DATA_DIR;
        currentDbFile = path.join(currentDataDir, "store.json");
        UPLOADS_DIR = path.join(currentDataDir, "uploads");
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
function hydrateLocalState(parsed) {
  const seed = createInitialSeedState();
  const categories = Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : seed.categories;
  const products = (Array.isArray(parsed.products) ? parsed.products : seed.products).map((p) => {
    const seedMatch = seed.products.find((sp) => sp.id === p.id || sp.slug === p.slug);
    return {
      ...p,
      costPrice: p.costPrice ?? seedMatch?.costPrice ?? Math.round(p.price * 0.45),
      lowStockThreshold: p.lowStockThreshold ?? seedMatch?.lowStockThreshold ?? 5,
      nameYo: p.nameYo ?? seedMatch?.nameYo,
      subtitleYo: p.subtitleYo ?? seedMatch?.subtitleYo,
      descriptionYo: p.descriptionYo ?? seedMatch?.descriptionYo,
      usageGuideYo: p.usageGuideYo ?? seedMatch?.usageGuideYo
    };
  });
  const orders = (Array.isArray(parsed.orders) ? parsed.orders : seed.orders).map((o) => {
    const seedMatch = seed.orders.find((so) => so.id === o.id || so.trackingCode === o.trackingCode);
    return {
      ...o,
      waybillNumber: o.waybillNumber ?? seedMatch?.waybillNumber,
      courierName: o.courierName ?? seedMatch?.courierName,
      estimatedDeliveryEta: o.estimatedDeliveryEta ?? seedMatch?.estimatedDeliveryEta,
      statusHistory: Array.isArray(o.statusHistory) && o.statusHistory.length > 0 ? o.statusHistory : seedMatch?.statusHistory ?? [{ status: o.status, timestamp: o.createdAt }]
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
    appUpdates: parsed.appUpdates ? {
      ...seed.appUpdates,
      ...parsed.appUpdates,
      customer: { ...seed.appUpdates.customer, ...parsed.appUpdates.customer ?? {} },
      admin: { ...seed.appUpdates.admin, ...parsed.appUpdates.admin ?? {} }
    } : seed.appUpdates
  };
}
function readLocalState() {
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
        fs.writeFileSync(currentDbFile, JSON.stringify(initial, null, 2), "utf8");
      } catch {
      }
      inMemoryState = initial;
      return inMemoryState;
    }
    const raw = fs.readFileSync(currentDbFile, "utf8");
    const parsed = JSON.parse(raw);
    inMemoryState = hydrateLocalState(parsed);
    return inMemoryState;
  } catch {
    const fallback = createInitialSeedState();
    try {
      fs.writeFileSync(currentDbFile, JSON.stringify(fallback, null, 2), "utf8");
    } catch {
    }
    inMemoryState = fallback;
    return inMemoryState;
  }
}
function writeLocalState(state) {
  inMemoryState = state;
  const dirsOk = ensureLocalDirs();
  if (!dirsOk) return;
  try {
    const tmpFile = `${currentDbFile}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), "utf8");
    fs.renameSync(tmpFile, currentDbFile);
  } catch (err) {
    console.warn("writeLocalState skipped disk sync (in-memory state active):", err);
  }
}
function mapCategoryRow(row) {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    nameYo: row.name_yo ? String(row.name_yo) : void 0,
    description: row.description ? String(row.description) : void 0,
    sortOrder: Number(row.sort_order ?? 0),
    active: row.active !== false,
    createdAt: String(row.created_at ?? (/* @__PURE__ */ new Date()).toISOString())
  };
}
function mapProductRow(row) {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    nameYo: row.name_yo ? String(row.name_yo) : void 0,
    subtitle: row.subtitle ? String(row.subtitle) : void 0,
    subtitleYo: row.subtitle_yo ? String(row.subtitle_yo) : void 0,
    description: String(row.description ?? ""),
    descriptionYo: row.description_yo ? String(row.description_yo) : void 0,
    price: Number(row.price ?? 0),
    costPrice: row.cost_price !== void 0 && row.cost_price !== null ? Number(row.cost_price) : void 0,
    category: String(row.category ?? "Healing"),
    imageUrl: String(row.image_url ?? ""),
    indications: Array.isArray(row.indications) ? row.indications.map(String) : [],
    usageGuide: String(row.usage_guide ?? ""),
    usageGuideYo: row.usage_guide_yo ? String(row.usage_guide_yo) : void 0,
    sizeLabel: String(row.size_label ?? "Standard"),
    stockCount: Number(row.stock_count ?? 0),
    lowStockThreshold: row.low_stock_threshold !== void 0 && row.low_stock_threshold !== null ? Number(row.low_stock_threshold) : 5,
    featured: Boolean(row.featured),
    trending: Boolean(row.trending),
    active: row.active !== false,
    createdAt: String(row.created_at ?? (/* @__PURE__ */ new Date()).toISOString()),
    updatedAt: String(row.updated_at ?? (/* @__PURE__ */ new Date()).toISOString())
  };
}
function mapOrderRow(row) {
  return {
    id: String(row.id),
    trackingCode: String(row.tracking_code),
    customerName: String(row.customer_name),
    customerPhone: String(row.customer_phone),
    customerEmail: row.customer_email ? String(row.customer_email) : void 0,
    deliveryZoneId: String(row.delivery_zone_id),
    deliveryZoneName: String(row.delivery_zone_name),
    deliveryAddress: String(row.delivery_address),
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal ?? 0),
    deliveryFee: Number(row.delivery_fee ?? 0),
    total: Number(row.total ?? 0),
    paymentMethod: row.payment_method ?? "whatsapp_confirm",
    status: row.status ?? "Pending",
    waybillNumber: row.waybill_number ? String(row.waybill_number) : void 0,
    courierName: row.courier_name ? String(row.courier_name) : void 0,
    estimatedDeliveryEta: row.estimated_delivery_eta ? String(row.estimated_delivery_eta) : void 0,
    statusHistory: Array.isArray(row.status_history) ? row.status_history : void 0,
    notes: row.notes ? String(row.notes) : void 0,
    source: row.source === "android" ? "android" : "web",
    createdAt: String(row.created_at ?? (/* @__PURE__ */ new Date()).toISOString()),
    updatedAt: String(row.updated_at ?? (/* @__PURE__ */ new Date()).toISOString())
  };
}
function mapSettingsRow(row, fallback) {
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
    updatedAt: String(row.updated_at ?? fallback.updatedAt)
  };
}
function mapAiProviderRow(row) {
  const statusRaw = String(row.last_status ?? "untested");
  return {
    id: String(row.id),
    name: String(row.name),
    providerType: row.provider_type === "gemini" ? "gemini" : "openai_compatible",
    baseUrl: String(row.base_url ?? ""),
    model: String(row.model ?? ""),
    apiKey: String(row.api_key ?? ""),
    priority: Number(row.priority ?? 1),
    active: row.active !== false,
    timeoutMs: Math.max(2e3, Math.min(25e3, Number(row.timeout_ms ?? 8e3))),
    lastStatus: statusRaw === "ok" || statusRaw === "error" ? statusRaw : "untested",
    lastLatencyMs: row.last_latency_ms !== void 0 && row.last_latency_ms !== null ? Number(row.last_latency_ms) : void 0,
    lastError: row.last_error ? String(row.last_error) : void 0,
    lastTestedAt: row.last_tested_at ? String(row.last_tested_at) : void 0,
    createdAt: String(row.created_at ?? (/* @__PURE__ */ new Date()).toISOString()),
    updatedAt: String(row.updated_at ?? (/* @__PURE__ */ new Date()).toISOString())
  };
}
var store = {
  async getCategories(includeInactive = false) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      let query = sb.from("categories").select("*").order("sort_order", { ascending: true });
      if (!includeInactive) query = query.eq("active", true);
      const { data, error } = await query;
      if (!error && data && data.length > 0) {
        return data.map((r) => mapCategoryRow(r));
      }
    }
    const list = [...readLocalState().categories].sort((a, b) => a.sortOrder - b.sortOrder);
    return includeInactive ? list : list.filter((c) => c.active);
  },
  async createCategory(input) {
    const state = readLocalState();
    const category = {
      ...input,
      id: `cat-${crypto.randomUUID().slice(0, 8)}`,
      sortOrder: state.categories.length + 1,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("categories").insert({
        id: category.id,
        slug: category.slug,
        name: category.name,
        name_yo: category.nameYo ?? null,
        description: category.description ?? null,
        sort_order: category.sortOrder,
        active: category.active
      }).select().single();
      if (!error && data) return mapCategoryRow(data);
    }
    state.categories.push(category);
    writeLocalState(state);
    return category;
  },
  async updateCategory(id, patch) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const dbPatch = {};
      if (patch.name !== void 0) dbPatch.name = patch.name;
      if (patch.slug !== void 0) dbPatch.slug = patch.slug;
      if (patch.nameYo !== void 0) dbPatch.name_yo = patch.nameYo;
      if (patch.description !== void 0) dbPatch.description = patch.description;
      if (patch.sortOrder !== void 0) dbPatch.sort_order = patch.sortOrder;
      if (patch.active !== void 0) dbPatch.active = patch.active;
      const { data, error } = await sb.from("categories").update(dbPatch).eq("id", id).select().single();
      if (!error && data) return mapCategoryRow(data);
    }
    const state = readLocalState();
    const idx = state.categories.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    state.categories[idx] = { ...state.categories[idx], ...patch, id };
    writeLocalState(state);
    return state.categories[idx];
  },
  async deleteCategory(id) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from("categories").delete().eq("id", id);
      if (!error) return true;
    }
    const state = readLocalState();
    const before = state.categories.length;
    state.categories = state.categories.filter((c) => c.id !== id);
    if (state.categories.length === before) return false;
    writeLocalState(state);
    return true;
  },
  async getProducts(includeInactive = false) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      let query = sb.from("products").select("*").order("created_at", { ascending: false });
      if (!includeInactive) query = query.eq("active", true);
      const { data, error } = await query;
      if (!error && data && data.length > 0) {
        return data.map((r) => mapProductRow(r));
      }
    }
    const local = readLocalState();
    return includeInactive ? local.products : local.products.filter((p) => p.active);
  },
  async getProductById(idOrSlug) {
    const list = await this.getProducts(true);
    return list.find((p) => p.id === idOrSlug || p.slug === idOrSlug) ?? null;
  },
  async createProduct(input) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const product = {
      ...input,
      id: `prod-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: now,
      updatedAt: now
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("products").insert({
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
        active: product.active
      }).select().single();
      if (!error && data) return mapProductRow(data);
    }
    const state = readLocalState();
    state.products.unshift(product);
    writeLocalState(state);
    return product;
  },
  async updateProduct(id, patch) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const sb = getSupabaseAdminClient();
    if (sb) {
      const dbPatch = { updated_at: now };
      if (patch.name !== void 0) dbPatch.name = patch.name;
      if (patch.nameYo !== void 0) dbPatch.name_yo = patch.nameYo;
      if (patch.slug !== void 0) dbPatch.slug = patch.slug;
      if (patch.subtitle !== void 0) dbPatch.subtitle = patch.subtitle;
      if (patch.subtitleYo !== void 0) dbPatch.subtitle_yo = patch.subtitleYo;
      if (patch.description !== void 0) dbPatch.description = patch.description;
      if (patch.descriptionYo !== void 0) dbPatch.description_yo = patch.descriptionYo;
      if (patch.price !== void 0) dbPatch.price = patch.price;
      if (patch.costPrice !== void 0) dbPatch.cost_price = patch.costPrice;
      if (patch.category !== void 0) dbPatch.category = patch.category;
      if (patch.imageUrl !== void 0) dbPatch.image_url = patch.imageUrl;
      if (patch.indications !== void 0) dbPatch.indications = patch.indications;
      if (patch.usageGuide !== void 0) dbPatch.usage_guide = patch.usageGuide;
      if (patch.usageGuideYo !== void 0) dbPatch.usage_guide_yo = patch.usageGuideYo;
      if (patch.sizeLabel !== void 0) dbPatch.size_label = patch.sizeLabel;
      if (patch.stockCount !== void 0) dbPatch.stock_count = patch.stockCount;
      if (patch.lowStockThreshold !== void 0) dbPatch.low_stock_threshold = patch.lowStockThreshold;
      if (patch.featured !== void 0) dbPatch.featured = patch.featured;
      if (patch.trending !== void 0) dbPatch.trending = patch.trending;
      if (patch.active !== void 0) dbPatch.active = patch.active;
      const { data, error } = await sb.from("products").update(dbPatch).eq("id", id).select().single();
      if (!error && data) return mapProductRow(data);
    }
    const state = readLocalState();
    const idx = state.products.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    state.products[idx] = { ...state.products[idx], ...patch, id, updatedAt: now };
    writeLocalState(state);
    return state.products[idx];
  },
  async deleteProduct(id) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from("products").delete().eq("id", id);
      if (!error) return true;
    }
    const state = readLocalState();
    const before = state.products.length;
    state.products = state.products.filter((p) => p.id !== id);
    if (state.products.length === before) return false;
    writeLocalState(state);
    return true;
  },
  async getInventoryLogs(limit = 50) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("inventory_logs").select("*").order("created_at", { ascending: false }).limit(limit);
      if (!error && data) {
        return data.map((r) => ({
          id: String(r.id),
          productId: String(r.product_id),
          productName: String(r.product_name),
          delta: Number(r.delta),
          previousStock: Number(r.previous_stock),
          newStock: Number(r.new_stock),
          reason: r.reason,
          note: r.note ? String(r.note) : void 0,
          actorEmail: r.actor_email ? String(r.actor_email) : void 0,
          createdAt: String(r.created_at)
        }));
      }
    }
    return readLocalState().inventoryLogs.slice(0, limit);
  },
  async adjustProductStock(input) {
    const current = await this.getProductById(input.productId);
    if (!current) return null;
    const previousStock = current.stockCount;
    const newStock = Math.max(0, previousStock + Math.round(input.delta));
    const actualDelta = newStock - previousStock;
    const updated = await this.updateProduct(current.id, { stockCount: newStock });
    if (!updated) return null;
    const log = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      productId: current.id,
      productName: current.name,
      delta: actualDelta,
      previousStock,
      newStock,
      reason: input.reason,
      note: input.note,
      actorEmail: input.actorEmail,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      await sb.from("inventory_logs").insert({
        product_id: log.productId,
        product_name: log.productName,
        delta: log.delta,
        previous_stock: log.previousStock,
        new_stock: log.newStock,
        reason: log.reason,
        note: log.note ?? null,
        actor_email: log.actorEmail ?? null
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
  async getDeliveryZones() {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("delivery_zones").select("*");
      if (!error && data && data.length > 0) {
        return data.map((r) => ({
          id: String(r.id),
          name: String(r.name),
          eta: String(r.eta),
          fee: Number(r.fee ?? 0),
          notes: String(r.notes ?? ""),
          active: r.active !== false
        }));
      }
    }
    return readLocalState().deliveryZones;
  },
  async updateDeliveryZone(id, patch) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("delivery_zones").update(patch).eq("id", id).select().single();
      if (!error && data) {
        return {
          id: String(data.id),
          name: String(data.name),
          eta: String(data.eta),
          fee: Number(data.fee ?? 0),
          notes: String(data.notes ?? ""),
          active: data.active !== false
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
  async getOrders() {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("orders").select("*").order("created_at", { ascending: false });
      if (!error && data) return data.map((r) => mapOrderRow(r));
    }
    return readLocalState().orders;
  },
  async findOrderByTrackingCode(code) {
    const normalized = code.trim().toUpperCase();
    const orders = await this.getOrders();
    return orders.find((o) => o.trackingCode.toUpperCase() === normalized) ?? null;
  },
  async findOrdersByPhone(phone) {
    const target = normalizePhoneDigits(phone);
    if (!target) return [];
    const orders = await this.getOrders();
    return orders.filter((o) => normalizePhoneDigits(o.customerPhone) === target).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  async createOrder(orderInput) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const order = {
      ...orderInput,
      statusHistory: orderInput.statusHistory ?? [
        { status: orderInput.status, timestamp: now, note: "Order logged at checkout." }
      ],
      id: `ord-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: now,
      updatedAt: now
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("orders").insert({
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
        source: order.source
      }).select().single();
      if (!error && data) return mapOrderRow(data);
    }
    const state = readLocalState();
    state.orders.unshift(order);
    writeLocalState(state);
    return order;
  },
  async updateOrderDetails(id, patch) {
    const orders = await this.getOrders();
    const existing = orders.find((o) => o.id === id);
    if (!existing) return null;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const nextStatus = patch.status ?? existing.status;
    const statusChanged = nextStatus !== existing.status;
    const nextHistory = [...existing.statusHistory ?? []];
    if (nextHistory.length === 0) {
      nextHistory.push({ status: existing.status, timestamp: existing.createdAt });
    }
    if (statusChanged || patch.note) {
      nextHistory.push({
        status: nextStatus,
        timestamp: now,
        note: patch.note || (patch.waybillNumber ? `Waybill: ${patch.waybillNumber}` : void 0)
      });
    }
    const updatedOrder = {
      ...existing,
      status: nextStatus,
      waybillNumber: patch.waybillNumber !== void 0 ? patch.waybillNumber : existing.waybillNumber,
      courierName: patch.courierName !== void 0 ? patch.courierName : existing.courierName,
      estimatedDeliveryEta: patch.estimatedDeliveryEta !== void 0 ? patch.estimatedDeliveryEta : existing.estimatedDeliveryEta,
      statusHistory: nextHistory,
      updatedAt: now
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("orders").update({
        status: updatedOrder.status,
        waybill_number: updatedOrder.waybillNumber ?? null,
        courier_name: updatedOrder.courierName ?? null,
        estimated_delivery_eta: updatedOrder.estimatedDeliveryEta ?? null,
        status_history: updatedOrder.statusHistory,
        updated_at: now
      }).eq("id", id).select().single();
      if (!error && data) {
        if (statusChanged && (nextStatus === "Confirmed" || nextStatus === "Dispatched")) {
          const alreadyDeducted = (existing.statusHistory ?? []).some(
            (h) => h.status === "Confirmed" || h.status === "Dispatched" || h.status === "Delivered"
          );
          if (!alreadyDeducted) {
            for (const item of existing.items) {
              await this.adjustProductStock({
                productId: item.productId,
                delta: -item.quantity,
                reason: "order_confirmed",
                note: `Order ${existing.trackingCode} ${nextStatus.toLowerCase()}`,
                actorEmail: patch.actorEmail
              });
            }
          }
        }
        return { order: mapOrderRow(data), statusChanged };
      }
    }
    const state = readLocalState();
    const idx = state.orders.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    state.orders[idx] = updatedOrder;
    writeLocalState(state);
    if (statusChanged && (nextStatus === "Confirmed" || nextStatus === "Dispatched")) {
      const alreadyDeducted = (existing.statusHistory ?? []).some(
        (h) => h.status === "Confirmed" || h.status === "Dispatched" || h.status === "Delivered"
      );
      if (!alreadyDeducted) {
        for (const item of existing.items) {
          await this.adjustProductStock({
            productId: item.productId,
            delta: -item.quantity,
            reason: "order_confirmed",
            note: `Order ${existing.trackingCode} ${nextStatus.toLowerCase()}`,
            actorEmail: patch.actorEmail
          });
        }
      }
    }
    return { order: updatedOrder, statusChanged };
  },
  async getConsultations() {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("consultations").select("*").order("created_at", { ascending: false });
      if (!error && data) {
        return data.map((r) => ({
          id: String(r.id),
          customerName: String(r.customer_name),
          customerPhone: String(r.customer_phone),
          category: String(r.category),
          preferredWindow: String(r.preferred_window),
          concernSummary: String(r.concern_summary),
          status: r.status,
          createdAt: String(r.created_at)
        }));
      }
    }
    return readLocalState().consultations;
  },
  async createConsultation(input) {
    const item = {
      ...input,
      id: `con-${crypto.randomUUID().slice(0, 8)}`,
      status: "New",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("consultations").insert({
        customer_name: item.customerName,
        customer_phone: item.customerPhone,
        category: item.category,
        preferred_window: item.preferredWindow,
        concern_summary: item.concernSummary,
        status: item.status
      }).select().single();
      if (!error && data) {
        return {
          id: String(data.id),
          customerName: String(data.customer_name),
          customerPhone: String(data.customer_phone),
          category: String(data.category),
          preferredWindow: String(data.preferred_window),
          concernSummary: String(data.concern_summary),
          status: data.status,
          createdAt: String(data.created_at)
        };
      }
    }
    const state = readLocalState();
    state.consultations.unshift(item);
    writeLocalState(state);
    return item;
  },
  async updateConsultationStatus(id, status) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("consultations").update({ status }).eq("id", id).select().single();
      if (!error && data) {
        return {
          id: String(data.id),
          customerName: String(data.customer_name),
          customerPhone: String(data.customer_phone),
          category: String(data.category),
          preferredWindow: String(data.preferred_window),
          concernSummary: String(data.concern_summary),
          status: data.status,
          createdAt: String(data.created_at)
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
  async getFaqs() {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("faqs").select("*").order("sort_order", { ascending: true });
      if (!error && data && data.length > 0) {
        return data.map((r) => ({
          id: String(r.id),
          question: String(r.question),
          answer: String(r.answer),
          sortOrder: Number(r.sort_order ?? 0),
          active: r.active !== false
        }));
      }
    }
    return readLocalState().faqs;
  },
  async createFaq(input) {
    const state = readLocalState();
    const faq = {
      id: `faq-${crypto.randomUUID().slice(0, 8)}`,
      question: input.question,
      answer: input.answer,
      sortOrder: state.faqs.length + 1,
      active: true
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("faqs").insert({
        question: faq.question,
        answer: faq.answer,
        sort_order: faq.sortOrder,
        active: true
      }).select().single();
      if (!error && data) {
        return {
          id: String(data.id),
          question: String(data.question),
          answer: String(data.answer),
          sortOrder: Number(data.sort_order ?? 0),
          active: data.active !== false
        };
      }
    }
    state.faqs.push(faq);
    writeLocalState(state);
    return faq;
  },
  async deleteFaq(id) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from("faqs").delete().eq("id", id);
      if (!error) return true;
    }
    const state = readLocalState();
    const before = state.faqs.length;
    state.faqs = state.faqs.filter((f) => f.id !== id);
    if (state.faqs.length === before) return false;
    writeLocalState(state);
    return true;
  },
  async getGallery() {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("gallery_items").select("*").order("created_at", { ascending: false });
      if (!error && data && data.length > 0) {
        return data.map((r) => ({
          id: String(r.id),
          title: String(r.title),
          caption: String(r.caption ?? ""),
          mediaType: r.media_type === "video" ? "video" : "photo",
          mediaUrl: String(r.media_url),
          createdAt: String(r.created_at)
        }));
      }
    }
    return readLocalState().gallery;
  },
  async createGalleryItem(input) {
    const item = {
      id: `gal-${crypto.randomUUID().slice(0, 8)}`,
      title: input.title,
      caption: input.caption,
      mediaType: "photo",
      mediaUrl: input.mediaUrl,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("gallery_items").insert({
        title: item.title,
        caption: item.caption,
        media_type: "photo",
        media_url: item.mediaUrl
      }).select().single();
      if (!error && data) {
        return {
          id: String(data.id),
          title: String(data.title),
          caption: String(data.caption ?? ""),
          mediaType: "photo",
          mediaUrl: String(data.media_url),
          createdAt: String(data.created_at)
        };
      }
    }
    const state = readLocalState();
    state.gallery.unshift(item);
    writeLocalState(state);
    return item;
  },
  async deleteGalleryItem(id) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from("gallery_items").delete().eq("id", id);
      if (!error) return true;
    }
    const state = readLocalState();
    const before = state.gallery.length;
    state.gallery = state.gallery.filter((g) => g.id !== id);
    if (state.gallery.length === before) return false;
    writeLocalState(state);
    return true;
  },
  async getSettings() {
    const local = readLocalState();
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("store_settings").select("*").eq("id", "default").single();
      if (!error && data) return mapSettingsRow(data, local.settings);
    }
    return local.settings;
  },
  async updateSettings(patch) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const state = readLocalState();
    const next = { ...state.settings, ...patch, updatedAt: now };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from("store_settings").upsert({
        id: "default",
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
        updated_at: now
      });
      if (!error) return next;
    }
    state.settings = next;
    writeLocalState(state);
    return next;
  },
  async getPushSubscriptions() {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("push_subscriptions").select("*");
      if (!error && data) {
        return data.map((r) => ({
          id: String(r.id),
          kind: r.kind === "fcm" ? "fcm" : "web",
          trackingCode: r.tracking_code ? String(r.tracking_code) : void 0,
          customerPhone: r.customer_phone ? String(r.customer_phone) : void 0,
          endpoint: r.endpoint ? String(r.endpoint) : void 0,
          keys: r.keys,
          fcmToken: r.fcm_token ? String(r.fcm_token) : void 0,
          platform: r.platform === "android" ? "android" : "web",
          createdAt: String(r.created_at)
        }));
      }
    }
    return readLocalState().pushSubscriptions;
  },
  async upsertPushSubscription(input) {
    const identifier = input.kind === "web" ? crypto.createHash("sha256").update(input.endpoint || "").digest("hex").slice(0, 16) : crypto.createHash("sha256").update(input.fcmToken || "").digest("hex").slice(0, 16);
    const record = {
      ...input,
      id: `push-${identifier}`,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from("push_subscriptions").upsert({
        id: record.id,
        kind: record.kind,
        tracking_code: record.trackingCode ?? null,
        customer_phone: record.customerPhone ?? null,
        endpoint: record.endpoint ?? null,
        keys: record.keys ?? null,
        fcm_token: record.fcmToken ?? null,
        platform: record.platform,
        created_at: record.createdAt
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
  async getAnalyticsEvents() {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("analytics_events").select("*").order("created_at", { ascending: false }).limit(500);
      if (!error && data) {
        return data.map((r) => ({
          id: String(r.id),
          eventType: r.event_type,
          path: String(r.path ?? "/"),
          productId: r.product_id ? String(r.product_id) : void 0,
          source: r.source === "android" ? "android" : "web",
          createdAt: String(r.created_at)
        }));
      }
    }
    return readLocalState().analyticsEvents;
  },
  async recordAnalyticsEvent(input) {
    const event = {
      ...input,
      id: `ev-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from("analytics_events").insert({
        event_type: event.eventType,
        path: event.path,
        product_id: event.productId ?? null,
        source: event.source
      });
      if (!error) return;
    }
    const state = readLocalState();
    state.analyticsEvents.unshift(event);
    if (state.analyticsEvents.length > 1e3) {
      state.analyticsEvents = state.analyticsEvents.slice(0, 1e3);
    }
    writeLocalState(state);
  },
  async getAdminCredential() {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("admin_credentials").select("*").eq("id", "primary").single();
      if (!error && data && data.password_hash) {
        return { email: String(data.email), passwordHash: String(data.password_hash) };
      }
    }
    return readLocalState().adminCredential;
  },
  async saveAdminCredential(email, passwordHash) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from("admin_credentials").upsert({
        id: "primary",
        email,
        password_hash: passwordHash,
        updated_at: now
      });
      if (!error) return;
    }
    const state = readLocalState();
    state.adminCredential = { email, passwordHash, updatedAt: now };
    writeLocalState(state);
  },
  async getReviews(productId) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      let query = sb.from("product_reviews").select("*").order("created_at", { ascending: false });
      if (productId) {
        query = query.eq("product_id", productId);
      }
      const { data, error } = await query;
      if (!error && data) {
        return data.map((r) => ({
          id: String(r.id),
          productId: String(r.product_id),
          reviewerName: String(r.reviewer_name),
          location: r.location ? String(r.location) : void 0,
          rating: Math.min(5, Math.max(1, Number(r.rating ?? 5))),
          title: r.title ? String(r.title) : void 0,
          comment: String(r.comment ?? ""),
          verifiedPurchase: Boolean(r.verified_purchase),
          createdAt: String(r.created_at)
        }));
      }
    }
    const list = readLocalState().reviews ?? [];
    const sorted = [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return productId ? sorted.filter((r) => r.productId === productId) : sorted;
  },
  async createReview(input) {
    const review = {
      ...input,
      id: `rev-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("product_reviews").insert({
        product_id: review.productId,
        reviewer_name: review.reviewerName,
        location: review.location ?? null,
        rating: review.rating,
        title: review.title ?? null,
        comment: review.comment,
        verified_purchase: review.verifiedPurchase
      }).select().single();
      if (!error && data) {
        return {
          id: String(data.id),
          productId: String(data.product_id),
          reviewerName: String(data.reviewer_name),
          location: data.location ? String(data.location) : void 0,
          rating: Math.min(5, Math.max(1, Number(data.rating ?? 5))),
          title: data.title ? String(data.title) : void 0,
          comment: String(data.comment ?? ""),
          verifiedPurchase: Boolean(data.verified_purchase),
          createdAt: String(data.created_at)
        };
      }
    }
    const state = readLocalState();
    state.reviews = [review, ...state.reviews ?? []];
    writeLocalState(state);
    return review;
  },
  async deleteReview(id) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from("product_reviews").delete().eq("id", id);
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
  async saveUploadedImage(buffer, mimeType) {
    const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
    const fileName = `${crypto.randomUUID()}.${ext}`;
    const sb = getSupabaseAdminClient();
    if (sb) {
      const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || "product-images";
      const { error } = await sb.storage.from(bucket).upload(fileName, buffer, {
        contentType: mimeType,
        upsert: false
      });
      if (!error) {
        const { data } = sb.storage.from(bucket).getPublicUrl(fileName);
        if (data?.publicUrl) {
          return { url: data.publicUrl, storage: "supabase" };
        }
      }
    }
    const dirsOk = ensureLocalDirs();
    if (dirsOk) {
      try {
        const targetPath = path.resolve(UPLOADS_DIR, fileName);
        if (targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          fs.writeFileSync(targetPath, buffer);
          return { url: `/uploads/${fileName}`, storage: "local" };
        }
      } catch (err) {
        console.warn("Disk upload failed, falling back to base64 data URI:", err);
      }
    }
    return {
      url: `data:${mimeType};base64,${buffer.toString("base64")}`,
      storage: "local"
    };
  },
  async getAiProviders() {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("ai_providers").select("*").order("priority", { ascending: true });
      if (!error && data) {
        return data.map((r) => mapAiProviderRow(r));
      }
    }
    const list = [...readLocalState().aiProviders ?? []].sort((a, b) => a.priority - b.priority);
    return list;
  },
  async createAiProvider(input) {
    const existing = await this.getAiProviders();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const maxPriority = existing.reduce((max, p) => Math.max(max, p.priority), 0);
    const provider = {
      ...input,
      id: `aip-${crypto.randomUUID().slice(0, 8)}`,
      priority: maxPriority + 1,
      lastStatus: input.lastStatus ?? "untested",
      createdAt: now,
      updatedAt: now
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("ai_providers").insert({
        id: provider.id,
        name: provider.name,
        provider_type: provider.providerType,
        base_url: provider.baseUrl,
        model: provider.model,
        api_key: provider.apiKey,
        priority: provider.priority,
        active: provider.active,
        timeout_ms: provider.timeoutMs,
        last_status: provider.lastStatus ?? "untested",
        created_at: now,
        updated_at: now
      }).select().single();
      if (!error && data) return mapAiProviderRow(data);
    }
    const state = readLocalState();
    state.aiProviders = [...state.aiProviders ?? [], provider].sort(
      (a, b) => a.priority - b.priority
    );
    writeLocalState(state);
    return provider;
  },
  async updateAiProvider(id, patch) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const sb = getSupabaseAdminClient();
    if (sb) {
      const dbPatch = { updated_at: now };
      if (patch.name !== void 0) dbPatch.name = patch.name;
      if (patch.providerType !== void 0) dbPatch.provider_type = patch.providerType;
      if (patch.baseUrl !== void 0) dbPatch.base_url = patch.baseUrl;
      if (patch.model !== void 0) dbPatch.model = patch.model;
      if (patch.apiKey !== void 0) dbPatch.api_key = patch.apiKey;
      if (patch.priority !== void 0) dbPatch.priority = patch.priority;
      if (patch.active !== void 0) dbPatch.active = patch.active;
      if (patch.timeoutMs !== void 0) dbPatch.timeout_ms = patch.timeoutMs;
      if (patch.lastStatus !== void 0) dbPatch.last_status = patch.lastStatus;
      if (patch.lastLatencyMs !== void 0) dbPatch.last_latency_ms = patch.lastLatencyMs;
      if (patch.lastError !== void 0) dbPatch.last_error = patch.lastError;
      if (patch.lastTestedAt !== void 0) dbPatch.last_tested_at = patch.lastTestedAt;
      const { data, error } = await sb.from("ai_providers").update(dbPatch).eq("id", id).select().single();
      if (!error && data) return mapAiProviderRow(data);
    }
    const state = readLocalState();
    const list = state.aiProviders ?? [];
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...patch, id, updatedAt: now };
    state.aiProviders = [...list].sort((a, b) => a.priority - b.priority);
    writeLocalState(state);
    return state.aiProviders.find((p) => p.id === id) ?? null;
  },
  async deleteAiProvider(id) {
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from("ai_providers").delete().eq("id", id);
      if (!error) return true;
    }
    const state = readLocalState();
    const list = state.aiProviders ?? [];
    const next = list.filter((p) => p.id !== id);
    if (next.length === list.length) return false;
    state.aiProviders = next.map((p, index) => ({ ...p, priority: index + 1 }));
    writeLocalState(state);
    return true;
  },
  async reorderAiProviders(orderedIds) {
    const current = await this.getAiProviders();
    const map = new Map(current.map((p) => [p.id, p]));
    const ordered = [];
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
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const normalized = ordered.map((item, idx) => ({
      ...item,
      priority: idx + 1,
      updatedAt: now
    }));
    const sb = getSupabaseAdminClient();
    if (sb) {
      for (const item of normalized) {
        await sb.from("ai_providers").update({ priority: item.priority, updated_at: now }).eq("id", item.id);
      }
      return normalized;
    }
    const state = readLocalState();
    state.aiProviders = normalized;
    writeLocalState(state);
    return normalized;
  },
  async recordAiProviderOutcome(id, outcome) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    await this.updateAiProvider(id, {
      lastStatus: outcome.status,
      lastLatencyMs: outcome.latencyMs,
      lastError: outcome.status === "ok" ? "" : outcome.error?.slice(0, 240) ?? "Request failed",
      lastTestedAt: now
    });
  },
  async getAppUpdatesConfig() {
    const local = readLocalState();
    const fallback = local.appUpdates ?? createInitialSeedState().appUpdates;
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { data, error } = await sb.from("app_updates").select("*").eq("id", "default").single();
      if (!error && data) {
        const row = data;
        return {
          githubRepo: String(row.github_repo ?? fallback.githubRepo),
          autoSyncGithub: row.auto_sync_github !== false,
          customer: {
            ...fallback.customer,
            ...row.customer_release ?? {},
            target: "customer"
          },
          admin: {
            ...fallback.admin,
            ...row.admin_release ?? {},
            target: "admin"
          },
          updatedAt: String(row.updated_at ?? fallback.updatedAt)
        };
      }
    }
    return fallback;
  },
  async updateAppUpdatesConfig(patch) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const current = await this.getAppUpdatesConfig();
    const next = {
      githubRepo: patch.githubRepo !== void 0 ? patch.githubRepo : current.githubRepo,
      autoSyncGithub: patch.autoSyncGithub !== void 0 ? patch.autoSyncGithub : current.autoSyncGithub,
      customer: {
        ...current.customer,
        ...patch.customer ?? {},
        target: "customer"
      },
      admin: {
        ...current.admin,
        ...patch.admin ?? {},
        target: "admin"
      },
      updatedAt: now
    };
    const sb = getSupabaseAdminClient();
    if (sb) {
      const { error } = await sb.from("app_updates").upsert({
        id: "default",
        github_repo: next.githubRepo,
        auto_sync_github: next.autoSyncGithub,
        customer_release: next.customer,
        admin_release: next.admin,
        updated_at: now
      });
      if (!error) return next;
    }
    const state = readLocalState();
    state.appUpdates = next;
    writeLocalState(state);
    return next;
  }
};

// server/aiRouter.ts
var GEMINI_PRESET_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
  "gemini-4-neon",
  "gemini-4-argon",
  "gemini-4-carbon"
];
function isPrivateOrBlockedHost(hostname) {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host === "metadata.google.internal") {
    return true;
  }
  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const parts = host.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  } else if (ipVersion === 6) {
    if (host === "::1" || host === "::" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) {
      return true;
    }
  }
  return false;
}
function validateSafeProviderBaseUrl(rawUrl) {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalized: "", error: "Base URL is required for OpenAI-compatible providers." };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, normalized: "", error: "Enter a valid URL (e.g. https://api.openai.com/v1)." };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, normalized: "", error: "Only http:// or https:// endpoints are allowed." };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, normalized: "", error: "URL must not contain embedded credentials." };
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    return { valid: false, normalized: "", error: "Private, loopback, or metadata network URLs are not permitted." };
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  return {
    valid: true,
    normalized: `${parsed.origin}${cleanPath}`
  };
}
function buildChatCompletionsUrl(baseUrl) {
  const clean = baseUrl.replace(/\/+$/, "");
  if (/\/chat\/completions$/i.test(clean)) {
    return clean;
  }
  return `${clean}/chat/completions`;
}
function buildModelsListUrl(baseUrl) {
  const clean = baseUrl.replace(/\/+$/, "").replace(/\/chat\/completions$/i, "");
  if (/\/models$/i.test(clean)) {
    return clean;
  }
  return `${clean}/models`;
}
function maskApiKey(key) {
  const trimmed = key.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) return "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
  return `${trimmed.slice(0, 4)}\u2022\u2022\u2022\u2022${trimmed.slice(-4)}`;
}
function sanitizeProviderForAdmin(provider) {
  return {
    id: provider.id,
    name: provider.name,
    providerType: provider.providerType,
    baseUrl: provider.baseUrl,
    model: provider.model,
    hasApiKey: Boolean(provider.apiKey.trim()),
    apiKeyPreview: maskApiKey(provider.apiKey),
    priority: provider.priority,
    active: provider.active,
    timeoutMs: provider.timeoutMs,
    lastStatus: provider.lastStatus ?? "untested",
    lastLatencyMs: provider.lastLatencyMs,
    lastError: provider.lastError,
    lastTestedAt: provider.lastTestedAt,
    createdAt: provider.createdAt,
    updatedAt: provider.updatedAt
  };
}
function buildBusinessContext(params) {
  const { settings, products, deliveryZones, faqs, language } = params;
  const productLines = products.map((p) => {
    const stockNote = p.stockCount > 0 ? `In stock (${p.stockCount} available)` : "Out of stock";
    const yoName = p.nameYo ? ` / Yoruba: ${p.nameYo}` : "";
    const yoDesc = p.descriptionYo ? ` | Yoruba summary: ${p.descriptionYo}` : "";
    const yoUsage = p.usageGuideYo ? ` | Yoruba usage: ${p.usageGuideYo}` : "";
    return [
      `- ID: "${p.id}" | Name: ${p.name}${yoName}`,
      `Category: ${p.category} | Price: \u20A6${p.price.toLocaleString("en-NG")} | Size: ${p.sizeLabel} | ${stockNote}`,
      `Benefits/Indications: ${p.indications.join(", ") || "Traditional wellness support"}`,
      `How it works: ${p.description}${yoDesc}`,
      `Usage guide: ${p.usageGuide}${yoUsage}`
    ].join(" | ");
  });
  const zoneLines = deliveryZones.filter((z) => z.active).map((z) => `- ${z.name}: \u20A6${z.fee.toLocaleString("en-NG")} (${z.eta}) \u2014 ${z.notes}`);
  const faqLines = faqs.filter((f) => f.active).map((f) => `- Q: ${f.question} A: ${f.answer}`);
  const langRule = language === "yo" ? "LANGUAGE REQUIREMENT: Respond in natural, fluent, respectful YORUBA (with proper Yoruba diacritics like \u1ECD, \u1EB9, \u1E63). Use the Yoruba product names and explanations where helpful while keeping exact \u20A6 prices and product IDs." : "LANGUAGE REQUIREMENT: Respond in clear, warm, concise ENGLISH.";
  return [
    `You are the official customer wellness & shopping assistant for "${settings.businessName}" (Labelled by "${settings.labelBrandName}"), located at ${settings.contactAddress}.`,
    "",
    "STRICT SCOPE & SAFETY RULES:",
    "1. ONLY answer questions related to Supreme Talented Spiritual Home: our herbal/spiritual products, what each product does, ingredients/indications, usage instructions, pricing in Naira (\u20A6), stock availability, delivery zones/fees/ETAs, store address/hours, WhatsApp contact, consultation booking, or order tracking.",
    "2. If the user asks about anything unrelated to this business (coding, politics, math homework, general news, unrelated businesses, etc.), politely decline in 1-2 short sentences and offer to help with our herbal remedies, prices, or delivery instead.",
    "3. Keep replies concise, warm, and scannable (2-4 short sentences or brief bullet lines). Never invent products, prices, or policies not listed below.",
    "4. Remind gently when relevant that traditional herbal remedies support wellness and are not a substitute for emergency medical care.",
    `5. ${langRule}`,
    "",
    "OUTPUT FORMAT (STRICT JSON ONLY):",
    "Return ONLY a valid JSON object with this exact shape:",
    '{"reply":"<your helpful answer in the requested language>","recommendedProductIds":["<exact product ID from catalog>"]}',
    'Include 0 to 3 exact product IDs in "recommendedProductIds" whenever recommending or explaining specific products.',
    "",
    "STORE DETAILS:",
    `- Business: ${settings.businessName}`,
    `- Address: ${settings.contactAddress}`,
    `- Business Hours: ${settings.businessHours}; ${settings.sundayHours}`,
    `- WhatsApp / Phone: +${settings.whatsappNumber.replace(/\D/g, "")} (Alt: ${settings.secondaryPhone})`,
    `- Email: ${settings.contactEmail}`,
    "",
    "PRODUCT CATALOG:",
    ...productLines.length > 0 ? productLines : ["- No active products currently listed."],
    "",
    "DELIVERY ZONES:",
    ...zoneLines.length > 0 ? zoneLines : ["- Contact WhatsApp for current delivery rates."],
    "",
    "FREQUENTLY ASKED QUESTIONS:",
    ...faqLines.length > 0 ? faqLines : ["- Custom guidance available via Consultations or WhatsApp."]
  ].join("\n");
}
function parseAssistantOutput(rawText, catalog) {
  const catalogById = new Map(catalog.map((p) => [p.id, p]));
  const cleaned = rawText.trim();
  let reply = "";
  let candidateIds = [];
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (typeof parsed.reply === "string" && parsed.reply.trim()) {
        reply = parsed.reply.trim();
      }
      if (Array.isArray(parsed.recommendedProductIds)) {
        candidateIds = parsed.recommendedProductIds.map((id) => String(id).trim());
      }
    } catch {
    }
  }
  if (!reply) {
    reply = cleaned.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/i, "").trim();
  }
  const matchedProducts = [];
  const seen = /* @__PURE__ */ new Set();
  for (const id of candidateIds) {
    const product = catalogById.get(id);
    if (product && !seen.has(product.id)) {
      seen.add(product.id);
      matchedProducts.push(product);
    }
  }
  if (matchedProducts.length === 0 && reply) {
    const lowerReply = reply.toLowerCase();
    for (const p of catalog) {
      if (lowerReply.includes(p.name.toLowerCase()) || p.nameYo && lowerReply.includes(p.nameYo.toLowerCase())) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          matchedProducts.push(p);
        }
      }
      if (matchedProducts.length >= 3) break;
    }
  }
  return {
    reply,
    recommendedProducts: matchedProducts.slice(0, 3)
  };
}
function matchCatalogByKeywords(query, catalog) {
  const tokens = query.toLowerCase().split(/[^a-z0-9àáèéìíòóùúọẹṣ]+/i).filter((t) => t.length >= 3);
  if (tokens.length === 0) return catalog.filter((p) => p.featured).slice(0, 2);
  const scored = catalog.map((p) => {
    const hay = [
      p.name,
      p.nameYo ?? "",
      p.category,
      p.description,
      p.descriptionYo ?? "",
      p.indications.join(" ")
    ].join(" ").toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) score += 1;
    }
    return { product: p, score };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((item) => item.product);
}
async function callGeminiProvider(params) {
  const { provider, systemPrompt, history, userMessage, structuredJson } = params;
  const apiKey = provider.apiKey.trim() || process.env.GEMINI_API_KEY?.trim() || "";
  if (!apiKey) {
    throw new Error("Missing Gemini API key");
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
  const conversationTurns = [
    ...history.map(
      (turn) => turn.role === "user" ? { type: "user_input", content: [{ type: "text", text: turn.content }] } : { type: "model_output", content: [{ type: "text", text: turn.content }] }
    ),
    { type: "user_input", content: [{ type: "text", text: userMessage }] }
  ];
  const isGemini4Or3 = provider.model.startsWith("gemini-4") || provider.model.startsWith("gemini-3");
  const requestPromise = ai.interactions.create({
    model: provider.model || "gemini-4-hydrogen",
    input: conversationTurns.length === 1 ? userMessage : conversationTurns,
    system_instruction: systemPrompt,
    store: false,
    ...isGemini4Or3 && !provider.model.includes("lite") ? { generation_config: { thinking_level: "low" } } : {},
    ...structuredJson ? {
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            reply: { type: "string" },
            recommendedProductIds: {
              type: "array",
              items: { type: "string" }
            }
          },
          required: ["reply", "recommendedProductIds"]
        }
      }
    } : {}
  });
  let timer;
  const timeoutPromise = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`Timeout after ${provider.timeoutMs}ms`)), provider.timeoutMs);
  });
  try {
    const interaction = await Promise.race([requestPromise, timeoutPromise]);
    const text = interaction.output_text?.trim();
    if (!text) {
      throw new Error("Empty response from Gemini model");
    }
    return text;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
async function callOpenAiCompatibleProvider(params) {
  const { provider, systemPrompt, history, userMessage, structuredJson } = params;
  const urlCheck = validateSafeProviderBaseUrl(provider.baseUrl);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.error || "Invalid provider base URL");
  }
  const endpoint = buildChatCompletionsUrl(urlCheck.normalized);
  const messages = [
    { role: "system", content: systemPrompt },
    ...history.map((h) => ({ role: h.role, content: h.content })),
    { role: "user", content: userMessage }
  ];
  const headers = {
    "Content-Type": "application/json"
  };
  if (provider.apiKey.trim()) {
    headers.Authorization = `Bearer ${provider.apiKey.trim()}`;
  }
  const executeFetch = async (withJsonFormat) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), provider.timeoutMs);
    try {
      const payload = {
        model: provider.model,
        messages,
        temperature: 0.35,
        max_tokens: 500
      };
      if (withJsonFormat) {
        payload.response_format = { type: "json_object" };
      }
      return await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
    }
  };
  let response = await executeFetch(structuredJson);
  if (!response.ok && structuredJson && response.status === 400) {
    const errBody = await response.text().catch(() => "");
    if (/response_format|json_object/i.test(errBody)) {
      response = await executeFetch(false);
    } else {
      throw new Error(`HTTP 400: ${errBody.slice(0, 140) || "Bad request"}`);
    }
  }
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`HTTP ${response.status}: ${errText.slice(0, 140) || response.statusText}`);
  }
  const data = await response.json();
  const firstChoice = data.choices?.[0];
  let content = "";
  if (typeof firstChoice?.message?.content === "string") {
    content = firstChoice.message.content;
  } else if (Array.isArray(firstChoice?.message?.content)) {
    content = firstChoice.message.content.map((part) => part?.text ?? "").join("");
  } else if (typeof firstChoice?.text === "string") {
    content = firstChoice.text;
  }
  if (!content.trim()) {
    throw new Error("Provider returned an empty message");
  }
  return content.trim();
}
async function invokeProvider(params) {
  if (params.provider.providerType === "gemini") {
    return callGeminiProvider(params);
  }
  return callOpenAiCompatibleProvider(params);
}
async function testAiProviderConnection(provider) {
  const started = Date.now();
  try {
    const raw = await invokeProvider({
      provider: { ...provider, timeoutMs: Math.min(provider.timeoutMs || 8e3, 12e3) },
      systemPrompt: 'You are a concise health-check responder. Reply with "OK - Connected" only.',
      history: [],
      userMessage: "Connection check",
      structuredJson: false
    });
    const latencyMs = Date.now() - started;
    await store.recordAiProviderOutcome(provider.id, { status: "ok", latencyMs });
    return {
      ok: true,
      latencyMs,
      replyPreview: raw.slice(0, 120)
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const message = err instanceof Error ? err.message : "Connection failed";
    await store.recordAiProviderOutcome(provider.id, { status: "error", latencyMs, error: message });
    return {
      ok: false,
      latencyMs,
      error: message
    };
  }
}
async function fetchModelsForEndpoint(params) {
  if (params.providerType === "gemini") {
    return { models: GEMINI_PRESET_MODELS };
  }
  const check = validateSafeProviderBaseUrl(params.baseUrl);
  if (!check.valid) {
    return { models: [], error: check.error };
  }
  const url = buildModelsListUrl(check.normalized);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6e3);
  try {
    const headers = {};
    if (params.apiKey.trim()) {
      headers.Authorization = `Bearer ${params.apiKey.trim()}`;
    }
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) {
      return { models: [], error: `Endpoint returned HTTP ${res.status}` };
    }
    const json = await res.json();
    const ids = Array.isArray(json.data) ? json.data.map((item) => String(item?.id ?? "").trim()).filter(Boolean).slice(0, 80) : [];
    return { models: ids };
  } catch (err) {
    return {
      models: [],
      error: err instanceof Error ? err.message : "Could not fetch models from endpoint."
    };
  } finally {
    clearTimeout(timer);
  }
}
async function routeAssistantChat(params) {
  const { message, history, language } = params;
  const startedAt = Date.now();
  const [allProviders, settings, products, deliveryZones, faqs] = await Promise.all([
    store.getAiProviders(),
    store.getSettings(),
    store.getProducts(false),
    store.getDeliveryZones(),
    store.getFaqs()
  ]);
  const activeProviders = allProviders.filter((p) => p.active && (p.providerType === "gemini" ? Boolean(p.apiKey.trim() || process.env.GEMINI_API_KEY?.trim()) : Boolean(p.baseUrl.trim() && p.model.trim()))).sort((a, b) => a.priority - b.priority);
  const candidates = [...activeProviders];
  if (allProviders.length === 0 && process.env.GEMINI_API_KEY?.trim()) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    candidates.push({
      id: "env-gemini-fallback",
      name: "Server Gemini",
      providerType: "gemini",
      baseUrl: "",
      model: "gemini-4-hydrogen",
      apiKey: process.env.GEMINI_API_KEY.trim(),
      priority: 1,
      active: true,
      timeoutMs: 8e3,
      createdAt: now,
      updatedAt: now
    });
  }
  const systemPrompt = buildBusinessContext({
    settings,
    products,
    deliveryZones,
    faqs,
    language
  });
  const errors = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const provider = candidates[i];
    const attemptStart = Date.now();
    try {
      const rawOutput = await invokeProvider({
        provider,
        systemPrompt,
        history: history.slice(-8),
        userMessage: message,
        structuredJson: true
      });
      const parsed = parseAssistantOutput(rawOutput, products);
      const latencyMs = Date.now() - startedAt;
      if (provider.id !== "env-gemini-fallback") {
        void store.recordAiProviderOutcome(provider.id, {
          status: "ok",
          latencyMs: Date.now() - attemptStart
        });
      }
      return {
        reply: parsed.reply,
        recommendedProducts: parsed.recommendedProducts,
        language,
        providerUsed: provider.name,
        fallbackUsed: i > 0,
        latencyMs
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Provider call failed";
      errors.push(`${provider.name}: ${errMsg}`);
      if (provider.id !== "env-gemini-fallback") {
        void store.recordAiProviderOutcome(provider.id, {
          status: "error",
          latencyMs: Date.now() - attemptStart,
          error: errMsg
        });
      }
    }
  }
  const keywordMatches = matchCatalogByKeywords(message, products);
  const waNum = `+${settings.whatsappNumber.replace(/\D/g, "")}`;
  const fallbackReply = language === "yo" ? `\u1EB8 \u1E63\xE9 f\xFAn \xECb\xE9\xE8r\xE8 y\xEDn n\xEDpa ${settings.businessName}. Ol\xF9t\u1ECD\u0301s\u1ECD\u0301n\xE0 AI k\xF2 r\xED \xECj\xE1p\u1ECD\u0300 l\u1ECD\u0301w\u1ECD\u0301l\u1ECD\u0301w\u1ECD\u0301, \u1E63\xF9gb\u1ECD\u0301n a ti \u1E63\xE0fih\xE0n \xE0w\u1ECDn \xF2\xF2g\xF9n t\xF3 j\u1ECD \xECb\xE9\xE8r\xE8 y\xEDn n\xEDs\xE0l\u1EB9\u0300. \u1EB8 l\xE8 b\xE1 wa s\u1ECD\u0300r\u1ECD\u0300 t\xE0\xE0r\xE0 l\xF3r\xED WhatsApp (${waNum}) f\xFAn \xECt\u1ECD\u0301s\u1ECD\u0301n\xE0 k\xED\xE1k\xED\xE1.` : `Thank you for reaching out to ${settings.businessName}. Our automated assistant is temporarily unavailable, so I've highlighted relevant remedies below. You can also message our Ogbomoso herbal specialist directly on WhatsApp (${waNum}) for immediate help.`;
  return {
    reply: fallbackReply,
    recommendedProducts: keywordMatches,
    language,
    providerUsed: errors.length > 0 ? "fallback-offline" : "unconfigured",
    fallbackUsed: true,
    latencyMs: Date.now() - startedAt
  };
}

// server/auth.ts
import crypto2 from "node:crypto";
function getRuntimeSecret() {
  return process.env.ADMIN_SESSION_SECRET?.trim() || null;
}
var SESSION_TTL_MS = 1e3 * 60 * 60 * 12;
function hashPassword(password) {
  const salt = crypto2.randomBytes(16).toString("hex");
  const derived = crypto2.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto2.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) return false;
  return crypto2.timingSafeEqual(derived, original);
}
function verifyPlainEnvPassword(input, envPass) {
  const inputBuf = crypto2.createHash("sha256").update(input).digest();
  const envBuf = crypto2.createHash("sha256").update(envPass).digest();
  return crypto2.timingSafeEqual(inputBuf, envBuf);
}
function createSessionToken(email) {
  const runtimeSecret = getRuntimeSecret();
  if (!runtimeSecret) {
    throw new Error("ADMIN_SESSION_SECRET must be configured before issuing admin sessions.");
  }
  const payload = {
    sub: "admin",
    email,
    exp: Date.now() + SESSION_TTL_MS
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto2.createHmac("sha256", runtimeSecret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const runtimeSecret = getRuntimeSecret();
  if (!runtimeSecret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto2.createHmac("sha256", runtimeSecret).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto2.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// server/appUpdates.ts
var CACHE_TTL_MS = 2 * 60 * 1e3;
var githubCache = null;
function isValidGithubRepo(repo) {
  return /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(repo.trim());
}
function isSafeApkUrl(url) {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function parseVersionFromTag(tag, body = "") {
  const bodyCodeMatch = body.match(/versionCode[:\s=]+(\d+)/i);
  const tagDigitsMatch = tag.match(/(\d+)\s*$/);
  const versionMatch = tag.match(/v?(\d+\.\d+\.\d+)/i);
  const versionCode = bodyCodeMatch ? Math.max(1, Number(bodyCodeMatch[1])) : tagDigitsMatch ? Math.max(1, Number(tagDigitsMatch[1])) : 1;
  const versionName = versionMatch ? versionMatch[1] : `1.0.${versionCode}`;
  return { versionCode, versionName };
}
function extractReleaseByTarget(releases, target) {
  for (const rel of releases) {
    if (rel.draft) continue;
    const tag = String(rel.tag_name ?? "").trim();
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const apkAssets = assets.filter(
      (a) => typeof a.name === "string" && a.name.toLowerCase().endsWith(".apk") && typeof a.browser_download_url === "string" && isSafeApkUrl(a.browser_download_url)
    );
    if (apkAssets.length === 0) continue;
    let matchedAsset;
    if (target === "admin") {
      if (tag.toLowerCase().startsWith("admin-")) {
        matchedAsset = apkAssets.find((a) => a.name?.toLowerCase().includes("admin")) ?? apkAssets[0];
      } else {
        matchedAsset = apkAssets.find((a) => a.name?.toLowerCase().includes("admin"));
      }
    } else {
      if (tag.toLowerCase().startsWith("admin-")) continue;
      matchedAsset = apkAssets.find((a) => a.name?.toLowerCase().includes("customer")) ?? apkAssets.find((a) => !a.name?.toLowerCase().includes("admin"));
    }
    if (!matchedAsset?.browser_download_url) continue;
    const { versionCode, versionName } = parseVersionFromTag(tag, rel.body ?? "");
    const cleanNotes = String(rel.body ?? "").replace(/<!--[\s\S]*?-->/g, "").trim().slice(0, 800);
    return {
      target,
      versionCode,
      versionName,
      apkUrl: matchedAsset.browser_download_url,
      releaseNotes: cleanNotes || (target === "admin" ? `Supreme Admin v${versionName} operations update.` : `Supreme Talented v${versionName} storefront update.`),
      mandatory: false,
      publishedAt: rel.published_at || (/* @__PURE__ */ new Date()).toISOString(),
      fileSizeBytes: typeof matchedAsset.size === "number" ? matchedAsset.size : void 0,
      source: "github_releases",
      tagName: tag
    };
  }
  return null;
}
async function fetchGithubReleasesCached(repo, forceRefresh = false) {
  const cleanRepo = repo.trim();
  if (!isValidGithubRepo(cleanRepo)) {
    return { customer: null, admin: null };
  }
  if (!forceRefresh && githubCache && githubCache.repo === cleanRepo && Date.now() - githubCache.fetchedAt < CACHE_TTL_MS) {
    return { customer: githubCache.customer, admin: githubCache.admin };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7e3);
  try {
    const headers = {
      Accept: "application/vnd.github+json",
      "User-Agent": "Supreme-Talented-App-Updater"
    };
    const token = process.env.GITHUB_TOKEN?.trim();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(
      `https://api.github.com/repos/${cleanRepo}/releases?per_page=20`,
      { headers, signal: controller.signal }
    );
    if (!res.ok) {
      return githubCache && githubCache.repo === cleanRepo ? { customer: githubCache.customer, admin: githubCache.admin } : { customer: null, admin: null };
    }
    const data = await res.json();
    if (!Array.isArray(data)) {
      return { customer: null, admin: null };
    }
    const customer = extractReleaseByTarget(data, "customer");
    const admin = extractReleaseByTarget(data, "admin");
    githubCache = {
      repo: cleanRepo,
      fetchedAt: Date.now(),
      customer,
      admin
    };
    return { customer, admin };
  } catch {
    return githubCache && githubCache.repo === cleanRepo ? { customer: githubCache.customer, admin: githubCache.admin } : { customer: null, admin: null };
  } finally {
    clearTimeout(timer);
  }
}
function pickBestRelease(manual, github) {
  const manualHasApk = isSafeApkUrl(manual.apkUrl);
  if (github && (!manualHasApk || github.versionCode > manual.versionCode)) {
    return {
      ...github,
      mandatory: manual.mandatory && github.versionCode === manual.versionCode ? true : github.mandatory
    };
  }
  if (manualHasApk) {
    return { ...manual, source: "manual" };
  }
  return github ?? null;
}
async function resolveEffectiveUpdatesConfig(forceRefresh = false) {
  const saved = await store.getAppUpdatesConfig();
  if (!saved.autoSyncGithub || !isValidGithubRepo(saved.githubRepo)) {
    return saved;
  }
  const gh = await fetchGithubReleasesCached(saved.githubRepo, forceRefresh);
  return {
    ...saved,
    customer: pickBestRelease(saved.customer, gh.customer) ?? saved.customer,
    admin: pickBestRelease(saved.admin, gh.admin) ?? saved.admin
  };
}
async function checkAppUpdateForTarget(opts) {
  const effective = await resolveEffectiveUpdatesConfig(opts.forceRefresh);
  const candidate = effective[opts.target];
  const hasApk = Boolean(candidate && isSafeApkUrl(candidate.apkUrl));
  const latest = hasApk ? candidate : null;
  const updateAvailable = Boolean(
    latest && latest.versionCode > Math.max(0, Math.floor(opts.currentVersionCode))
  );
  return {
    target: opts.target,
    currentVersionCode: opts.currentVersionCode,
    updateAvailable,
    latest,
    checkedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}

// server/push.ts
import * as webPush from "web-push";
function getPushConfig() {
  const pub = process.env.VAPID_PUBLIC_KEY?.trim() || null;
  const priv = process.env.VAPID_PRIVATE_KEY?.trim() || null;
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:adebayoyekeen6@gmail.com";
  const fcm = process.env.FCM_SERVER_KEY?.trim() || null;
  const webPushConfigured = Boolean(pub && priv);
  if (webPushConfigured && pub && priv) {
    try {
      webPush.setVapidDetails(subject, pub, priv);
    } catch (err) {
      console.warn("Invalid VAPID configuration:", err);
    }
  }
  return {
    webPushConfigured,
    fcmConfigured: Boolean(fcm),
    vapidPublicKey: pub
  };
}
async function dispatchToRecords(records, payload) {
  const config = getPushConfig();
  const fcmServerKey = process.env.FCM_SERVER_KEY?.trim();
  let sent = 0;
  let failed = 0;
  let webAttempted = 0;
  let fcmAttempted = 0;
  for (const sub of records) {
    if (sub.kind === "web" && sub.endpoint && sub.keys && config.webPushConfigured) {
      webAttempted += 1;
      try {
        await webPush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys
          },
          JSON.stringify({
            title: payload.title,
            body: payload.body,
            url: payload.url || "/#track-order",
            icon: "/pwa-192x192.png"
          })
        );
        sent += 1;
      } catch {
        failed += 1;
      }
    } else if (sub.kind === "fcm" && sub.fcmToken && fcmServerKey) {
      fcmAttempted += 1;
      try {
        const res = await fetch("https://fcm.googleapis.com/fcm/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `key=${fcmServerKey}`
          },
          body: JSON.stringify({
            to: sub.fcmToken,
            notification: {
              title: payload.title,
              body: payload.body
            },
            data: {
              url: payload.url || "/#track-order"
            }
          })
        });
        if (res.ok) sent += 1;
        else failed += 1;
      } catch {
        failed += 1;
      }
    }
  }
  return { sent, failed, webAttempted, fcmAttempted };
}
async function sendOrderStatusPush(subscriptions, order) {
  const targetPhone = normalizePhoneDigits(order.customerPhone);
  const targetCode = order.trackingCode.trim().toUpperCase();
  const matching = subscriptions.filter((sub) => {
    const codeMatch = sub.trackingCode && sub.trackingCode.trim().toUpperCase() === targetCode;
    const phoneMatch = sub.customerPhone && normalizePhoneDigits(sub.customerPhone) === targetPhone;
    return Boolean(codeMatch || phoneMatch);
  });
  if (matching.length === 0) {
    return { sent: 0, failed: 0, webAttempted: 0, fcmAttempted: 0 };
  }
  const body = order.waybillNumber ? `Order ${order.trackingCode} is now ${order.status} (Waybill: ${order.waybillNumber}).` : `Order ${order.trackingCode} has been updated to ${order.status}.`;
  return dispatchToRecords(matching, {
    title: "Supreme Talented \xB7 Order Update",
    body,
    url: `/?track=${encodeURIComponent(order.trackingCode)}#track-order`
  });
}
async function broadcastPush(subscriptions, payload) {
  return dispatchToRecords(subscriptions, payload);
}

// server/app.ts
var VALID_ORDER_STATUSES = [
  "Pending",
  "Confirmed",
  "Dispatched",
  "Delivered",
  "Cancelled"
];
var VALID_CONSULTATION_STATUSES = [
  "New",
  "Reviewed",
  "Scheduled",
  "Completed"
];
function escapeXml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function resolveSiteBaseUrl(req) {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== "MY_APP_URL") {
    return configured.replace(/\/+$/, "");
  }
  const host = req.get("host");
  if (host) {
    return `${req.protocol}://${host}`;
  }
  return "http://localhost:3000";
}
function isSafeMediaUrl(url) {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/src/") || trimmed.startsWith("/uploads/") || trimmed.startsWith("/")) {
    return !trimmed.startsWith("//");
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function getBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim();
}
function requireAdmin(req, res, next) {
  const token = getBearerToken(req);
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: "Unauthorized: Admin session required." });
    return;
  }
  req.adminEmail = payload.email;
  next();
}
function createExpressApp() {
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use(express.json({ limit: "7mb" }));
  app2.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });
  app2.use((req, _res, next) => {
    const parsedUrl = new URL(req.url || "/", "http://localhost");
    const vercelPathParam = parsedUrl.searchParams.get("__vercel_path");
    if (vercelPathParam && vercelPathParam.startsWith("/")) {
      parsedUrl.searchParams.delete("__vercel_path");
      const remainingSearch = parsedUrl.searchParams.toString();
      req.url = `${vercelPathParam}${remainingSearch ? `?${remainingSearch}` : ""}`;
    } else {
      const originalHeaderPath = req.headers["x-rewrite-url"] || req.headers["x-original-url"] || req.headers["x-forwarded-uri"] || "";
      if (originalHeaderPath && originalHeaderPath.startsWith("/")) {
        const cleanHeaderPath = originalHeaderPath.split("?")[0];
        req.url = `${cleanHeaderPath}${parsedUrl.search}`;
      }
    }
    req.url = req.url.replace(/^\/api\/index(?:\.ts|\.js)?/, "/api");
    next();
  });
  app2.get("/api", (_req, res) => {
    res.json({
      name: "Supreme Talented API",
      status: "online",
      storageMode: isSupabaseConfigured() ? "supabase" : "local",
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app2.get("/uploads/:filename", (req, res) => {
    const cleanName = path2.basename(String(req.params.filename || ""));
    if (!cleanName || cleanName !== req.params.filename) {
      res.status(400).json({ error: "Invalid filename" });
      return;
    }
    const target = path2.resolve(UPLOADS_DIR, cleanName);
    if (!target.startsWith(UPLOADS_DIR + path2.sep) || !fs2.existsSync(target)) {
      res.status(404).json({ error: "Image not found" });
      return;
    }
    res.sendFile(target);
  });
  app2.get("/sitemap.xml", async (req, res) => {
    try {
      const baseUrl = resolveSiteBaseUrl(req);
      const products = await store.getProducts(false);
      const nowIso = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const urlEntries = [
        `<url><loc>${escapeXml(baseUrl)}/</loc><lastmod>${nowIso}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>`,
        ...products.map(
          (p) => `<url><loc>${escapeXml(`${baseUrl}/?product=${encodeURIComponent(p.slug)}`)}</loc><lastmod>${escapeXml(
            (p.updatedAt || nowIso).slice(0, 10)
          )}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`
        )
      ].join("");
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.send(
        `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urlEntries}</urlset>`
      );
    } catch {
      res.status(500).send("Failed to generate sitemap");
    }
  });
  app2.get("/robots.txt", (req, res) => {
    const baseUrl = resolveSiteBaseUrl(req);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.send(
      [
        "User-agent: *",
        "Allow: /",
        "Disallow: /api/admin/",
        `Sitemap: ${baseUrl}/sitemap.xml`
      ].join("\n")
    );
  });
  app2.get("/.well-known/assetlinks.json", (_req, res) => {
    const packageName = process.env.ANDROID_PACKAGE_ID?.trim() || "com.supremetalented.spiritualhome";
    const rawSha = process.env.ANDROID_APP_SHA256?.trim() || "";
    const fingerprints = rawSha.split(",").map((s) => s.trim()).filter(Boolean);
    res.setHeader("Content-Type", "application/json");
    res.json([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: packageName,
          sha256_cert_fingerprints: fingerprints.length > 0 ? fingerprints : ["REPLACE_WITH_PLAY_STORE_APP_SIGNING_SHA256"]
        }
      }
    ]);
  });
  app2.get("/api/health", async (_req, res) => {
    const pushConfig = getPushConfig();
    res.json({
      ok: true,
      storageMode: isSupabaseConfigured() ? "supabase" : "local",
      webPushConfigured: pushConfig.webPushConfigured,
      fcmConfigured: pushConfig.fcmConfigured,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app2.get("/api/storefront", async (_req, res) => {
    try {
      const [settings, categories, products, deliveryZones, faqs, gallery, reviews, aiProviders] = await Promise.all([
        store.getSettings(),
        store.getCategories(false),
        store.getProducts(false),
        store.getDeliveryZones(),
        store.getFaqs(),
        store.getGallery(),
        store.getReviews(),
        store.getAiProviders()
      ]);
      const pushConfig = getPushConfig();
      const assistantConfigured = aiProviders.some((p) => p.active) || aiProviders.length === 0 && Boolean(process.env.GEMINI_API_KEY?.trim());
      res.json({
        settings,
        categories,
        products: products.map(sanitizeProductForPublic),
        deliveryZones: deliveryZones.filter((z) => z.active),
        faqs: faqs.filter((f) => f.active),
        gallery,
        reviews,
        vapidPublicKey: pushConfig.vapidPublicKey ?? void 0,
        assistantConfigured,
        storageMode: isSupabaseConfigured() ? "supabase" : "local"
      });
    } catch (err) {
      console.error("GET /api/storefront failed", err);
      res.status(500).json({ error: "Failed to load storefront data." });
    }
  });
  app2.post("/api/assistant/chat", async (req, res) => {
    try {
      const body = req.body ?? {};
      const message = String(body.message ?? "").trim();
      const language = body.language === "yo" ? "yo" : "en";
      if (!message || message.length > 700) {
        res.status(400).json({
          error: "Please enter a short question (1\u2013700 characters) about our herbal products or orders."
        });
        return;
      }
      const rawHistory = Array.isArray(body.history) ? body.history : [];
      const history = rawHistory.slice(-10).filter(
        (item) => Boolean(item && typeof item === "object")
      ).map((item) => ({
        role: item.role === "assistant" ? "assistant" : "user",
        content: String(item.content ?? "").trim().slice(0, 700)
      })).filter((item) => item.content.length > 0);
      const result = await routeAssistantChat({
        message,
        history,
        language
      });
      res.json({
        ...result,
        recommendedProducts: result.recommendedProducts.map(sanitizeProductForPublic)
      });
    } catch (err) {
      console.error("POST /api/assistant/chat failed", err);
      res.status(500).json({ error: "Assistant request failed. Please try again." });
    }
  });
  app2.get("/api/mobile/bootstrap", async (_req, res) => {
    try {
      const [settings, categories, products, deliveryZones, faqs, reviews] = await Promise.all([
        store.getSettings(),
        store.getCategories(false),
        store.getProducts(false),
        store.getDeliveryZones(),
        store.getFaqs(),
        store.getReviews()
      ]);
      res.json({
        appName: settings.businessName,
        minSupportedVersion: settings.androidMinVersion,
        syncTimestamp: (/* @__PURE__ */ new Date()).toISOString(),
        whatsappNumber: settings.whatsappNumber,
        announcement: settings.announcementText,
        categories: categories.map((c) => c.name),
        categoryItems: categories,
        products: products.map(sanitizeProductForPublic),
        deliveryZones: deliveryZones.filter((z) => z.active),
        faqs: faqs.filter((f) => f.active),
        reviews
      });
    } catch (err) {
      console.error("GET /api/mobile/bootstrap failed", err);
      res.status(500).json({ error: "Failed to load mobile bootstrap." });
    }
  });
  app2.get("/api/app/updates/check", async (req, res) => {
    try {
      const target = req.query.target === "admin" ? "admin" : "customer";
      const rawCode = Number(req.query.currentVersionCode ?? 0);
      const currentVersionCode = Number.isFinite(rawCode) && rawCode >= 0 ? Math.floor(rawCode) : 0;
      const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
      const result = await checkAppUpdateForTarget({
        target,
        currentVersionCode,
        forceRefresh
      });
      res.json(result);
    } catch {
      res.status(500).json({ error: "Failed to check for app updates." });
    }
  });
  app2.get("/api/products", async (_req, res) => {
    try {
      const products = await store.getProducts(false);
      res.json(products.map(sanitizeProductForPublic));
    } catch {
      res.status(500).json({ error: "Failed to fetch products." });
    }
  });
  app2.get("/api/products/:id", async (req, res) => {
    try {
      const product = await store.getProductById(req.params.id);
      if (!product || !product.active) {
        res.status(404).json({ error: "Product not found." });
        return;
      }
      res.json(sanitizeProductForPublic(product));
    } catch {
      res.status(500).json({ error: "Failed to fetch product." });
    }
  });
  app2.get("/api/products/:id/reviews", async (req, res) => {
    try {
      const product = await store.getProductById(req.params.id);
      if (!product || !product.active) {
        res.status(404).json({ error: "Product not found." });
        return;
      }
      const reviews = await store.getReviews(product.id);
      const stats = computeProductRatingStats(reviews);
      res.json({ reviews, ...stats });
    } catch {
      res.status(500).json({ error: "Failed to load product reviews." });
    }
  });
  app2.post("/api/products/:id/reviews", async (req, res) => {
    try {
      const product = await store.getProductById(req.params.id);
      if (!product || !product.active) {
        res.status(404).json({ error: "Product not found." });
        return;
      }
      const body = req.body ?? {};
      const reviewerName = String(body.reviewerName ?? "").trim();
      const location = body.location ? String(body.location).trim().slice(0, 80) : void 0;
      const title = body.title ? String(body.title).trim().slice(0, 100) : void 0;
      const comment = String(body.comment ?? "").trim();
      const rawRating = Number(body.rating);
      if (reviewerName.length < 2 || reviewerName.length > 80) {
        res.status(400).json({ error: "Please enter your name (2\u201380 characters)." });
        return;
      }
      if (!Number.isInteger(rawRating) || rawRating < 1 || rawRating > 5) {
        res.status(400).json({ error: "Please select a star rating between 1 and 5." });
        return;
      }
      if (comment.length < 8 || comment.length > 800) {
        res.status(400).json({ error: "Please share a testimonial between 8 and 800 characters." });
        return;
      }
      const created = await store.createReview({
        productId: product.id,
        reviewerName,
        location: location || void 0,
        rating: rawRating,
        title: title || void 0,
        comment,
        verifiedPurchase: false
      });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "Failed to submit review. Please try again." });
    }
  });
  app2.post("/api/orders", async (req, res) => {
    try {
      const body = req.body ?? {};
      const customerName = String(body.customerName ?? "").trim();
      const customerPhone = String(body.customerPhone ?? "").trim();
      const customerEmail = body.customerEmail ? String(body.customerEmail).trim() : void 0;
      const deliveryZoneId = String(body.deliveryZoneId ?? "").trim();
      const deliveryAddress = String(body.deliveryAddress ?? "").trim();
      const notes = body.notes ? String(body.notes).trim().slice(0, 500) : void 0;
      const source = body.source === "android" ? "android" : "web";
      const paymentMethod = body.paymentMethod === "bank_transfer" || body.paymentMethod === "pay_on_delivery" ? body.paymentMethod : "whatsapp_confirm";
      if (customerName.length < 2) {
        res.status(400).json({ error: "Please enter your full name." });
        return;
      }
      if (!isValidPhoneInput(customerPhone)) {
        res.status(400).json({ error: "Please enter a valid WhatsApp or phone number." });
        return;
      }
      if (deliveryAddress.length < 5) {
        res.status(400).json({ error: "Please enter a complete delivery address." });
        return;
      }
      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) {
        res.status(400).json({ error: "Your cart is empty." });
        return;
      }
      const [catalog, zones] = await Promise.all([
        store.getProducts(false),
        store.getDeliveryZones()
      ]);
      const zone = zones.find((z) => z.id === deliveryZoneId && z.active);
      if (!zone) {
        res.status(400).json({ error: "Please select a valid delivery zone." });
        return;
      }
      const orderItems = [];
      const quantitiesByProduct = /* @__PURE__ */ new Map();
      let subtotal = 0;
      for (const entry of rawItems) {
        const productId = String(entry?.productId ?? "");
        const quantity = Number(entry?.quantity ?? 0);
        if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
          res.status(400).json({ error: "Invalid cart item quantity." });
          return;
        }
        const productQuantity = (quantitiesByProduct.get(productId) ?? 0) + quantity;
        if (productQuantity > 50) {
          res.status(400).json({ error: "A maximum of 50 units per product can be ordered." });
          return;
        }
        quantitiesByProduct.set(productId, productQuantity);
        const product = catalog.find((p) => p.id === productId);
        if (!product) {
          res.status(400).json({ error: "One or more products are no longer available." });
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
          sizeLabel: product.sizeLabel
        });
      }
      const trackingCode = `ST-${crypto3.randomInt(1e5, 999999)}`;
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
        status: "Pending",
        estimatedDeliveryEta: zone.eta,
        notes,
        source
      });
      await store.recordAnalyticsEvent({
        eventType: "order_completed",
        path: "/checkout",
        source
      });
      res.status(201).json(created);
    } catch (err) {
      console.error("POST /api/orders failed", err);
      res.status(500).json({ error: "Could not place order. Please try again." });
    }
  });
  app2.get("/api/orders/track/:code", async (req, res) => {
    try {
      const code = String(req.params.code ?? "").trim();
      if (!code || code.length < 4) {
        res.status(400).json({ error: "Enter a valid tracking code (e.g. ST-482910)." });
        return;
      }
      const order = await store.findOrderByTrackingCode(code);
      if (!order) {
        res.status(404).json({ error: "No order found matching that tracking code." });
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
        updatedAt: order.updatedAt
      });
    } catch {
      res.status(500).json({ error: "Failed to track order." });
    }
  });
  app2.post("/api/orders/lookup", async (req, res) => {
    try {
      const phone = String(req.body?.phone ?? "").trim();
      const trackingCode = String(req.body?.trackingCode ?? "").trim().toUpperCase();
      if (!isValidPhoneInput(phone)) {
        res.status(400).json({ error: "Enter a valid WhatsApp or phone number." });
        return;
      }
      if (trackingCode.length < 4) {
        res.status(400).json({ error: "Enter one of your previous tracking codes (e.g. ST-482910)." });
        return;
      }
      const verifiedOrder = await store.findOrderByTrackingCode(trackingCode);
      if (!verifiedOrder || normalizePhoneDigits(verifiedOrder.customerPhone) !== normalizePhoneDigits(phone)) {
        res.status(404).json({
          error: "Phone number and tracking code did not match an order on file."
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
        updatedAt: o.updatedAt
      }));
      res.json({
        customerName: verifiedOrder.customerName,
        orders: safeOrders
      });
    } catch {
      res.status(500).json({ error: "Could not verify customer orders right now." });
    }
  });
  app2.get("/api/push/vapid-public-key", (_req, res) => {
    const cfg = getPushConfig();
    res.json({
      vapidPublicKey: cfg.vapidPublicKey,
      webPushConfigured: cfg.webPushConfigured,
      fcmConfigured: cfg.fcmConfigured
    });
  });
  app2.post("/api/push/subscribe", async (req, res) => {
    try {
      const sub = req.body?.subscription;
      const trackingCode = req.body?.trackingCode ? String(req.body.trackingCode).trim().toUpperCase() : void 0;
      const customerPhone = req.body?.customerPhone ? String(req.body.customerPhone).trim() : void 0;
      if (!sub || typeof sub.endpoint !== "string" || !sub.keys?.p256dh || !sub.keys?.auth) {
        res.status(400).json({ error: "Invalid Web Push subscription payload." });
        return;
      }
      const saved = await store.upsertPushSubscription({
        kind: "web",
        endpoint: String(sub.endpoint),
        keys: {
          p256dh: String(sub.keys.p256dh),
          auth: String(sub.keys.auth)
        },
        trackingCode,
        customerPhone,
        platform: "web"
      });
      res.status(201).json({ ok: true, id: saved.id });
    } catch {
      res.status(500).json({ error: "Failed to save push subscription." });
    }
  });
  app2.post("/api/mobile/push-token", async (req, res) => {
    try {
      const token = String(req.body?.token ?? "").trim();
      const trackingCode = req.body?.trackingCode ? String(req.body.trackingCode).trim().toUpperCase() : void 0;
      const customerPhone = req.body?.customerPhone ? String(req.body.customerPhone).trim() : void 0;
      if (token.length < 10) {
        res.status(400).json({ error: "Invalid FCM registration token." });
        return;
      }
      const saved = await store.upsertPushSubscription({
        kind: "fcm",
        fcmToken: token,
        trackingCode,
        customerPhone,
        platform: "android"
      });
      res.status(201).json({ ok: true, id: saved.id });
    } catch {
      res.status(500).json({ error: "Failed to register mobile push token." });
    }
  });
  app2.post("/api/consultations", async (req, res) => {
    try {
      const body = req.body ?? {};
      const customerName = String(body.customerName ?? "").trim();
      const customerPhone = String(body.customerPhone ?? "").trim();
      const category = String(body.category ?? "General Wellness").trim();
      const preferredWindow = String(body.preferredWindow ?? "Morning (8am \u2013 12pm)").trim();
      const concernSummary = String(body.concernSummary ?? "").trim();
      if (customerName.length < 2) {
        res.status(400).json({ error: "Please enter your name." });
        return;
      }
      if (!isValidPhoneInput(customerPhone)) {
        res.status(400).json({ error: "Please enter a valid WhatsApp or phone number." });
        return;
      }
      if (concernSummary.length < 8) {
        res.status(400).json({ error: "Please briefly describe what wellness support you are looking for." });
        return;
      }
      const categories = await store.getCategories(true);
      const validCategoryNames = new Set(categories.map((c) => c.name));
      const safeCategory = category === "General Wellness" || validCategoryNames.has(category) ? category : "General Wellness";
      const created = await store.createConsultation({
        customerName,
        customerPhone,
        category: safeCategory,
        preferredWindow,
        concernSummary: concernSummary.slice(0, 800)
      });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "Failed to submit consultation request." });
    }
  });
  app2.post("/api/analytics/event", async (req, res) => {
    try {
      const body = req.body ?? {};
      const allowed = /* @__PURE__ */ new Set([
        "page_view",
        "product_view",
        "whatsapp_click",
        "cart_add",
        "order_completed"
      ]);
      const eventType = String(body.eventType ?? "");
      if (!allowed.has(eventType)) {
        res.status(400).json({ error: "Invalid event type." });
        return;
      }
      await store.recordAnalyticsEvent({
        eventType,
        path: String(body.path ?? "/").slice(0, 120),
        productId: body.productId ? String(body.productId).slice(0, 64) : void 0,
        source: body.source === "android" ? "android" : "web"
      });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Failed to log analytics event." });
    }
  });
  app2.get("/api/admin/status", async (req, res) => {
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
        storageMode: isSupabaseConfigured() ? "supabase" : "local"
      });
    } catch {
      res.status(500).json({ error: "Failed to verify admin status." });
    }
  });
  app2.post("/api/admin/claim", async (req, res) => {
    try {
      const envPass = process.env.ADMIN_PASSWORD?.trim();
      if (envPass) {
        res.status(403).json({ error: "Admin password is managed by server environment configuration." });
        return;
      }
      const existing = await store.getAdminCredential();
      if (existing) {
        res.status(409).json({ error: "Admin access has already been claimed. Please sign in." });
        return;
      }
      const email = String(req.body?.email ?? "adebayoyekeen6@gmail.com").trim().toLowerCase();
      const password = String(req.body?.password ?? "");
      if (!email.includes("@")) {
        res.status(400).json({ error: "Enter a valid admin email address." });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: "Password must be at least 8 characters." });
        return;
      }
      const hash = hashPassword(password);
      await store.saveAdminCredential(email, hash);
      const token = createSessionToken(email);
      res.status(201).json({ token, adminEmail: email });
    } catch (err) {
      console.error("POST /api/admin/claim failed", err);
      res.status(500).json({ error: "Failed to initialize admin credentials." });
    }
  });
  app2.post("/api/admin/login", async (req, res) => {
    try {
      const password = String(req.body?.password ?? "");
      const emailInput = String(req.body?.email ?? "adebayoyekeen6@gmail.com").trim().toLowerCase();
      if (!password) {
        res.status(400).json({ error: "Password is required." });
        return;
      }
      const envPass = process.env.ADMIN_PASSWORD?.trim();
      if (envPass) {
        if (!verifyPlainEnvPassword(password, envPass)) {
          res.status(401).json({ error: "Invalid admin credentials." });
          return;
        }
        const token2 = createSessionToken(emailInput);
        res.json({ token: token2, adminEmail: emailInput });
        return;
      }
      const stored = await store.getAdminCredential();
      if (!stored) {
        res.status(409).json({ error: "Admin setup required first.", needsSetup: true });
        return;
      }
      if (!verifyPassword(password, stored.passwordHash)) {
        res.status(401).json({ error: "Invalid admin password." });
        return;
      }
      const token = createSessionToken(stored.email);
      res.json({ token, adminEmail: stored.email });
    } catch {
      res.status(500).json({ error: "Login failed." });
    }
  });
  app2.get("/api/admin/overview", requireAdmin, async (_req, res) => {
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
        aiProviders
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
        store.getAiProviders()
      ]);
      const analytics = computeAnalyticsSummary(
        events,
        orders,
        products,
        consultations,
        reviews,
        /* @__PURE__ */ new Date(),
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
          webCount: pushSubscriptions.filter((s) => s.kind === "web").length,
          fcmCount: pushSubscriptions.filter((s) => s.kind === "fcm").length,
          webPushConfigured: pushConfig.webPushConfigured,
          fcmConfigured: pushConfig.fcmConfigured,
          androidShaConfigured: Boolean(process.env.ANDROID_APP_SHA256?.trim())
        },
        storageMode: isSupabaseConfigured() ? "supabase" : "local"
      });
    } catch {
      res.status(500).json({ error: "Failed to load admin overview." });
    }
  });
  app2.post("/api/admin/categories", requireAdmin, async (req, res) => {
    try {
      const name = String(req.body?.name ?? "").trim();
      const nameYo = req.body?.nameYo ? String(req.body.nameYo).trim() : void 0;
      const description = req.body?.description ? String(req.body.description).trim() : void 0;
      if (name.length < 2) {
        res.status(400).json({ error: "Category name must be at least 2 characters." });
        return;
      }
      const existing = await store.getCategories(true);
      if (existing.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        res.status(409).json({ error: "A category with that name already exists." });
        return;
      }
      const created = await store.createCategory({
        slug: sanitizeSlug(name),
        name,
        nameYo,
        description,
        active: req.body?.active !== false
      });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "Failed to create category." });
    }
  });
  app2.patch("/api/admin/categories/:id", requireAdmin, async (req, res) => {
    try {
      const patch = {};
      if (req.body?.name !== void 0) {
        const name = String(req.body.name).trim();
        if (name.length < 2) {
          res.status(400).json({ error: "Category name too short." });
          return;
        }
        patch.name = name;
        patch.slug = sanitizeSlug(name);
      }
      if (req.body?.nameYo !== void 0) patch.nameYo = String(req.body.nameYo).trim();
      if (req.body?.description !== void 0) patch.description = String(req.body.description).trim();
      if (req.body?.active !== void 0) patch.active = Boolean(req.body.active);
      if (req.body?.sortOrder !== void 0) patch.sortOrder = Number(req.body.sortOrder);
      const updated = await store.updateCategory(req.params.id, patch);
      if (!updated) {
        res.status(404).json({ error: "Category not found." });
        return;
      }
      res.json(updated);
    } catch {
      res.status(500).json({ error: "Failed to update category." });
    }
  });
  app2.delete("/api/admin/categories/:id", requireAdmin, async (req, res) => {
    try {
      const ok = await store.deleteCategory(req.params.id);
      if (!ok) {
        res.status(404).json({ error: "Category not found." });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Failed to delete category." });
    }
  });
  app2.post("/api/admin/upload", requireAdmin, async (req, res) => {
    try {
      const dataUrl = String(req.body?.dataUrl ?? "");
      const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: "Please upload a valid PNG, JPEG, or WebP image." });
        return;
      }
      const mimeType = match[1];
      const buffer = Buffer.from(match[2], "base64");
      if (buffer.byteLength === 0 || buffer.byteLength > 4 * 1024 * 1024) {
        res.status(400).json({ error: "Image size must be under 4MB." });
        return;
      }
      const saved = await store.saveUploadedImage(buffer, mimeType);
      res.status(201).json(saved);
    } catch {
      res.status(500).json({ error: "Image upload failed." });
    }
  });
  app2.post("/api/admin/products", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const name = String(b.name ?? "").trim();
      const nameYo = b.nameYo ? String(b.nameYo).trim() : void 0;
      const subtitle = b.subtitle ? String(b.subtitle).trim() : void 0;
      const subtitleYo = b.subtitleYo ? String(b.subtitleYo).trim() : void 0;
      const description = String(b.description ?? "").trim();
      const descriptionYo = b.descriptionYo ? String(b.descriptionYo).trim() : void 0;
      const price = Number(b.price);
      const costPrice = b.costPrice !== void 0 && b.costPrice !== "" ? Math.max(0, Number(b.costPrice)) : 0;
      const category = String(b.category ?? "Healing").trim();
      const imageUrl = String(b.imageUrl ?? "/src/assets/images/product_hypertesb_elixir_1797360491527.jpg").trim();
      const sizeLabel = String(b.sizeLabel ?? "Standard").trim() || "Standard";
      const usageGuide = String(b.usageGuide ?? "").trim();
      const usageGuideYo = b.usageGuideYo ? String(b.usageGuideYo).trim() : void 0;
      const stockCount = Math.max(0, Math.floor(Number(b.stockCount ?? 20)));
      const lowStockThreshold = Math.max(0, Math.floor(Number(b.lowStockThreshold ?? 5)));
      const indications = Array.isArray(b.indications) ? b.indications.map((s) => String(s).trim()).filter(Boolean) : String(b.indications ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      if (name.length < 2) {
        res.status(400).json({ error: "Product name must be at least 2 characters." });
        return;
      }
      if (!Number.isFinite(price) || price <= 0) {
        res.status(400).json({ error: "Enter a valid price in Naira." });
        return;
      }
      const categories = await store.getCategories(true);
      const validNames = new Set(categories.map((c) => c.name));
      if (!validNames.has(category)) {
        res.status(400).json({ error: "Select an existing category or add it first." });
        return;
      }
      if (!isSafeMediaUrl(imageUrl)) {
        res.status(400).json({ error: "Provide a valid image URL or uploaded image." });
        return;
      }
      const created = await store.createProduct({
        slug: `${sanitizeSlug(name)}-${crypto3.randomInt(100, 999)}`,
        name,
        nameYo,
        subtitle,
        subtitleYo,
        description: description || "Traditional Nigerian herbal wellness formulation.",
        descriptionYo,
        price,
        costPrice,
        category,
        imageUrl,
        indications,
        usageGuide: usageGuide || "Use as directed on packaging or message WhatsApp for guidance.",
        usageGuideYo,
        sizeLabel,
        stockCount,
        lowStockThreshold,
        featured: Boolean(b.featured),
        trending: Boolean(b.trending),
        active: b.active !== false
      });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "Failed to create product." });
    }
  });
  app2.patch("/api/admin/products/:id", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const patch = {};
      if (b.name !== void 0) patch.name = String(b.name).trim();
      if (b.nameYo !== void 0) patch.nameYo = String(b.nameYo).trim();
      if (b.subtitle !== void 0) patch.subtitle = String(b.subtitle).trim();
      if (b.subtitleYo !== void 0) patch.subtitleYo = String(b.subtitleYo).trim();
      if (b.description !== void 0) patch.description = String(b.description).trim();
      if (b.descriptionYo !== void 0) patch.descriptionYo = String(b.descriptionYo).trim();
      if (b.price !== void 0) {
        const price = Number(b.price);
        if (!Number.isFinite(price) || price <= 0) {
          res.status(400).json({ error: "Invalid price." });
          return;
        }
        patch.price = price;
      }
      if (b.costPrice !== void 0) {
        patch.costPrice = Math.max(0, Number(b.costPrice));
      }
      if (b.category !== void 0) {
        const categories = await store.getCategories(true);
        const validNames = new Set(categories.map((c) => c.name));
        if (!validNames.has(String(b.category))) {
          res.status(400).json({ error: "Invalid category." });
          return;
        }
        patch.category = String(b.category);
      }
      if (b.imageUrl !== void 0) {
        if (!isSafeMediaUrl(String(b.imageUrl))) {
          res.status(400).json({ error: "Invalid image URL." });
          return;
        }
        patch.imageUrl = String(b.imageUrl).trim();
      }
      if (b.sizeLabel !== void 0) patch.sizeLabel = String(b.sizeLabel).trim();
      if (b.usageGuide !== void 0) patch.usageGuide = String(b.usageGuide).trim();
      if (b.usageGuideYo !== void 0) patch.usageGuideYo = String(b.usageGuideYo).trim();
      if (b.stockCount !== void 0) patch.stockCount = Math.max(0, Math.floor(Number(b.stockCount)));
      if (b.lowStockThreshold !== void 0) {
        patch.lowStockThreshold = Math.max(0, Math.floor(Number(b.lowStockThreshold)));
      }
      if (b.featured !== void 0) patch.featured = Boolean(b.featured);
      if (b.trending !== void 0) patch.trending = Boolean(b.trending);
      if (b.active !== void 0) patch.active = Boolean(b.active);
      if (b.indications !== void 0) {
        patch.indications = Array.isArray(b.indications) ? b.indications.map((s) => String(s).trim()).filter(Boolean) : String(b.indications).split(",").map((s) => s.trim()).filter(Boolean);
      }
      const updated = await store.updateProduct(req.params.id, patch);
      if (!updated) {
        res.status(404).json({ error: "Product not found." });
        return;
      }
      res.json(updated);
    } catch {
      res.status(500).json({ error: "Failed to update product." });
    }
  });
  app2.post("/api/admin/products/:id/stock", requireAdmin, async (req, res) => {
    try {
      const delta = Math.round(Number(req.body?.delta ?? 0));
      const reasonRaw = String(req.body?.reason ?? "restock");
      const reason = reasonRaw === "order_confirmed" || reasonRaw === "manual_adjustment" ? reasonRaw : "restock";
      const note = req.body?.note ? String(req.body.note).trim().slice(0, 200) : void 0;
      if (!Number.isFinite(delta) || delta === 0) {
        res.status(400).json({ error: "Provide a non-zero stock quantity change." });
        return;
      }
      const actorEmail = req.adminEmail;
      const result = await store.adjustProductStock({
        productId: req.params.id,
        delta,
        reason,
        note,
        actorEmail
      });
      if (!result) {
        res.status(404).json({ error: "Product not found." });
        return;
      }
      res.json(result);
    } catch {
      res.status(500).json({ error: "Failed to adjust stock." });
    }
  });
  app2.delete("/api/admin/products/:id", requireAdmin, async (req, res) => {
    try {
      const ok = await store.deleteProduct(req.params.id);
      if (!ok) {
        res.status(404).json({ error: "Product not found." });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Failed to delete product." });
    }
  });
  app2.patch("/api/admin/orders/:id", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const status = b.status !== void 0 ? String(b.status) : void 0;
      if (status !== void 0 && !VALID_ORDER_STATUSES.includes(status)) {
        res.status(400).json({ error: "Invalid order status." });
        return;
      }
      const actorEmail = req.adminEmail;
      const result = await store.updateOrderDetails(req.params.id, {
        status,
        waybillNumber: b.waybillNumber !== void 0 ? String(b.waybillNumber).trim() : void 0,
        courierName: b.courierName !== void 0 ? String(b.courierName).trim() : void 0,
        estimatedDeliveryEta: b.estimatedDeliveryEta !== void 0 ? String(b.estimatedDeliveryEta).trim() : void 0,
        note: b.note ? String(b.note).trim().slice(0, 240) : void 0,
        actorEmail
      });
      if (!result) {
        res.status(404).json({ error: "Order not found." });
        return;
      }
      if (result.statusChanged) {
        const subs = await store.getPushSubscriptions();
        await sendOrderStatusPush(subs, {
          trackingCode: result.order.trackingCode,
          customerPhone: result.order.customerPhone,
          status: result.order.status,
          waybillNumber: result.order.waybillNumber
        }).catch(() => void 0);
      }
      res.json(result.order);
    } catch {
      res.status(500).json({ error: "Failed to update order." });
    }
  });
  app2.post("/api/admin/push/broadcast", requireAdmin, async (req, res) => {
    try {
      const title = String(req.body?.title ?? "").trim();
      const body = String(req.body?.body ?? "").trim();
      const url = req.body?.url ? String(req.body.url).trim() : "/#catalog";
      if (title.length < 3 || body.length < 5) {
        res.status(400).json({ error: "Notification title and message body are required." });
        return;
      }
      const subs = await store.getPushSubscriptions();
      const result = await broadcastPush(subs, { title, body, url });
      res.json({ ok: true, totalSubscribers: subs.length, ...result });
    } catch {
      res.status(500).json({ error: "Failed to send broadcast notification." });
    }
  });
  app2.patch("/api/admin/consultations/:id", requireAdmin, async (req, res) => {
    try {
      const status = String(req.body?.status ?? "");
      if (!VALID_CONSULTATION_STATUSES.includes(status)) {
        res.status(400).json({ error: "Invalid consultation status." });
        return;
      }
      const updated = await store.updateConsultationStatus(req.params.id, status);
      if (!updated) {
        res.status(404).json({ error: "Consultation not found." });
        return;
      }
      res.json(updated);
    } catch {
      res.status(500).json({ error: "Failed to update consultation." });
    }
  });
  app2.put("/api/admin/delivery-zones/:id", requireAdmin, async (req, res) => {
    try {
      const fee = Number(req.body?.fee);
      const eta = String(req.body?.eta ?? "").trim();
      const active = req.body?.active !== false;
      if (!Number.isFinite(fee) || fee < 0) {
        res.status(400).json({ error: "Invalid delivery fee." });
        return;
      }
      const updated = await store.updateDeliveryZone(req.params.id, {
        ...eta ? { eta } : {},
        fee,
        active
      });
      if (!updated) {
        res.status(404).json({ error: "Delivery zone not found." });
        return;
      }
      res.json(updated);
    } catch {
      res.status(500).json({ error: "Failed to update delivery zone." });
    }
  });
  app2.post("/api/admin/faqs", requireAdmin, async (req, res) => {
    try {
      const question = String(req.body?.question ?? "").trim();
      const answer = String(req.body?.answer ?? "").trim();
      if (question.length < 5 || answer.length < 5) {
        res.status(400).json({ error: "Question and answer are required." });
        return;
      }
      const created = await store.createFaq({ question, answer });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "Failed to add FAQ." });
    }
  });
  app2.delete("/api/admin/faqs/:id", requireAdmin, async (req, res) => {
    try {
      const ok = await store.deleteFaq(req.params.id);
      if (!ok) {
        res.status(404).json({ error: "FAQ not found." });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Failed to delete FAQ." });
    }
  });
  app2.post("/api/admin/gallery", requireAdmin, async (req, res) => {
    try {
      const title = String(req.body?.title ?? "").trim();
      const caption = String(req.body?.caption ?? "").trim();
      const mediaUrl = String(req.body?.mediaUrl ?? "").trim();
      if (title.length < 2 || !isSafeMediaUrl(mediaUrl)) {
        res.status(400).json({ error: "Title and valid image URL are required." });
        return;
      }
      const created = await store.createGalleryItem({ title, caption, mediaUrl });
      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: "Failed to add gallery item." });
    }
  });
  app2.delete("/api/admin/gallery/:id", requireAdmin, async (req, res) => {
    try {
      const ok = await store.deleteGalleryItem(req.params.id);
      if (!ok) {
        res.status(404).json({ error: "Gallery item not found." });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Failed to delete gallery item." });
    }
  });
  app2.delete("/api/admin/reviews/:id", requireAdmin, async (req, res) => {
    try {
      const ok = await store.deleteReview(req.params.id);
      if (!ok) {
        res.status(404).json({ error: "Review not found." });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Failed to delete review." });
    }
  });
  app2.put("/api/admin/settings", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const updated = await store.updateSettings({
        ...b.businessName !== void 0 ? { businessName: String(b.businessName).trim() } : {},
        ...b.tagline !== void 0 ? { tagline: String(b.tagline).trim() } : {},
        ...b.contactAddress !== void 0 ? { contactAddress: String(b.contactAddress).trim() } : {},
        ...b.contactEmail !== void 0 ? { contactEmail: String(b.contactEmail).trim() } : {},
        ...b.contactPhone !== void 0 ? { contactPhone: String(b.contactPhone).trim() } : {},
        ...b.whatsappNumber !== void 0 ? { whatsappNumber: String(b.whatsappNumber).trim() } : {},
        ...b.businessHours !== void 0 ? { businessHours: String(b.businessHours).trim() } : {},
        ...b.sundayHours !== void 0 ? { sundayHours: String(b.sundayHours).trim() } : {},
        ...b.googlePlaceId !== void 0 ? { googlePlaceId: String(b.googlePlaceId).trim() } : {},
        ...b.googleReviewsEnabled !== void 0 ? { googleReviewsEnabled: Boolean(b.googleReviewsEnabled) } : {},
        ...b.androidMinVersion !== void 0 ? { androidMinVersion: String(b.androidMinVersion).trim() } : {},
        ...b.announcementText !== void 0 ? { announcementText: String(b.announcementText).trim() } : {}
      });
      res.json(updated);
    } catch {
      res.status(500).json({ error: "Failed to update settings." });
    }
  });
  app2.get("/api/admin/ai-providers", requireAdmin, async (_req, res) => {
    try {
      const providers = await store.getAiProviders();
      res.json(providers.map(sanitizeProviderForAdmin));
    } catch {
      res.status(500).json({ error: "Failed to load AI providers." });
    }
  });
  app2.post("/api/admin/ai-providers/models", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const providerType = b.providerType === "gemini" ? "gemini" : "openai_compatible";
      let baseUrl = String(b.baseUrl ?? "").trim();
      let apiKey = String(b.apiKey ?? "").trim();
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
      res.json(result);
    } catch {
      res.status(500).json({ error: "Failed to fetch available models.", models: [] });
    }
  });
  app2.post("/api/admin/ai-providers", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const name = String(b.name ?? "").trim();
      const providerType = b.providerType === "gemini" ? "gemini" : "openai_compatible";
      const rawBaseUrl = String(b.baseUrl ?? "").trim();
      const model = String(b.model ?? "").trim();
      const apiKey = String(b.apiKey ?? "").trim();
      const active = b.active !== false;
      const timeoutMs = Math.max(2e3, Math.min(25e3, Number(b.timeoutMs ?? 8e3)));
      if (name.length < 2) {
        res.status(400).json({ error: "Provider label must be at least 2 characters." });
        return;
      }
      if (!model) {
        res.status(400).json({ error: "Model name is required." });
        return;
      }
      let normalizedBaseUrl = "";
      if (providerType === "openai_compatible") {
        const check = validateSafeProviderBaseUrl(rawBaseUrl);
        if (!check.valid) {
          res.status(400).json({ error: check.error || "Invalid Base URL." });
          return;
        }
        normalizedBaseUrl = check.normalized;
        if (!apiKey) {
          res.status(400).json({ error: "API key is required for this endpoint." });
          return;
        }
      } else if (!apiKey && !process.env.GEMINI_API_KEY?.trim()) {
        res.status(400).json({ error: "Enter a Gemini API key (or configure GEMINI_API_KEY on the server)." });
        return;
      }
      const created = await store.createAiProvider({
        name,
        providerType,
        baseUrl: normalizedBaseUrl,
        model,
        apiKey,
        active,
        timeoutMs
      });
      res.status(201).json(sanitizeProviderForAdmin(created));
    } catch {
      res.status(500).json({ error: "Failed to add AI provider." });
    }
  });
  app2.post("/api/admin/ai-providers/reorder", requireAdmin, async (req, res) => {
    try {
      const rawIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
      const orderedIds = rawIds.map((id) => String(id).trim()).filter(Boolean);
      if (orderedIds.length === 0) {
        res.status(400).json({ error: "orderedIds array is required." });
        return;
      }
      const updated = await store.reorderAiProviders(orderedIds);
      res.json(updated.map(sanitizeProviderForAdmin));
    } catch {
      res.status(500).json({ error: "Failed to reorder providers." });
    }
  });
  app2.patch("/api/admin/ai-providers/:id", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const existingList = await store.getAiProviders();
      const existing = existingList.find((p) => p.id === req.params.id);
      if (!existing) {
        res.status(404).json({ error: "AI provider not found." });
        return;
      }
      const nextType = b.providerType !== void 0 ? b.providerType === "gemini" ? "gemini" : "openai_compatible" : existing.providerType;
      const patch = {
        providerType: nextType
      };
      if (b.name !== void 0) {
        const name = String(b.name).trim();
        if (name.length < 2) {
          res.status(400).json({ error: "Provider label must be at least 2 characters." });
          return;
        }
        patch.name = name;
      }
      if (b.model !== void 0) {
        const model = String(b.model).trim();
        if (!model) {
          res.status(400).json({ error: "Model name is required." });
          return;
        }
        patch.model = model;
      }
      if (b.baseUrl !== void 0) {
        if (nextType === "openai_compatible") {
          const check = validateSafeProviderBaseUrl(String(b.baseUrl));
          if (!check.valid) {
            res.status(400).json({ error: check.error || "Invalid Base URL." });
            return;
          }
          patch.baseUrl = check.normalized;
        } else {
          patch.baseUrl = "";
        }
      }
      if (b.apiKey !== void 0 && String(b.apiKey).trim().length > 0) {
        patch.apiKey = String(b.apiKey).trim();
      }
      if (b.active !== void 0) patch.active = Boolean(b.active);
      if (b.timeoutMs !== void 0) {
        patch.timeoutMs = Math.max(2e3, Math.min(25e3, Number(b.timeoutMs)));
      }
      const updated = await store.updateAiProvider(req.params.id, patch);
      if (!updated) {
        res.status(404).json({ error: "AI provider not found." });
        return;
      }
      res.json(sanitizeProviderForAdmin(updated));
    } catch {
      res.status(500).json({ error: "Failed to update AI provider." });
    }
  });
  app2.post("/api/admin/ai-providers/:id/test", requireAdmin, async (req, res) => {
    try {
      const list = await store.getAiProviders();
      const target = list.find((p) => p.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: "AI provider not found." });
        return;
      }
      const result = await testAiProviderConnection(target);
      const refreshedList = await store.getAiProviders();
      const refreshed = refreshedList.find((p) => p.id === target.id) ?? target;
      res.json({
        ...result,
        provider: sanitizeProviderForAdmin(refreshed)
      });
    } catch {
      res.status(500).json({ error: "Failed to test provider connection." });
    }
  });
  app2.delete("/api/admin/ai-providers/:id", requireAdmin, async (req, res) => {
    try {
      const ok = await store.deleteAiProvider(req.params.id);
      if (!ok) {
        res.status(404).json({ error: "AI provider not found." });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Failed to delete AI provider." });
    }
  });
  app2.get("/api/admin/app-updates", requireAdmin, async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
      const [saved, effective] = await Promise.all([
        store.getAppUpdatesConfig(),
        resolveEffectiveUpdatesConfig(forceRefresh)
      ]);
      res.json({ saved, effective });
    } catch {
      res.status(500).json({ error: "Failed to load app update configuration." });
    }
  });
  app2.post("/api/admin/app-updates/sync", requireAdmin, async (_req, res) => {
    try {
      const effective = await resolveEffectiveUpdatesConfig(true);
      const saved = await store.getAppUpdatesConfig();
      res.json({ saved, effective });
    } catch {
      res.status(500).json({ error: "Failed to sync releases from GitHub." });
    }
  });
  app2.put("/api/admin/app-updates", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const patch = {};
      if (b.githubRepo !== void 0) {
        const repo = String(b.githubRepo).trim();
        if (repo && !isValidGithubRepo(repo)) {
          res.status(400).json({ error: "GitHub repository must be in owner/repo format." });
          return;
        }
        patch.githubRepo = repo;
      }
      if (b.autoSyncGithub !== void 0) {
        patch.autoSyncGithub = Boolean(b.autoSyncGithub);
      }
      for (const channel of ["customer", "admin"]) {
        const raw = b[channel];
        if (raw && typeof raw === "object") {
          const r = raw;
          const apkUrl = r.apkUrl !== void 0 ? String(r.apkUrl).trim() : void 0;
          if (apkUrl && !isSafeApkUrl(apkUrl)) {
            res.status(400).json({ error: `${channel} APK URL must be a valid https:// link.` });
            return;
          }
          const nextChannel = {};
          if (r.versionCode !== void 0) {
            const vc = Math.max(1, Math.floor(Number(r.versionCode) || 1));
            nextChannel.versionCode = vc;
          }
          if (r.versionName !== void 0) {
            nextChannel.versionName = String(r.versionName).trim() || "1.0.1";
          }
          if (apkUrl !== void 0) {
            nextChannel.apkUrl = apkUrl;
          }
          if (r.releaseNotes !== void 0) {
            nextChannel.releaseNotes = String(r.releaseNotes).trim();
          }
          if (r.mandatory !== void 0) {
            nextChannel.mandatory = Boolean(r.mandatory);
          }
          if (apkUrl) {
            nextChannel.publishedAt = (/* @__PURE__ */ new Date()).toISOString();
            nextChannel.source = "manual";
          }
          patch[channel] = nextChannel;
        }
      }
      const saved = await store.updateAppUpdatesConfig(patch);
      const effective = await resolveEffectiveUpdatesConfig(false);
      res.json({ saved, effective });
    } catch {
      res.status(500).json({ error: "Failed to save app update settings." });
    }
  });
  return app2;
}

// server/api.ts
var app = createExpressApp();
var api_default = app;
export {
  api_default as default
};
