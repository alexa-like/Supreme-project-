import { useCallback, useEffect, useState } from 'react';
import { AdminPortal } from './components/admin/AdminPortal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { CartDrawer, type CartEntry } from './components/storefront/CartDrawer';
import { ProductDetailModal } from './components/storefront/ProductDetailModal';
import { StorefrontView } from './components/storefront/StorefrontView';
import type { Order, Product, ProductReview, StorefrontPayload } from './types/domain';

export default function App() {
  const [view, setView] = useState<'storefront' | 'admin'>(() =>
    typeof window !== 'undefined' && window.location.hash === '#admin' ? 'admin' : 'storefront'
  );
  const [storefront, setStorefront] = useState<StorefrontPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [trackedOrderCode, setTrackedOrderCode] = useState<string | undefined>(undefined);

  // Admin Bearer token kept strictly in React memory (never persisted in localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const loadStorefront = useCallback(async () => {
    try {
      const res = await fetch('/api/storefront');
      if (!res.ok) throw new Error('Failed to load storefront');
      const data = (await res.json()) as StorefrontPayload;
      setStorefront(data);
      setLoadError(null);
    } catch {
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
      const isCapacitor =
        typeof window !== 'undefined' &&
        Boolean((window as unknown as { Capacitor?: unknown }).Capacitor);
      void fetch('/api/analytics/event', {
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
  }, [loadStorefront, logEvent]);

  useEffect(() => {
    const onHashChange = () => {
      setView(window.location.hash === '#admin' ? 'admin' : 'storefront');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  function navigateTo(nextView: 'storefront' | 'admin') {
    setView(nextView);
    if (typeof window !== 'undefined') {
      window.location.hash = nextView === 'admin' ? '#admin' : '';
    }
  }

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
  }

  function handleOrderCreated(_order: Order) {
    // Refresh catalog/orders quietly if needed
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
        <div className="max-w-md rounded-lg border border-[#143326]/15 bg-white p-6 text-center">
          <p className="font-display text-lg font-semibold text-[#143326]">Connection Issue</p>
          <p className="mt-2 text-sm text-[#16241D]/70">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadStorefront()}
            className="mt-4 rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {view === 'admin' ? (
        <AdminPortal
          adminToken={adminToken}
          onTokenChange={setAdminToken}
          onBackToStore={() => navigateTo('storefront')}
          onCatalogMutated={() => void loadStorefront()}
        />
      ) : (
        <StorefrontView
          settings={storefront.settings}
          products={storefront.products}
          deliveryZones={storefront.deliveryZones}
          faqs={storefront.faqs}
          gallery={storefront.gallery}
          reviews={storefront.reviews ?? []}
          cart={cart}
          onOpenCart={() => setCartOpen(true)}
          onAddToCart={handleAddToCart}
          onSelectProduct={handleSelectProduct}
          onOpenAdmin={() => navigateTo('admin')}
          onWhatsAppClick={(productId) => logEvent('whatsapp_click', '/', productId)}
          trackedOrderCode={trackedOrderCode}
        />
      )}

      <ProductDetailModal
        key={selectedProduct?.id ?? 'none'}
        product={selectedProduct}
        reviews={storefront.reviews ?? []}
        whatsappNumber={storefront.settings.whatsappNumber}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        onWhatsAppClick={(productId) => logEvent('whatsapp_click', '/pdp', productId)}
        onReviewAdded={handleReviewAdded}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        deliveryZones={storefront.deliveryZones}
        whatsappNumber={storefront.settings.whatsappNumber}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onOrderCreated={handleOrderCreated}
        onTrackOrder={handleTrackOrderJump}
      />

      <OfflineIndicator />
    </>
  );
}
