/**
 * Offline Queue Service
 *
 * Queues mutating API requests (POST/PUT/PATCH/DELETE) made while offline
 * and automatically replays them in order when connectivity is restored.
 *
 * Usage:
 *   - Call OfflineQueue.enqueue(request) when you want to queue a mutation.
 *   - Call OfflineQueue.flush() after coming back online to replay the queue.
 *   - Subscribe to queue changes via OfflineQueue.subscribe().
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const QUEUE_STORAGE_KEY = 'offline_queue_v1';

export interface QueuedRequest {
  id: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  endpoint: string;
  body?: any;
  timestamp: number;
  retries: number;
  label?: string; // human-readable description for the pending banner
}

export interface QueueStats {
  count: number;
  oldestAt: number | null;
}

type QueueChangeListener = (queue: QueuedRequest[]) => void;

const MAX_RETRIES = 3;
const listeners: QueueChangeListener[] = [];
let _queue: QueuedRequest[] = [];
let _loaded = false;
let _flushing = false;

// ── Persistence ──────────────────────────────────────────────────────────────

async function _load(): Promise<void> {
  if (_loaded) return;
  try {
    const raw = await AsyncStorage.getItem(QUEUE_STORAGE_KEY);
    _queue = raw ? JSON.parse(raw) : [];
  } catch {
    _queue = [];
  }
  _loaded = true;
}

async function _save(): Promise<void> {
  try {
    await AsyncStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(_queue));
  } catch {
    // Non-fatal — worst case queue is lost on restart
  }
}

function _notify(): void {
  listeners.forEach((fn) => fn([..._queue]));
}

// ── Public API ───────────────────────────────────────────────────────────────

export const OfflineQueue = {
  /**
   * Subscribe to queue change notifications.
   * Returns an unsubscribe function.
   */
  subscribe(listener: QueueChangeListener): () => void {
    listeners.push(listener);
    // Deliver current state immediately
    listener([..._queue]);
    return () => {
      const idx = listeners.indexOf(listener);
      if (idx >= 0) listeners.splice(idx, 1);
    };
  },

  /**
   * Add a request to the queue.
   */
  async enqueue(req: Omit<QueuedRequest, 'id' | 'timestamp' | 'retries'>): Promise<void> {
    await _load();
    const item: QueuedRequest = {
      ...req,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: Date.now(),
      retries: 0,
    };
    _queue.push(item);
    await _save();
    _notify();
  },

  /**
   * Remove a specific request from the queue by ID.
   */
  async remove(id: string): Promise<void> {
    await _load();
    _queue = _queue.filter((r) => r.id !== id);
    await _save();
    _notify();
  },

  /**
   * Clear the entire queue (e.g. on logout).
   */
  async clear(): Promise<void> {
    _queue = [];
    _loaded = true;
    await _save();
    _notify();
  },

  /**
   * Get current queue snapshot.
   */
  async getQueue(): Promise<QueuedRequest[]> {
    await _load();
    return [..._queue];
  },

  /**
   * Get queue statistics.
   */
  async getStats(): Promise<QueueStats> {
    await _load();
    return {
      count: _queue.length,
      oldestAt: _queue.length ? _queue[0].timestamp : null,
    };
  },

  /**
   * Replay all queued requests in order.
   * Requests that succeed are removed; failed requests up to MAX_RETRIES
   * are kept for the next flush. Requests exceeding MAX_RETRIES are dropped.
   *
   * Accepts an executor function (avoids circular dep with ApiClient).
   */
  async flush(
    executor: (req: QueuedRequest) => Promise<boolean>
  ): Promise<{ succeeded: number; failed: number; dropped: number }> {
    if (_flushing) return { succeeded: 0, failed: 0, dropped: 0 };
    _flushing = true;

    await _load();
    const toProcess = [..._queue];
    let succeeded = 0;
    let failed = 0;
    let dropped = 0;

    for (const req of toProcess) {
      try {
        const ok = await executor(req);
        if (ok) {
          _queue = _queue.filter((r) => r.id !== req.id);
          succeeded++;
        } else {
          throw new Error('Executor returned false');
        }
      } catch {
        const idx = _queue.findIndex((r) => r.id === req.id);
        if (idx >= 0) {
          _queue[idx] = { ..._queue[idx], retries: _queue[idx].retries + 1 };
          if (_queue[idx].retries >= MAX_RETRIES) {
            _queue.splice(idx, 1);
            dropped++;
          } else {
            failed++;
          }
        }
      }
    }

    await _save();
    _notify();
    _flushing = false;

    return { succeeded, failed, dropped };
  },
};
