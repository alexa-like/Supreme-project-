import { Bell, CheckCircle2, Printer, RotateCcw, XCircle } from 'lucide-react';
import type { LanguageCode, Order } from '../../types/domain';
import { buildTrackingSteps, formatNaira } from '../../utils/commerce';
import type { StorefrontCopy } from '../../utils/i18n';

interface OrderTimelineCardProps {
  order: Partial<Order>;
  lang: LanguageCode;
  copy: StorefrontCopy;
  onPrintReceipt: (order: Partial<Order>) => void;
  onReorder?: (order: Partial<Order>) => void;
  onEnablePush?: (order: Partial<Order>) => void;
  pushMessage?: string | null;
}

function formatMilestoneDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-NG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function OrderTimelineCard({
  order,
  lang,
  copy,
  onPrintReceipt,
  onReorder,
  onEnablePush,
  pushMessage,
}: OrderTimelineCardProps) {
  const { steps, isCancelled } = buildTrackingSteps(order);

  return (
    <div className="mt-4 rounded-lg border border-[#143326]/15 bg-[#FAF8F4] p-4 text-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#143326]/10 pb-3">
        <div>
          <p className="font-mono-num text-base font-semibold text-[#143326]">
            {order.trackingCode}
          </p>
          <p className="mt-0.5 text-xs text-[#16241D]/70">
            {order.customerName} · {order.deliveryZoneName}
          </p>
        </div>

        <div className="text-right">
          <p className="font-mono-num text-sm font-semibold text-[#143326]">
            {formatNaira(Number(order.total ?? 0))}
          </p>
          <p className="text-xs font-semibold text-emerald-800">{order.status}</p>
        </div>
      </div>

      {/* 4-Step Visual Milestone Progress */}
      {isCancelled ? (
        <div className="mt-4 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
          <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {lang === 'yo'
              ? 'Àṣẹ yìí ti wọ́gi lé. Kàn sí wa lórí WhatsApp fún ìrànlọ́wọ́.'
              : 'This order was cancelled. Contact our Ogbomoso team on WhatsApp if you need assistance.'}
          </span>
        </div>
      ) : (
        <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4" aria-label="Order progress milestones">
          {steps.map((step, index) => (
            <li
              key={step.status}
              className={`relative rounded-md border p-3 transition ${
                step.current
                  ? 'border-[#143326] bg-white shadow-xs'
                  : step.completed
                    ? 'border-emerald-700/20 bg-emerald-50/60'
                    : 'border-[#143326]/10 bg-white/50 opacity-70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-num text-[11px] font-semibold text-[#8C5B18]">
                  0{index + 1}
                </span>
                {step.completed && (
                  <CheckCircle2
                    className={`h-4 w-4 ${step.current ? 'text-[#143326]' : 'text-emerald-700'}`}
                    aria-hidden="true"
                  />
                )}
              </div>
              <p className="mt-1.5 text-xs font-semibold text-[#143326]">
                {lang === 'yo' ? step.labelYo : step.label}
              </p>
              {step.timestamp && (
                <p className="mt-0.5 font-mono-num text-[11px] text-[#16241D]/60">
                  {formatMilestoneDate(step.timestamp)}
                </p>
              )}
              {step.note && (
                <p className="mt-1 text-[11px] text-[#16241D]/75">{step.note}</p>
              )}
            </li>
          ))}
        </ol>
      )}

      {/* Courier & Waybill Details */}
      {(order.courierName || order.waybillNumber || order.estimatedDeliveryEta) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#143326]/10 pt-3 text-xs text-[#16241D]/75">
          {order.courierName && (
            <span>
              Courier: <strong className="text-[#143326]">{order.courierName}</strong>
            </span>
          )}
          {order.waybillNumber && (
            <span className="font-mono-num">
              Waybill: <strong className="text-[#143326]">{order.waybillNumber}</strong>
            </span>
          )}
          {order.estimatedDeliveryEta && (
            <span>
              ETA: <strong className="text-[#143326]">{order.estimatedDeliveryEta}</strong>
            </span>
          )}
        </div>
      )}

      {/* Items summary */}
      {order.items && order.items.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-[#143326]/10 pt-3 text-xs text-[#16241D]/80">
          {order.items.map((item, idx) => (
            <li key={`${item.productId}-${idx}`} className="flex justify-between gap-3">
              <span>
                {item.productName} ({item.sizeLabel}) × {item.quantity}
              </span>
              <span className="font-mono-num font-medium">{formatNaira(item.lineTotal)}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Actions */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#143326]/10 pt-3">
        <button
          type="button"
          onClick={() => onPrintReceipt(order)}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#143326]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#143326] hover:bg-[#F2EFE8] cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          {copy.printReceiptBtn}
        </button>

        {onReorder && (order.items?.length ?? 0) > 0 && (
          <button
            type="button"
            onClick={() => onReorder(order)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#143326] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1B4332] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {copy.reorderBtn}
          </button>
        )}

        {onEnablePush && (
          <button
            type="button"
            onClick={() => onEnablePush(order)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#143326]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#143326] hover:bg-[#F2EFE8] cursor-pointer"
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            {copy.pushAlertsBtn}
          </button>
        )}
      </div>

      {pushMessage && (
        <p role="status" className="mt-2 text-xs font-medium text-[#143326]">
          {pushMessage}
        </p>
      )}
    </div>
  );
}
