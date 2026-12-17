import http from 'node:http';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import {
  GRID,
  ROLES,
  ROLE_IDS,
  CHARACTERS,
  SCENES,
  ACTS,
  TRIVIA,
  ITEMS,
  STICKERS,
  evaluateEnding,
  GROUP_CREDITS,
} from './public/js/game-data.js';
import {
  sanitizeNickname,
  validateStudentId,
  maskStudentIdTail,
  containsProfanity,
} from './public/js/profanity.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

let firebaseConfig = null;
let adminAuth = null;
let adminDb = null;
try {
  const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
  firebaseConfig = JSON.parse(fsSync.readFileSync(cfgPath, 'utf-8'));
  const adminApp = getApps().length ? getApps()[0] : initializeApp({ projectId: firebaseConfig.projectId });
  adminAuth = getAuth(adminApp);
  adminDb = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);
} catch (err) {
  console.warn('Firebase Admin init skipped or partial:', err.message);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const AFK_SLEEP_MS = 45_000;
const KEY_AFK_RELEASE_MS = 30_000;
const MOVE_WINDOW_MS = 1000;
const MAX_MOVES_PER_WINDOW = 2;
const FREEZE_DURATION_MS = 30_000;
const TRIVIA_COOLDOWN_MS = 5_000;

const rooms = new Map();

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function getActWalkableSet(actNum, unlockedGates) {
  const act = ACTS[actNum];
  const merged = new Set(act.walkableDef.base);
  for (const gid of unlockedGates) {
    const gateCells = act.walkableDef.gates[gid];
    if (gateCells) {
      for (const cell of gateCells) merged.add(cell);
    }
  }
  return merged;
}

function createRoom(requestedCode) {
  const code = (requestedCode || makeRoomCode()).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || makeRoomCode();
  const hostKey = crypto.randomBytes(12).toString('hex');
  const now = Date.now();
  const room = {
    code,
    hostKey,
    createdAt: now,
    phase: 'lobby', // lobby | playing | voting | ended
    lockedJoin: false,
    act: 1,
    actStartedAt: now,
    actLockSeconds: ACTS[1].minLockSeconds,
    unlockedGates: new Set(),
    solvedNodes: new Set(),
    deliveredItems: new Set(), // e.g. ['woz_board', 'byteshop_order']
    teamInventory: new Set(['turtleneck', 'idea_note']),
    chargeProgress: {}, // nodeId -> { ms, holders: [] }
    metrics: { product: 50, survival: 50, team: 50 },
    votes: {}, // actNum -> { active, startedAt, endsAt, counts: {A,B}, voters: Map<uid,opt>, winner }
    discoverers: [], // [{ uid, nickname, role, title, act, at }]
    saveHistory: [], // RPG 自動/手動分支存檔紀錄
    chatMessages: [], // [{ id, uid, nickname, role, text, stickerEmoji, isHost, isItemEffect, at }]
    chatMuted: false,
    showStageChat: true,
    storyBeat: null, // { id, badge, title, detail, actor, at }
    logs: [
      { id: 'init', text: '展示廳已開啟！請用手機掃描 QR Code 輸入學號與 4 字內短暱稱進房。', tone: 'info', at: now },
    ],
    players: new Map(), // uid -> player
    studentIndex: new Map(), // studentId -> uid
    bannedDevices: new Set(), // deviceToken
    bots: new Set(), // uid of server-spawned bots
    pendingBroadcast: false,
  };
  rooms.set(code, room);
  return room;
}

// 預設建立一個立即可用的公開教室房，避免投影開啟時還要額外步驟
if (!rooms.has('JOBS01')) {
  createRoom('JOBS01');
}

function pushLog(room, text, tone = 'info') {
  room.logs.unshift({
    id: crypto.randomBytes(4).toString('hex'),
    text,
    tone,
    at: Date.now(),
  });
  if (room.logs.length > 18) room.logs.length = 18;
}

function setStoryBeat(room, { badge, title, detail, actor = '', speakerId = '', sceneUrl = '' }) {
  const defaultSpeaker = room?.act === 1 ? 'jobs_young' : 'jobs_keynote';
  const sid = speakerId || defaultSpeaker;
  const ch = CHARACTERS[sid] || null;
  room.storyBeat = {
    id: crypto.randomBytes(4).toString('hex'),
    badge: String(badge || '📜 劇情進展'),
    title: String(title || ''),
    detail: String(detail || ''),
    actor: String(actor || ''),
    speakerId: sid,
    speakerName: ch ? ch.name : '',
    speakerRole: ch ? ch.roleTitle : '',
    speakerColor: ch ? ch.color : '#F4C84C',
    portraitUrl: ch ? ch.portraitUrl : '',
    sceneUrl: sceneUrl ? String(sceneUrl) : '',
    at: Date.now(),
  };
}

function serializeRoomSnapshot(room, meta = {}) {
  const now = Date.now();
  const actDef = ACTS[room.act] || ACTS[1];
  const soloMode = countActiveHumans(room) <= 1;
  const effectiveLockMs = soloMode
    ? Math.min(10_000, room.actLockSeconds * 1000)
    : room.actLockSeconds * 1000;
  const remainingLockSec = Math.max(0, Math.ceil((room.actStartedAt + effectiveLockMs - now) / 1000));

  const votesObj = {};
  const votesSummary = [];
  for (const actNum of [1, 2, 3]) {
    const v = room.votes[actNum];
    if (!v) continue;
    votesObj[actNum] = {
      active: Boolean(v.active),
      counts: { A: Number(v.counts?.A || 0), B: Number(v.counts?.B || 0) },
      winner: v.winner || null,
      voters: v.voters instanceof Map ? Array.from(v.voters.entries()) : [],
    };
    if (v.winner) votesSummary.push(`${actNum}${v.winner}`);
  }

  const playersMeta = [];
  for (const p of room.players.values()) {
    if (p.isBot) continue;
    playersMeta.push({
      uid: p.uid,
      studentId: p.studentId,
      role: p.role,
      c: p.c,
      r: p.r,
      holdingItem: p.holdingItem || null,
      achievements: Array.from(p.achievements || []),
      eggsFound: Array.from(p.eggsFound || []),
      inventory: Array.from(p.inventory || []),
    });
  }

  const pathTag = votesSummary.length ? votesSummary.join('-') : 'start';
  const rawKey = meta.branchKey || `act${room.act}_${room.phase}`;
  const branchKey = meta.auto === false
    ? `manual_${now}_${crypto.randomBytes(2).toString('hex')}`
    : `${pathTag}__${rawKey}`;

  return {
    id: `sav_${now}_${crypto.randomBytes(3).toString('hex')}`,
    version: 1,
    savedAt: now,
    auto: meta.auto !== false,
    branchKey,
    isBranchVote: Boolean(meta.isBranchVote),
    badge: String(meta.badge || `第 ${room.act} 幕存檔`),
    title: String(meta.title || actDef.title),
    subtitle: String(meta.subtitle || ''),
    votesSummary,
    act: room.act,
    phase: room.phase,
    actLockSeconds: meta.actLockSeconds !== undefined ? Number(meta.actLockSeconds) : remainingLockSec,
    unlockedGates: Array.from(room.unlockedGates),
    solvedNodes: Array.from(room.solvedNodes),
    deliveredItems: Array.from(room.deliveredItems),
    teamInventory: Array.from(room.teamInventory || []),
    chargeProgress: JSON.parse(JSON.stringify(room.chargeProgress || {})),
    metrics: {
      product: Number(room.metrics.product ?? 50),
      survival: Number(room.metrics.survival ?? 50),
      team: Number(room.metrics.team ?? 50),
    },
    votes: votesObj,
    discoverers: (room.discoverers || []).slice(0, 40),
    storyBeat: room.storyBeat ? { ...room.storyBeat } : null,
    playersMeta,
  };
}

function emitAutoSave(room, meta = {}) {
  const save = serializeRoomSnapshot(room, meta);
  if (!room.saveHistory) room.saveHistory = [];
  if (save.auto && save.branchKey) {
    room.saveHistory = room.saveHistory.filter((s) => !(s.auto && s.branchKey === save.branchKey));
  }
  room.saveHistory.unshift(save);
  if (room.saveHistory.length > 24) room.saveHistory.length = 24;

  const msg = JSON.stringify({ type: 'auto_save', save });
  for (const client of wss.clients) {
    if (client.readyState === 1 && client.roomCode === room.code && client.isHost && client.isAuthenticatedHost) {
      client.send(msg);
    }
  }
  return save;
}

function restoreRoomFromSnapshot(room, snap) {
  if (!snap || typeof snap !== 'object') return false;
  const now = Date.now();
  const targetAct = [1, 2, 3].includes(Number(snap.act)) ? Number(snap.act) : 1;
  const allowedPhases = new Set(['playing', 'voting', 'act_complete', 'ended']);
  const targetPhase = allowedPhases.has(snap.phase) ? snap.phase : 'playing';

  room.act = targetAct;
  room.phase = targetPhase;
  room.actStartedAt = now;
  room.actLockSeconds = Math.max(0, Math.min(120, Number(snap.actLockSeconds ?? 0)));
  room.unlockedGates = new Set(Array.isArray(snap.unlockedGates) ? snap.unlockedGates : []);
  room.solvedNodes = new Set(Array.isArray(snap.solvedNodes) ? snap.solvedNodes : []);
  room.deliveredItems = new Set(Array.isArray(snap.deliveredItems) ? snap.deliveredItems : []);
  room.teamInventory = new Set(
    Array.isArray(snap.teamInventory) && snap.teamInventory.length ? snap.teamInventory : ['turtleneck', 'idea_note']
  );
  room.chargeProgress = snap.chargeProgress && typeof snap.chargeProgress === 'object'
    ? JSON.parse(JSON.stringify(snap.chargeProgress))
    : {};
  room.metrics = {
    product: clampMetric(Number(snap.metrics?.product ?? 50)),
    survival: clampMetric(Number(snap.metrics?.survival ?? 50)),
    team: clampMetric(Number(snap.metrics?.team ?? 50)),
  };
  room.discoverers = Array.isArray(snap.discoverers) ? snap.discoverers.slice(0, 40) : [];

  room.votes = {};
  if (snap.votes && typeof snap.votes === 'object') {
    for (const actNum of [1, 2, 3]) {
      const sv = snap.votes[actNum] || snap.votes[String(actNum)];
      if (!sv) continue;
      room.votes[actNum] = {
        active: false,
        startedAt: now,
        endsAt: now,
        counts: { A: Number(sv.counts?.A || 0), B: Number(sv.counts?.B || 0) },
        voters: new Map(Array.isArray(sv.voters) ? sv.voters : []),
        winner: sv.winner || null,
      };
    }
  }

  const walkable = getActWalkableSet(room.act, room.unlockedGates);
  const metaList = Array.isArray(snap.playersMeta) ? snap.playersMeta : [];
  const byUid = new Map(metaList.map((m) => [m.uid, m]));
  const bySid = new Map(metaList.map((m) => [m.studentId, m]));

  for (const p of room.players.values()) {
    p.activeTrivia = null;
    p.lastActiveAt = now;
    p.lastInteractAt = now;
    p.frozenUntil = 0;
    if (p.isBot) {
      const sp = assignSpawn(room, room.act);
      p.c = sp.c;
      p.r = sp.r;
      p.holdingItem = null;
      p.status = 'active';
      continue;
    }
    const m = byUid.get(p.uid) || bySid.get(p.studentId);
    if (m) {
      if (m.role && ROLES[m.role]) p.role = m.role;
      const posOk = Number.isInteger(m.c) && Number.isInteger(m.r) && walkable.has(`${m.c},${m.r}`);
      if (posOk) {
        p.c = m.c;
        p.r = m.r;
      } else {
        const sp = assignSpawn(room, room.act);
        p.c = sp.c;
        p.r = sp.r;
      }
      p.holdingItem = m.holdingItem && !room.deliveredItems.has(m.holdingItem) ? m.holdingItem : null;
      p.achievements = new Set(Array.isArray(m.achievements) ? m.achievements : []);
      p.eggsFound = new Set(Array.isArray(m.eggsFound) ? m.eggsFound : []);
      p.inventory = new Set(
        Array.isArray(m.inventory) && m.inventory.length ? m.inventory : ['turtleneck', 'idea_note']
      );
    } else {
      const sp = assignSpawn(room, room.act);
      p.c = sp.c;
      p.r = sp.r;
      p.holdingItem = null;
      p.inventory = new Set(['turtleneck', 'idea_note']);
    }
  }

  if (targetPhase === 'voting') {
    delete room.votes[room.act];
    room.phase = 'playing';
    startVoteForAct(room, { skipAutoSave: true });
  }

  setStoryBeat(room, {
    badge: '💾 已讀取 RPG 存檔',
    title: snap.title || ACTS[room.act].title,
    detail: `已切回「${snap.badge || '分支存檔'}」，可從此分支重新抉擇或探索不同路線！`,
  });
  pushLog(room, `💾 主持人讀取 RPG 存檔：【${snap.title || ACTS[room.act].title}】（回到第 ${room.act} 幕）！`, 'act');
  return true;
}

function clampMetric(v) {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function applyMetricsDelta(room, delta) {
  if (!delta) return;
  room.metrics.product = clampMetric(room.metrics.product + (delta.product || 0));
  room.metrics.survival = clampMetric(room.metrics.survival + (delta.survival || 0));
  room.metrics.team = clampMetric(room.metrics.team + (delta.team || 0));
}

function assignSpawn(room, actNum) {
  const spawns = ACTS[actNum].spawns;
  const idx = room.players.size % spawns.length;
  return { ...spawns[idx] };
}

function assignRole(room, preferredRole) {
  if (preferredRole && ROLES[preferredRole]) return preferredRole;
  const counts = Object.fromEntries(ROLE_IDS.map((id) => [id, 0]));
  for (const p of room.players.values()) {
    if (counts[p.role] !== undefined) counts[p.role]++;
  }
  return ROLE_IDS.slice().sort((a, b) => counts[a] - counts[b])[0];
}

function buildPublicRoomState(room) {
  const now = Date.now();
  const actDef = ACTS[room.act];
  const soloMode = countActiveHumans(room) <= 1;
  const effectiveLockMs = soloMode ? Math.min(10_000, room.actLockSeconds * 1000) : room.actLockSeconds * 1000;
  const lockRemainingMs = Math.max(0, room.actStartedAt + effectiveLockMs - now);

  const playersPublic = [];
  for (const p of room.players.values()) {
    playersPublic.push({
      uid: p.uid,
      nickname: p.nickname,
      role: p.role,
      c: p.c,
      r: p.r,
      status: p.frozenUntil > now ? 'frozen' : p.status, // active | sleeping | frozen
      connected: p.connected,
      holdingItem: p.holdingItem,
      lastMoveAt: p.lastMoveAt,
      lastInteractAt: p.lastInteractAt,
      achievements: Array.from(p.achievements),
      eggsFound: Array.from(p.eggsFound),
      inventory: Array.from(p.inventory || []),
      lastSticker: p.lastSticker && now - p.lastSticker.at < 4600 ? p.lastSticker : null,
      isBot: Boolean(p.isBot),
    });
  }

  const currentVote = room.votes[room.act]
    ? {
        id: actDef.vote.id,
        title: actDef.vote.title,
        prompt: actDef.vote.prompt,
        sceneUrl: actDef.vote.sceneUrl || '',
        leftSpeaker: actDef.vote.leftSpeaker || '',
        rightSpeaker: actDef.vote.rightSpeaker || '',
        options: actDef.vote.options,
        active: room.votes[room.act].active,
        endsAt: room.votes[room.act].endsAt,
        counts: room.votes[room.act].counts,
        votedCount: room.votes[room.act].voters.size,
        winner: room.votes[room.act].winner || null,
      }
    : null;

  return {
    code: room.code,
    phase: room.phase,
    soloMode,
    lockedJoin: room.lockedJoin,
    chatMuted: Boolean(room.chatMuted),
    showStageChat: room.showStageChat !== false,
    act: room.act,
    actStartedAt: room.actStartedAt,
    actLockSeconds: room.actLockSeconds,
    lockRemainingMs,
    unlockedGates: Array.from(room.unlockedGates),
    solvedNodes: Array.from(room.solvedNodes),
    deliveredItems: Array.from(room.deliveredItems),
    teamInventory: Array.from(room.teamInventory || []),
    chargeProgress: room.chargeProgress,
    metrics: room.metrics,
    currentVote,
    ending: room.phase === 'ended' ? evaluateEnding({
      metrics: room.metrics,
      votes: room.votes,
      easterEggs: room.discoverers,
      act: room.act,
    }) : null,
    storyBeat: room.storyBeat,
    discoverers: room.discoverers.slice(0, 24),
    chatMessages: (room.chatMessages || []).slice(0, 20),
    logs: room.logs.slice(0, 10),
    players: playersPublic,
    serverNow: now,
  };
}

function buildAdminRoster(room) {
  const now = Date.now();
  const list = [];
  for (const p of room.players.values()) {
    list.push({
      uid: p.uid,
      nickname: p.nickname,
      studentIdTail: maskStudentIdTail(p.studentId),
      studentId: p.studentId, // 僅傳給 Host 側邊管理面板，Canvas 絕不繪製
      role: p.role,
      status: p.frozenUntil > now ? 'frozen' : p.status,
      frozenRemainingSec: p.frozenUntil > now ? Math.ceil((p.frozenUntil - now) / 1000) : 0,
      connected: p.connected,
      holdingItem: p.holdingItem,
      isBot: Boolean(p.isBot),
      achievementsCount: p.achievements.size,
    });
  }
  return list;
}

function sendJson(ws, payload) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room, includeAdmin = true) {
  const publicState = buildPublicRoomState(room);
  const msgPublic = JSON.stringify({ type: 'state', state: publicState });
  const msgAdmin = includeAdmin
    ? JSON.stringify({ type: 'admin_roster', roster: buildAdminRoster(room) })
    : null;

  for (const client of wss.clients) {
    if (client.readyState !== 1) continue;
    if (client.roomCode !== room.code) continue;
    if (client.isHost) {
      client.send(msgPublic);
      if (msgAdmin && client.isAuthenticatedHost) {
        client.send(msgAdmin);
      }
    } else if (client.uid) {
      client.send(msgPublic);
    }
  }
}

function scheduleBroadcast(room) {
  if (room.pendingBroadcast) return;
  room.pendingBroadcast = true;
  setTimeout(() => {
    room.pendingBroadcast = false;
    broadcastRoom(room, true);
  }, 60);
}

function resetRoomForAct(room, nextAct) {
  const now = Date.now();
  room.act = nextAct;
  room.phase = 'playing';
  room.actStartedAt = now;
  room.actLockSeconds = ACTS[nextAct].minLockSeconds;
  room.unlockedGates.clear();
  room.solvedNodes.clear();
  room.deliveredItems.clear();
  room.chargeProgress = {};
  for (const p of room.players.values()) {
    const sp = assignSpawn(room, nextAct);
    p.c = sp.c;
    p.r = sp.r;
    p.holdingItem = null;
    p.lastInteractAt = now;
  }
  setStoryBeat(room, {
    badge: `ACT ${nextAct} 開幕`,
    title: `${ACTS[nextAct].title}（${ACTS[nextAct].years}）`,
    detail: ACTS[nextAct].subtitle || '新階段關鍵任務與劇情選擇正式展開！',
    speakerId: nextAct === 1 ? 'jobs_young' : 'jobs_keynote',
  });
  emitAutoSave(room, {
    branchKey: `act${nextAct}_start`,
    badge: `ACT ${nextAct} 起點｜自動存檔`,
    title: `第 ${nextAct} 幕起點｜${ACTS[nextAct].title}`,
    subtitle: ACTS[nextAct].subtitle || '',
  });
  pushLog(room, `🎬 進入${ACTS[nextAct].title}（${ACTS[nextAct].years}）！`, 'act');
}

function startVoteForAct(room, opts = {}) {
  const actDef = ACTS[room.act];
  if (!actDef?.vote) return false;
  if (room.votes[room.act]?.active || room.votes[room.act]?.winner) return false;

  const now = Date.now();
  room.phase = 'voting';
  room.votes[room.act] = {
    active: true,
    startedAt: now,
    endsAt: now + actDef.vote.durationSec * 1000,
    counts: { A: 0, B: 0 },
    voters: new Map(),
    winner: null,
  };
  if (!opts?.skipAutoSave) {
    emitAutoSave(room, {
      branchKey: `act${room.act}_vote_branch`,
      isBranchVote: true,
      actLockSeconds: 0,
      badge: `🌿 分歧抉擇點 #${room.act}｜自動存檔`,
      title: `${actDef.vote.title}（抉擇前）`,
      subtitle: '讀檔可直接重回此重大分歧，改選 A 或 B 探索不同結局！',
    });
  }
  pushLog(room, `🗳️ 開啟${actDef.vote.title}！請用手機投票（Zzz 睡眠中不計入分母）。`, 'vote');
  // 模擬機器人自動在 2～4 秒後投票
  for (const uid of room.bots) {
    const bot = room.players.get(uid);
    if (!bot || bot.status === 'sleeping') continue;
    setTimeout(() => {
      const v = room.votes[room.act];
      if (!v || !v.active || v.voters.has(uid)) return;
      const opt = Math.random() < 0.65 ? 'A' : 'B';
      v.voters.set(uid, opt);
      v.counts[opt] = (v.counts[opt] || 0) + 1;
      checkVoteEarlyFinish(room);
      scheduleBroadcast(room);
    }, 1200 + Math.random() * 2500);
  }
  return true;
}

function checkVoteEarlyFinish(room) {
  const v = room.votes[room.act];
  if (!v || !v.active) return;
  let activeEligible = 0;
  for (const p of room.players.values()) {
    if (p.connected && p.status !== 'sleeping' && p.frozenUntil <= Date.now()) {
      activeEligible++;
    }
  }
  if (activeEligible > 0 && v.voters.size >= activeEligible) {
    finalizeVote(room);
  }
}

async function saveSessionToFirestore(room, ownerId, isPublic = false) {
  if (!adminDb) return null;
  const ending = evaluateEnding({
    metrics: room.metrics,
    votes: room.votes,
    easterEggs: room.discoverers,
    act: room.act,
  });
  const docData = {
    roomCode: room.code,
    ownerId,
    isPublic: Boolean(isPublic),
    endingId: ending.id,
    endingTitle: ending.title,
    metrics: {
      product: Number(room.metrics.product || 50),
      survival: Number(room.metrics.survival || 50),
      team: Number(room.metrics.team || 50),
    },
    playerCount: room.players.size,
    discoverers: room.discoverers.slice(0, 50).map((d) => ({
      nickname: d.nickname,
      role: d.role,
      title: d.title,
      act: d.act,
    })),
    createdAt: new Date().toISOString(),
  };
  const ref = await adminDb.collection('sessions').add(docData);
  return { id: ref.id, ...docData };
}

function finalizeVote(room) {
  const v = room.votes[room.act];
  if (!v || !v.active) return;
  v.active = false;
  const countA = v.counts.A || 0;
  const countB = v.counts.B || 0;
  const winner = countA >= countB ? 'A' : 'B';
  v.winner = winner;

  const actDef = ACTS[room.act];
  const winOpt = actDef.vote.options.find((o) => o.id === winner);
  if (winOpt) {
    applyMetricsDelta(room, winOpt.delta);
    const winSpeaker = winner === 'A' ? (actDef.vote.leftSpeaker || '') : (actDef.vote.rightSpeaker || '');
    setStoryBeat(room, {
      badge: `第 ${room.act} 幕關鍵決策結果`,
      title: `選項 ${winner} 勝出（${countA} vs ${countB}）`,
      detail: winOpt.effectText || winOpt.label,
      speakerId: winSpeaker,
    });
    pushLog(room, `✅ 投票結算【${winner} 勝出】(${countA} vs ${countB})：${winOpt.effectText}`, 'act');
  }

  if (room.act < 3) {
    room.phase = 'act_complete';
    emitAutoSave(room, {
      branchKey: `act${room.act}_chose_${winner}`,
      badge: `🌿 分支路線 ${room.act}${winner}｜自動存檔`,
      title: `第 ${room.act} 幕抉擇：選項 ${winner} 勝出`,
      subtitle: winOpt?.effectText || winOpt?.label || '',
    });
  } else {
    room.phase = 'ended';
    const ending = evaluateEnding({
      metrics: room.metrics,
      votes: room.votes,
      easterEggs: room.discoverers,
      act: room.act,
    });
    emitAutoSave(room, {
      branchKey: `ending_${ending.id}_3${winner}`,
      badge: `🏁 結局達成｜${ending.badge}`,
      title: ending.title,
      subtitle: `第3幕選擇 ${winner} ➔ ${ending.subtitle}`,
    });
    pushLog(room, '🏁 三幕探索全數完成！已產出企業管理復盤指標與彩蛋表揚名單！', 'act');
    if (room.ownerUid && !room.savedSessionId) {
      saveSessionToFirestore(room, room.ownerUid, false)
        .then((saved) => {
          if (saved) room.savedSessionId = saved.id;
        })
        .catch(() => {});
    }
  }
  broadcastRoom(room, true);
}

function unlockActTransitionOrAdvance(room) {
  if (room.phase === 'act_complete' && room.act < 3) {
    resetRoomForAct(room, room.act + 1);
    broadcastRoom(room, true);
  }
}

function dropHeldItem(room, player, reasonText) {
  if (!player.holdingItem) return;
  const held = player.holdingItem;
  player.holdingItem = null;
  // 把該拾取節點重新打開
  const actDef = ACTS[room.act];
  const pickupNode = actDef.nodes.find((n) => n.type === 'pickup' && n.itemId === held);
  if (pickupNode) {
    room.solvedNodes.delete(pickupNode.id);
  }
  if (reasonText) pushLog(room, reasonText, 'warn');
}

function countActiveHumans(room) {
  const now = Date.now();
  let n = 0;
  for (const p of room.players.values()) {
    if (!p.isBot && p.connected && p.status !== 'sleeping' && p.frozenUntil <= now) {
      n++;
    }
  }
  return n;
}

function hasActiveRole(room, roleId) {
  const now = Date.now();
  for (const p of room.players.values()) {
    if ((p.connected || p.isBot) && p.status !== 'sleeping' && p.frozenUntil <= now && p.role === roleId) {
      return true;
    }
  }
  return false;
}

function findNextStepBFS(walkable, startC, startR, goalC, goalR, stopDist = 0) {
  if (Math.abs(startC - goalC) <= stopDist && Math.abs(startR - goalR) <= stopDist) {
    return null;
  }
  const startKey = `${startC},${startR}`;
  const visited = new Set([startKey]);
  const queue = [{ c: startC, r: startR, firstStep: null }];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = cur.c + dc;
      const nr = cur.r + dr;
      const key = `${nc},${nr}`;
      if (!walkable.has(key) || visited.has(key)) continue;
      visited.add(key);
      const step = cur.firstStep || { dc, dr };
      if (Math.abs(nc - goalC) <= stopDist && Math.abs(nr - goalR) <= stopDist) {
        return step;
      }
      queue.push({ c: nc, r: nr, firstStep: step });
    }
  }
  return null;
}

