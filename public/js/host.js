import { ROLES } from './game-data.js';
import { AudioEngine } from './audio.js';
import { StageRecorder, pickSupportedMimeType } from './recorder.js';
import { StageRenderer } from './renderer.js';
import { RealtimeClient } from './transport.js';
import {
  loadFirebaseClient,
  signInWithGooglePopup,
  handleFirestoreError,
  OperationType,
  isEmbeddedPreview,
} from './firebase-client.js';

const canvas = document.getElementById('stageCanvas');
const renderer = new StageRenderer(canvas);
const audio = new AudioEngine();

const roomParams = new URLSearchParams(location.search);
const ROOM_CODE = (roomParams.get('room') || 'JOBS01').toUpperCase();
const JOIN_URL = `${location.origin}/play?room=${encodeURIComponent(ROOM_CODE)}`;

renderer.setJoinUrl(JOIN_URL);
renderer.start();

// UI 元素
const roomPill = document.getElementById('roomPill');
const connPill = document.getElementById('connPill');
const recBadge = document.getElementById('recBadge');
const recText = document.getElementById('recText');
const recFormatInfo = document.getElementById('recFormatInfo');
const recoveryBanner = document.getElementById('recoveryBanner');
const recoveryText = document.getElementById('recoveryText');

roomPill.textContent = `ROOM: ${ROOM_CODE}`;
const detectedFmt = pickSupportedMimeType();
recFormatInfo.textContent = `錄影編碼：${detectedFmt.mimeType || '瀏覽器預設'} (${detectedFmt.ext.toUpperCase()} · 720p 20fps 1.5Mbps)`;

let latestState = null;
let latestRoster = [];
let hostKey = sessionStorage.getItem(`jobs_host_key_${ROOM_CODE}`) || '';
let lastActSeen = 1;
let lastPhaseSeen = 'lobby';
let lastBeatIdSeen = '';
let benchmarkTimer = null;
let currentHostUser = null;
let currentIdToken = '';
let saveAsPublic = false;
let sessionsUnsub = null;

