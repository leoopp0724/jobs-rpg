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
  ROLE_WEIGHTS,
  CHARACTERS,
  SCENES,
  PLAYER_ACTIONS,
  CUTSCENES,
  BATTLES,
  ACTS,
  TRIVIA,
  ITEMS,
  STICKERS,
  GAME_MODES,
  LEVERAGE_TIERS,
  FAIL_FLAVORS,
  ERA_TRENDS,
  STOCK_MARKETS,
  CORPORATE_LAWS,
  AUTHORITIES,
  NPC_PUBLIC_CAST,
  NPC_QUICK_OPTIONS,
  TECH_MASTERY_CHALLENGES,
  evaluateDualImpactParadox,
  evaluateEnding,
  GROUP_CREDITS,
} from './public/js/game-data.js';
import {
  evaluateNpcTurn,
  NPC_HIDDEN_PROFILES,
} from './server/npc-ai.js';
import {
  sanitizeNickname,
  validateStudentId,
  maskStudentIdTail,
  containsProfanity,
} from './public/js/profanity.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const THREE_BUILD_DIR = path.join(__dirname, 'node_modules', 'three', 'build');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const APP_VERSION = '20261222-3d-v3';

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
const BATTLE_ROUND_MS = 12_000;

const rooms = new Map();

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function getActWalkableSet(actNum, unlockedGates, sealedZones = new Set()) {
  const act = ACTS[actNum];
  const merged = new Set(act.walkableDef.base);
  for (const gid of unlockedGates) {
    const gateCells = act.walkableDef.gates[gid];
    if (gateCells) {
      for (const cell of gateCells) merged.add(cell);
    }
  }
  if (sealedZones && sealedZones.size > 0 && Array.isArray(act.rooms)) {
    for (const rm of act.rooms) {
      if (!sealedZones.has(rm.id)) continue;
      const [c1, r1, c2, r2] = rm.rect;
      for (let c = c1; c <= c2; c++) {
        for (let r = r1; r <= r2; r++) {
          merged.delete(`${c},${r}`);
        }
      }
    }
  }
  return merged;
}

function getZoneLabelForPos(actNum, c, r) {
  const actDef = ACTS[actNum || 1];
  const rm = actDef?.rooms?.find((item) => {
    const [c1, r1, c2, r2] = item.rect;
    return c >= c1 && c <= c2 && r >= r1 && r <= r2;
  });
  return rm?.label || `ACT ${actNum || 1} 連通走廊`;
}

function ensurePlayerCorporateFields(p, forceDev = false) {
  if (!p) return p;
  if (forceDev || String(p.studentId || '').toUpperCase() === 'LEOOPP') {
    p.isDev = true;
  } else if (typeof p.isDev !== 'boolean') {
    p.isDev = false;
  }
  if (typeof p.yaw !== 'number') p.yaw = 0;
  if (typeof p.cash !== 'number') p.cash = 35;
  if (typeof p.leverageLevel !== 'number') p.leverageLevel = 0;
  if (typeof p.valuationMult !== 'number') {
    p.valuationMult = LEVERAGE_TIERS[Math.min(10, Math.max(0, p.leverageLevel))]?.mult || 1.0;
  }
  if (typeof p.techMoat !== 'number') p.techMoat = p.role === 'hardware' ? 2 : 1;
  if (typeof p.boardEquity !== 'number') p.boardEquity = p.role === 'ops' ? 12 : 8;
  if (p.authority === undefined) p.authority = null;
  if (!p.portfolio || typeof p.portfolio !== 'object') {
    p.portfolio = { AAPL: 0, NEXT_PIXAR: 0, WINTEL_HEDGE: 0 };
  }
  if (typeof p.auditRisk !== 'number') p.auditRisk = 0;
  if (typeof p.recentInsiderTipAt !== 'number') p.recentInsiderTipAt = 0;
  if (typeof p.tradeFreezeUntil !== 'number') p.tradeFreezeUntil = 0;
  if (!p.npcChats || typeof p.npcChats !== 'object') p.npcChats = {};
  if (typeof p.lastNpcAt !== 'number') p.lastNpcAt = 0;
  if (typeof p.battleDamageScore !== 'number') p.battleDamageScore = 0;
  if (typeof p.trainStreakBonus !== 'number') p.trainStreakBonus = 0;
  if (typeof p.didCoop !== 'boolean') p.didCoop = false;
  if (!(p.learnedSkills instanceof Set)) p.learnedSkills = new Set(Array.isArray(p.learnedSkills) ? p.learnedSkills : []);
  if (!(p.completedDrills instanceof Set)) p.completedDrills = new Set(Array.isArray(p.completedDrills) ? p.completedDrills : []);
  if (typeof p.lastDrillAt !== 'number') p.lastDrillAt = 0;
  return p;
}

function recordAttendanceEvent(room, player, action = 'touch') {
  if (!room || !player || player.isBot || !player.studentId) return;
  if (!(room.attendanceLog instanceof Map)) room.attendanceLog = new Map();
  const now = Date.now();
  const existing = room.attendanceLog.get(player.studentId) || {
    studentId: player.studentId,
    nickname: player.nickname,
    role: player.role,
    firstJoinedAt: now,
    lastSeenAt: now,
    actionsCount: 0,
    qaCorrect: 0,
    skillsLearned: 0,
    battleMoves: 0,
    isDev: Boolean(player.isDev),
    connected: Boolean(player.connected),
  };
  existing.nickname = player.nickname;
  existing.role = player.role;
  existing.lastSeenAt = now;
  existing.connected = Boolean(player.connected);
  existing.skillsLearned = player.learnedSkills instanceof Set ? player.learnedSkills.size : existing.skillsLearned;
  if (action !== 'sync') existing.actionsCount += 1;
  if (action === 'qa') existing.qaCorrect += 1;
  if (action === 'battle') existing.battleMoves += 1;
  room.attendanceLog.set(player.studentId, existing);
}

function ensureRoomCorporateState(room) {
  if (!room) return room;
  const now = Date.now();
  if (!room.gameMode || !GAME_MODES[room.gameMode]) room.gameMode = '15min';
  if (room.gameStartedAt === undefined) room.gameStartedAt = null;
  if (typeof room.immunityActive !== 'boolean') room.immunityActive = false;
  if (typeof room.miracleTriggered !== 'boolean') room.miracleTriggered = false;
  if (!room.dualImpact || typeof room.dualImpact !== 'object') {
    room.dualImpact = { posImpact: 22, negCost: 10, lastAlert: '' };
  }
  if (!Array.isArray(room.newsTicker)) {
    room.newsTicker = [
      { id: 'init', text: '📰 【矽谷快訊】1976 洛斯阿托斯車庫集結中，各職能股東已準備入場！', at: now },
    ];
  }
  if (!room.stocks || typeof room.stocks !== 'object') {
    room.stocks = {
      AAPL: { price: STOCK_MARKETS.AAPL.basePrice, deltaPct: 0, history: [STOCK_MARKETS.AAPL.basePrice] },
      NEXT_PIXAR: { price: STOCK_MARKETS.NEXT_PIXAR.basePrice, deltaPct: 0, history: [STOCK_MARKETS.NEXT_PIXAR.basePrice] },
      WINTEL_HEDGE: { price: STOCK_MARKETS.WINTEL_HEDGE.basePrice, deltaPct: 0, history: [STOCK_MARKETS.WINTEL_HEDGE.basePrice] },
    };
  }
  if (!Array.isArray(room.directMessages)) room.directMessages = [];
  if (!Array.isArray(room.locationPins)) room.locationPins = [];
  if (!Array.isArray(room.coopDeals)) room.coopDeals = [];
  if (!Array.isArray(room.legalNotices)) room.legalNotices = [];
  if (!(room.npcMemories instanceof Map)) room.npcMemories = new Map();
  if (!Array.isArray(room.npcSecretTimeline)) room.npcSecretTimeline = [];
  if (!(room.attendanceLog instanceof Map)) room.attendanceLog = new Map();
  if (!room.aiQuota || typeof room.aiQuota !== 'object') {
    room.aiQuota = { windowStartedAt: now, usedInWindow: 0, totalUsed: 0 };
  }
  if (!room.authorityOwners || typeof room.authorityOwners !== 'object') room.authorityOwners = {};
  if (!room.battleModifiers || typeof room.battleModifiers !== 'object') {
    room.battleModifiers = { shieldDelta: 0, hpDelta: 0, bonusDmgPct: 0, notes: [] };
  }
  if (!room.director || typeof room.director !== 'object') {
    room.director = { lastProgressAt: now, nudgeCount: 0, estimatedVideoSec: 18 };
  }
  for (const p of room.players.values()) {
    ensurePlayerCorporateFields(p);
  }
  return room;
}

function pushNewsTicker(room, text) {
  ensureRoomCorporateState(room);
  room.newsTicker.unshift({
    id: crypto.randomBytes(3).toString('hex'),
    text: String(text || '').slice(0, 140),
    at: Date.now(),
  });
  if (room.newsTicker.length > 10) room.newsTicker.length = 10;
}

function bumpDirectorActivity(room, clipSec = 14) {
  ensureRoomCorporateState(room);
  room.director.lastProgressAt = Date.now();
  const modeCfg = GAME_MODES[room.gameMode] || GAME_MODES['15min'];
  const cap = modeCfg.videoTargetSec || 390;
  room.director.estimatedVideoSec = Math.min(cap + 25, (room.director.estimatedVideoSec || 18) + clipSec);
}

function updateStockPrices(room) {
  ensureRoomCorporateState(room);
  const { product, survival, team } = room.metrics;
  const dual = room.dualImpact;
  const miracleBoost = room.miracleTriggered ? 18 : 0;
  const storyProgressBoost = Math.min(12, (room.solvedNodes?.size || 0) * 1.2 + (room.act - 1) * 3);

  const targets = {
    AAPL: Math.max(6, Math.round(10 + product * 0.22 + (dual.posImpact - dual.negCost) * 0.14 + storyProgressBoost * 0.5 + miracleBoost)),
    NEXT_PIXAR: Math.max(5, Math.round(8 + (team * 0.14) + (room.act >= 2 ? 9 : 2) + (room.solvedNodes?.has('a2_charge_next') ? 6 : 0) + (dual.negCost > 40 ? 5 : 0))),
    WINTEL_HEDGE: Math.max(5, Math.round(18 - (survival - 50) * 0.22 + (dual.negCost * 0.15) - miracleBoost * 0.5)),
  };

  for (const k of Object.keys(targets)) {
    const cur = room.stocks[k];
    const nextP = targets[k];
    const prevP = cur.price || nextP;
    cur.deltaPct = prevP > 0 ? Math.round(((nextP - prevP) / prevP) * 100) : 0;
    cur.price = nextP;
    cur.history.push(nextP);
    if (cur.history.length > 16) cur.history.shift();
  }
}

function applyDualImpact(room, posDelta = 0, negDelta = 0, contextLabel = '') {
  ensureRoomCorporateState(room);
  const d = room.dualImpact;
  d.posImpact = Math.max(0, Math.min(140, Math.round(d.posImpact + posDelta)));
  d.negCost = Math.max(0, Math.min(140, Math.round(d.negCost + negDelta)));
  const evalResult = evaluateDualImpactParadox(d.posImpact, d.negCost);

  if (evalResult.extraNegPenalty > 0 && d.negCost < 55) {
    d.negCost += evalResult.extraNegPenalty;
    pushNewsTicker(room, '⚠️ 【悖論警示】極致完美主義過載，誘發供應鏈定價與團隊磨損反噬！');
  }
  if (evalResult.growthBonus > 0 && !room._negGrowthGranted) {
    room._negGrowthGranted = true;
    for (const p of room.players.values()) p.techMoat = (p.techMoat || 1) + 1;
    pushNewsTicker(room, '🔥 【負極淬鍊】企業在挫敗中練就停損抗體，全員技術壁壘 +1！');
  }
  d.lastAlert = evalResult.alerts[0] || evalResult.label;
  if (contextLabel) {
    pushLog(room, `⚖️ 雙極商業變動（${contextLabel}）：正面 ${d.posImpact} ／ 負面 ${d.negCost} → ${evalResult.label}`, 'info');
  }
  updateStockPrices(room);
  return evalResult;
}

function triggerFiveMinImmunity(room, manual = false) {
  ensureRoomCorporateState(room);
  if (room.immunityActive) return false;
  room.immunityActive = true;
  bumpDirectorActivity(room, 18);
  setStoryBeat(room, {
    badge: manual ? '主持人切換轉折｜畫大餅免疫' : '5:00 時代轉折｜菁英畫大餅免疫啟動！',
    title: '華爾街與董事會不再吃口號這一套！',
    detail: '即日起純靠喊口號與高風險炫耀全數跳「IMMUNE」！請拿出【技術壁壘 Lv.3+】、【4x 估值槓桿】、停損治理或【唯一權能】破局！',
    actor: '時代趨勢導演',
    speakerId: 'board',
  });
  pushNewsTicker(room, '🚨 【5 分鐘轉折】董事會開啟「畫大餅抗體」：沒有真壁壘與現金流的承諾全部免疫無效！');
  pushLog(room, '🛡️ 第 5 分鐘商業免疫機制啟動：純吹噓承諾全面無效，請改用真實商業實力與團隊協作！', 'warn');
  updateStockPrices(room);
  return true;
}

function triggerPreFiveMiracle(room, player) {
  ensureRoomCorporateState(room);
  if (room.miracleTriggered) return;
  room.miracleTriggered = true;
  room.immunityActive = false;
  bumpDirectorActivity(room, 22);
  applyDualImpact(room, 48, -10, '5分鐘前層數疊加奇蹟');
  applyMetricsDelta(room, { product: 22, survival: 20, team: 8 });
  setStoryBeat(room, {
    badge: '隱藏傳奇突破｜5 分鐘前創業者奇蹟！',
    title: `${player.nickname} 達成《+8 矽谷神話槓桿》改寫時代規則！`,
    detail: '在傳統勢力還來不及祭出「5 分鐘免疫條款」前，已靠層層疊加的壁壘與市場突破鎖死全通路供給！',
    actor: player.nickname,
    speakerId: 'jobs_keynote',
  });
  pushNewsTicker(room, `🌟 【世紀頭條】${player.nickname} 在 5 分鐘前突破高階商業槓桿，改寫蘋果市場基準線！`);
  pushLog(room, `🌟 奇蹟觸發！${player.nickname} 在 5 分鐘前疊加突破高階商業奇蹟！`, 'act');
}