function performRelayDelivery(room, player, node) {
  if (!player.holdingItem || !node.requiresItems.includes(player.holdingItem)) return false;
  const delivered = player.holdingItem;
  player.holdingItem = null;
  room.deliveredItems.add(delivered);
  pushLog(room, `🧩 ${player.nickname} 交付了關鍵組件！(${room.deliveredItems.size}/${node.requiresItems.length})`, 'good');
  if (node.requiresItems.every((it) => room.deliveredItems.has(it))) {
    room.solvedNodes.add(node.id);
    if (node.unlocksGate) room.unlockedGates.add(node.unlocksGate);
    applyMetricsDelta(room, node.metricsDelta);
    if (!player.inventory) player.inventory = new Set(['turtleneck', 'idea_note']);
    player.inventory.add('apple2_manual');
    player.inventory.add('distortion_badge');
    room.teamInventory?.add('apple2_manual');
    room.teamInventory?.add('distortion_badge');
    setStoryBeat(room, {
      badge: '核心組裝完成・主線推進！',
      title: node.title || '關鍵原型機完成組裝',
      detail: node.successLog,
      actor: player.nickname,
      speakerId: node.speakerId || '',
    });
    emitAutoSave(room, {
      branchKey: `act${room.act}_relay_${node.id}`,
      badge: `ACT ${room.act} 路線突破｜自動存檔`,
      title: node.title || '核心組裝完成',
      subtitle: node.successLog,
    });
    pushLog(room, `🎉 ${node.successLog}`, 'act');
  } else {
    setStoryBeat(room, {
      badge: `關鍵組件交付（${room.deliveredItems.size}/${node.requiresItems.length}）`,
      title: `${player.nickname} 送達組件至【${node.title || '中央組裝檯'}】`,
      detail: '原型組件已就位，還差最後組件即可啟動下一階段！',
      actor: player.nickname,
      speakerId: node.speakerId || '',
    });
  }
  return true;
}

