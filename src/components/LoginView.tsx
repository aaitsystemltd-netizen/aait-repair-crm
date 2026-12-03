import { useState } from 'react';
import { Database, KeyRound, Laptop, Lock, ShieldCheck, WifiOff } from 'lucide-react';
import {
  getSupabaseClient,
  getSupabaseConfig,
  saveRuntimeSupabaseConfig,
} from '../lib/supabase';
import type { StaffProfile } from '../types/crm';

interface LoginViewProps {
  shopName: string;
  isOnline: boolean;
  cachedStaff: StaffProfile | null;
  onAuthenticated: (staff: StaffProfile, mode: 'supabase' | 'local_demo') => void;
}

export function LoginView({
  shopName,
  isOnline,
  cachedStaff,
  onAuthenticated,
}: LoginViewProps) {
  const initialConfig = getSupabaseConfig();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [showConfig, setShowConfig] = useState(initialConfig.source === 'none');
  const [sbUrl, setSbUrl] = useState(initialConfig.url);
  const [sbKey, setSbKey] = useState(initialConfig.anonKey);
  const [configSavedMsg, setConfigSavedMsg] = useState('');

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    saveRuntimeSupabaseConfig(sbUrl, sbKey);
    setConfigSavedMsg('已儲存連線設定，現在可以使用職員帳號登入。');
    setError('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError('尚未設定 Supabase URL 與 Anon Key，請先展開下方連線設定或使用本機試用模式。');
      return;
    }

    setLoading(true);
    try {
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInErr || !data.user) {
        setError(signInErr?.message || '登入失敗，請確認帳號與密碼。');
        return;
      }

      const { data: profile, error: profileErr } = await supabase
        .from('staff_profiles')
        .select('id, full_name, role, is_active')
        .eq('id', data.user.id)
        .single();

      if (profileErr || !profile) {
        await supabase.auth.signOut();
        setError('此帳號尚未加入 staff_profiles 職員白名單，請聯絡店長啟用。');
        return;
      }

      if (!profile.is_active) {
        await supabase.auth.signOut();
        setError('此職員帳號已被停用，無法存取內部系統。');
        return;
      }

      onAuthenticated(profile as StaffProfile, 'supabase');
    } catch (err) {
      setError(err instanceof Error ? err.message : '登入時發生未預期錯誤');
    } finally {
      setLoading(false);
    }
  };

  const handleEnterOfflineCached = () => {
    if (!cachedStaff) return;
    onAuthenticated(cachedStaff, 'supabase');
  };

  const handleEnterLocalDemo = () => {
    onAuthenticated(
      {
        id: '00000000-0000-0000-0000-000000000001',
        full_name: '門市職員（本機試用）',
        role: 'admin',
        is_active: true,
      },
      'local_demo',
    );
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-700/60 bg-white p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Laptop className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">{shopName}</h1>
            <p className="text-xs font-medium text-slate-500">內部職員專用 · 維修與 CRM 系統</p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
          <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600" />
          <span>僅限授權職員登入；支援斷網離線操作與自動同步</span>
        </div>

        {!isOnline && cachedStaff && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
              <WifiOff className="h-4 w-4" />
              目前處於離線狀態
            </div>
            <p className="mt-1 text-xs text-amber-800">
              偵測到上次登入職員：<strong>{cachedStaff.full_name}</strong>。可直接進入離線作業，連網後再自動同步。
            </p>
            <button
              type="button"
              onClick={handleEnterOfflineCached}
              className="mt-3 w-full rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
            >
              以「{cachedStaff.full_name}」進入離線作業
            </button>
          </div>
        )}

        <form onSubmit={handleLogin} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">職員 Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@yourshop.com"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">密碼</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !isOnline}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            {loading ? '驗證中...' : isOnline ? '登入職員系統' : '離線中無法線上驗證'}
          </button>
        </form>

        <div className="mt-5 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            className="flex w-full items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <span className="inline-flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5" />
              Supabase 連線設定（{initialConfig.source === 'none' ? '尚未設定' : '已設定'}）
            </span>
            <span>{showConfig ? '收起' : '展開'}</span>
          </button>

          {showConfig && (
            <form onSubmit={handleSaveConfig} className="mt-3 space-y-2.5 rounded-lg bg-slate-50 p-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600">Supabase Project URL</label>
                <input
                  type="url"
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="https://xxxx.supabase.co"
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600">Supabase Anon Key</label>
                <input
                  type="text"
                  value={sbKey}
                  onChange={(e) => setSbKey(e.target.value)}
                  placeholder="eyJhbGciOi..."
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              {configSavedMsg && <p className="text-[11px] text-emerald-700">{configSavedMsg}</p>}
              <button
                type="submit"
                className="w-full rounded bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-900"
              >
                儲存本機連線設定
              </button>
            </form>
          )}
        </div>

        <div className="mt-4 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={handleEnterLocalDemo}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Database className="h-4 w-4 text-slate-500" />
            先以「本機離線試用模式」體驗系統（資料僅存本機）
          </button>
        </div>
      </div>
    </div>
  );
}
