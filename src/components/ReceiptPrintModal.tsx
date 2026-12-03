import { Printer, X } from 'lucide-react';
import { formatCurrency, formatDateTime } from '../lib/format';
import {
  DEVICE_TYPE_META,
  TICKET_STATUS_META,
  type Customer,
  type Device,
  type RepairTicket,
} from '../types/crm';

interface ReceiptPrintModalProps {
  ticket: RepairTicket;
  customer?: Customer;
  device?: Device;
  shopName: string;
  shopPhone: string;
  onClose: () => void;
}

/**
 * 客戶收據 / 取件憑證列印視窗（刻意排除零件成本、開機密碼與內部交接備註）
 */
export function ReceiptPrintModal({
  ticket,
  customer,
  device,
  shopName,
  shopPhone,
  onClose,
}: ReceiptPrintModalProps) {
  const displayAmount = ticket.final_amount > 0 ? ticket.final_amount : ticket.quoted_amount;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">客戶維修收據預覽</h3>
            <p className="text-xs text-slate-500">
              已自動隱藏內部成本、開機密碼提示與職員內部備註
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Printer className="h-4 w-4" />
              列印 / 存成 PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div id="printable-receipt" className="p-8 text-slate-900">
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{shopName}</h1>
              <p className="mt-1 text-sm text-slate-600">電腦維修收機 / 取機憑證</p>
              {shopPhone && <p className="text-sm text-slate-600">門市電話 / WhatsApp：{shopPhone}</p>}
            </div>
            <div className="text-right text-sm">
              <div className="font-mono text-base font-bold">{ticket.ticket_no}</div>
              <div className="mt-1 text-slate-600">收機時間：{formatDateTime(ticket.created_at)}</div>
              <div className="text-slate-600">狀態：{TICKET_STATUS_META[ticket.status].label}</div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 rounded-lg border border-slate-200 p-4 text-sm">
            <div>
              <div className="text-xs font-semibold uppercase text-slate-500">客戶資料</div>
              <div className="mt-1 font-semibold">{customer?.name ?? '—'}</div>
              {customer?.company && <div className="text-slate-600">{customer.company}</div>}
              <div className="text-slate-700">電話：{customer?.phone ?? '—'}</div>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase text-slate-500">送修設備</div>
              <div className="mt-1 font-semibold">
                {device ? `${device.brand} ${device.model}` : '未指定設備'}
              </div>
              {device && (
                <>
                  <div className="text-slate-600">類型：{DEVICE_TYPE_META[device.device_type]}</div>
                  {device.serial_number && (
                    <div className="font-mono text-xs text-slate-600">
                      S/N：{device.serial_number}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="mt-5 space-y-3 text-sm">
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="text-xs font-semibold text-slate-500">故障描述</div>
              <div className="mt-1 whitespace-pre-wrap">{ticket.symptom}</div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-xs font-semibold text-slate-500">外觀與機況紀錄</div>
                <div className="mt-1 whitespace-pre-wrap text-slate-700">
                  {ticket.intake_condition || '正常'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-xs font-semibold text-slate-500">隨附配件</div>
                <div className="mt-1 whitespace-pre-wrap text-slate-700">
                  {ticket.accessories || '無配件'}
                </div>
              </div>
            </div>

            {ticket.diagnosis && (
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-xs font-semibold text-slate-500">檢測與維修說明</div>
                <div className="mt-1 whitespace-pre-wrap">{ticket.diagnosis}</div>
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-between rounded-lg bg-slate-100 p-4">
            <div className="text-sm">
              <div>維修保養期：{ticket.warranty_days} 日（僅限本次維修項目）</div>
              <div className="text-xs text-slate-600">負責人員：{ticket.assigned_staff_name || '門市職員'}</div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-600">
                {ticket.final_amount > 0 ? '實收 / 應付金額' : '預估報價'}
              </div>
              <div className="text-xl font-bold">{formatCurrency(displayAmount)}</div>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-8 pt-4 text-xs text-slate-600">
            <div>
              <div className="mb-8">重要提示：送修前請自行備份重要資料，維修過程如因硬件故障引致資料遺失，本店恕不負責。通知取機起計超過 30 日未領取將酌收存倉費或作棄置處理。</div>
            </div>
            <div className="flex flex-col justify-end">
              <div className="border-t border-slate-400 pt-2 text-center">客戶確認簽署</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
