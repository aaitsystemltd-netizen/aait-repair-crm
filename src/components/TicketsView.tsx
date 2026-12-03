import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  Plus,
  Printer,
  Search,
  Wrench,
} from 'lucide-react';
import { generateTicketNo, newId, nowIso, saveAndQueue } from '../db/localDb';
import { exportTicketsExcel } from '../lib/exportExcel';
import {
  buildCustomerMessage,
  formatCurrency,
  formatDateTime,
  normalizePhoneForWhatsApp,
} from '../lib/format';
import {
  ACCESSORY_PRESETS,
  CONDITION_PRESETS,
  DEVICE_TYPE_META,
  TICKET_STATUS_META,
  type Customer,
  type Device,
  type DeviceType,
  type RepairTicket,
  type StaffProfile,
  type TicketPriority,
  type TicketStatus,
} from '../types/crm';
import { ChipChecklistField, SymptomChecklistField } from './ChecklistControls';

interface TicketsViewProps {
  customers: Customer[];
  devices: Device[];
  tickets: RepairTicket[];
  staff: StaffProfile;
  shopName: string;
  selectedTicketId: string | null;
  preselectedCustomerId: string | null;
  onSelectTicket: (id: string | null) => void;
  onClearPreselectedCustomer: () => void;
  onPrintTicket: (ticket: RepairTicket) => void;
}

