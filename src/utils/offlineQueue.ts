export type OfflineMutationType =
  | 'SAVE_JOURNAL'
  | 'SAVE_GRADES'
  | 'SAVE_ANECDOTAL'
  | 'SAVE_SCORE_POINT';

export interface OfflineMutation {
  id: string;
  type: OfflineMutationType;
  payload: unknown;
  createdAt: string;
  label: string;
}

const QUEUE_STORAGE_KEY = 'educloud_offline_mutations_v1';
const WORKSPACE_CACHE_KEY = 'educloud_workspace_cache_v1';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getStorage(customStorage?: StorageLike): StorageLike | null {
  if (customStorage) return customStorage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function getOfflineQueue(customStorage?: StorageLike): OfflineMutation[] {
  const storage = getStorage(customStorage);
  if (!storage) return [];
  try {
    const raw = storage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineMutation(
  mutation: Omit<OfflineMutation, 'id' | 'createdAt'>,
  customStorage?: StorageLike
): OfflineMutation[] {
  const storage = getStorage(customStorage);
  const current = getOfflineQueue(storage || undefined);
  const item: OfflineMutation = {
    ...mutation,
    id: `mut_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  const next = [...current, item];
  if (storage) {
    storage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function saveOfflineQueue(queue: OfflineMutation[], customStorage?: StorageLike) {
  const storage = getStorage(customStorage);
  if (!storage) return;
  if (queue.length === 0) {
    storage.removeItem(QUEUE_STORAGE_KEY);
  } else {
    storage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
  }
}

export async function flushOfflineQueue(
  executor: (mutation: OfflineMutation) => Promise<void>,
  customStorage?: StorageLike
): Promise<{ syncedCount: number; remainingCount: number; failedIds: string[] }> {
  const queue = getOfflineQueue(customStorage);
  if (queue.length === 0) {
    return { syncedCount: 0, remainingCount: 0, failedIds: [] };
  }

  const remaining: OfflineMutation[] = [];
  const failedIds: string[] = [];
  let syncedCount = 0;

  for (const item of queue) {
    try {
      await executor(item);
      syncedCount += 1;
    } catch {
      remaining.push(item);
      failedIds.push(item.id);
    }
  }

  saveOfflineQueue(remaining, customStorage);
  return {
    syncedCount,
    remainingCount: remaining.length,
    failedIds,
  };
}

export function cacheWorkspaceSnapshot(snapshot: unknown, customStorage?: StorageLike) {
  const storage = getStorage(customStorage);
  if (!storage) return;
  try {
    storage.setItem(WORKSPACE_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadWorkspaceSnapshot<T>(customStorage?: StorageLike): T | null {
  const storage = getStorage(customStorage);
  if (!storage) return null;
  try {
    const raw = storage.getItem(WORKSPACE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
