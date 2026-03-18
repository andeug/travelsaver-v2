/**
 * WebSocket manager for admin portal live chat.
 *
 * Connects to /ws/chat/{sessionId}?token=... and provides:
 *  - Auto-reconnect with exponential back-off
 *  - Heartbeat ping/pong
 *  - Typed event callbacks
 */

export type ChatWSEventType =
  | 'open'
  | 'close'
  | 'error'
  | 'message'
  | 'typing_start'
  | 'typing_stop'
  | 'user_joined'
  | 'user_left'
  | 'message_ack'
  | 'read_receipt'
  | 'reconnecting'
  | 'reconnected'

export interface ChatWSMessage {
  type: string
  id?: string
  message_id?: string
  session_id?: string
  sender_id?: string
  sender_name?: string
  content?: string
  message_type?: string
  created_at?: string
  user_id?: string
  local_id?: string
  encrypted?: boolean
  timestamp?: string
  [key: string]: unknown
}

export type ChatWSListener = (data: ChatWSMessage) => void

interface ChatWSOptions {
  sessionId: string
  token: string
  /** Override the WebSocket URL prefix (default: auto-detect from window.location) */
  wsBaseUrl?: string
  maxReconnectAttempts?: number
  baseReconnectDelay?: number
  maxReconnectDelay?: number
  pingInterval?: number
  pongTimeout?: number
}

export class ChatWebSocket {
  private ws: WebSocket | null = null
  private listeners = new Map<ChatWSEventType, Set<ChatWSListener>>()
  private intentionalClose = false
  private reconnectAttempts = 0
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private pingTimer: ReturnType<typeof setInterval> | null = null
  private pongTimer: ReturnType<typeof setTimeout> | null = null

  private _isConnected = false
  private _isReconnecting = false

  private readonly url: string
  private readonly maxReconnectAttempts: number
  private readonly baseReconnectDelay: number
  private readonly maxReconnectDelay: number
  private readonly pingInterval: number
  private readonly pongTimeout: number

  constructor(options: ChatWSOptions) {
    // Build the WebSocket URL
    const wsBase =
      options.wsBaseUrl ??
      `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`
    this.url = `${wsBase}/ws/chat/${options.sessionId}?token=${options.token}`

    this.maxReconnectAttempts = options.maxReconnectAttempts ?? 10
    this.baseReconnectDelay = options.baseReconnectDelay ?? 1000
    this.maxReconnectDelay = options.maxReconnectDelay ?? 30000
    this.pingInterval = options.pingInterval ?? 25000
    this.pongTimeout = options.pongTimeout ?? 10000
  }

  // ── Public API ─────────────────────────────────────────────

  get isConnected(): boolean {
    return this._isConnected
  }

  get isReconnecting(): boolean {
    return this._isReconnecting
  }

  connect(): void {
    this.intentionalClose = false
    this.reconnectAttempts = 0
    this._connect()
  }

  disconnect(): void {
    this.intentionalClose = true
    this._isReconnecting = false
    this.clearTimers()
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect')
      this.ws = null
    }
    this._isConnected = false
  }

  send(data: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false
    }
    try {
      this.ws.send(JSON.stringify(data))
      return true
    } catch {
      return false
    }
  }

  sendTypingStart(): void {
    this.send({ type: 'typing_start' })
  }

  sendTypingStop(): void {
    this.send({ type: 'typing_stop' })
  }

  on(type: ChatWSEventType, listener: ChatWSListener): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set())
    }
    this.listeners.get(type)!.add(listener)
    return () => {
      this.listeners.get(type)?.delete(listener)
    }
  }

  off(type: ChatWSEventType, listener: ChatWSListener): void {
    this.listeners.get(type)?.delete(listener)
  }

  removeAllListeners(): void {
    this.listeners.clear()
  }

  // ── Internal ───────────────────────────────────────────────

  private _connect(): void {
    try {
      this.ws = new WebSocket(this.url)
    } catch {
      this.scheduleReconnect()
      return
    }

    this.ws.onopen = () => {
      this._isConnected = true
      this.reconnectAttempts = 0

      if (this._isReconnecting) {
        this._isReconnecting = false
        this.emit('reconnected', { type: 'reconnected' })
      }

      this.startHeartbeat()
      this.emit('open', { type: 'open' })
    }

    this.ws.onmessage = (event) => {
      let data: ChatWSMessage
      try {
        data = JSON.parse(event.data)
      } catch {
        return
      }

      const msgType = data.type

      // Handle pong (heartbeat response)
      if (msgType === 'pong') {
        this.clearPongTimer()
        return
      }

      // Route to appropriate event type
      if (msgType === 'typing_start') {
        this.emit('typing_start', data)
      } else if (msgType === 'typing_stop') {
        this.emit('typing_stop', data)
      } else if (msgType === 'message_ack') {
        this.emit('message_ack', data)
      } else if (msgType === 'read_receipt') {
        this.emit('read_receipt', data)
      } else if (msgType === 'user_joined') {
        this.emit('user_joined', data)
      } else if (msgType === 'user_left') {
        this.emit('user_left', data)
      } else if (msgType === 'message') {
        this.emit('message', data)
      } else if (msgType === 'error') {
        this.emit('error', data)
      } else {
        // Unknown type — still forward as a message
        this.emit('message', data)
      }
    }

    this.ws.onclose = (event) => {
      this._isConnected = false
      this.clearTimers()
      this.emit('close', { type: 'close', code: event.code, reason: event.reason } as unknown as ChatWSMessage)

      if (!this.intentionalClose) {
        this.scheduleReconnect()
      }
    }

    this.ws.onerror = () => {
      this.emit('error', { type: 'error' })
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this._isReconnecting = false
      this.emit('close', { type: 'close', reason: 'Max reconnect attempts reached' } as unknown as ChatWSMessage)
      return
    }

    this._isReconnecting = true
    this.reconnectAttempts++

    const delay = Math.min(
      this.baseReconnectDelay * Math.pow(2, this.reconnectAttempts - 1),
      this.maxReconnectDelay,
    )

    this.emit('reconnecting', { type: 'reconnecting', attempt: this.reconnectAttempts, delay } as unknown as ChatWSMessage)

    this.reconnectTimer = setTimeout(() => {
      this._connect()
    }, delay)
  }

  private startHeartbeat(): void {
    this.clearTimers()
    this.pingTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }))
        this.pongTimer = setTimeout(() => {
          this.ws?.close(4000, 'Pong timeout')
        }, this.pongTimeout)
      }
    }, this.pingInterval)
  }

  private clearPongTimer(): void {
    if (this.pongTimer) {
      clearTimeout(this.pongTimer)
      this.pongTimer = null
    }
  }

  private clearTimers(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer)
      this.pingTimer = null
    }
    this.clearPongTimer()
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
  }

  private emit(type: ChatWSEventType, data: ChatWSMessage): void {
    this.listeners.get(type)?.forEach((listener) => {
      try {
        listener(data)
      } catch (err) {
        console.error(`[ChatWS] Listener error for "${type}":`, err)
      }
    })
  }
}