function handlePlayerInteract(room, player, ws) {
  const now = Date.now();
  if (player.frozenUntil > now) {
    sendJson(ws, { type: 'toast', tone: 'error', text: '你目前被主持人冷凍中，請稍候再互動。' });
    return;
  }
  player.lastActiveAt = now;
  player.lastInteractAt = now;
  if (player.status === 'sleeping') {
    player.status = 'active';
  }

  const actDef = ACTS[room.act];
  // 找玩家位置周圍距離 <= 1 的節點，並優先觸發距離最近者（同格優先，任務節點優先於純對話 NPC）
  const nearby = actDef.nodes
    .filter((n) => Math.abs(n.c - player.c) <= 1 && Math.abs(n.r - player.r) <= 1)
    .sort((a, b) => {
      const da = Math.abs(a.c - player.c) + Math.abs(a.r - player.r);
      const db = Math.abs(b.c - player.c) + Math.abs(b.r - player.r);
      if (da !== db) return da - db;
      return (a.type === 'npc' ? 1 : 0) - (b.type === 'npc' ? 1 : 0);
    });

  if (nearby.length === 0) {
    sendJson(ws, { type: 'toast', tone: 'info', text: '附近沒有可互動的物件或機關喔！' });
    return;
  }

  const soloOrMissingRole = countActiveHumans(room) <= 1;

  // 優先處理關鍵交互
  for (const node of nearby) {
    if (node.type === 'pickup') {
      if (room.solvedNodes.has(node.id) || room.deliveredItems.has(node.itemId)) {
        continue;
      }
      const roleMatch = !node.requiredRole || player.role === node.requiredRole;
      const canProxy = soloOrMissingRole || !hasActiveRole(room, node.requiredRole);
      if (!roleMatch && !canProxy) {
        const reqName = ROLES[node.requiredRole]?.name || node.requiredRole;
        sendJson(ws, {
          type: 'toast',
          tone: 'warn',
          text: `「${node.itemLabel}」需由【${reqName}】職能來拾取！快呼喚該職能的同學過來！`,
        });
        return;
      }
      if (player.holdingItem) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: '你手上已經拿著一個關鍵道具了，請先帶往中央組裝檯！' });
        return;
      }
      player.holdingItem = node.itemId;
      room.solvedNodes.add(node.id);
      if (!player.inventory) player.inventory = new Set(['turtleneck', 'idea_note']);
      player.inventory.add(node.itemId);
      room.teamInventory?.add(node.itemId);
      const proxyNote = roleMatch ? '' : '（單人／補位支援）';
      setStoryBeat(room, {
        badge: '關鍵零件入手！',
        title: `${player.nickname} 取得【${node.itemLabel}】`,
        detail: '正在將關鍵組件帶往中央組裝檯進行整合！',
        actor: player.nickname,
        speakerId: node.speakerId || '',
      });
      pushLog(room, `🔑 ${player.nickname} 拾取了【${node.itemLabel}】${proxyNote}！`, 'good');
      sendJson(ws, { type: 'toast', tone: 'good', text: `已取得「${node.itemLabel}」${proxyNote}！快帶往中央組裝檯！` });
      scheduleBroadcast(room);
      return;
    }

    if (node.type === 'relay') {
      if (room.solvedNodes.has(node.id)) {
        sendJson(ws, { type: 'toast', tone: 'info', text: '組裝檯已完成，前往下一區大門吧！' });
        return;
      }
      if (performRelayDelivery(room, player, node)) {
        sendJson(ws, { type: 'toast', tone: 'good', text: `已成功交付組件（${room.deliveredItems.size}/${node.requiresItems.length}）！` });
        scheduleBroadcast(room);
        return;
      } else {
        const missing = node.requiresItems.filter((it) => !room.deliveredItems.has(it));
        sendJson(ws, {
          type: 'toast',
          tone: 'warn',
          text: `${node.hint}（還缺 ${missing.length} 件）`,
        });
        return;
      }
    }

    if (node.type === 'trivia_chest') {
      if (room.solvedNodes.has(node.id)) {
        sendJson(ws, { type: 'toast', tone: 'info', text: '這個史料寶箱已經被解鎖囉！' });
        return;
      }
      if (player.triviaCooldownUntil > now) {
        const sec = Math.ceil((player.triviaCooldownUntil - now) / 1000);
        sendJson(ws, { type: 'toast', tone: 'warn', text: `答錯冷卻中，請等 ${sec} 秒後再挑戰！` });
        return;
      }
      const trivia = TRIVIA[node.triviaId];
      if (trivia) {
        player.activeTrivia = { nodeId: node.id, triviaId: trivia.id, expiresAt: now + 10_000 };
        sendJson(ws, {
          type: 'trivia_prompt',
          nodeId: node.id,
          title: node.title,
          trivia: {
            id: trivia.id,
            question: trivia.question,
            options: trivia.options,
            timeLimitSec: 10,
          },
        });
        return;
      }
    }

    if (node.type === 'easter_egg') {
      if (!player.eggsFound.has(node.id)) {
        player.eggsFound.add(node.id);
      }
      const eggReward = node.id === 'a1_egg_wayne' ? 'wayne_check' : node.id === 'a2_egg_cern' ? 'next_cube' : null;
      if (eggReward) {
        if (!player.inventory) player.inventory = new Set(['turtleneck', 'idea_note']);
        player.inventory.add(eggReward);
        room.teamInventory?.add(eggReward);
      }
      const ch = CHARACTERS[node.speakerId || ''] || null;
      if (!room.solvedNodes.has(node.id)) {
        room.solvedNodes.add(node.id);
        applyMetricsDelta(room, node.metricsDelta);
        room.discoverers.push({
          uid: player.uid,
          nickname: player.nickname,
          role: player.role,
          title: node.title,
          act: room.act,
          at: now,
        });
        setStoryBeat(room, {
          badge: '隱藏彩蛋發現！',
          title: node.title,
          detail: node.story || '解鎖賈伯斯創業史珍貴逸事與企管洞見！',
          actor: player.nickname,
          speakerId: node.speakerId || '',
        });
        pushLog(room, `🥚 ${player.nickname} 發現隱藏彩蛋【${node.title}】！`, 'egg');
      }
      sendJson(ws, {
        type: 'story_card',
        title: node.title,
        body: node.story,
        badge: '隱藏彩蛋發現！',
        speakerName: ch?.name || '',
        speakerRole: ch?.roleTitle || '',
        portraitUrl: ch?.portraitUrl || '',
      });
      scheduleBroadcast(room);
      return;
    }

    if (node.type === 'role_clue') {
      const ch = CHARACTERS[node.speakerId || ''] || null;
      if (node.role === player.role) {
        const firstTime = !player.achievements.has(node.achId);
        player.achievements.add(node.achId);
        if (!player.inventory) player.inventory = new Set(['turtleneck', 'idea_note']);
        player.inventory.add('role_badge_card');
        if (firstTime) {
          applyMetricsDelta(room, { product: 2, survival: 2, team: 2 });
          setStoryBeat(room, {
            badge: '職能專屬支線達成',
            title: node.title,
            detail: node.story || '解鎖團隊關鍵職能覺醒成就！',
            actor: player.nickname,
            speakerId: node.speakerId || '',
          });
          pushLog(room, `⭐ ${player.nickname} 完成專屬支線【${node.title}】！`, 'good');
        }
        sendJson(ws, {
          type: 'story_card',
          title: node.title,
          body: node.story,
          badge: '個人專屬成就解鎖！',
          speakerName: ch?.name || '',
          speakerRole: ch?.roleTitle || '',
          portraitUrl: ch?.portraitUrl || '',
        });
        scheduleBroadcast(room);
        return;
      } else {
        const roleName = ROLES[node.role]?.name || node.role;
        sendJson(ws, {
          type: 'story_card',
          title: node.title,
          body: `${node.story}\n\n（這是【${roleName}】的專屬成就線索，單人測試可於下方切換職能來收集！）`,
          badge: `${roleName} 專屬線索`,
          speakerName: ch?.name || '',
          speakerRole: ch?.roleTitle || '',
          portraitUrl: ch?.portraitUrl || '',
        });
        return;
      }
    }

    if (node.type === 'npc') {
      const ch = CHARACTERS[node.speakerId || ''] || null;
      const firstTalk = !room.solvedNodes.has(node.id);
      if (firstTalk) {
        room.solvedNodes.add(node.id);
        applyMetricsDelta(room, node.metricsDelta);
        pushLog(room, `💬 ${player.nickname} 與【${ch?.name || node.title}】對話，取得關鍵企管洞察！`, 'good');
      }
      setStoryBeat(room, {
        badge: firstTalk ? '人物互動・劇情觸發' : '人物對話回顧',
        title: ch?.name || node.title,
        detail: node.story || node.hint,
        actor: player.nickname,
        speakerId: node.speakerId || '',
      });
      sendJson(ws, {
        type: 'story_card',
        badge: ch?.roleTitle || '人物對話事件',
        title: node.title,
        body: node.story,
        speakerName: ch?.name || node.title,
        speakerRole: ch?.roleTitle || '',
        portraitUrl: ch?.portraitUrl || '',
      });
      scheduleBroadcast(room);
      return;
    }

    if (node.type === 'act_portal') {
      const effectiveLockMs = soloOrMissingRole ? Math.min(10_000, room.actLockSeconds * 1000) : room.actLockSeconds * 1000;
      const lockRem = room.actStartedAt + effectiveLockMs - now;
      if (lockRem > 0) {
        sendJson(ws, {
          type: 'toast',
          tone: 'warn',
          text: `階段時間鎖還有 ${Math.ceil(lockRem / 1000)} 秒才解開，先探索周圍寶箱與彩蛋吧！`,
        });
        return;
      }
      if (room.phase === 'playing') {
        startVoteForAct(room);
        broadcastRoom(room, true);
      } else {
        sendJson(ws, { type: 'toast', tone: 'info', text: '投票進行中或已完成！' });
      }
      return;
    }

    if (node.type === 'charge_circle') {
      sendJson(ws, { type: 'toast', tone: 'info', text: node.hint });
      return;
    }
  }
}

