import Dexie, { type Table } from 'dexie';
import type {
  AppMeta,
  CrmInteraction,
  Customer,
  Device,
  RepairTicket,
  SyncQueueItem,
  SyncTableName,
} from '../types/crm';

class AaitCrmDatabase extends Dexie {
  customers!: Table<Customer, string>;
  devices!: Table<Device, string>;
  repair_tickets!: Table<RepairTicket, string>;
  crm_interactions!: Table<CrmInteraction, string>;
  sync_queue!: Table<SyncQueueItem, number>;
  meta!: Table<AppMeta, string>;

  constructor() {
    super('aait_repair_crm_v1');
    this.version(1).stores({
      customers: 'id, phone, name, tier, updated_at, deleted_at',
      devices: 'id, customer_id, serial_number, updated_at, deleted_at',
      repair_tickets: 'id, ticket_no, customer_id, device_id, status, updated_at, deleted_at',
      crm_interactions: 'id, customer_id, ticket_id, next_follow_up_at, follow_up_done, updated_at',
      sync_queue: '++id, table, record_id, queued_at',
      meta: 'key',
    });
  }
}

export const localDb = new AaitCrmDatabase();

export function nowIso(): string {
  return new Date().toISOString();
}

export function newId(): string {
  return crypto.randomUUID();
}

/**
 * 產生不重複、支援離線多台裝置的工單編號（例如 WO-20261203-A1B2）
 */
export async function generateTicketNo(): Promise<string> {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const prefix = await getMetaValue('device_code', 'S1');
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `WO-${ymd}-${prefix}-${suffix}`;
}

export async function getMetaValue(key: string, fallback = ''): Promise<string> {
  const row = await localDb.meta.get(key);
  return row ? row.value : fallback;
}

export async function setMetaValue(key: string, value: string): Promise<void> {
  await localDb.meta.put({ key, value });
}

type TableEntityMap = {
  customers: Customer;
  devices: Device;
  repair_tickets: RepairTicket;
  crm_interactions: CrmInteraction;
};

/**
 * 將資料寫入本機 IndexedDB，並在同一交易內加入待同步佇列（同筆紀錄去重覆寫）
 */
export async function saveAndQueue<T extends SyncTableName>(
  table: T,
  record: TableEntityMap[T],
  queueSync = true,
): Promise<void> {
  await localDb.transaction(
    'rw',
    [localDb[table], localDb.sync_queue],
    async () => {
      await (localDb[table] as Table<TableEntityMap[T], string>).put(record);
      if (!queueSync) return;

      const existing = await localDb.sync_queue
        .where('table')
        .equals(table)
        .filter((item) => item.record_id === record.id)
        .first();

      const item: SyncQueueItem = {
        ...(existing?.id ? { id: existing.id } : {}),
        table,
        record_id: record.id,
        op: 'upsert',
        payload: record as unknown as Record<string, unknown>,
        queued_at: nowIso(),
        attempts: 0,
      };
      await localDb.sync_queue.put(item);
    },
  );
}

/**
 * 匯出完整本機資料為 JSON 備份（離線時也能手動留存）
 */
export async function exportBackupJson(): Promise<string> {
  const [customers, devices, repair_tickets, crm_interactions] = await Promise.all([
    localDb.customers.toArray(),
    localDb.devices.toArray(),
    localDb.repair_tickets.toArray(),
    localDb.crm_interactions.toArray(),
  ]);
  return JSON.stringify(
    {
      exported_at: nowIso(),
      version: 1,
      customers,
      devices,
      repair_tickets,
      crm_interactions,
    },
    null,
    2,
  );
}

/**
 * 載入範例測試資料（僅當資料庫為空或使用者主動觸發時使用）
 */
