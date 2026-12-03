import { useEffect, useState } from 'react';
import {
  Database,
  Download,
  FileSpreadsheet,
  LogOut,
  RefreshCw,
  Server,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  exportBackupJson,
  getMetaValue,
  localDb,
  seedSampleData,
  setMetaValue,
} from '../db/localDb';
import { exportFullCrmExcel } from '../lib/exportExcel';
import { formatDateTime } from '../lib/format';
import { getSupabaseConfig, saveRuntimeSupabaseConfig } from '../lib/supabase';
import { STAFF_ROLE_META, type StaffProfile, type SyncQueueItem } from '../types/crm';

interface SettingsViewProps {
  staff: StaffProfile;
  authMode: 'supabase' | 'local_demo';
  isOnline: boolean;
  syncQueue: SyncQueueItem[];
  isSyncing: boolean;
  lastSyncAt: string;
  lastSyncMessage: string;
  onSyncNow: () => void;
  onSignOut: () => void;
}

export function SettingsView({
  staff,
  authMode,
  isOnline,
  syncQueue,
  isSyncing,
  lastSyncAt,
  lastSyncMessage,
  onSyncNow,
  onSignOut,
}: SettingsViewProps) {
  const cfg = getSupabaseConfig();
  const [deviceCode, setDeviceCode] = useState('S1');
  const [sbUrl, setSbUrl] = useState(cfg.url);
  const [sbKey, setSbKey] = useState(cfg.anonKey);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    getMetaValue('device_code', 'S1').then(setDeviceCode);
  }, []);

  const handleSaveDeviceCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = deviceCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'S1';
    setDeviceCode(cleaned);
    await setMetaValue('device_code', cleaned);
    setNotice(`已更新此台裝置的工單前綴碼為 ${cleaned}`);
  };

  const handleSaveSupabase = (e: React.FormEvent) => {
    e.preventDefault();
    saveRuntimeSupabaseConfig(sbUrl, sbKey);
    setNotice('已儲存本機 Supabase 連線設定。若切換專案建議登出後重新登入。');
  };

  const handleDownloadBackup = async () => {
    const json = await exportBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aait-crm-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadExcel = async () => {
    await exportFullCrmExcel();
    setNotice('已匯出完整 CRM Excel (.xlsx) 報表（含工單與毛利、客戶總檔、設備清單、CRM 跟進紀錄）。');
  };

  const handleSeedDemo = async () => {
    await seedSampleData(staff.id, staff.full_name, authMode === 'supabase');
    setNotice('已確認並載入範例資料（若已有資料則不覆蓋）。');
  };

  const handleDiscardQueueItem = async (id: number | undefined) => {
    if (id === undefined) return;
    await localDb.sync_queue.delete(id);
    setNotice('已從待同步佇列移除該項目。');
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Staff & Sync Status */}
      <div className="space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">目前登入職員</h2>
              <div className="mt-2 text-sm font-semibold text-slate-800">{staff.full_name}</div>
              <div className="text-xs text-slate-500">
                職位：{STAFF_ROLE_META[staff.role]} · 模式：
                {authMode === 'supabase' ? 'Supabase 雲端同步帳號' : '本機離線試用模式'}
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              登出 / 切換帳號
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              {isOnline ? (
                <Wifi className="h-4 w-4 text-emerald-600" />
              ) : (
                <WifiOff className="h-4 w-4 text-amber-600" />
              )}
              離線快取與同步佇列
            </h3>
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing || !isOnline || authMode !== 'supabase'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? '同步中...' : '立即同步'}
            </button>
          </div>

          <div className="mt-3 space-y-1 text-xs text-slate-600">
            <div>上次成功同步：{formatDateTime(lastSyncAt)}</div>
            <div>待同步項目：{syncQueue.length} 筆</div>
            {lastSyncMessage && <div className="text-blue-700">{lastSyncMessage}</div>}
          </div>

          {syncQueue.length > 0 && (
            <div className="mt-3 max-h-48 overflow-y-auto rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs">
              <div className="font-semibold text-amber-900">待推送變更清單：</div>
              <ul className="mt-1.5 space-y-1.5">
                {syncQueue.map((q) => (
                  <li key={q.id} className="flex items-start justify-between gap-2 text-amber-800">
                    <div>
                      • [{q.table}] {q.record_id.slice(0, 8)}…
                      {q.last_error && (
                        <span className="ml-1 text-rose-700">（錯誤：{q.last_error}）</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDiscardQueueItem(q.id)}
                      className="shrink-0 rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                    >
                      移除
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Database className="h-4 w-4 text-slate-700" />
            資料備份與範例資料
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            即使長時間離線，也能隨時匯出完整本機 IndexedDB 資料為 JSON 檔留底。
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              匯出完整 CRM Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              匯出本機 JSON 備份
            </button>
            <button
              type="button"
              onClick={handleSeedDemo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Sparkles className="h-3.5 w-3.5" />
              載入範例客戶與工單
            </button>
          </div>
        </div>
      </div>

      {/* Device Code & Supabase Config */}
      <div className="space-y-5">
        <form
          onSubmit={handleSaveDeviceCode}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h3 className="text-base font-bold text-slate-900">此台裝置代號（防離線撞單號）</h3>
          <p className="mt-1 text-xs text-slate-500">
            店內有多台櫃台電腦或平板時，建議各設不同代號（例如 <code className="rounded bg-slate-100 px-1">S1</code>、
            <code className="rounded bg-slate-100 px-1">S2</code>、<code className="rounded bg-slate-100 px-1">TB1</code>）。
          </p>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              maxLength={6}
              value={deviceCode}
              onChange={(e) => setDeviceCode(e.target.value)}
              className="w-32 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              儲存代號
            </button>
          </div>
        </form>

        <form
          onSubmit={handleSaveSupabase}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Server className="h-4 w-4 text-blue-600" />
            Supabase 連線設定
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            目前來源：{cfg.source === 'env' ? '環境變數 (.env / GitHub Variables)' : cfg.source === 'local' ? '此瀏覽器本機設定' : '尚未設定'}
          </p>
          <div className="mt-3 space-y-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700">Project URL</label>
              <input
                type="url"
                value={sbUrl}
                onChange={(e) => setSbUrl(e.target.value)}
                placeholder="https://xxxx.supabase.co"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Anon Public Key</label>
              <input
                type="text"
                value={sbKey}
                onChange={(e) => setSbKey(e.target.value)}
                placeholder="eyJhbGciOi..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700"
            >
              儲存連線設定
            </button>
          </div>
        </form>

        {notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            {notice}
          </div>
        )}
      </div>
    </div>
  );
}
