/**
 * useOfflineQueue
 *
 * Monitors network connectivity and automatically flushes the offline
 * request queue when the app comes back online.
 *
 * Also exposes queue state so UI can show a "X pending actions" banner.
 */

import { useEffect, useState } from 'react';
import { useAppStore } from '../stores/appStore';
import { OfflineQueue, QueuedRequest } from '../services/offlineQueue';
import { ApiClient } from '../services/api';

async function executeQueuedRequest(req: QueuedRequest): Promise<boolean> {
  let response: { success: boolean };
  switch (req.method) {
    case 'POST':
      response = await ApiClient.post(req.endpoint, req.body);
      break;
    case 'PUT':
      response = await ApiClient.put(req.endpoint, req.body);
      break;
    case 'PATCH':
      response = await ApiClient.patch(req.endpoint, req.body);
      break;
    case 'DELETE':
      response = await ApiClient.delete(req.endpoint);
      break;
    default:
      return false;
  }
  return response.success;
}

export function useOfflineQueue(): { pendingCount: number } {
  const isOnline = useAppStore((s) => s.isOnline);
  const [queue, setQueue] = useState<QueuedRequest[]>([]);

  useEffect(() => {
    const unsub = OfflineQueue.subscribe(setQueue);
    return unsub;
  }, []);

  // Flush queue when coming back online
  useEffect(() => {
    if (!isOnline) return;
    if (queue.length === 0) return;

    OfflineQueue.flush(executeQueuedRequest).then(({ succeeded, dropped }) => {
      if (succeeded > 0 || dropped > 0) {
        console.log(`[OfflineQueue] Flushed: ${succeeded} succeeded, ${dropped} dropped`);
      }
    });
  }, [isOnline, queue.length]);

  return { pendingCount: queue.length };
}
