import type { SupabaseClient } from '@supabase/supabase-js';
import { getMetaValue, localDb, setMetaValue } from '../db/localDb';
import type { SyncTableName } from '../types/crm';
import { getSupabaseClient } from './supabase';

const TABLE_SYNC_ORDER: SyncTableName[] = [
  'customers',
  'devices',
  'repair_tickets',
  'crm_interactions',
];

const DEMO_STAFF_ID = '00000000-0000-0000-0000-000000000001';

export interface SyncResult {
  status: 'ok' | 'offline' | 'unauthenticated' | 'unconfigured' | 'partial_error';
  pushedCount: number;
  pulledCount: number;
  errors: string[];
  syncedAt: string | null;
}

let activeSyncPromise: Promise<SyncResult> | null = null;

function sanitizeStaffRefs(
  payload: Record<string, unknown>,
  currentUserId: string,
): Record<string, unknown> {
  const copy = { ...payload };
  for (const field of ['created_by', 'assigned_staff_id', 'staff_id'] as const) {
    if (copy[field] === DEMO_STAFF_ID) {
      copy[field] = currentUserId;
    }
  }
  return copy;
}

/**
 * 若子表 (devices / repair_tickets / crm_interactions) 遇上外鍵不存在錯誤，
 * 自動從本機 IndexedDB 補推父表資料 (customer / device / ticket) 至 Supabase。
 */
async function ensureLocalParentsPushed(
  supabase: SupabaseClient,
  table: SyncTableName,
  payload: Record<string, unknown>,
  currentUserId: string,
): Promise<void> {
  if (table === 'customers') return;

  const customerId = typeof payload.customer_id === 'string' ? payload.customer_id : '';
  if (customerId) {
    const customer = await localDb.customers.get(customerId);
    if (customer) {
      await supabase
        .from('customers')
        .upsert(sanitizeStaffRefs(customer as unknown as Record<string, unknown>, currentUserId), {
          onConflict: 'id',
        });
    }
  }

  const deviceId = typeof payload.device_id === 'string' ? payload.device_id : '';
  if (deviceId) {
    const device = await localDb.devices.get(deviceId);
    if (device) {
      await supabase
        .from('devices')
        .upsert(device as unknown as Record<string, unknown>, { onConflict: 'id' });
    }
  }

  const ticketId = typeof payload.ticket_id === 'string' ? payload.ticket_id : '';
  if (ticketId) {
    const ticket = await localDb.repair_tickets.get(ticketId);
    if (ticket) {
      await supabase
        .from('repair_tickets')
        .upsert(sanitizeStaffRefs(ticket as unknown as Record<string, unknown>, currentUserId), {
          onConflict: 'id',
        });
    }
  }
}

/**
 * 執行雙向離線同步：先依父子表順序推播本機佇列至 Supabase，再增量拉取遠端最新資料
 */
export async function syncWithSupabase(): Promise<SyncResult> {
  if (activeSyncPromise) return activeSyncPromise;
  activeSyncPromise = runSync().finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
}

async function runSync(): Promise<SyncResult> {
  if (!navigator.onLine) {
    return { status: 'offline', pushedCount: 0, pulledCount: 0, errors: [], syncedAt: null };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return { status: 'unconfigured', pushedCount: 0, pulledCount: 0, errors: [], syncedAt: null };
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData.session) {
    return {
      status: 'unauthenticated',
      pushedCount: 0,
      pulledCount: 0,
      errors: sessionError ? [sessionError.message] : [],
      syncedAt: null,
    };
  }

  const currentUserId = sessionData.session.user.id;
  const errors: string[] = [];
  let pushedCount = 0;
  let pulledCount = 0;

  // 1. Push phase (ordered to satisfy foreign key constraints)
  const queueItems = await localDb.sync_queue.toArray();
  const orderWeight = (table: SyncTableName) => TABLE_SYNC_ORDER.indexOf(table);
  queueItems.sort((a, b) => {
    const wDiff = orderWeight(a.table) - orderWeight(b.table);
    return wDiff !== 0 ? wDiff : (a.id ?? 0) - (b.id ?? 0);
  });

  for (const item of queueItems) {
    const sanitized = sanitizeStaffRefs(item.payload, currentUserId);
    let { error } = await supabase
      .from(item.table)
      .upsert(sanitized, { onConflict: 'id' });

    // Self-heal missing parent records created in local demo / sample seed
    if (error && (error.code === '23503' || error.message.includes('foreign key constraint'))) {
      await ensureLocalParentsPushed(supabase, item.table, sanitized, currentUserId);
      const retry = await supabase.from(item.table).upsert(sanitized, { onConflict: 'id' });
      error = retry.error;
    }

    if (error) {
      errors.push(`[${item.table}] ${error.message}`);
      if (item.id !== undefined) {
        await localDb.sync_queue.update(item.id, {
          attempts: item.attempts + 1,
          last_error: error.message,
        });
      }
    } else {
      pushedCount += 1;
      if (item.id !== undefined) {
        await localDb.sync_queue.delete(item.id);
      }
    }
  }

  // 2. Pull phase (incremental by updated_at)
  const lastSyncAt = await getMetaValue('last_sync_at', '');
  const syncWindowStart = new Date(Date.now() - 5000).toISOString();
  const remainingQueue = await localDb.sync_queue.toArray();
  const pendingKeys = new Set(remainingQueue.map((q) => `${q.table}:${q.record_id}`));

  for (const table of TABLE_SYNC_ORDER) {
    let query = supabase.from(table).select('*');
    if (lastSyncAt) {
      query = query.gt('updated_at', lastSyncAt);
    }

    const { data, error } = await query;
    if (error) {
      errors.push(`[拉取 ${table}] ${error.message}`);
      continue;
    }

    if (data && data.length > 0) {
      const safeRows = data.filter((row) => !pendingKeys.has(`${table}:${String(row.id)}`));
      if (safeRows.length > 0) {
        await localDb.table(table).bulkPut(safeRows);
        pulledCount += safeRows.length;
      }
    }
  }

  if (errors.length === 0) {
    await setMetaValue('last_sync_at', syncWindowStart);
  }

  return {
    status: errors.length > 0 ? 'partial_error' : 'ok',
    pushedCount,
    pulledCount,
    errors,
    syncedAt: errors.length === 0 ? syncWindowStart : null,
  };
}