function grantAuthority(room, player, authId, sourceText) {
  ensureRoomCorporateState(room);
  const def = AUTHORITIES[authId];
  if (!def || !player) return false;
  const activeOwners = Object.keys(room.authorityOwners).length;
  // 隱藏彩蛋型權能：全場僅極少數（至多 3 名洞察者）可意外觸發，並非人人都有！
  if (activeOwners >= 3 && !player.isDev && !room.authorityOwners[authId] && !player.authority) {
    return false;
  }
  if (player.authority && player.authority !== authId) {
    if (room.authorityOwners[player.authority] === player.uid) {
      delete room.authorityOwners[player.authority];
    }
  }
  const prevOwnerUid = room.authorityOwners[authId];
  if (prevOwnerUid && prevOwnerUid !== player.uid && room.players.has(prevOwnerUid)) {
    const prev = room.players.get(prevOwnerUid);
    if (prev.authority === authId) prev.authority = null;
  }
  player.authority = authId;
  room.authorityOwners[authId] = player.uid;
  bumpDirectorActivity(room, 14);
  setStoryBeat(room, {
    badge: '隱藏彩蛋覺醒｜極少數洞見者專屬權能！',
    title: `${player.nickname} 意外觸發了隱藏權能【${def.name}】！`,
    detail: `${sourceText}（全班僅極少數真正讀懂賽局的人能觸發此彩蛋！）`,
    actor: player.nickname,
    speakerId: '',
  });
  pushNewsTicker(room, `⚡ 【隱藏彩蛋】${player.nickname} 因看穿底層商業邏輯，覺醒全場稀缺權能【${def.name}】！`);
  pushLog(room, `👑 彩蛋覺醒！${player.nickname} 獲得極少數人專屬權能【${def.name}】（${sourceText}）`, 'act');
  return true;
}

function executeNpcCorporateAction(room, npcId, player, chosenAction) {
  ensureRoomCorporateState(room);
  const bm = room.battleModifiers;
  const addBattleNote = (txt) => {
    if (bm.notes.length < 6 && !bm.notes.includes(txt)) bm.notes.push(txt);
  };
  const npcName = NPC_PUBLIC_CAST[npcId]?.name || npcId;
  const now = Date.now();
  let publicEffect = '';

  switch (chosenAction) {
    case 'open_hardware_door': {
      const actDef = ACTS[room.act];
      const nextGateNode = actDef?.nodes?.find((n) => n.unlocksGate && !room.unlockedGates.has(n.unlocksGate));
      bm.bonusDmgPct = Math.min(45, (bm.bonusDmgPct || 0) + 8);
      applyMetricsDelta(room, { product: 3 });
      if (nextGateNode) {
        room.unlockedGates.add(nextGateNode.unlocksGate);
        addBattleNote(`${npcName} 已提前開啟【${nextGateNode.title}】支援全班說服火力`);
        publicEffect = `${npcName} 默默替團隊打開了【${nextGateNode.title}】閘門（談判火力 +8%）！`;
      } else {
        player.techMoat = (player.techMoat || 1) + 1;
        addBattleNote(`${npcName} 的硬體筆記補強了談判技術論證`);
        publicEffect = `${npcName} 分享了車庫焊接筆記（技術壁壘 +1、談判火力 +8%）`;
      }
      break;
    }
    case 'boost_tech_moat':
    case 'share_circuit_blueprint': {
      player.techMoat = (player.techMoat || 1) + 1;
      applyMetricsDelta(room, { product: 2 });
      applyDualImpact(room, 8, 0);
      bm.bonusDmgPct = Math.min(45, (bm.bonusDmgPct || 0) + 6);
      addBattleNote(`${npcName} 交付技術檢核圖譜（下場說服增傷）`);
      publicEffect = `${npcName} 交付底層技術檢核資料（技術壁壘 +1、談判增傷 +6%）`;
      break;
    }
    case 'quiet_strike': {
      applyMetricsDelta(room, { team: -5, survival: -3 });
      applyDualImpact(room, 0, 10);
      bm.hpDelta = Math.min(120, (bm.hpDelta || 0) + 35);
      addBattleNote(`⚠️ ${npcName} 消極怠工導致下場談判阻力升高（Boss +35 HP）`);
      pushNewsTicker(room, `⚠️ 【內部風聲】工程骨幹 ${npcName} 對強硬施壓不滿，暫停調校協作（談判難度上升）`);
      publicEffect = `${npcName} 沉默離席，研發進度放緩且下場談判阻力增加！`;
      break;
    }
    case 'approve_marketing_cash': {
      player.cash += 12;
      applyMetricsDelta(room, { survival: 4 });
      bm.bonusDmgPct = Math.min(45, (bm.bonusDmgPct || 0) + 8);
      addBattleNote(`${npcName} 核批通路資金（提升商場底氣 +8%）`);
      publicEffect = `${npcName} 核准了一筆 $12M 通路合作款入帳（商業存活 +4）`;
      break;
    }
    case 'freeze_rd_budget': {
      player.cash = Math.max(0, player.cash - 10);
      applyDualImpact(room, 0, 12);
      bm.shieldDelta = Math.min(2, (bm.shieldDelta || 0) + 1);
      addBattleNote(`🧊 ${npcName} 凍結預算導致董事防線加厚（Boss 護盾 +1）`);
      pushNewsTicker(room, `🧊 【董事會公文】${npcName} 凍結研發款項（-$10M）並提高談判護盾！`);
      publicEffect = `${npcName} 轉身發出預算凍結公文（資金 -$10M，下場對手護盾 +1）`;
      break;
    }
    case 'secret_board_lobby': {
      applyMetricsDelta(room, { team: -4 });
      player.recentInsiderTipAt = now;
      bm.hpDelta = Math.min(120, (bm.hpDelta || 0) + 25);
      addBattleNote(`🕵️ 董事會私下風聲四起（談判目標血量 +25）`);
      publicEffect = `${npcName} 看似安撫了你，但會議室氣氛微妙降溫`;
      break;
    }
    case 'backstab_memo': {
      player.boardEquity = Math.max(2, player.boardEquity - 4);
      applyDualImpact(room, 0, 14);
      bm.shieldDelta = Math.min(2, (bm.shieldDelta || 0) + 1);
      addBattleNote(`🗡️ ${npcName} 密函影響董事團結（Boss 護盾 +1）`);
      pushNewsTicker(room, `🗡️ 【董事備忘錄外流】質疑失控的內部信讓部分股東倒戈（股權 -4%、對手護盾 +1）！`);
      publicEffect = `會議剛結束，一份匿名備忘錄就在董事群傳開（你的股權 -4%）`;
      break;
    }
    case 'inject_angel_cash': {
      player.cash += 15;
      applyMetricsDelta(room, { survival: 3 });
      applyDualImpact(room, 10, 0);
      publicEffect = `${npcName} 簽署過橋融資，注入 $15M 營運資金（商業存活 +3）`;
      break;
    }
    case 'trigger_sec_audit': {
      player.auditRisk += 2;
      player.tradeFreezeUntil = now + 35_000;
      player.cash = Math.max(0, player.cash - 10);
      applyMetricsDelta(room, { team: -3 });
      pushNewsTicker(room, `⚖️ 【合規稽核快報】監管部門抽查異常交易，${player.nickname} 遭停權交易 35 秒！`);
      publicEffect = `${npcName} 當場啟動合規稽核：交易鎖定 35 秒且罰款 $10M！`;
      break;
    }
    case 'demand_equity_cut': {
      player.boardEquity = Math.max(2, player.boardEquity - 3);
      publicEffect = `${npcName} 要求重估保護條款（你的股權話語權 -3%）`;
      break;
    }
    case 'withhold_funding': {
      applyDualImpact(room, 0, 6);
      bm.hpDelta = Math.min(120, (bm.hpDelta || 0) + 20);
      publicEffect = `${npcName} 決定暫緩增資審核（下場談判阻力 +20）`;
      break;
    }
    case 'offer_poison_deal': {
      player.cash += 14;
      player.recentInsiderTipAt = now;
      applyDualImpact(room, 6, 10);
      bm.shieldDelta = Math.min(2, (bm.shieldDelta || 0) + 1);
      addBattleNote(`📜 簽下疑似綁定條件的微軟協議（對手談判護盾 +1）`);
      publicEffect = `${npcName} 端出急用 $14M 和解金條件（附帶隱藏標準綁定風險）`;
      break;
    }
    case 'grant_office_lifeline': {
      applyMetricsDelta(room, { survival: 8 });
      applyDualImpact(room, 12, 2);
      bm.shieldDelta = Math.max(-1, (bm.shieldDelta || 0) - 1);
      addBattleNote(`🤝 ${npcName} 對軟體相容釋出善意（下場談判破防 -1 盾）`);
      publicEffect = `${npcName} 同意維持關鍵軟體授權相容性（商業存活 +8、對手護盾 -1）`;
      break;
    }
    case 'market_pressure': {
      applyDualImpact(room, 0, 8);
      bm.hpDelta = Math.min(120, (bm.hpDelta || 0) + 25);
      publicEffect = `${npcName} 同步宣布降價授權策略，對你方形成市場壓力（負面 +8）`;
      break;
    }
    case 'unlock_design_vault':
    case 'boost_product_polish': {
      applyMetricsDelta(room, { product: 6 });
      applyDualImpact(room, 12, 0);
      bm.bonusDmgPct = Math.min(45, (bm.bonusDmgPct || 0) + 10);
      addBattleNote(`✨ ${npcName} 開放設計工藝庫（團隊談判說服 +10%）`);
      publicEffect = `${npcName} 開放關鍵工業工藝參數（產品極致 +6、談判火力 +10%）`;
      break;
    }
    case 'perfection_overreach': {
      applyMetricsDelta(room, { product: 4, survival: -4 });
      applyDualImpact(room, 14, 12);
      publicEffect = `${npcName} 堅持超高難度無接縫工藝，質感飆升但良率成本急增`;
      break;
    }
    default:
      publicEffect = '';
  }

  updateStockPrices(room);
  return publicEffect;
}

function sealRoomAndEvacuate(room, sealInfo) {
  if (!sealInfo || !sealInfo.id) return;
  if (!room.sealedZones) room.sealedZones = new Set();
  if (room.sealedZones.has(sealInfo.id)) return;
  room.sealedZones.add(sealInfo.id);
  const walkable = getActWalkableSet(room.act, room.unlockedGates, room.sealedZones);
  const act = ACTS[room.act];
  const sealedRm = (act.rooms || []).find((rm) => rm.id === sealInfo.id);
  if (!sealedRm) return;
  const [c1, r1, c2, r2] = sealedRm.rect;

  // 若有玩家或機器人仍留在被封鎖的舊空間或分支空間，安全推送到下一個開放區域入口
  let fallback = { c: c2 + 3, r: Math.floor((r1 + r2) / 2) };
  if (!walkable.has(`${fallback.c},${fallback.r}`)) {
    const firstSafe = Array.from(walkable)[0];
    if (firstSafe) {
      const [fc, fr] = firstSafe.split(',').map(Number);
      fallback = { c: fc, r: fr };
    }
  }
  for (const p of room.players.values()) {
    if (!walkable.has(`${p.c},${p.r}`)) {
      p.c = fallback.c;
      p.r = fallback.r;
    }
  }
  pushLog(room, `🔒 ${sealInfo.label || sealedRm.label + ' 已封鎖，無法再進入！'}`, 'warn');
}

