// 自動錄影引擎（首選：Canvas captureStream + Web Audio 混音；備選：getDisplayMedia({ preferCurrentTab: true })）
// 支援「只錄劇情精華」自動剪輯模式（非劇情空轉自動暫停，劇情發生／投票／轉場自動恢復錄製）
// 具備：動態格式偵測(優先 mp4 其次 webm)、720p 20fps 1.5Mbps 降規穩態、分幕自動分段下載、IndexedDB 防當機暫存

const DB_NAME = 'jobs_rpg_rec_db';
const STORE_NAME = 'chunks';

function openRecDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const st = db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        st.createIndex('bySegment', ['sessionId', 'segmentIndex'], { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPutChunk(record) {
  const db = await openRecDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).add(record);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

async function idbGetAllChunks() {
  const db = await openRecDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => { db.close(); resolve(req.result || []); };
    req.onerror = () => { db.close(); reject(tx.error); };
  });
}

async function idbDeleteSegment(sessionId, segmentIndex) {
  const db = await openRecDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.openCursor();
    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (!cursor) return;
      const val = cursor.value;
      if (val.sessionId === sessionId && val.segmentIndex === segmentIndex) {
        cursor.delete();
      }
      cursor.continue();
    };
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

async function idbClearAll() {
  const db = await openRecDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export function pickSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return { mimeType: '', ext: 'webm' };
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1,mp4a', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
    } catch {
      // ignore
    }
  }
  return { mimeType: '', ext: 'webm' };
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 4000);
}

export class StageRecorder {
  constructor(canvas, audioEngine, onStatus) {
    this.canvas = canvas;
    this.audioEngine = audioEngine;
    this.onStatus = onStatus || (() => {});
    this.recorder = null;
    this.stream = null;
    this.displayStream = null;
    this.mode = 'canvas'; // 'canvas' | 'tab'
    this.storyMode = true; // 預設開啟「只錄劇情精華」
    this.manualHold = false; // 主持人手動強制補錄
    this.phaseHold = false; // 投票／結算／結局階段持續錄影不暫停
    this.pauseTimer = null;
    this.paused = false;
    this.activeMs = 0;
    this.lastResumeAt = 0;
    this.currentCue = '';
    this.sessionId = 'rec_' + Date.now();
    this.segmentIndex = 1;
    this.segmentLabel = '第1幕';
    this.chunks = [];
    this.bytesRecorded = 0;
    this.startedAt = 0;
    this.recording = false;
    this.format = pickSupportedMimeType();
    this.pendingRotate = null;
  }

  getActiveElapsedSec() {
    if (!this.recording) return 0;
    const runningSlice = !this.paused && this.lastResumeAt ? Date.now() - this.lastResumeAt : 0;
    return Math.floor((this.activeMs + runningSlice) / 1000);
  }

  emitStatus(extra = {}) {
    this.onStatus({
      recording: this.recording,
      paused: this.paused,
      storyMode: this.storyMode,
      manualHold: this.manualHold,
      currentCue: this.currentCue,
      mode: this.mode,
      mimeType: this.format.mimeType || 'default',
      ext: this.format.ext,
      segmentIndex: this.segmentIndex,
      segmentLabel: this.segmentLabel,
      bytesRecorded: this.bytesRecorded,
      elapsedSec: this.getActiveElapsedSec(),
      ...extra,
    });
  }

  setStoryMode(enabled) {
    this.storyMode = Boolean(enabled);
    if (!this.storyMode) {
      clearTimeout(this.pauseTimer);
      this.resumeCapture('全程實況錄製中');
    } else if (this.recording && !this.phaseHold && !this.manualHold) {
      this.captureStoryBeat(4500, '切換為只錄劇情模式');
    }
    this.emitStatus();
  }

  toggleManualHold() {
    this.manualHold = !this.manualHold;
    if (this.manualHold) {
      clearTimeout(this.pauseTimer);
      this.resumeCapture('主持人手動補錄中');
    } else if (this.storyMode && !this.phaseHold) {
      this.pauseCapture();
    }
    this.emitStatus();
  }

  setPhaseHold(hold, cue = '') {
    this.phaseHold = Boolean(hold);
    if (!this.recording) return;
    if (this.phaseHold) {
      clearTimeout(this.pauseTimer);
      this.resumeCapture(cue || '投票／結算完整錄製中');
    } else if (this.storyMode && !this.manualHold) {
      this.captureStoryBeat(5500, cue || '新階段開場');
    }
  }

