import { get, set, del, keys } from 'idb-keyval';
import { useEffect, useState } from 'react';
import type { OfflineTripBundle, PendingMutation, TripRoom } from '../types/trip';

const BUNDLE_PREFIX = 'roadquest:offline-bundle:';
const QUEUE_PREFIX = 'roadquest:sync-queue:';

export async function saveOfflineBundle(room: TripRoom): Promise<OfflineTripBundle> {
  const code = room.roomCode.toUpperCase();
  const serialized = JSON.stringify(room);
  const bundle: OfflineTripBundle = {
    roomCode: code,
    tripId: room.tripId,
    downloadedAt: new Date().toISOString(),
    bundleSizeBytes: new Blob([serialized]).size,
    tripSnapshot: room,
  };
  await set(`${BUNDLE_PREFIX}${code}`, bundle);
  return bundle;
}

export async function getOfflineBundle(roomCode: string): Promise<OfflineTripBundle | null> {
  const code = roomCode.toUpperCase();
  const bundle = await get<OfflineTripBundle>(`${BUNDLE_PREFIX}${code}`);
  return bundle ?? null;
}

export async function deleteOfflineBundle(roomCode: string): Promise<void> {
  const code = roomCode.toUpperCase();
  await del(`${BUNDLE_PREFIX}${code}`);
}

export async function listOfflineBundles(): Promise<OfflineTripBundle[]> {
  const allKeys = await keys();
  const bundleKeys = allKeys.filter(
    (k): k is string => typeof k === 'string' && k.startsWith(BUNDLE_PREFIX)
  );
  const results: OfflineTripBundle[] = [];
  for (const key of bundleKeys) {
    const item = await get<OfflineTripBundle>(key);
    if (item) results.push(item);
  }
  return results.sort(
    (a, b) => new Date(b.downloadedAt).getTime() - new Date(a.downloadedAt).getTime()
  );
}

export async function getPendingMutations(roomCode: string): Promise<PendingMutation[]> {
  const code = roomCode.toUpperCase();
  const items = await get<PendingMutation[]>(`${QUEUE_PREFIX}${code}`);
  return items ?? [];
}

export async function queueOfflineMutation(
  roomCode: string,
  mutation: Omit<PendingMutation, 'id' | 'roomCode' | 'createdAt'>
): Promise<PendingMutation[]> {
  const code = roomCode.toUpperCase();
  const existing = await getPendingMutations(code);
  const next: PendingMutation[] = [
    ...existing,
    {
      ...mutation,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      roomCode: code,
      createdAt: new Date().toISOString(),
    },
  ];
  await set(`${QUEUE_PREFIX}${code}`, next);
  return next;
}

export async function clearPendingMutations(roomCode: string): Promise<void> {
  const code = roomCode.toUpperCase();
  await del(`${QUEUE_PREFIX}${code}`);
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
