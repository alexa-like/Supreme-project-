import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  Leaf,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  CategoryItem,
  DeliveryZone,
  FaqItem,
  GalleryItem,
  LanguageCode,
  Order,
  Product,
  ProductCategory,
  ProductReview,
  StoreSettings,
} from '../../types/domain';
import {
  computeProductRatingStats,
  DELIVERY_REGION_OPTIONS,
  estimateDeliveryZoneByRegion,
  filterAndSortProducts,
  formatNaira,
  normalizeWhatsAppNumber,
} from '../../utils/commerce';
import { pickLocalized, STOREFRONT_COPY } from '../../utils/i18n';
import { apiUrl, mediaUrl } from '../../utils/api';
import { subscribeToWebPush } from '../../utils/pushClient';
import { PWAInstallButton } from '../PWAInstallButton';
import type { CartEntry } from './CartDrawer';
import { OrderTimelineCard } from './OrderTimelineCard';

interface StorefrontViewProps {
  settings: StoreSettings;
  categories: CategoryItem[];
  products: Product[];
  deliveryZones: DeliveryZone[];
  faqs: FaqItem[];
  gallery: GalleryItem[];
  reviews: ProductReview[];
  cart: CartEntry[];
  lang: LanguageCode;
  savedIds: string[];
  vapidPublicKey?: string;
  offlineCachedAt?: string | null;
  onLanguageChange: (lang: LanguageCode) => void;
  onToggleSaved: (productId: string) => void;
  onOpenSavedDrawer: () => void;
  onOpenCart: (preselectZoneId?: string) => void;
  onAddToCart: (product: Product, quantity: number) => void;
  onReorderOrder: (order: Partial<Order>) => void;
  onPrintOrder: (order: Partial<Order>) => void;
  onSelectProduct: (product: Product) => void;
  onWhatsAppClick: (productId?: string) => void;
  trackedOrderCode?: string;
  appVersionLabel?: string;
  onCheckAppUpdate?: () => void;
}

function ProductCardImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#EFECE4] to-[#E3DDD0] p-6 text-center">
        <Leaf className="h-8 w-8 text-[#143326]/50" aria-hidden="true" />
        <span className="mt-2 text-xs font-medium text-[#143326]/70">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={mediaUrl(src)}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );
}

