import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Database,
  ExternalLink,
  ImagePlus,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  Settings,
  Smartphone,
  Star,
  Trash2,
  Truck,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  AnalyticsSummary,
  Consultation,
  ConsultationStatus,
  DeliveryZone,
  FaqItem,
  GalleryItem,
  Order,
  OrderStatus,
  Product,
  ProductCategory,
  ProductReview,
  StoreSettings,
} from '../../types/domain';
import { formatNaira, normalizeWhatsAppNumber } from '../../utils/commerce';
import { SalesTrendChart } from './SalesTrendChart';

type AdminTab = 'overview' | 'products' | 'orders' | 'consultations' | 'content' | 'mobile';

interface AdminPortalProps {
  adminToken: string | null;
  onTokenChange: (token: string | null) => void;
  onBackToStore: () => void;
  onCatalogMutated: () => void;
}

interface AdminStatusResponse {
  authenticated: boolean;
  adminEmail: string | null;
  needsSetup: boolean;
  envManaged: boolean;
  storageMode: 'supabase' | 'local';
}

interface AdminOverviewResponse {
  products: Product[];
  orders: Order[];
  consultations: Consultation[];
  deliveryZones: DeliveryZone[];
  faqs: FaqItem[];
  gallery: GalleryItem[];
  reviews: ProductReview[];
  settings: StoreSettings;
  analytics: AnalyticsSummary;
  storageMode: 'supabase' | 'local';
}

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Dispatched',
  'Delivered',
  'Cancelled',
];

const CONSULTATION_STATUSES: ConsultationStatus[] = [
  'New',
  'Reviewed',
  'Scheduled',
  'Completed',
];

function statusStyle(status: string): string {
  switch (status) {
    case 'Delivered':
    case 'Completed':
    case 'Confirmed':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Dispatched':
    case 'Scheduled':
    case 'Reviewed':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Cancelled':
      return 'bg-red-50 text-red-800 border-red-200';
    default:
      return 'bg-slate-100 text-slate-800 border-slate-200';
  }
}

