import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  Laptop,
  MessageSquarePlus,
  Phone,
  Plus,
  Search,
  Tag,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { newId, nowIso, saveAndQueue } from '../db/localDb';
import { exportCustomersExcel } from '../lib/exportExcel';
import { formatCurrency, formatDateOnly, formatDateTime } from '../lib/format';
import {
  DEVICE_TYPE_META,
  INTERACTION_CHANNEL_META,
  TICKET_STATUS_META,
  TIER_META,
  type CrmInteraction,
  type Customer,
  type CustomerTier,
  type Device,
  type DeviceType,
  type InteractionChannel,
  type RepairTicket,
  type StaffProfile,
} from '../types/crm';

interface CustomersViewProps {
  customers: Customer[];
  devices: Device[];
  tickets: RepairTicket[];
  interactions: CrmInteraction[];
  staff: StaffProfile;
  selectedCustomerId: string | null;
  onSelectCustomer: (id: string | null) => void;
  onOpenTicket: (ticketId: string) => void;
  onCreateTicketForCustomer: (customerId: string) => void;
}

export function CustomersView({
  customers,
  devices,
  tickets,
  interactions,
  staff,
  selectedCustomerId,
  onSelectCustomer,
  onOpenTicket,
  onCreateTicketForCustomer,
}: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<CustomerTier | 'all'>('all');
  const [showNewCustomer, setShowNewCustomer] = useState(false);

  // New customer form state
  const [cName, setCName] = useState('');
  const [cCompany, setCCompany] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cMsg, setCMsg] = useState('');
  const [cTier, setCTier] = useState<CustomerTier>('regular');
  const [cTags, setCTags] = useState('');
  const [cNotes, setCNotes] = useState('');

  // Add device inline
  const [showAddDevice, setShowAddDevice] = useState(false);
  const [dType, setDType] = useState<DeviceType>('laptop');
  const [dBrand, setDBrand] = useState('');
  const [dModel, setDModel] = useState('');
  const [dSerial, setDSerial] = useState('');
  const [dSpecs, setDSpecs] = useState('');

  // Add interaction inline
  const [iChannel, setIChannel] = useState<InteractionChannel>('phone');
  const [iSummary, setISummary] = useState('');
  const [iFollowUpDate, setIFollowUpDate] = useState('');

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers
      .filter((c) => !c.deleted_at)
      .filter((c) => (tierFilter === 'all' ? true : c.tier === tierFilter))
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.company.toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }, [customers, search, tierFilter]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId && !c.deleted_at) ?? null,
    [customers, selectedCustomerId],
  );

  const customerDevices = useMemo(
    () =>
      selectedCustomer
        ? devices.filter((d) => d.customer_id === selectedCustomer.id && !d.deleted_at)
        : [],
    [devices, selectedCustomer],
  );

  const customerTickets = useMemo(
    () =>
      selectedCustomer
        ? tickets
            .filter((t) => t.customer_id === selectedCustomer.id && !t.deleted_at)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
        : [],
    [tickets, selectedCustomer],
  );

  const customerInteractions = useMemo(
    () =>
      selectedCustomer
        ? interactions
            .filter((i) => i.customer_id === selectedCustomer.id)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
        : [],
    [interactions, selectedCustomer],
  );

  const totalSpent = useMemo(
    () =>
      customerTickets
        .filter((t) => t.status === 'completed')
        .reduce((sum, t) => sum + (t.final_amount || t.quoted_amount || 0), 0),
    [customerTickets],
  );

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim() || !cPhone.trim()) return;
    const ts = nowIso();
    const record: Customer = {
      id: newId(),
      name: cName.trim(),
      company: cCompany.trim(),
      phone: cPhone.trim(),
      email: cEmail.trim(),
      messaging_handle: cMsg.trim(),
      tier: cTier,
      tags: cTags
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean),
      internal_notes: cNotes.trim(),
      created_by: staff.id,
      created_at: ts,
      updated_at: ts,
      deleted_at: null,
    };
    await saveAndQueue('customers', record);
    setCName('');
    setCCompany('');
    setCPhone('');
    setCEmail('');
    setCMsg('');
    setCTier('regular');
    setCTags('');
    setCNotes('');
    setShowNewCustomer(false);
    onSelectCustomer(record.id);
  };

  const handleUpdateTier = async (customer: Customer, tier: CustomerTier) => {
    await saveAndQueue('customers', {
      ...customer,
      tier,
      updated_at: nowIso(),
    });
  };

  const handleUpdateNotes = async (customer: Customer, notes: string) => {
    await saveAndQueue('customers', {
      ...customer,
      internal_notes: notes,
      updated_at: nowIso(),
    });
  };

  const handleAddDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !dModel.trim()) return;
    const ts = nowIso();
    await saveAndQueue('devices', {
      id: newId(),
      customer_id: selectedCustomer.id,
      device_type: dType,
      brand: dBrand.trim(),
      model: dModel.trim(),
      serial_number: dSerial.trim(),
      spec_notes: dSpecs.trim(),
      created_at: ts,
      updated_at: ts,
      deleted_at: null,
    });
    setDBrand('');
    setDModel('');
    setDSerial('');
    setDSpecs('');
    setShowAddDevice(false);
  };

  const handleAddInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !iSummary.trim()) return;
    const ts = nowIso();
    await saveAndQueue('crm_interactions', {
      id: newId(),
      customer_id: selectedCustomer.id,
      ticket_id: null,
      channel: iChannel,
      summary: iSummary.trim(),
      next_follow_up_at: iFollowUpDate ? new Date(`${iFollowUpDate}T10:00:00`).toISOString() : null,
      follow_up_done: false,
      staff_id: staff.id,
      staff_name: staff.full_name,
      created_at: ts,
      updated_at: ts,
    });
    setISummary('');
    setIFollowUpDate('');
  };

  const handleToggleFollowUpDone = async (item: CrmInteraction) => {
    await saveAndQueue('crm_interactions', {
      ...item,
      follow_up_done: !item.follow_up_done,
      updated_at: nowIso(),
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left List */}
      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">客戶總檔（{filteredCustomers.length}）</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => exportCustomersExcel(filteredCustomers, tickets)}
                title="將目前篩選客戶匯出為 Excel (.xlsx)"
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                匯出 Excel
              </button>
              <button
                type="button"
                onClick={() => setShowNewCustomer((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <UserPlus className="h-3.5 w-3.5" />
                新增客戶
              </button>
            </div>
          </div>

          <div className="mt-3 flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜尋姓名、電話、公司或標籤..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as CustomerTier | 'all')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="all">全部等級</option>
              {Object.entries(TIER_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          {showNewCustomer && (
            <form
              onSubmit={handleCreateCustomer}
              className="mt-4 space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 text-xs"
            >
              <div className="font-semibold text-blue-950">建立新客戶資料</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="客戶姓名 *"
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <input
                  required
                  value={cPhone}
                  onChange={(e) => setCPhone(e.target.value)}
                  placeholder="聯絡電話 *"
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={cCompany}
                  onChange={(e) => setCCompany(e.target.value)}
                  placeholder="公司 / 單位（選填）"
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <select
                  value={cTier}
                  onChange={(e) => setCTier(e.target.value as CustomerTier)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                >
                  {Object.entries(TIER_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={cMsg}
                  onChange={(e) => setCMsg(e.target.value)}
                  placeholder="WhatsApp / 其他聯絡"
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <input
                  value={cEmail}
                  onChange={(e) => setCEmail(e.target.value)}
                  placeholder="Email（選填）"
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </div>
              <input
                value={cTags}
                onChange={(e) => setCTags(e.target.value)}
                placeholder="標籤（逗號分隔，例：設計師, 重視資料備份）"
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
              />
              <textarea
                rows={2}
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                placeholder="內部注意事項（僅職員可見）"
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewCustomer(false)}
                  className="rounded border border-slate-300 bg-white px-3 py-1.5 text-slate-600"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700"
                >
                  儲存客戶
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="space-y-2">
          {filteredCustomers.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              尚無符合的客戶資料
            </div>
          ) : (
            filteredCustomers.map((c) => {
              const active = selectedCustomer?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectCustomer(c.id)}
                  className={`w-full rounded-xl border p-3.5 text-left transition ${
                    active
                      ? 'border-blue-500 bg-blue-50/70 ring-2 ring-blue-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {c.name}
                        {c.company && (
                          <span className="ml-1.5 text-xs font-normal text-slate-500">
                            · {c.company}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-600">
                        <Phone className="h-3 w-3" />
                        <span>{c.phone}</span>
                        {c.messaging_handle && <span>· {c.messaging_handle}</span>}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${TIER_META[c.tier].badgeClass}`}
                    >
                      {TIER_META[c.tier].label}
                    </span>
                  </div>
                  {c.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {c.tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600"
                        >
                          <Tag className="h-2.5 w-2.5" />
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Customer 360 Detail */}
      <div className="lg:col-span-7">
        {!selectedCustomer ? (
          <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500">
            請從左側選擇一位客戶，檢視名下設備、歷次維修與 CRM 跟進紀錄
          </div>
        ) : (
          <div className="space-y-5">
            {/* Customer Summary Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-slate-900">{selectedCustomer.name}</h2>
                    <select
                      value={selectedCustomer.tier}
                      onChange={(e) =>
                        handleUpdateTier(selectedCustomer, e.target.value as CustomerTier)
                      }
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TIER_META[selectedCustomer.tier].badgeClass}`}
                    >
                      {Object.entries(TIER_META).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    電話：{selectedCustomer.phone}
                    {selectedCustomer.company && ` · 公司：${selectedCustomer.company}`}
                    {selectedCustomer.messaging_handle && ` · ${selectedCustomer.messaging_handle}`}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-slate-100 px-3 py-2 text-right">
                    <div className="text-[10px] text-slate-500">累計結案消費</div>
                    <div className="text-sm font-bold text-slate-900">
                      {formatCurrency(totalSpent)}（{customerTickets.length} 單）
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCreateTicketForCustomer(selectedCustomer.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    幫他開新維修單
                  </button>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                <div className="text-[11px] font-semibold text-amber-900">
                  內部客戶備忘（僅職員可見，不會印出）
                </div>
                <textarea
                  rows={2}
                  defaultValue={selectedCustomer.internal_notes}
                  key={selectedCustomer.id}
                  onBlur={(e) => {
                    if (e.target.value !== selectedCustomer.internal_notes) {
                      handleUpdateNotes(selectedCustomer, e.target.value);
                    }
                  }}
                  placeholder="輸入客人口味偏好、付款習慣、注意事項..."
                  className="mt-1 w-full rounded border border-amber-200 bg-white px-2.5 py-1.5 text-xs focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Devices Section */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Laptop className="h-4 w-4 text-blue-600" />
                  名下設備資產（{customerDevices.length}）
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddDevice((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新增設備
                </button>
              </div>

              {showAddDevice && (
                <form
                  onSubmit={handleAddDevice}
                  className="mt-3 grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-2"
                >
                  <select
                    value={dType}
                    onChange={(e) => setDType(e.target.value as DeviceType)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  >
                    {Object.entries(DEVICE_TYPE_META).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <input
                    value={dBrand}
                    onChange={(e) => setDBrand(e.target.value)}
                    placeholder="牌子（ASUS / Lenovo / Dell / 自組）"
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    required
                    value={dModel}
                    onChange={(e) => setDModel(e.target.value)}
                    placeholder="型號 / 規格 *"
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    value={dSerial}
                    onChange={(e) => setDSerial(e.target.value)}
                    placeholder="序號 S/N（選填）"
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    value={dSpecs}
                    onChange={(e) => setDSpecs(e.target.value)}
                    placeholder="規格 / 升級備註（如 32G RAM / 已換 SSD）"
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5 sm:col-span-2"
                  />
                  <div className="flex justify-end gap-2 sm:col-span-2">
                    <button
                      type="button"
                      onClick={() => setShowAddDevice(false)}
                      className="rounded border border-slate-300 bg-white px-3 py-1"
                    >
                      取消
                    </button>
                    <button
                      type="submit"
                      className="rounded bg-blue-600 px-3 py-1 font-semibold text-white"
                    >
                      儲存設備
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {customerDevices.length === 0 ? (
                  <p className="text-xs text-slate-400">尚未登錄設備</p>
                ) : (
                  customerDevices.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs"
                    >
                      <div className="font-semibold text-slate-900">
                        {d.brand} {d.model}
                      </div>
                      <div className="text-slate-500">
                        {DEVICE_TYPE_META[d.device_type]}
                        {d.serial_number && ` · S/N: ${d.serial_number}`}
                      </div>
                      {d.spec_notes && (
                        <div className="mt-1 text-slate-600">規格備註：{d.spec_notes}</div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Repair History */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900">
                歷次維修紀錄（{customerTickets.length}）
              </h3>
              {customerTickets.length === 0 ? (
                <p className="mt-3 text-xs text-slate-400">尚無維修紀錄</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {customerTickets.map((t) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => onOpenTicket(t.id)}
                        className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left text-xs hover:bg-slate-50"
                      >
                        <div className="min-w-0 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-blue-700">{t.ticket_no}</span>
                            <span className="text-slate-400">{formatDateOnly(t.created_at)}</span>
                          </div>
                          <div className="mt-0.5 truncate text-slate-700">{t.symptom}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-semibold text-slate-800">
                            {formatCurrency(t.final_amount || t.quoted_amount)}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] ${TICKET_STATUS_META[t.status].badgeClass}`}
                          >
                            {TICKET_STATUS_META[t.status].label}
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* CRM Interactions Timeline */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <MessageSquarePlus className="h-4 w-4 text-indigo-600" />
                CRM 溝通與跟進時間軸（{customerInteractions.length}）
              </h3>

              <form
                onSubmit={handleAddInteraction}
                className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
              >
                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    value={iChannel}
                    onChange={(e) => setIChannel(e.target.value as InteractionChannel)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  >
                    {Object.entries(INTERACTION_CHANNEL_META).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0 text-slate-600">下次跟進日：</span>
                    <input
                      type="date"
                      value={iFollowUpDate}
                      onChange={(e) => setIFollowUpDate(e.target.value)}
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                </div>
                <textarea
                  required
                  rows={2}
                  value={iSummary}
                  onChange={(e) => setISummary(e.target.value)}
                  placeholder="記錄今次聯絡重點（例：已 WhatsApp 報價 HK$780，客人話考慮兩日）..."
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700"
                  >
                    新增溝通紀錄
                  </button>
                </div>
              </form>

              <ul className="mt-4 space-y-2.5">
                {customerInteractions.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                  >
                    <div className="flex items-center justify-between text-slate-500">
                      <span>
                        <strong className="text-slate-800">
                          {INTERACTION_CHANNEL_META[item.channel]}
                        </strong>{' '}
                        · {item.staff_name || '職員'} · {formatDateTime(item.created_at)}
                      </span>
                      {item.next_follow_up_at && (
                        <button
                          type="button"
                          onClick={() => handleToggleFollowUpDone(item)}
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            item.follow_up_done
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          {item.follow_up_done
                            ? '已跟進'
                            : `跟進日 ${formatDateOnly(item.next_follow_up_at)}`}
                        </button>
                      )}
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-slate-700">{item.summary}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