export async function seedSampleData(staffId: string | null, staffName: string): Promise<void> {
  const count = await localDb.customers.count();
  if (count > 0) return;

  const ts = nowIso();
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
  const yesterday = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString();

  const c1: Customer = {
    id: newId(),
    name: '陳志明',
    company: '明光設計工作室',
    phone: '0912-345-678',
    email: 'ming@example.com',
    messaging_handle: 'LINE: ming_design',
    tier: 'vip',
    tags: ['設計師', '重視資料備份'],
    internal_notes: '老客戶，每次送修前務必先確認重要專案檔已備份至外接碟。',
    created_by: staffId,
    created_at: eightDaysAgo,
    updated_at: eightDaysAgo,
    deleted_at: null,
  };

  const c2: Customer = {
    id: newId(),
    name: '林佳穎',
    company: '',
    phone: '0988-222-333',
    email: '',
    messaging_handle: 'WhatsApp: 0988222333',
    tier: 'regular',
    tags: ['學生'],
    internal_notes: '',
    created_by: staffId,
    created_at: threeDaysAgo,
    updated_at: threeDaysAgo,
    deleted_at: null,
  };

  const d1: Device = {
    id: newId(),
    customer_id: c1.id,
    device_type: 'mac',
    brand: 'Apple',
    model: 'MacBook Pro 16" M2 Max',
    serial_number: 'C02YM123JGH5',
    spec_notes: '32GB RAM / 1TB SSD',
    created_at: eightDaysAgo,
    updated_at: eightDaysAgo,
    deleted_at: null,
  };

  const d2: Device = {
    id: newId(),
    customer_id: c2.id,
    device_type: 'laptop',
    brand: 'ASUS',
    model: 'ZenBook 14 OLED UX3402',
    serial_number: 'N8N0CX123456',
    spec_notes: '已加裝美光 1TB SSD',
    created_at: threeDaysAgo,
    updated_at: threeDaysAgo,
    deleted_at: null,
  };

  const t1: RepairTicket = {
    id: newId(),
    ticket_no: 'WO-SAMPLE-001',
    customer_id: c1.id,
    device_id: d1.id,
    assigned_staff_id: staffId,
    assigned_staff_name: staffName,
    status: 'ready_pickup',
    priority: 'urgent',
    symptom: 'Type-C 充電孔接觸不良，無法正常過電',
    intake_condition: '上蓋左下角有輕微磕碰痕，螢幕正常',
    accessories: '原廠 140W 充電器 + Type-C 線',
    device_password_hint: '密碼 2024****（內部測試用，不列印）',
    diagnosis: '更換 USB-C 子板並清潔主機板排線接點，燒機測試 2 小時正常',
    quoted_amount: 3800,
    parts_cost: 1200,
    final_amount: 3800,
    internal_notes: 'VIP 客戶，配件已貼標籤放 A2 櫃。',
    warranty_days: 90,
    quoted_at: eightDaysAgo,
    ready_at: eightDaysAgo,
    completed_at: null,
    created_at: eightDaysAgo,
    updated_at: eightDaysAgo,
    deleted_at: null,
  };

  const t2: RepairTicket = {
    id: newId(),
    ticket_no: 'WO-SAMPLE-002',
    customer_id: c2.id,
    device_id: d2.id,
    assigned_staff_id: staffId,
    assigned_staff_name: staffName,
    status: 'awaiting_quote',
    priority: 'normal',
    symptom: '風扇異音大、玩遊戲約 10 分鐘自動關機',
    intake_condition: 'D 面少一顆螺絲，外觀無明顯撞傷',
    accessories: '僅主機（無充電器）',
    device_password_hint: 'PIN: 1234',
    diagnosis: '散熱鰭片嚴重積灰、風扇軸承磨損且散熱膏乾裂；建議更換雙風扇模組 + PTM7950',
    quoted_amount: 2400,
    parts_cost: 680,
    final_amount: 0,
    internal_notes: '已先傳訊息報價，等客戶確認是否維修。',
    warranty_days: 60,
    quoted_at: threeDaysAgo,
    ready_at: null,
    completed_at: null,
    created_at: threeDaysAgo,
    updated_at: threeDaysAgo,
    deleted_at: null,
  };

  const i1: CrmInteraction = {
    id: newId(),
    customer_id: c2.id,
    ticket_id: t2.id,
    channel: 'whatsapp_line',
    summary: '已傳送散熱模組報價 $2,400 與清潔前後照片，客戶表示晚上與家人討論後回覆。',
    next_follow_up_at: yesterday,
    follow_up_done: false,
    staff_id: staffId,
    staff_name: staffName,
    created_at: threeDaysAgo,
    updated_at: ts,
  };

  await saveAndQueue('customers', c1, false);
  await saveAndQueue('customers', c2, false);
  await saveAndQueue('devices', d1, false);
  await saveAndQueue('devices', d2, false);
  await saveAndQueue('repair_tickets', t1, false);
  await saveAndQueue('repair_tickets', t2, false);
  await saveAndQueue('crm_interactions', i1, false);
}
