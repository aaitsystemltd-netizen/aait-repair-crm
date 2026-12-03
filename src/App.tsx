import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  LayoutDashboard,
  Laptop,
  RefreshCw,
  Settings,
  Users,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { CustomersView } from './components/CustomersView';
import { DashboardView } from './components/DashboardView';
import { LoginView } from './components/LoginView';
import { ReceiptPrintModal } from './components/ReceiptPrintModal';
import { SettingsView } from './components/SettingsView';
import { TicketsView } from './components/TicketsView';
import { getMetaValue, localDb, seedSampleData, setMetaValue } from './db/localDb';
import { getSupabaseClient } from './lib/supabase';
import { syncWithSupabase } from './lib/sync';
import type { RepairTicket, StaffProfile } from './types/crm';

type NavTab = 'dashboard' | 'tickets' | 'customers' | 'settings';

const SHOP_NAME = import.meta.env.VITE_SHOP_NAME || 'AAIT 電腦維修中心';
const SHOP_PHONE = import.meta.env.VITE_SHOP_PHONE || '';

export function App() {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [cachedStaff, setCachedStaff] = useState<StaffProfile | null>(null);
  const [authMode, setAuthMode] = useState<'supabase' | 'local_demo'>('supabase');
  const [bootstrapped, setBootstrapped] = useState(false);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [preselectedCustomerForTicket, setPreselectedCustomerForTicket] = useState<string | null>(
    null,
  );
  const [printingTicket, setPrintingTicket] = useState<RepairTicket | null>(null);

  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState('');
  const [lastSyncMessage, setLastSyncMessage] = useState('');

  const customers = useLiveQuery(() => localDb.customers.toArray(), [], []);
  const devices = useLiveQuery(() => localDb.devices.toArray(), [], []);
  const tickets = useLiveQuery(() => localDb.repair_tickets.toArray(), [], []);
  const interactions = useLiveQuery(() => localDb.crm_interactions.toArray(), [], []);
  const syncQueue = useLiveQuery(() => localDb.sync_queue.toArray(), [], []);

  const triggerSync = useCallback(async () => {
    setIsSyncing(true);
    try {
      const result = await syncWithSupabase();
      if (result.syncedAt) {
        setLastSyncAt(result.syncedAt);
      }
      if (result.status === 'ok') {
        setLastSyncMessage(
          `同步完成：上傳 ${result.pushedCount} 筆、更新 ${result.pulledCount} 筆`,
        );
      } else if (result.status === 'partial_error') {
        setLastSyncMessage(`部分同步失敗：${result.errors[0]}`);
      } else if (result.status === 'offline') {
        setLastSyncMessage('目前離線，變更已暫存於本機');
      } else if (result.status === 'unauthenticated') {
        setLastSyncMessage('登入工作階段已過期，請重新登入以繼續雲端同步');
      }
    } finally {
      setIsSyncing(false);
    }
  }, []);

  // Network listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
    };
    const onOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Bootstrap cached staff & active Supabase session
  useEffect(() => {
    (async () => {
      const rawStaff = await getMetaValue('cached_staff', '');
      const savedSyncAt = await getMetaValue('last_sync_at', '');
      if (savedSyncAt) setLastSyncAt(savedSyncAt);

      let parsedCached: StaffProfile | null = null;
      if (rawStaff) {
        try {
          parsedCached = JSON.parse(rawStaff) as StaffProfile;
          setCachedStaff(parsedCached);
        } catch {
          // ignore corrupted meta
        }
      }

      const supabase = getSupabaseClient();
      if (supabase && navigator.onLine) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user) {
          const { data: profile } = await supabase
            .from('staff_profiles')
            .select('id, full_name, role, is_active')
            .eq('id', data.session.user.id)
            .single();
          if (profile && profile.is_active) {
            const sp = profile as StaffProfile;
            setStaff(sp);
            setAuthMode('supabase');
            await setMetaValue('cached_staff', JSON.stringify(sp));
          }
        }
      } else if (!navigator.onLine && parsedCached) {
        setStaff(parsedCached);
        setAuthMode('supabase');
      }

      setBootstrapped(true);
    })();
  }, []);

  // Auto-sync when online + authenticated with Supabase
  useEffect(() => {
    if (isOnline && staff && authMode === 'supabase') {
      triggerSync();
    }
  }, [isOnline, staff, authMode, triggerSync]);

  const handleAuthenticated = async (profile: StaffProfile, mode: 'supabase' | 'local_demo') => {
    setStaff(profile);
    setAuthMode(mode);
    if (mode === 'supabase') {
      await setMetaValue('cached_staff', JSON.stringify(profile));
      setCachedStaff(profile);
    } else {
      await seedSampleData(profile.id, profile.full_name);
    }
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseClient();
    if (supabase && authMode === 'supabase') {
      await supabase.auth.signOut();
    }
    setStaff(null);
  };

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const deviceMap = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices]);

  if (!bootstrapped) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        載入系統中...
      </div>
    );
  }

  if (!staff) {
    return (
      <LoginView
        shopName={SHOP_NAME}
        isOnline={isOnline}
        cachedStaff={cachedStaff}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Laptop className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">{SHOP_NAME}</div>
              <div className="text-[11px] text-slate-500">
                職員：{staff.full_name}
                {authMode === 'local_demo' && '（本機試用模式）'}
              </div>
            </div>
          </div>

          <nav className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs font-medium">
            {(
              [
                ['dashboard', '每日跟進', LayoutDashboard],
                ['tickets', '維修工單', Wrench],
                ['customers', '客戶 CRM', Users],
                ['settings', '同步與設定', Settings],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                  activeTab === id
                    ? 'bg-white font-semibold text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                isOnline
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {isOnline ? '線上' : '離線模式'}
            </span>

            {syncQueue.length > 0 && (
              <span className="rounded-full bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white">
                待同步 {syncQueue.length}
              </span>
            )}

            {authMode === 'supabase' && (
              <button
                type="button"
                onClick={triggerSync}
                disabled={!isOnline || isSyncing}
                title="立即同步至 Supabase"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                同步
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6">
        {activeTab === 'dashboard' && (
          <DashboardView
            customers={customers}
            devices={devices}
            tickets={tickets}
            interactions={interactions}
            shopName={SHOP_NAME}
            onOpenCustomer={(id) => {
              setSelectedCustomerId(id);
              setActiveTab('customers');
            }}
            onOpenTicket={(id) => {
              setSelectedTicketId(id);
              setActiveTab('tickets');
            }}
          />
        )}

        {activeTab === 'tickets' && (
          <TicketsView
            customers={customers}
            devices={devices}
            tickets={tickets}
            staff={staff}
            shopName={SHOP_NAME}
            selectedTicketId={selectedTicketId}
            preselectedCustomerId={preselectedCustomerForTicket}
            onSelectTicket={setSelectedTicketId}
            onClearPreselectedCustomer={() => setPreselectedCustomerForTicket(null)}
            onPrintTicket={setPrintingTicket}
          />
        )}

        {activeTab === 'customers' && (
          <CustomersView
            customers={customers}
            devices={devices}
            tickets={tickets}
            interactions={interactions}
            staff={staff}
            selectedCustomerId={selectedCustomerId}
            onSelectCustomer={setSelectedCustomerId}
            onOpenTicket={(id) => {
              setSelectedTicketId(id);
              setActiveTab('tickets');
            }}
            onCreateTicketForCustomer={(customerId) => {
              setPreselectedCustomerForTicket(customerId);
              setActiveTab('tickets');
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            staff={staff}
            authMode={authMode}
            isOnline={isOnline}
            syncQueue={syncQueue}
            isSyncing={isSyncing}
            lastSyncAt={lastSyncAt}
            lastSyncMessage={lastSyncMessage}
            onSyncNow={triggerSync}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {printingTicket && (
        <ReceiptPrintModal
          ticket={printingTicket}
          customer={customerMap.get(printingTicket.customer_id)}
          device={printingTicket.device_id ? deviceMap.get(printingTicket.device_id) : undefined}
          shopName={SHOP_NAME}
          shopPhone={SHOP_PHONE}
          onClose={() => setPrintingTicket(null)}
        />
      )}
    </div>
  );
}

export default App;
