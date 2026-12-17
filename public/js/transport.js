// 即時連線客戶端：透過同源 WebSocket (/ws) 連線至即時舞台伺服器

export class RealtimeClient {
  constructor({ role, roomCode = 'JOBS01', onMessage, onStatus }) {
    this.clientRole = role;
    this.roomCode = String(roomCode || 'JOBS01').toUpperCase();
    this.onMessage = onMessage || (() => {});
    this.onStatus = onStatus || (() => {});
    this.ws = null;
    this.closedByUser = false;
    this.reconnectTimer = null;
    this.queue = [];
  }

  connect() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${location.host}/ws`;
    this.onStatus({ state: 'connecting' });

    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.onStatus({ state: 'connected' });
      while (this.queue.length > 0) {
        ws.send(JSON.stringify(this.queue.shift()));
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        this.onMessage(msg);
      } catch {
        // ignore malformed payload
      }
    };

    ws.onclose = () => {
      if (this.closedByUser) return;
      this.onStatus({ state: 'reconnecting' });
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(() => {
        if (!this.closedByUser) this.connect();
      }, 1800);
    };

    ws.onerror = () => {
      // handled in onclose
    };
  }

  send(payload) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify(payload));
    } else {
      this.queue.push(payload);
    }
  }

  close() {
    this.closedByUser = true;
    clearTimeout(this.reconnectTimer);
    if (this.ws) this.ws.close();
  }
}
