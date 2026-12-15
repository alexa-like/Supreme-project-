import { Download, Printer, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import type { Product, StoreSettings } from '../../types/domain';
import { formatNaira, normalizeWhatsAppNumber } from '../../utils/commerce';

interface AdminQrStudioModalProps {
  open: boolean;
  products: Product[];
  settings: StoreSettings;
  initialTargetId?: string;
  onClose: () => void;
}

export function AdminQrStudioModal({
  open,
  products,
  settings,
  initialTargetId,
  onClose,
}: AdminQrStudioModalProps) {
  const [targetType, setTargetType] = useState<'product' | 'tracker' | 'whatsapp'>('product');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initialTargetId || products[0]?.id || ''
  );
  const [qrPngUrl, setQrPngUrl] = useState<string>('');
  const [qrSvgMarkup, setQrSvgMarkup] = useState<string>('');

  useEffect(() => {
    if (initialTargetId) {
      setTargetType('product');
      setSelectedProductId(initialTargetId);
    }
  }, [initialTargetId]);

  const selectedProduct = products.find((p) => p.id === selectedProductId) ?? products[0];

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://supreme-talented.vercel.app';
  const targetUrl =
    targetType === 'tracker'
      ? `${origin}/#track-order`
      : targetType === 'whatsapp'
        ? `https://wa.me/${normalizeWhatsAppNumber(settings.whatsappNumber)}`
        : selectedProduct
          ? `${origin}/?product=${encodeURIComponent(selectedProduct.slug)}`
          : origin;

  const stickerTitle =
    targetType === 'tracker'
      ? 'Track Your Delivery'
      : targetType === 'whatsapp'
        ? 'WhatsApp Herbal Guidance'
        : selectedProduct?.name ?? settings.businessName;

  const stickerSub =
    targetType === 'tracker'
      ? 'Scan to verify dispatch progress & invoice'
      : targetType === 'whatsapp'
        ? `+${normalizeWhatsAppNumber(settings.whatsappNumber)}`
        : selectedProduct
          ? `${selectedProduct.sizeLabel} · ${formatNaira(selectedProduct.price)}`
          : settings.businessName;

  useEffect(() => {
    if (!open) return;
    QRCode.toDataURL(targetUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#143326', light: '#FFFFFF' },
    })
      .then((url) => setQrPngUrl(url))
      .catch(() => setQrPngUrl(''));

    QRCode.toString(targetUrl, {
      type: 'svg',
      margin: 1,
      color: { dark: '#143326', light: '#FFFFFF' },
    })
      .then((svg) => setQrSvgMarkup(svg))
      .catch(() => setQrSvgMarkup(''));
  }, [open, targetUrl]);

  if (!open) return null;

  function downloadFile(contentUrlOrBlob: string | Blob, fileName: string) {
    const a = document.createElement('a');
    if (typeof contentUrlOrBlob === 'string') {
      a.href = contentUrlOrBlob;
    } else {
      a.href = URL.createObjectURL(contentUrlOrBlob);
    }
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function handleDownloadPng() {
    if (!qrPngUrl) return;
    downloadFile(qrPngUrl, `qr-${targetType}-${selectedProduct?.slug || 'store'}.png`);
  }

  function handleDownloadSvg() {
    if (!qrSvgMarkup) return;
    const blob = new Blob([qrSvgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    downloadFile(blob, `qr-${targetType}-${selectedProduct?.slug || 'store'}.svg`);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QR Code Bottle Stickers & Packaging Flyers"
      className="print-overlay fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/55 p-4 sm:py-8"
    >
      <div className="print-sheet w-full max-w-3xl rounded-lg border border-slate-200 bg-white p-6 shadow-2xl sm:p-8">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2 text-[#143326]">
            <QrCode className="h-5 w-5" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">
              QR Bottle Stickers & Packaging Flyers
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#143326] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1B4332] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print 6-Up Sticker Sheet
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close QR studio"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Selector controls (hidden on print) */}
        <div className="no-print mt-5 grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Sticker Target</label>
            <select
              value={targetType}
              onChange={(e) => setTargetType(e.target.value as typeof targetType)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
            >
              <option value="product">Product Bottle Label (?product=...)</option>
              <option value="tracker">Order Tracker Card (#track-order)</option>
              <option value="whatsapp">Direct WhatsApp Apothecary Chat</option>
            </select>
          </div>

          {targetType === 'product' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700">Select Product</label>
              <select
                value={selectedProduct?.id ?? ''}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sizeLabel})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex flex-col justify-end">
              <p className="truncate font-mono-num text-[11px] text-slate-500">{targetUrl}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download PNG
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download SVG
            </button>
            <span className="truncate font-mono-num text-[11px] text-slate-500">{targetUrl}</span>
          </div>
        </div>

        {/* Printable 6-up Bottle Sticker Sheet */}
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((slot) => (
            <div
              key={slot}
              className="flex flex-col items-center rounded-md border border-dashed border-[#143326]/35 bg-[#FAF8F4] p-4 text-center"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C5B18]">
                {settings.businessName}
              </p>
              {qrPngUrl && (
                <img
                  src={qrPngUrl}
                  alt={`QR sticker for ${stickerTitle}`}
                  className="my-2.5 h-28 w-28 rounded border border-[#143326]/15 bg-white p-1"
                />
              )}
              <p className="line-clamp-1 font-display text-xs font-bold text-[#143326]">
                {stickerTitle}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-[#16241D]/70">{stickerSub}</p>
              <p className="mt-1 text-[10px] text-[#16241D]/55">Scan to verify & reorder</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
