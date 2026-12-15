import { Printer, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import type { Order, StoreSettings } from '../../types/domain';
import { formatNaira, normalizeWhatsAppNumber } from '../../utils/commerce';

interface PrintReceiptModalProps {
  order: Partial<Order> | null;
  settings: StoreSettings;
  initialMode?: 'receipt' | 'waybill';
  allowWaybillToggle?: boolean;
  onClose: () => void;
}

export function PrintReceiptModal({
  order,
  settings,
  initialMode = 'receipt',
  allowWaybillToggle = true,
  onClose,
}: PrintReceiptModalProps) {
  const [mode, setMode] = useState<'receipt' | 'waybill'>(initialMode);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (!order?.trackingCode || typeof window === 'undefined') return;
    const trackUrl = `${window.location.origin}/?track=${encodeURIComponent(order.trackingCode)}#track-order`;
    QRCode.toDataURL(trackUrl, {
      width: 140,
      margin: 1,
      color: { dark: '#143326', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [order?.trackingCode]);

  if (!order) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Printable document for order ${order.trackingCode}`}
      className="print-overlay fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/55 p-4 sm:py-8"
    >
      <div className="print-sheet w-full max-w-2xl rounded-lg border border-[#143326]/15 bg-white p-6 shadow-2xl sm:p-8">
        {/* Controls (hidden when printing) */}
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2">
            {allowWaybillToggle && (
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMode('receipt')}
                  className={`rounded px-3 py-1.5 cursor-pointer ${
                    mode === 'receipt' ? 'bg-white text-[#143326] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Customer Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setMode('waybill')}
                  className={`rounded px-3 py-1.5 cursor-pointer ${
                    mode === 'waybill' ? 'bg-white text-[#143326] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Dispatch Parcel Waybill
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#143326] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close printable document"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        {mode === 'receipt' ? (
          <div className="space-y-6 text-sm text-[#16241D]">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#143326]/15 pb-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#8C5B18]">
                  Official Purchase Invoice
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-[#143326]">
                  {settings.businessName}
                </h2>
                <p className="mt-1 text-xs text-[#16241D]/70">{settings.contactAddress}</p>
                <p className="text-xs text-[#16241D]/70">
                  WhatsApp: +{normalizeWhatsAppNumber(settings.whatsappNumber)} · {settings.contactEmail}
                </p>
              </div>

              <div className="text-right">
                <p className="text-xs font-semibold text-[#16241D]/60">Tracking Code</p>
                <p className="font-mono-num text-xl font-bold text-[#143326]">
                  {order.trackingCode}
                </p>
                <p className="mt-1 text-xs text-[#16241D]/65">
                  Date:{' '}
                  {order.createdAt
                    ? new Date(order.createdAt).toLocaleDateString('en-NG', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })
                    : ''}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-[#143326]">Status: {order.status}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-md border border-[#143326]/12 bg-[#FAF8F4] p-3.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#16241D]/60">
                  Billed & Shipped To
                </p>
                <p className="mt-1 font-semibold text-[#143326]">{order.customerName}</p>
                {order.customerPhone && (
                  <p className="font-mono-num text-xs text-[#16241D]/75">{order.customerPhone}</p>
                )}
                {order.deliveryAddress && (
                  <p className="mt-1 text-xs text-[#16241D]/75">{order.deliveryAddress}</p>
                )}
                <p className="mt-1 text-xs font-medium text-[#8C5B18]">{order.deliveryZoneName}</p>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-md border border-[#143326]/12 bg-[#FAF8F4] p-3.5">
                <div className="text-xs space-y-1">
                  <p className="font-semibold uppercase tracking-wide text-[#16241D]/60">
                    Dispatch Verification
                  </p>
                  <p>
                    Payment:{' '}
                    <span className="font-medium capitalize">
                      {(order.paymentMethod ?? 'whatsapp_confirm').replace(/_/g, ' ')}
                    </span>
                  </p>
                  {order.courierName && <p>Courier: {order.courierName}</p>}
                  {order.waybillNumber && (
                    <p className="font-mono-num font-semibold text-[#143326]">
                      Waybill: {order.waybillNumber}
                    </p>
                  )}
                  <p className="text-[11px] text-[#16241D]/60">
                    Scan QR to verify live delivery progress
                  </p>
                </div>
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt={`QR code to track ${order.trackingCode}`}
                    className="h-20 w-20 shrink-0 rounded border border-[#143326]/10 bg-white p-1"
                  />
                )}
              </div>
            </div>

            <table className="w-full text-left text-sm">
              <thead className="border-y border-[#143326]/15 bg-[#FAF8F4] text-xs font-semibold text-[#143326]">
                <tr>
                  <th className="px-3 py-2.5">Herbal Preparation</th>
                  <th className="px-3 py-2.5 text-center">Qty</th>
                  <th className="px-3 py-2.5 text-right">Unit Price</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#143326]/10">
                {(order.items ?? []).map((item, idx) => (
                  <tr key={`${item.productId}-${idx}`}>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-[#143326]">{item.productName}</p>
                      <p className="text-xs text-[#16241D]/60">{item.sizeLabel}</p>
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono-num">{item.quantity}</td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      {formatNaira(item.unitPrice)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-semibold">
                      {formatNaira(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="ml-auto max-w-xs space-y-1.5 border-t border-[#143326]/15 pt-3 text-sm">
              <div className="flex justify-between text-[#16241D]/75">
                <span>Subtotal</span>
                <span className="font-mono-num">{formatNaira(Number(order.subtotal ?? 0))}</span>
              </div>
              <div className="flex justify-between text-[#16241D]/75">
                <span>Delivery Fee</span>
                <span className="font-mono-num">{formatNaira(Number(order.deliveryFee ?? 0))}</span>
              </div>
              <div className="flex justify-between border-t border-[#143326]/15 pt-2 text-base font-bold text-[#143326]">
                <span>Total Paid / Due</span>
                <span className="font-mono-num">{formatNaira(Number(order.total ?? 0))}</span>
              </div>
            </div>

            <p className="border-t border-[#143326]/10 pt-4 text-center text-xs text-[#16241D]/60">
              Prepared in Ogbomoso by {settings.labelBrandName}. Tamper-sealed botanical remedies.
            </p>
          </div>
        ) : (
          /* Dispatch Parcel Label / Waybill Layout */
          <div className="space-y-4 rounded-md border-2 border-[#143326] p-5 text-sm text-[#16241D]">
            <div className="flex items-start justify-between gap-4 border-b-2 border-[#143326] pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#143326]">
                  DISPATCH PARCEL WAYBILL
                </p>
                <p className="mt-1 font-display text-xl font-bold text-[#143326]">
                  {settings.businessName}
                </p>
                <p className="text-xs text-[#16241D]/75">
                  FROM: {settings.contactAddress} · +{normalizeWhatsAppNumber(settings.whatsappNumber)}
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono-num text-2xl font-bold text-[#143326]">
                  {order.trackingCode}
                </p>
                {order.waybillNumber && (
                  <p className="font-mono-num text-xs font-semibold text-[#8C5B18]">
                    WAYBILL: {order.waybillNumber}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-b border-[#143326]/25 pb-4 sm:grid-cols-12">
              <div className="sm:col-span-8">
                <p className="text-xs font-bold uppercase tracking-wide text-[#16241D]/60">
                  DELIVER TO RECIPIENT:
                </p>
                <p className="mt-1 text-lg font-bold text-[#143326]">{order.customerName}</p>
                {order.customerPhone && (
                  <p className="font-mono-num text-sm font-semibold">{order.customerPhone}</p>
                )}
                {order.deliveryAddress && (
                  <p className="mt-1 text-sm font-medium">{order.deliveryAddress}</p>
                )}
                <p className="mt-2 inline-block border border-[#143326] px-2 py-0.5 text-xs font-bold">
                  ZONE: {order.deliveryZoneName}
                </p>
              </div>
              <div className="flex flex-col items-end justify-center sm:col-span-4">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt={`Scan to track ${order.trackingCode}`}
                    className="h-28 w-28 border border-[#143326]/30 p-1"
                  />
                )}
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide">
                  Scan to Track Parcel
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="font-bold uppercase text-[#16241D]/60">Parcel Contents</p>
                <ul className="mt-1 space-y-0.5">
                  {(order.items ?? []).map((item, idx) => (
                    <li key={`${item.productId}-${idx}`} className="font-medium">
                      {item.quantity}× {item.productName} ({item.sizeLabel})
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-bold uppercase text-[#16241D]/60">Handling & Courier</p>
                <p className="mt-1">Courier: {order.courierName || 'Authorized Dispatch Partner'}</p>
                <p>ETA: {order.estimatedDeliveryEta || 'Standard Zone SLA'}</p>
                {order.notes && <p className="mt-1 font-semibold">Note: {order.notes}</p>}
                <p className="mt-1 font-semibold uppercase">FRAGILE GLASS / HERBAL SEALED</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