function createRoom(requestedCode) {
  const code = (requestedCode || makeRoomCode()).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || makeRoomCode();
  const hostKey = crypto.randomBytes(12).toString('hex');
  const now = Date.now();
  const room = {
    code,
    hostKey,
    createdAt: now,
    phase: 'lobby', // lobby | cutscene | playing | battle | voting | act_complete | ended
    lockedJoin: false,
    act: 1,
    actStartedAt: now,
    actLockSeconds: ACTS[1].minLockSeconds,
    unlockedGates: new Set(),
    sealedZones: new Set(),
    solvedNodes: new Set(),
    deliveredItems: new Set(), // e.g. ['woz_board', 'byteshop_order']
    teamInventory: new Set(['turtleneck', 'idea_note']),
    chargeProgress: {}, // nodeId -> { ms, holders: [] }
    metrics: { product: 50, survival: 50, team: 50 },
    votes: {}, // actNum -> { active, startedAt, endsAt, counts: {A,B}, voters: Map<uid,opt>, winner }
    activeCutscene: null,
    activeBattle: null,
    discoverers: [], // [{ uid, nickname, role, title, act, at }]
    saveHistory: [], // RPG 自動/手動分支存檔紀錄
    chatMessages: [], // [{ id, uid, nickname, role, text, stickerEmoji, isHost, isItemEffect, at }]
    chatMuted: false,
    showStageChat: true,
    storyBeat: null, // { id, badge, title, detail, actor, at }
    logs: [
      { id: 'init', text: '展示廳已開啟！請用手機掃描 QR Code 輸入學號與 4 字內短暱稱進房（依蘋果史實比例隨機配發職務）。', tone: 'info', at: now },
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
    sealedZones: Array.from(room.sealedZones || []),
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
  room.sealedZones = new Set(Array.isArray(snap.sealedZones) ? snap.sealedZones : []);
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
  room.activeCutscene = null;
  room.activeBattle = null;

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

  const walkable = getActWalkableSet(room.act, room.unlockedGates, room.sealedZones);
  const metaList = Array.isArray(snap.playersMeta) ? snap.playersMeta : [];
  const byUid = new Map(metaList.map((m) => [m.uid, m]));
  const bySid = new Map(metaList.map((m) => [m.studentId, m]));

  for (const p of room.players.values()) {
    p.activeTrivia = null;
    p.lastActiveAt = now;
    p.lastInteractAt = now;
    p.frozenUntil = 0;
    p.battleUsedItems = new Set();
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

// 依賈伯斯時期組織真實人數比例（40% 硬體 / 25% 設計 / 20% 商策 / 15% 營運治理）隨機配發職能
function assignWeightedRole(room, explicitOverride = null) {
  if (explicitOverride && ROLES[explicitOverride]) return explicitOverride;
  const counts = Object.fromEntries(ROLE_IDS.map((id) => [id, 0]));
  let total = 0;
  for (const p of room.players.values()) {
    if (!p.isBot && counts[p.role] !== undefined) {
      counts[p.role]++;
      total++;
    }
  }
  const targetTotal = total + 1;
  // 依比例缺口加權隨機抽樣，兼顧隨機樂趣與全班比例趨近 40/25/20/15
  const scored = ROLE_IDS.map((id) => {
    const deficit = (ROLE_WEIGHTS[id] || 0.25) * targetTotal - counts[id];
    const jitter = (Math.random() - 0.5) * 0.65;
    return { id, score: deficit + jitter };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].id;
}

// ============ 全螢幕《碧藍幻想》式多角色劇場系統（期間鎖定移動與地圖互動） ============
function startCutscene(room, cutsceneId) {
  const cs = CUTSCENES[cutsceneId];
  if (!cs || !cs.steps?.length) return false;
  const now = Date.now();
  room.phase = 'cutscene';
  room.activeCutscene = {
    id: cs.id,
    stepIdx: 0,
    startedAt: now,
    stepStartedAt: now,
    autoAdvanceAt: cs.steps[0].promptRole ? 0 : now + (cs.steps[0].durationMs || cs.autoAdvanceMs || 5400),
    resolvedChoice: null,
  };
  pushLog(room, `🎭 【紀實劇情影像】${cs.badge}（全體移動鎖定，請看大螢幕）`, 'act');
  return true;
}

function advanceCutscene(room, forceNext = false, skipAll = false) {
  const ac = room.activeCutscene;
  if (!ac) return false;
  const cs = CUTSCENES[ac.id];
  if (!cs) {
    room.activeCutscene = null;
    room.phase = 'playing';
    return true;
  }
  const now = Date.now();
  const curStep = cs.steps[ac.stepIdx];
  if (!forceNext && !skipAll && curStep?.promptRole && !ac.resolvedChoice) {
    return false;
  }
  if (!skipAll && ac.stepIdx + 1 < cs.steps.length) {
    ac.stepIdx += 1;
    ac.stepStartedAt = now;
    ac.resolvedChoice = null;
    const nextStep = cs.steps[ac.stepIdx];
    ac.autoAdvanceAt = nextStep.promptRole ? 0 : now + (nextStep.durationMs || cs.autoAdvanceMs || 5400);
    return true;
  }
  // 劇本播映完畢
  room.activeCutscene = null;
  if (cs.onFinish?.type === 'start_battle' && cs.onFinish.battleId) {
    startBattle(room, cs.onFinish.battleId);
  } else if (cs.onFinish?.type === 'open_vote') {
    room.phase = 'playing';
    startVoteForAct(room);
  } else {
    room.phase = 'playing';
  }
  return true;
}

function handleCutsceneChoice(room, player, choiceId, ws) {
  const ac = room.activeCutscene;
  if (room.phase !== 'cutscene' || !ac) return;
  const cs = CUTSCENES[ac.id];
  const step = cs?.steps?.[ac.stepIdx];
  if (!step || !step.promptRole || !Array.isArray(step.choices)) return;

  const soloOrMissing = countActiveHumans(room) <= 1 || !hasActiveRole(room, step.promptRole);
  if (player.role !== step.promptRole && !soloOrMissing) {
    const needName = ROLES[step.promptRole]?.name || step.promptRole;
    sendJson(ws, { type: 'toast', tone: 'warn', text: `此劇情分歧需由【${needName}】拍板決定！` });
    return;
  }
  if (ac.resolvedChoice) return;

  const chosen = step.choices.find((c) => c.id === choiceId);
  if (!chosen) return;

  applyMetricsDelta(room, chosen.delta);
  const now = Date.now();
  ac.resolvedChoice = {
    id: chosen.id,
    choiceId: chosen.id,
    label: chosen.label,
    actorName: player.nickname,
    actorRole: ROLES[player.role]?.name || '',
    replySpeaker: chosen.replySpeaker || step.speaker,
    replyText: chosen.replyText,
    at: now,
  };
  ac.autoAdvanceAt = now + 3600;
  pushLog(room, `🎬 ${player.nickname}（${ROLES[player.role]?.shortTag}）拍板：${chosen.label}`, 'act');
  broadcastRoom(room, true);
}

// ============ 談判／糾紛對戰引擎（回合制 RPG Boss 戰＋背包道具實戰＋雙階段終極 Boss） ============
function startBattle(room, battleId) {
  const def = BATTLES[battleId];
  if (!def) {
    startVoteForAct(room);
    return false;
  }
  const now = Date.now();
  const bm = room.battleModifiers || { shieldDelta: 0, hpDelta: 0, bonusDmgPct: 0, notes: [] };
  const adjMaxHp = Math.max(80, def.maxHp + (bm.hpDelta || 0));
  const adjShield = Math.max(0, Math.min(def.maxShield + 3, def.maxShield + (bm.shieldDelta || 0)));
  const baseTeamBuffPct = Math.max(-25, Math.min(60, bm.bonusDmgPct || 0));
  const modNoteStr = Array.isArray(bm.notes) && bm.notes.length ? `（前哨影響：${bm.notes.slice(-3).join('｜')}）` : '';

  room.phase = 'battle';
  for (const p of room.players.values()) {
    p.battleUsedItems = new Set();
  }
  room.activeBattle = {
    id: def.id,
    act: def.act,
    bossId: def.bossId,
    bossName: def.bossName,
    bossTitle: def.bossTitle,
    sceneUrl: def.sceneUrl,
    hp: adjMaxHp,
    maxHp: adjMaxHp,
    shield: adjShield,
    maxShield: adjShield,
    phaseIdx: 0,
    round: 1,
    turnEndsAt: now + BATTLE_ROUND_MS,
    buffNextTurnPct: 0,
    baseTeamBuffPct,
    immuneThisTurn: false,
    lastResolved: {
      at: now,
      summary: `${def.bossName} 現身對峙！${modNoteStr}請用手機選擇「職能談判招式」或發動「背包稀有道具」！`,
      totalDmg: 0,
      shieldBroken: 0,
      bossMove: null,
      phaseTransformed: '',
    },
    submissions: new Map(),
  };
  room.battleModifiers = { shieldDelta: 0, hpDelta: 0, bonusDmgPct: 0, notes: [] };
  emitAutoSave(room, {
    branchKey: `act${room.act}_pre_battle_${def.id}`,
    badge: `⚔ 談判戰前｜自動存檔`,
    title: def.bossTitle,
    subtitle: '開戰前存檔點：讀檔可重新規劃職能招式與道具順序！',
  });
  pushLog(room, `⚔️ 進入【${def.bossTitle}】！${modNoteStr || '全班可於手機出招並發動道具卡！'}`, 'act');
  scheduleBotBattleMoves(room);
  return true;
}

function scheduleBotBattleMoves(room) {
  const ab = room.activeBattle;
  if (!ab || room.phase !== 'battle') return;
  const roundSnap = ab.round;
  for (const uid of room.bots) {
    const bot = room.players.get(uid);
    if (!bot || bot.status === 'sleeping') continue;
    setTimeout(() => {
      if (room.phase !== 'battle' || !room.activeBattle || room.activeBattle.round !== roundSnap) return;
      if (room.activeBattle.submissions.has(uid)) return;
      const roleDef = ROLES[bot.role] || ROLES.hardware;
      const skills = roleDef.battleSkills || [];
      const pick = skills[Math.floor(Math.random() * skills.length)];
      if (pick) {
        room.activeBattle.submissions.set(uid, {
          kind: 'skill',
          id: pick.id,
          actorName: bot.nickname,
          role: bot.role,
        });
        checkBattleEarlyResolve(room);
        scheduleBroadcast(room);
      }
    }, 1000 + Math.random() * 2500);
  }
}

function handleBattleSubmission(room, player, actionKind, actionId, ws) {
  const ab = room.activeBattle;
  if (room.phase !== 'battle' || !ab) return;
  const now = Date.now();
  if (player.frozenUntil > now) {
    sendJson(ws, { type: 'toast', tone: 'error', text: '冷凍期間無法出招！' });
    return;
  }
  player.lastActiveAt = now;
  if (player.status === 'sleeping') player.status = 'active';
  recordAttendanceEvent(room, player, 'battle');

  if (actionKind === 'item') {
    const item = ITEMS[actionId];
    const owned = player.inventory?.has(actionId) || room.teamInventory?.has(actionId);
    if (!item || !item.battleEffect || !owned) {
      sendJson(ws, { type: 'toast', tone: 'warn', text: '背包中沒有這張可用道具卡！' });
      return;
    }
    if (!player.battleUsedItems) player.battleUsedItems = new Set();
    if (player.battleUsedItems.has(actionId)) {
      sendJson(ws, { type: 'toast', tone: 'warn', text: `【${item.name}】本場談判戰已發動過囉！` });
      return;
    }
    ab.submissions.set(player.uid, {
      kind: 'item',
      id: actionId,
      actorName: player.nickname,
      role: player.role,
    });
    sendJson(ws, { type: 'battle_ack', actionKind: 'item', actionId, label: item.name });
  } else {
    const roleDef = ROLES[player.role] || ROLES.hardware;
    const skill = (roleDef.battleSkills || []).find((s) => s.id === actionId);
    if (!skill) {
      sendJson(ws, { type: 'toast', tone: 'warn', text: '找不到該職能招式！' });
      return;
    }
    ab.submissions.set(player.uid, {
      kind: 'skill',
      id: skill.id,
      actorName: player.nickname,
      role: player.role,
    });
    sendJson(ws, { type: 'battle_ack', actionKind: 'skill', actionId, label: skill.name });
  }

  checkBattleEarlyResolve(room);
  scheduleBroadcast(room);
}

function checkBattleEarlyResolve(room) {
  const ab = room.activeBattle;
  if (!ab || room.phase !== 'battle') return;
  const now = Date.now();
  let eligible = 0;
  for (const p of room.players.values()) {
    if ((p.connected || p.isBot) && p.status !== 'sleeping' && p.frozenUntil <= now) {
      eligible++;
    }
  }
  if (eligible > 0 && ab.submissions.size >= eligible) {
    resolveBattleRound(room);
  }
}

function resolveBattleRound(room, forceVictory = false) {
  ensureRoomCorporateState(room);
  const ab = room.activeBattle;
  if (!ab || room.phase !== 'battle') return;
  const def = BATTLES[ab.id];
  const now = Date.now();

  if (forceVictory) {
    ab.hp = 0;
  }

  let rawDmg = 0;
  let totalShieldBreak = 0;
  let nextTurnBuff = 0;
  let immune = ab.immuneThisTurn;
  let negDamageThisTurn = 0;
  let posGainThisTurn = 0;
  let blockedByImmunityCount = 0;
  const combinedDelta = { product: 0, survival: 0, team: 0 };
  const highlightLog = [];
  const subs = Array.from(ab.submissions.entries());

  if (subs.length === 0 && !forceVictory) {
    highlightLog.push('本回合無人遞交商業談判牌');
    negDamageThisTurn += 4;
  }

  const count = Math.max(1, subs.length);
  const scaleFactor = count <= 2 ? 2.15 : count <= 6 ? 1.45 : 4.2 / Math.sqrt(count);
  const buffMult = (1 + (ab.buffNextTurnPct || 0) / 100) * (1 + (ab.baseTeamBuffPct || 0) / 100);
  const immunityActive = Boolean(room.immunityActive && !room.miracleTriggered);
  let anchorPierced = false;

  // 若本回合有人擁有「現實定錨權能」，直接替全員撕裂畫大餅免疫防線
  for (const [uid] of subs) {
    const p = room.players.get(uid);
    if (p?.authority === 'reality_anchor') {
      anchorPierced = true;
      highlightLog.push(`👑 ${p.nickname} 發動【現實定錨權能】強行穿透對手免疫！`);
    }
    if (p?.authority === 'think_different' && room.dualImpact.negCost > 15) {
      room.dualImpact.negCost = Math.max(0, Math.round(room.dualImpact.negCost * 0.45));
      highlightLog.push(`🌟 ${p.nickname} 發動【Think Different 歸零權】大幅清除累積負面摩擦！`);
    }
  }

  for (const [uid, sub] of subs) {
    const player = room.players.get(uid);
    ensurePlayerCorporateFields(player);
    const multBonus = Math.min(2.6, 1 + Math.log2(Math.max(1, player?.valuationMult || 1)) * 0.25);

    if (sub.kind === 'item') {
      const it = ITEMS[sub.id];
      const eff = it?.battleEffect;
      if (eff) {
        if (player) {
          if (!player.battleUsedItems) player.battleUsedItems = new Set();
          player.battleUsedItems.add(sub.id);
        }
        const isPureHypeItem = sub.id === 'distortion_badge' || sub.id === 'turtleneck';
        if (
          immunityActive &&
          !anchorPierced &&
          isPureHypeItem &&
          (player?.techMoat || 1) < 3 &&
          (player?.leverageLevel || 0) < 3
        ) {
          blockedByImmunityCount++;
          negDamageThisTurn += 3;
          highlightLog.push(`🛡️ ${sub.actorName} 的【${it.name}】遭畫大餅免疫反彈！`);
          continue;
        }
        const dealt = (eff.power || 0) * (count <= 2 ? 1.35 : 0.85) * multBonus;
        rawDmg += dealt;
        posGainThisTurn += Math.round(dealt * 0.14);
        if (player) player.battleDamageScore = (player.battleDamageScore || 0) + dealt;
        totalShieldBreak += eff.shieldBreak || 0;
        if (eff.buffAllPct) nextTurnBuff = Math.max(nextTurnBuff, eff.buffAllPct);
        if (eff.immuneTurns) immune = true;
        if (eff.delta) {
          combinedDelta.product += eff.delta.product || 0;
          combinedDelta.survival += eff.delta.survival || 0;
          combinedDelta.team += eff.delta.team || 0;
        }
        highlightLog.push(`${sub.actorName} 發動【${it.name}】`);
      }
    } else {
      const roleDef = ROLES[sub.role] || ROLES.hardware;
      const skill = roleDef.battleSkills?.find((s) => s.id === sub.id);
      if (skill) {
        const isHypeSkill = sub.id === 'st_pitch' || sub.id === 'ds_empathy' || sub.id === 'ds_craft';
        if (
          immunityActive &&
          !anchorPierced &&
          isHypeSkill &&
          (player?.techMoat || 1) < 3 &&
          (player?.leverageLevel || 0) < 3
        ) {
          blockedByImmunityCount++;
          negDamageThisTurn += 4;
          if (highlightLog.length < 4) {
            highlightLog.push(`⛔ ${sub.actorName}「${skill.name}」觸發免疫無效！需技術壁壘 Lv.3+`);
          }
          continue;
        }
        const weakBonus = def.weakRole === sub.role ? 1.35 : 1.0;
        const skillMasteryBonus = 1 + Math.min(3, player?.learnedSkills?.size || 0) * 0.12;
        const dealt = (skill.dmg || 20) * scaleFactor * weakBonus * multBonus * skillMasteryBonus;
        rawDmg += dealt;
        posGainThisTurn += Math.round(dealt * 0.12);
        if (player) player.battleDamageScore = (player.battleDamageScore || 0) + dealt;
        if (skill.shieldBreak) totalShieldBreak = Math.max(totalShieldBreak, skill.shieldBreak);
        if (skill.buffAllPct) nextTurnBuff = Math.max(nextTurnBuff, skill.buffAllPct);
        if (skill.delta) {
          const cap = count > 4 ? 0.5 : 1;
          combinedDelta.product += (skill.delta.product || 0) * cap;
          combinedDelta.survival += (skill.delta.survival || 0) * cap;
          combinedDelta.team += (skill.delta.team || 0) * cap;
        }
        if (highlightLog.length < 3) {
          highlightLog.push(`${sub.actorName} 使出「${skill.name}」`);
        }
      }
    }
  }

  if (blockedByImmunityCount > 0) {
    pushNewsTicker(
      room,
      `⛔ 【免疫反噬】${blockedByImmunityCount} 位同學純畫大餅提案遭菁英駁回！請切換停損、技術壁壘或高槓桿談判！`
    );
  }

  // 護盾減傷邏輯：有護盾時先扣護盾，破盾後剩餘火力直貫本體
  const shieldBroken = Math.min(ab.shield, totalShieldBreak);
  ab.shield = Math.max(0, ab.shield - totalShieldBreak);
  const dmgMultiplier = ab.shield > 0 ? 0.55 * buffMult : 1.15 * buffMult;
  const totalDmg = forceVictory
    ? ab.hp
    : Math.max(subs.length && rawDmg > 0 ? 22 : 0, Math.round(rawDmg * dmgMultiplier));
  ab.hp = Math.max(0, ab.hp - totalDmg);

  applyMetricsDelta(room, {
    product: Math.round(Math.min(12, Math.max(-8, combinedDelta.product))),
    survival: Math.round(Math.min(16, Math.max(-8, combinedDelta.survival))),
    team: Math.round(Math.min(12, Math.max(-8, combinedDelta.team))),
  });

  // 檢查 2 階段 Boss 變身（第三幕終極 Boss 半血時覺醒！）
  let phaseTransformed = '';
  const nextPhase = def.phases[ab.phaseIdx + 1];
  if (ab.hp > 0 && nextPhase && (ab.hp / ab.maxHp) * 100 <= nextPhase.thresholdHpPct) {
    ab.phaseIdx += 1;
    ab.bossName = nextPhase.bossNameOverride || ab.bossName;
    ab.shield = Math.max(ab.shield, nextPhase.shieldRestore || 2);
    phaseTransformed = nextPhase.transformText || `${ab.bossName} 進入最終形態！`;
  }

  // 若談判交鋒尚未結束，執行對手反制與商業摩擦
  let bossMove = null;
  if (ab.hp > 0) {
    const phDef = def.phases[ab.phaseIdx] || def.phases[0];
    const bSkills = phDef.bossSkills || [];
    const pickBoss = bSkills[ab.round % bSkills.length];
    if (pickBoss) {
      if (immune) {
        bossMove = { name: `${pickBoss.name}（已被風險防線擋下！）`, text: '憑藉審慎風險防線零損失化解危機！' };
      } else {
        bossMove = pickBoss;
        negDamageThisTurn += Math.abs(pickBoss.survivalDelta || 0) + Math.abs(pickBoss.teamDelta || 0);
        applyMetricsDelta(room, {
          team: pickBoss.teamDelta || 0,
          survival: pickBoss.survivalDelta || 0,
        });
      }
    }
    const modeCfg = GAME_MODES[room.gameMode] || GAME_MODES['15min'];
    applyDualImpact(room, Math.min(18, posGainThisTurn), Math.min(18, negDamageThisTurn));
    bumpDirectorActivity(room, 14);
    ab.round += 1;
    ab.turnEndsAt = now + (modeCfg.battleRoundMs || BATTLE_ROUND_MS);
    ab.buffNextTurnPct = nextTurnBuff;
    ab.immuneThisTurn = false;
    ab.submissions.clear();
    ab.lastResolved = {
      at: now,
      summary: highlightLog.join(' · ') || '雙方商場拉鋸中！',
      totalDmg,
      shieldBroken,
      blockedByImmunityCount,
      bossMove,
      phaseTransformed,
    };
    if (phaseTransformed) pushLog(room, `🔥 ${phaseTransformed}`, 'act');
    scheduleBotBattleMoves(room);
    broadcastRoom(room, true);
    return;
  }

  // 商業交鋒收束：套用雙極影響；只有同時探索過史料彩蛋與維持合規／壁壘洞見的少數參與者才會覺醒對應隱藏權能！
  const dualOutcome = applyDualImpact(room, Math.min(22, Math.max(8, posGainThisTurn)), negDamageThisTurn, def.bossName);
  if (def.plunderAuthority && !room.authorityOwners[def.plunderAuthority]) {
    let qualifiedMaster = null;
    for (const p of room.players.values()) {
      const deepInsight = (p.eggsFound?.size || 0) >= 1 && (p.techMoat || 1) >= 3 && (p.auditRisk || 0) === 0;
      if (!p.isBot && !p.authority && deepInsight && (p.connected || p.battleDamageScore > 0)) {
        if (!qualifiedMaster || (p.battleDamageScore || 0) > (qualifiedMaster.battleDamageScore || 0)) {
          qualifiedMaster = p;
        }
      }
    }
    if (qualifiedMaster) {
      grantAuthority(room, qualifiedMaster, def.plunderAuthority, `洞見史料彩蛋並帶領突破【${def.bossName}】後隱藏覺醒`);
    }
  }
  for (const p of room.players.values()) {
    p.battleUsedItems = new Set();
    p.battleDamageScore = 0;
  }

  room.activeBattle = null;
  const vBeat = def.victoryBeat;
  if (vBeat) setStoryBeat(room, vBeat);
  pushLog(
    room,
    `🏆 【${def.bossName}】商業談判收束！雙極結果：${dualOutcome.label}，準備全班共識表決！`,
    'act'
  );
  room.phase = 'playing';
  if (def.onWin?.type === 'open_vote') {
    startVoteForAct(room);
  }
  broadcastRoom(room, true);
}

function buildPublicRoomState(room) {
  ensureRoomCorporateState(room);
  const now = Date.now();
  const actDef = ACTS[room.act];
  const modeCfg = GAME_MODES[room.gameMode] || GAME_MODES['15min'];
  const soloMode = countActiveHumans(room) <= 1;
  const effectiveLockMs = soloMode
    ? Math.min(8_000, (modeCfg.actMinLockSec || room.actLockSeconds) * 1000)
    : (modeCfg.actMinLockSec || room.actLockSeconds) * 1000;
  const lockRemainingMs = Math.max(0, room.actStartedAt + effectiveLockMs - now);
  const elapsedSec = room.gameStartedAt ? Math.max(0, Math.floor((now - room.gameStartedAt) / 1000)) : 0;

  const playersPublic = [];
  for (const p of room.players.values()) {
    ensurePlayerCorporateFields(p);
    playersPublic.push({
      uid: p.uid,
      nickname: p.nickname,
      role: p.role,
      c: p.c,
      r: p.r,
      zoneLabel: getZoneLabelForPos(room.act, p.c, p.r),
      yaw: p.yaw || 0,
      status: p.frozenUntil > now ? 'frozen' : p.status,
      connected: p.connected,
      holdingItem: p.holdingItem,
      lastMoveAt: p.lastMoveAt,
      lastInteractAt: p.lastInteractAt,
      achievements: Array.from(p.achievements),
      eggsFound: Array.from(p.eggsFound),
      inventory: Array.from(p.inventory || []),
      battleUsedItems: Array.from(p.battleUsedItems || []),
      learnedSkills: Array.from(p.learnedSkills || []),
      completedDrills: Array.from(p.completedDrills || []),
      cash: p.cash,
      leverageLevel: p.leverageLevel,
      valuationMult: p.valuationMult,
      techMoat: p.techMoat,
      boardEquity: p.boardEquity,
      trainStreakBonus: p.trainStreakBonus || 0,
      authority: p.authority,
      portfolio: p.portfolio,
      auditRisk: p.auditRisk,
      tradeFrozen: p.tradeFreezeUntil > now,
      isDev: Boolean(p.isDev),
      lastSticker: p.lastSticker && now - p.lastSticker.at < 4600 ? p.lastSticker : null,
      activePose: p.activePose && now - p.activePose.at < 3200 ? p.activePose : null,
      isBot: Boolean(p.isBot),
    });
  }

  let activeCutscenePublic = null;
  if (room.phase === 'cutscene' && room.activeCutscene) {
    const cs = CUTSCENES[room.activeCutscene.id];
    const step = cs?.steps?.[room.activeCutscene.stepIdx];
    if (cs && step) {
      activeCutscenePublic = {
        id: cs.id,
        badge: cs.badge,
        sceneUrl: cs.sceneUrl,
        stepIdx: room.activeCutscene.stepIdx,
        totalSteps: cs.steps.length,
        stepStartedAt: room.activeCutscene.stepStartedAt,
        autoAdvanceAt: room.activeCutscene.autoAdvanceAt,
        resolvedChoice: room.activeCutscene.resolvedChoice,
        step,
        canProxyRoleChoice: Boolean(step.promptRole && (soloMode || !hasActiveRole(room, step.promptRole))),
      };
    }
  }

  let activeBattlePublic = null;
  if (room.phase === 'battle' && room.activeBattle) {
    const ab = room.activeBattle;
    const bDef = BATTLES[ab.id];
    const phDef = bDef?.phases?.[ab.phaseIdx] || bDef?.phases?.[0];
    let eligible = 0;
    for (const p of room.players.values()) {
      if ((p.connected || p.isBot) && p.status !== 'sleeping' && p.frozenUntil <= now) eligible++;
    }
    activeBattlePublic = {
      id: ab.id,
      act: ab.act,
      bossId: ab.bossId,
      bossName: ab.bossName,
      bossTitle: ab.bossTitle,
      sceneUrl: ab.sceneUrl,
      hp: ab.hp,
      maxHp: ab.maxHp,
      shield: ab.shield,
      maxShield: ab.maxShield,
      phaseIdx: ab.phaseIdx,
      phaseName: phDef?.name || '',
      weakRole: bDef?.weakRole || '',
      immunityActive: Boolean(room.immunityActive && !room.miracleTriggered),
      immunityLabel: bDef?.immunityLabel || '',
      plunderAuthority: bDef?.plunderAuthority || null,
      round: ab.round,
      turnEndsAt: ab.turnEndsAt,
      buffNextTurnPct: ab.buffNextTurnPct,
      immuneThisTurn: ab.immuneThisTurn,
      submittedUids: Array.from(ab.submissions.keys()),
      totalEligible: eligible,
      lastResolved: ab.lastResolved,
      nextIntent: phDef?.bossSkills?.[ab.round % (phDef?.bossSkills?.length || 1)]?.name || '準備發動談判攻勢',
    };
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

  const activePins = room.locationPins.filter((pin) => now - pin.at < 75_000).slice(0, 12);
  const dualEvaluation = evaluateDualImpactParadox(room.dualImpact.posImpact, room.dualImpact.negCost);

  return {
    appVersion: APP_VERSION,
    code: room.code,
    phase: room.phase,
    gameMode: room.gameMode,
    gameStartedAt: room.gameStartedAt,
    elapsedSec,
    directorStatus: {
      targetTotalSec: modeCfg.totalSec,
      immunityAtSec: modeCfg.immunityAtSec,
      videoTargetSec: modeCfg.videoTargetSec,
      estimatedVideoSec: room.director.estimatedVideoSec || 18,
      nudgeCount: room.director.nudgeCount || 0,
    },
    immunityActive: Boolean(room.immunityActive),
    miracleTriggered: Boolean(room.miracleTriggered),
    trend: ERA_TRENDS[room.act] || ERA_TRENDS[1],
    dualImpact: {
      ...room.dualImpact,
      evaluation: dualEvaluation,
    },
    newsTicker: room.newsTicker.slice(0, 8),
    stocks: room.stocks,
    authorityOwners: room.authorityOwners,
    locationPins: activePins,
    coopDeals: room.coopDeals.slice(0, 10),
    soloMode,
    lockedJoin: room.lockedJoin,
    chatMuted: Boolean(room.chatMuted),
    showStageChat: room.showStageChat !== false,
    act: room.act,
    actStartedAt: room.actStartedAt,
    actLockSeconds: room.actLockSeconds,
    lockRemainingMs,
    unlockedGates: Array.from(room.unlockedGates),
    sealedZones: Array.from(room.sealedZones || []),
    solvedNodes: Array.from(room.solvedNodes),
    deliveredItems: Array.from(room.deliveredItems),
    teamInventory: Array.from(room.teamInventory || []),
    chargeProgress: room.chargeProgress,
    metrics: room.metrics,
    activeCutscene: activeCutscenePublic,
    activeBattle: activeBattlePublic,
    currentVote,
    ending:
      room.phase === 'ended'
        ? evaluateEnding({
            metrics: room.metrics,
            votes: room.votes,
            dualImpact: room.dualImpact,
            miracleTriggered: room.miracleTriggered,
            easterEggs: room.discoverers,
            act: room.act,
          })
        : null,
    // 重要資安與懸疑原則：NPC 的陰暗面、欺騙與真實內心話在遊戲途中絕不傳送，只在「結局覆盤」大公開！
    truthRevealTimeline: room.phase === 'ended' ? room.npcSecretTimeline.slice(-16) : null,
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
      studentId: p.studentId,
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

function buildAttendanceList(room) {
  ensureRoomCorporateState(room);
  const out = [];
  for (const rec of room.attendanceLog.values()) {
    const livePlayer = room.studentIndex?.has(rec.studentId)
      ? room.players.get(room.studentIndex.get(rec.studentId))
      : null;
    out.push({
      ...rec,
      connected: Boolean(livePlayer?.connected),
      zoneLabel: livePlayer ? getZoneLabelForPos(room.act, livePlayer.c, livePlayer.r) : '已離線',
    });
  }
  out.sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0));
  return out;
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
    ? JSON.stringify({
        type: 'admin_roster',
        roster: buildAdminRoster(room),
        attendanceLog: buildAttendanceList(room),
      })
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

function resetRoomForAct(room, nextAct, skipIntro = false) {
  const now = Date.now();
  room.act = nextAct;
  room.phase = 'playing';
  room.actStartedAt = now;
  room.actLockSeconds = ACTS[nextAct].minLockSeconds;
  room.unlockedGates.clear();
  if (!room.sealedZones) room.sealedZones = new Set();
  room.sealedZones.clear();
  room.solvedNodes.clear();
  room.deliveredItems.clear();
  room.chargeProgress = {};
  room.activeCutscene = null;
  room.activeBattle = null;
  for (const p of room.players.values()) {
    const sp = assignSpawn(room, nextAct);
    p.c = sp.c;
    p.r = sp.r;
    p.holdingItem = null;
    p.lastInteractAt = now;
    p.battleUsedItems = new Set();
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
  if (!skipIntro && ACTS[nextAct]?.introCutscene) {
    startCutscene(room, ACTS[nextAct].introCutscene);
  }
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
    participants: Boolean(isPublic)
      ? []
      : buildAttendanceList(room)
          .slice(0, 120)
          .map((a) => ({
            studentId: a.studentId,
            nickname: a.nickname,
            role: a.role,
            firstJoinedAt: a.firstJoinedAt,
            lastSeenAt: a.lastSeenAt,
            actionsCount: a.actionsCount,
            qaCorrect: a.qaCorrect,
            skillsLearned: a.skillsLearned,
            battleMoves: a.battleMoves,
          })),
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
    if (node.sealsRoom) sealRoomAndEvacuate(room, node.sealsRoom);
    applyMetricsDelta(room, node.metricsDelta);
    updateStockPrices(room);
    pushNewsTicker(room, `📈 【產品突破行情】${node.title || '關鍵原型組裝完成'}，AAPL 與產業股即時連動！`);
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
    if (node.triggersCutscene) {
      startCutscene(room, node.triggersCutscene);
    }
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

function handlePlayerInteract(room, player, ws, preferredNodeId = null) {
  const now = Date.now();
  if (player.frozenUntil > now) {
    sendJson(ws, { type: 'toast', tone: 'error', text: '你目前被主持人冷凍中，請稍候再互動。' });
    return;
  }
  if (room.phase !== 'playing') {
    sendJson(ws, { type: 'toast', tone: 'info', text: '🎬 劇情演出／談判對決或投票進行中，暫時無法與地圖物件互動！' });
    return;
  }
  player.lastActiveAt = now;
  player.lastInteractAt = now;
  if (player.status === 'sleeping') {
    player.status = 'active';
  }
  recordAttendanceEvent(room, player, 'interact');

  const actDef = ACTS[room.act];
  const walkable = getActWalkableSet(room.act, room.unlockedGates, room.sealedZones);
  // 找玩家位置周圍距離 <= 1 的未封鎖節點；若客戶端明確點中特定 3D 物件且在互動範圍內則優先處理該物件
  const nearby = actDef.nodes
    .filter((n) => {
      if (Math.abs(n.c - player.c) > 1 || Math.abs(n.r - player.r) > 1) return false;
      if (!walkable.has(`${n.c},${n.r}`)) return false;
      if (n.type === 'role_clue' && n.role !== player.role) return false;
      return true;
    })
    .sort((a, b) => {
      if (preferredNodeId) {
        const pa = a.id === preferredNodeId ? 0 : 1;
        const pb = b.id === preferredNodeId ? 0 : 1;
        if (pa !== pb) return pa - pb;
      }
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
        broadcastRoom(room, true);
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

    if (node.type === 'branch_door') {
      if (room.solvedNodes.has(node.id)) {
        sendJson(ws, { type: 'toast', tone: 'info', text: '分歧路線已拍板決定，請進入已開啟的展區！' });
        return;
      }
      if (Array.isArray(node.requiresSolved) && node.requiresSolved.some((reqId) => !room.solvedNodes.has(reqId))) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: '請先解開中央區域的前置主線寶箱，才能開啟雙分歧大門！' });
        return;
      }
      for (const bd of actDef.nodes.filter((n) => n.type === 'branch_door')) {
        room.solvedNodes.add(bd.id);
      }
      if (node.unlocksGate) room.unlockedGates.add(node.unlocksGate);
      if (node.sealsRoom) sealRoomAndEvacuate(room, node.sealsRoom);
      applyMetricsDelta(room, node.metricsDelta);
      setStoryBeat(room, {
        badge: '單向分歧門鎖啟動！',
        title: `${player.nickname} 選擇【${node.title}】`,
        detail: `${node.hint}（另一側分支區域已永久封鎖，想體驗另一路線可讀檔回溯！）`,
        actor: player.nickname,
        speakerId: node.speakerId || '',
      });
      emitAutoSave(room, {
        branchKey: `act${room.act}_branch_${node.id}`,
        badge: `🌿 分歧路線｜自動存檔`,
        title: `選擇路線：${node.title}`,
        subtitle: node.hint,
      });
      pushLog(room, `🧭 ${player.nickname} 開啟【${node.title}】，互斥路線空間已封鎖！`, 'act');
      sendJson(ws, { type: 'toast', tone: 'good', text: `已選擇並開啟：${node.title}！` });
      broadcastRoom(room, true);
      return;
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
      const firstTime = !player.achievements.has(node.achId);
      player.achievements.add(node.achId);
      room.solvedNodes.add(node.id);
      if (!player.inventory) player.inventory = new Set(['turtleneck', 'idea_note']);
      player.inventory.add('role_badge_card');
      room.teamInventory?.add('role_badge_card');
      if (node.rewardItem && ITEMS[node.rewardItem]) {
        player.inventory.add(node.rewardItem);
        room.teamInventory?.add(node.rewardItem);
      }
      if (firstTime) {
        applyMetricsDelta(room, { product: 2, survival: 2, team: 2 });
        setStoryBeat(room, {
          badge: '職能秘密支線達成（共同解鎖）',
          title: node.title,
          detail: node.story || '解鎖團隊關鍵職能覺醒成就！',
          actor: player.nickname,
          speakerId: node.speakerId || '',
        });
        pushLog(room, `⭐ ${player.nickname}（${ROLES[player.role]?.shortTag}）完成秘密支線【${node.title}】！`, 'good');
      }
      sendJson(ws, {
        type: 'story_card',
        title: node.title,
        body: node.story,
        badge: '個人專屬支線＆戰術道具入手！',
        speakerName: ch?.name || '',
        speakerRole: ch?.roleTitle || '',
        portraitUrl: ch?.portraitUrl || '',
      });
      scheduleBroadcast(room);
      return;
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
        badge: firstTalk ? '人物對話・企管洞察' : '人物對話回顧',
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
          text: `階段時間鎖還有 ${Math.ceil(lockRem / 1000)} 秒才解開，先探索周圍支線與寶箱吧！`,
        });
        return;
      }
      if (room.phase === 'playing') {
        if (node.triggersCutscene && !room.solvedNodes.has(node.id)) {
          room.solvedNodes.add(node.id);
          startCutscene(room, node.triggersCutscene);
          broadcastRoom(room, true);
        } else {
          startVoteForAct(room);
          broadcastRoom(room, true);
        }
      } else {
        sendJson(ws, { type: 'toast', tone: 'info', text: '對決或投票進行中！' });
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
    recordAttendanceEvent(room, player, 'qa');
    if (!room.solvedNodes.has(node.id)) {
      room.solvedNodes.add(node.id);
      if (node.unlocksGate) room.unlockedGates.add(node.unlocksGate);
      if (node.sealsRoom) sealRoomAndEvacuate(room, node.sealsRoom);
      applyMetricsDelta(room, node.metricsDelta);
      updateStockPrices(room);
      const triviaRewards = {
        q_apple3: 'apple3_report',
        q_mac_flag: 'distortion_badge',
        q_lisa_price: 'lisa_price_tag',
        q_pixar: 'pixar_reel',
        q_fy1997: 'ms_contract',
        q_g4cube: 'g4_cube_lens',
        q_ipod: 'ipod_wheel',
        q_appstore: 'iphone_prototype',
        q_retail: 'iphone_prototype',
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
          subtitle: '已解鎖新區域大門，可前往下一歷史時代！',
        });
      }
      if (node.triggersCutscene && room.phase === 'playing') {
        startCutscene(room, node.triggersCutscene);
      }
      broadcastRoom(room, true);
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

// 伺服器背景 Tick：劇場自動演進、5分鐘畫大餅免疫、15分鐘導演半強制推進、談判戰回合結算、集氣光圈(5秒)、45秒睡眠、投票倒數
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    ensureRoomCorporateState(room);
    let changed = false;

    if (room.phase !== 'lobby' && room.phase !== 'ended') {
      const modeCfg = GAME_MODES[room.gameMode] || GAME_MODES['15min'];
      if (!room.gameStartedAt) room.gameStartedAt = now;
      const elapsedSec = Math.floor((now - room.gameStartedAt) / 1000);

      // 0. 滿 5 分鐘（15分鐘版為 300s）準時啟動「菁英畫大餅免疫」！
      if (!room.immunityActive && !room.miracleTriggered && elapsedSec >= modeCfg.immunityAtSec) {
        triggerFiveMinImmunity(room, false);
        changed = true;
      }

      // 0x. 15 分鐘課堂版半強制時代趨勢導演：避免卡關浪費時間，讓精華錄影精準落在 ~6:30
      if (
        room.gameMode === '15min' &&
        room.phase === 'playing' &&
        modeCfg.directorNudgeSec > 0 &&
        countActiveHumans(room) > 0 &&
        now - (room.director.lastProgressAt || now) >= modeCfg.directorNudgeSec * 1000
      ) {
        room.director.lastProgressAt = now;
        room.director.nudgeCount = (room.director.nudgeCount || 0) + 1;
        const actDef = ACTS[room.act];
        const lockedGateNode = actDef?.nodes?.find((n) => n.unlocksGate && !room.unlockedGates.has(n.unlocksGate));
        if (lockedGateNode) {
          room.unlockedGates.add(lockedGateNode.unlocksGate);
          room.solvedNodes.add(lockedGateNode.id);
          if (lockedGateNode.sealsRoom) sealRoomAndEvacuate(room, lockedGateNode.sealsRoom);
          bumpDirectorActivity(room, 14);
          pushNewsTicker(room, `⚡ 【時代趨勢強制推演】市場時機逼近，系統開放【${lockedGateNode.title}】通道！`);
          pushLog(room, `🧭 15分鐘導演推進：市場趨勢強制解鎖【${lockedGateNode.title}】，請全班加速前進！`, 'act');
        } else {
          const bossId = `battle_act${room.act}`;
          if (BATTLES[bossId] && room.phase === 'playing') {
            startBattle(room, bossId);
            bumpDirectorActivity(room, 16);
            pushNewsTicker(room, `🔔 【趨勢強制集結】15 分鐘議程推演：全體股東直接進入第 ${room.act} 幕核心談判局！`);
          }
        }
        changed = true;
      }
    }

    // 0a. 視覺小說劇場自動推進
    if (room.phase === 'cutscene' && room.activeCutscene) {
      const ac = room.activeCutscene;
      if (ac.autoAdvanceAt > 0 && now >= ac.autoAdvanceAt) {
        if (advanceCutscene(room, Boolean(ac.resolvedChoice))) {
          broadcastRoom(room, true);
          continue;
        }
      }
    }

    // 0b. 談判對戰 12 秒回合結算
    if (room.phase === 'battle' && room.activeBattle && now >= room.activeBattle.turnEndsAt) {
      resolveBattleRound(room);
      continue;
    }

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
            if (node.sealsRoom) sealRoomAndEvacuate(room, node.sealsRoom);
            applyMetricsDelta(room, node.metricsDelta);
            if (node.id === 'a3_charge_keynote') {
              room.teamInventory?.add('iphone_prototype');
              for (const pl of room.players.values()) pl.inventory?.add('iphone_prototype');
            }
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
            if (node.triggersCutscene) startCutscene(room, node.triggersCutscene);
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
      changed = false;
    }

    // 4. 模擬隊友智慧協力 AI
    if (room.bots.size > 0 && room.phase === 'playing') {
      const walkable = getActWalkableSet(room.act, room.unlockedGates, room.sealedZones);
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
      if (code !== 'JOBS01' && room.ownerUid && room.ownerUid !== decoded.uid) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: '無權保存其他主持人的場次紀錄' }));
        return;
      }
      if (code !== 'JOBS01') {
        room.ownerUid = room.ownerUid || decoded.uid;
      }
      const saved = await saveSessionToFirestore(room, decoded.uid, Boolean(body.isPublic));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, session: saved }));
      return;
    }

    if (pathname.startsWith('/vendor/three/')) {
      const subName = path.basename(pathname);
      if (subName !== 'three.module.js' && subName !== 'three.core.js') {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const data = await fs.readFile(path.join(THREE_BUILD_DIR, subName));
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
      });
      res.end(data);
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

    // 1. Host 連線或建立房間（預設公開教學房 JOBS01 永不鎖死電腦主持面板；私人房支援 Firebase Auth 與 hostKey 雙重驗證）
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
          if (room.code !== 'JOBS01') {
            if (!room.ownerUid) room.ownerUid = decoded.uid;
            if (room.ownerUid === decoded.uid) ws.isAuthenticatedHost = true;
          } else {
            ws.isAuthenticatedHost = true;
          }
        } catch {
          // fallback below
        }
      }
      if (room.code === 'JOBS01') {
        room.ownerUid = null;
        ws.isAuthenticatedHost = true;
      } else if (msg.hostKey && msg.hostKey === room.hostKey) {
        ws.isAuthenticatedHost = true;
      } else if (!room.ownerUid && !msg.hostKey) {
        ws.isAuthenticatedHost = true;
      }

      sendJson(ws, {
        type: 'host_ready',
        roomCode: room.code,
        hostKey: ws.isAuthenticatedHost ? room.hostKey : '',
        isAuthenticatedHost: Boolean(ws.isAuthenticatedHost),
        ownerBound: Boolean(room.ownerUid),
        state: buildPublicRoomState(room),
        roster: ws.isAuthenticatedHost ? buildAdminRoster(room) : [],
        attendanceLog: ws.isAuthenticatedHost ? buildAttendanceList(room) : [],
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
      const isDevLogin = idCheck.value === 'LEOOPP';
      const rawNick = String(msg.nickname || '').trim() || (isDevLogin ? '作者' : '');
      const nickCheck = sanitizeNickname(rawNick);
      if (!nickCheck.ok) {
        sendJson(ws, { type: 'join_error', reason: nickCheck.reason });
        return;
      }

      ensureRoomCorporateState(room);
      const existingUid = room.studentIndex.get(idCheck.value);
      let player;
      if (existingUid && room.players.has(existingUid)) {
        const existing = room.players.get(existingUid);
        // 防冒用：同一個學號綁定原裝置 Device Token，禁止不同手機重複登入
        if (existing.deviceToken !== deviceToken && !isDevLogin) {
          sendJson(ws, {
            type: 'join_error',
            reason: '此學號已經在另一台裝置登入！若剛換手機或被冒用，請舉手請主持人從後台釋放。',
          });
          return;
        }
        if (isDevLogin) existing.deviceToken = deviceToken;
        player = existing;
        player.nickname = nickCheck.value;
        player.connected = true;
        player.status = 'active';
        player.lastActiveAt = now;
        if (!player.inventory) player.inventory = new Set(['turtleneck', 'idea_note']);
        ensurePlayerCorporateFields(player, isDevLogin);
      } else {
        if (room.lockedJoin && !isDevLogin) {
          sendJson(ws, { type: 'join_error', reason: '主持人已鎖定房間，目前暫停新同學加入。' });
          return;
        }
        const uid = 'p_' + crypto.randomBytes(6).toString('hex');
        const spawn = assignSpawn(room, room.act);
        const role = assignWeightedRole(room, msg._forceTestRole || null);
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
          battleUsedItems: new Set(),
          lastSticker: null,
          activePose: null,
          isBot: false,
        };
        ensurePlayerCorporateFields(player, isDevLogin);
        if (isDevLogin) player.cash = 120;
        room.players.set(uid, player);
        room.studentIndex.set(idCheck.value, uid);
        pushLog(
          room,
          isDevLogin
            ? `🛠️ 測試者帳號 ${player.nickname}（leoopp）已進入並開啟全職業／數值除錯權限！`
            : `👋 ${player.nickname} 抽中【${ROLES[role].name}】加入團隊！`,
          'info'
        );
      }

      ws.roomCode = room.code;
      ws.isHost = false;
      ws.uid = player.uid;
      recordAttendanceEvent(room, player, 'join');

      sendJson(ws, {
        type: 'joined',
        uid: player.uid,
        role: player.role,
        nickname: player.nickname,
        roomCode: room.code,
        isDev: Boolean(player.isDev),
        state: buildPublicRoomState(room),
      });
      scheduleBroadcast(room);
      return;
    }

    // 3. 玩家移動（每秒最多 2 次限速；劇場演出／對戰／投票期間強制鎖定移動）
    if (msg.type === 'player_move' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;

      if (room.phase === 'cutscene' || room.phase === 'battle' || room.phase === 'voting' || room.phase === 'act_complete' || room.phase === 'ended') {
        sendJson(ws, {
          type: 'toast',
          tone: 'info',
          text: '🎬 劇情演出／談判對戰或投票中，角色移動暫時鎖定！',
        });
        return;
      }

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
      const walkable = getActWalkableSet(room.act, room.unlockedGates, room.sealedZones);
      if (walkable.has(`${nc},${nr}`)) {
        player.moveTimestamps.push(now);
        player.c = nc;
        player.r = nr;
        if (typeof msg.yaw === 'number' && Number.isFinite(msg.yaw)) {
          player.yaw = msg.yaw;
        }
        player.lastMoveAt = now;
        scheduleBroadcast(room);
      } else {
        sendJson(ws, { type: 'bump_wall', c: nc, r: nr });
      }
      return;
    }

    // 3b. 手機端第一人稱視角轉向同步（Minecraft 觸控轉頭）
    if (msg.type === 'player_turn' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      if (typeof msg.yaw === 'number' && Number.isFinite(msg.yaw)) {
        player.yaw = msg.yaw;
        player.lastActiveAt = now;
        if (player.status === 'sleeping') player.status = 'active';
        scheduleBroadcast(room);
      }
      return;
    }

    // 4. 玩家互動 / 拾取 / 檢查寶箱 / 踩點觸發（支援 3D 物件直點指定 nodeId）
    if (msg.type === 'player_interact' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      const preferredNodeId = msg.nodeId ? String(msg.nodeId).slice(0, 64) : null;
      handlePlayerInteract(room, player, ws, preferredNodeId);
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

    // 6b. 單人試玩模式或測試帳號（leoopp）即時切換職能
    if (msg.type === 'player_switch_role' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      if (countActiveHumans(room) > 1 && !player.isDev) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: '全班多人進行中，請與對應職能的同學協力合作！（僅測試帳號 leoopp 可跨職能切換）' });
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

    // 6c-0. 技術壁壘與實戰工坊挑戰（答對商業／工程情境題才習得真實能力，疊加 Boss 談判攻防）
    if (msg.type === 'player_skill_challenge' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      ensureRoomCorporateState(room);
      ensurePlayerCorporateFields(player);

      if (now - (player.lastDrillAt || 0) < 1200) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: '正在檢核技術方案，請等 1 秒再作答！' });
        return;
      }
      const challengeId = String(msg.challengeId || '');
      const ch = TECH_MASTERY_CHALLENGES.find((item) => item.id === challengeId);
      if (!ch) return;
      if ((room.act || 1) < ch.act && !player.isDev) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: `⏳ 《${ch.badge}》需推進至第 ${ch.act} 幕才會開放實戰演練！` });
        return;
      }
      if (player.completedDrills.has(ch.id)) {
        sendJson(ws, { type: 'toast', tone: 'good', text: `✅ 你已經掌握【${ch.skillName}】！` });
        return;
      }

      player.lastDrillAt = now;
      player.lastActiveAt = now;
      if (player.status === 'sleeping') player.status = 'active';

      const picked = Number(msg.choiceIndex);
      if (picked === ch.correctIndex) {
        player.completedDrills.add(ch.id);
        player.learnedSkills.add(ch.skillId);
        player.techMoat = (player.techMoat || 1) + 1;
        player.cash = (player.cash || 0) + 4;
        applyMetricsDelta(room, { product: 2, survival: 1 });
        updateStockPrices(room);
        recordAttendanceEvent(room, player, 'skill');
        pushNewsTicker(room, `🎓 【技術工坊破關】${player.nickname} 攻克《${ch.badge}》，習得【${ch.skillName}】！`);
        pushLog(room, `🔧 ${player.nickname} 實戰演練通過《${ch.badge}》→ 習得【${ch.skillName}】（Boss 談判永久 +12% 說服火力！）`, 'act');
        sendJson(ws, {
          type: 'skill_drill_result',
          ok: true,
          challengeId: ch.id,
          skillId: ch.skillId,
          skillName: ch.skillName,
          message: `✅ 決策正確！${ch.lesson}`,
        });
        broadcastRoom(room, true);
      } else {
        recordAttendanceEvent(room, player, 'interact');
        sendJson(ws, {
          type: 'skill_drill_result',
          ok: false,
          challengeId: ch.id,
          message: `⚠️ 這個方案過於妥協或忽略真實限制！提示：從「${ch.badge}」核心原則再試一次。`,
        });
      }
      return;
    }

    // 6c-1. 商業槓桿與技術突破訓練（依層數遞減 + 技術壁壘與試錯次數疊加拉高成功率）
    if (msg.type === 'player_train_leverage' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      ensureRoomCorporateState(room);
      ensurePlayerCorporateFields(player);

      const curLv = player.leverageLevel || 0;
      if (curLv >= 10) {
        sendJson(ws, { type: 'toast', tone: 'good', text: '你已站上《+10 蘋果生態典範》滿層頂點！' });
        return;
      }
      const nextTier = LEVERAGE_TIERS[curLv + 1];
      const discount = (player.techMoat || 1) >= 2 ? 0.75 : 1.0;
      const cost = Math.max(2, Math.round(nextTier.costCash * discount));
      if (player.cash < cost) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: `營運賭注資金不足（需要 $${cost}M）！先去談融資、買股或合作籌款。` });
        return;
      }

      const moatBonus = Math.min(16, (player.techMoat || 1) * 4);
      const streakBonus = Math.min(30, player.trainStreakBonus || 0);
      const effectiveRate = Math.min(98, Math.round((nextTier.ratePct + moatBonus + streakBonus) * 10) / 10);

      player.cash -= cost;
      player.lastActiveAt = now;
      const rollPct = Math.random() * 100;
      const succeeded = rollPct < effectiveRate;

      if (succeeded) {
        player.leverageLevel = nextTier.level;
        player.valuationMult = nextTier.mult;
        player.trainStreakBonus = 0;
        if (nextTier.level >= 2) player.techMoat = (player.techMoat || 1) + 1;
        applyMetricsDelta(room, { product: 2, survival: nextTier.level >= 3 ? 2 : 1 });
        updateStockPrices(room);
        applyDualImpact(room, nextTier.level * 3, 0);
        pushNewsTicker(room, `🚀 【估值質變】${player.nickname} 突破成【${nextTier.title}】（商業槓桿 ${nextTier.mult}x）！`);
        pushLog(room, `⚡ ${player.nickname} 突破商業槓桿 Lv.${nextTier.level}（疊加後 ${effectiveRate}% 成功）→ ${nextTier.perk}`, 'act');

        const elapsedSec = room.gameStartedAt ? Math.floor((now - room.gameStartedAt) / 1000) : 0;
        const immSec = (GAME_MODES[room.gameMode] || GAME_MODES['15min']).immunityAtSec;
        if (nextTier.level >= 8 && elapsedSec < immSec) {
          triggerPreFiveMiracle(room, player);
        }
        sendJson(ws, {
          type: 'train_result',
          ok: true,
          level: nextTier.level,
          title: nextTier.title,
          mult: nextTier.mult,
          ratePct: effectiveRate,
          message: `突破成功（疊加成功率 ${effectiveRate}%）！晉升【${nextTier.title}】（實質槓桿 ${nextTier.mult}x）`,
        });
      } else {
        const failMsg = FAIL_FLAVORS[Math.floor(Math.random() * FAIL_FLAVORS.length)];
        player.trainStreakBonus = Math.min(30, (player.trainStreakBonus || 0) + 6);
        if (curLv >= 6 && Math.random() < 0.35) {
          player.leverageLevel = curLv - 1;
          player.valuationMult = LEVERAGE_TIERS[player.leverageLevel].mult;
        }
        applyDualImpact(room, 0, 4);
        pushNewsTicker(room, `💸 【研發試錯學習】${player.nickname}：${failMsg}`);
        sendJson(ws, {
          type: 'train_result',
          ok: false,
          level: player.leverageLevel,
          ratePct: effectiveRate,
          streakBonus: player.trainStreakBonus,
          message: `突破失敗（本次 ${effectiveRate}%）！${failMsg}（已疊加試錯學習 +6% → 下回累積 +${player.trainStreakBonus}%）`,
        });
      }
      broadcastRoom(room, true);
      return;
    }

    // 6c-2. 簡明 3 檔股市與融資交易（含內線交易稽核風控）
    if (msg.type === 'player_stock_trade' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      ensureRoomCorporateState(room);
      ensurePlayerCorporateFields(player);

      if (player.tradeFreezeUntil > now) {
        const sec = Math.ceil((player.tradeFreezeUntil - now) / 1000);
        sendJson(ws, { type: 'toast', tone: 'error', text: `⚖️ 你目前因 SEC 稽核停權交易中（剩 ${sec} 秒）！` });
        return;
      }

      const ticker = String(msg.ticker || '');
      const act = msg.side === 'sell' ? 'sell' : 'buy';
      const stockState = room.stocks[ticker];
      if (!stockState || !STOCK_MARKETS[ticker]) return;

      const unlockAct = STOCK_MARKETS[ticker].unlockAct || 1;
      if ((room.act || 1) < unlockAct && !player.isDev) {
        sendJson(ws, {
          type: 'toast',
          tone: 'warn',
          text: `⏳ ${STOCK_MARKETS[ticker].name} 需推進至第 ${unlockAct} 幕歷史事件才會正式掛牌解鎖！`,
        });
        return;
      }

      const unitPrice = stockState.price;
      const isSuspectInsider = now - (player.recentInsiderTipAt || 0) < 45_000;

      if (act === 'buy') {
        if (player.cash < unitPrice) {
          sendJson(ws, { type: 'toast', tone: 'warn', text: `現金不足（購買 1 單位 ${ticker} 需 $${unitPrice}M）` });
          return;
        }
        player.cash -= unitPrice;
        player.portfolio[ticker] = (player.portfolio[ticker] || 0) + 1;
        if (ticker === 'AAPL') player.boardEquity = Math.min(45, (player.boardEquity || 8) + 2);
        if (isSuspectInsider) {
          player.auditRisk += 2;
          pushNewsTicker(room, `🕵️ 【異動追蹤】剛開完高層私聊後，有人大筆買進 ${ticker}……`);
        }
        sendJson(ws, {
          type: 'toast',
          tone: isSuspectInsider ? 'warn' : 'good',
          text: isSuspectInsider
            ? `已買入 1 股 ${ticker}（$${unitPrice}M）｜⚠ 偵測到疑似內線時點下單，請提防同儕舉報！`
            : `已買入 1 股 ${ticker}（$${unitPrice}M），股權話語權提升！`,
        });
      } else {
        if ((player.portfolio[ticker] || 0) <= 0) {
          sendJson(ws, { type: 'toast', tone: 'warn', text: `手上沒有 ${ticker} 部位可賣出！` });
          return;
        }
        player.portfolio[ticker] -= 1;
        player.cash += unitPrice;
        if (ticker === 'AAPL') player.boardEquity = Math.max(2, (player.boardEquity || 8) - 2);
        if (isSuspectInsider) player.auditRisk += 2;
        sendJson(ws, { type: 'toast', tone: 'good', text: `已賣出 1 股 ${ticker}，回收現金 $${unitPrice}M！` });
      }
      player.lastActiveAt = now;
      scheduleBroadcast(room);
      return;
    }

    // 6c-3. 手機企業訊息系統（私聊 + 傳送 GPS 實時定位卡片 📍）
    if (msg.type === 'player_send_dm' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      ensureRoomCorporateState(room);
      ensurePlayerCorporateFields(player);

      if (player.frozenUntil > now) {
        sendJson(ws, { type: 'toast', tone: 'error', text: '冷凍期間無法傳送私人定位訊息。' });
        return;
      }

      const toUid = String(msg.toUid || 'all');
      const shareLocation = Boolean(msg.shareLocation);
      const cleanText = String(msg.text || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!cleanText && !shareLocation) return;
      if (containsProfanity(cleanText)) {
        sendJson(ws, { type: 'toast', tone: 'error', text: '請保持企業專業對話，勿輸入不當字詞！' });
        return;
      }

      const actDef = ACTS[room.act];
      const currentRoom = actDef?.rooms?.find((rm) => {
        const [c1, r1, c2, r2] = rm.rect;
        return player.c >= c1 && player.c <= c2 && player.r >= r1 && player.r <= r2;
      });
      const zoneLabel = currentRoom?.label || `ACT ${room.act} 座標`;
      const targetPlayer = toUid !== 'all' ? room.players.get(toUid) : null;

      const pin = shareLocation
        ? {
            id: crypto.randomBytes(3).toString('hex'),
            fromUid: player.uid,
            fromName: player.nickname,
            fromRole: player.role,
            toUid,
            toName: targetPlayer ? targetPlayer.nickname : '全員廣播',
            act: room.act,
            c: player.c,
            r: player.r,
            zoneLabel,
            at: now,
          }
        : null;

      if (pin) {
        room.locationPins.unshift(pin);
        if (room.locationPins.length > 20) room.locationPins.length = 20;
      }

      const dmPayload = {
        type: 'dm_received',
        dm: {
          id: crypto.randomBytes(4).toString('hex'),
          fromUid: player.uid,
          fromName: player.nickname,
          fromRole: player.role,
          toUid,
          toName: targetPlayer ? targetPlayer.nickname : '全公司群組',
          text: cleanText || (pin ? `📍 我目前在【${zoneLabel} (${player.c},${player.r})】，快來會合！` : ''),
          pin,
          at: now,
        },
      };

      for (const client of wss.clients) {
        if (client.readyState !== 1 || client.roomCode !== room.code) continue;
        if (toUid === 'all' || client.uid === player.uid || client.uid === toUid || client.isHost) {
          sendJson(client, dmPayload);
        }
      }
      if (pin) {
        pushLog(room, `📍 ${player.nickname} 傳送即時衛星定位給 ${pin.toName}：${zoneLabel}`, 'info');
      }
      player.lastActiveAt = now;
      scheduleBroadcast(room);
      return;
    }

    // 6c-4. 多人商業合作（玩家對玩家資金互助 / 股權聯手 / 技術授權共享）
    if (msg.type === 'player_coop_deal' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      ensureRoomCorporateState(room);
      ensurePlayerCorporateFields(player);

      const target = room.players.get(String(msg.targetUid || ''));
      if (!target || target.uid === player.uid) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: '請選擇另一位同房股東作為合作對象！' });
        return;
      }
      ensurePlayerCorporateFields(target);

      const kind = String(msg.kind || 'fund_cash');
      let summary = '';
      if (kind === 'fund_cash') {
        if (player.cash < 10) {
          sendJson(ws, { type: 'toast', tone: 'warn', text: '現金不足 $10M，無法注資隊友！' });
          return;
        }
        player.cash -= 10;
        target.cash += 12; // 協同綜效額外 +2M
        applyMetricsDelta(room, { survival: 2 });
        applyDualImpact(room, 6, 0);
        summary = `${player.nickname} 與 ${target.nickname} 簽署【聯合注資協議】（對方獲 $12M 現金流、存活率 +2）`;
      } else if (kind === 'share_tech') {
        if ((player.techMoat || 1) < 2) {
          sendJson(ws, { type: 'toast', tone: 'warn', text: '需至少技術壁壘 Lv.2 才能合法交叉授權技術！' });
          return;
        }
        target.techMoat = (target.techMoat || 1) + 1;
        player.cash += 6;
        applyMetricsDelta(room, { product: 2 });
        applyDualImpact(room, 8, 0);
        summary = `${player.nickname} 合法授權技術給 ${target.nickname}（對方技術壁壘 +1、產品力 +2、自身獲 $6M）`;
      } else if (kind === 'pool_equity') {
        const pooled = (player.boardEquity || 0) + (target.boardEquity || 0);
        player.boardEquity = Math.min(45, player.boardEquity + 2);
        target.boardEquity = Math.min(45, target.boardEquity + 2);
        applyMetricsDelta(room, { team: 3 });
        room.battleModifiers.bonusDmgPct = Math.min(45, (room.battleModifiers.bonusDmgPct || 0) + 10);
        room.battleModifiers.notes.push('董事聯手(+10%談判火力)');
        summary = `${player.nickname} 🤝 ${target.nickname} 達成【董事一致行動協議】（團隊 +3、Boss 戰全隊傷害 +10%、合計股權 ${pooled + 4}%！）`;
      }
      player.didCoop = true;
      target.didCoop = true;
      room.coopDeals.unshift({ id: crypto.randomBytes(3).toString('hex'), summary, at: now });
      if (room.coopDeals.length > 12) room.coopDeals.length = 12;
      pushNewsTicker(room, `🤝 【企業協作】${summary}`);
      pushLog(room, `🤝 ${summary}`, 'good');
      sendJson(ws, { type: 'toast', tone: 'good', text: `已達成合作：${summary}` });
      broadcastRoom(room, true);
      return;
    }

    // 6c-5. 法規與監管機制：舉報疑似內線交易／違規套利
    if (msg.type === 'player_report_violation' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      ensureRoomCorporateState(room);
      const target = room.players.get(String(msg.targetUid || ''));
      if (!target || target.uid === player.uid) return;
      ensurePlayerCorporateFields(target);

      if ((target.auditRisk || 0) >= 2) {
        target.auditRisk = 0;
        target.tradeFreezeUntil = now + 45_000;
        const fine = Math.min(target.cash, 15);
        target.cash -= fine;
        player.cash += 8;
        applyMetricsDelta(room, { team: 4, survival: 4 });
        room.battleModifiers.shieldDelta = Math.max(-1, (room.battleModifiers.shieldDelta || 0) - 1);
        room.battleModifiers.notes.push('SEC 肅清內線(-1對手盾)');
        applyDualImpact(room, 4, 8);
        pushNewsTicker(room, `⚖️ 【法規懲處快報】${player.nickname} 舉報 ${target.nickname} 內線交易成立！對手談判盾 -1、凍資停權 45 秒！`);
        pushLog(room, `⚖️ SEC 合規稽核成立！${target.nickname} 遭停權交易 45 秒並罰款 $${fine}M（對手護盾 -1）！`, 'warn');
        if (
          !player.authority &&
          (player.auditRisk || 0) === 0 &&
          (player.eggsFound?.size || 0) >= 1 &&
          !room.authorityOwners.board_veto
        ) {
          grantAuthority(room, player, 'board_veto', '零違規紀錄下揭露內線弊案並解鎖企業彩蛋而覺醒');
        }
        sendJson(ws, { type: 'toast', tone: 'good', text: `舉報成功！合規獎金 +$8M，對方已被強制停權！` });
      } else {
        player.cash = Math.max(0, player.cash - 4);
        sendJson(ws, { type: 'toast', tone: 'warn', text: `查無違法證據！誣告遭罰企業律師費 $4M。` });
      }
      broadcastRoom(room, true);
      return;
    }

    // 6c-6. 讓渡唯一權能（每人僅能持有 1 個權能）
    if (msg.type === 'player_transfer_authority' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player || !player.authority) return;
      const target = room.players.get(String(msg.targetUid || ''));
      if (!target || target.uid === player.uid) return;
      const authId = player.authority;
      player.authority = null;
      grantAuthority(room, target, authId, `由 ${player.nickname} 主動讓渡交棒`);
      broadcastRoom(room, true);
      return;
    }

    // 6c-7. 自主 AI NPC 雙軌對話（選項＋自由打字｜嚴格職權沙盒＋完全隱匿陰暗面）
    if (msg.type === 'player_npc_talk' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      ensureRoomCorporateState(room);
      ensurePlayerCorporateFields(player);

      if (now - (player.lastNpcAt || 0) < 2200) {
        sendJson(ws, { type: 'toast', tone: 'warn', text: '對方正在消化你的發言，請等 2 秒再繼續！' });
        return;
      }
      const npcId = String(msg.npcId || 'board');
      if (!NPC_HIDDEN_PROFILES[npcId]) return;

      const optObj = msg.optionId ? NPC_QUICK_OPTIONS.find((o) => o.id === msg.optionId) : null;
      const rawText = String(msg.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      const finalInput = rawText || optObj?.label || '';
      if (!finalInput) return;

      player.lastNpcAt = now;
      player.lastActiveAt = now;
      if (player.status === 'sleeping') player.status = 'active';

      const memKey = `${npcId}:${player.uid}`;
      if (!room.npcMemories.has(memKey)) {
        room.npcMemories.set(memKey, { trust: 0, suspicion: 0, betrayalMeter: 0, history: [] });
      }
      const mem = room.npcMemories.get(memKey);
      const elapsedSec = room.gameStartedAt ? Math.floor((now - room.gameStartedAt) / 1000) : 0;

      if (now - (room.aiQuota?.windowStartedAt || 0) > 60_000) {
        room.aiQuota = { windowStartedAt: now, usedInWindow: 0, totalUsed: room.aiQuota?.totalUsed || 0 };
      }
      const isHighStakesTurn =
        room.phase === 'battle' ||
        (room.act || 1) >= 2 ||
        finalInput.length >= 12 ||
        mem.history.length >= 4 ||
        Boolean(player.isDev);
      const aiQuotaAllowed = isHighStakesTurn && (room.aiQuota?.usedInWindow || 0) < 24;
      recordAttendanceEvent(room, player, 'interact');

      evaluateNpcTurn({
        npcId,
        player: {
          uid: player.uid,
          name: player.nickname,
          roleName: ROLES[player.role]?.name || player.role,
          valuationMult: player.valuationMult || 1,
          techMoat: player.techMoat || 1,
          boardEquity: player.boardEquity || 8,
          cash: player.cash || 35,
          auditRisk: player.auditRisk || 0,
        },
        playerText: finalInput,
        optionId: optObj?.id || (String(msg.optionId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || null),
        roomContext: {
          act: room.act || 1,
          elapsedSec,
          gameMode: room.gameMode,
          immunityActive: Boolean(room.immunityActive && !room.miracleTriggered),
          trendLabel: (ERA_TRENDS[room.act] || ERA_TRENDS[1]).name,
          storyBeatTitle: room.storyBeat?.title || '',
          aiQuotaAllowed,
        },
        npcMemory: mem,
        history: mem.history,
      })
        .then((res) => {
          if (String(res.engine || '').startsWith('gemini:')) {
            room.aiQuota.usedInWindow = (room.aiQuota.usedInWindow || 0) + 1;
            room.aiQuota.totalUsed = (room.aiQuota.totalUsed || 0) + 1;
          }
          mem.trust = Math.max(-50, Math.min(50, mem.trust + (res.trustDelta || 0)));
          mem.suspicion = Math.max(0, Math.min(100, mem.suspicion + (res.suspicionDelta || 0)));
          mem.betrayalMeter = Math.max(0, Math.min(100, mem.betrayalMeter + (res.betrayalDelta || 0)));
          mem.history.push({ from: 'player', text: finalInput });
          mem.history.push({ from: 'npc', text: res.publicReply });
          if (mem.history.length > 14) mem.history.splice(0, mem.history.length - 14);

          const publicEffect = executeNpcCorporateAction(room, npcId, player, res.chosenAction);
          if (!player.npcChats[npcId]) player.npcChats[npcId] = [];
          player.npcChats[npcId].push(
            { from: 'player', text: finalInput, at: Date.now() },
            { from: 'npc', text: res.publicReply, effectText: publicEffect, mood: res.mood, at: Date.now() }
          );
          if (player.npcChats[npcId].length > 20) {
            player.npcChats[npcId].splice(0, player.npcChats[npcId].length - 20);
          }

          // 若玩家以深層理解（解鎖彩蛋＋技術壁壘＋商業洞察）與 NPC 達成關鍵共識且未持有權能，才觸發稀缺隱藏彩蛋覺醒（全場限少數人）
          const playerEggsCount = player.eggsFound ? player.eggsFound.size : 0;
          if (
            !player.authority &&
            room.immunityActive &&
            (player.techMoat || 1) >= 3 &&
            playerEggsCount >= 1 &&
            mem.trust >= 18 &&
            !room.authorityOwners.reality_anchor
          ) {
            grantAuthority(room, player, 'reality_anchor', '看破高層算計與 5 分鐘免疫規則並築起技術壁壘而覺醒');
          } else if (
            !player.authority &&
            player.didCoop &&
            (player.auditRisk || 0) === 0 &&
            playerEggsCount >= 1 &&
            room.dualImpact.negCost >= 28 &&
            mem.trust >= 12 &&
            !room.authorityOwners.think_different
          ) {
            grantAuthority(room, player, 'think_different', '零違規跨部門合作並在雙極危機中達成停損共識而覺醒');
          } else if (
            !player.authority &&
            npcId === 'gates' &&
            (player.portfolio?.AAPL || 0) > 0 &&
            (player.portfolio?.NEXT_PIXAR || 0) > 0 &&
            (player.techMoat || 1) >= 3 &&
            mem.trust >= 10 &&
            !room.authorityOwners.single_track_license
          ) {
            grantAuthority(room, player, 'single_track_license', '跨足 AAPL 與 NeXT/Pixar 雙邊生態並與比爾蓋茨達成對等授權而覺醒');
          }

          // 陰暗面永遠鎖死於後端秘密時間線，直到結局黑箱大公開！
          room.npcSecretTimeline.push({
            at: Date.now(),
            act: room.act,
            elapsedSec,
            npcId,
            npcName: NPC_PUBLIC_CAST[npcId]?.name || npcId,
            actorName: player.nickname,
            playerSaid: finalInput,
            publicReply: res.publicReply,
            chosenAction: res.chosenAction,
            privateThought: res.privateThought,
            isLie: Boolean(res.isLie),
            betrayalTriggered: Boolean(res.betrayalTriggered),
          });
          if (room.npcSecretTimeline.length > 40) room.npcSecretTimeline.shift();

          // 回給玩家手機的訊息嚴格只含表層台詞與表面影響，絕不含任何陰暗面欄位！
          if (ws.readyState === 1) {
            sendJson(ws, {
              type: 'npc_reply',
              npcId,
              publicReply: res.publicReply,
              mood: res.mood,
              effectText: publicEffect,
              history: player.npcChats[npcId],
            });
          }

          // 若有測試者帳號 leoopp 在線，僅私下推給 leoopp 除錯檢視用（一般學生完全收不到）
          for (const client of wss.clients) {
            if (client.readyState === 1 && client.roomCode === room.code && client.uid) {
              const pCli = room.players.get(client.uid);
              if (pCli?.isDev) {
                sendJson(client, { type: 'dev_debug_secrets', timeline: room.npcSecretTimeline.slice(-10) });
              }
            }
          }

          scheduleBroadcast(room);
        })
        .catch(() => {
          if (ws.readyState === 1) {
            sendJson(ws, { type: 'toast', tone: 'warn', text: '對方暫時未回應，請再試一次。' });
          }
        });
      return;
    }

    // 6c-8. 開發者／測試帳號專屬控制指令（需 studentId === 'leoopp' 驗證通過）
    if (msg.type === 'dev_command' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player || !player.isDev) {
        sendJson(ws, { type: 'toast', tone: 'error', text: '無測試管理權限！請使用 leoopp 登入。' });
        return;
      }
      ensureRoomCorporateState(room);
      ensurePlayerCorporateFields(player, true);

      const cmd = String(msg.cmd || '');
      if (cmd === 'set_stats') {
        if (typeof msg.cash === 'number') player.cash = Math.max(0, Math.min(9999, Math.round(msg.cash)));
        if (typeof msg.leverageLevel === 'number') {
          const lv = Math.max(0, Math.min(10, Math.round(msg.leverageLevel)));
          player.leverageLevel = lv;
          player.valuationMult = LEVERAGE_TIERS[lv]?.mult || 1;
        }
        if (typeof msg.techMoat === 'number') player.techMoat = Math.max(0, Math.min(20, Math.round(msg.techMoat)));
        if (typeof msg.boardEquity === 'number') player.boardEquity = Math.max(0, Math.min(100, Math.round(msg.boardEquity)));
        if (typeof msg.posImpact === 'number') room.dualImpact.posImpact = Math.max(0, Math.min(140, Math.round(msg.posImpact)));
        if (typeof msg.negCost === 'number') room.dualImpact.negCost = Math.max(0, Math.min(140, Math.round(msg.negCost)));
        if (typeof msg.product === 'number') room.metrics.product = clampMetric(msg.product);
        if (typeof msg.survival === 'number') room.metrics.survival = clampMetric(msg.survival);
        if (typeof msg.team === 'number') room.metrics.team = clampMetric(msg.team);
        updateStockPrices(room);
      } else if (cmd === 'grant_item' && ITEMS[msg.itemId]) {
        player.inventory.add(msg.itemId);
        room.teamInventory?.add(msg.itemId);
      } else if (cmd === 'grant_authority' && AUTHORITIES[msg.authId]) {
        grantAuthority(room, player, msg.authId, '測試帳號 leoopp 測試發放');
      } else if (cmd === 'unlock_all_progress') {
        const actDef = ACTS[room.act];
        for (const node of actDef?.nodes || []) {
          room.solvedNodes.add(node.id);
          if (node.unlocksGate) room.unlockedGates.add(node.unlocksGate);
        }
        room.actLockSeconds = 0;
        room.sealedZones.clear();
        for (const itemId of Object.keys(ITEMS)) player.inventory.add(itemId);
      } else if (cmd === 'jump_act' && [1, 2, 3].includes(Number(msg.act))) {
        resetRoomForAct(room, Number(msg.act), true);
      } else if (cmd === 'toggle_immunity') {
        if (!room.immunityActive) triggerFiveMinImmunity(room, true);
        else room.immunityActive = false;
      } else if (cmd === 'trigger_miracle') {
        triggerPreFiveMiracle(room, player);
      } else if (cmd === 'peek_secrets') {
        sendJson(ws, { type: 'dev_debug_secrets', timeline: room.npcSecretTimeline.slice(-16) });
        return;
      }
      sendJson(ws, { type: 'toast', tone: 'good', text: `🛠️ leoopp 除錯指令【${cmd}】已執行！` });
      broadcastRoom(room, true);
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

    // 6d. 學生從 RPG 道具欄使用／展示道具（對戰中自動轉化為實戰談判卡效果！）
    if (msg.type === 'player_use_item' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;

      if (player.frozenUntil > now) {
        sendJson(ws, { type: 'toast', tone: 'error', text: '冷凍期間無法使用道具！' });
        return;
      }
      const itemId = String(msg.itemId || '');
      if (room.phase === 'battle') {
        handleBattleSubmission(room, player, 'item', itemId, ws);
        return;
      }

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

      if (!room.showcasedItems) room.showcasedItems = new Set();
      let bonusText = '';
      if (!room.showcasedItems.has(itemId) && item.battleEffect?.delta) {
        room.showcasedItems.add(itemId);
        const tiny = {};
        if (item.battleEffect.delta.product) tiny.product = 1;
        if (item.battleEffect.delta.survival) tiny.survival = 1;
        if (item.battleEffect.delta.team) tiny.team = 1;
        applyMetricsDelta(room, tiny);
        bonusText = '（首度團隊解析＋1！）';
      }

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
      const effHint = item.battleEffect?.label ? ` ｜談判戰效果：${item.battleEffect.label}` : '';
      sendJson(ws, { type: 'toast', tone: 'good', text: `✨ 已展示【${item.name}】${bonusText}${effHint}` });
      scheduleBroadcast(room);
      return;
    }

    // 6e. 學生手機點選角色大螢幕表演動作（立繪即時動作同步）
    if (msg.type === 'player_action' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      if (player.frozenUntil > now) {
        sendJson(ws, { type: 'toast', tone: 'error', text: '冷凍期間無法使用角色動作！' });
        return;
      }
      if (now - (player.lastPoseAt || 0) < 1200) return;

      const act = PLAYER_ACTIONS.find((a) => a.id === msg.actionId);
      if (!act) return;
      player.lastActiveAt = now;
      player.lastInteractAt = now;
      player.lastPoseAt = now;
      if (player.status === 'sleeping') player.status = 'active';
      player.activePose = { id: act.id, label: act.label, icon: act.icon, color: act.color, at: now };
      player.lastSticker = {
        emoji: act.icon,
        iconUrl: '',
        label: act.shout,
        isItemEffect: false,
        isPose: true,
        at: now,
      };
      scheduleBroadcast(room);
      return;
    }

    // 6f. 劇情劇場中的特定職能決定選擇
    if (msg.type === 'cutscene_choice' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      handleCutsceneChoice(room, player, String(msg.choiceId || ''), ws);
      return;
    }

    // 6g. 談判／糾紛對戰回合出招（職能戰術招式或道具）
    if (msg.type === 'battle_action' && ws.uid && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.get(ws.uid);
      if (!room || !player) return;
      handleBattleSubmission(room, player, String(msg.actionKind || 'skill'), String(msg.actionId || ''), ws);
      return;
    }

    // 7. 主持人隱形控制面板指令（僅限已驗證 Host，不封 IP）
    if (msg.type === 'admin_action' && ws.roomCode) {
      if (!ws.isAuthenticatedHost) {
        sendJson(ws, {
          type: 'host_error',
          reason: '此房間目前已鎖定給原主持人帳號，請登入原帳號或點上方「🆕 開新房間」。',
        });
        return;
      }
      const room = rooms.get(ws.roomCode);
      if (!room) return;
      const action = msg.action;

      if (action === 'start_game') {
        ensureRoomCorporateState(room);
        if (msg.gameMode && GAME_MODES[msg.gameMode]) room.gameMode = msg.gameMode;
        room.gameStartedAt = now;
        room.director.lastProgressAt = now;
        resetRoomForAct(room, 1, Boolean(msg.skipIntro));
        broadcastRoom(room, true);
        return;
      }

      if (action === 'set_game_mode' && msg.gameMode && GAME_MODES[msg.gameMode]) {
        ensureRoomCorporateState(room);
        room.gameMode = msg.gameMode;
        const modeCfg = GAME_MODES[room.gameMode];
        pushLog(room, `⏱️ 主持人已切換為【${modeCfg.label}】！`, 'act');
        broadcastRoom(room, true);
        return;
      }

      if (action === 'toggle_immunity') {
        ensureRoomCorporateState(room);
        if (!room.immunityActive) triggerFiveMinImmunity(room, true);
        else {
          room.immunityActive = false;
          pushLog(room, '🛡️ 主持人已暫時解除 5 分鐘畫大餅免疫限制。', 'info');
        }
        broadcastRoom(room, true);
        return;
      }

      if (action === 'director_nudge') {
        ensureRoomCorporateState(room);
        room.director.lastProgressAt = 0; // 讓下個 250ms Tick 立即半強制推演下一步
        pushLog(room, '⏩ 主持人觸發「時代趨勢強制推演」加速全場節奏！', 'act');
        broadcastRoom(room, true);
        return;
      }

      if (action === 'advance_cutscene') {
        advanceCutscene(room, true, false);
        broadcastRoom(room, true);
        return;
      }

      if (action === 'skip_cutscene') {
        advanceCutscene(room, true, true);
        broadcastRoom(room, true);
        return;
      }

      if (action === 'resolve_battle') {
        resolveBattleRound(room, Boolean(msg.forceVictory));
        return;
      }

      if (action === 'force_role' && msg.uid && ROLES[msg.role]) {
        const p = room.players.get(msg.uid);
        if (p) {
          p.role = msg.role;
          for (const client of wss.clients) {
            if (client.uid === p.uid) {
              sendJson(client, { type: 'role_switched', role: msg.role });
            }
          }
          pushLog(room, `🪪 主持人調整 ${p.nickname} 的職位為【${ROLES[msg.role].name}】。`, 'info');
          broadcastRoom(room, true);
        }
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
        room.actLockSeconds = 0;
        const actDef = ACTS[room.act];
        for (const gid of Object.keys(actDef.walkableDef.gates)) {
          // 若是分支門只自動開北路或僅解主路以免與分支鎖定衝突，這裡保持強制全通供救援
          room.unlockedGates.add(gid);
        }
        if (room.sealedZones) room.sealedZones.clear();
        for (const node of actDef.nodes) {
          if (node.type === 'relay' || node.type === 'charge_circle' || node.type === 'branch_door') {
            room.solvedNodes.add(node.id);
          }
        }
        pushLog(room, '🗝️ 主持人啟動緊急逃生鈕：已補發鑰匙並解開本幕所有通道、分支與時間鎖！', 'act');
        broadcastRoom(room, true);
        return;
      }

      if (action === 'open_vote') {
        room.activeCutscene = null;
        room.activeBattle = null;
        room.phase = 'playing';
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
          resetRoomForAct(room, room.act + 1, Boolean(msg.skipIntro));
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
        // 依照 40% 硬體 / 25% 設計 / 20% 商策 / 15% 營運 蘋果真實比例產生模擬隊友
        const weightedCycle = [
          'hardware', 'design', 'hardware', 'strategy', 'hardware',
          'ops', 'design', 'hardware', 'strategy', 'hardware',
          'design', 'hardware', 'ops', 'strategy', 'design',
          'hardware', 'design', 'hardware', 'strategy', 'ops',
        ];
        for (let i = 0; i < count; i++) {
          const uid = 'bot_' + crypto.randomBytes(4).toString('hex');
          const role = weightedCycle[(room.bots.size + i) % weightedCycle.length];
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
            battleUsedItems: new Set(),
            lastSticker: null,
            activePose: null,
            isBot: true,
          };
          room.players.set(uid, bot);
          room.bots.add(uid);
        }
        pushLog(room, `🤖 已依蘋果職務比例（40/25/20/15）加入 ${count} 位模擬同學！`, 'info');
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
        const preservedMode = room.gameMode || '15min';
        const preservedAttendance = room.attendanceLog instanceof Map ? room.attendanceLog : new Map();
        const fresh = createRoom(room.code);
        fresh.saveHistory = preservedSaves;
        fresh.gameMode = preservedMode;
        fresh.attendanceLog = preservedAttendance;
        ensureRoomCorporateState(fresh);
        // 保留已連線的玩家並重置到第一幕
        for (const [uid, p] of room.players) {
          if (p.isBot) continue;
          const sp = assignSpawn(fresh, 1);
          p.c = sp.c;
          p.r = sp.r;
          p.yaw = 0;
          p.holdingItem = null;
          p.frozenUntil = 0;
          p.achievements = new Set();
          p.eggsFound = new Set();
          p.inventory = new Set(['turtleneck', 'idea_note']);
          p.battleUsedItems = new Set();
          p.lastSticker = null;
          p.activePose = null;
          p.status = 'active';
          p.cash = p.isDev ? 120 : 35;
          p.leverageLevel = 0;
          p.valuationMult = 1.0;
          p.techMoat = p.role === 'hardware' ? 2 : 1;
          p.boardEquity = p.role === 'ops' ? 12 : 8;
          p.authority = null;
          p.portfolio = { AAPL: 0, NEXT_PIXAR: 0, WINTEL_HEDGE: 0 };
          p.auditRisk = 0;
          p.tradeFreezeUntil = 0;
          p.npcChats = {};
          p.learnedSkills = new Set();
          p.completedDrills = new Set();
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