function formatBytes(b) {
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function formatClock(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

const recorder = new StageRecorder(canvas, audio, (st) => {
  if (st.error) {
    alert(st.error);
  }
  const btnStart = document.getElementById('btnStartAndRecord');
  const btnTab = document.getElementById('btnTabFallback');
  const btnStop = document.getElementById('btnExportStop');
  const btnMode = document.getElementById('btnRecMode');
  const btnHold = document.getElementById('btnManualHold');

  if (btnMode) {
    btnMode.textContent = st.storyMode ? '🎞 模式：只錄劇情精華' : '📹 模式：全程實況';
    btnMode.className = st.storyMode ? 'btn btn-sage' : 'btn';
  }
  if (btnHold) {
    btnHold.disabled = !st.recording;
    btnHold.textContent = st.manualHold ? '⏸ 結束手動補錄' : '⏺ 手動補錄';
    btnHold.className = st.manualHold ? 'btn btn-danger' : 'btn';
  }

  if (st.recording) {
    if (st.paused) {
      recBadge.classList.remove('is-recording');
      recBadge.classList.add('is-paused');
      recText.textContent = `⏸ 等待劇情中 (已錄 ${formatClock(st.elapsedSec)} · ${formatBytes(st.bytesRecorded)})`;
    } else {
      recBadge.classList.remove('is-paused');
      recBadge.classList.add('is-recording');
      const cueLabel = st.storyMode && st.currentCue ? ` · ${st.currentCue.slice(0, 10)}` : '';
      recText.textContent = `REC ${formatClock(st.elapsedSec)} · ${st.segmentLabel}${cueLabel} · ${formatBytes(st.bytesRecorded)}`;
    }
    btnStart.disabled = true;
    btnTab.disabled = true;
    btnStop.disabled = false;
  } else {
    recBadge.classList.remove('is-recording', 'is-paused');
    recText.textContent = '未錄影（就緒）';
    btnStart.disabled = false;
    btnTab.disabled = false;
    btnStop.disabled = true;
  }
});

// 啟動時檢查是否有未匯出的暫存檔
recorder.checkRecoverableData().then((info) => {
  if (info && info.totalBytes > 0) {
    recoveryBanner.style.display = 'flex';
    recoveryText.textContent = `💾 偵測到上次異常中斷的錄影暫存（${info.count} 片段，約 ${formatBytes(info.totalBytes)}）`;
  }
});

document.getElementById('btnRecoverDownload').addEventListener('click', async () => {
  const n = await recorder.recoverAndDownload();
  alert(`已匯出 ${n} 個暫存錄影檔！`);
  recoveryBanner.style.display = 'none';
});

document.getElementById('btnRecoverClear').addEventListener('click', async () => {
  await recorder.clearRecoveryCache();
  recoveryBanner.style.display = 'none';
});

setInterval(() => {
  if (recorder.recording) recorder.emitStatus();
}, 1000);

// 連線即時伺服器
const client = new RealtimeClient({
  role: 'host',
  roomCode: ROOM_CODE,
  onStatus: ({ state }) => {
    const label = state === 'connected' ? '即時連線中' : state === 'reconnecting' ? '重連中…' : '連線中…';
    connPill.textContent = label;
    if (state === 'connected') {
      client.send({ type: 'host_connect', roomCode: ROOM_CODE, hostKey, idToken: currentIdToken });
    }
  },
  onMessage: (msg) => {
    if (msg.type === 'host_ready') {
      if (msg.hostKey) {
        hostKey = msg.hostKey;
        sessionStorage.setItem(`jobs_host_key_${ROOM_CODE}`, hostKey);
      }
      latestState = msg.state;
      latestRoster = msg.roster || [];
      renderer.setState(latestState);
      lastActSeen = latestState.act;
      lastPhaseSeen = latestState.phase;
      lastBeatIdSeen = latestState.storyBeat?.id || '';
      renderRoster();
      updateAdminButtons();
      return;
    }

    if (msg.type === 'state') {
      const prev = latestState;
      latestState = msg.state;
      renderer.setState(latestState);

      if (prev) {
        if (latestState.act !== lastActSeen) {
          lastActSeen = latestState.act;
          audio.startBgm(latestState.act);
          audio.playSfx('act');
          if (recorder.recording) {
            recorder.setPhaseHold(false, `第${latestState.act}幕開場`);
            recorder.rotateSegment(`第${latestState.act}幕`);
          }
        }
        if (latestState.phase !== lastPhaseSeen) {
          lastPhaseSeen = latestState.phase;
          if (latestState.phase === 'voting') {
            audio.playSfx('vote');
            recorder.setPhaseHold(true, '全班投票決策');
          } else if (latestState.phase === 'act_complete') {
            recorder.setPhaseHold(true, '本幕結果出爐');
          } else if (latestState.phase === 'playing') {
            recorder.setPhaseHold(false, `第${latestState.act}幕開場`);
          } else if (latestState.phase === 'ended') {
            audio.playSfx('ending');
            recorder.setPhaseHold(true, '企管三維復盤結局');
            if (recorder.recording) {
              setTimeout(() => {
                if (recorder.recording && latestState?.phase === 'ended') {
                  recorder.stopAndExport();
                }
              }, 6500);
            }
          }
        }

        const beat = latestState.storyBeat;
        if (beat?.id && beat.id !== lastBeatIdSeen) {
          lastBeatIdSeen = beat.id;
          recorder.captureStoryBeat(5800, beat.title);
        }

        if ((latestState.unlockedGates?.length || 0) > (prev.unlockedGates?.length || 0)) {
          audio.playSfx('unlock');
        }
        if ((latestState.discoverers?.length || 0) > (prev.discoverers?.length || 0)) {
          audio.playSfx('egg');
        }
      }
      updateAdminButtons();
      return;
    }

    if (msg.type === 'admin_roster') {
      latestRoster = msg.roster || [];
      renderRoster();
    }
  },
});

client.connect();

// 初始化主持人登入與場次紀錄監聽（僅在登入後查詢自己的場次紀錄）
async function initHostAuth() {
  const hostAuthLabel = document.getElementById('hostAuthLabel');
  const btnSignIn = document.getElementById('btnHostSignIn');
  const fallbackWrap = document.getElementById('authFallbackWrap');
  const fallbackLink = document.getElementById('authFallbackLink');
  const listEl = document.getElementById('savedSessionsList');

  if (isEmbeddedPreview()) {
    fallbackLink.href = window.location.href;
    fallbackWrap.style.display = 'block';
  }

  try {
    const { auth, db, authMod, fsMod } = await loadFirebaseClient();
    authMod.onAuthStateChanged(auth, async (user) => {
      sessionsUnsub?.();
      sessionsUnsub = null;
      currentHostUser = user;

      if (!user) {
        currentIdToken = '';
        hostAuthLabel.textContent = '尚未登入主持帳號';
        btnSignIn.textContent = 'Sign in with Google';
        listEl.innerHTML = '';
        return;
      }

      currentIdToken = await user.getIdToken();
      hostAuthLabel.textContent = `主持人：${user.displayName || user.email || '已登入'}`;
      btnSignIn.textContent = '登出帳號';
      client.send({ type: 'host_connect', roomCode: ROOM_CODE, hostKey, idToken: currentIdToken });

      const q = fsMod.query(
        fsMod.collection(db, 'sessions'),
        fsMod.where('ownerId', '==', user.uid),
        fsMod.limit(5)
      );
      sessionsUnsub = fsMod.onSnapshot(
        q,
        (snap) => {
          const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          docs.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
          if (!docs.length) {
            listEl.innerHTML = '<div style="color:var(--ink-muted);">尚無已保存的場次復盤紀錄</div>';
            return;
          }
          listEl.innerHTML = '';
          for (const s of docs) {
            const item = document.createElement('div');
            item.className = 'roster-card';
            item.innerHTML = `
              <strong>${escapeHtml(s.endingTitle || s.roomCode)}</strong>
              <div style="color:var(--ink-muted); font-size:0.74rem;">
                房號 ${escapeHtml(s.roomCode)} · ${s.playerCount || 0} 人 · 指標 ${s.metrics?.product || 0}/${s.metrics?.survival || 0}/${s.metrics?.team || 0}
              </div>
            `;
            listEl.appendChild(item);
          }
        },
        (err) => handleFirestoreError(auth, err, OperationType.LIST, 'sessions')
      );
    });

    btnSignIn.addEventListener('click', async () => {
      if (currentHostUser) {
        await authMod.signOut(auth);
        return;
      }
      try {
        await signInWithGooglePopup();
      } catch (err) {
        if (err.needsExternalBrowser) {
          fallbackLink.href = window.location.href;
          fallbackWrap.style.display = 'block';
        }
        alert('登入未完成：' + (err.message || '請在新分頁開啟以完成 Google 登入'));
      }
    });
  } catch {
    hostAuthLabel.textContent = '離線模式（僅本機執行）';
  }
}

initHostAuth();

document.getElementById('btnTogglePublic').addEventListener('click', (e) => {
  saveAsPublic = !saveAsPublic;
  e.currentTarget.textContent = saveAsPublic ? '🌐 分享設定：公開摘要' : '🌐 分享設定：私人';
});

document.getElementById('btnSaveSession').addEventListener('click', async () => {
  try {
    if (!currentHostUser) {
      const user = await signInWithGooglePopup();
      if (!user) return;
      currentHostUser = user;
    }
    const token = await currentHostUser.getIdToken();
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ roomCode: ROOM_CODE, isPublic: saveAsPublic }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '保存失敗');
    alert('已成功保存本場企管復盤紀錄！');
  } catch (err) {
    if (err?.needsExternalBrowser) {
      document.getElementById('authFallbackLink').href = window.location.href;
      document.getElementById('authFallbackWrap').style.display = 'block';
    }
    alert(err.message || '保存紀錄失敗');
  }
});

