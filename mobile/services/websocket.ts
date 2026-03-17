/**
 * Generic WebSocket manager with auto-reconnect, heartbeat, and event handling.
 */

export type WSEventType =
  | 'message'
  | 'open'
  | 'close'
  | 'error'
  | 'reconnecting'
  | 'reconnected'
  | 'typing'
  | 'delivery_status';

export interface WSEvent<T = any> {
  type: WSEventType;
  data?: T;
}

export type WSListener<T = any> = (event: WSEvent<T>) => void;

export interface WSManagerOptions {
  /** Full WebSocket URL including query params */
  url: string;
  /** Auth token appended as ?token= if url doesn't already include it */
  token?: string;
  /** Reconnect on close (default true) */
  autoReconnect?: boolean;
  /** Maximum reconnect attempts before giving up (default 10) */
  maxReconnectAttempts?: number;
  /** Base delay in ms for exponential backoff (default 1000) */
  baseReconnectDelay?: number;
  /** Maximum backoff delay (default 30000) */
  maxReconnectDelay?: number;
  /** Ping interval in ms (default 25000) */
  pingInterval?: number;
  /** Pong timeout in ms (default 10000) */
  pongTimeout?: number;
}

export class WSManager {
  private ws: WebSocket | null = null;
  private listeners: Map<WSEventType, Set<WSListener>> = new Map();
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private pongTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionalClose = false;
  private _isConnected = false;
  private _isReconnecting = false;

  private readonly url: string;
  private readonly autoReconnect: boolean;
  private readonly maxReconnectAttempts: number;
  private readonly baseReconnectDelay: number;
  private readonly maxReconnectDelay: number;
  private readonly pingInterval: number;
  private readonly pongTimeout: number;

  constructor(private options: WSManagerOptions) {
    // Build URL with token if not already present
    let wsUrl = options.url;
    if (options.token && !wsUrl.includes('token=')) {
      const separator = wsUrl.includes('?') ? '&' : '?';
      wsUrl = `${wsUrl}${separator}token=${options.token}`;
    }

    this.url = wsUrl;
    this.autoReconnect = options.autoReconnect ?? true;
    this.maxReconnectAttempts = options.maxReconnectAttempts ?? 10;
    this.baseReconnectDelay = options.baseReconnectDelay ?? 1000;
    this.maxReconnectDelay = options.maxReconnectDelay ?? 30000;
    this.pingInterval = options.pingInterval ?? 25000;
    this.pongTimeout = options.pongTimeout ?? 10000;
  }

  // ── Public API ────────────────────────────────────────────────

  get isConnected(): boolean {
    return this._isConnected;
  }

  get isReconnecting(): boolean {
    return this._isReconnecting;
  }

  connect(): void {
    this.intentionalClose = false;
    this.reconnectAttempts = 0;
    this._connect();
  }

  disconnect(): void {
    this.intentionalClose = true;
    this._isReconnecting = false;
    this.clearTimers();
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
    this._isConnected = false;
  }

  send(data: Record<string, any>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      console.warn('[WS] Cannot send — not connected');
      return false;
    }
    try {
      this.ws.send(JSON.stringify(data));
      return true;
    } catch (err) {
      console.error('[WS] Send error:', err);
      return false;
    }
  }

  on<T = any>(type: WSEventType, listener: WSListener<T>): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)!.add(listener as WSListener);
    return () => {
      this.listeners.get(type)?.delete(listener as WSListener);
    };
  }

  off(type: WSEventType, listener: WSListener): void {
    this.listeners.get(type)?.delete(listener);
  }

  removeAllListeners(): void {
    this.listeners.clear();
  }

  // ── Internal ──────────────────────────────────────────────────

  private _connect(): void {
    try {
      this.ws = new WebSocket(this.url);
    } catch (err) {
      console.error('[WS] Failed to create WebSocket:', err);
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this._isConnected = true;
      this.reconnectAttempts = 0;

      if (this._isReconnecting) {
        this._isReconnecting = false;
        this.emit('reconnected');
      }

      this.startHeartbeat();
      this.emit('open');
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        // Handle pong
        if (data.type === 'pong') {
          this.clearPongTimer();
          return;
        }

        // Handle typing indicator
        if (data.type === 'typing' || data.type === 'typing_start' || data.type === 'typing_stop') {
          this.emit('typing', data);
          return;
        }

        // Handle message acknowledgement
        if (data.type === 'message_ack') {
          this.emit('delivery_status', data);
          return;
        }

        // Handle delivery status
        if (data.type === 'delivery_status') {
          this.emit('delivery_status', data);
          return;
        }

        // All other messages
        this.emit('message', data);
      } catch {
        // Non-JSON message
        this.emit('message', { raw: event.data });
      }
    };

    this.ws.onclose = (event) => {
      this._isConnected = false;
      this.clearTimers();
      this.emit('close', { code: event.code, reason: event.reason });

      if (!this.intentionalClose && this.autoReconnect) {
        this.scheduleReconnect();
      }
    };

    this.ws.onerror = (event) => {
      console.error('[WS] Error:', event);
      this.emit('error', event);
    };
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.warn('[WS] Max reconnect attempts reached');
      this._isReconnecting = false;
      this.emit('close', { code: -1, reason: 'Max reconnect attempts reached' });
      return;
    }

    this._isReconnecting = true;
    this.reconnectAttempts++;

    const delay = Math.min(
      this.baseReconnectDelay * Math.pow(2, this.reconnectAttempts - 1),
      this.maxReconnectDelay
    );

    this.emit('reconnecting', { attempt: this.reconnectAttempts, delay });

    this.reconnectTimer = setTimeout(() => {
      this._connect();
    }, delay);
  }

  private startHeartbeat(): void {
    this.clearTimers();
    this.pingTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
        this.pongTimer = setTimeout(() => {
          console.warn('[WS] Pong timeout — closing connection');
          this.ws?.close(4000, 'Pong timeout');
        }, this.pongTimeout);
      }
    }, this.pingInterval);
  }

  private clearPongTimer(): void {
    if (this.pongTimer) {
      clearTimeout(this.pongTimer);
      this.pongTimer = null;
    }
  }

  private clearTimers(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.clearPongTimer();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private emit<T = any>(type: WSEventType, data?: T): void {
    const event: WSEvent<T> = { type, data };
    this.listeners.get(type)?.forEach((listener) => {
      try {
        listener(event);
      } catch (err) {
        console.error(`[WS] Listener error for "${type}":`, err);
      }
    });
  }
}
