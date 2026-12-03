export type StaffRole = 'admin' | 'tech' | 'frontdesk';
export type CustomerTier = 'regular' | 'vip' | 'corporate' | 'caution';
export type DeviceType = 'laptop' | 'desktop' | 'aio' | 'peripheral' | 'mac' | 'other';
export type TicketStatus =
  | 'pending_diag'
  | 'awaiting_quote'
  | 'in_repair'
  | 'ready_pickup'
  | 'completed'
  | 'cancelled';
export type TicketPriority = 'normal' | 'urgent';
export type InteractionChannel = 'whatsapp_line' | 'phone' | 'in_person' | 'email' | 'aftercare';

export interface StaffProfile {
  id: string;
  full_name: string;
  role: StaffRole;
  is_active: boolean;
}

export interface Customer {
  id: string;
  name: string;
  company: string;
  phone: string;
  email: string;
  messaging_handle: string;
  tier: CustomerTier;
  tags: string[];
  internal_notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Device {
  id: string;
  customer_id: string;
  device_type: DeviceType;
  brand: string;
  model: string;
  serial_number: string;
  spec_notes: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface RepairTicket {
  id: string;
  ticket_no: string;
  customer_id: string;
  device_id: string | null;
  assigned_staff_id: string | null;
  assigned_staff_name: string;
  status: TicketStatus;
  priority: TicketPriority;
  symptom: string;
  intake_condition: string;
  accessories: string;
  device_password_hint: string;
  diagnosis: string;
  quoted_amount: number;
  parts_cost: number;
  final_amount: number;
  internal_notes: string;
  warranty_days: number;
  quoted_at: string | null;
  ready_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CrmInteraction {
  id: string;
  customer_id: string;
  ticket_id: string | null;
  channel: InteractionChannel;
  summary: string;
  next_follow_up_at: string | null;
  follow_up_done: boolean;
  staff_id: string | null;
  staff_name: string;
  created_at: string;
  updated_at: string;
}

export type SyncTableName = 'customers' | 'devices' | 'repair_tickets' | 'crm_interactions';

export interface SyncQueueItem {
  id?: number;
  table: SyncTableName;
  record_id: string;
  op: 'upsert';
  payload: Record<string, unknown>;
  queued_at: string;
  attempts: number;
  last_error?: string;
}

export interface AppMeta {
  key: string;
  value: string;
}

export const TIER_META: Record<CustomerTier, { label: string; badgeClass: string }> = {
  regular: { label: '一般客戶', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  vip: { label: 'VIP 熟客', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' },
  corporate: { label: '公司 / 商業客', badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  caution: { label: '特別注意', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' },
};

export const DEVICE_TYPE_META: Record<DeviceType, string> = {
  laptop: 'Windows 手提電腦 (Laptop)',
  desktop: 'Windows 桌上主機 (Desktop)',
  aio: 'AIO 一體機',
  peripheral: '顯示器 / 配件周邊',
  mac: 'Mac / MacBook',
  other: '其他設備',
};

export const TICKET_STATUS_META: Record<
  TicketStatus,
  { label: string; badgeClass: string; order: number }
> = {
  pending_diag: {
    label: '待檢查',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    order: 1,
  },
  awaiting_quote: {
    label: '已報價待覆',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    order: 2,
  },
  in_repair: {
    label: '維修中',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
    order: 3,
  },
  ready_pickup: {
    label: '待取機',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    order: 4,
  },
  completed: {
    label: '已取機結案',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    order: 5,
  },
  cancelled: {
    label: '不維修 / 取消',
    badgeClass: 'bg-zinc-100 text-zinc-500 border-zinc-200',
    order: 6,
  },
};

export const INTERACTION_CHANNEL_META: Record<InteractionChannel, string> = {
  whatsapp_line: 'WhatsApp',
  phone: '電話聯絡',
  in_person: '門市現場',
  email: 'Email',
  aftercare: '售後跟進',
};

export const STAFF_ROLE_META: Record<StaffRole, string> = {
  admin: '店長 / 管理員',
  tech: '維修師傅',
  frontdesk: '門市接待',
};

export const WINDOWS_SYMPTOM_GROUPS: Array<{ group: string; items: string[] }> = [
  {
    group: '電源 / 開機',
    items: [
      '無法開機 / 無反應',
      '開機無畫面 (著燈/風扇轉)',
      '間歇性自動重啟 / 斷電',
      '無法充電 / 電池發脹',
      '充電口 (DC/Type-C) 鬆動',
    ],
  },
  {
    group: 'Windows 系統 / 軟件',
    items: [
      'Windows 藍屏 (BSOD)',
      '卡住轉圈 / 入唔到系統',
      '機慢 / 硬碟 100% / 彈廣告',
      '重裝 Windows / 資料轉移',
      '忘記密碼 / BitLocker 鎖住',
    ],
  },
  {
    group: '顯示 / 螢幕',
    items: [
      '螢幕爆裂 / 漏液',
      '花屏 / 閃屏 / 有線條',
      '外接 / 獨立顯卡無訊號',
    ],
  },
  {
    group: '散熱 / 硬件 / 意外',
    items: [
      '過熱 / 風扇大聲異音',
      '認唔到 SSD / 硬碟',
      'RAM / 底板異常',
      '鍵盤失靈 / Touchpad 無反應',
      'USB / HDMI 接口失靈',
      '入水 / 倒瀉飲品',
      '機殼 / 鉸鏈 (Hinge) 爆裂',
    ],
  },
];

export const ALL_WINDOWS_SYMPTOMS: string[] = WINDOWS_SYMPTOM_GROUPS.flatMap((g) => g.items);

export const ACCESSORY_PRESETS: string[] = [
  '純主機 (無配件)',
  '原廠火牛 (充電器)',
  '電源線',
  '電腦袋',
  '滑鼠 / USB接收器',
];

export const CONDITION_PRESETS: string[] = [
  '外觀正常',
  '機殼有花痕',
  '角位有撞凹',
  '底部缺螺絲',
  '螢幕有刮痕 / 壓印',
  '鉸鏈 (Hinge) 鬆動',
];
