import { io } from "socket.io-client";
import { useGameStore } from "../store/gameStore";

const WS_URL = import.meta.env.VITE_WS_URL ?? "http://localhost:8000";

function buildNativeWsUrl() {
  if (import.meta.env.VITE_NATIVE_WS_URL) {
    return import.meta.env.VITE_NATIVE_WS_URL;
  }

  if (typeof window === "undefined") {
    return "ws://localhost:8000/ws";
  }

  const { protocol, hostname } = window.location;
  const wsProto = protocol === "https:" ? "wss" : "ws";

  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return `${wsProto}://localhost:8000/ws`;
  }

  // Codespaces/Gitpod-like forwarded hosts: trocar porta-subdomínio 5173 -> 8000
  const forwardedHost = hostname.replace("-5173.", "-8000.");
  return `${wsProto}://${forwardedHost}/ws`;
}

class SocketManager {
  constructor() {
    this.socket = null;
    this.listeners = new Map();
    this.playerId = null;
    this.roomId = null;
    this.pendingMessages = [];
  }

  connect() {
    if (this.socket?.connected) return this.socket;

    this.socket = io(WS_URL, {
      transports: ["websocket"],
      path: "/socket.io",
      autoConnect: true
    });

    this.socket.on("connect", () => {
      useGameStore.getState().setConnected(true);
    });

    this.socket.on("disconnect", () => {
      useGameStore.getState().setConnected(false);
    });

    this.socket.on("ws_event", (payload) => {
      this.dispatch(payload?.event, payload?.data);
    });

    this.socket.on("connect_error", () => {
      useGameStore.getState().setConnected(false);
    });

    return this.socket;
  }

  connectNativeWebSocket({ onEvent } = {}) {
    if (this.nativeWs && this.nativeWs.readyState <= 1) return this.nativeWs;

    const url = buildNativeWsUrl();
    this.nativeWs = new WebSocket(url);

    this.nativeWs.onopen = () => {
      useGameStore.getState().setConnected(true);
      this.flushQueue();
    };

    this.nativeWs.onclose = () => {
      useGameStore.getState().setConnected(false);
    };

    this.nativeWs.onmessage = (evt) => {
      let msg;
      try {
        msg = JSON.parse(evt.data);
      } catch {
        return;
      }
      const { event, data } = msg;
      this.dispatch(event, data);
      if (onEvent) onEvent(event, data);

      if (event === "welcome" && data?.player_id) {
        this.playerId = data.player_id;
      }
      if (event === "join_ack" && data?.room_id) {
        this.roomId = data.room_id;
      }
    };

    return this.nativeWs;
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);

    return () => {
      this.listeners.get(event)?.delete(callback);
    };
  }

  dispatch(event, data) {
    const handlers = this.listeners.get(event);
    if (!handlers) return;
    for (const fn of handlers) fn(data);
  }

  flushQueue() {
    if (this.pendingMessages.length === 0) return;

    if (this.nativeWs?.readyState === WebSocket.OPEN) {
      while (this.pendingMessages.length) {
        const msg = this.pendingMessages.shift();
        this.nativeWs.send(JSON.stringify(msg));
      }
      return;
    }

    if (this.socket?.connected) {
      while (this.pendingMessages.length) {
        const msg = this.pendingMessages.shift();
        this.socket.emit("ws_event", msg);
      }
    }
  }

  emit(event, data = {}) {
    const payload = { event, data };

    if (this.nativeWs?.readyState === WebSocket.OPEN) {
      this.nativeWs.send(JSON.stringify(payload));
      return;
    }

    if (this.socket?.connected) {
      this.socket.emit("ws_event", payload);
      return;
    }

    if (!this.nativeWs || this.nativeWs.readyState > 1) {
      this.connectNativeWebSocket();
    }

    this.pendingMessages.push(payload);
  }

  joinMatch({ name, mode, map_name }) {
    this.emit("player_join", { name, mode, map_name });
  }

  requestChunk(chunk_x, chunk_z) {
    this.emit("chunk_request", { chunk_x, chunk_z });
  }

  sendMove(position, rotation, velocity) {
    this.emit("player_move", { position, rotation, velocity });
  }

  sendShoot({ weapon, origin, direction }) {
    this.emit("player_shoot", { weapon, origin, direction });
  }

  sendHit({ target_id, weapon, damage, position }) {
    this.emit("player_hit", { target_id, weapon, damage, position });
  }

  sendRespawn() {
    this.emit("player_respawn", {});
  }

  sendBlocksDestroy(origin, destroyed) {
    this.emit("blocks_destroy", { origin, destroyed });
  }

  sendObjectiveCap(objective_id, delta) {
    this.emit("objective_cap", { objective_id, delta });
  }

  sendChat(text, scope = "team") {
    this.emit("chat_message", { text, scope });
  }
}

export const socketManager = new SocketManager();