  captureStoryBeat(holdMs = 5800, cue = '') {
    if (!this.recording) return;
    if (cue) this.currentCue = cue;
    if (!this.storyMode || this.phaseHold || this.manualHold) {
      this.resumeCapture(cue);
      return;
    }
    clearTimeout(this.pauseTimer);
    this.resumeCapture(cue);
    this.pauseTimer = setTimeout(() => {
      if (this.recording && this.storyMode && !this.phaseHold && !this.manualHold) {
        this.pauseCapture();
      }
    }, holdMs);
  }

  pauseCapture() {
    if (!this.recorder || this.recorder.state !== 'recording') return;
    try {
      if (this.lastResumeAt) {
        this.activeMs += Date.now() - this.lastResumeAt;
        this.lastResumeAt = 0;
      }
      this.recorder.pause();
      this.paused = true;
      this.emitStatus();
    } catch {
      // ignore unsupported pause
    }
  }

  resumeCapture(cue = '') {
    if (cue) this.currentCue = cue;
    if (!this.recorder) return;
    if (this.recorder.state === 'paused') {
      try {
        this.recorder.resume();
        this.paused = false;
        this.lastResumeAt = Date.now();
        this.emitStatus();
      } catch {
        // ignore
      }
    } else {
      this.paused = false;
      if (!this.lastResumeAt) this.lastResumeAt = Date.now();
      this.emitStatus();
    }
  }

  async checkRecoverableData() {
    try {
      const all = await idbGetAllChunks();
      if (!all.length) return null;
      const totalBytes = all.reduce((s, r) => s + (r.blob?.size || 0), 0);
      return { count: all.length, totalBytes, firstSession: all[0].sessionId };
    } catch {
      return null;
    }
  }

  async recoverAndDownload() {
    const all = await idbGetAllChunks();
    if (!all.length) return 0;
    const groups = new Map();
    for (const row of all) {
      const key = `${row.sessionId}_${row.segmentIndex}`;
      if (!groups.has(key)) groups.set(key, { rows: [], ext: row.ext || 'webm', label: row.label || `分段${row.segmentIndex}`, mimeType: row.mimeType || 'video/webm' });
      groups.get(key).rows.push(row.blob);
    }
    let exported = 0;
    for (const [, g] of groups) {
      const blob = new Blob(g.rows, { type: g.mimeType });
      triggerDownload(blob, `JobsRPG_搶救回存_${g.label}.${g.ext}`);
      exported++;
    }
    await idbClearAll();
    return exported;
  }

  async clearRecoveryCache() {
    await idbClearAll();
  }

  async startCanvasRecording(segmentLabel = '第1幕') {
    if (this.recording) return true;
    if (typeof this.canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      this.emitStatus({ error: '目前瀏覽器不支援 Canvas 自動錄影，遊戲仍可正常進行（建議改用 Chrome / Edge）。' });
      return false;
    }

    try {
      this.mode = 'canvas';
      this.sessionId = 'rec_' + Date.now();
      this.segmentIndex = 1;
      this.segmentLabel = segmentLabel;
      this.startedAt = Date.now();
      this.activeMs = 0;
      this.lastResumeAt = Date.now();
      this.paused = false;
      this.bytesRecorded = 0;
      this.format = pickSupportedMimeType();

      const videoStream = this.canvas.captureStream(20);
      const tracks = [...videoStream.getVideoTracks()];
      const audioStream = this.audioEngine?.getRecordStream();
      if (audioStream) {
        tracks.push(...audioStream.getAudioTracks());
      }
      this.stream = new MediaStream(tracks);
      const started = this._startSegmentRecorder();
      if (started && this.storyMode) {
        this.captureStoryBeat(5800, '開場揭幕');
      }
      return started;
    } catch (err) {
      this.recording = false;
      this.emitStatus({ error: '瀏覽器錄影初始化失敗，已略過錄影直接開局：' + (err?.message || '不支援的串流格式') });
      return false;
    }
  }