function sendAdmin(action, extra = {}) {
  client.send({ type: 'admin_action', action, ...extra });
}

function updateAdminButtons() {
  if (!latestState) return;
  const btnLock = document.getElementById('btnLockJoin');
  btnLock.textContent = latestState.lockedJoin ? '🔓 開放進房' : '🔒 鎖定進房';
  const btnVote = document.getElementById('btnOpenVote');
  btnVote.textContent = latestState.phase === 'voting' ? '✅ 提前結算投票' : '🗳 開啟本幕投票';
}

function renderRoster() {
  const listEl = document.getElementById('rosterList');
  const countEl = document.getElementById('rosterCount');
  const q = (document.getElementById('rosterSearch').value || '').trim().toLowerCase();

  countEl.textContent = String(latestRoster.length);
  const filtered = latestRoster.filter(
    (p) => !q || p.nickname.toLowerCase().includes(q) || String(p.studentId || '').toLowerCase().includes(q)
  );

  if (filtered.length === 0) {
    listEl.innerHTML = `<div style="font-size:0.82rem;color:var(--ink-muted);padding:8px 0;">尚無符合條件的同學</div>`;
    return;
  }

  listEl.innerHTML = '';
  for (const p of filtered) {
    const role = ROLES[p.role] || ROLES.hardware;
    const statusText = p.status === 'frozen'
      ? `❄ 冷凍 ${p.frozenRemainingSec}s`
      : p.status === 'sleeping'
      ? '💤 睡眠中'
      : p.connected ? '🟢 活躍' : '⚪ 離線';

    const card = document.createElement('div');
    card.className = 'roster-card';
    card.innerHTML = `
      <div class="roster-head">
        <div class="roster-meta">
          <span class="role-dot" style="background:${role.color};"></span>
          <strong>${escapeHtml(p.nickname)}</strong>
          <span class="mono" style="font-size:0.75rem;color:var(--ink-muted);">${escapeHtml(p.studentId)}</span>
          ${p.isBot ? '<span class="status-tag">🤖 模擬</span>' : ''}
        </div>
        <span class="status-tag">${statusText}</span>
      </div>
      <div class="roster-actions">
        <button class="btn btn-sm" data-act="freeze" data-uid="${p.uid}">❄ 冷凍30s</button>
        <button class="btn btn-sm" data-act="rename" data-uid="${p.uid}">✏ 改名</button>
        <button class="btn btn-sm" data-act="kick" data-uid="${p.uid}">🚪 踢出</button>
        <button class="btn btn-sm btn-danger" data-act="ban_device" data-uid="${p.uid}">⛔ 封鎖裝置</button>
      </div>
    `;
    listEl.appendChild(card);
  }
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[m]));
}

