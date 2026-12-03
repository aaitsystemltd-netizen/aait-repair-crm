import type { Customer, Device, RepairTicket } from '../types/crm';

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('zh-TW', {
    style: 'currency',
    currency: 'TWD',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('zh-TW', {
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
  return d.toLocaleDateString('zh-TW', {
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
    : '送修設備';

  if (type === 'quote') {
    return `${customerName}，這裡是「${shopName}」。\n您送修的【${deviceLabel}】（單號：${ticket.ticket_no}）已完成檢測：\n• 檢測結果：${ticket.diagnosis || '待補充'}\n• 維修報價：${formatCurrency(ticket.quoted_amount)}（含維修保固 ${ticket.warranty_days} 天）\n請問是否同意進行維修呢？謝謝您！`;
  }
  if (type === 'ready') {
    const finalPrice = ticket.final_amount || ticket.quoted_amount;
    return `${customerName}，這裡是「${shopName}」。\n您送修的【${deviceLabel}】（單號：${ticket.ticket_no}）已維修完成並通過測試！\n• 應付金額：${formatCurrency(finalPrice)}\n• 維修保固：${ticket.warranty_days} 天\n歡迎於營業時間前來取件，謝謝您！`;
  }
  return `${customerName}，這裡是「${shopName}」。\n關心您先前在本店維修的【${deviceLabel}】（單號：${ticket.ticket_no}），目前使用狀況是否一切順暢呢？如有任何問題歡迎隨時聯繫我們！`;
}

export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('09') && digits.length === 10) {
    return `886${digits.slice(1)}`;
  }
  return digits;
}
