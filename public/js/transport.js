// 統一即時通訊層：自動優先使用伺服器 WebSocket (/ws)；若為純靜態託管且設定 Firebase RTDB 則走 Firebase；離線預覽自動切換 BroadcastChannel

export class RealtimeClient {
  constructor({ role, roomCode = 'JOBS01', onMessage, onStatus }) {
    this.clientRole = role; // 'host' | 'player'
    this.roomCode = String(roomCode || 'JOBS01').toUpperCase();
    this.onMessage = onMessage || (() => {});
    this.onStatus = onStatus || (() => {});
    this.mode = 'ws';
    this.ws = null;
    this.closedByUser = false;
    this.reconnectTimer = null;
    this.queue = [];
    this.fb = null;
    this.bc = null;
  }

  getFirebaseConfig() {
    if (window.JOBS_RPG_FIREBASE_CONFIG?.databaseURL) {
      return window.JOBS_RPG_FIREBASE_CONFIG;
    }
    try {
      const saved = localStorage.getItem('jobs_rpg_fb_config');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.databaseURL) return parsed;
      }
    } catch {
      // ignore
    }
    return null;
  }

  async connect() {
    const urlParams = new URLSearchParams(location.search);
    const forcedMode = urlParams.get('transport');
    const fbConfig = this.getFirebaseConfig();

    if (forcedMode === 'firebase' && fbConfig) {
      return this.connectFirebase(fbConfig);
    }
    if (location.protocol === 'file:') {
      return this.connectBroadcastChannel();
    }
    return this.connectWebSocket(fbConfig);
  }

  connectWebSocket(fbConfigFallback) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${location.host}/ws`;
    this.mode = 'ws';
    this.onStatus({ state: 'connecting', mode: 'ws' });

    let opened = false;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      opened = true;
      this.onStatus({ state: 'connected', mode: 'ws' });
      while (this.queue.length > 0) {
        ws.send(JSON.stringify(this.queue.shift()));
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        this.onMessage(msg);
      } catch {
        // ignore malformed
      }
    };

    ws.onclose = () => {
      if (this.closedByUser) return;
      if (!opened && fbConfigFallback) {
        this.connectFirebase(fbConfigFallback);
        return;
      }
      this.onStatus({ state: 'reconnecting', mode: 'ws' });
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(() => {
        if (!this.closedByUser) this.connectWebSocket(fbConfigFallback);
      }, 1800);
    };

    ws.onerror = () => {
      // handled in onclose
    };
  }

  async connectFirebase(fbConfig) {
    this.mode = 'firebase';
    this.onStatus({ state: 'connecting', mode: 'firebase' });
    try {
      const [{ initializeApp }, authMod, dbMod] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
        import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js'),
      ]);
      const app = initializeApp(fbConfig);
      const auth = authMod.getAuth(app);
      await authMod.signInAnonymously(auth);
      const db = dbMod.getDatabase(app);
      const uid = auth.currentUser.uid;

      this.fb = { db, dbMod, uid };
      this.onStatus({ state: 'connected', mode: 'firebase', uid });

      // 監聽公開房態
      const pubRef = dbMod.ref(db, `rooms/${this.roomCode}/publicState`);
      dbMod.onValue(pubRef, (snap) => {
        const val = snap.val();
        if (val) {
          this.onMessage({ type: 'state', state: val });
        }
      });

      if (this.clientRole === 'player') {
        const outRef = dbMod.ref(db, `rooms/${this.roomCode}/outbox/${uid}`);
        dbMod.onValue(outRef, (snap) => {
          const val = snap.val();
          if (val) this.onMessage(val);
        });
      }
    } catch (err) {
      this.onStatus({ state: 'error', mode: 'firebase', error: err.message });
    }
  }

  connectBroadcastChannel() {
    this.mode = 'local';
    this.bc = new BroadcastChannel(`jobs_rpg_${this.roomCode}`);
    this.onStatus({ state: 'connected', mode: 'local' });
    this.bc.onmessage = (e) => {
      this.onMessage(e.data);
    };
  }

  send(payload) {
    if (this.mode === 'ws') {
      if (this.ws && this.ws.readyState === 1) {
        this.ws.send(JSON.stringify(payload));
      } else {
        this.queue.push(payload);
      }
      return;
    }

    if (this.mode === 'firebase' && this.fb) {
      const { db, dbMod, uid } = this.fb;
      if (payload.type === 'host_connect') {
        dbMod.set(dbMod.ref(db, `rooms/${this.roomCode}/hostUid`), uid);
        return;
      }
      if (payload.type === 'fb_publish_state' && this.clientRole === 'host') {
        dbMod.set(dbMod.ref(db, `rooms/${this.roomCode}/publicState`), payload.state);
        return;
      }
      dbMod.push(dbMod.ref(db, `rooms/${this.roomCode}/inbox`), {
        ...payload,
        fbUid: uid,
        at: Date.now(),
      });
      return;
    }

    if (this.mode === 'local' && this.bc) {
      this.bc.postMessage(payload);
    }
  }

  close() {
    this.closedByUser = true;
    clearTimeout(this.reconnectTimer);
    if (this.ws) this.ws.close();
    if (this.bc) this.bc.close();
  }
}