document.getElementById('rosterSearch').addEventListener('input', renderRoster);
document.getElementById('rosterList').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const action = btn.dataset.act;
  const uid = btn.dataset.uid;
  if (action === 'rename') {
    const newNickname = prompt('請輸入新的 1～4 字短暱稱：');
    if (newNickname) sendAdmin('force_rename', { uid, newNickname });
  } else {
    sendAdmin(action, { uid });
  }
});

document.getElementById('btnStartAndRecord').addEventListener('click', async () => {
  audio.ensureInit();
  audio.playSfx('startup');
  audio.startBgm(latestState?.act || 1);
  const ok = await recorder.startCanvasRecording(`第${latestState?.act || 1}幕`);
  if (ok || !latestState || latestState.phase === 'lobby') {
    sendAdmin('start_game');
  }
});

document.getElementById('btnTabFallback').addEventListener('click', async () => {
  audio.ensureInit();
  audio.playSfx('startup');
  audio.startBgm(latestState?.act || 1);
  const ok = await recorder.startTabFallbackRecording(`第${latestState?.act || 1}幕`);
  if (ok && latestState?.phase === 'lobby') {
    sendAdmin('start_game');
  }
});

document.getElementById('btnExportStop').addEventListener('click', () => {
  recorder.stopAndExport();
});

document.getElementById('btnRecMode').addEventListener('click', () => {
  recorder.setStoryMode(!recorder.storyMode);
});

document.getElementById('btnManualHold').addEventListener('click', () => {
  recorder.toggleManualHold();
});

document.getElementById('btnFullscreen').addEventListener('click', () => {
  if (!document.fullscreenElement) {
    canvas.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

document.getElementById('btnCopyUrl').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(JOIN_URL);
    alert(`已複製手機進房網址：\n${JOIN_URL}`);
  } catch {
    prompt('請複製下方手機進房網址：', JOIN_URL);
  }
});

document.getElementById('btnMuteSpeakers').addEventListener('click', (e) => {
  audio.setSpeakerMute(!audio.mutedSpeakers);
  e.currentTarget.textContent = audio.mutedSpeakers ? '🔇 喇叭靜音（錄影仍有聲）' : '🔊 音效：開';
});

document.getElementById('btnToggleSidebar').addEventListener('click', () => {
  document.getElementById('hostWorkspace').classList.toggle('sidebar-collapsed');
});

document.getElementById('btnLockJoin').addEventListener('click', () => sendAdmin('toggle_lock_join'));
document.getElementById('btnReissueKey').addEventListener('click', () => sendAdmin('reissue_key'));
document.getElementById('btnOpenVote').addEventListener('click', () => {
  if (latestState?.phase === 'voting') sendAdmin('close_vote');
  else sendAdmin('open_vote');
});
document.getElementById('btnNextAct').addEventListener('click', () => sendAdmin('next_act'));
document.getElementById('btnResetRoom').addEventListener('click', () => {
  if (confirm('確定要重開新的一局並回到第 1 幕嗎？')) sendAdmin('reset_room');
});
document.getElementById('btnSpawn8').addEventListener('click', () => sendAdmin('spawn_bots', { count: 8 }));
document.getElementById('btnSpawn30').addEventListener('click', () => sendAdmin('spawn_bots', { count: 30 }));
document.getElementById('btnClearBots').addEventListener('click', () => sendAdmin('clear_bots'));

document.getElementById('btnRecBenchmark').addEventListener('click', async () => {
  if (benchmarkTimer) {
    clearTimeout(benchmarkTimer);
    benchmarkTimer = null;
    recorder.stopAndExport();
    alert('已停止錄影壓力測試並匯出測試影片！');
    return;
  }
  const minsStr = prompt('要執行幾分鐘的教室電腦 Canvas 錄影壓測？（建議教室實測輸入 10，快速檢查輸入 0.2 即 12 秒）', '0.2');
  const mins = Number(minsStr);
  if (!mins || mins <= 0) return;

  audio.ensureInit();
  audio.startBgm(1);
  sendAdmin('spawn_bots', { count: 30 });
  if (latestState?.phase === 'lobby') sendAdmin('start_game');
  await recorder.startCanvasRecording(`壓測_${mins}分鐘`);
  benchmarkTimer = setTimeout(() => {
    benchmarkTimer = null;
    recorder.stopAndExport();
  }, mins * 60_000);
});