export function TicketsView({
  customers,
  devices,
  tickets,
  staff,
  shopName,
  selectedTicketId,
  preselectedCustomerId,
  onSelectTicket,
  onClearPreselectedCustomer,
  onPrintTicket,
}: TicketsViewProps) {
  const [statusFilter, setStatusFilter] = useState<TicketStatus | 'active' | 'all'>('active');
  const [search, setSearch] = useState('');
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [copiedType, setCopiedType] = useState<string | null>(null);

  // New Intake Form
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('existing');
  const [intakeCustomerId, setIntakeCustomerId] = useState('');
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [intakeDeviceId, setIntakeDeviceId] = useState<string>('new');
  const [newDevType, setNewDevType] = useState<DeviceType>('laptop');
  const [newDevBrand, setNewDevBrand] = useState('');
  const [newDevModel, setNewDevModel] = useState('');
  const [newDevSerial, setNewDevSerial] = useState('');
  const [symptom, setSymptom] = useState('');
  const [intakeCondition, setIntakeCondition] = useState('');
  const [accessories, setAccessories] = useState('');
  const [passwordHint, setPasswordHint] = useState('');
  const [priority, setPriority] = useState<TicketPriority>('normal');

  useEffect(() => {
    if (preselectedCustomerId) {
      setCustomerMode('existing');
      setIntakeCustomerId(preselectedCustomerId);
      setShowNewTicket(true);
      onClearPreselectedCustomer();
    }
  }, [preselectedCustomerId, onClearPreselectedCustomer]);

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const deviceMap = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices]);

  const activeCustomers = useMemo(
    () => customers.filter((c) => !c.deleted_at).sort((a, b) => a.name.localeCompare(b.name)),
    [customers],
  );

  const intakeCustomerDevices = useMemo(
    () => devices.filter((d) => !d.deleted_at && d.customer_id === intakeCustomerId),
    [devices, intakeCustomerId],
  );

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets
      .filter((t) => !t.deleted_at)
      .filter((t) => {
        if (statusFilter === 'active') {
          return t.status !== 'completed' && t.status !== 'cancelled';
        }
        if (statusFilter === 'all') return true;
        return t.status === statusFilter;
      })
      .filter((t) => {
        if (!q) return true;
        const c = customerMap.get(t.customer_id);
        const d = t.device_id ? deviceMap.get(t.device_id) : undefined;
        return (
          t.ticket_no.toLowerCase().includes(q) ||
          t.symptom.toLowerCase().includes(q) ||
          (c?.name.toLowerCase().includes(q) ?? false) ||
          (c?.phone.toLowerCase().includes(q) ?? false) ||
          (d ? `${d.brand} ${d.model}`.toLowerCase().includes(q) : false)
        );
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [tickets, statusFilter, search, customerMap, deviceMap]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId && !t.deleted_at) ?? null,
    [tickets, selectedTicketId],
  );

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!symptom.trim()) return;

    const ts = nowIso();
    let targetCustomerId = intakeCustomerId;

    if (customerMode === 'new') {
      if (!newCustName.trim() || !newCustPhone.trim()) return;
      const newCust: Customer = {
        id: newId(),
        name: newCustName.trim(),
        company: '',
        phone: newCustPhone.trim(),
        email: '',
        messaging_handle: '',
        tier: 'regular',
        tags: [],
        internal_notes: '',
        created_by: staff.id,
        created_at: ts,
        updated_at: ts,
        deleted_at: null,
      };
      await saveAndQueue('customers', newCust);
      targetCustomerId = newCust.id;
    } else if (!targetCustomerId) {
      return;
    }

    let targetDeviceId: string | null = null;
    if (customerMode === 'new' || intakeDeviceId === 'new') {
      if (newDevModel.trim() || newDevBrand.trim()) {
        const newDev: Device = {
          id: newId(),
          customer_id: targetCustomerId,
          device_type: newDevType,
          brand: newDevBrand.trim(),
          model: newDevModel.trim() || 'Windows 電腦',
          serial_number: newDevSerial.trim(),
          spec_notes: '',
          created_at: ts,
          updated_at: ts,
          deleted_at: null,
        };
        await saveAndQueue('devices', newDev);
        targetDeviceId = newDev.id;
      }
    } else if (intakeDeviceId) {
      targetDeviceId = intakeDeviceId;
    }

    const ticketNo = await generateTicketNo();
    const ticket: RepairTicket = {
      id: newId(),
      ticket_no: ticketNo,
      customer_id: targetCustomerId,
      device_id: targetDeviceId,
      assigned_staff_id: staff.id,
      assigned_staff_name: staff.full_name,
      status: 'pending_diag',
      priority,
      symptom: symptom.trim(),
      intake_condition: intakeCondition.trim(),
      accessories: accessories.trim(),
      device_password_hint: passwordHint.trim(),
      diagnosis: '',
      quoted_amount: 0,
      parts_cost: 0,
      final_amount: 0,
      internal_notes: '',
      warranty_days: 30,
      quoted_at: null,
      ready_at: null,
      completed_at: null,
      created_at: ts,
      updated_at: ts,
      deleted_at: null,
    };
    await saveAndQueue('repair_tickets', ticket);

    setSymptom('');
    setIntakeCondition('');
    setAccessories('');
    setPasswordHint('');
    setNewCustName('');
    setNewCustPhone('');
    setNewDevBrand('');
    setNewDevModel('');
    setNewDevSerial('');
    setShowNewTicket(false);
    onSelectTicket(ticket.id);
  };

  const updateTicketField = async (ticket: RepairTicket, patch: Partial<RepairTicket>) => {
    const ts = nowIso();
    const nextStatus = patch.status ?? ticket.status;
    const extraTimestamps: Partial<RepairTicket> = {};
    if (patch.status === 'awaiting_quote' && !ticket.quoted_at) {
      extraTimestamps.quoted_at = ts;
    }
    if (patch.status === 'ready_pickup' && !ticket.ready_at) {
      extraTimestamps.ready_at = ts;
    }
    if (patch.status === 'completed' && !ticket.completed_at) {
      extraTimestamps.completed_at = ts;
    }

    await saveAndQueue('repair_tickets', {
      ...ticket,
      ...patch,
      ...extraTimestamps,
      status: nextStatus,
      updated_at: ts,
    });
  };

  const handleCopy = async (type: 'quote' | 'ready' | 'aftercare', ticket: RepairTicket) => {
    const customer = customerMap.get(ticket.customer_id);
    const device = ticket.device_id ? deviceMap.get(ticket.device_id) : undefined;
    const text = buildCustomerMessage(type, customer, device, ticket, shopName);
    await navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  };

  const selectedCustomer = selectedTicket ? customerMap.get(selectedTicket.customer_id) : undefined;
  const selectedDevice =
    selectedTicket && selectedTicket.device_id
      ? deviceMap.get(selectedTicket.device_id)
      : undefined;

  const grossProfit = selectedTicket
    ? (selectedTicket.final_amount || selectedTicket.quoted_amount || 0) -
      (selectedTicket.parts_cost || 0)
    : 0;

  return (
    <div className="space-y-4">
      {/* New Ticket Intake Drawer */}
      {showNewTicket && (
        <form
          onSubmit={handleCreateTicket}
          className="rounded-2xl border border-blue-200 bg-white p-5 shadow-md"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Wrench className="h-4 w-4 text-blue-600" />
              新收機開單（Windows 主機 / 手提電腦）
            </h3>
            <button
              type="button"
              onClick={() => setShowNewTicket(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              關閉
            </button>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-12">
            {/* Left: Customer & Device */}
            <div className="space-y-2.5 rounded-xl bg-slate-50 p-3.5 text-xs lg:col-span-5">
              <div className="flex items-center justify-between font-semibold text-slate-800">
                <span>1. 客戶資料</span>
                <div className="flex gap-1 rounded-lg bg-slate-200 p-0.5">
                  <button
                    type="button"
                    onClick={() => setCustomerMode('existing')}
                    className={`rounded-md px-2 py-0.5 ${
                      customerMode === 'existing' ? 'bg-white font-semibold shadow-xs' : ''
                    }`}
                  >
                    舊客
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerMode('new')}
                    className={`rounded-md px-2 py-0.5 ${
                      customerMode === 'new' ? 'bg-white font-semibold shadow-xs' : ''
                    }`}
                  >
                    新客
                  </button>
                </div>
              </div>

              {customerMode === 'existing' ? (
                <select
                  required
                  value={intakeCustomerId}
                  onChange={(e) => {
                    setIntakeCustomerId(e.target.value);
                    setIntakeDeviceId('new');
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">-- 請選擇客戶 --</option>
                  {activeCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    placeholder="客戶姓名 *"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                  />
                  <input
                    required
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                    placeholder="香港電話（例 91234567）*"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                  />
                </div>
              )}

              <div className="pt-1 font-semibold text-slate-800">2. 送修設備</div>
              {customerMode === 'existing' && intakeCustomerDevices.length > 0 && (
                <select
                  value={intakeDeviceId}
                  onChange={(e) => setIntakeDeviceId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {intakeCustomerDevices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.brand} {d.model} {d.serial_number ? `(${d.serial_number})` : ''}
                    </option>
                  ))}
                  <option value="new">+ 登記一部新電腦 / 設備</option>
                </select>
              )}

              {(customerMode === 'new' ||
                intakeDeviceId === 'new' ||
                intakeCustomerDevices.length === 0) && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewDevType('laptop')}
                      className={`rounded-lg border py-1.5 font-semibold ${
                        newDevType === 'laptop'
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-300 bg-white text-slate-600'
                      }`}
                    >
                      Windows 手提電腦
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewDevType('desktop')}
                      className={`rounded-lg border py-1.5 font-semibold ${
                        newDevType === 'desktop'
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-300 bg-white text-slate-600'
                      }`}
                    >
                      Windows 桌上主機
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newDevType}
                      onChange={(e) => setNewDevType(e.target.value as DeviceType)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                    >
                      {Object.entries(DEVICE_TYPE_META).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <input
                      value={newDevBrand}
                      onChange={(e) => setNewDevBrand(e.target.value)}
                      placeholder="牌子（ASUS / Lenovo / 自組）"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                    />
                    <input
                      value={newDevModel}
                      onChange={(e) => setNewDevModel(e.target.value)}
                      placeholder="型號 / CPU / 顯卡"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                    />
                    <input
                      value={newDevSerial}
                      onChange={(e) => setNewDevSerial(e.target.value)}
                      placeholder="機身編號 S/N（選填）"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2.5 pt-2">
                <ChipChecklistField
                  label="隨附配件（可勾選）"
                  presets={ACCESSORY_PRESETS}
                  value={accessories}
                  placeholder="其他配件補充（例：外置硬碟、HDMI線）"
                  onCommit={setAccessories}
                  commitOnType
                />
                <ChipChecklistField
                  label="收機外觀檢查（可勾選）"
                  presets={CONDITION_PRESETS}
                  value={intakeCondition}
                  placeholder="其他外觀 Remark（例：左下角微崩）"
                  onCommit={setIntakeCondition}
                  commitOnType
                />
                <input
                  value={passwordHint}
                  onChange={(e) => setPasswordHint(e.target.value)}
                  placeholder="Windows 開機密碼 / PIN（僅內部用，不列印）"
                  className="w-full rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2"
                />
              </div>
            </div>

            {/* Right: Symptom Checkboxes */}
            <div className="space-y-2.5 rounded-xl bg-slate-50 p-3.5 text-xs lg:col-span-7">
              <div className="flex items-center justify-between font-semibold text-slate-800">
                <span>3. 故障現象勾選（可多選 + Remark）*</span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-rose-700">
                  <input
                    type="checkbox"
                    checked={priority === 'urgent'}
                    onChange={(e) => setPriority(e.target.checked ? 'urgent' : 'normal')}
                  />
                  急件處理
                </label>
              </div>
              <SymptomChecklistField
                value={symptom}
                onCommit={setSymptom}
                commitOnType
                required
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewTicket(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              建立維修工單
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Tickets List */}
        <div className="space-y-3 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                維修工單（{filteredTickets.length}）
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => exportTicketsExcel(filteredTickets, customers, devices)}
                  title="將目前篩選工單匯出為 Excel (.xlsx)"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  匯出 Excel
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewTicket(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新收機開單
                </button>
              </div>
            </div>

            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜尋單號、電話、型號或故障..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className={`rounded-full px-2.5 py-1 font-medium ${
                  statusFilter === 'active'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                進行中
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`rounded-full px-2.5 py-1 font-medium ${
                  statusFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                全部
              </button>
              {Object.entries(TICKET_STATUS_META).map(([k, v]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStatusFilter(k as TicketStatus)}
                  className={`rounded-full px-2.5 py-1 font-medium ${
                    statusFilter === k ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {filteredTickets.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                尚無符合條件的工單
              </div>
            ) : (
              filteredTickets.map((t) => {
                const c = customerMap.get(t.customer_id);
                const d = t.device_id ? deviceMap.get(t.device_id) : undefined;
                const active = selectedTicket?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTicket(t.id)}
                    className={`w-full rounded-xl border p-3.5 text-left transition ${
                      active
                        ? 'border-blue-500 bg-blue-50/70 ring-2 ring-blue-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-blue-700">
                          {t.ticket_no}
                        </span>
                        {t.priority === 'urgent' && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                            急件
                          </span>
                        )}
                      </div>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${TICKET_STATUS_META[t.status].badgeClass}`}
                      >
                        {TICKET_STATUS_META[t.status].label}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-900">
                      {c?.name ?? '未知客戶'} · {c?.phone}
                      {d && (
                        <span className="ml-1.5 font-normal text-slate-500">
                          ({d.brand} {d.model})
                        </span>
                      )}
                    </div>
                    <div className="mt-1 truncate text-xs text-slate-600">{t.symptom}</div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Ticket Detail */}
        <div className="lg:col-span-7">
          {!selectedTicket ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500">
              請從左側選擇一張工單，勾選／更新故障情況、報價或列印取機收據
            </div>
          ) : (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-lg font-bold text-slate-900">
                      {selectedTicket.ticket_no}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TICKET_STATUS_META[selectedTicket.status].badgeClass}`}
                    >
                      {TICKET_STATUS_META[selectedTicket.status].label}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    客戶：<strong>{selectedCustomer?.name ?? '—'}</strong>（{selectedCustomer?.phone}）
                    {selectedDevice &&
                      ` · 設備：${selectedDevice.brand} ${selectedDevice.model}`}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    收機時間：{formatDateTime(selectedTicket.created_at)} · 負責師傅：
                    {selectedTicket.assigned_staff_name || '—'}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onPrintTicket(selectedTicket)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    列印客戶收據
                  </button>
                  {selectedCustomer?.phone && (
                    <a
                      href={`https://wa.me/${normalizePhoneForWhatsApp(selectedCustomer.phone)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      開 WhatsApp
                    </a>
                  )}
                </div>
              </div>

              {/* Status Pipeline */}
              <div>
                <div className="mb-1.5 text-xs font-semibold text-slate-600">工單進度</div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(TICKET_STATUS_META).map(([key, meta]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        updateTicketField(selectedTicket, { status: key as TicketStatus })
                      }
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        selectedTicket.status === key
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {meta.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Symptom Checkboxes + Customer-Facing Fields */}
              <div className="space-y-4 text-xs" key={selectedTicket.id}>
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <div className="mb-2 text-xs font-bold text-slate-800">
                    故障現象勾選 &amp; Remark
                  </div>
                  <SymptomChecklistField
                    value={selectedTicket.symptom}
                    onCommit={(val) => updateTicketField(selectedTicket, { symptom: val })}
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700">
                    師傅檢查結果與維修說明（會印在客戶收據）
                  </label>
                  <textarea
                    rows={2}
                    defaultValue={selectedTicket.diagnosis}
                    onBlur={(e) =>
                      e.target.value !== selectedTicket.diagnosis &&
                      updateTicketField(selectedTicket, { diagnosis: e.target.value })
                    }
                    placeholder="輸入檢查結果、更換零件說明..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                    <ChipChecklistField
                      label="收機外觀"
                      presets={CONDITION_PRESETS}
                      value={selectedTicket.intake_condition}
                      placeholder="其他外觀 Remark"
                      onCommit={(val) =>
                        updateTicketField(selectedTicket, { intake_condition: val })
                      }
                    />
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                    <ChipChecklistField
                      label="隨附配件"
                      presets={ACCESSORY_PRESETS}
                      value={selectedTicket.accessories}
                      placeholder="其他配件補充"
                      onCommit={(val) => updateTicketField(selectedTicket, { accessories: val })}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="font-semibold text-slate-700">對客報價（港幣 HK$）</label>
                    <input
                      type="number"
                      min={0}
                      defaultValue={selectedTicket.quoted_amount}
                      onBlur={(e) => {
                        const val = Number(e.target.value) || 0;
                        if (val !== selectedTicket.quoted_amount) {
                          updateTicketField(selectedTicket, { quoted_amount: val });
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">
                      實收金額（HK$） / 保養日數
                    </label>
                    <div className="mt-1 flex gap-2">
                      <input
                        type="number"
                        min={0}
                        defaultValue={selectedTicket.final_amount}
                        onBlur={(e) => {
                          const val = Number(e.target.value) || 0;
                          if (val !== selectedTicket.final_amount) {
                            updateTicketField(selectedTicket, { final_amount: val });
                          }
                        }}
                        placeholder="實收金額"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      />
                      <input
                        type="number"
                        min={0}
                        defaultValue={selectedTicket.warranty_days}
                        onBlur={(e) => {
                          const val = Number(e.target.value) || 0;
                          if (val !== selectedTicket.warranty_days) {
                            updateTicketField(selectedTicket, { warranty_days: val });
                          }
                        }}
                        title="保養日數"
                        className="w-24 rounded-lg border border-slate-300 px-2.5 py-2"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Copy Customer Messages */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                <span className="font-semibold text-slate-700">一鍵複製 WhatsApp 話術：</span>
                {(
                  [
                    ['quote', '報價通知'],
                    ['ready', '通知取機'],
                    ['aftercare', '售後問候'],
                  ] as const
                ).map(([type, label]) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleCopy(type, selectedTicket)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {copiedType === type ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedType === type ? '已複製' : label}
                  </button>
                ))}
              </div>

              {/* Internal Only Block */}
              <div
                className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs"
                key={`internal-${selectedTicket.id}`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-bold text-amber-950">
                    <Lock className="h-3.5 w-3.5" />
                    僅限內部職員可見（收據絕對不會印出）
                  </span>
                  <span className="font-semibold text-emerald-800">
                    預估毛利：{formatCurrency(grossProfit)}
                  </span>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="font-semibold text-amber-900">零件來貨成本（HK$）</label>
                    <input
                      type="number"
                      min={0}
                      defaultValue={selectedTicket.parts_cost}
                      onBlur={(e) => {
                        const val = Number(e.target.value) || 0;
                        if (val !== selectedTicket.parts_cost) {
                          updateTicketField(selectedTicket, { parts_cost: val });
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-amber-900">Windows 開機密碼 / PIN</label>
                    <input
                      type="text"
                      defaultValue={selectedTicket.device_password_hint}
                      onBlur={(e) =>
                        e.target.value !== selectedTicket.device_password_hint &&
                        updateTicketField(selectedTicket, { device_password_hint: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-semibold text-amber-900">師傅交接 / 內部備註</label>
                    <textarea
                      rows={2}
                      defaultValue={selectedTicket.internal_notes}
                      onBlur={(e) =>
                        e.target.value !== selectedTicket.internal_notes &&
                        updateTicketField(selectedTicket, { internal_notes: e.target.value })
                      }
                      placeholder="內部交接注意事項、風險提醒..."
                      className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
