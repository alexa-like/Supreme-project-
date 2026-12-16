import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppUpdateManager } from './components/AppUpdateManager';
import { BackendConnectCard } from './components/BackendConnectCard';
import { OfflineIndicator } from './components/OfflineIndicator';
import { CartDrawer, type CartEntry } from './components/storefront/CartDrawer';
import { PrintReceiptModal } from './components/storefront/PrintReceiptModal';
import { ProductDetailModal } from './components/storefront/ProductDetailModal';
import { SavedRemediesDrawer } from './components/storefront/SavedRemediesDrawer';
import { StorefrontAssistant } from './components/storefront/StorefrontAssistant';
import { StorefrontView } from './components/storefront/StorefrontView';
import type {
  LanguageCode,
  Order,
  Product,
  ProductReview,
  StorefrontPayload,
} from './types/domain';
import { apiUrl, getApiBaseUrl, hasBakedBackendUrl, isCapacitorNative } from './utils/api';
import { registerCapacitorPushBridge } from './utils/pushClient';
import { updateStorefrontSeo } from './utils/seo';

const LANG_STORAGE_KEY = 'sts_language';
const WISHLIST_STORAGE_KEY = 'sts_wishlist';
const OFFLINE_SNAPSHOT_KEY = 'sts_offline_snapshot';

interface CachedSnapshot {
  cachedAt: string;
  payload: StorefrontPayload;
}

