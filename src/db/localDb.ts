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
export async function seedSampleData(
  staffId: string | null,
  staffName: string,
  queueSync = false,
): Promise<void> {
  const count = await localDb.customers.count();
  if (count > 0) return;

  const ts = nowIso();
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
  const yesterday = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString();

  const c1: Customer = {
    id: newId(),
    name: '陳志明',
    company: '明光設計公司',
    phone: '9123 4567',
    email: 'ming@example.hk',
    messaging_handle: 'WhatsApp: 91234567',
    tier: 'vip',
    tags: ['熟客', '重視資料備份'],
    internal_notes: '熟客，每次整機前必須先確認重要工作檔已備份至外置硬碟。',
    created_by: staffId,
    created_at: eightDaysAgo,
    updated_at: eightDaysAgo,
    deleted_at: null,
  };

  const c2: Customer = {
    id: newId(),
    name: '林佳穎',
    company: '',
    phone: '6888 2345',
    email: '',
    messaging_handle: 'WhatsApp: 68882345',
    tier: 'regular',
    tags: ['大專生'],
    internal_notes: '',
    created_by: staffId,
    created_at: threeDaysAgo,
    updated_at: threeDaysAgo,
    deleted_at: null,
  };

  const d1: Device = {
    id: newId(),
    customer_id: c1.id,
    device_type: 'desktop',
    brand: '自組 Windows 主機',
    model: 'i7-13700K / RTX 4070',
    serial_number: 'AAIT-PC-8821',
    spec_notes: '32GB DDR5 / 2TB NVMe SSD / Corsair 750W',
    created_at: eightDaysAgo,
    updated_at: eightDaysAgo,
    deleted_at: null,
  };

  const d2: Device = {
    id: newId(),
    customer_id: c2.id,
    device_type: 'laptop',
    brand: 'ASUS',
    model: 'ROG Zephyrus G14',
    serial_number: 'N8N0CX123456',
    spec_notes: 'Windows 11 Home / 已升級 1TB SSD',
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
    symptom: '開機無畫面 (著燈/風扇轉)、間歇性自動重啟 / 斷電\n備註：行 Adobe 剪片期間突然熄機，之後著機無畫面',
    intake_condition: '外觀正常',
    accessories: '純主機 (無配件)',
    device_password_hint: 'PIN: 2024****（內部測試用，不列印）',
    diagnosis: '檢查發現火牛 12V 供電不穩及一條 RAM 氧化接觸不良，已更換 750W 火牛及清潔記憶體插槽並燒機測試 2 小時正常',
    quoted_amount: 1180,
    parts_cost: 560,
    final_amount: 1180,
    internal_notes: 'VIP 熟客，舊火牛一併袋好交還客戶。',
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
    symptom: '過熱 / 風扇大聲異音、Windows 藍屏 (BSOD)\n備註：打機大約 10 分鐘就藍屏或者自動關機',
    intake_condition: '底部缺螺絲\n備註：客人自己曾拆過底蓋清塵',
    accessories: '原廠火牛 (充電器)',
    device_password_hint: '密碼: 1234',
    diagnosis: '散熱器積塵嚴重、風扇軸承磨損且原裝液金偏移；建議更換雙風扇模組及重塗 PTM7950 導熱貼',
    quoted_amount: 780,
    parts_cost: 220,
    final_amount: 0,
    internal_notes: '已 WhatsApp 報價連埋機內積塵相片，等客人覆實。',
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
    summary: '已 WhatsApp 報價換散熱風扇 + 清塵換散熱膏 HK$780，客人表示今晚同屋企人商量後覆實。',
    next_follow_up_at: yesterday,
    follow_up_done: false,
    staff_id: staffId,
    staff_name: staffName,
    created_at: threeDaysAgo,
    updated_at: ts,
  };

  await saveAndQueue('customers', c1, queueSync);
  await saveAndQueue('customers', c2, queueSync);
  await saveAndQueue('devices', d1, queueSync);
  await saveAndQueue('devices', d2, queueSync);
  await saveAndQueue('repair_tickets', t1, queueSync);
  await saveAndQueue('repair_tickets', t2, queueSync);
  await saveAndQueue('crm_interactions', i1, queueSync);
}
