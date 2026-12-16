import {
  CheckCircle2,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { DeliveryZone, LanguageCode, Order, Product } from '../../types/domain';
import {
  buildWhatsAppOrderUrl,
  calculateCartTotals,
  DELIVERY_REGION_OPTIONS,
  estimateDeliveryZoneByRegion,
  formatNaira,
} from '../../utils/commerce';
import { apiUrl, isCapacitorNative } from '../../utils/api';
import { pickLocalized, STOREFRONT_COPY } from '../../utils/i18n';

export interface CartEntry {
  product: Product;
  quantity: number;
}

interface CartDrawerProps {
  open: boolean;
  items: CartEntry[];
  deliveryZones: DeliveryZone[];
  whatsappNumber: string;
  lang: LanguageCode;
  preselectedZoneId?: string;
  onClose: () => void;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onOrderCreated: (order: Order) => void;
  onTrackOrder: (trackingCode: string) => void;
  onPrintOrder: (order: Order) => void;
}

export function CartDrawer({
  open,
  items,
  deliveryZones,
  whatsappNumber,
  lang,
  preselectedZoneId,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOrderCreated,
  onTrackOrder,
  onPrintOrder,
}: CartDrawerProps) {
  const copy = STOREFRONT_COPY[lang];
  const [selectedRegion, setSelectedRegion] = useState<string>('');
  const [selectedZoneId, setSelectedZoneId] = useState<string>(
    preselectedZoneId || deliveryZones[0]?.id || 'lagos'
  );
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'whatsapp_confirm' | 'bank_transfer' | 'pay_on_delivery'>('whatsapp_confirm');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  if (!open) return null;

  const activeZone = deliveryZones.find((z) => z.id === selectedZoneId) ?? deliveryZones[0];
  const totals = calculateCartTotals(
    items.map((i) => ({ price: i.product.price, quantity: i.quantity })),
    activeZone?.fee ?? 0
  );

  function handleRegionSelect(regionLabel: string) {
    setSelectedRegion(regionLabel);
    if (!regionLabel) return;
    const matched = estimateDeliveryZoneByRegion(regionLabel, deliveryZones);
    if (matched) {
      setSelectedZoneId(matched.id);
    }
  }

  async function handleCheckoutSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeZone) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg(
        lang === 'yo'
          ? 'Ẹ̀rọ rẹ kò sí lórí íńtánẹ́ẹ̀tì báyìí. Jọ̀wọ́ so mọ́ íńtánẹ́ẹ̀tì láti fi àṣẹ ránṣẹ́.'
          : 'You are currently offline. Reconnect to place your order cleanly.'
      );
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);

    try {
      const response = await fetch(apiUrl('/api/orders'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail: customerEmail || undefined,
          deliveryZoneId: activeZone.id,
          deliveryAddress: selectedRegion && !deliveryAddress.toLowerCase().includes(selectedRegion.split(' ')[0].toLowerCase())
            ? `${deliveryAddress}, ${selectedRegion}`
            : deliveryAddress,
          paymentMethod,
          notes: notes || undefined,
          source: isCapacitorNative() ? 'android' : 'web',
          items: items.map((entry) => ({
            productId: entry.product.id,
            quantity: entry.quantity,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data.error || 'Could not place order.');
        return;
      }
      setConfirmedOrder(data as Order);
      onOrderCreated(data as Order);
      onClearCart();
    } catch {
      setErrorMsg('Network error submitting order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag and Checkout"
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
    >
      <div className="flex h-full w-full max-w-lg flex-col bg-[#FAF8F4] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#143326]/12 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#143326]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#143326]">
              {confirmedOrder ? 'Order Confirmed' : `${copy.bagLabel} (${totals.itemCount})`}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
            }}
            aria-label="Close shopping bag"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#16241D]/70 hover:bg-[#F2EFE8] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {confirmedOrder ? (
            <div className="space-y-5">
              <div className="rounded-lg border border-emerald-700/20 bg-emerald-50/70 p-5">
                <div className="flex items-center gap-2 text-emerald-800">
                  <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <p className="text-sm font-semibold">
                    Order {confirmedOrder.trackingCode} Recorded
                  </p>
                </div>
                <p className="mt-2 text-sm text-[#16241D]/80">
                  Thank you, <strong>{confirmedOrder.customerName}</strong>. Your order for{' '}
                  <span className="font-mono-num font-semibold">
                    {formatNaira(confirmedOrder.total)}
                  </span>{' '}
                  is queued for dispatch to {confirmedOrder.deliveryZoneName}.
                </p>
              </div>

              <div className="rounded-lg border border-[#143326]/12 bg-white p-4 text-sm">
                <p className="text-xs font-semibold text-[#16241D]/60">Tracking Code</p>
                <p className="mt-1 font-mono-num text-xl font-semibold text-[#143326]">
                  {confirmedOrder.trackingCode}
                </p>
                <ul className="mt-4 space-y-2 border-t border-[#143326]/10 pt-3">
                  {confirmedOrder.items.map((item) => (
                    <li key={item.productId} className="flex justify-between gap-4">
                      <span className="text-[#16241D]/80">
                        {item.productName} × {item.quantity}
                      </span>
                      <span className="font-mono-num font-medium text-[#143326]">
                        {formatNaira(item.lineTotal)}
                      </span>
                    </li>
                  ))}
                  <li className="flex justify-between gap-4 border-t border-[#143326]/10 pt-2 text-[#16241D]/70">
                    <span>Delivery ({confirmedOrder.deliveryZoneName})</span>
                    <span className="font-mono-num">{formatNaira(confirmedOrder.deliveryFee)}</span>
                  </li>
                  <li className="flex justify-between gap-4 font-semibold text-[#143326]">
                    <span>Total</span>
                    <span className="font-mono-num">{formatNaira(confirmedOrder.total)}</span>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <a
                  href={buildWhatsAppOrderUrl(whatsappNumber, {
                    trackingCode: confirmedOrder.trackingCode,
                    customerName: confirmedOrder.customerName,
                    deliveryZoneName: confirmedOrder.deliveryZoneName,
                    deliveryAddress: confirmedOrder.deliveryAddress,
                    items: confirmedOrder.items,
                    total: confirmedOrder.total,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#143326] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1B4332]"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Confirm & Pay via WhatsApp
                </a>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => onPrintOrder(confirmedOrder)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#143326]/20 bg-white px-4 py-2.5 text-xs font-semibold text-[#143326] hover:bg-[#F2EFE8] cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    {copy.printReceiptBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const code = confirmedOrder.trackingCode;
                      setConfirmedOrder(null);
                      onClose();
                      onTrackOrder(code);
                    }}
                    className="inline-flex w-full items-center justify-center rounded-md border border-[#143326]/20 bg-white px-4 py-2.5 text-xs font-semibold text-[#143326] hover:bg-[#F2EFE8] cursor-pointer"
                  >
                    View in Order Tracker
                  </button>
                </div>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <ShoppingBag className="h-10 w-10 text-[#143326]/30" aria-hidden="true" />
              <p className="mt-3 font-display text-lg font-medium text-[#143326]">
                {copy.cartEmptyTitle}
              </p>
              <p className="mt-1 max-w-xs text-sm text-[#16241D]/65">
                {copy.cartEmptySub}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <ul className="divide-y divide-[#143326]/10 rounded-lg border border-[#143326]/12 bg-white px-4">
                {items.map(({ product, quantity }) => (
                  <li key={product.id} className="flex items-center justify-between gap-4 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#143326]">
                        {pickLocalized(product.name, product.nameYo, lang)}
                      </p>
                      <p className="mt-0.5 text-xs text-[#16241D]/60">
                        {product.sizeLabel} ·{' '}
                        <span className="font-mono-num">{formatNaira(product.price)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center rounded border border-[#143326]/15">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, -1)}
                          aria-label={`Decrease quantity of ${product.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center text-[#143326] hover:bg-[#F2EFE8] cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-7 text-center font-mono-num text-xs font-semibold">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, 1)}
                          aria-label={`Increase quantity of ${product.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center text-[#143326] hover:bg-[#F2EFE8] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(product.id)}
                        aria-label={`Remove ${product.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded text-[#16241D]/50 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <form onSubmit={handleCheckoutSubmit} className="space-y-4">
                <h3 className="font-display text-base font-semibold text-[#143326]">
                  {copy.checkoutTitle}
                </h3>

                {errorMsg && (
                  <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                    {errorMsg}
                  </p>
                )}

                <div className="rounded-lg border border-[#143326]/12 bg-white p-3.5 space-y-3">
                  <div>
                    <label htmlFor="checkout-state" className="flex items-center gap-1.5 text-xs font-semibold text-[#143326]">
                      <MapPin className="h-3.5 w-3.5 text-[#8C5B18]" aria-hidden="true" />
                      {copy.estimatorLabel}
                    </label>
                    <select
                      id="checkout-state"
                      value={selectedRegion}
                      onChange={(e) => handleRegionSelect(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#143326]/20 bg-[#FAF8F4] px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                    >
                      <option value="">{copy.estimatorPlaceholder}</option>
                      {DELIVERY_REGION_OPTIONS.map((opt) => (
                        <option key={opt.label} value={opt.label}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="checkout-zone" className="block text-xs font-semibold text-[#16241D]/80">
                      Matched Delivery Zone
                    </label>
                    <select
                      id="checkout-zone"
                      value={activeZone?.id ?? ''}
                      onChange={(e) => setSelectedZoneId(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                    >
                      {deliveryZones.map((zone) => (
                        <option key={zone.id} value={zone.id}>
                          {zone.name} — {formatNaira(zone.fee)} ({zone.eta})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="checkout-name" className="block text-xs font-semibold text-[#16241D]/80">
                      Full Name
                    </label>
                    <input
                      id="checkout-name"
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Folake Adeyemi"
                      className="mt-1 w-full rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="checkout-phone" className="block text-xs font-semibold text-[#16241D]/80">
                      WhatsApp / Phone
                    </label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="e.g. 08033663222"
                      className="mt-1 w-full rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="checkout-address" className="block text-xs font-semibold text-[#16241D]/80">
                    Street Address & Landmark
                  </label>
                  <input
                    id="checkout-address"
                    type="text"
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="House number, street, town, and state"
                    className="mt-1 w-full rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="checkout-email" className="block text-xs font-semibold text-[#16241D]/80">
                      Email (Optional)
                    </label>
                    <input
                      id="checkout-email"
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1 w-full rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="checkout-payment" className="block text-xs font-semibold text-[#16241D]/80">
                      Payment Method
                    </label>
                    <select
                      id="checkout-payment"
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(
                          e.target.value as 'whatsapp_confirm' | 'bank_transfer' | 'pay_on_delivery'
                        )
                      }
                      className="mt-1 w-full rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                    >
                      <option value="whatsapp_confirm">WhatsApp Confirmation</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="pay_on_delivery">Pay on Delivery (Ogbomoso/Lagos)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="checkout-notes" className="block text-xs font-semibold text-[#16241D]/80">
                    Delivery Notes (Optional)
                  </label>
                  <input
                    id="checkout-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Preferred delivery time or call instruction"
                    className="mt-1 w-full rounded-md border border-[#143326]/20 bg-white px-3 py-2 text-sm text-[#16241D] focus:border-[#143326] focus:outline-none"
                  />
                </div>

                <div className="rounded-lg border border-[#143326]/12 bg-[#F2EFE8] p-4 text-sm">
                  <div className="flex justify-between text-[#16241D]/75">
                    <span>Subtotal</span>
                    <span className="font-mono-num">{formatNaira(totals.subtotal)}</span>
                  </div>
                  <div className="mt-1.5 flex justify-between text-[#16241D]/75">
                    <span>Delivery Fee ({activeZone?.eta})</span>
                    <span className="font-mono-num">{formatNaira(totals.deliveryFee)}</span>
                  </div>
                  <div className="mt-2.5 flex justify-between border-t border-[#143326]/10 pt-2.5 text-base font-semibold text-[#143326]">
                    <span>Total Payable</span>
                    <span className="font-mono-num">{formatNaira(totals.total)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-md bg-[#143326] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1B4332] disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? 'Placing Order...'
                    : `${copy.completeOrderBtn} · ${formatNaira(totals.total)}`}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