function handleTriviaAnswer(room, player, nodeId, optionIndex, ws) {
  const now = Date.now();
  const pending = player.activeTrivia;
  player.activeTrivia = null;
  player.lastActiveAt = now;
  player.lastInteractAt = now;

  if (!pending || pending.nodeId !== nodeId) {
    sendJson(ws, { type: 'toast', tone: 'warn', text: '題目已過期或已經作答過了。' });
    return;
  }
  const trivia = TRIVIA[pending.triviaId];
  const node = ACTS[room.act].nodes.find((n) => n.id === nodeId);
  if (!trivia || !node) return;

  if (now > pending.expiresAt) {
    player.triviaCooldownUntil = now + TRIVIA_COOLDOWN_MS;
    sendJson(ws, {
      type: 'trivia_result',
      correct: false,
      message: '超過 10 秒作答時間！冷卻 5 秒後可再試一次。',
      cooldownSec: 5,
    });
    return;
  }

  if (Number(optionIndex) === trivia.answerIndex) {
    if (!room.solvedNodes.has(node.id)) {
      room.solvedNodes.add(node.id);
      if (node.unlocksGate) room.unlockedGates.add(node.unlocksGate);
      applyMetricsDelta(room, node.metricsDelta);
      const triviaRewards = {
        q_apple3: 'apple3_report',
        q_lisa_price: 'lisa_price_tag',
        q_pixar: 'pixar_reel',
        q_fy1997: 'ms_contract',
        q_g4cube: 'g4_cube_lens',
        q_ipod: 'ipod_wheel',
        q_appstore: 'iphone_prototype',
      };
      const rewardItemId = triviaRewards[trivia.id];
      if (!player.inventory) player.inventory = new Set(['turtleneck', 'idea_note']);
      player.inventory.add('distortion_badge');
      room.teamInventory?.add('distortion_badge');
      if (rewardItemId) {
        player.inventory.add(rewardItemId);
        room.teamInventory?.add(rewardItemId);
      }
      room.discoverers.push({
        uid: player.uid,
        nickname: player.nickname,
        role: player.role,
        title: node.title,
        act: room.act,
        at: now,
      });
      const ch = CHARACTERS[node.speakerId || ''] || null;
      setStoryBeat(room, {
        badge: node.unlocksGate ? '解答關鍵謎題・解鎖大門！' : '快問快答突破！',
        title: node.title,
        detail: node.story || node.successLog || '團隊解開關鍵商業與產品里程碑！',
        actor: player.nickname,
        speakerId: node.speakerId || '',
      });
      pushLog(room, `💡 ${player.nickname} 答對快問快答，開啟【${node.title}】！`, 'good');
      if (node.unlocksGate) {
        pushLog(room, '🚪 通往下一個區域的大門已解鎖！', 'act');
        emitAutoSave(room, {
          branchKey: `act${room.act}_gate_${node.unlocksGate}`,
          badge: `ACT ${room.act} 關鍵大門開啟｜自動存檔`,
          title: `突破【${node.title}】`,
          subtitle: '已解鎖新區域大門，可前往決策核心區！',
        });
      }
      scheduleBroadcast(room);
    }
    const chRes = CHARACTERS[node.speakerId || ''] || null;
    sendJson(ws, {
      type: 'trivia_result',
      correct: true,
      message: trivia.explanation,
      cooldownSec: 0,
      speakerName: chRes?.name || '',
      portraitUrl: chRes?.portraitUrl || '',
    });
  } else {
    player.triviaCooldownUntil = now + TRIVIA_COOLDOWN_MS;
    sendJson(ws, {
      type: 'trivia_result',
      correct: false,
      message: '答錯囉！5 秒冷卻後可再次開啟寶箱重試。',
      cooldownSec: 5,
    });
  }
}

