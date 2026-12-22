import { ROLES, STICKERS } from './game-data.js';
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
let latestAttendance = [];
let hostKey = localStorage.getItem(`jobs_host_key_${ROOM_CODE}`) || sessionStorage.getItem(`jobs_host_key_${ROOM_CODE}`) || '';
let isAuthenticatedHost = true;
let lastActSeen = 1;
let lastPhaseSeen = 'lobby';
let lastBeatIdSeen = '';
let lastChatIdSeen = '';
let lastCutsceneKeySeen = '';
let lastBattleResolveSeen = 0;
let lastSealedCountSeen = 0;
let lastPoseAtSeen = 0;
let benchmarkTimer = null;
let currentHostUser = null;
let currentIdToken = '';
let saveAsPublic = false;
let sessionsUnsub = null;

function phaseToMood(phase) {
  if (phase === 'cutscene') return 'cutscene';
  if (phase === 'battle') return 'battle';
  if (phase === 'ended') return 'ending';
  return 'explore';
}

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
        localStorage.setItem(`jobs_host_key_${ROOM_CODE}`, hostKey);
        sessionStorage.setItem(`jobs_host_key_${ROOM_CODE}`, hostKey);
      }
      isAuthenticatedHost = msg.isAuthenticatedHost !== false;
      const lockBanner = document.getElementById('hostLockBanner');
      if (lockBanner) lockBanner.style.display = isAuthenticatedHost ? 'none' : 'flex';
      latestState = msg.state;
      latestRoster = msg.roster || [];
      latestAttendance = msg.attendanceLog || [];
      renderer.setState(latestState);
      lastActSeen = latestState.act;
      lastPhaseSeen = latestState.phase;
      lastBeatIdSeen = latestState.storyBeat?.id || '';
      if (Array.isArray(msg.saveHistory) && msg.saveHistory.length) {
        for (const s of msg.saveHistory.slice().reverse()) {
          upsertSaveSlot(s, false);
        }
      }
      renderRoster();
      renderAttendanceLog();
      updateAdminButtons();
      return;
    }

    if (msg.type === 'host_error' && msg.reason) {
      const lockBanner = document.getElementById('hostLockBanner');
      if (lockBanner) lockBanner.style.display = 'flex';
      showSaveNotice(msg.reason);
      return;
    }

    if (msg.type === 'auto_save' && msg.save) {
      upsertSaveSlot(msg.save, true);
      return;
    }

    if (msg.type === 'state') {
      const prev = latestState;
      latestState = msg.state;
      renderer.setState(latestState);

      if (prev) {
        const beat = latestState.storyBeat;
        const isNewBeat = Boolean(beat?.id && beat.id !== lastBeatIdSeen);
        const isSaveLoad = isNewBeat && String(beat.badge || '').includes('讀取 RPG 存檔');

        if (isSaveLoad) {
          lastActSeen = latestState.act;
          lastPhaseSeen = latestState.phase;
          lastBeatIdSeen = beat.id;
          audio.startBgm(latestState.act, phaseToMood(latestState.phase));
          if (recorder.recording) {
            const hold = latestState.phase === 'voting' || latestState.phase === 'act_complete' || latestState.phase === 'ended';
            recorder.setPhaseHold(hold, beat.title);
            recorder.captureStoryBeat(5800, beat.title);
          }
          updateAdminButtons();
          return;
        }

        if (latestState.act !== lastActSeen) {
          lastActSeen = latestState.act;
          audio.startBgm(latestState.act, phaseToMood(latestState.phase));
          audio.playSfx('act');
          if (recorder.recording) {
            recorder.setPhaseHold(false, `第${latestState.act}幕開場`);
            recorder.rotateSegment(`第${latestState.act}幕`);
          }
        }
        if (latestState.phase !== lastPhaseSeen) {
          lastPhaseSeen = latestState.phase;
          if (latestState.phase === 'cutscene') {
            audio.startBgm(latestState.act, 'cutscene');
            audio.playSfx('talk');
            recorder.setPhaseHold(false, latestState.activeCutscene?.badge || '紀實劇情影像');
            recorder.captureStoryBeat(6000, latestState.activeCutscene?.badge || '劇情對話');
          } else if (latestState.phase === 'battle') {
            audio.startBgm(latestState.act, 'battle');
            audio.playSfx('battle');
            recorder.setPhaseHold(false, latestState.activeBattle?.bossName || '談判攻防戰');
            recorder.captureStoryBeat(6000, latestState.activeBattle?.bossName || '談判對戰開始');
          } else if (latestState.phase === 'voting') {
            audio.playSfx('vote');
            recorder.setPhaseHold(true, '全班投票決策');
          } else if (latestState.phase === 'act_complete') {
            recorder.setPhaseHold(true, '本幕結果出爐');
          } else if (latestState.phase === 'playing') {
            audio.startBgm(latestState.act, 'explore');
            recorder.setPhaseHold(false, `第${latestState.act}幕開場`);
          } else if (latestState.phase === 'ended') {
            audio.startBgm(latestState.act, 'ending');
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

        if (latestState.phase === 'cutscene' && latestState.activeCutscene) {
          const cs = latestState.activeCutscene;
          const csKey = `${cs.id}:${cs.stepIdx}:${cs.resolvedChoice?.id || ''}`;
          if (csKey !== lastCutsceneKeySeen) {
            lastCutsceneKeySeen = csKey;
            audio.playSfx('talk');
            if (recorder.recording) recorder.captureStoryBeat(4800, cs.badge || '劇情對白');
          }
        }

        const bResAt = latestState.activeBattle?.lastResolved?.at || 0;
        if (bResAt && bResAt !== lastBattleResolveSeen) {
          lastBattleResolveSeen = bResAt;
          audio.playSfx('hit');
          if (recorder.recording) recorder.captureStoryBeat(5500, '談判攻防交鋒');
        }

        const sealedCnt = latestState.sealedZones?.length || 0;
        if (sealedCnt > lastSealedCountSeen) {
          audio.playSfx('seal');
        }
        lastSealedCountSeen = sealedCnt;

        let newestPoseAt = lastPoseAtSeen;
        for (const p of latestState.players || []) {
          if (p.activePose?.at && p.activePose.at > newestPoseAt) newestPoseAt = p.activePose.at;
        }
        if (newestPoseAt > lastPoseAtSeen) {
          lastPoseAtSeen = newestPoseAt;
          audio.playSfx('pose');
        }

        if (isNewBeat) {
          lastBeatIdSeen = beat.id;
          recorder.captureStoryBeat(5800, beat.title);
        }

        if ((latestState.unlockedGates?.length || 0) > (prev.unlockedGates?.length || 0)) {
          audio.playSfx('unlock');
        }
        if ((latestState.discoverers?.length || 0) > (prev.discoverers?.length || 0)) {
          audio.playSfx('egg');
        }
        const topChat = latestState.chatMessages?.[0];
        if (topChat?.id && topChat.id !== lastChatIdSeen) {
          lastChatIdSeen = topChat.id;
          if (topChat.isItemEffect) audio.playSfx('pickup');
        }
      }
      updateAdminButtons();
      return;
    }

    if (msg.type === 'admin_roster') {
      latestRoster = msg.roster || [];
      if (Array.isArray(msg.attendanceLog)) {
        latestAttendance = msg.attendanceLog;
        renderAttendanceLog();
      }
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
  const csWrap = document.getElementById('hostCutsceneControls');
  if (csWrap) csWrap.style.display = latestState.phase === 'cutscene' ? 'grid' : 'none';
  const btWrap = document.getElementById('hostBattleControls');
  if (btWrap) btWrap.style.display = latestState.phase === 'battle' ? 'grid' : 'none';
  const endBanner = document.getElementById('endingSaveBanner');
  if (endBanner) {
    endBanner.style.display = latestState.phase === 'ended' ? 'flex' : 'none';
  }
  renderSaveBook();
  renderHostChat();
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

    const roleOpts = Object.values(ROLES)
      .map((r) => `<option value="${r.id}" ${r.id === p.role ? 'selected' : ''}>${escapeHtml(r.shortTag)}</option>`)
      .join('');

    const card = document.createElement('div');
    card.className = 'roster-card';
    card.innerHTML = `
      <div class="roster-head">
        <div class="roster-meta">
          <span class="role-dot" style="background:${role.color};"></span>
          <img class="ui-icon-sm" src="${escapeHtml(role.iconUrl)}" alt="" />
          <strong>${escapeHtml(p.nickname)}</strong>
          <span class="mono" style="font-size:0.75rem;color:var(--ink-muted);">${escapeHtml(p.studentId)}</span>
          ${p.isBot ? '<span class="status-tag">🤖 模擬</span>' : ''}
        </div>
        <span class="status-tag">${statusText}</span>
      </div>
      <div class="roster-actions">
        <select class="btn btn-sm" data-role-uid="${p.uid}" aria-label="指派職能" style="padding:3px 6px;">${roleOpts}</select>
        <button class="btn btn-sm" data-act="freeze" data-uid="${p.uid}">❄ 冷凍30s</button>
        <button class="btn btn-sm" data-act="rename" data-uid="${p.uid}">✏ 改名</button>
        <button class="btn btn-sm" data-act="kick" data-uid="${p.uid}">🚪 踢出</button>
        <button class="btn btn-sm btn-danger" data-act="ban_device" data-uid="${p.uid}">⛔ 封鎖裝置</button>
      </div>
    `;
    listEl.appendChild(card);
  }
}

function formatShortTime(ts) {
  if (!ts) return '-';
  try {
    return new Date(ts).toLocaleTimeString('zh-TW', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '-';
  }
}

function renderAttendanceLog() {
  const listEl = document.getElementById('attendanceList');
  const countEl = document.getElementById('attendanceCount');
  if (!listEl || !countEl) return;

  countEl.textContent = String(latestAttendance.length);
  if (latestAttendance.length === 0) {
    listEl.innerHTML = `<div style="font-size:0.78rem;color:var(--ink-muted);padding:8px 0;">尚無實名進房紀錄；有同學掃碼輸入學號進房後即會自動累計。</div>`;
    return;
  }

  const rows = latestAttendance
    .slice()
    .sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0));

  listEl.innerHTML = '';
  for (const a of rows) {
    const role = ROLES[a.role] || {};
    const row = document.createElement('div');
    row.className = 'roster-card';
    row.style.padding = '7px 9px';
    row.innerHTML = `
      <div class="roster-head">
        <div class="roster-meta">
          <span class="role-dot" style="background:${escapeHtml(role.color || '#4A7B9D')};"></span>
          <strong class="mono">${escapeHtml(a.studentId)}</strong>
          <span>${escapeHtml(a.nickname)}${a.isDev ? ' 🛠️' : ''}</span>
          <span class="status-tag">${escapeHtml(role.shortTag || a.role || '')}</span>
        </div>
        <span class="status-tag">${a.connected ? '🟢 在線' : '⚪ 離線'}</span>
      </div>
      <div style="font-size:0.71rem;color:var(--ink-muted);margin-top:3px;line-height:1.4;">
        進房 ${formatShortTime(a.firstJoinedAt)} · 最後 ${formatShortTime(a.lastSeenAt)} ｜
        操作 <strong>${a.actionsCount || 0}</strong> · 快答 <strong>${a.qaCorrect || 0}</strong> · 技能 <strong>${a.skillsLearned || 0}</strong> · Boss招 <strong>${a.battleMoves || 0}</strong>
      </div>
    `;
    listEl.appendChild(row);
  }
}

