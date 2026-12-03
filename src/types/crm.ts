export type StaffRole = 'admin' | 'tech' | 'frontdesk';
export type CustomerTier = 'regular' | 'vip' | 'corporate' | 'caution';
export type DeviceType = 'laptop' | 'desktop' | 'mac' | 'aio' | 'peripheral' | 'other';
export type TicketStatus =
  | 'pending_diag'
  | 'awaiting_quote'
  | 'in_repair'
  | 'ready_pickup'
  | 'completed'
  | 'cancelled';
export type TicketPriority = 'normal' | 'urgent';
export type InteractionChannel = 'phone' | 'whatsapp_line' | 'in_person' | 'email' | 'aftercare';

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
  vip: { label: 'VIP 客戶', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' },
  corporate: { label: '企業合約', badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  caution: { label: '特別注意', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' },
};

export const DEVICE_TYPE_META: Record<DeviceType, string> = {
  laptop: '筆記型電腦',
  desktop: '桌上型電腦',
  mac: 'Mac / MacBook',
  aio: 'AIO 一體機',
  peripheral: '螢幕 / 周邊設備',
  other: '其他裝置',
};

export const TICKET_STATUS_META: Record<
  TicketStatus,
  { label: string; badgeClass: string; order: number }
> = {
  pending_diag: {
    label: '待檢測',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    order: 1,
  },
  awaiting_quote: {
    label: '報價待確認',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    order: 2,
  },
  in_repair: {
    label: '維修中',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
    order: 3,
  },
  ready_pickup: {
    label: '待取件',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    order: 4,
  },
  completed: {
    label: '已結案',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    order: 5,
  },
  cancelled: {
    label: '已取消 / 不修退件',
    badgeClass: 'bg-zinc-100 text-zinc-500 border-zinc-200',
    order: 6,
  },
};

export const INTERACTION_CHANNEL_META: Record<InteractionChannel, string> = {
  phone: '電話聯繫',
  whatsapp_line: 'WhatsApp / LINE',
  in_person: '現場溝通',
  email: 'Email',
  aftercare: '售後關懷',
};

export const STAFF_ROLE_META: Record<StaffRole, string> = {
  admin: '店長 / 管理員',
  tech: '維修工程師',
  frontdesk: '櫃台接待',
};
