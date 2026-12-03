import type { Customer, Device, RepairTicket } from '../types/crm';

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('zh-HK', {
    style: 'currency',
    currency: 'HKD',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('zh-HK', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateOnly(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('zh-HK', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

export function hoursSince(iso: string | null | undefined): number {
  if (!iso) return 0;
  const diff = Date.now() - new Date(iso).getTime();
  return Math.max(0, diff / (1000 * 60 * 60));
}

export function buildCustomerMessage(
  type: 'quote' | 'ready' | 'aftercare',
  customer: Customer | undefined,
  device: Device | undefined,
  ticket: RepairTicket,
  shopName: string,
): string {
  const customerName = customer ? `${customer.name} 您好` : '您好';
  const deviceLabel = device
    ? [device.brand, device.model].filter(Boolean).join(' ')
    : '送修電腦';

  if (type === 'quote') {
    return `${customerName}，呢度係「${shopName}」。\n你送修嘅【${deviceLabel}】（單號：${ticket.ticket_no}）師傅已經檢查完：\n• 檢查結果：${ticket.diagnosis || '待補充'}\n• 維修報價：${formatCurrency(ticket.quoted_amount)}（包 ${ticket.warranty_days} 日維修保養）\n請問係咪確認整呢？收到覆我就安排跟進，唔該晒！`;
  }
  if (type === 'ready') {
    const finalPrice = ticket.final_amount || ticket.quoted_amount;
    return `${customerName}，呢度係「${shopName}」。\n你部【${deviceLabel}】（單號：${ticket.ticket_no}）已經整好並測試正常！\n• 維修費用：${formatCurrency(finalPrice)}\n• 維修保養：${ticket.warranty_days} 日\n歡迎營業時間過嚟門市取機，唔該晒！`;
  }
  return `${customerName}，呢度係「${shopName}」。\n想問候下你上次整完部【${deviceLabel}】（單號：${ticket.ticket_no}），最近用落正唔正常？如果有任何問題歡迎隨時 WhatsApp 我哋！`;
}

/**
 * 將香港電話轉成 WhatsApp 連結格式 (8 位數自動補 852)
 */
export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 8) {
    return `852${digits}`;
  }
  return digits;
}

const REMARK_PREFIX = '備註：';

/**
 * 將資料庫文字欄位解析為「已勾選標籤」與「自由補充 Remark」，相容舊有純文字資料
 */
export function parseChecklistText(
  raw: string,
  knownPresets: string[],
): { selected: string[]; remark: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { selected: [], remark: '' };

  const lines = trimmed.split('\n');
  const firstTokens = lines[0]
    .split('、')
    .map((s) => s.trim())
    .filter(Boolean);

  const presetSet = new Set(knownPresets);
  const allKnownOnFirstLine =
    firstTokens.length > 0 && firstTokens.every((t) => presetSet.has(t));

  if (allKnownOnFirstLine) {
    const rest = lines.slice(1).join('\n');
    const remark = rest.startsWith(REMARK_PREFIX) ? rest.slice(REMARK_PREFIX.length) : rest;
    return { selected: firstTokens, remark: remark.trim() };
  }

  return { selected: [], remark: trimmed };
}

export function formatChecklistText(selected: string[], remark: string): string {
  const cleanTags = selected.map((s) => s.trim()).filter(Boolean);
  const cleanRemark = remark.trim();
  if (cleanTags.length > 0 && cleanRemark) {
    return `${cleanTags.join('、')}\n${REMARK_PREFIX}${cleanRemark}`;
  }
  if (cleanTags.length > 0) {
    return cleanTags.join('、');
  }
  return cleanRemark;
}