  async startTabFallbackRecording(segmentLabel = '第1幕') {
    if (this.recording) return true;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      this.emitStatus({ error: '此瀏覽器不支援 getDisplayMedia 分頁錄影。' });
      return false;
    }
    try {
      this.displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 20 } },
        audio: true,
        preferCurrentTab: true,
      });
    } catch (err) {
      this.emitStatus({ error: '未取得分頁錄影授權：' + (err.message || '已取消') });
      return false;
    }
    this.mode = 'tab';
    this.sessionId = 'tab_' + Date.now();
    this.segmentIndex = 1;
    this.segmentLabel = segmentLabel;
    this.startedAt = Date.now();
    this.activeMs = 0;
    this.lastResumeAt = Date.now();
    this.paused = false;
    this.bytesRecorded = 0;
    this.format = pickSupportedMimeType();
    this.stream = this.displayStream;
    const started = this._startSegmentRecorder();
    if (started && this.storyMode) {
      this.captureStoryBeat(5800, '開場揭幕');
    }
    return started;
  }

  _startSegmentRecorder() {
    this.chunks = [];
    const options = {
      videoBitsPerSecond: 1_500_000,
      audioBitsPerSecond: 96_000,
    };
    if (this.format.mimeType) options.mimeType = this.format.mimeType;

    try {
      this.recorder = new MediaRecorder(this.stream, options);
    } catch {
      try {
        this.recorder = new MediaRecorder(this.stream);
      } catch (err) {
        this.recording = false;
        this.emitStatus({ error: 'MediaRecorder 無法啟動：' + (err?.message || '請改用 Chrome/Edge') });
        return false;
      }
    }

    const segIdx = this.segmentIndex;
    const segLabel = this.segmentLabel;
    const sessId = this.sessionId;
    const mimeType = this.recorder.mimeType || this.format.mimeType || 'video/webm';
    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
    this.format.ext = ext;

    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
        this.bytesRecorded += e.data.size;
        idbPutChunk({
          sessionId: sessId,
          segmentIndex: segIdx,
          label: segLabel,
          mimeType,
          ext,
          blob: e.data,
          at: Date.now(),
        }).catch(() => {});
        this.emitStatus();
      }
    };

    this.recorder.onstop = async () => {
      const blob = new Blob(this.chunks, { type: mimeType });
      this.chunks = [];
      if (blob.size > 0) {
        const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
        const tag = this.storyMode ? '劇情精華_' : '';
        triggerDownload(blob, `JobsRPG_${tag}${segLabel}_${stamp}.${ext}`);
        await idbDeleteSegment(sessId, segIdx).catch(() => {});
      }
      if (this.pendingRotate) {
        const nextLabel = this.pendingRotate;
        this.pendingRotate = null;
        this.segmentIndex += 1;
        this.segmentLabel = nextLabel;
        this.paused = false;
        this.lastResumeAt = Date.now();
        this._startSegmentRecorder();
        if (this.storyMode && !this.phaseHold && !this.manualHold) {
          this.captureStoryBeat(5800, `${nextLabel}開場`);
        }
      } else {
        clearTimeout(this.pauseTimer);
        this.recording = false;
        this.paused = false;
        if (this.displayStream) {
          this.displayStream.getTracks().forEach((t) => t.stop());
          this.displayStream = null;
        }
        this.emitStatus();
      }
    };

    this.recorder.start(3000);
    this.recording = true;
    this.paused = false;
    this.lastResumeAt = Date.now();
    this.emitStatus();
    return true;
  }

  _safeStopCurrent() {
    clearTimeout(this.pauseTimer);
    if (!this.recorder) return;
    if (this.recorder.state === 'paused') {
      try {
        this.recorder.resume();
      } catch {
        // ignore
      }
      setTimeout(() => {
        if (this.recorder && this.recorder.state !== 'inactive') {
          this.recorder.stop();
        }
      }, 80);
    } else if (this.recorder.state === 'recording') {
      this.recorder.stop();
    }
  }

  rotateSegment(nextLabel) {
    if (!this.recording || !this.recorder) return;
    if (this.recorder.state === 'recording' || this.recorder.state === 'paused') {
      this.pendingRotate = nextLabel;
      this._safeStopCurrent();
    }
  }

  stopAndExport() {
    if (!this.recording || !this.recorder) return;
    this.pendingRotate = null;
    if (this.recorder.state === 'recording' || this.recorder.state === 'paused') {
      this._safeStopCurrent();
    } else {
      this.recording = false;
      this.paused = false;
      this.emitStatus();
    }
  }

  setTargetDurationSec(sec) {
    this.targetTotalMs = Math.max(120_000, Number(sec || 390) * 1000);
    if (!this._origCaptureStoryBeat && typeof this.captureStoryBeat === 'function') {
      this._origCaptureStoryBeat = this.captureStoryBeat.bind(this);
      this.captureStoryBeat = (durationMs = 5500, reason = '') => {
        const capMs = this.targetTotalMs || 390_000;
        const captured = this.getCapturedMs ? this.getCapturedMs() : 0;
        const reserveEndMs = 38_000;
        const isFinale = String(reason).includes('結局') || String(reason).includes('終極');
        let adjusted = durationMs;
        if (!isFinale && captured >= capMs - reserveEndMs) {
          adjusted = Math.min(2200, durationMs);
        } else if (!isFinale && captured >= capMs * 0.72) {
          adjusted = Math.round(durationMs * 0.65);
        }
        return this._origCaptureStoryBeat(adjusted, reason);
      };
    }
  }
}