// 伺服器背景 Tick：集氣光圈(5秒)、45秒 Zzz 睡眠、30秒持有關鍵道具自動釋放、投票倒數
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    let changed = false;

    // 1. AFK 判定 & 道具釋放
    for (const p of room.players.values()) {
      if (!p.connected && !p.isBot) continue;
      if (p.holdingItem && now - p.lastActiveAt >= KEY_AFK_RELEASE_MS) {
        dropHeldItem(
          room,
          p,
          `⏳ ${p.nickname} 持有關鍵道具掛機超過 30 秒，系統已自動釋放回原地供其他同學領取！`
        );
        changed = true;
      }
      if (p.status === 'active' && now - p.lastActiveAt >= AFK_SLEEP_MS) {
        p.status = 'sleeping';
        changed = true;
      }
    }

    // 2. 集氣光圈運算
    if (room.phase === 'playing') {
      const actDef = ACTS[room.act];
      let activeTotal = 0;
      for (const p of room.players.values()) {
        if ((p.connected || p.isBot) && p.status !== 'sleeping' && p.frozenUntil <= now) {
          activeTotal++;
        }
      }
      for (const node of actDef.nodes) {
        if (node.type !== 'charge_circle' || room.solvedNodes.has(node.id)) continue;
        const holders = [];
        for (const p of room.players.values()) {
          if ((p.connected || p.isBot) && p.status !== 'sleeping' && p.frozenUntil <= now) {
            if (Math.abs(p.c - node.c) <= node.radius && Math.abs(p.r - node.r) <= node.radius) {
              holders.push(p.nickname);
            }
          }
        }
        const required = activeTotal >= 3 ? node.requiredCount : Math.max(1, activeTotal);
        const prev = room.chargeProgress[node.id] || { ms: 0, holders: [], required };
        let ms = prev.ms || 0;
        if (holders.length >= required && activeTotal > 0) {
          ms = Math.min(node.holdSeconds * 1000, ms + 250);
          if (ms >= node.holdSeconds * 1000) {
            room.solvedNodes.add(node.id);
            if (node.unlocksGate) room.unlockedGates.add(node.unlocksGate);
            applyMetricsDelta(room, node.metricsDelta);
            setStoryBeat(room, {
              badge: '多人集氣成功！',
              title: node.title || '全員信念共振達成',
              detail: node.successLog,
              actor: holders.slice(0, 3).join('、'),
              speakerId: node.speakerId || '',
            });
            emitAutoSave(room, {
              branchKey: `act${room.act}_charge_${node.id}`,
              badge: `ACT ${room.act} 共振開門｜自動存檔`,
              title: node.title || '全員信念共振解鎖新區',
              subtitle: node.successLog,
            });
            pushLog(room, `⚡ ${node.successLog}`, 'act');
            room.chargeProgress[node.id] = { ms: node.holdSeconds * 1000, holders, required, done: true };
            changed = true;
          } else {
            room.chargeProgress[node.id] = { ms, holders, required, done: false };
            changed = true;
          }
        } else if (ms > 0 || prev.holders?.length !== holders.length || prev.required !== required) {
          ms = Math.max(0, ms - 250);
          room.chargeProgress[node.id] = { ms, holders, required, done: false };
          changed = true;
        }
      }
    }

    // 3. 投票倒數結算
    const v = room.votes[room.act];
    if (v && v.active && now >= v.endsAt) {
      finalizeVote(room);
      changed = false; // finalizeVote 已 broadcast
    }

    // 4. 模擬隊友智慧協力 AI（主動拾取所屬職能道具、交付組裝檯、進集氣光圈站滿 5 秒）
    if (room.bots.size > 0 && room.phase === 'playing') {
      const walkable = getActWalkableSet(room.act, room.unlockedGates);
      const actDef = ACTS[room.act];
      const relayNode = actDef.nodes.find((n) => n.type === 'relay' && !room.solvedNodes.has(n.id));
      const chargeNode = actDef.nodes.find((n) => n.type === 'charge_circle' && !room.solvedNodes.has(n.id));
      const unsolvedPickups = actDef.nodes.filter(
        (n) => n.type === 'pickup' && !room.solvedNodes.has(n.id) && !room.deliveredItems.has(n.itemId)
      );

      const activeBots = [];
      for (const uid of room.bots) {
        const b = room.players.get(uid);
        if (b && b.status !== 'sleeping' && b.frozenUntil <= now) activeBots.push(b);
      }

      // 分配拾取任務給符合職能的機器人（每個未解道具指派 1 名）
      const botTarget = new Map();
      const busyUids = new Set();

      for (const b of activeBots) {
        if (b.holdingItem && relayNode) {
          botTarget.set(b.uid, { kind: 'deliver', node: relayNode });
          busyUids.add(b.uid);
        }
      }
      for (const pNode of unsolvedPickups) {
        const helper =
          activeBots.find((b) => !busyUids.has(b.uid) && b.role === pNode.requiredRole) ||
          activeBots.find((b) => !busyUids.has(b.uid));
        if (helper) {
          botTarget.set(helper.uid, { kind: 'pickup', node: pNode });
          busyUids.add(helper.uid);
        }
      }
      if (chargeNode) {
        // 指派最多 requiredCount 名空閒機器人前往集氣光圈並穩穩站著直到集氣完成
        let assignedCharge = 0;
        for (const b of activeBots) {
          if (busyUids.has(b.uid)) continue;
          if (assignedCharge >= chargeNode.requiredCount) break;
          botTarget.set(b.uid, { kind: 'charge', node: chargeNode });
          busyUids.add(b.uid);
          assignedCharge++;
        }
      }

      for (const bot of activeBots) {
        const task = botTarget.get(bot.uid);
        if (task) {
          if (Math.random() > 0.65) continue; // 保持自然移動節奏（約每秒 1.5 步）
          if (task.kind === 'pickup') {
            const n = task.node;
            if (Math.abs(bot.c - n.c) <= 1 && Math.abs(bot.r - n.r) <= 1) {
              if (!room.solvedNodes.has(n.id) && !bot.holdingItem) {
                bot.holdingItem = n.itemId;
                room.solvedNodes.add(n.id);
                bot.lastActiveAt = now;
                bot.lastInteractAt = now;
                setStoryBeat(room, {
                  badge: '隊友協力取得零件',
                  title: `${bot.nickname} 取得【${n.itemLabel}】`,
                  detail: '模擬隊友已攜帶核心組件前往組裝檯！',
                  actor: bot.nickname,
                });
                pushLog(room, `🤖 ${bot.nickname} 協助拾取了【${n.itemLabel}】，正前往組裝檯！`, 'good');
                changed = true;
              }
            } else {
              const step = findNextStepBFS(walkable, bot.c, bot.r, n.c, n.r, 1);
              if (step) {
                bot.c += step.dc;
                bot.r += step.dr;
                bot.lastActiveAt = now;
                bot.lastMoveAt = now;
                changed = true;
              }
            }
          } else if (task.kind === 'deliver') {
            const n = task.node;
            if (Math.abs(bot.c - n.c) <= 1 && Math.abs(bot.r - n.r) <= 1) {
              if (performRelayDelivery(room, bot, n)) {
                bot.lastActiveAt = now;
                bot.lastInteractAt = now;
                changed = true;
              }
            } else {
              const step = findNextStepBFS(walkable, bot.c, bot.r, n.c, n.r, 1);
              if (step) {
                bot.c += step.dc;
                bot.r += step.dr;
                bot.lastActiveAt = now;
                bot.lastMoveAt = now;
                changed = true;
              }
            }
          } else if (task.kind === 'charge') {
            const n = task.node;
            if (Math.abs(bot.c - n.c) <= n.radius && Math.abs(bot.r - n.r) <= n.radius) {
              // 已經站在光圈內，維持活躍並站好不動直到 5 秒集氣完成！
              bot.lastActiveAt = now;
            } else {
              const step = findNextStepBFS(walkable, bot.c, bot.r, n.c, n.r, n.radius);
              if (step) {
                bot.c += step.dc;
                bot.r += step.dr;
                bot.lastActiveAt = now;
                bot.lastMoveAt = now;
                changed = true;
              }
            }
          }
          continue;
        }

        // 其餘空閒機器人溫和漫遊
        if (Math.random() < 0.25) {
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          const chosen = dirs[Math.floor(Math.random() * dirs.length)];
          const nc = bot.c + chosen[0];
          const nr = bot.r + chosen[1];
          if (walkable.has(`${nc},${nr}`)) {
            bot.c = nc;
            bot.r = nr;
            bot.lastActiveAt = now;
            bot.lastMoveAt = now;
            changed = true;
          }
        }
      }
    }

    if (changed) {
      scheduleBroadcast(room);
    }
  }
}, 250);

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 65536) {
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

async function verifyRequestUser(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ') || !adminAuth) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    return await adminAuth.verifyIdToken(token);
  } catch {
    return null;
  }
}

