import writeXlsxFile, { type Row, type SheetData } from 'write-excel-file/browser';
import { localDb } from '../db/localDb';
import {
  DEVICE_TYPE_META,
  INTERACTION_CHANNEL_META,
  TICKET_STATUS_META,
  TIER_META,
  type CrmInteraction,
  type Customer,
  type Device,
  type RepairTicket,
} from '../types/crm';
import { formatDateOnly, formatDateTime } from './format';

function headerRow(titles: string[]): Row {
  return titles.map((title) => ({
    value: title,
    fontWeight: 'bold' as const,
    backgroundColor: '#dbeafe',
    color: '#1e3a8a',
  }));
}

function textCell(val: string | null | undefined) {
  return { type: String, value: val ?? '' };
}

function numCell(val: number | null | undefined) {
  return { type: Number, value: Number(val ?? 0), format: '#,##0' };
}

function buildTicketsSheetData(
  tickets: RepairTicket[],
  customerMap: Map<string, Customer>,
  deviceMap: Map<string, Device>,
): SheetData {
  const rows: Row[] = [
    headerRow([
      '工單編號',
      '收機時間',
      '狀態',
      '優先度',
      '客戶姓名',
      '聯絡電話',
      '設備類型',
      '牌子型號',
      '序號 S/N',
      '故障現象與 Remark',
      '檢查與維修說明',
      '對客報價 (HK$)',
      '零件成本 (HK$)',
      '實收金額 (HK$)',
      '預估毛利 (HK$)',
      '保養日數',
      '負責師傅',
      '隨附配件',
      '外觀檢查',
      '內部備註',
    ]),
  ];

  const sorted = [...tickets]
    .filter((t) => !t.deleted_at)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  for (const t of sorted) {
    const c = customerMap.get(t.customer_id);
    const d = t.device_id ? deviceMap.get(t.device_id) : undefined;
    const revenue = t.final_amount > 0 ? t.final_amount : t.quoted_amount;
    const profit = revenue - (t.parts_cost || 0);

    rows.push([
      textCell(t.ticket_no),
      textCell(formatDateTime(t.created_at)),
      textCell(TICKET_STATUS_META[t.status].label),
      textCell(t.priority === 'urgent' ? '急件' : '一般'),
      textCell(c?.name ?? ''),
      textCell(c?.phone ?? ''),
      textCell(d ? DEVICE_TYPE_META[d.device_type] : ''),
      textCell(d ? `${d.brand} ${d.model}`.trim() : ''),
      textCell(d?.serial_number ?? ''),
      textCell(t.symptom),
      textCell(t.diagnosis),
      numCell(t.quoted_amount),
      numCell(t.parts_cost),
      numCell(t.final_amount),
      numCell(profit),
      numCell(t.warranty_days),
      textCell(t.assigned_staff_name),
      textCell(t.accessories),
      textCell(t.intake_condition),
      textCell(t.internal_notes),
    ]);
  }

  return rows;
}

function buildCustomersSheetData(
  customers: Customer[],
  tickets: RepairTicket[],
): SheetData {
  const rows: Row[] = [
    headerRow([
      '客戶姓名',
      '公司名稱',
      '聯絡電話',
      'WhatsApp / 聯絡方式',
      'Email',
      '客戶等級',
      '標籤',
      '送修總單數',
      '累計結案消費 (HK$)',
      '內部客戶備忘',
      '建檔日期',
    ]),
  ];

  const ticketCountMap = new Map<string, number>();
  const spentMap = new Map<string, number>();

  for (const t of tickets) {
    if (t.deleted_at) continue;
    ticketCountMap.set(t.customer_id, (ticketCountMap.get(t.customer_id) ?? 0) + 1);
    if (t.status === 'completed') {
      const amount = t.final_amount > 0 ? t.final_amount : t.quoted_amount;
      spentMap.set(t.customer_id, (spentMap.get(t.customer_id) ?? 0) + amount);
    }
  }

  const sorted = [...customers]
    .filter((c) => !c.deleted_at)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  for (const c of sorted) {
    rows.push([
      textCell(c.name),
      textCell(c.company),
      textCell(c.phone),
      textCell(c.messaging_handle),
      textCell(c.email),
      textCell(TIER_META[c.tier].label),
      textCell(c.tags.join(', ')),
      numCell(ticketCountMap.get(c.id) ?? 0),
      numCell(spentMap.get(c.id) ?? 0),
      textCell(c.internal_notes),
      textCell(formatDateOnly(c.created_at)),
    ]);
  }

  return rows;
}

function buildDevicesSheetData(
  devices: Device[],
  customerMap: Map<string, Customer>,
): SheetData {
  const rows: Row[] = [
    headerRow([
      '客戶姓名',
      '聯絡電話',
      '設備類型',
      '牌子',
      '型號',
      '序號 S/N',
      '規格 / 升級備註',
      '建檔日期',
    ]),
  ];

  const sorted = [...devices]
    .filter((d) => !d.deleted_at)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  for (const d of sorted) {
    const c = customerMap.get(d.customer_id);
    rows.push([
      textCell(c?.name ?? ''),
      textCell(c?.phone ?? ''),
      textCell(DEVICE_TYPE_META[d.device_type]),
      textCell(d.brand),
      textCell(d.model),
      textCell(d.serial_number),
      textCell(d.spec_notes),
      textCell(formatDateOnly(d.created_at)),
    ]);
  }

  return rows;
}