function exportAttendanceCsv() {
  if (!latestAttendance.length) {
    showSaveNotice('⚠️ 目前尚無學生學號出席紀錄可匯出！');
    return;
  }
  const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const headers = ['學號', '短暱稱', '職能', '互動次數', '快問快答通過', '習得實戰技能', '談判對戰出招', '首次進房', '最後活躍', '目前在線'];
  const lines = [headers.map(csvCell).join(',')];
  for (const a of latestAttendance) {
    const roleName = ROLES[a.role]?.name || a.role || '';
    lines.push(
      [
        a.studentId,
        a.nickname,
        roleName,
        a.actionsCount || 0,
        a.qaCorrect || 0,
        a.skillsLearned || 0,
        a.battleMoves || 0,
        formatShortTime(a.firstJoinedAt),
        formatShortTime(a.lastSeenAt),
        a.connected ? '是' : '否',
      ]
        .map(csvCell)
        .join(',')
    );
  }
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const aTag = document.createElement('a');
  aTag.href = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  aTag.download = `${ROOM_CODE}_學生上線學號紀錄_${stamp}.csv`;
  aTag.click();
  setTimeout(() => URL.revokeObjectURL(aTag.href), 1500);
  showSaveNotice(`📋 已匯出 ${latestAttendance.length} 位同學的上線學號 CSV 紀錄檔！`);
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
document.getElementById('rosterList').addEventListener('change', (e) => {
  const sel = e.target.closest('select[data-role-uid]');
  if (!sel) return;
  const uid = sel.dataset.roleUid;
  const role = sel.value;
  if (uid && role) sendAdmin('force_role', { uid, role });
});

document.getElementById('btnStartAndRecord').addEventListener('click', async () => {
  try {
    audio.ensureInit();
    audio.playSfx('startup');
    audio.startBgm(latestState?.act || 1);
  } catch {
    // ignore audio block
  }
  let ok = false;
  try {
    ok = await recorder.startCanvasRecording(`第${latestState?.act || 1}幕`);
  } catch {
    ok = false;
  }
  if (ok || !latestState || latestState.phase === 'lobby') {
    sendAdmin('start_game');
  }
});

document.getElementById('btnTabFallback').addEventListener('click', async () => {
  try {
    audio.ensureInit();
    audio.playSfx('startup');
    audio.startBgm(latestState?.act || 1);
  } catch {
    // ignore
  }
  const ok = await recorder.startTabFallbackRecording(`第${latestState?.act || 1}幕`);
  if (ok && (!latestState || latestState.phase === 'lobby')) {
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

document.getElementById('btnCopyUrl').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  try {
    await navigator.clipboard.writeText(JOIN_URL);
    showSaveNotice(`📋 已複製手機進房網址：${JOIN_URL}`);
    const origHtml = btn.dataset.origHtml || btn.innerHTML;
    btn.dataset.origHtml = origHtml;
    btn.textContent = '✅ 已複製手機網址';
    setTimeout(() => { btn.innerHTML = origHtml; }, 2200);
  } catch {
    prompt('請複製下方手機進房網址：', JOIN_URL);
  }
});

async function createAndOpenNewRoom() {
  try {
    const res = await fetch('/api/room/create', { method: 'POST' });
    const data = await res.json();
    if (data?.code) {
      if (data.hostKey) {
        localStorage.setItem(`jobs_host_key_${data.code}`, data.hostKey);
        sessionStorage.setItem(`jobs_host_key_${data.code}`, data.hostKey);
      }
      location.href = `/?room=${encodeURIComponent(data.code)}`;
    }
  } catch {
    showSaveNotice('建立新房間失敗，請檢查網路連線');
  }
}

document.getElementById('btnNewRoom')?.addEventListener('click', createAndOpenNewRoom);
document.getElementById('btnBannerNewRoom')?.addEventListener('click', createAndOpenNewRoom);

document.getElementById('btnMuteSpeakers').addEventListener('click', (e) => {
  audio.setSpeakerMute(!audio.mutedSpeakers);
  e.currentTarget.textContent = audio.mutedSpeakers ? '🔇 喇叭靜音（錄影仍有聲）' : '🔊 音效：開';
});

document.getElementById('selBgmStyle')?.addEventListener('change', (e) => {
  audio.ensureInit();
  audio.setBgmStyle(e.target.value);
  const label = e.target.options[e.target.selectedIndex]?.textContent || e.target.value;
  showSaveNotice(`🎼 背景配樂已切換：${label}`);
});

document.getElementById('btnLoadCustomBgm')?.addEventListener('click', () => {
  document.getElementById('inCustomBgmFile')?.click();
});

document.getElementById('inCustomBgmFile')?.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const trackName = audio.loadCustomMusicFile(file);
  if (trackName) {
    showSaveNotice(`🎵 已載入自訂背景音樂《${trackName}》（會同步混音進錄影影片）`);
  } else {
    showSaveNotice('⚠️ 無法載入該音訊檔案，請改用常見的 .mp3 或 .wav 格式');
  }
  e.target.value = '';
});