// HTTP 靜態與 API 服務
const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    if (pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        ok: true,
        rooms: rooms.size,
        players: Array.from(rooms.values()).reduce((sum, r) => sum + r.players.size, 0),
      }));
      return;
    }

    if (pathname === '/firebase-applet-config.json') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(firebaseConfig || {}));
      return;
    }

    if (pathname === '/api/room/create' && req.method === 'POST') {
      const room = createRoom();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ code: room.code, hostKey: room.hostKey }));
      return;
    }

    if (pathname === '/api/sessions' && req.method === 'POST') {
      const decoded = await verifyRequestUser(req);
      if (!decoded) {
        res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: '請先登入 Google 帳號以保存紀錄' }));
        return;
      }
      const body = await readJsonBody(req);
      const code = String(body.roomCode || 'JOBS01').toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: '找不到該場次房間' }));
        return;
      }
      if (room.ownerUid && room.ownerUid !== decoded.uid) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: '無權保存其他主持人的場次紀錄' }));
        return;
      }
      room.ownerUid = room.ownerUid || decoded.uid;
      const saved = await saveSessionToFirestore(room, decoded.uid, Boolean(body.isPublic));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, session: saved }));
      return;
    }

    let relPath = pathname;
    if (relPath === '/') relPath = '/index.html';
    else if (relPath === '/play') relPath = '/play.html';

    const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
    const fullPath = path.join(PUBLIC_DIR, safePath);
    if (!fullPath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    const data = await fs.readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  } catch (err) {
    if (err.code === 'ENOENT') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    } else {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Server Error');
    }
  }
});

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    const now = Date.now();

    // 1. Host 連線或建立房間（支援 Firebase Auth ID Token 驗證綁定主持人）
    if (msg.type === 'host_connect') {
      const code = String(msg.roomCode || 'JOBS01').toUpperCase();
      let room = rooms.get(code);
      if (!room) {
        room = createRoom(code);
      }
      ws.roomCode = room.code;
      ws.isHost = true;

      if (msg.idToken && adminAuth) {
        try {
          const decoded = await adminAuth.verifyIdToken(String(msg.idToken));
          ws.authUid = decoded.uid;
          if (!room.ownerUid) {
            room.ownerUid = decoded.uid;
          }
          if (room.ownerUid === decoded.uid) {
            ws.isAuthenticatedHost = true;
          }
        } catch {
          // fallback below if not owner-locked
        }
      }
      if (!room.ownerUid && (!msg.hostKey || msg.hostKey === room.hostKey || room.code === 'JOBS01')) {
        ws.isAuthenticatedHost = true;
      }

      sendJson(ws, {
        type: 'host_ready',
        roomCode: room.code,
        hostKey: room.hostKey,
        ownerBound: Boolean(room.ownerUid),
        state: buildPublicRoomState(room),
        roster: ws.isAuthenticatedHost ? buildAdminRoster(room) : [],
        saveHistory: ws.isAuthenticatedHost ? (room.saveHistory || []) : [],
      });
      return;
    }

    // 2. 學生手機進房（學號 ＋ 4 字內短暱稱 ＋ deviceToken 防冒用）
    if (msg.type === 'player_join') {
      const code = String(msg.roomCode || 'JOBS01').toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        sendJson(ws, { type: 'join_error', reason: `找不到房間代碼「${code}」` });
        return;
      }
      const deviceToken = String(msg.deviceToken || '').trim().slice(0, 64);
      if (!deviceToken) {
        sendJson(ws, { type: 'join_error', reason: '裝置驗證碼遺失，請重新整理網頁' });
        return;
      }
      if (room.bannedDevices.has(deviceToken)) {
        sendJson(ws, { type: 'join_error', reason: '此裝置已被主持人封鎖，限制進入本場房間。' });
        return;
      }

      const idCheck = validateStudentId(msg.studentId);
      if (!idCheck.ok) {
        sendJson(ws, { type: 'join_error', reason: idCheck.reason });
        return;
      }
      const nickCheck = sanitizeNickname(msg.nickname);
      if (!nickCheck.ok) {
        sendJson(ws, { type: 'join_error', reason: nickCheck.reason });
        return;
      }

      const existingUid = room.studentIndex.get(idCheck.value);
      let player;
      if (existingUid && room.players.has(existingUid)) {
        const existing = room.players.get(existingUid);
        // 防冒用：同一個學號綁定原裝置 Device Token，禁止不同手機重複登入
        if (existing.deviceToken !== deviceToken) {
          sendJson(ws, {
            type: 'join_error',
            reason: '此學號已經在另一台裝置登入！若剛換手機或被冒用，請舉手請主持人從後台釋放。',
          });
          return;
        }
        player = existing;
        player.nickname = nickCheck.value;
        player.connected = true;
        player.status = 'active';
        player.lastActiveAt = now;
        if (!player.inventory) player.inventory = new Set(['turtleneck', 'idea_note']);
      } else {
        if (room.lockedJoin) {
          sendJson(ws, { type: 'join_error', reason: '主持人已鎖定房間，目前暫停新同學加入。' });
          return;
        }
        const uid = 'p_' + crypto.randomBytes(6).toString('hex');
        const spawn = assignSpawn(room, room.act);
        const role = assignRole(room, msg.preferredRole);
        player = {
          uid,
          studentId: idCheck.value,
          nickname: nickCheck.value,
          deviceToken,
          role,
          c: spawn.c,
          r: spawn.r,
          status: 'active',
          connected: true,
          holdingItem: null,
          moveTimestamps: [],
          lastActiveAt: now,
          lastMoveAt: now,
          lastInteractAt: 0,
          lastChatAt: 0,
          lastItemUseAt: 0,
          frozenUntil: 0,
          triviaCooldownUntil: 0,
          activeTrivia: null,
          achievements: new Set(),
          eggsFound: new Set(),
          inventory: new Set(['turtleneck', 'idea_note']),
          lastSticker: null,
          isBot: false,
        };
        room.players.set(uid, player);
        room.studentIndex.set(idCheck.value, uid);
        pushLog(room, `👋 ${player.nickname}（${ROLES[role].name}）加入了冒險！`, 'info');
      }

      ws.roomCode = room.code;
      ws.isHost = false;
      ws.uid = player.uid;

      sendJson(ws, {
        type: 'joined',
        uid: player.uid,
        role: player.role,
        nickname: player.nickname,
        roomCode: room.code,
        state: buildPublicRoomState(room),
      });
      scheduleBroadcast(room);
      return;
    }

    // 3. 玩家移動（每秒最多 2 次限速）
    if (msg.type === 'player_move' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;

      if (player.frozenUntil > now) {
        sendJson(ws, {
          type: 'toast',
          tone: 'error',
          text: `已被主持人冷凍（剩 ${Math.ceil((player.frozenUntil - now) / 1000)} 秒）`,
        });
        return;
      }

      // 移動頻率限制：每秒最多 2 次
      player.moveTimestamps = player.moveTimestamps.filter((t) => now - t < MOVE_WINDOW_MS);
      if (player.moveTimestamps.length >= MAX_MOVES_PER_WINDOW) {
        sendJson(ws, { type: 'rate_limited', text: '移動太快囉（每秒最多 2 步）' });
        return;
      }

      const dc = Math.max(-1, Math.min(1, Math.trunc(Number(msg.dc) || 0)));
      const dr = Math.max(-1, Math.min(1, Math.trunc(Number(msg.dr) || 0)));
      if (Math.abs(dc) + Math.abs(dr) !== 1) return;

      player.lastActiveAt = now;
      if (player.status === 'sleeping') {
        player.status = 'active';
      }

      const nc = player.c + dc;
      const nr = player.r + dr;
      const walkable = getActWalkableSet(room.act, room.unlockedGates);
      if (walkable.has(`${nc},${nr}`)) {
        player.moveTimestamps.push(now);
        player.c = nc;
        player.r = nr;
        player.lastMoveAt = now;
        scheduleBroadcast(room);
      } else {
        sendJson(ws, { type: 'bump_wall', c: nc, r: nr });
      }
      return;
    }

    // 4. 玩家互動 / 拾取 / 檢查寶箱 / 踩點觸發
    if (msg.type === 'player_interact' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      handlePlayerInteract(room, player, ws);
      return;
    }

    // 5. 玩家回答快問快答
    if (msg.type === 'trivia_answer' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      handleTriviaAnswer(room, player, msg.nodeId, msg.optionIndex, ws);
      return;
    }

    // 6. 玩家投票
    if (msg.type === 'player_vote' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      const v = room.votes[room.act];
      if (!v || !v.active) return;
      if (player.frozenUntil > now) {
        sendJson(ws, { type: 'toast', tone: 'error', text: '冷凍期間無法投票！' });
        return;
      }
      const opt = msg.option === 'A' ? 'A' : msg.option === 'B' ? 'B' : null;
      if (!opt) return;

      player.lastActiveAt = now;
      player.status = 'active';
      const prevOpt = v.voters.get(player.uid);
      if (prevOpt && prevOpt !== opt) {
        v.counts[prevOpt] = Math.max(0, (v.counts[prevOpt] || 0) - 1);
      }
      if (prevOpt !== opt) {
        v.voters.set(player.uid, opt);
        v.counts[opt] = (v.counts[opt] || 0) + 1;
      }
      sendJson(ws, { type: 'vote_ack', option: opt });
      checkVoteEarlyFinish(room);
      scheduleBroadcast(room);
      return;
    }

    // 6b. 單人試玩模式切換職能（全班多人時鎖定各自職能）
    if (msg.type === 'player_switch_role' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      if (countActiveHumans(room) > 1) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: '全班多人進行中，請與對應職能的同學協力合作！' });
        return;
      }
      const nextRole = String(msg.role || '');
      if (!ROLES[nextRole]) return;
      player.role = nextRole;
      player.lastActiveAt = now;
      sendJson(ws, { type: 'role_switched', role: nextRole });
      scheduleBroadcast(room);
      return;
    }

    // 6c. 學生發送聊天公評與表情貼（套用髒話過濾、防學號外洩、禁言鎖定與發話節流）
    if (msg.type === 'player_chat' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;

      if (player.frozenUntil > now) {
        sendJson(ws, { type: 'toast', tone: 'error', text: '被主持人冷凍期間暫停發言與發送貼圖。' });
        return;
      }
      if (room.chatMuted) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: '主持人目前已暫時關閉公頻發言！' });
        return;
      }
      if (now - (player.lastChatAt || 0) < 1600) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: '發言或貼表情貼太快囉，請稍候 2 秒！' });
        return;
      }

      const sticker = msg.stickerId ? STICKERS.find((s) => s.id === msg.stickerId) : null;
      const rawText = String(msg.text || '').replace(/\s+/g, ' ').trim();
      const cleanText = Array.from(rawText).slice(0, 40).join('');

      if (!cleanText && !sticker) return;
      if (cleanText && containsProfanity(cleanText)) {
        sendJson(ws, { type: 'toast', tone: 'error', text: '訊息包含不適當字詞，請保持友善討論！' });
        return;
      }
      if (
        cleanText &&
        ((player.studentId && cleanText.toUpperCase().includes(player.studentId)) ||
          /\b[A-Z]?\d{6,}\b/i.test(cleanText))
      ) {
        sendJson(ws, { type: 'toast', tone: 'error', text: '為保護隱私，請勿在公頻輸入學號或長串數字！' });
        return;
      }

      player.lastActiveAt = now;
      player.lastChatAt = now;
      if (player.status === 'sleeping') player.status = 'active';

      const displayText = cleanText || sticker.label;
      player.lastSticker = {
        emoji: sticker ? sticker.emoji : '💬',
        iconUrl: sticker ? sticker.iconUrl : '/assets/icons/ui_chat.png',
        label: displayText,
        isItemEffect: false,
        at: now,
      };
      room.chatMessages.unshift({
        id: crypto.randomBytes(4).toString('hex'),
        uid: player.uid,
        nickname: player.nickname,
        role: player.role,
        text: displayText,
        stickerEmoji: sticker ? sticker.emoji : '',
        stickerIconUrl: sticker ? sticker.iconUrl : '/assets/icons/ui_chat.png',
        isHost: false,
        isItemEffect: false,
        at: now,
      });
      if (room.chatMessages.length > 30) room.chatMessages.length = 30;
      scheduleBroadcast(room);
      return;
    }

    // 6d. 學生從 RPG 道具欄使用／展示道具
    if (msg.type === 'player_use_item' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;

      if (player.frozenUntil > now) {
        sendJson(ws, { type: 'toast', tone: 'error', text: '冷凍期間無法使用道具！' });
        return;
      }
      const itemId = String(msg.itemId || '');
      const item = ITEMS[itemId];
      const owned = player.inventory?.has(itemId) || room.teamInventory?.has(itemId);
      if (!item || !owned) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: '背包中還沒有這項道具喔！' });
        return;
      }
      if (now - (player.lastItemUseAt || 0) < 4000) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: '道具共鳴冷卻中，請等 4 秒後再使用！' });
        return;
      }

      player.lastActiveAt = now;
      player.lastInteractAt = now;
      player.lastItemUseAt = now;
      if (player.status === 'sleeping') player.status = 'active';

      player.lastSticker = {
        emoji: item.icon,
        iconUrl: item.iconUrl,
        label: `${item.name}｜${item.shout}`,
        isItemEffect: true,
        at: now,
      };
      room.chatMessages.unshift({
        id: crypto.randomBytes(4).toString('hex'),
        uid: player.uid,
        nickname: player.nickname,
        role: player.role,
        text: `展示【${item.name}】：${item.shout}`,
        stickerEmoji: item.icon,
        stickerIconUrl: item.iconUrl,
        isHost: false,
        isItemEffect: true,
        at: now,
      });
      if (room.chatMessages.length > 30) room.chatMessages.length = 30;
      sendJson(ws, { type: 'toast', tone: 'good', text: `✨ 已在主舞台展示【${item.name}】！` });
      scheduleBroadcast(room);
      return;
    }

    // 7. 主持人隱形控制面板指令（僅限已驗證 Host，不封 IP）
    if (msg.type === 'admin_action' && ws.isAuthenticatedHost && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      if (!room) return;
      const action = msg.action;

      if (action === 'start_game') {
        room.phase = 'playing';
        room.actStartedAt = now;
        setStoryBeat(room, {
          badge: 'ACT 1 開幕',
          title: '1976 年 Los Altos 車庫創業',
          detail: '全班化身初代 Apple 團隊，尋找啟動藍圖與第一筆天使資金！',
          speakerId: 'jobs_young',
        });
        emitAutoSave(room, {
          branchKey: 'act1_start',
          badge: 'ACT 1 起點｜自動存檔',
          title: '第 1 幕起點｜1976 Los Altos 車庫',
          subtitle: '車庫探索起點，尚未解開 Apple II 與研發室大門',
        });
        pushLog(room, '🎬 遊戲正式開始！歡迎來到 1976 年 Los Altos 車庫！', 'act');
        broadcastRoom(room, true);
        return;
      }

      if (action === 'toggle_lock_join') {
        room.lockedJoin = !room.lockedJoin;
        pushLog(room, room.lockedJoin ? '🔒 主持人已鎖定進房大門。' : '🔓 主持人已重新開放進房。', 'info');
        broadcastRoom(room, true);
        return;
      }

      if (action === 'kick' && msg.uid) {
        const p = room.players.get(msg.uid);
        if (p) {
          dropHeldItem(room, p);
          room.players.delete(p.uid);
          room.studentIndex.delete(p.studentId);
          room.bots.delete(p.uid);
          for (const client of wss.clients) {
            if (client.uid === p.uid) {
              sendJson(client, { type: 'kicked', reason: '你已被主持人移出房間。' });
              client.uid = null;
            }
          }
          pushLog(room, `🚫 主持人已移出 ${p.nickname}。`, 'warn');
          broadcastRoom(room, true);
        }
        return;
      }

      if (action === 'ban_device' && msg.uid) {
        const p = room.players.get(msg.uid);
        if (p) {
          dropHeldItem(room, p);
          room.bannedDevices.add(p.deviceToken);
          room.players.delete(p.uid);
          room.studentIndex.delete(p.studentId);
          room.bots.delete(p.uid);
          for (const client of wss.clients) {
            if (client.uid === p.uid) {
              sendJson(client, { type: 'kicked', reason: '此裝置已被主持人封鎖，無法重新加入。' });
              client.uid = null;
            }
          }
          pushLog(room, `⛔ 主持人已封鎖裝置並移出 ${p.nickname}（未封鎖教室 IP）。`, 'warn');
          broadcastRoom(room, true);
        }
        return;
      }

      if (action === 'freeze' && msg.uid) {
        const p = room.players.get(msg.uid);
        if (p) {
          p.frozenUntil = now + FREEZE_DURATION_MS;
          pushLog(room, `🧊 主持人將 ${p.nickname} 冷凍 30 秒。`, 'warn');
          broadcastRoom(room, true);
        }
        return;
      }

      if (action === 'force_rename' && msg.uid) {
        const p = room.players.get(msg.uid);
        const check = sanitizeNickname(msg.newNickname || '探險者');
        if (p && check.ok) {
          const old = p.nickname;
          p.nickname = check.value;
          for (const client of wss.clients) {
            if (client.uid === p.uid) {
              sendJson(client, { type: 'renamed', nickname: check.value });
            }
          }
          pushLog(room, `✏️ 主持人將「${old}」改名為「${check.value}」。`, 'info');
          broadcastRoom(room, true);
        }
        return;
      }

      if (action === 'reissue_key') {
        // 補發鑰匙／強制解開目前所有門鎖與階段時間鎖
        room.actLockSeconds = 0;
        const actDef = ACTS[room.act];
        for (const gid of Object.keys(actDef.walkableDef.gates)) {
          room.unlockedGates.add(gid);
        }
        for (const node of actDef.nodes) {
          if (node.type === 'relay' || node.type === 'charge_circle') {
            room.solvedNodes.add(node.id);
          }
        }
        pushLog(room, '🗝️ 主持人啟動緊急逃生鈕：已補發鑰匙並解開本幕所有通道與時間鎖！', 'act');
        broadcastRoom(room, true);
        return;
      }

      if (action === 'open_vote') {
        if (!startVoteForAct(room)) {
          if (room.votes[room.act]?.active) {
            finalizeVote(room);
          }
        } else {
          broadcastRoom(room, true);
        }
        return;
      }

      if (action === 'close_vote') {
        finalizeVote(room);
        return;
      }

      if (action === 'next_act') {
        if (room.votes[room.act]?.active) {
          finalizeVote(room);
        }
        if (room.act < 3) {
          resetRoomForAct(room, room.act + 1);
          broadcastRoom(room, true);
        } else {
          room.phase = 'ended';
          const ending = evaluateEnding({
            metrics: room.metrics,
            votes: room.votes,
            easterEggs: room.discoverers,
            act: room.act,
          });
          emitAutoSave(room, {
            branchKey: `ending_${ending.id}`,
            badge: `🏁 結局存檔｜${ending.badge}`,
            title: ending.title,
            subtitle: ending.subtitle,
          });
          broadcastRoom(room, true);
        }
        return;
      }

      if (action === 'spawn_bots') {
        const count = Math.max(1, Math.min(35, Number(msg.count) || 8));
        const sampleNames = [
          '小蘋果', '阿偉', '凱莉', '工程師', '美編', '財務君', '書法家', '果粉',
          '木頭人', '小麥', '可樂', '比特', '小傑', '安娜', '大熊', '阿哲',
          '奶綠', '湯圓', '豆花', '奶茶', '阿呆', '小魚', '橘子', '藍莓',
          '米奇', '波比', '小光', '雪莉', '阿豪', '米漿', '蘋果派', '老王',
          '皮克斯', '奈特', '庫克',
        ];
        for (let i = 0; i < count; i++) {
          const uid = 'bot_' + crypto.randomBytes(4).toString('hex');
          const role = ROLE_IDS[i % ROLE_IDS.length];
          const sp = assignSpawn(room, room.act);
          const nick = sampleNames[(room.bots.size + i) % sampleNames.length];
          const sid = `SIM${String(1000 + room.players.size)}`;
          const bot = {
            uid,
            studentId: sid,
            nickname: nick,
            deviceToken: 'bot_' + uid,
            role,
            c: sp.c,
            r: sp.r,
            status: 'active',
            connected: true,
            holdingItem: null,
            moveTimestamps: [],
            lastActiveAt: now,
            lastMoveAt: now,
            lastInteractAt: 0,
            frozenUntil: 0,
            triviaCooldownUntil: 0,
            activeTrivia: null,
            achievements: new Set(),
            eggsFound: new Set(),
            inventory: new Set(['turtleneck', 'idea_note']),
            lastSticker: null,
            isBot: true,
          };
          room.players.set(uid, bot);
          room.bots.add(uid);
        }
        pushLog(room, `🤖 已加入 ${count} 位模擬同學進行教室演練！`, 'info');
        broadcastRoom(room, true);
        return;
      }

      if (action === 'clear_bots') {
        for (const uid of room.bots) {
          room.players.delete(uid);
        }
        room.bots.clear();
        pushLog(room, '🧹 已清除所有模擬同學。', 'info');
        broadcastRoom(room, true);
        return;
      }

      if (action === 'manual_save') {
        const actDef = ACTS[room.act] || ACTS[1];
        const save = emitAutoSave(room, {
          auto: false,
          badge: `📌 手動存檔｜第 ${room.act} 幕`,
          title: msg.label ? String(msg.label).trim().slice(0, 42) : `${actDef.title}（手動紀錄點）`,
          subtitle: room.phase === 'voting' ? '投票進行中紀錄點' : room.phase === 'ended' ? '破關結局紀錄點' : '探索進度快照',
        });
        pushLog(room, `💾 主持人建立手動存檔：【${save.title}】。`, 'info');
        broadcastRoom(room, true);
        return;
      }

      if (action === 'load_save' && msg.snapshot) {
        if (restoreRoomFromSnapshot(room, msg.snapshot)) {
          broadcastRoom(room, true);
        }
        return;
      }

      if (action === 'delete_save' && msg.saveId) {
        room.saveHistory = (room.saveHistory || []).filter((s) => s.id !== msg.saveId);
        return;
      }

      if (action === 'clear_saves') {
        room.saveHistory = [];
        pushLog(room, '🗑 主持人已清除房間存檔紀錄。', 'info');
        broadcastRoom(room, true);
        return;
      }

      if (action === 'host_chat') {
        const cleanText = String(msg.text || '').replace(/\s+/g, ' ').trim();
        const textChars = Array.from(cleanText).slice(0, 60).join('');
        const sticker = msg.stickerId ? STICKERS.find((s) => s.id === msg.stickerId) : null;
        if (!textChars && !sticker) return;
        room.chatMessages.unshift({
          id: crypto.randomBytes(4).toString('hex'),
          uid: 'host',
          nickname: '主持人',
          role: 'strategy',
          text: textChars || sticker.label,
          stickerEmoji: sticker ? sticker.emoji : '🎤',
          stickerIconUrl: sticker ? sticker.iconUrl : '/assets/icons/ui_chat.png',
          isHost: true,
          isItemEffect: false,
          at: now,
        });
        if (room.chatMessages.length > 30) room.chatMessages.length = 30;
        broadcastRoom(room, true);
        return;
      }

      if (action === 'toggle_chat_mute') {
        room.chatMuted = !room.chatMuted;
        pushLog(room, room.chatMuted ? '🔇 主持人已暫時關閉學生公頻聊天。' : '💬 主持人已開放全班公頻聊天與貼圖！', 'info');
        broadcastRoom(room, true);
        return;
      }

      if (action === 'toggle_stage_chat') {
        room.showStageChat = !room.showStageChat;
        broadcastRoom(room, true);
        return;
      }

      if (action === 'clear_chat') {
        room.chatMessages = [];
        for (const p of room.players.values()) {
          p.lastSticker = null;
        }
        broadcastRoom(room, true);
        return;
      }

      if (action === 'reset_room') {
        const preservedSaves = room.saveHistory || [];
        const fresh = createRoom(room.code);
        fresh.saveHistory = preservedSaves;
        // 保留已連線的玩家並重置到第一幕
        for (const [uid, p] of room.players) {
          if (p.isBot) continue;
          const sp = assignSpawn(fresh, 1);
          p.c = sp.c;
          p.r = sp.r;
          p.holdingItem = null;
          p.frozenUntil = 0;
          p.achievements = new Set();
          p.eggsFound = new Set();
          p.inventory = new Set(['turtleneck', 'idea_note']);
          p.lastSticker = null;
          p.status = 'active';
          fresh.players.set(uid, p);
          fresh.studentIndex.set(p.studentId, uid);
        }
        pushLog(fresh, '🔄 主持人已重開新的一局！', 'act');
        broadcastRoom(fresh, true);
        return;
      }
    }
  });

  ws.on('close', () => {
    if (!ws.roomCode || !ws.uid) return;
    const room = rooms.get(ws.roomCode);
    const player = room?.players.get(ws.uid);
    if (player) {
      player.connected = false;
      player.status = 'sleeping';
      scheduleBroadcast(room);
    }
  });
});

// 心跳偵測清理殭屍連線
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 20_000);

server.listen(PORT, HOST, () => {
  console.log(`Jobs RPG Server listening on http://localhost:${PORT}`);
});