function buildInteractionsSheetData(
  interactions: CrmInteraction[],
  customerMap: Map<string, Customer>,
): SheetData {
  const rows: Row[] = [
    headerRow([
      '聯絡時間',
      '客戶姓名',
      '聯絡電話',
      '聯絡途徑',
      '溝通摘要',
      '下次跟進日',
      '跟進狀態',
      '負責職員',
    ]),
  ];

  const sorted = [...interactions].sort((a, b) => b.created_at.localeCompare(a.created_at));

  for (const i of sorted) {
    const c = customerMap.get(i.customer_id);
    rows.push([
      textCell(formatDateTime(i.created_at)),
      textCell(c?.name ?? ''),
      textCell(c?.phone ?? ''),
      textCell(INTERACTION_CHANNEL_META[i.channel]),
      textCell(i.summary),
      textCell(i.next_follow_up_at ? formatDateOnly(i.next_follow_up_at) : ''),
      textCell(i.next_follow_up_at ? (i.follow_up_done ? '已跟進' : '待跟進') : '—'),
      textCell(i.staff_name),
    ]);
  }

  return rows;
}

/**
 * 匯出完整多工作表 CRM Excel (.xlsx)，包含：維修工單與毛利、客戶總檔、客戶設備、CRM 跟進紀錄
 */
export async function exportFullCrmExcel(): Promise<void> {
  const [customers, devices, tickets, interactions] = await Promise.all([
    localDb.customers.toArray(),
    localDb.devices.toArray(),
    localDb.repair_tickets.toArray(),
    localDb.crm_interactions.toArray(),
  ]);

  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const deviceMap = new Map(devices.map((d) => [d.id, d]));

  const today = new Date().toISOString().slice(0, 10);

  await writeXlsxFile(
    [
      {
        sheet: '維修工單與毛利',
        data: buildTicketsSheetData(tickets, customerMap, deviceMap),
        stickyRowsCount: 1,
        columns: [
          { width: 22 },
          { width: 18 },
          { width: 14 },
          { width: 8 },
          { width: 14 },
          { width: 14 },
          { width: 24 },
          { width: 24 },
          { width: 18 },
          { width: 34 },
          { width: 34 },
          { width: 15 },
          { width: 15 },
          { width: 15 },
          { width: 15 },
          { width: 10 },
          { width: 12 },
          { width: 22 },
          { width: 22 },
          { width: 28 },
        ],
      },
      {
        sheet: '客戶總檔 CRM',
        data: buildCustomersSheetData(customers, tickets),
        stickyRowsCount: 1,
        columns: [
          { width: 16 },
          { width: 20 },
          { width: 15 },
          { width: 20 },
          { width: 22 },
          { width: 14 },
          { width: 20 },
          { width: 12 },
          { width: 18 },
          { width: 32 },
          { width: 14 },
        ],
      },
      {
        sheet: '客戶電腦設備',
        data: buildDevicesSheetData(devices, customerMap),
        stickyRowsCount: 1,
        columns: [
          { width: 16 },
          { width: 15 },
          { width: 24 },
          { width: 16 },
          { width: 24 },
          { width: 20 },
          { width: 30 },
          { width: 14 },
        ],
      },
      {
        sheet: 'CRM 跟進紀錄',
        data: buildInteractionsSheetData(interactions, customerMap),
        stickyRowsCount: 1,
        columns: [
          { width: 18 },
          { width: 16 },
          { width: 15 },
          { width: 14 },
          { width: 42 },
          { width: 14 },
          { width: 10 },
          { width: 12 },
        ],
      },
    ],
    {
      fontFamily: 'Microsoft JhengHei',
      fontSize: 11,
    },
  ).toFile(`AAIT-CRM-完整報表-${today}.xlsx`);
}

/**
 * 依目前篩選結果匯出客戶名單 Excel (.xlsx)
 */
export async function exportCustomersExcel(
  customers: Customer[],
  tickets: RepairTicket[],
): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  await writeXlsxFile(
    buildCustomersSheetData(customers, tickets),
    {
      sheet: '客戶總檔 CRM',
      stickyRowsCount: 1,
      columns: [
        { width: 16 },
        { width: 20 },
        { width: 15 },
        { width: 20 },
        { width: 22 },
        { width: 14 },
        { width: 20 },
        { width: 12 },
        { width: 18 },
        { width: 32 },
        { width: 14 },
      ],
    },
    { fontFamily: 'Microsoft JhengHei', fontSize: 11 },
  ).toFile(`AAIT-客戶名單-${today}.xlsx`);
}

/**
 * 依目前篩選結果匯出維修工單 Excel (.xlsx)
 */
export async function exportTicketsExcel(
  tickets: RepairTicket[],
  customers: Customer[],
  devices: Device[],
): Promise<void> {
  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const deviceMap = new Map(devices.map((d) => [d.id, d]));
  const today = new Date().toISOString().slice(0, 10);

  await writeXlsxFile(
    buildTicketsSheetData(tickets, customerMap, deviceMap),
    {
      sheet: '維修工單與毛利',
      stickyRowsCount: 1,
      columns: [
        { width: 22 },
        { width: 18 },
        { width: 14 },
        { width: 8 },
        { width: 14 },
        { width: 14 },
        { width: 24 },
        { width: 24 },
        { width: 18 },
        { width: 34 },
        { width: 34 },
        { width: 15 },
        { width: 15 },
        { width: 15 },
        { width: 15 },
        { width: 10 },
        { width: 12 },
        { width: 22 },
        { width: 22 },
        { width: 28 },
      ],
    },
    { fontFamily: 'Microsoft JhengHei', fontSize: 11 },
  ).toFile(`AAIT-維修工單-${today}.xlsx`);
}