document.getElementById('btnExportAttendanceCsv')?.addEventListener('click', () => {
  exportAttendanceCsv();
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
document.getElementById('btnCsNext')?.addEventListener('click', () => sendAdmin('advance_cutscene'));
document.getElementById('btnCsSkip')?.addEventListener('click', () => sendAdmin('skip_cutscene'));
document.getElementById('btnBattleResolve')?.addEventListener('click', () => sendAdmin('resolve_battle'));
document.getElementById('btnBattleWin')?.addEventListener('click', () => sendAdmin('resolve_battle', { forceVictory: true }));

let resetArmTimer = null;
document.getElementById('btnResetRoom').addEventListener('click', (e) => {
  const btn = e.currentTarget;
  if (btn.dataset.armed === '1') {
    clearTimeout(resetArmTimer);
    delete btn.dataset.armed;
    btn.textContent = '🔄 重開新局';
    sendAdmin('reset_room');
    showSaveNotice('🔄 已重開第 1 幕新局！');
    return;
  }
  btn.dataset.armed = '1';
  btn.textContent = '⚠ 再按確認重開';
  clearTimeout(resetArmTimer);
  resetArmTimer = setTimeout(() => {
    delete btn.dataset.armed;
    btn.textContent = '🔄 重開新局';
  }, 4000);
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

// ================= RPG 自動分歧存檔 / 讀檔 / 清除系統 =================
const SAVE_STORAGE_KEY = `jobs_rpg_saves_${ROOM_CODE}`;
const SAVE_CLEARED_KEY = `jobs_rpg_saves_cleared_${ROOM_CODE}`;
let lastClearedAt = Number(localStorage.getItem(SAVE_CLEARED_KEY) || 0);
let saveNoticeTimer = null;
const clearArmTimers = new WeakMap();

function formatSaveClock(ts) {
  try {
    return new Date(ts).toLocaleTimeString('zh-TW', { hour12: false });
  } catch {
    return '';
  }
}

function loadSaveSlotsFromStorage() {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let saveSlots = loadSaveSlotsFromStorage();

function showSaveNotice(text) {
  const pill = document.getElementById('saveNotice');
  if (pill) {
    pill.textContent = text;
    pill.style.display = 'inline-block';
    clearTimeout(saveNoticeTimer);
    saveNoticeTimer = setTimeout(() => {
      pill.style.display = 'none';
    }, 4200);
  }
  const btn = document.getElementById('btnOpenSaves');
  if (btn) {
    btn.classList.add('is-flash');
    setTimeout(() => btn.classList.remove('is-flash'), 1200);
  }
}

function findQuickBranchSave() {
  return (
    saveSlots.find((s) => s.isBranchVote) ||
    saveSlots.find((s) => s.phase !== 'ended') ||
    saveSlots[0] ||
    null
  );
}

function buildSaveCardElement(save, compact = false) {
  const card = document.createElement('div');
  const cardClasses = ['save-slot-card'];
  if (save.isBranchVote) cardClasses.push('is-branch');
  else if (save.phase === 'ended') cardClasses.push('is-ending');
  card.className = cardClasses.join(' ');

  const actLabel = `ACT ${save.act || 1}`;
  const pathText = Array.isArray(save.votesSummary) && save.votesSummary.length > 0
    ? `分支紀錄：${save.votesSummary.join(' · ')}`
    : '主線起點';
  const m = save.metrics || { product: 50, survival: 50, team: 50 };

  if (compact) {
    card.innerHTML = `
      <div class="save-slot-head">
        <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">
          <span class="save-tag act-pill">${actLabel}</span>
          ${save.isBranchVote ? '<span class="save-tag branch-pill">🌿 分歧點</span>' : ''}
          <strong style="font-size:0.8rem;">${escapeHtml(save.title)}</strong>
        </div>
        <span class="mono" style="font-size:0.7rem; color:var(--ink-muted);">${formatSaveClock(save.savedAt)}</span>
      </div>
      <div class="save-metrics-row">
        <span>${escapeHtml(pathText)}｜指標 ${m.product}/${m.survival}/${m.team}</span>
        <div style="display:flex; gap:5px;">
          <button type="button" class="btn btn-sm btn-blue" data-save-act="load" data-save-id="${escapeHtml(save.id)}">📂 讀檔</button>
          <button type="button" class="btn btn-sm" data-save-act="delete" data-save-id="${escapeHtml(save.id)}">🗑</button>
        </div>
      </div>
    `;
    return card;
  }

  card.innerHTML = `
    <div class="save-slot-head">
      <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
        <span class="save-tag act-pill">${actLabel}</span>
        <span class="save-tag ${save.isBranchVote ? 'branch-pill' : ''}">${escapeHtml(save.badge || (save.auto ? '自動存檔' : '手動存檔'))}</span>
        <span class="save-tag">${escapeHtml(pathText)}</span>
      </div>
      <span class="mono" style="font-size:0.76rem; color:var(--ink-muted);">${formatSaveClock(save.savedAt)}</span>
    </div>
    <div>
      <strong style="font-size:0.95rem;">${escapeHtml(save.title)}</strong>
      ${save.subtitle ? `<div style="font-size:0.8rem; color:var(--ink-muted); margin-top:2px;">${escapeHtml(save.subtitle)}</div>` : ''}
    </div>
    <div class="save-metrics-row">
      <span class="mono">產品 ${m.product} · 商業 ${m.survival} · 團隊 ${m.team} · 彩蛋 ${(save.discoverers || []).length}</span>
      <div style="display:flex; gap:7px;">
        <button type="button" class="btn btn-sm btn-primary" data-save-act="load" data-save-id="${escapeHtml(save.id)}">📂 讀取此分支進度</button>
        <button type="button" class="btn btn-sm" data-save-act="delete" data-save-id="${escapeHtml(save.id)}">🗑 刪除此檔</button>
      </div>
    </div>
  `;
  return card;
}

function renderSaveBook() {
  const countStr = String(saveSlots.length);
  const badgeEl = document.getElementById('saveCountBadge');
  const sideCountEl = document.getElementById('sidebarSaveCount');
  const modalStatsEl = document.getElementById('modalSaveStats');
  if (badgeEl) badgeEl.textContent = countStr;
  if (sideCountEl) sideCountEl.textContent = countStr;
  if (modalStatsEl) modalStatsEl.textContent = `共 ${countStr} 個存檔紀錄點`;

  const sideList = document.getElementById('sidebarSaveList');
  if (sideList) {
    sideList.innerHTML = '';
    if (saveSlots.length === 0) {
      sideList.innerHTML = '<div style="font-size:0.76rem; color:var(--ink-muted); padding:4px 0;">尚無分支存檔，開始遊戲後將自動存檔。</div>';
    } else {
      for (const s of saveSlots.slice(0, 6)) {
        sideList.appendChild(buildSaveCardElement(s, true));
      }
    }
  }

  const modalEmpty = document.getElementById('modalSaveEmpty');
  const modalList = document.getElementById('modalSaveList');
  if (modalEmpty && modalList) {
    modalEmpty.style.display = saveSlots.length === 0 ? 'block' : 'none';
    modalList.innerHTML = '';
    for (const s of saveSlots) {
      modalList.appendChild(buildSaveCardElement(s, false));
    }
  }

  const quickBtn = document.getElementById('btnEndQuickLoadBranch');
  if (quickBtn) {
    const quickTarget = findQuickBranchSave();
    quickBtn.disabled = !quickTarget;
    quickBtn.textContent = quickTarget?.isBranchVote
      ? `⏪ 回到第 ${quickTarget.act} 幕分支抉擇前`
      : '⏪ 讀取最近存檔重玩';
  }
}

function persistSaveSlots(nextList) {
  saveSlots = nextList.slice(0, 24);
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(saveSlots));
  } catch {
    // 忽略本機空間不足
  }
  renderSaveBook();
}

function upsertSaveSlot(save, announce = true) {
  if (!save || !save.id) return;
  if (save.auto && Number(save.savedAt || 0) <= lastClearedAt) return;
  const next = saveSlots.slice();
  const existingIdx = next.findIndex((s) => s.id === save.id);
  if (existingIdx >= 0) {
    next[existingIdx] = save;
  } else {
    if (save.auto && save.branchKey) {
      const sameKeyIdx = next.findIndex((s) => s.auto && s.branchKey === save.branchKey);
      if (sameKeyIdx >= 0) next.splice(sameKeyIdx, 1);
    }
    next.unshift(save);
  }
  persistSaveSlots(next);
  if (announce) {
    showSaveNotice(`💾 已${save.auto ? '自動' : '手動'}存檔：${save.title}`);
  }
}

function loadSaveById(saveId) {
  const target = saveSlots.find((s) => s.id === saveId);
  if (!target) return;
  document.getElementById('saveModal')?.classList.add('hidden');
  audio.ensureInit();
  audio.startBgm(target.act || 1);
  sendAdmin('load_save', { snapshot: target });
  showSaveNotice(`📂 正在讀檔回到：${target.title}`);
}

function deleteSaveById(saveId) {
  const next = saveSlots.filter((s) => s.id !== saveId);
  persistSaveSlots(next);
  sendAdmin('delete_save', { saveId });
  showSaveNotice('🗑 已刪除該筆存檔');
}

function armOrExecuteClearAll(btn) {
  if (saveSlots.length === 0) {
    showSaveNotice('目前沒有任何可清除的存檔');
    return;
  }
  if (btn.dataset.armed === '1') {
    const prevTimer = clearArmTimers.get(btn);
    if (prevTimer) clearTimeout(prevTimer);
    delete btn.dataset.armed;
    if (btn.dataset.origText) btn.textContent = btn.dataset.origText;

    lastClearedAt = Date.now();
    try {
      localStorage.setItem(SAVE_CLEARED_KEY, String(lastClearedAt));
      localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore
    }
    persistSaveSlots([]);
    sendAdmin('clear_saves');
    showSaveNotice('🧹 已清除全部 RPG 存檔紀錄！');
    return;
  }

  btn.dataset.origText = btn.textContent;
  btn.textContent = '⚠ 再按一次確認清除全部';
  btn.dataset.armed = '1';
  const t = setTimeout(() => {
    delete btn.dataset.armed;
    if (btn.dataset.origText) btn.textContent = btn.dataset.origText;
  }, 4000);
  clearArmTimers.set(btn, t);
}

function openSaveModal() {
  renderSaveBook();
  document.getElementById('saveModal')?.classList.remove('hidden');
}

function closeSaveModal() {
  document.getElementById('saveModal')?.classList.add('hidden');
}

document.getElementById('btnOpenSaves')?.addEventListener('click', openSaveModal);
document.getElementById('btnSidebarOpenSaves')?.addEventListener('click', openSaveModal);
document.getElementById('btnEndOpenSaves')?.addEventListener('click', openSaveModal);
document.getElementById('btnSaveModalClose')?.addEventListener('click', closeSaveModal);
document.getElementById('saveModal')?.addEventListener('click', (e) => {
  if (e.target?.id === 'saveModal') closeSaveModal();
});

document.getElementById('btnManualSave')?.addEventListener('click', () => sendAdmin('manual_save'));
document.getElementById('btnModalManualSave')?.addEventListener('click', () => sendAdmin('manual_save'));
document.getElementById('btnClearAllSaves')?.addEventListener('click', (e) => armOrExecuteClearAll(e.currentTarget));
document.getElementById('btnModalClearAll')?.addEventListener('click', (e) => armOrExecuteClearAll(e.currentTarget));
document.getElementById('btnEndClearSaves')?.addEventListener('click', (e) => armOrExecuteClearAll(e.currentTarget));

document.getElementById('btnEndQuickLoadBranch')?.addEventListener('click', () => {
  const target = findQuickBranchSave();
  if (target) loadSaveById(target.id);
  else openSaveModal();
});

document.getElementById('btnEndResetRoom')?.addEventListener('click', () => {
  sendAdmin('reset_room');
});

for (const containerId of ['sidebarSaveList', 'modalSaveList']) {
  document.getElementById(containerId)?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-save-act]');
    if (!btn) return;
    const act = btn.dataset.saveAct;
    const saveId = btn.dataset.saveId;
    if (act === 'load') loadSaveById(saveId);
    else if (act === 'delete') deleteSaveById(saveId);
  });
}

