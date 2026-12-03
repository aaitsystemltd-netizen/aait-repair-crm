import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Clock,
  Copy,
  PackageCheck,
  Search,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { saveAndQueue, nowIso } from '../db/localDb';
import { buildCustomerMessage, formatCurrency, formatDateOnly, hoursSince } from '../lib/format';
import {
  INTERACTION_CHANNEL_META,
  TICKET_STATUS_META,
  TIER_META,
  type CrmInteraction,
  type Customer,
  type Device,
  type RepairTicket,
} from '../types/crm';

interface DashboardViewProps {
  customers: Customer[];
  devices: Device[];
  tickets: RepairTicket[];
  interactions: CrmInteraction[];
  shopName: string;
  onOpenCustomer: (customerId: string) => void;
  onOpenTicket: (ticketId: string) => void;
}

export function DashboardView({
  customers,
  devices,
  tickets,
  interactions,
  shopName,
  onOpenCustomer,
  onOpenTicket,
}: DashboardViewProps) {
  const [quickQuery, setQuickQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers],
  );
  const deviceMap = useMemo(
    () => new Map(devices.map((d) => [d.id, d])),
    [devices],
  );

  // 3-second customer / ticket lookup
  const quickMatches = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return { matchedCustomers: [], matchedTickets: [] };

    const matchedCustomers = customers
      .filter(
        (c) =>
          !c.deleted_at &&
          (c.name.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            c.company.toLowerCase().includes(q)),
      )
      .slice(0, 5);

    const matchedTickets = tickets
      .filter(
        (t) =>
          !t.deleted_at &&
          (t.ticket_no.toLowerCase().includes(q) || t.symptom.toLowerCase().includes(q)),
      )
      .slice(0, 5);

    return { matchedCustomers, matchedTickets };
  }, [quickQuery, customers, tickets]);

  // CRM Action queues
  const activeTickets = useMemo(
    () =>
      tickets.filter(
        (t) => !t.deleted_at && t.status !== 'completed' && t.status !== 'cancelled',
      ),
    [tickets],
  );

  const staleQuotes = useMemo(
    () =>
      activeTickets.filter(
        (t) => t.status === 'awaiting_quote' && hoursSince(t.quoted_at || t.created_at) >= 48,
      ),
    [activeTickets],
  );

  const stalePickups = useMemo(
    () =>
      activeTickets.filter(
        (t) => t.status === 'ready_pickup' && hoursSince(t.ready_at || t.updated_at) >= 24 * 7,
      ),
    [activeTickets],
  );

  const dueFollowUps = useMemo(() => {
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    const cutoff = endOfToday.getTime();
    return interactions
      .filter(
        (i) =>
          !i.follow_up_done &&
          i.next_follow_up_at &&
          new Date(i.next_follow_up_at).getTime() <= cutoff,
      )
      .sort(
        (a, b) =>
          new Date(a.next_follow_up_at!).getTime() - new Date(b.next_follow_up_at!).getTime(),
      );
  }, [interactions]);

  const handleCopyMessage = async (
    id: string,
    type: 'quote' | 'ready' | 'aftercare',
    ticket: RepairTicket,
  ) => {
    const customer = customerMap.get(ticket.customer_id);
    const device = ticket.device_id ? deviceMap.get(ticket.device_id) : undefined;
    const text = buildCustomerMessage(type, customer, device, ticket, shopName);
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleCompleteFollowUp = async (item: CrmInteraction) => {
    await saveAndQueue('crm_interactions', {
      ...item,
      follow_up_done: true,
      updated_at: nowIso(),
    });
  };

  return (
    <div className="space-y-6">
      {/* 3-Second Lookup Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Search className="h-4 w-4 text-blue-600" />
          來電 / 櫃台 3 秒速查（輸入姓名、電話末幾碼、公司或工單號）
        </div>
        <div className="relative mt-3">
          <input
            type="text"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="例如：9123、陳志明、WO-..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>

        {quickQuery.trim() && (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-semibold text-slate-500">
                符合客戶（{quickMatches.matchedCustomers.length}）
              </div>
              {quickMatches.matchedCustomers.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">無符合客戶</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {quickMatches.matchedCustomers.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => onOpenCustomer(c.id)}
                        className="flex w-full items-center justify-between rounded-lg bg-white px-3 py-2 text-left text-xs shadow-xs hover:bg-blue-50"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{c.name}</span>
                          {c.company && <span className="ml-1.5 text-slate-500">({c.company})</span>}
                          <div className="text-slate-500">{c.phone}</div>
                        </div>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${TIER_META[c.tier].badgeClass}`}
                        >
                          {TIER_META[c.tier].label}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-semibold text-slate-500">
                符合工單（{quickMatches.matchedTickets.length}）
              </div>
              {quickMatches.matchedTickets.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">無符合工單</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {quickMatches.matchedTickets.map((t) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => onOpenTicket(t.id)}
                        className="flex w-full items-center justify-between rounded-lg bg-white px-3 py-2 text-left text-xs shadow-xs hover:bg-blue-50"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-mono font-semibold text-blue-700">{t.ticket_no}</span>
                          <span className="ml-2 text-slate-700">
                            {customerMap.get(t.customer_id)?.name ?? '未知客戶'}
                          </span>
                          <div className="truncate text-slate-500">{t.symptom}</div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] ${TICKET_STATUS_META[t.status].badgeClass}`}
                        >
                          {TICKET_STATUS_META[t.status].label}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>進行中工單</span>
            <Wrench className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{activeTickets.length}</div>
          <div className="mt-1 text-xs text-slate-500">待檢查 / 報價 / 維修 / 待取機</div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-amber-800">
            <span>報價超過 48h 未覆</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-900">{staleQuotes.length}</div>
          <div className="mt-1 text-xs text-amber-700">建議主動聯絡客人確認</div>
        </div>

        <div className="rounded-2xl border border-orange-200 bg-orange-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-orange-800">
            <span>待取機超過 7 日</span>
            <PackageCheck className="h-4 w-4 text-orange-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-orange-900">{stalePickups.length}</div>
          <div className="mt-1 text-xs text-orange-700">提醒客人盡快過嚟取機</div>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-indigo-800">
            <span>今日到期 CRM 跟進</span>
            <BellRing className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-indigo-900">{dueFollowUps.length}</div>
          <div className="mt-1 text-xs text-indigo-700">包含報價追蹤與售後關懷</div>
        </div>
      </div>

      {/* Action Queues */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Follow-up Queue */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <UserCheck className="h-5 w-5 text-indigo-600" />
              CRM 預約跟進待辦（{dueFollowUps.length}）
            </h2>
          </div>

          {dueFollowUps.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
              目前沒有到期未處理的 CRM 跟進事項
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {dueFollowUps.map((item) => {
                const customer = customerMap.get(item.customer_id);
                return (
                  <li
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => customer && onOpenCustomer(customer.id)}
                          className="text-sm font-semibold text-blue-700 hover:underline"
                        >
                          {customer?.name ?? '未知客戶'}
                        </button>
                        <span className="ml-2 text-xs text-slate-500">{customer?.phone}</span>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {INTERACTION_CHANNEL_META[item.channel]} · 應跟進日：
                          <span className="font-medium text-rose-600">
                            {formatDateOnly(item.next_follow_up_at)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCompleteFollowUp(item)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        標記完成
                      </button>
                    </div>
                    <p className="mt-2 text-xs text-slate-700">{item.summary}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Stale Quotes & Pickups */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <AlertCircle className="h-5 w-5 text-amber-600" />
            逾期報價 &amp; 未取件提醒
          </h2>

          {staleQuotes.length === 0 && stalePickups.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
              目前沒有逾期未回覆的報價或久未取件工單
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {staleQuotes.map((t) => {
                const c = customerMap.get(t.customer_id);
                const msgId = `q-${t.id}`;
                return (
                  <div
                    key={t.id}
                    className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => onOpenTicket(t.id)}
                        className="font-mono font-bold text-amber-900 hover:underline"
                      >
                        {t.ticket_no} · {c?.name}（{c?.phone}）
                      </button>
                      <span className="rounded bg-amber-200/80 px-2 py-0.5 font-medium text-amber-900">
                        已報價 {Math.floor(hoursSince(t.quoted_at || t.created_at) / 24)} 天
                      </span>
                    </div>
                    <div className="mt-1 text-slate-700">
                      報價：{formatCurrency(t.quoted_amount)} · {t.symptom}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(msgId, 'quote', t)}
                        className="inline-flex items-center gap-1 rounded bg-white px-2.5 py-1 font-medium text-slate-700 shadow-xs hover:bg-slate-100"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedId === msgId ? '已複製報價追蹤話術' : '複製報價追蹤話術'}
                      </button>
                    </div>
                  </div>
                );
              })}

              {stalePickups.map((t) => {
                const c = customerMap.get(t.customer_id);
                const msgId = `p-${t.id}`;
                return (
                  <div
                    key={t.id}
                    className="rounded-xl border border-orange-200 bg-orange-50/60 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => onOpenTicket(t.id)}
                        className="font-mono font-bold text-orange-900 hover:underline"
                      >
                        {t.ticket_no} · {c?.name}（{c?.phone}）
                      </button>
                      <span className="rounded bg-orange-200/80 px-2 py-0.5 font-medium text-orange-900">
                        待取 {Math.floor(hoursSince(t.ready_at || t.updated_at) / 24)} 天
                      </span>
                    </div>
                    <div className="mt-1 text-slate-700">
                      應收：{formatCurrency(t.final_amount || t.quoted_amount)} · {t.symptom}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(msgId, 'ready', t)}
                        className="inline-flex items-center gap-1 rounded bg-white px-2.5 py-1 font-medium text-slate-700 shadow-xs hover:bg-slate-100"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedId === msgId ? '已複製取件通知話術' : '複製取件通知話術'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