export default function App() {
  const [storefront, setStorefront] = useState<StorefrontPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [offlineCachedAt, setOfflineCachedAt] = useState<string | null>(null);
  const [updateCheckTick, setUpdateCheckTick] = useState(0);
  const [appVersionLabel, setAppVersionLabel] = useState<string>('');

  const [lang, setLang] = useState<LanguageCode>(() => {
    if (typeof window === 'undefined') return 'en';
    return window.localStorage.getItem(LANG_STORAGE_KEY) === 'yo' ? 'yo' : 'en';
  });

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  });
  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [preselectZoneId, setPreselectZoneId] = useState<string | undefined>(undefined);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [trackedOrderCode, setTrackedOrderCode] = useState<string | undefined>(() => {
    if (typeof window === 'undefined') return undefined;
    const params = new URLSearchParams(window.location.search);
    return params.get('track')?.trim() || undefined;
  });
  const [printTargetOrder, setPrintTargetOrder] = useState<Partial<Order> | null>(null);

  const loadStorefront = useCallback(async () => {
    setLoading(true);
    if (isCapacitorNative() && !getApiBaseUrl()) {
      setLoadError('Connect this mobile app to your live Vercel website URL to sync products and orders.');
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(apiUrl('/api/storefront'));
      if (!res.ok) throw new Error(`Failed to load storefront (${res.status})`);
      const data = (await res.json()) as StorefrontPayload;
      if (!data || !Array.isArray(data.products) || !data.settings) {
        throw new Error('Invalid storefront payload');
      }
      setStorefront(data);
      setLoadError(null);
      setOfflineCachedAt(null);

      try {
        const snapshot: CachedSnapshot = {
          cachedAt: new Date().toISOString(),
          payload: data,
        };
        window.localStorage.setItem(OFFLINE_SNAPSHOT_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignore storage quota errors
      }
    } catch {
      try {
        const raw = window.localStorage.getItem(OFFLINE_SNAPSHOT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as CachedSnapshot;
          if (parsed?.payload?.products) {
            setStorefront(parsed.payload);
            setOfflineCachedAt(parsed.cachedAt);
            setLoadError(null);
            return;
          }
        }
      } catch {
        // Fall through to error screen
      }
      setLoadError('Unable to reach Supreme Talented backend. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  const logEvent = useCallback(
    (
      eventType: 'page_view' | 'product_view' | 'whatsapp_click' | 'cart_add',
      path: string,
      productId?: string
    ) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const isCapacitor =
        typeof window !== 'undefined' &&
        Boolean((window as unknown as { Capacitor?: unknown }).Capacitor);
      void fetch(apiUrl('/api/analytics/event'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType,
          path,
          productId,
          source: isCapacitor ? 'android' : 'web',
        }),
      }).catch(() => undefined);
    },
    []
  );

  useEffect(() => {
    void loadStorefront();
    logEvent('page_view', '/');
    void registerCapacitorPushBridge();
  }, [loadStorefront, logEvent]);

  // Parse ?product=<slug> and ?track=<code> deep links once catalog loads
  useEffect(() => {
    if (!storefront || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const productParam = params.get('product')?.trim();
    const trackParam = params.get('track')?.trim();

    if (productParam) {
      const matched = storefront.products.find(
        (p) => p.slug === productParam || p.id === productParam
      );
      if (matched) {
        setSelectedProduct(matched);
      }
    }
    if (trackParam) {
      setTrackedOrderCode(trackParam);
      setTimeout(() => {
        document.getElementById('track-order')?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    }
  }, [storefront]);

  // Update dynamic SEO, OpenGraph tags, canonical URL, and JSON-LD schema
  useEffect(() => {
    if (!storefront) return;
    updateStorefrontSeo({
      settings: storefront.settings,
      selectedProduct,
      faqs: storefront.faqs,
    });
  }, [storefront, selectedProduct]);

  function handleLanguageChange(nextLang: LanguageCode) {
    setLang(nextLang);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LANG_STORAGE_KEY, nextLang);
    }
  }

  function handleToggleSaved(productId: string) {
    setSavedIds((prev) => {
      const exists = prev.includes(productId);
      const next = exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(next));
      }
      return next;
    });
  }

  const savedProducts = useMemo(() => {
    if (!storefront) return [];
    const map = new Map(storefront.products.map((p) => [p.id, p]));
    return savedIds.map((id) => map.get(id)).filter((p): p is Product => Boolean(p));
  }, [storefront, savedIds]);

  function handleAddToCart(product: Product, quantity: number) {
    setCart((prev) => {
      const existing = prev.find((e) => e.product.id === product.id);
      if (existing) {
        return prev.map((e) =>
          e.product.id === product.id ? { ...e, quantity: e.quantity + quantity } : e
        );
      }
      return [...prev, { product, quantity }];
    });
    logEvent('cart_add', `/products/${product.slug}`, product.id);
    setCartOpen(true);
  }

  function handleReorderOrder(order: Partial<Order>) {
    if (!storefront || !order.items || order.items.length === 0) return;
    const catalogMap = new Map(storefront.products.map((p) => [p.id, p]));
    const matchedEntries: CartEntry[] = [];
    for (const item of order.items) {
      const prod = catalogMap.get(item.productId);
      if (prod && prod.active) {
        matchedEntries.push({ product: prod, quantity: Math.max(1, item.quantity) });
      }
    }
    if (matchedEntries.length === 0) return;

    setCart((prev) => {
      const next = [...prev];
      for (const entry of matchedEntries) {
        const idx = next.findIndex((e) => e.product.id === entry.product.id);
        if (idx >= 0) {
          next[idx] = { ...next[idx], quantity: next[idx].quantity + entry.quantity };
        } else {
          next.push(entry);
        }
      }
      return next;
    });
    if (order.deliveryZoneId) {
      setPreselectZoneId(order.deliveryZoneId);
    }
    setCartOpen(true);
  }

  function handleUpdateQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((e) =>
          e.product.id === productId ? { ...e, quantity: Math.max(0, e.quantity + delta) } : e
        )
        .filter((e) => e.quantity > 0)
    );
  }

  function handleRemoveItem(productId: string) {
    setCart((prev) => prev.filter((e) => e.product.id !== productId));
  }

  function handleSelectProduct(product: Product) {
    setSelectedProduct(product);
    logEvent('product_view', `/products/${product.slug}`, product.id);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('product', product.slug);
      window.history.replaceState({}, '', url.toString());
    }
  }

  function handleCloseProductModal() {
    setSelectedProduct(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('product');
      window.history.replaceState({}, '', url.toString());
    }
  }

  function handleOrderCreated(_order: Order) {
    // Refresh catalog stock quietly if needed
  }

  function handleTrackOrderJump(code: string) {
    setTrackedOrderCode(code);
    const el = document.getElementById('track-order');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  function handleReviewAdded(review: ProductReview) {
    setStorefront((prev) =>
      prev
        ? {
            ...prev,
            reviews: [review, ...(prev.reviews ?? [])],
          }
        : prev
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F4] px-4">
        <div className="text-center">
          <p className="font-display text-2xl font-semibold text-[#143326]">
            Supreme Talented Spiritual Home
          </p>
          <p className="mt-2 text-sm text-[#16241D]/65">Loading herbal catalog...</p>
        </div>
      </div>
    );
  }

  if (loadError || !storefront) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F4] px-4">
        <div className="w-full max-w-md rounded-lg border border-[#143326]/15 bg-white p-6 text-center shadow-sm">
          <p className="font-display text-lg font-semibold text-[#143326]">Connection Issue</p>
          <p className="mt-2 text-sm text-[#16241D]/70">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadStorefront()}
            className="mt-4 rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Retry Connection
          </button>
          {!hasBakedBackendUrl() && isCapacitorNative() && (
            <BackendConnectCard onConnected={() => void loadStorefront()} />
          )}
        </div>
        <AppUpdateManager
          target="customer"
          manualCheckTick={updateCheckTick}
          onVersionResolved={setAppVersionLabel}
        />
      </div>
    );
  }

  return (
    <>
      <StorefrontView
        settings={storefront.settings}
        categories={storefront.categories ?? []}
        products={storefront.products}
        deliveryZones={storefront.deliveryZones}
        faqs={storefront.faqs}
        gallery={storefront.gallery}
        reviews={storefront.reviews ?? []}
        cart={cart}
        lang={lang}
        savedIds={savedIds}
        vapidPublicKey={storefront.vapidPublicKey}
        offlineCachedAt={offlineCachedAt}
        onLanguageChange={handleLanguageChange}
        onToggleSaved={handleToggleSaved}
        onOpenSavedDrawer={() => setSavedDrawerOpen(true)}
        onOpenCart={(zoneId) => {
          if (zoneId) setPreselectZoneId(zoneId);
          setCartOpen(true);
        }}
        onAddToCart={handleAddToCart}
        onReorderOrder={handleReorderOrder}
        onPrintOrder={(order) => setPrintTargetOrder(order)}
        onSelectProduct={handleSelectProduct}
        onWhatsAppClick={(productId) => logEvent('whatsapp_click', '/', productId)}
        trackedOrderCode={trackedOrderCode}
        appVersionLabel={appVersionLabel}
        onCheckAppUpdate={() => setUpdateCheckTick((t) => t + 1)}
      />

      <ProductDetailModal
        key={selectedProduct?.id ?? 'none'}
        product={selectedProduct}
        reviews={storefront.reviews ?? []}
        whatsappNumber={storefront.settings.whatsappNumber}
        lang={lang}
        isSaved={Boolean(selectedProduct && savedIds.includes(selectedProduct.id))}
        onToggleSave={handleToggleSaved}
        onClose={handleCloseProductModal}
        onAddToCart={handleAddToCart}
        onWhatsAppClick={(productId) => logEvent('whatsapp_click', '/pdp', productId)}
        onReviewAdded={handleReviewAdded}
      />

      <SavedRemediesDrawer
        open={savedDrawerOpen}
        products={savedProducts}
        lang={lang}
        onClose={() => setSavedDrawerOpen(false)}
        onSelectProduct={handleSelectProduct}
        onMoveToBag={(product) => handleAddToCart(product, 1)}
        onRemoveSaved={handleToggleSaved}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        deliveryZones={storefront.deliveryZones}
        whatsappNumber={storefront.settings.whatsappNumber}
        lang={lang}
        preselectedZoneId={preselectZoneId}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onOrderCreated={handleOrderCreated}
        onTrackOrder={handleTrackOrderJump}
        onPrintOrder={(order) => setPrintTargetOrder(order)}
      />

      <PrintReceiptModal
        order={printTargetOrder}
        settings={storefront.settings}
        allowWaybillToggle={false}
        onClose={() => setPrintTargetOrder(null)}
      />

      <StorefrontAssistant
        lang={lang}
        settings={storefront.settings}
        onLanguageChange={handleLanguageChange}
        onSelectProduct={handleSelectProduct}
        onAddToCart={handleAddToCart}
      />

      <AppUpdateManager
        target="customer"
        manualCheckTick={updateCheckTick}
        onVersionResolved={setAppVersionLabel}
      />

      <OfflineIndicator />
    </>
  );
}