renderSaveBook();

// ================= 主持人公頻聊天、表情貼與彈幕控管 =================
function initHostStickerRow() {
  const box = document.getElementById('hostStickerRow');
  if (!box || box.childElementCount > 0) return;
  for (const st of STICKERS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sticker-btn';
    btn.innerHTML = `<img class="sticker-img" src="${escapeHtml(st.iconUrl)}" alt="" /><span class="st-label">${escapeHtml(st.label)}</span>`;
    btn.addEventListener('click', () => {
      sendAdmin('host_chat', { stickerId: st.id });
    });
    box.appendChild(btn);
  }
}
initHostStickerRow();

function renderHostChat() {
  if (!latestState) return;
  const listEl = document.getElementById('hostChatList');
  const btnStage = document.getElementById('btnToggleStageChat');
  const btnMute = document.getElementById('btnToggleChatMute');

  if (btnStage) {
    const on = latestState.showStageChat !== false;
    btnStage.textContent = on ? '📺 舞台彈幕：開' : '📺 舞台彈幕：關';
    btnStage.className = on ? 'btn btn-sm btn-sage' : 'btn btn-sm';
  }
  if (btnMute) {
    const muted = Boolean(latestState.chatMuted);
    btnMute.textContent = muted ? '🔇 公頻發言：已禁言' : '💬 公頻發言：開放';
    btnMute.className = muted ? 'btn btn-sm btn-danger' : 'btn btn-sm';
  }

  if (!listEl) return;
  const msgs = (latestState.chatMessages || []).slice().reverse();
  if (msgs.length === 0) {
    listEl.innerHTML = '<div style="font-size:0.74rem; color:var(--ink-muted); padding:6px 0;">尚無公評與貼圖訊息</div>';
    return;
  }
  listEl.innerHTML = '';
  for (const m of msgs) {
    const row = document.createElement('div');
    row.className = 'chat-msg-row' + (m.isHost ? ' is-host' : m.isItemEffect ? ' is-item' : '');
    const role = ROLES[m.role] || ROLES.hardware;
    const dotColor = m.isHost ? '#F47742' : role.color;
    const name = m.isHost ? '主持人' : escapeHtml(m.nickname);
    const icUrl = m.stickerIconUrl || '/assets/icons/ui_chat.png';
    row.innerHTML = `
      <span class="role-dot" style="background:${dotColor}; width:8px; height:8px; margin-top:4px; flex-shrink:0;"></span>
      <img class="ui-icon-sm" src="${escapeHtml(icUrl)}" alt="" style="margin-top:1px;" />
      <div><strong>${name}</strong>：${escapeHtml(m.text)}</div>
    `;
    listEl.appendChild(row);
  }
  listEl.scrollTop = listEl.scrollHeight;
}