export function AdminPortal({
  adminToken,
  onTokenChange,
  onBackToStore,
  onCatalogMutated,
}: AdminPortalProps) {
  const [statusInfo, setStatusInfo] = useState<AdminStatusResponse | null>(null);
  const [authEmail, setAuthEmail] = useState('adebayoyekeen6@gmail.com');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  // Product editor state
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [pName, setPName] = useState('');
  const [pSubtitle, setPSubtitle] = useState('');
  const [pCategory, setPCategory] = useState<ProductCategory>('Healing');
  const [pPrice, setPPrice] = useState('25000');
  const [pSize, setPSize] = useState('750ml Bottle');
  const [pStock, setPStock] = useState('20');
  const [pImageUrl, setPImageUrl] = useState('/src/assets/images/product_hypertesb_elixir_1797360491527.jpg');
  const [pIndications, setPIndications] = useState('');
  const [pUsage, setPUsage] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pFeatured, setPFeatured] = useState(false);
  const [pTrending, setPTrending] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  // FAQ & Gallery quick-add
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [galleryTitle, setGalleryTitle] = useState('');
  const [galleryCaption, setGalleryCaption] = useState('');
  const [galleryUrl, setGalleryUrl] = useState('');

  // Settings form
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/status', {
        headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {},
      });
      const data = (await res.json()) as AdminStatusResponse;
      setStatusInfo(data);
    } catch {
      setAuthError('Unable to check admin server status.');
    }
  }, [adminToken]);

  const fetchOverview = useCallback(async () => {
    if (!adminToken) return;
    setLoadingOverview(true);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        onTokenChange(null);
        return;
      }
      const data = (await res.json()) as AdminOverviewResponse;
      setOverview(data);
      setSettingsDraft(data.settings);
    } catch {
      setActionBanner('Failed to refresh dashboard data.');
    } finally {
      setLoadingOverview(false);
    }
  }, [adminToken, onTokenChange]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    if (adminToken) {
      void fetchOverview();
    }
  }, [adminToken, fetchOverview]);

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    const endpoint = statusInfo?.needsSetup ? '/api/admin/claim' : '/api/admin/login';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: authEmail, password: authPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
        if (data.needsSetup) await fetchStatus();
        return;
      }
      setAuthPassword('');
      onTokenChange(data.token);
      await fetchStatus();
    } catch {
      setAuthError('Network error during authentication.');
    } finally {
      setAuthLoading(false);
    }
  }

  function openNewProductEditor() {
    setEditingProduct({});
    setPName('');
    setPSubtitle('');
    setPCategory('Healing');
    setPPrice('15000');
    setPSize('500ml Bottle');
    setPStock('25');
    setPImageUrl('/src/assets/images/product_hypertesb_elixir_1797360491527.jpg');
    setPIndications('');
    setPUsage('');
    setPDesc('');
    setPFeatured(false);
    setPTrending(false);
  }

  function openEditProductEditor(p: Product) {
    setEditingProduct(p);
    setPName(p.name);
    setPSubtitle(p.subtitle ?? '');
    setPCategory(p.category);
    setPPrice(String(p.price));
    setPSize(p.sizeLabel);
    setPStock(String(p.stockCount));
    setPImageUrl(p.imageUrl);
    setPIndications(p.indications.join(', '));
    setPUsage(p.usageGuide);
    setPDesc(p.description);
    setPFeatured(p.featured);
    setPTrending(p.trending);
  }

  async function handleImageUpload(e: ChangeEvent<HTMLInputElement>, target: 'product' | 'gallery') {
    const file = e.target.files?.[0];
    if (!file || !adminToken) return;
    setUploadingImage(true);
    setActionBanner(null);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ dataUrl: reader.result }),
        });
        const data = await res.json();
        if (!res.ok) {
          setActionBanner(data.error || 'Image upload failed.');
          return;
        }
        if (target === 'product') {
          setPImageUrl(data.url);
        } else {
          setGalleryUrl(data.url);
        }
        setActionBanner(
          `Image uploaded (${data.storage === 'supabase' ? 'Supabase Storage' : 'Server Storage'}).`
        );
      } catch {
        setActionBanner('Error uploading image.');
      } finally {
        setUploadingImage(false);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    if (!adminToken || !editingProduct) return;
    setSavingProduct(true);
    setActionBanner(null);

    const payload = {
      name: pName,
      subtitle: pSubtitle || undefined,
      category: pCategory,
      price: Number(pPrice),
      sizeLabel: pSize,
      stockCount: Number(pStock),
      imageUrl: pImageUrl,
      indications: pIndications,
      usageGuide: pUsage,
      description: pDesc,
      featured: pFeatured,
      trending: pTrending,
      active: true,
    };

    try {
      const isEdit = Boolean(editingProduct.id);
      const url = isEdit ? `/api/admin/products/${editingProduct.id}` : '/api/admin/products';
      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionBanner(data.error || 'Failed to save product.');
        return;
      }
      setEditingProduct(null);
      setActionBanner(isEdit ? 'Product updated and synced to storefront & mobile API.' : 'New product published to storefront & mobile API.');
      await fetchOverview();
      onCatalogMutated();
    } catch {
      setActionBanner('Network error saving product.');
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleDeleteProduct(id: string) {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/products/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) {
      setActionBanner('Product removed.');
      await fetchOverview();
      onCatalogMutated();
    }
  }

  async function handleOrderStatusChange(orderId: string, status: OrderStatus) {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setActionBanner(`Order updated to ${status}.`);
      await fetchOverview();
    }
  }

  async function handleConsultationStatusChange(id: string, status: ConsultationStatus) {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/consultations/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setActionBanner(`Consultation marked as ${status}.`);
      await fetchOverview();
    }
  }

  async function handleUpdateZone(zone: DeliveryZone, fee: number, eta: string) {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/delivery-zones/${zone.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ fee, eta, active: zone.active }),
    });
    if (res.ok) {
      setActionBanner(`Updated delivery zone ${zone.name}.`);
      await fetchOverview();
      onCatalogMutated();
    }
  }

  async function handleAddFaq(e: FormEvent) {
    e.preventDefault();
    if (!adminToken) return;
    const res = await fetch('/api/admin/faqs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ question: faqQuestion, answer: faqAnswer }),
    });
    if (res.ok) {
      setFaqQuestion('');
      setFaqAnswer('');
      setActionBanner('FAQ item added.');
      await fetchOverview();
      onCatalogMutated();
    }
  }

  async function handleDeleteFaq(id: string) {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/faqs/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) {
      await fetchOverview();
      onCatalogMutated();
    }
  }

  async function handleAddGallery(e: FormEvent) {
    e.preventDefault();
    if (!adminToken) return;
    const res = await fetch('/api/admin/gallery', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ title: galleryTitle, caption: galleryCaption, mediaUrl: galleryUrl }),
    });
    if (res.ok) {
      setGalleryTitle('');
      setGalleryCaption('');
      setGalleryUrl('');
      setActionBanner('Gallery photo published.');
      await fetchOverview();
      onCatalogMutated();
    }
  }

  async function handleDeleteReview(id: string) {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/reviews/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) {
      setActionBanner('Customer review removed.');
      await fetchOverview();
      onCatalogMutated();
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!adminToken || !settingsDraft) return;
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(settingsDraft),
    });
    if (res.ok) {
      setActionBanner('Store settings saved and synced.');
      await fetchOverview();
      onCatalogMutated();
    }
  }

  // Unauthenticated / First-Run Setup Gate
  if (!adminToken) {
    const needsSetup = statusInfo?.needsSetup ?? false;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-12">
        <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Storefront
            </button>
            <span className="text-xs font-medium text-slate-500">
              {statusInfo?.storageMode === 'supabase' ? 'Supabase Connected' : 'Local Preview Store'}
            </span>
          </div>

          <div className="mt-6 flex items-center gap-2.5 text-[#143326]">
            <Lock className="h-5 w-5" aria-hidden="true" />
            <h1 className="font-display text-2xl font-semibold">
              {needsSetup ? 'Initialize Admin Access' : 'Admin Operations Sign In'}
            </h1>
          </div>

          <p className="mt-2 text-sm text-slate-600">
            {needsSetup
              ? 'First-run setup: create your protected administrator password to manage Supreme Talented Spiritual Home products, orders, and analytics.'
              : 'Sign in with your administrator credentials to manage products, Supabase images, orders, and mobile sync.'}
          </p>

          {authError && (
            <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {authError}
            </p>
          )}

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700">
                Administrator Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#143326] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700">
                {needsSetup ? 'Create Admin Password (min 8 chars)' : 'Admin Password'}
              </label>
              <input
                id="admin-password"
                type="password"
                required
                minLength={needsSetup ? 8 : 1}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Enter secure password"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#143326] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-md bg-[#143326] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1B4332] disabled:opacity-60 cursor-pointer"
            >
              {authLoading
                ? 'Verifying...'
                : needsSetup
                  ? 'Claim Admin Access & Enter Dashboard'
                  : 'Sign In to Dashboard'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* 240px Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="border-b border-slate-200 px-5 py-4">
          <p className="font-display text-base font-semibold text-[#143326]">Supreme Talented</p>
          <p className="mt-0.5 text-xs text-slate-500">Operations Console</p>
        </div>

        <nav aria-label="Admin navigation" className="flex-1 space-y-1 p-3">
          {[
            { id: 'overview', label: 'Overview & Analytics', icon: LayoutDashboard },
            { id: 'products', label: 'Products & Storage', icon: Package },
            { id: 'orders', label: 'Orders & Dispatch', icon: Truck },
            { id: 'consultations', label: 'Consultations', icon: MessageSquare },
            { id: 'content', label: 'Delivery & Settings', icon: Settings },
            { id: 'mobile', label: 'Mobile APK & Sync', icon: Smartphone },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as AdminTab)}
                className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-[#143326] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-medium text-slate-700">
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{overview?.storageMode === 'supabase' ? 'Supabase PostgreSQL' : 'Local Preview Store'}</span>
          </div>
          <button
            type="button"
            onClick={onBackToStore}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            View Storefront
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 md:hidden cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Store
            </button>
            <p className="text-sm font-semibold text-slate-900">
              Admin / <span className="capitalize text-slate-500">{activeTab}</span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void fetchOverview()}
              disabled={loadingOverview}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => onTokenChange(null)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        {/* Mobile Tab Bar */}
        <div className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 md:hidden">
          {(['overview', 'products', 'orders', 'consultations', 'content', 'mobile'] as AdminTab[]).map(
            (tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`rounded px-3 py-1.5 text-xs font-semibold capitalize whitespace-nowrap cursor-pointer ${
                  activeTab === tab ? 'bg-[#143326] text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {tab}
              </button>
            )
          )}
        </div>

        <main className="flex-1 p-6">
          {actionBanner && (
            <div role="status" className="mb-5 flex items-center justify-between gap-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{actionBanner}</span>
              </div>
              <button type="button" onClick={() => setActionBanner(null)} className="text-emerald-800 underline cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {!overview ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-lg border border-slate-200 bg-white" />
              ))}
            </div>
          ) : (
            <>
              {/* TAB: OVERVIEW & ANALYTICS */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-lg border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Gross Revenue</p>
                      <p className="mt-2 font-mono-num text-2xl font-semibold text-slate-900">
                        {formatNaira(overview.analytics.totalRevenue)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {overview.analytics.totalOrders} total orders
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Pending Dispatch</p>
                      <p className="mt-2 font-mono-num text-2xl font-semibold text-slate-900">
                        {overview.analytics.pendingOrders}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">Orders awaiting shipment</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Storefront & Mobile Views</p>
                      <p className="mt-2 font-mono-num text-2xl font-semibold text-slate-900">
                        {overview.analytics.pageViews}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {overview.analytics.whatsappClicks} WhatsApp clicks · {overview.analytics.conversionRate}% conv.
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-5">
                      <p className="text-xs font-medium text-slate-500">Customer Rating & Queue</p>
                      <p className="mt-2 flex items-center gap-1.5 font-mono-num text-2xl font-semibold text-slate-900">
                        <span>{overview.analytics.averageRating.toFixed(1)}</span>
                        <Star className="h-5 w-5 fill-[#C89342] text-[#C89342]" aria-hidden="true" />
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {overview.analytics.totalReviews} reviews · {overview.analytics.totalConsultations} consultations
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="min-w-0 lg:col-span-7">
                      <SalesTrendChart data={overview.analytics.dailySales} />
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-slate-900">Revenue by Category</h2>
                        <BarChart3 className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      </div>
                      <table className="mt-4 w-full text-left text-sm">
                        <thead className="border-b border-slate-200 text-xs text-slate-500">
                          <tr>
                            <th className="py-2">Category</th>
                            <th className="py-2 text-right">Units</th>
                            <th className="py-2 text-right">Revenue</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {overview.analytics.revenueByCategory.map((row) => (
                            <tr key={row.category}>
                              <td className="py-2.5 font-medium text-slate-800">{row.category}</td>
                              <td className="py-2.5 text-right font-mono-num text-slate-600">
                                {row.units}
                              </td>
                              <td className="py-2.5 text-right font-mono-num font-semibold text-slate-900">
                                {formatNaira(row.revenue)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-5">
                    <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          Recent Product Reviews & Testimonials
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Submitted directly from product detail pages across web and mobile.
                        </p>
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-slate-600">
                        {overview.reviews.length} total
                      </span>
                    </div>

                    {overview.reviews.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">
                        No customer product reviews yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="mt-2 w-full text-left text-sm">
                          <thead className="border-b border-slate-200 text-xs text-slate-500">
                            <tr>
                              <th className="py-2 pr-4">Customer</th>
                              <th className="py-2 pr-4">Product</th>
                              <th className="py-2 pr-4">Rating</th>
                              <th className="py-2 pr-4">Testimonial</th>
                              <th className="py-2 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {overview.reviews.slice(0, 10).map((review) => {
                              const product = overview.products.find((p) => p.id === review.productId);
                              return (
                                <tr key={review.id}>
                                  <td className="py-3 pr-4">
                                    <p className="font-medium text-slate-900">{review.reviewerName}</p>
                                    {review.location && (
                                      <p className="text-xs text-slate-500">{review.location}</p>
                                    )}
                                  </td>
                                  <td className="py-3 pr-4 text-xs font-medium text-slate-700">
                                    {product?.name ?? review.productId}
                                  </td>
                                  <td className="py-3 pr-4 font-mono-num text-xs font-semibold text-[#8C5B18]">
                                    {review.rating}/5
                                  </td>
                                  <td className="max-w-md py-3 pr-4 text-xs text-slate-600">
                                    {review.title && (
                                      <p className="font-semibold text-slate-800">{review.title}</p>
                                    )}
                                    <p className="line-clamp-2">{review.comment}</p>
                                  </td>
                                  <td className="py-3 text-right">
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteReview(review.id)}
                                      aria-label={`Remove review by ${review.reviewerName}`}
                                      className="rounded border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                                    >
                                      Remove
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB: PRODUCTS & IMAGE STORAGE */}
              {activeTab === 'products' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-semibold text-slate-900">
                        Herbal Product Catalog
                      </h2>
                      <p className="text-xs text-slate-500">
                        Changes save to {overview.storageMode === 'supabase' ? 'Supabase DB & Storage' : 'backend database'} and sync live to web + Android APK/AAB.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openNewProductEditor}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      Add New Remedy
                    </button>
                  </div>

                  {editingProduct && (
                    <form
                      onSubmit={handleSaveProduct}
                      className="rounded-lg border border-slate-200 bg-white p-6 space-y-4"
                    >
                      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                        <h3 className="text-base font-semibold text-slate-900">
                          {editingProduct.id ? `Edit ${editingProduct.name}` : 'Create New Product'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setEditingProduct(null)}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <label htmlFor="prod-name" className="block text-xs font-semibold text-slate-700">
                            Product Name
                          </label>
                          <input
                            id="prod-name"
                            type="text"
                            required
                            value={pName}
                            onChange={(e) => setPName(e.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="prod-category" className="block text-xs font-semibold text-slate-700">
                            Category
                          </label>
                          <select
                            id="prod-category"
                            value={pCategory}
                            onChange={(e) => setPCategory(e.target.value as ProductCategory)}
                            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                          >
                            <option value="Healing">Healing</option>
                            <option value="Protection">Protection</option>
                            <option value="Cleansing">Cleansing</option>
                            <option value="Spiritual Blends">Spiritual Blends</option>
                          </select>
                        </div>
                        <div>
                          <label htmlFor="prod-price" className="block text-xs font-semibold text-slate-700">
                            Price (NGN)
                          </label>
                          <input
                            id="prod-price"
                            type="number"
                            min={100}
                            required
                            value={pPrice}
                            onChange={(e) => setPPrice(e.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono-num text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <label htmlFor="prod-subtitle" className="block text-xs font-semibold text-slate-700">
                            Subtitle
                          </label>
                          <input
                            id="prod-subtitle"
                            type="text"
                            value={pSubtitle}
                            onChange={(e) => setPSubtitle(e.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="prod-size" className="block text-xs font-semibold text-slate-700">
                            Bottle / Pack Size
                          </label>
                          <input
                            id="prod-size"
                            type="text"
                            value={pSize}
                            onChange={(e) => setPSize(e.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="prod-stock" className="block text-xs font-semibold text-slate-700">
                            Stock Count
                          </label>
                          <input
                            id="prod-stock"
                            type="number"
                            min={0}
                            value={pStock}
                            onChange={(e) => setPStock(e.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono-num text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label htmlFor="prod-image-url" className="block text-xs font-semibold text-slate-700">
                            Product Image URL or Upload
                          </label>
                          <div className="mt-1 flex gap-2">
                            <input
                              id="prod-image-url"
                              type="text"
                              value={pImageUrl}
                              onChange={(e) => setPImageUrl(e.target.value)}
                              className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-xs"
                            />
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap">
                              <ImagePlus className="h-4 w-4" />
                              {uploadingImage ? 'Uploading...' : 'Upload'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => void handleImageUpload(e, 'product')}
                              />
                            </label>
                          </div>
                        </div>
                        <div>
                          <label htmlFor="prod-indications" className="block text-xs font-semibold text-slate-700">
                            Indications (comma-separated)
                          </label>
                          <input
                            id="prod-indications"
                            type="text"
                            value={pIndications}
                            onChange={(e) => setPIndications(e.target.value)}
                            placeholder="e.g. Ulcer Care, Typhoid, Digestive Comfort"
                            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="prod-desc" className="block text-xs font-semibold text-slate-700">
                          Description
                        </label>
                        <textarea
                          id="prod-desc"
                          rows={2}
                          value={pDesc}
                          onChange={(e) => setPDesc(e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label htmlFor="prod-usage" className="block text-xs font-semibold text-slate-700">
                          Usage & Dosage Guidance
                        </label>
                        <input
                          id="prod-usage"
                          type="text"
                          value={pUsage}
                          onChange={(e) => setPUsage(e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                        <div className="flex items-center gap-5 text-xs font-medium text-slate-700">
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={pFeatured}
                              onChange={(e) => setPFeatured(e.target.checked)}
                            />
                            Featured Remedy
                          </label>
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={pTrending}
                              onChange={(e) => setPTrending(e.target.checked)}
                            />
                            Trending
                          </label>
                        </div>
                        <button
                          type="submit"
                          disabled={savingProduct}
                          className="rounded-md bg-[#143326] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] cursor-pointer"
                        >
                          {savingProduct ? 'Saving...' : 'Save Product'}
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="px-4 py-3">Product</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3 text-right">Price</th>
                          <th className="px-4 py-3 text-right">Stock</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {overview.products.map((product) => (
                          <tr key={product.id} className="hover:bg-slate-50/60">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-slate-900">{product.name}</p>
                              <p className="text-xs text-slate-500">{product.sizeLabel}</p>
                            </td>
                            <td className="px-4 py-3 text-slate-600">{product.category}</td>
                            <td className="px-4 py-3 text-right font-mono-num font-semibold">
                              {formatNaira(product.price)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono-num text-slate-700">
                              {product.stockCount}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditProductEditor(product)}
                                  className="rounded border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteProduct(product.id)}
                                  aria-label={`Delete ${product.name}`}
                                  className="rounded border border-red-200 p-1.5 text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB: ORDERS & DISPATCH */}
              {activeTab === 'orders' && (
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold text-slate-900">Orders & Dispatch Pipeline</h2>
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="px-4 py-3">Tracking</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Zone</th>
                          <th className="px-4 py-3 text-right">Total</th>
                          <th className="px-4 py-3">Source</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {overview.orders.map((order) => (
                          <tr key={order.id}>
                            <td className="px-4 py-3 font-mono-num font-semibold text-slate-900">
                              {order.trackingCode}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-slate-900">{order.customerName}</p>
                              <p className="text-xs text-slate-500">{order.customerPhone}</p>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {order.deliveryZoneName}
                            </td>
                            <td className="px-4 py-3 text-right font-mono-num font-semibold">
                              {formatNaira(order.total)}
                            </td>
                            <td className="px-4 py-3 text-xs uppercase text-slate-500">
                              {order.source}
                            </td>
                            <td className="px-4 py-3">
                              <select
                                aria-label={`Status for order ${order.trackingCode}`}
                                value={order.status}
                                onChange={(e) =>
                                  void handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                                }
                                className={`rounded border px-2 py-1 text-xs font-semibold ${statusStyle(order.status)}`}
                              >
                                {ORDER_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB: CONSULTATIONS */}
              {activeTab === 'consultations' && (
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Herbal & Spiritual Consultations
                  </h2>
                  <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                    {overview.consultations.map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
                      >
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-slate-900">
                            {c.customerName} · <span className="font-mono-num">{c.customerPhone}</span>
                          </p>
                          <p className="text-xs text-slate-500">
                            {c.category} · Preferred: {c.preferredWindow}
                          </p>
                          <p className="text-sm text-slate-700">{c.concernSummary}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={`https://wa.me/${normalizeWhatsAppNumber(c.customerPhone)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            WhatsApp
                            <ExternalLink className="h-3 w-3" />
                          </a>
                          <select
                            aria-label={`Consultation status for ${c.customerName}`}
                            value={c.status}
                            onChange={(e) =>
                              void handleConsultationStatusChange(
                                c.id,
                                e.target.value as ConsultationStatus
                              )
                            }
                            className={`rounded border px-2.5 py-1.5 text-xs font-semibold ${statusStyle(c.status)}`}
                          >
                            {CONSULTATION_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB: DELIVERY ZONES, CONTENT & STORE SETTINGS */}
              {activeTab === 'content' && settingsDraft && (
                <div className="space-y-8">
                  {/* Delivery Zones */}
                  <div className="rounded-lg border border-slate-200 bg-white p-6">
                    <h2 className="text-base font-semibold text-slate-900">Delivery Zone Rates</h2>
                    <div className="mt-4 divide-y divide-slate-100">
                      {overview.deliveryZones.map((zone) => (
                        <div
                          key={zone.id}
                          className="flex flex-wrap items-center justify-between gap-4 py-3 text-sm"
                        >
                          <div>
                            <p className="font-medium text-slate-900">{zone.name}</p>
                            <p className="text-xs text-slate-500">{zone.eta}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-semibold">{formatNaira(zone.fee)}</span>
                            <button
                              type="button"
                              onClick={() => void handleUpdateZone(zone, zone.fee + 500, zone.eta)}
                              className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                            >
                              +₦500
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleUpdateZone(zone, Math.max(0, zone.fee - 500), zone.eta)
                              }
                              className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                            >
                              -₦500
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Store Settings + Google Reviews Config */}
                  <form
                    onSubmit={handleSaveSettings}
                    className="rounded-lg border border-slate-200 bg-white p-6 space-y-4"
                  >
                    <h2 className="text-base font-semibold text-slate-900">
                      Storefront & Google Reviews Settings
                    </h2>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          WhatsApp Number
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.whatsappNumber}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, whatsappNumber: e.target.value })
                          }
                          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono-num text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Google Place / KGMID
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.googlePlaceId}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, googlePlaceId: e.target.value })
                          }
                          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono-num text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Announcement Banner
                      </label>
                      <input
                        type="text"
                        value={settingsDraft.announcementText}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, announcementText: e.target.value })
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex items-center justify-between pt-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settingsDraft.googleReviewsEnabled}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              googleReviewsEnabled: e.target.checked,
                            })
                          }
                        />
                        Show Google Reviews Integration Active State
                      </label>
                      <button
                        type="submit"
                        className="rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] cursor-pointer"
                      >
                        Save Settings
                      </button>
                    </div>
                  </form>

                  {/* FAQs + Gallery */}
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
                      <h2 className="text-base font-semibold text-slate-900">Manage FAQs</h2>
                      <form onSubmit={handleAddFaq} className="space-y-3">
                        <input
                          type="text"
                          required
                          placeholder="FAQ question"
                          value={faqQuestion}
                          onChange={(e) => setFaqQuestion(e.target.value)}
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                        />
                        <textarea
                          rows={2}
                          required
                          placeholder="FAQ answer"
                          value={faqAnswer}
                          onChange={(e) => setFaqAnswer(e.target.value)}
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                        />
                        <button
                          type="submit"
                          className="rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                        >
                          Add FAQ
                        </button>
                      </form>
                      <ul className="divide-y divide-slate-100">
                        {overview.faqs.map((f) => (
                          <li key={f.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                            <span className="font-medium text-slate-800">{f.question}</span>
                            <button
                              type="button"
                              onClick={() => void handleDeleteFaq(f.id)}
                              className="text-red-700 hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
                      <h2 className="text-base font-semibold text-slate-900">Add Gallery Photo</h2>
                      <form onSubmit={handleAddGallery} className="space-y-3">
                        <input
                          type="text"
                          required
                          placeholder="Photo title"
                          value={galleryTitle}
                          onChange={(e) => setGalleryTitle(e.target.value)}
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          placeholder="Caption"
                          value={galleryCaption}
                          onChange={(e) => setGalleryCaption(e.target.value)}
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                        />
                        <div className="flex gap-2">
                          <input
                            type="text"
                            required
                            placeholder="Image URL"
                            value={galleryUrl}
                            onChange={(e) => setGalleryUrl(e.target.value)}
                            className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-xs"
                          />
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                            Upload
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => void handleImageUpload(e, 'gallery')}
                            />
                          </label>
                        </div>
                        <button
                          type="submit"
                          className="rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                        >
                          Publish to Gallery
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: MOBILE APK/AAB & SUPABASE DEPLOYMENT */}
              {activeTab === 'mobile' && (
                <div className="space-y-6">
                  <div className="rounded-lg border border-slate-200 bg-white p-6">
                    <h2 className="text-base font-semibold text-slate-900">
                      Android APK & Google Play AAB Sync Architecture
                    </h2>
                    <p className="mt-2 text-sm text-slate-600">
                      Your Android application wraps this platform via Capacitor and fetches live product updates, delivery fees, FAQs, and announcements directly from the backend sync endpoint:
                    </p>
                    <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 font-mono-num text-xs text-slate-800">
                      GET {typeof window !== 'undefined' ? window.location.origin : ''}/api/mobile/bootstrap
                    </div>
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="rounded-md border border-slate-200 p-4">
                        <p className="text-xs font-semibold text-slate-900">GitHub Actions Build Pipeline</p>
                        <p className="mt-1 text-xs text-slate-600">
                          Included in <span className="font-mono-num">.github/workflows/build-android.yml</span>. Every push to <span className="font-mono-num">main</span> or release tag compiles the web bundle, syncs Capacitor Android, and outputs both <span className="font-mono-num">app-release.apk</span> and signed <span className="font-mono-num">app-release.aab</span> for Google Play Console.
                        </p>
                      </div>
                      <div className="rounded-md border border-slate-200 p-4">
                        <p className="text-xs font-semibold text-slate-900">Supabase + Vercel Production</p>
                        <p className="mt-1 text-xs text-slate-600">
                          Storage mode is currently{' '}
                          <strong>
                            {overview.storageMode === 'supabase' ? 'Supabase PostgreSQL & Storage' : 'Local Preview Storage'}
                          </strong>
                          . Add <span className="font-mono-num">SUPABASE_URL</span>,{' '}
                          <span className="font-mono-num">SUPABASE_SERVICE_ROLE_KEY</span>, and run{' '}
                          <span className="font-mono-num">supabase/schema.sql</span> to switch to cloud PostgreSQL & bucket storage automatically.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
