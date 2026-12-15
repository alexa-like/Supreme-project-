import { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatNaira } from '../../utils/commerce';

export interface DailySalesPoint {
  date: string;
  label: string;
  sales: number;
  orders: number;
  views: number;
}

interface SalesTrendChartProps {
  data: DailySalesPoint[];
}

function formatCompactNaira(value: number): string {
  if (value >= 1_000_000) return `₦${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `₦${Math.round(value / 1_000)}k`;
  return `₦${value}`;
}

interface TooltipPayloadEntry {
  dataKey?: string;
  value?: number;
  payload?: DailySalesPoint;
}

function CustomSalesTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5 text-xs shadow-sm">
      <p className="font-semibold text-slate-900">{point.label}</p>
      <div className="mt-1.5 space-y-1">
        <p className="flex items-center justify-between gap-4 text-slate-600">
          <span>Daily Sales</span>
          <span className="font-mono-num font-semibold text-[#143326]">
            {formatNaira(point.sales)}
          </span>
        </p>
        <p className="flex items-center justify-between gap-4 text-slate-600">
          <span>Orders</span>
          <span className="font-mono-num font-semibold text-[#8C5B18]">{point.orders}</span>
        </p>
        <p className="flex items-center justify-between gap-4 text-slate-500">
          <span>Page Views</span>
          <span className="font-mono-num">{point.views}</span>
        </p>
      </div>
    </div>
  );
}

export function SalesTrendChart({ data }: SalesTrendChartProps) {
  const [range, setRange] = useState<'7d' | '14d'>('7d');

  const visibleData = useMemo(() => {
    const count = range === '7d' ? 7 : 14;
    return data.slice(-count);
  }, [data, range]);

  const windowSummary = useMemo(() => {
    const sales = visibleData.reduce((sum, d) => sum + d.sales, 0);
    const orders = visibleData.reduce((sum, d) => sum + d.orders, 0);
    return { sales, orders };
  }, [visibleData]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Daily Sales & Order Volume Trend
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            <span className="font-mono-num font-semibold text-slate-800">
              {formatNaira(windowSummary.sales)}
            </span>{' '}
            across{' '}
            <span className="font-mono-num font-semibold text-slate-800">
              {windowSummary.orders}
            </span>{' '}
            {windowSummary.orders === 1 ? 'order' : 'orders'} ({range === '7d' ? 'last 7 days' : 'last 14 days'})
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-3 text-[11px] text-slate-600 sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#143326]" aria-hidden="true" />
              Sales (₦)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3 bg-[#C89342]" aria-hidden="true" />
              Order Volume
            </span>
          </div>

          <div
            role="group"
            aria-label="Chart date range"
            className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5"
          >
            <button
              type="button"
              onClick={() => setRange('7d')}
              aria-pressed={range === '7d'}
              className={`rounded px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                range === '7d'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              7D
            </button>
            <button
              type="button"
              onClick={() => setRange('14d')}
              aria-pressed={range === '14d'}
              className={`rounded px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                range === '14d'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              14D
            </button>
          </div>
        </div>
      </div>

      {visibleData.length === 0 ? (
        <div className="mt-5 flex h-64 items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
          Sales and order volume data will appear as customer orders arrive.
        </div>
      ) : (
        <div className="mt-4 h-72 w-full min-w-0" data-testid="sales-trend-chart">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <ComposedChart
              data={visibleData}
              margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
              <XAxis
                dataKey="label"
                tick={{ fill: '#64748B', fontSize: 11 }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
              />
              <YAxis
                yAxisId="sales"
                tickFormatter={formatCompactNaira}
                tick={{ fill: '#64748B', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={52}
              />
              <YAxis
                yAxisId="orders"
                orientation="right"
                allowDecimals={false}
                tick={{ fill: '#8C5B18', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={28}
              />
              <Tooltip content={<CustomSalesTooltip />} />
              <Bar
                yAxisId="sales"
                dataKey="sales"
                name="Daily Sales"
                fill="#143326"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
              <Line
                yAxisId="orders"
                type="monotone"
                dataKey="orders"
                name="Order Volume"
                stroke="#C89342"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#C89342', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
