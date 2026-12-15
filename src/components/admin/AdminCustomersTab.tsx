import { Award, ExternalLink, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CustomerCrmRecord } from '../../types/domain';
import { formatNaira, normalizeWhatsAppNumber } from '../../utils/commerce';

interface AdminCustomersTabProps {
  customers: CustomerCrmRecord[];
}

export function AdminCustomersTab({ customers }: AdminCustomersTabProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      [c.customerName, c.customerPhone, c.customerEmail ?? '', c.lastTrackingCode ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [customers, query]);

  const repeatBuyers = useMemo(
    () => customers.filter((c) => c.totalOrders > 1).length,
    [customers]
  );
  const topBuyer = customers[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Customer CRM & Top Buyers</h2>
          <p className="text-xs text-slate-500">
            Aggregated automatically across storefront, Android orders, and herbal consultations.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone, code..."
            aria-label="Search customers"
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#143326] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Total Profiles</p>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-semibold text-slate-900">
            {customers.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">{repeatBuyers} repeat buyers</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 sm:col-span-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Top Buyer Leaderboard #1</p>
            <Award className="h-4 w-4 text-[#C89342]" />
          </div>
          {topBuyer ? (
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-base font-semibold text-slate-900">{topBuyer.customerName}</p>
                <p className="text-xs text-slate-500">
                  {topBuyer.customerPhone} · {topBuyer.totalOrders} orders ·{' '}
                  {topBuyer.preferredZoneName || 'Nigeria'}
                </p>
              </div>
              <p className="font-mono-num text-xl font-semibold text-[#143326]">
                {formatNaira(topBuyer.lifetimeSpend)}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500">No customer orders recorded yet.</p>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3 text-right">Orders</th>
              <th className="px-4 py-3 text-right">Consults</th>
              <th className="px-4 py-3 text-right">Lifetime Spend</th>
              <th className="px-4 py-3">Last Order</th>
              <th className="px-4 py-3 text-right">WhatsApp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((c, idx) => (
              <tr key={c.key} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-mono-num text-xs font-semibold text-slate-500">
                  #{idx + 1}
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">{c.customerName}</p>
                  <p className="font-mono-num text-xs text-slate-500">{c.customerPhone}</p>
                </td>
                <td className="px-4 py-3 text-right font-mono-num text-slate-700">
                  {c.totalOrders}
                </td>
                <td className="px-4 py-3 text-right font-mono-num text-slate-600">
                  {c.consultationCount}
                </td>
                <td className="px-4 py-3 text-right font-mono-num font-semibold text-[#143326]">
                  {formatNaira(c.lifetimeSpend)}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {c.lastTrackingCode ? (
                    <span className="font-mono-num font-medium text-slate-700">
                      {c.lastTrackingCode}
                    </span>
                  ) : (
                    'Consultation only'
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <a
                    href={`https://wa.me/${normalizeWhatsAppNumber(c.customerPhone)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Message
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