function submitHostChat() {
  const inEl = document.getElementById('inHostChat');
  if (!inEl) return;
  const text = inEl.value.trim();
  if (!text) return;
  sendAdmin('host_chat', { text });
  inEl.value = '';
}

document.getElementById('btnToggleStageChat')?.addEventListener('click', () => sendAdmin('toggle_stage_chat'));
document.getElementById('btnToggleChatMute')?.addEventListener('click', () => sendAdmin('toggle_chat_mute'));
document.getElementById('btnClearChat')?.addEventListener('click', () => sendAdmin('clear_chat'));
document.getElementById('btnHostChatSend')?.addEventListener('click', submitHostChat);
document.getElementById('inHostChat')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    submitHostChat();
  }
});

// ================= V4 雙版本導演、6:30 精華控時、商業天平與真相解密 =================
function initV4HostDirector() {
  const sidebar = document.querySelector('.admin-sidebar');
  if (!sidebar || document.getElementById('v4DirectorCard')) return;

  const card = document.createElement('section');
  card.id = 'v4DirectorCard';
  card.className = 'admin-card';
  card.innerHTML = `
    <h3 style="display:flex; justify-content:space-between; align-items:center;">
      <span>🎬 雙版本與 6:30 導演</span>
      <span id="v4ElapsedTag" class="mono" style="font-size:0.72rem; color:#438CC8;">00:00</span>
    </h3>
    <div style="display:flex; gap:6px; margin-bottom:8px;">
      <button id="btnMode15Min" type="button" class="btn btn-sm btn-primary" style="flex:1; font-size:0.74rem;">⏱ 15分課堂版</button>
      <button id="btnModeFull" type="button" class="btn btn-sm" style="flex:1; font-size:0.74rem;">🗺 完整探索版</button>
    </div>
    <div id="v4VideoQuotaBar" style="background:rgba(32,35,38,0.08); border-radius:8px; padding:6px 8px; margin-bottom:8px; font-size:0.72rem;">
      <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
        <span>🎞 精華錄影配額</span>
        <strong id="v4VideoText" class="mono">00:00 / 06:30</strong>
      </div>
      <div style="height:6px; background:rgba(0,0,0,0.12); border-radius:999px; overflow:hidden;">
        <div id="v4VideoFill" style="height:100%; width:0%; background:#F47742; transition:width 0.3s;"></div>
      </div>
    </div>
    <div id="v4MarketStatus" style="font-size:0.72rem; line-height:1.45; margin-bottom:8px; color:var(--ink-muted);">等待開局同步商業與股市指標…</div>
    <div style="display:flex; gap:6px; flex-wrap:wrap;">
      <button id="btnDirectorNudge" type="button" class="btn btn-sm btn-sage" style="flex:1; font-size:0.72rem;">⏩ 趨勢推進</button>
      <button id="btnToggleImmunity" type="button" class="btn btn-sm btn-danger" style="flex:1; font-size:0.72rem;">🛡️ 切換免疫</button>
    </div>
    <div id="v4TruthBox" class="hidden" style="margin-top:8px; padding:8px; border-radius:10px; background:#1B1E26; color:#F6F1E7; font-size:0.72rem;"></div>
  `;

  const firstChild = sidebar.firstElementChild;
  if (firstChild) sidebar.insertBefore(card, firstChild);
  else sidebar.appendChild(card);

  document.getElementById('btnMode15Min')?.addEventListener('click', () => {
    sendAdmin('set_game_mode', { gameMode: '15min' });
    recorder?.setTargetDurationSec?.(390);
  });
  document.getElementById('btnModeFull')?.addEventListener('click', () => {
    sendAdmin('set_game_mode', { gameMode: 'full' });
    recorder?.setTargetDurationSec?.(900);
  });
  document.getElementById('btnDirectorNudge')?.addEventListener('click', () => sendAdmin('director_nudge'));
  document.getElementById('btnToggleImmunity')?.addEventListener('click', () => sendAdmin('toggle_immunity'));
}

