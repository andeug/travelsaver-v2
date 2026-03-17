"""ConnectionManager: central registry for all WebSocket connections.

Tracks connections by user_id and session_id, supports personal messaging,
session-scoped messaging, broadcasting, and heartbeat ping/pong.
"""

import asyncio
import json
import logging
import time
from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger(__name__)

# How often (seconds) the server pings each client to detect stale connections
HEARTBEAT_INTERVAL = 30

# If no pong is received within this many seconds, the connection is considered dead
HEARTBEAT_TIMEOUT = 10


@dataclass
class ConnectionInfo:
    """Metadata for a single WebSocket connection."""

    websocket: WebSocket
    user_id: str
    session_id: str
    connected_at: float = field(default_factory=time.time)
    last_pong: float = field(default_factory=time.time)


class ConnectionManager:
    """Manages all active WebSocket connections for the application.

    Connections are indexed both by ``user_id`` (for personal messages /
    notifications) and by ``session_id`` (for chat rooms / booking channels).
    """

    def __init__(self) -> None:
        # user_id -> list[ConnectionInfo]
        self._user_connections: dict[str, list[ConnectionInfo]] = {}
        # session_id -> list[ConnectionInfo]
        self._session_connections: dict[str, list[ConnectionInfo]] = {}
        # Heartbeat background task handle
        self._heartbeat_task: asyncio.Task | None = None

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    async def connect(
        self, websocket: WebSocket, user_id: str, session_id: str
    ) -> ConnectionInfo:
        """Accept and register a new WebSocket connection."""
        await websocket.accept()
        info = ConnectionInfo(
            websocket=websocket, user_id=user_id, session_id=session_id
        )

        self._user_connections.setdefault(user_id, []).append(info)
        self._session_connections.setdefault(session_id, []).append(info)

        logger.info(
            "WebSocket connected: user=%s session=%s (user_total=%d, session_total=%d)",
            user_id,
            session_id,
            len(self._user_connections[user_id]),
            len(self._session_connections[session_id]),
        )
        return info

    async def disconnect(self, user_id: str, session_id: str, websocket: WebSocket) -> None:
        """Remove a WebSocket connection from the registry."""
        # Remove from user connections
        user_conns = self._user_connections.get(user_id, [])
        self._user_connections[user_id] = [
            c for c in user_conns if c.websocket is not websocket
        ]
        if not self._user_connections[user_id]:
            del self._user_connections[user_id]

        # Remove from session connections
        session_conns = self._session_connections.get(session_id, [])
        self._session_connections[session_id] = [
            c for c in session_conns if c.websocket is not websocket
        ]
        if not self._session_connections[session_id]:
            del self._session_connections[session_id]

        logger.info(
            "WebSocket disconnected: user=%s session=%s", user_id, session_id
        )

    # ------------------------------------------------------------------
    # Messaging helpers
    # ------------------------------------------------------------------

    async def send_personal(self, user_id: str, message: dict[str, Any]) -> int:
        """Send a JSON message to every connection owned by *user_id*.

        Returns the number of connections that were successfully sent to.
        """
        conns = self._user_connections.get(user_id, [])
        sent = 0
        payload = json.dumps(message)
        dead: list[ConnectionInfo] = []

        for conn in conns:
            try:
                await conn.websocket.send_text(payload)
                sent += 1
            except Exception:
                logger.warning(
                    "Failed to send to user=%s session=%s — marking stale",
                    user_id,
                    conn.session_id,
                )
                dead.append(conn)

        # Clean up dead connections
        for conn in dead:
            await self.disconnect(conn.user_id, conn.session_id, conn.websocket)

        return sent

    async def send_to_session(
        self,
        session_id: str,
        message: dict[str, Any],
        *,
        exclude_websocket: WebSocket | None = None,
    ) -> int:
        """Send a JSON message to every connection in *session_id*.

        Optionally exclude one websocket (e.g. the sender).
        Returns the number of connections that were successfully sent to.
        """
        conns = self._session_connections.get(session_id, [])
        sent = 0
        payload = json.dumps(message)
        dead: list[ConnectionInfo] = []

        for conn in conns:
            if conn.websocket is exclude_websocket:
                continue
            try:
                await conn.websocket.send_text(payload)
                sent += 1
            except Exception:
                logger.warning(
                    "Failed to send to session=%s user=%s — marking stale",
                    session_id,
                    conn.user_id,
                )
                dead.append(conn)

        for conn in dead:
            await self.disconnect(conn.user_id, conn.session_id, conn.websocket)

        return sent

    async def broadcast(self, message: dict[str, Any]) -> int:
        """Send a JSON message to every active connection.

        Returns the number of connections that were successfully sent to.
        """
        payload = json.dumps(message)
        sent = 0
        dead: list[ConnectionInfo] = []

        for conns in self._user_connections.values():
            for conn in conns:
                try:
                    await conn.websocket.send_text(payload)
                    sent += 1
                except Exception:
                    dead.append(conn)

        for conn in dead:
            await self.disconnect(conn.user_id, conn.session_id, conn.websocket)

        return sent

    # ------------------------------------------------------------------
    # Query helpers
    # ------------------------------------------------------------------

    def get_user_connection_count(self, user_id: str) -> int:
        """Return the number of active connections for a user."""
        return len(self._user_connections.get(user_id, []))

    def get_session_connection_count(self, session_id: str) -> int:
        """Return the number of active connections in a session."""
        return len(self._session_connections.get(session_id, []))

    def is_user_online(self, user_id: str) -> bool:
        """Check whether a user has at least one active connection."""
        return bool(self._user_connections.get(user_id))

    @property
    def total_connections(self) -> int:
        """Total number of active WebSocket connections."""
        return sum(len(v) for v in self._user_connections.values())

    # ------------------------------------------------------------------
    # Heartbeat ping/pong
    # ------------------------------------------------------------------

    async def start_heartbeat(self) -> None:
        """Start the background heartbeat task."""
        if self._heartbeat_task is not None:
            return
        self._heartbeat_task = asyncio.create_task(self._heartbeat_loop())
        logger.info("WebSocket heartbeat loop started (interval=%ds)", HEARTBEAT_INTERVAL)

    async def stop_heartbeat(self) -> None:
        """Stop the background heartbeat task."""
        if self._heartbeat_task is not None:
            self._heartbeat_task.cancel()
            try:
                await self._heartbeat_task
            except asyncio.CancelledError:
                pass
            self._heartbeat_task = None
            logger.info("WebSocket heartbeat loop stopped")

    async def _heartbeat_loop(self) -> None:
        """Periodically send pings to all connections and prune dead ones."""
        try:
            while True:
                await asyncio.sleep(HEARTBEAT_INTERVAL)
                await self._send_pings()
        except asyncio.CancelledError:
            logger.debug("Heartbeat loop cancelled")

    async def _send_pings(self) -> None:
        """Send a ping frame to every connection; disconnect those that timed out."""
        now = time.time()
        dead: list[ConnectionInfo] = []

        for conns in list(self._user_connections.values()):
            for conn in conns:
                # If the last pong is too old, assume the connection is dead
                if now - conn.last_pong > HEARTBEAT_INTERVAL + HEARTBEAT_TIMEOUT:
                    dead.append(conn)
                    continue
                try:
                    await conn.websocket.send_json({"type": "ping", "ts": now})
                except Exception:
                    dead.append(conn)

        for conn in dead:
            logger.info(
                "Heartbeat timeout: pruning user=%s session=%s",
                conn.user_id,
                conn.session_id,
            )
            try:
                await conn.websocket.close(code=1000, reason="Heartbeat timeout")
            except Exception:
                pass
            await self.disconnect(conn.user_id, conn.session_id, conn.websocket)

    def record_pong(self, user_id: str, websocket: WebSocket) -> None:
        """Record that a pong was received from a client."""
        for conn in self._user_connections.get(user_id, []):
            if conn.websocket is websocket:
                conn.last_pong = time.time()
                break