export function StorefrontView({
  settings,
  categories,
  products,
  deliveryZones,
  faqs,
  gallery,
  reviews,
  cart,
  lang,
  savedIds,
  vapidPublicKey,
  offlineCachedAt,
  onLanguageChange,
  onToggleSaved,
  onOpenSavedDrawer,
  onOpenCart,
  onAddToCart,
  onReorderOrder,
  onPrintOrder,
  onSelectProduct,
  onWhatsAppClick,
  trackedOrderCode,
  appVersionLabel,
  onCheckAppUpdate,
}: StorefrontViewProps) {
  const copy = STOREFRONT_COPY[lang];
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'name'>('featured');

  // Delivery Zone quick estimator state
  const [estimatorRegion, setEstimatorRegion] = useState('');
  const estimatedZone = useMemo(
    () => (estimatorRegion ? estimateDeliveryZoneByRegion(estimatorRegion, deliveryZones) : null),
    [estimatorRegion, deliveryZones]
  );

  // Order Tracker + Returning Customer Order History state
  const [trackerTab, setTrackerTab] = useState<'code' | 'history'>('code');
  const [trackInput, setTrackInput] = useState(trackedOrderCode || '');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const [trackedOrder, setTrackedOrder] = useState<Partial<Order> | null>(null);
  const [pushMessage, setPushMessage] = useState<string | null>(null);

  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupCode, setLookupCode] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [pastOrders, setPastOrders] = useState<Partial<Order>[]>([]);
  const [verifiedCustomerName, setVerifiedCustomerName] = useState<string | null>(null);

  // Consultation form state
  const [consultName, setConsultName] = useState('');
  const [consultPhone, setConsultPhone] = useState('');
  const [consultCategory, setConsultCategory] = useState<ProductCategory>(
    categories[0]?.name ?? 'Healing'
  );
  const [consultWindow, setConsultWindow] = useState('Morning (8am – 12pm)');
  const [consultSummary, setConsultSummary] = useState('');
  const [consultSubmitting, setConsultSubmitting] = useState(false);
  const [consultSuccess, setConsultSuccess] = useState<string | null>(null);
  const [consultError, setConsultError] = useState<string | null>(null);

  // FAQ accordion state
  const [openFaqId, setOpenFaqId] = useState<string | null>(faqs[0]?.id ?? null);

  // Auto-fetch if deep-linked via ?track=CODE
  useEffect(() => {
    if (!trackedOrderCode) return;
    setTrackInput(trackedOrderCode);
    setTrackerTab('code');
    setTrackingLoading(true);
    fetch(apiUrl(`/api/orders/track/${encodeURIComponent(trackedOrderCode)}`))
      .then(async (res) => {
        const data = await res.json();
        if (res.ok) {
          setTrackedOrder(data);
          setTrackingError(null);
        } else {
          setTrackingError(data.error || 'Order not found.');
        }
      })
      .catch(() => setTrackingError('Unable to check order status right now.'))
      .finally(() => setTrackingLoading(false));
  }, [trackedOrderCode]);

  const cartCount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart]
  );

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  const visibleProducts = useMemo(
    () =>
      filterAndSortProducts(products, {
        category: selectedCategory,
        query: searchQuery,
        sort: sortBy,
      }),
    [products, selectedCategory, searchQuery, sortBy]
  );

  const waBase = `https://wa.me/${normalizeWhatsAppNumber(settings.whatsappNumber)}`;

  async function handleTrackOrder(e: FormEvent) {
    e.preventDefault();
    const code = trackInput.trim();
    if (!code) return;
    setTrackingLoading(true);
    setTrackingError(null);
    setTrackedOrder(null);
    setPushMessage(null);
    try {
      const res = await fetch(apiUrl(`/api/orders/track/${encodeURIComponent(code)}`));
      const data = await res.json();
      if (!res.ok) {
        setTrackingError(data.error || 'Order not found.');
        return;
      }
      setTrackedOrder(data);
    } catch {
      setTrackingError('Unable to check order status right now.');
    } finally {
      setTrackingLoading(false);
    }
  }

  async function handleLookupPastOrders(e: FormEvent) {
    e.preventDefault();
    setLookupError(null);
    setPastOrders([]);
    setVerifiedCustomerName(null);
    setLookupLoading(true);
    try {
      const res = await fetch(apiUrl('/api/orders/lookup'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: lookupPhone,
          trackingCode: lookupCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || 'Verification failed.');
        return;
      }
      setVerifiedCustomerName(data.customerName);
      setPastOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setLookupError('Unable to verify your orders right now.');
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleEnableOrderPush(order: Partial<Order>) {
    const result = await subscribeToWebPush({
      vapidPublicKey,
      trackingCode: order.trackingCode,
      customerPhone: lookupPhone || undefined,
    });
    setPushMessage(result.message);
  }

  async function handleConsultationSubmit(e: FormEvent) {
    e.preventDefault();
    setConsultError(null);
    setConsultSuccess(null);
    setConsultSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/consultations'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: consultName,
          customerPhone: consultPhone,
          category: consultCategory,
          preferredWindow: consultWindow,
          concernSummary: consultSummary,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setConsultError(data.error || 'Could not submit consultation.');
        return;
      }
      setConsultSuccess(
        `Consultation request received for ${data.customerName}. Our Ogbomoso practitioner will reach out via WhatsApp during your ${data.preferredWindow} window.`
      );
      setConsultName('');
      setConsultPhone('');
      setConsultSummary('');
    } catch {
      setConsultError('Network error submitting request. Please try again.');
    } finally {
      setConsultSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#16241D]">
      {/* Slim non-sticky announcement bar */}
      {!bannerDismissed && settings.announcementText && (
        <div className="no-print flex h-9 items-center justify-between bg-[#143326] px-4 text-xs text-[#FAF8F4] sm:px-6">
          <div className="mx-auto flex items-center gap-3 truncate">
            <span className="truncate">{settings.announcementText}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="ml-2 shrink-0 rounded p-1 text-[#FAF8F4]/75 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Strict 3-Zone Top Bar */}
      <header className="no-print sticky top-0 z-40 border-b border-[#143326]/10 bg-[#FAF8F4]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          {/* Zone 1: Single-line Wordmark */}
          <a
            href="#top"
            className="font-display text-lg font-semibold tracking-tight text-[#143326] whitespace-nowrap shrink-0 sm:text-xl"
          >
            Supreme Talented
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-6 text-sm font-medium text-[#16241D]/75 md:flex">
            <a href="#catalog" className="hover:text-[#143326] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              {copy.navCatalog}
            </a>
            <a href="#delivery" className="hover:text-[#143326] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              {copy.navDelivery}
            </a>
            <a href="#consultations" className="hover:text-[#143326] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              {copy.navConsultations}
            </a>
            <a href="#track-order" className="hover:text-[#143326] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              {copy.navTrackOrder}
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenCart()}
              aria-label={`Open shopping bag with ${cartCount} items`}
              className="inline-flex items-center gap-2 rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1B4332] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono-num">
                {copy.bagLabel} ({cartCount})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#143326]/15 text-[#143326] md:hidden cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav aria-label="Mobile navigation" className="border-t border-[#143326]/10 bg-[#FAF8F4] px-4 py-3 md:hidden">
            <div className="flex flex-col gap-2 text-sm font-medium text-[#143326]">
              <a href="#catalog" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                {copy.navCatalog}
              </a>
              <a href="#delivery" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                {copy.navDelivery}
              </a>
              <a href="#consultations" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                {copy.navConsultations}
              </a>
              <a href="#track-order" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                {copy.navTrackOrder}
              </a>
              {onCheckAppUpdate && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onCheckAppUpdate();
                  }}
                  className="inline-flex items-center gap-2 py-1.5 text-left text-sm font-medium text-[#143326] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Check for App Updates{appVersionLabel ? ` (${appVersionLabel})` : ''}
                  </span>
                </button>
              )}
            </div>
          </nav>
        )}
      </header>

      <main id="top" className="no-print">
        {offlineCachedAt && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900">
            Viewing cached catalog snapshot from {new Date(offlineCachedAt).toLocaleString('en-NG')}.
          </div>
        )}

        {/* SECTION 1: Hero Split Showcase */}
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-8 sm:px-6 lg:pt-12">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-medium tracking-wide text-[#8C5B18]">
                {copy.heroEyebrow}
              </p>
              <h1 className="headline-balance mt-3 font-display text-[clamp(2.25rem,4vw,3.6rem)] font-semibold leading-[1.08] tracking-tight text-[#143326]">
                {copy.heroTitle}
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-[#16241D]/75">
                {copy.heroSubtitle}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a
                  href="#catalog"
                  className="inline-flex items-center gap-2 rounded-md bg-[#143326] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#1B4332] whitespace-nowrap shrink-0"
                >
                  {copy.heroExplore}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href={`${waBase}?text=${encodeURIComponent('Hello Supreme Talented Spiritual Home, I would like guidance on choosing a remedy.')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onWhatsAppClick()}
                  className="inline-flex items-center gap-2 rounded-md border border-[#143326]/25 bg-white px-5 py-3 text-sm font-semibold text-[#143326] transition hover:bg-[#F2EFE8] whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  {copy.heroWhatsapp}
                </a>
                <PWAInstallButton />
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-72 overflow-hidden rounded-lg border border-[#143326]/10 bg-[#EFECE4] sm:h-96 lg:h-full lg:min-h-[400px]">
                <img
                  src="/src/assets/images/hero_botanical_apothecary_1797360489986.jpg"
                  alt="Supreme Talented Spiritual Home traditional herbal infusions, roots, and botanical preparations"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Full-width 4-column craft strip below hero */}
          <div className="mt-8 grid grid-cols-2 gap-4 border-y border-[#143326]/12 py-5 lg:grid-cols-4 lg:gap-8">
            <div>
              <p className="text-sm font-semibold text-[#143326]">{copy.trust1Title}</p>
              <p className="mt-0.5 text-xs text-[#16241D]/65">{copy.trust1Sub}</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-[#143326]">{copy.trust2Title}</p>
              <p className="mt-0.5 text-xs text-[#16241D]/65">{copy.trust2Sub}</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-[#143326]">{copy.trust3Title}</p>
              <p className="mt-0.5 text-xs text-[#16241D]/65">{copy.trust3Sub}</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-[#143326]">{copy.trust4Title}</p>
              <p className="mt-0.5 text-xs text-[#16241D]/65">{copy.trust4Sub}</p>
            </div>
          </div>
        </section>

        {/* SECTION 2: Filterable Herbal Catalog */}
        <section id="catalog" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="flex flex-col justify-between gap-4 border-b border-[#143326]/12 pb-6 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#8C5B18]">{copy.catalogEyebrow}</p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#143326]">
                {copy.catalogTitle}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Bilingual EN | YO toggle + Saved Wishlist Drawer trigger inside catalog utility toolbar */}
              <div
                role="group"
                aria-label="Language selector"
                className="inline-flex items-center rounded-md border border-[#143326]/20 bg-white p-0.5 text-xs font-semibold"
              >
                <Globe className="ml-2 mr-1 h-3.5 w-3.5 text-[#143326]/65" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => onLanguageChange('en')}
                  aria-pressed={lang === 'en'}
                  className={`rounded px-2 py-1.5 cursor-pointer ${
                    lang === 'en' ? 'bg-[#143326] text-white' : 'text-[#143326]/75 hover:text-[#143326]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => onLanguageChange('yo')}
                  aria-pressed={lang === 'yo'}
                  className={`rounded px-2 py-1.5 cursor-pointer ${
                    lang === 'yo' ? 'bg-[#143326] text-white' : 'text-[#143326]/75 hover:text-[#143326]'
                  }`}
                >
                  YO
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenSavedDrawer}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-xs font-semibold text-[#143326] transition hover:bg-[#F2EFE8] cursor-pointer"
              >
                <Bookmark className="h-3.5 w-3.5 text-[#8C5B18]" aria-hidden="true" />
                <span className="font-mono-num">
                  {copy.savedLabel} ({savedIds.length})
                </span>
              </button>

              <div className="relative flex-1 sm:flex-initial">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#16241D]/45" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={copy.searchPlaceholder}
                  aria-label={copy.searchPlaceholder}
                  className="w-full rounded-md border border-[#143326]/20 bg-white py-2 pl-9 pr-3 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none sm:w-56"
                />
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label="Sort products"
                className="rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
              >
                <option value="featured">{copy.sortFeatured}</option>
                <option value="price-asc">{copy.sortLowHigh}</option>
                <option value="price-desc">{copy.sortHighLow}</option>
                <option value="name">{copy.sortName}</option>
              </select>
            </div>
          </div>

          {/* Interactive Dynamic Category Filter Tabs */}
          <div className="mt-5 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Product categories">
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'All'}
              onClick={() => setSelectedCategory('All')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'All'
                  ? 'bg-[#143326] text-white'
                  : 'bg-[#F2EFE8] text-[#16241D]/75 hover:bg-[#E7E2D6] hover:text-[#143326]'
              }`}
            >
              {copy.categoryAll}
            </button>
            {categories.map((cat) => {
              const active = selectedCategory === cat.name;
              const label = pickLocalized(cat.name, cat.nameYo, lang);
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat.name)}
                  className={`rounded-md px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#143326] text-white'
                      : 'bg-[#F2EFE8] text-[#16241D]/75 hover:bg-[#E7E2D6] hover:text-[#143326]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Uniform 3-Column Product Grid */}
          {visibleProducts.length === 0 ? (
            <div className="mt-8 rounded-lg border border-[#143326]/12 bg-white p-12 text-center">
              <p className="font-display text-lg font-medium text-[#143326]">
                No remedies matched "{searchQuery}"
              </p>
              <p className="mt-1 text-sm text-[#16241D]/65">
                Clear your search or choose another category to browse all available preparations.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                className="mt-4 rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {visibleProducts.map((product) => {
                const displayName = pickLocalized(product.name, product.nameYo, lang);
                const displayDescription = pickLocalized(product.description, product.descriptionYo, lang);
                const isSaved = savedSet.has(product.id);
                return (
                  <article
                    key={product.id}
                    className="group flex flex-col overflow-hidden rounded-lg border border-[#143326]/12 bg-white transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F2EFE8]">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="h-full w-full text-left cursor-pointer"
                      >
                        <ProductCardImage src={product.imageUrl} alt={displayName} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSaved(product.id)}
                        aria-label={isSaved ? `Remove ${displayName} from saved` : `Save ${displayName}`}
                        aria-pressed={isSaved}
                        className={`absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-xs transition cursor-pointer ${
                          isSaved
                            ? 'border-[#143326] bg-[#143326] text-white'
                            : 'border-[#143326]/15 bg-white/90 text-[#143326] hover:bg-white'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                      </button>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-[#16241D]/60">
                          <span className="uppercase tracking-wide">
                            {product.category} · {product.sizeLabel}
                          </span>
                          {(product.trending || product.featured) && (
                            <span className="font-semibold text-[#8C5B18]">
                              {product.trending ? 'Trending' : 'Featured'}
                            </span>
                          )}
                        </div>

                        <h3 className="mt-2 font-display text-lg font-semibold text-[#143326]">
                          <button
                            type="button"
                            onClick={() => onSelectProduct(product)}
                            className="text-left hover:underline cursor-pointer"
                          >
                            {displayName}
                          </button>
                        </h3>

                        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#16241D]/70">
                          {displayDescription}
                        </p>

                        {(() => {
                          const stats = computeProductRatingStats(
                            reviews.filter((r) => r.productId === product.id)
                          );
                          if (stats.reviewCount === 0) return null;
                          return (
                            <button
                              type="button"
                              onClick={() => onSelectProduct(product)}
                              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#16241D]/70 hover:text-[#143326] cursor-pointer"
                            >
                              <Star className="h-3.5 w-3.5 fill-[#C89342] text-[#C89342]" aria-hidden="true" />
                              <span className="font-mono-num">
                                {stats.averageRating.toFixed(1)} ({stats.reviewCount})
                              </span>
                            </button>
                          );
                        })()}
                      </div>

                      <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#143326]/10 pt-4">
                        <span className="font-mono-num text-base font-semibold text-[#143326]">
                          {formatNaira(product.price)}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectProduct(product)}
                            className="rounded-md border border-[#143326]/20 px-3 py-1.5 text-xs font-semibold text-[#143326] transition hover:bg-[#F2EFE8] whitespace-nowrap cursor-pointer"
                          >
                            {copy.detailsBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddToCart(product, 1)}
                            className="rounded-md bg-[#143326] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1B4332] whitespace-nowrap cursor-pointer"
                          >
                            {copy.addToBagBtn}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION 3: Delivery Zones, Order Tracker & Consultation Booking */}
        <section id="delivery" className="border-t border-[#143326]/10 bg-[#F2EFE8]/60 py-14">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12">
            {/* Left: Delivery Table + State Estimator + Order Tracker */}
            <div className="space-y-8 lg:col-span-6">
              <div>
                <p className="text-xs font-medium tracking-wide text-[#8C5B18]">
                  {copy.deliveryEyebrow}
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-[#143326]">
                  {copy.deliveryTitle}
                </h2>
                <p className="mt-2 text-sm text-[#16241D]/75">
                  {copy.deliverySub}
                </p>

                {/* Nigerian State & International Delivery Fee Estimator */}
                <div className="mt-4 rounded-lg border border-[#143326]/12 bg-white p-4">
                  <label htmlFor="delivery-estimator" className="block text-xs font-semibold text-[#143326]">
                    {copy.estimatorLabel}
                  </label>
                  <select
                    id="delivery-estimator"
                    value={estimatorRegion}
                    onChange={(e) => setEstimatorRegion(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-[#143326]/20 bg-[#FAF8F4] px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                  >
                    <option value="">{copy.estimatorPlaceholder}</option>
                    {DELIVERY_REGION_OPTIONS.map((opt) => (
                      <option key={opt.label} value={opt.label}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {estimatedZone && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-700/20 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-[#143326]">{estimatedZone.name}</p>
                        <p className="text-[#16241D]/70">ETA: {estimatedZone.eta}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num text-sm font-bold text-[#143326]">
                          {formatNaira(estimatedZone.fee)}
                        </span>
                        {cart.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenCart(estimatedZone.id)}
                            className="rounded bg-[#143326] px-2.5 py-1 font-semibold text-white hover:bg-[#1B4332] cursor-pointer"
                          >
                            Apply in Bag
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-5 overflow-hidden rounded-lg border border-[#143326]/12 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#143326]/10 bg-[#FAF8F4] text-xs font-semibold text-[#143326]">
                      <tr>
                        <th className="px-4 py-3">Destination Zone</th>
                        <th className="px-4 py-3">Estimated ETA</th>
                        <th className="px-4 py-3 text-right">Fee</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#143326]/10">
                      {deliveryZones.map((zone) => (
                        <tr key={zone.id}>
                          <td className="px-4 py-3 font-medium text-[#16241D]">{zone.name}</td>
                          <td className="px-4 py-3 text-[#16241D]/70">{zone.eta}</td>
                          <td className="px-4 py-3 text-right font-mono-num font-semibold text-[#143326]">
                            {formatNaira(zone.fee)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Order Tracker + Returning Customer History */}
              <div id="track-order" className="rounded-lg border border-[#143326]/12 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[#143326]">
                    <Truck className="h-5 w-5" aria-hidden="true" />
                    <h3 className="font-display text-xl font-semibold">{copy.trackerTitle}</h3>
                  </div>

                  <div className="inline-flex rounded-md border border-[#143326]/15 bg-[#FAF8F4] p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setTrackerTab('code')}
                      className={`rounded px-2.5 py-1 cursor-pointer ${
                        trackerTab === 'code' ? 'bg-[#143326] text-white' : 'text-[#143326]/75'
                      }`}
                    >
                      {copy.trackerTabCode}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrackerTab('history')}
                      className={`rounded px-2.5 py-1 cursor-pointer ${
                        trackerTab === 'history' ? 'bg-[#143326] text-white' : 'text-[#143326]/75'
                      }`}
                    >
                      {copy.trackerTabHistory}
                    </button>
                  </div>
                </div>

                <p className="mt-1.5 text-sm text-[#16241D]/70">{copy.trackerSub}</p>

                {trackerTab === 'code' ? (
                  <>
                    <form onSubmit={handleTrackOrder} className="mt-4 flex gap-2">
                      <input
                        type="text"
                        value={trackInput}
                        onChange={(e) => setTrackInput(e.target.value)}
                        placeholder="Enter tracking code (e.g. ST-482910)"
                        aria-label="Order tracking code"
                        className="flex-1 rounded-md border border-[#143326]/20 bg-[#FAF8F4] px-3 py-2 font-mono-num text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={trackingLoading}
                        className="rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] whitespace-nowrap cursor-pointer"
                      >
                        {trackingLoading ? 'Checking...' : copy.trackerBtn}
                      </button>
                    </form>

                    {trackingError && (
                      <p role="alert" className="mt-3 text-xs font-medium text-red-700">
                        {trackingError}
                      </p>
                    )}

                    {trackedOrder && (
                      <OrderTimelineCard
                        order={trackedOrder}
                        lang={lang}
                        copy={copy}
                        onPrintReceipt={onPrintOrder}
                        onReorder={onReorderOrder}
                        onEnablePush={handleEnableOrderPush}
                        pushMessage={pushMessage}
                      />
                    )}
                  </>
                ) : (
                  <div className="mt-4 space-y-4">
                    <form onSubmit={handleLookupPastOrders} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <input
                        type="tel"
                        required
                        value={lookupPhone}
                        onChange={(e) => setLookupPhone(e.target.value)}
                        placeholder="Phone (e.g. 08051122334)"
                        aria-label="Phone number for order history"
                        className="rounded-md border border-[#143326]/20 bg-[#FAF8F4] px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none sm:col-span-5"
                      />
                      <input
                        type="text"
                        required
                        value={lookupCode}
                        onChange={(e) => setLookupCode(e.target.value)}
                        placeholder="Any Tracking Code (ST-...)"
                        aria-label="Verification tracking code"
                        className="rounded-md border border-[#143326]/20 bg-[#FAF8F4] px-3 py-2 font-mono-num text-sm text-[#16241D] focus:border-[#143326] focus:outline-none sm:col-span-4"
                      />
                      <button
                        type="submit"
                        disabled={lookupLoading}
                        className="rounded-md bg-[#143326] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] sm:col-span-3 cursor-pointer"
                      >
                        {lookupLoading ? 'Verifying...' : copy.lookupBtn}
                      </button>
                    </form>

                    {lookupError && (
                      <p role="alert" className="text-xs font-medium text-red-700">
                        {lookupError}
                      </p>
                    )}

                    {verifiedCustomerName && (
                      <div className="space-y-3">
                        <p className="text-xs font-semibold text-emerald-800">
                          Verified for {verifiedCustomerName} · {pastOrders.length}{' '}
                          {pastOrders.length === 1 ? 'order' : 'orders'} found
                        </p>
                        {pastOrders.map((ord) => (
                          <OrderTimelineCard
                            key={ord.trackingCode}
                            order={ord}
                            lang={lang}
                            copy={copy}
                            onPrintReceipt={onPrintOrder}
                            onReorder={onReorderOrder}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Consultation Request Form */}
            <div id="consultations" className="lg:col-span-6">
              <div className="rounded-lg border border-[#143326]/12 bg-white p-6 sm:p-8">
                <div className="flex items-center gap-2 text-[#8C5B18]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span className="text-xs font-semibold tracking-wide">
                    {copy.consultEyebrow}
                  </span>
                </div>
                <h2 className="mt-1 font-display text-2xl font-semibold text-[#143326]">
                  {copy.consultTitle}
                </h2>
                <p className="mt-2 text-sm text-[#16241D]/75">
                  {copy.consultSub}
                </p>

                {consultSuccess && (
                  <div role="status" className="mt-4 flex items-start gap-2 rounded-md border border-emerald-700/20 bg-emerald-50 p-3.5 text-sm text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{consultSuccess}</span>
                  </div>
                )}
                {consultError && (
                  <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                    {consultError}
                  </p>
                )}

                <form onSubmit={handleConsultationSubmit} className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="consult-name" className="block text-xs font-semibold text-[#16241D]/80">
                        Your Name
                      </label>
                      <input
                        id="consult-name"
                        type="text"
                        required
                        value={consultName}
                        onChange={(e) => setConsultName(e.target.value)}
                        placeholder="Full name"
                        className="mt-1 w-full rounded-md border border-[#143326]/20 bg-[#FAF8F4] px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="consult-phone" className="block text-xs font-semibold text-[#16241D]/80">
                        WhatsApp Number
                      </label>
                      <input
                        id="consult-phone"
                        type="tel"
                        required
                        value={consultPhone}
                        onChange={(e) => setConsultPhone(e.target.value)}
                        placeholder="0803..."
                        className="mt-1 w-full rounded-md border border-[#143326]/20 bg-[#FAF8F4] px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="consult-category" className="block text-xs font-semibold text-[#16241D]/80">
                        Focus Area
                      </label>
                      <select
                        id="consult-category"
                        value={consultCategory}
                        onChange={(e) => setConsultCategory(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#143326]/20 bg-[#FAF8F4] px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.name}>
                            {pickLocalized(c.name, c.nameYo, lang)}
                          </option>
                        ))}
                        <option value="General Wellness">General Wellness</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="consult-window" className="block text-xs font-semibold text-[#16241D]/80">
                        Preferred Callback Window
                      </label>
                      <select
                        id="consult-window"
                        value={consultWindow}
                        onChange={(e) => setConsultWindow(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#143326]/20 bg-[#FAF8F4] px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                      >
                        <option value="Morning (8am – 12pm)">Morning (8am – 12pm)</option>
                        <option value="Afternoon (12pm – 4pm)">Afternoon (12pm – 4pm)</option>
                        <option value="Evening (4pm – 8pm)">Evening (4pm – 8pm)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="consult-summary" className="block text-xs font-semibold text-[#16241D]/80">
                      How Can We Help?
                    </label>
                    <textarea
                      id="consult-summary"
                      rows={3}
                      required
                      value={consultSummary}
                      onChange={(e) => setConsultSummary(e.target.value)}
                      placeholder="Share your wellness goals or product questions..."
                      className="mt-1 w-full rounded-md border border-[#143326]/20 bg-[#FAF8F4] px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={consultSubmitting}
                    className="w-full rounded-md bg-[#143326] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1B4332] disabled:opacity-60 cursor-pointer"
                  >
                    {consultSubmitting ? 'Submitting Request...' : copy.consultSubmit}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: Craft Gallery, FAQs & Verified Google Reviews Slot */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Gallery & Google Business Profile Slot */}
            <div className="space-y-6 lg:col-span-6">
              <div>
                <p className="text-xs font-medium tracking-wide text-[#8C5B18]">{copy.galleryEyebrow}</p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-[#143326]">
                  {copy.galleryTitle}
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {gallery.slice(0, 3).map((item) => (
                  <figure key={item.id} className="overflow-hidden rounded-lg border border-[#143326]/12 bg-white">
                    <div className="aspect-[4/3] bg-[#F2EFE8]">
                      <ProductCardImage src={item.mediaUrl} alt={item.title} />
                    </div>
                    <figcaption className="p-3">
                      <p className="text-xs font-semibold text-[#143326]">{item.title}</p>
                    </figcaption>
                  </figure>
                ))}
              </div>

              <div className="rounded-lg border border-[#143326]/12 bg-white p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#143326]">
                      Google Business Profile Reviews
                    </h3>
                    <p className="mt-1 text-xs text-[#16241D]/70">
                      {settings.googleReviewsEnabled
                        ? `Connected to Google Place ID ${settings.googlePlaceId || '/g/11nvgx1lq_'}`
                        : `Linked to Supreme Talented (${settings.googlePlaceId || '/g/11nvgx1lq_'}) — verified Google reviews feed ready to activate from Admin Settings.`}
                    </p>
                  </div>
                  <a
                    href="https://share.google/XQIeNAkl9G4Zw03pp"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-md border border-[#143326]/20 px-3 py-1.5 text-xs font-semibold text-[#143326] hover:bg-[#F2EFE8] whitespace-nowrap shrink-0"
                  >
                    View Google Listing
                  </a>
                </div>
              </div>
            </div>

            {/* Frequently Asked Questions */}
            <div className="lg:col-span-6">
              <p className="text-xs font-medium tracking-wide text-[#8C5B18]">{copy.faqEyebrow}</p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#143326]">
                {copy.faqTitle}
              </h2>

              <div className="mt-5 divide-y divide-[#143326]/12 rounded-lg border border-[#143326]/12 bg-white">
                {faqs.map((faq) => {
                  const isOpen = openFaqId === faq.id;
                  return (
                    <div key={faq.id} className="px-5 py-4">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                        className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-[#143326] cursor-pointer"
                      >
                        <span>{faq.question}</span>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-[#143326]/60" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-[#143326]/60" />
                        )}
                      </button>
                      {isOpen && (
                        <p className="mt-2.5 text-sm leading-relaxed text-[#16241D]/75">
                          {faq.answer}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="no-print border-t border-[#143326]/12 bg-[#143326] text-[#FAF8F4]">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-12 sm:px-6 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="font-display text-xl font-semibold">{settings.businessName}</p>
            <p className="mt-1 text-xs text-[#FAF8F4]/70">
              Labelled by {settings.labelBrandName}
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#FAF8F4]/80">
              {settings.tagline}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <PWAInstallButton />
              {onCheckAppUpdate && (
                <button
                  type="button"
                  onClick={onCheckAppUpdate}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#FAF8F4]/25 bg-white/10 px-3 py-2 text-xs font-semibold text-[#FAF8F4] transition hover:bg-white/15 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Check for App Updates{appVersionLabel ? ` (${appVersionLabel})` : ''}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2.5 text-sm text-[#FAF8F4]/85 md:col-span-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#FAF8F4]/60">
              Ogbomoso Apothecary & Contact
            </p>
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#C89342]" aria-hidden="true" />
              <span>{settings.contactAddress}</span>
            </p>
            <p className="flex items-center gap-2">
              <Phone className="h-4 w-4 shrink-0 text-[#C89342]" aria-hidden="true" />
              <span>
                +{normalizeWhatsAppNumber(settings.whatsappNumber)}
                {settings.secondaryPhone ? ` / ${settings.secondaryPhone}` : ''}
              </span>
            </p>
            <p className="flex items-center gap-2">
              <Mail className="h-4 w-4 shrink-0 text-[#C89342]" aria-hidden="true" />
              <span>{settings.contactEmail}</span>
            </p>
            <p className="flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-[#C89342]" aria-hidden="true" />
              <span>{settings.businessHours}</span>
            </p>
          </div>

          <div className="space-y-2.5 text-sm text-[#FAF8F4]/85 md:col-span-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#FAF8F4]/60">
              Quick Access
            </p>
            <ul className="space-y-2">
              <li><a href="#catalog" className="hover:underline">{copy.navCatalog}</a></li>
              <li><a href="#delivery" className="hover:underline">{copy.navDelivery}</a></li>
              <li><a href="#consultations" className="hover:underline">{copy.navConsultations}</a></li>
              <li><a href="#track-order" className="hover:underline">{copy.navTrackOrder}</a></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 px-4 py-4 text-xs text-[#FAF8F4]/65 sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-2 sm:flex-row">
            <span>© {new Date().getFullYear()} {settings.businessName}. Ogbomoso, Nigeria.</span>
            <span>{copy.disclaimer}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