function syncV4HostDirector() {
  initV4HostDirector();
  if (!latestState) return;

  const is15 = latestState.gameMode !== 'full';
  const b15 = document.getElementById('btnMode15Min');
  const bFull = document.getElementById('btnModeFull');
  if (b15 && bFull) {
    b15.className = is15 ? 'btn btn-sm btn-primary' : 'btn btn-sm';
    bFull.className = !is15 ? 'btn btn-sm btn-primary' : 'btn btn-sm';
  }
  recorder?.setTargetDurationSec?.(is15 ? 390 : 900);

  const elSec = latestState.elapsedSec || 0;
  const tag = document.getElementById('v4ElapsedTag');
  if (tag) {
    tag.textContent = `${String(Math.floor(elSec / 60)).padStart(2, '0')}:${String(elSec % 60).padStart(2, '0')} / ${is15 ? '15:00' : '∞'}`;
  }

  const targetVSec = latestState.directorStatus?.videoTargetSec || 390;
  const recMs = recorder?.getCapturedMs ? recorder.getCapturedMs() : (latestState.directorStatus?.estimatedVideoSec || 0) * 1000;
  const recSec = Math.floor(recMs / 1000);
  const vTxt = document.getElementById('v4VideoText');
  const vFill = document.getElementById('v4VideoFill');
  if (vTxt) {
    vTxt.textContent = `${String(Math.floor(recSec / 60)).padStart(2, '0')}:${String(recSec % 60).padStart(2, '0')} / ${String(Math.floor(targetVSec / 60)).padStart(2, '0')}:${String(targetVSec % 60).padStart(2, '0')}`;
  }
  if (vFill) {
    vFill.style.width = `${Math.min(100, Math.round((recSec / Math.max(1, targetVSec)) * 100))}%`;
  }

  const mkt = document.getElementById('v4MarketStatus');
  if (mkt) {
    const d = latestState.dualImpact || { posImpact: 0, negCost: 0 };
    const imm = latestState.immunityActive && !latestState.miracleTriggered ? '🛡️ 大餅免疫中' : latestState.miracleTriggered ? '🌟 5分前奇蹟' : '🔥 紅利期';
    const aapl = latestState.stocks?.AAPL?.price || 18;
    const nxt = latestState.stocks?.NEXT_PIXAR?.price || 12;
    const pinsCount = (latestState.locationPins || []).length;
    mkt.innerHTML = `
      <div>狀態：<strong>${imm}</strong> · 📍定位信標：<strong>${pinsCount}</strong></div>
      <div>雙極天平：<strong style="color:#2E7D5B;">+${d.posImpact}</strong> ／ <strong style="color:#D95446;">-${d.negCost}</strong></div>
      <div>股市報價：AAPL <strong>$${aapl}</strong> · NeXT <strong>$${nxt}</strong></div>
    `;
  }

  const truthBox = document.getElementById('v4TruthBox');
  if (truthBox) {
    const secrets = latestState.truthRevealTimeline;
    if (latestState.phase === 'ended' && Array.isArray(secrets) && secrets.length > 0) {
      truthBox.classList.remove('hidden');
      truthBox.innerHTML = `<div style="font-weight:800; color:#F4C84C; margin-bottom:4px;">🕵️ 黑箱解密（NPC 隱藏內心實錄）</div>` +
        secrets.slice(-4).map((s) => `
          <div style="border-top:1px solid rgba(255,255,255,0.12); padding-top:4px; margin-top:4px;">
            <span style="color:#FF9F89;">${escapeHtml(s.npcName)} ${s.isLie ? '[說謊]' : ''}</span>：「${escapeHtml(String(s.privateThought || '').slice(0, 48))}」
          </div>
        `).join('');
    } else {
      truthBox.classList.add('hidden');
    }
  }
}

initV4HostDirector();
setInterval(syncV4HostDirector, 650);



