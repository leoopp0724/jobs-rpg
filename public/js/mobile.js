import { GRID, ROLES, CHARACTERS, ACTS, ITEMS, STICKERS } from './game-data.js';
import { sanitizeNickname, splitGraphemes } from './profanity.js';
import { RealtimeClient } from './transport.js';
import {
  loadFirebaseClient,
  signInWithGooglePopup,
  handleFirestoreError,
  OperationType,
  isEmbeddedPreview,
} from './firebase-client.js';

const params = new URLSearchParams(location.search);
const inRoom = document.getElementById('inRoom');
if (params.get('room')) {
  inRoom.value = params.get('room').toUpperCase();
}

// 裝置綁定 Token（絕不靠 IP，用於防止同一個學號被不同手機重複冒用）
function getOrCreateDeviceToken() {
  let token = localStorage.getItem('jobs_rpg_device_token');
  if (!token) {
    token = (crypto.randomUUID ? crypto.randomUUID() : 'dev_' + Math.random().toString(36).slice(2) + Date.now());
    localStorage.setItem('jobs_rpg_device_token', token);
  }
  return token;
}

const deviceToken = getOrCreateDeviceToken();
let selectedRole = '';
let client = null;
let myUid = null;
let myRole = null;
let latestState = null;
let myPickedVote = null;
let triviaTimerId = null;
let lastBeatIdSeen = '';
let selectedItemId = 'turtleneck';

// 記憶上次進房資訊方便斷線自動填回
inRoom.value = localStorage.getItem('jobs_rpg_last_room') || inRoom.value;
document.getElementById('inStudentId').value = localStorage.getItem('jobs_rpg_last_sid') || '';
document.getElementById('inNickname').value = localStorage.getItem('jobs_rpg_last_nick') || '';

// 渲染職能選擇器
const rolePicker = document.getElementById('rolePicker');
for (const role of Object.values(ROLES)) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'role-option';
  btn.dataset.role = role.id;
  btn.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;">
      <img class="role-chibi-img" src="${role.chibiUrl || role.iconUrl}" alt="" />
      <div style="display:flex;flex-direction:column;">
        <strong style="font-size:0.86rem; display:inline-flex; align-items:center; gap:5px;">
          <span class="role-dot" style="background:${role.color}; width:8px; height:8px;"></span>
          ${role.name}
        </strong>
        <span style="font-size:0.72rem;color:var(--ink-muted);">${role.archetype}</span>
      </div>
    </div>
  `;
  btn.addEventListener('click', () => {
    const already = btn.classList.contains('selected');
    document.querySelectorAll('.role-option').forEach((el) => el.classList.remove('selected'));
    if (!already) {
      btn.classList.add('selected');
      selectedRole = role.id;
    } else {
      selectedRole = '';
    }
  });
  rolePicker.appendChild(btn);
}

// 即時字數計數
const inNickname = document.getElementById('inNickname');
const nickCounter = document.getElementById('nickCounter');
function updateNickCounter() {
  const len = splitGraphemes(inNickname.value).length;
  nickCounter.textContent = `${len}/4`;
  nickCounter.style.color = len > 4 ? 'var(--red)' : 'inherit';
}
inNickname.addEventListener('input', updateNickCounter);
updateNickCounter();

function showJoinError(msg) {
  const el = document.getElementById('joinError');
  el.textContent = msg;
  el.style.display = 'block';
}

function showToast(text, tone = 'info') {
  const bar = document.getElementById('toastBar');
  bar.className = `toast-bar ${tone}`;
  bar.textContent = text;
}

document.getElementById('btnJoin').addEventListener('click', () => {
  document.getElementById('joinError').style.display = 'none';
  const roomCode = (inRoom.value || 'JOBS01').trim().toUpperCase();
  const studentId = document.getElementById('inStudentId').value.trim();
  const nickCheck = sanitizeNickname(inNickname.value);
  if (!studentId) {
    showJoinError('請輸入學號（僅存後台防冒用，不會公開顯示）');
    return;
  }
  if (!nickCheck.ok) {
    showJoinError(nickCheck.reason);
    return;
  }

  localStorage.setItem('jobs_rpg_last_room', roomCode);
  localStorage.setItem('jobs_rpg_last_sid', studentId);
  localStorage.setItem('jobs_rpg_last_nick', nickCheck.value);

  if (client) client.close();
  client = new RealtimeClient({
    role: 'player',
    roomCode,
    onStatus: ({ state }) => {
      if (state === 'connected') {
        client.send({
          type: 'player_join',
          roomCode,
          studentId,
          nickname: nickCheck.value,
          deviceToken,
          preferredRole: selectedRole,
        });
      }
    },
    onMessage: handleServerMessage,
  });
  client.connect();
});

function handleServerMessage(msg) {
  if (msg.type === 'join_error') {
    showJoinError(msg.reason);
    return;
  }

  if (msg.type === 'joined') {
    myUid = msg.uid;
    myRole = msg.role;
    latestState = msg.state;
    document.getElementById('joinSection').style.display = 'none';
    document.getElementById('playSection').style.display = 'flex';
    const role = ROLES[myRole] || ROLES.hardware;
    document.getElementById('hdrTitle').textContent = `${msg.nickname}（${role.name}）`;
    document.getElementById('hdrSub').textContent = `房間 ${msg.roomCode} · ${role.archetype}`;
    document.getElementById('hdrBadge').textContent = role.shortTag;
    document.getElementById('hdrBadge').style.background = role.color;
    document.getElementById('hdrBadge').style.color = '#FFFFFF';
    renderAll();
    return;
  }

  if (msg.type === 'state') {
    const prevAct = latestState?.act;
    const prevPhase = latestState?.phase;
    latestState = msg.state;
    const beat = latestState.storyBeat;
    const isNewBeat = Boolean(beat?.id && beat.id !== lastBeatIdSeen);
    if (isNewBeat) lastBeatIdSeen = beat.id;

    if (latestState.phase !== 'voting' || (prevPhase !== 'voting' && latestState.phase === 'voting')) {
      myPickedVote = null;
    }
    if (isNewBeat && String(beat.badge || '').includes('讀取 RPG 存檔')) {
      myPickedVote = null;
      showToast(`💾 主持人已讀檔！回到「${beat.title}」分支點`, 'good');
    } else if (prevAct && prevAct !== latestState.act) {
      myPickedVote = null;
      showToast(`🎬 已進入第 ${latestState.act} 幕！繼續探索新地圖吧！`, 'good');
    }
    renderAll();
    return;
  }

  if (msg.type === 'toast') {
    showToast(msg.text, msg.tone || 'info');
    return;
  }

  if (msg.type === 'rate_limited') {
    showToast(msg.text, 'warn');
    return;
  }

  if (msg.type === 'bump_wall') {
    showToast('前方是牆壁或尚未解鎖的門鎖！', 'warn');
    return;
  }

  if (msg.type === 'renamed') {
    const role = ROLES[myRole] || ROLES.hardware;
    document.getElementById('hdrTitle').textContent = `${msg.nickname}（${role.name}）`;
    showToast(`主持人已將你的暱稱調整為「${msg.nickname}」`, 'warn');
    return;
  }

  if (msg.type === 'kicked') {
    alert(msg.reason || '你已被移出房間');
    location.reload();
    return;
  }

  if (msg.type === 'trivia_prompt') {
    openTriviaModal(msg);
    return;
  }

  if (msg.type === 'trivia_result') {
    closeTriviaModal();
    showToast(msg.message, msg.correct ? 'good' : 'error');
    return;
  }

  if (msg.type === 'story_card') {
    const spBox = document.getElementById('storySpeakerBox');
    const spImg = document.getElementById('storyPortrait');
    const spName = document.getElementById('storySpeakerName');
    const spRole = document.getElementById('storySpeakerRole');
    if (msg.portraitUrl && spBox && spImg) {
      spImg.src = msg.portraitUrl;
      spName.textContent = msg.speakerName || msg.title || '';
      spRole.textContent = msg.speakerRole || '';
      spBox.classList.remove('hidden');
    } else if (spBox) {
      spBox.classList.add('hidden');
    }
    document.getElementById('storyBadge').textContent = msg.badge || '線索發現';
    document.getElementById('storyTitle').textContent = msg.title;
    document.getElementById('storyBody').textContent = msg.body;
    document.getElementById('storyModal').classList.remove('hidden');
    return;
  }

  if (msg.type === 'role_switched') {
    myRole = msg.role;
    const role = ROLES[myRole] || ROLES.hardware;
    const nick = localStorage.getItem('jobs_rpg_last_nick') || '探險者';
    document.getElementById('hdrTitle').textContent = `${nick}（${role.name}）`;
    document.getElementById('hdrSub').textContent = `房間 ${latestState?.code || 'JOBS01'} · ${role.archetype}`;
    document.getElementById('hdrBadge').textContent = role.shortTag;
    document.getElementById('hdrBadge').style.background = role.color;
    showToast(`已切換職能為【${role.name}】！`, 'good');
    return;
  }

  if (msg.type === 'vote_ack') {
    myPickedVote = msg.option;
    renderVotePanel();
    showToast(`已送出選擇：選項 ${msg.option}`, 'good');
  }
}

function directionArrow(dc, dr) {
  if (Math.abs(dc) <= 1 && Math.abs(dr) <= 1) return '✋ 就在身邊';
  const v = dr < 0 ? '上' : dr > 0 ? '下' : '';
  const h = dc < 0 ? '左' : dc > 0 ? '右' : '';
  const arrows = {
    上: '⬆', 下: '⬇', 左: '⬅', 右: '➡',
    左上: '↖', 右上: '↗', 左下: '↙', 右下: '↘',
  };
  const label = v + h;
  return `${arrows[label] || '🧭'} 往${label} (${Math.abs(dc) + Math.abs(dr)}步)`;
}

function renderMissionCompass(me) {
  const textEl = document.getElementById('missionText');
  const dirEl = document.getElementById('missionDir');
  if (!textEl || !dirEl) return;

  if (latestState.phase === 'lobby') {
    textEl.textContent = '⏳ 等待大螢幕主持人按下「開始遊戲並自動錄影」…';
    dirEl.textContent = '';
    return;
  }
  if (latestState.phase === 'voting') {
    textEl.textContent = '🗳️ 全班投票進行中！請在下方選擇 A 或 B';
    dirEl.textContent = '';
    return;
  }
  if (latestState.phase === 'act_complete') {
    textEl.textContent = `✅ 第 ${latestState.act} 幕完成！請在電腦右側點「⏭ 下一幕＋分段存檔」`;
    dirEl.textContent = '';
    return;
  }
  if (latestState.phase === 'ended') {
    textEl.textContent = `🏁 結局達成：${latestState.ending?.title || '探索完成'}`;
    dirEl.textContent = '';
    return;
  }

  const actDef = ACTS[latestState.act];
  const solved = new Set(latestState.solvedNodes || []);
  const unlocked = new Set(latestState.unlockedGates || []);

  // 找下一個主線目標
  let targetNode = null;
  let customMsg = '';

  if (me.holdingItem) {
    targetNode = actDef.nodes.find((n) => n.type === 'relay' && !solved.has(n.id));
    if (targetNode) customMsg = `🎯 把道具交給「${targetNode.title}」`;
  }
  if (!targetNode) {
    // 若有未開鎖的門，優先找能解鎖該門的機關（接力、寶箱、集氣光圈）
    const pick = actDef.nodes.find(
      (n) => n.type === 'pickup' && !solved.has(n.id) && !(latestState.deliveredItems || []).includes(n.itemId)
    );
    const relay = actDef.nodes.find((n) => n.type === 'relay' && !solved.has(n.id));
    const gateChest = actDef.nodes.find((n) => n.type === 'trivia_chest' && n.unlocksGate && !unlocked.has(n.unlocksGate));
    const charge = actDef.nodes.find((n) => n.type === 'charge_circle' && !solved.has(n.id));
    const portal = actDef.nodes.find((n) => n.type === 'act_portal');

    if (pick && (!pick.requiredRole || pick.requiredRole === me.role || latestState.soloMode)) {
      targetNode = pick;
      customMsg = `🎯 拾取「${pick.itemLabel}」`;
    } else if (relay && (latestState.deliveredItems || []).length > 0) {
      targetNode = relay;
      customMsg = `🎯 等待／協助組裝檯`;
    } else if (gateChest && (unlocked.has('gate1') || latestState.act !== 1)) {
      targetNode = gateChest;
      customMsg = `🎯 開啟「${gateChest.title}」解鎖大門`;
    } else if (charge) {
      targetNode = charge;
      customMsg = `⚡ 站進「${charge.title}」5秒集氣`;
    } else if (portal) {
      targetNode = portal;
      customMsg = `🗳️ 前往「${portal.title}」觸發本幕投票`;
    }
  }

  if (targetNode) {
    textEl.textContent = customMsg;
    dirEl.textContent = directionArrow(targetNode.c - me.c, targetNode.r - me.r);
  } else {
    textEl.textContent = '🧭 自由探索寶箱與隱藏彩蛋！';
    dirEl.textContent = '';
  }
}

function renderSoloRoleBar(me) {
  const bar = document.getElementById('soloRoleBar');
  const box = document.getElementById('soloRoleBtns');
  if (!bar || !box) return;
  if (!latestState.soloMode) {
    bar.style.display = 'none';
    return;
  }
  bar.style.display = 'block';
  box.innerHTML = '';
  for (const role of Object.values(ROLES)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm';
    btn.style.borderColor = role.color;
    if (me.role === role.id) {
      btn.style.background = role.color;
      btn.style.color = '#FFFFFF';
    }
    btn.innerHTML = `<img class="ui-icon-sm" src="${escapeHtml(role.iconUrl)}" alt="" /> ${escapeHtml(role.shortTag)}`;
    btn.addEventListener('click', () => {
      client?.send({ type: 'player_switch_role', role: role.id });
    });
    box.appendChild(btn);
  }
}

function renderAll() {
  if (!latestState || !myUid) return;
  const me = latestState.players?.find((p) => p.uid === myUid);
  if (!me) return;

  if (me.status === 'frozen') {
    showToast('🧊 你目前被主持人冷凍 30 秒，請稍候再操作。', 'error');
  } else if (me.status === 'sleeping') {
    showToast('💤 超過 45 秒未操作已進入省電睡眠（不計入投票），按任意方向鍵立即喚醒！', 'warn');
  }

  const heldBadge = document.getElementById('heldBadge');
  const heldItemObj = me.holdingItem ? ITEMS[me.holdingItem] : null;
  if (me.holdingItem && heldItemObj) {
    heldBadge.innerHTML = `<img class="ui-icon-sm" src="${escapeHtml(heldItemObj.iconUrl)}" alt="" /> 持有：${escapeHtml(heldItemObj.name)}`;
  } else if (me.holdingItem) {
    heldBadge.textContent = `持有：${me.holdingItem}`;
  } else {
    heldBadge.innerHTML = `<img class="ui-icon-sm" src="/assets/icons/ui_backpack.png" alt="" /> 空手`;
  }

  renderMissionCompass(me);
  renderSoloRoleBar(me);
  renderFogGrid(me);
  renderVotePanel();
  renderInventory(me);
  renderChatPanel();
  renderAchievements(me);
}

// 渲染 5×5 戰爭迷霧局部視野（玩家居中）
function renderFogGrid(me) {
  const actDef = ACTS[latestState.act];
  document.getElementById('actMiniLabel').textContent = `${actDef.code}｜5×5 局部視野 (${me.c},${me.r})`;

  const unlocked = new Set(latestState.unlockedGates || []);
  const solved = new Set(latestState.solvedNodes || []);
  const walkable = new Set(actDef.walkableDef.base);
  const lockedGateCells = new Set();

  for (const [gid, cells] of Object.entries(actDef.walkableDef.gates)) {
    if (unlocked.has(gid)) {
      for (const k of cells) walkable.add(k);
    } else {
      for (const k of cells) lockedGateCells.add(k);
    }
  }

  const fogGrid = document.getElementById('fogGrid');
  fogGrid.innerHTML = '';

  let nearbyNodeDesc = '';
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const c = me.c + dc;
      const r = me.r + dr;
      const dist = Math.max(Math.abs(dc), Math.abs(dr));
      const key = `${c},${r}`;

      const cell = document.createElement('div');
      cell.className = 'fog-cell';
      if (dist === 2) cell.classList.add('fog-outer');

      if (c < 0 || c >= GRID.COLS || r < 0 || r >= GRID.ROWS) {
        cell.classList.add('void');
        cell.textContent = '·';
        fogGrid.appendChild(cell);
        continue;
      }

      const isLocked = lockedGateCells.has(key);
      const isWalk = walkable.has(key);

      if (isLocked) {
        cell.classList.add('locked-gate');
        cell.innerHTML = `<img class="fog-icon" src="/assets/icons/node_lock.png" alt="鎖" />`;
      } else if (!isWalk) {
        cell.classList.add('wall');
      }

      // 節點圖示（使用 Nanobanana3 去背插畫與動態 Q 版 NPC）
      const node = actDef.nodes.find((n) => n.c === c && n.r === r);
      if (node) {
        const isDone = solved.has(node.id);
        const isNpc = node.type === 'npc';
        const npcChibi = isNpc ? (CHARACTERS[node.speakerId || '']?.chibiUrl || node.iconUrl) : node.iconUrl;
        if (npcChibi) {
          cell.innerHTML = `<img class="fog-icon ${isNpc ? 'npc-sprite' : ''}" src="${escapeHtml(npcChibi)}" alt="" style="${isDone && node.type !== 'act_portal' ? (isNpc ? 'opacity:0.86;' : 'opacity:0.45;') : ''}" />` +
            (isNpc
              ? `<span class="cell-badge" style="background:${isDone ? '#2E7D5B' : '#F47742'};">${isDone ? '✓' : '!'}</span>`
              : (isDone && node.type !== 'act_portal' ? '<span class="cell-badge" style="background:#2E7D5B;">✓</span>' : ''));
        } else {
          cell.textContent = isDone && node.type !== 'act_portal' ? '✓' : node.icon;
        }
        if (Math.abs(dc) <= 1 && Math.abs(dr) <= 1 && !nearbyNodeDesc) {
          nearbyNodeDesc = `${isNpc ? '💬 ' : ''}${node.title}：${node.hint || ''}`;
        }
      }

      // 其他同學（僅顯色點與人數）
      const othersHere = (latestState.players || []).filter(
        (p) => p.uid !== myUid && p.c === c && p.r === r
      );

      if (dc === 0 && dr === 0) {
        cell.classList.add('is-me');
        const role = ROLES[me.role] || ROLES.hardware;
        cell.style.borderColor = role.color;
        cell.innerHTML = `<img class="fog-me-chibi" src="${escapeHtml(role.chibiUrl || role.iconUrl)}" alt="" />` +
          (node && node.iconUrl ? `<img class="fog-badge-img" src="${escapeHtml(node.iconUrl)}" alt="" />` : node ? `<span class="cell-badge">${node.icon}</span>` : '');
      } else if (othersHere.length > 0) {
        const dot = document.createElement('span');
        dot.className = 'cell-badge';
        dot.textContent = othersHere.length > 1 ? `${othersHere.length}人` : othersHere[0].nickname;
        cell.appendChild(dot);
      }

      // 支援點擊相鄰 1 格直接移動
      if (Math.abs(dc) + Math.abs(dr) === 1) {
        cell.style.cursor = 'pointer';
        cell.addEventListener('click', () => sendMove(dc, dr));
      }

      fogGrid.appendChild(cell);
    }
  }

  document.getElementById('nearbyHint').textContent =
    nearbyNodeDesc || '提示：只能看見周圍 2 格；全班位置與機關請抬頭看大螢幕！';
}

function renderVotePanel() {
  const panel = document.getElementById('votePanel');
  const v = latestState?.currentVote;
  if (latestState?.phase !== 'voting' || !v || !v.active) {
    panel.style.display = 'none';
    panel.dataset.renderedVoteId = '';
    return;
  }
  panel.style.display = 'flex';
  const remSec = Math.max(0, Math.ceil((v.endsAt - Date.now()) / 1000));
  if (panel.dataset.renderedVoteId === v.id) {
    const timerEl = panel.querySelector('.vote-rem-sec');
    if (timerEl) timerEl.textContent = `${remSec}s`;
    panel.querySelectorAll('.vote-opt-btn').forEach((btn) => {
      btn.classList.toggle('picked', myPickedVote === btn.dataset.optId);
    });
    return;
  }
  panel.dataset.renderedVoteId = v.id;

  const leftCh = CHARACTERS[v.leftSpeaker || ''] || null;
  const rightCh = CHARACTERS[v.rightSpeaker || ''] || null;
  const sceneHtml = v.sceneUrl
    ? `
      <div class="vote-scene-wrap">
        <img class="vote-scene-img" src="${escapeHtml(v.sceneUrl)}" alt="" />
        <div class="vote-vs-bar">
          ${leftCh ? `<img class="vote-speaker-ava" src="${escapeHtml(leftCh.portraitUrl)}" alt="${escapeHtml(leftCh.name)}" />` : '<span></span>'}
          <span class="vote-vs-pill">VS</span>
          ${rightCh ? `<img class="vote-speaker-ava" src="${escapeHtml(rightCh.portraitUrl)}" alt="${escapeHtml(rightCh.name)}" />` : '<span></span>'}
        </div>
      </div>
    `
    : '';

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <strong style="color:var(--red);font-size:0.86rem;">🗳️ ${escapeHtml(v.title)}</strong>
      <span class="mono vote-rem-sec" style="font-size:0.8rem;font-weight:800;">${remSec}s</span>
    </div>
    ${sceneHtml}
    <p style="margin:0;font-size:0.84rem;line-height:1.45;">${escapeHtml(v.prompt)}</p>
  `;
  v.options.forEach((opt, i) => {
    const b = document.createElement('button');
    b.className = 'vote-opt-btn' + (myPickedVote === opt.id ? ' picked' : '');
    b.dataset.optId = opt.id;
    const sp = i === 0 ? leftCh : rightCh;
    b.innerHTML = sp
      ? `<span style="display:flex;align-items:center;gap:8px;"><img src="${escapeHtml(sp.portraitUrl)}" style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:1.5px solid var(--ink);flex-shrink:0;" alt="" /><span>${escapeHtml(opt.label)}</span></span>`
      : escapeHtml(opt.label);
    b.addEventListener('click', () => {
      client?.send({ type: 'player_vote', option: opt.id });
    });
    panel.appendChild(b);
  });
}

function renderAchievements(me) {
  const role = ROLES[me.role] || ROLES.hardware;
  const doneSet = new Set(me.achievements || []);
  const list = document.getElementById('achList');
  document.getElementById('achProgress').textContent = `${doneSet.size}/${role.achievements.length}`;
  list.innerHTML = '';
  for (const ach of role.achievements) {
    const done = doneSet.has(ach.id);
    const div = document.createElement('div');
    div.className = 'ach-item' + (done ? ' done' : '');
    div.innerHTML = `
      <strong>${done ? '✅' : '⬜'} ${ach.title}</strong>
      <div style="color:var(--ink-muted);margin-top:2px;">${ach.desc}</div>
    `;
    list.appendChild(div);
  }
}

function openTriviaModal(msg) {
  clearInterval(triviaTimerId);
  const modal = document.getElementById('triviaModal');
  document.getElementById('triviaTitle').textContent = `📦 ${msg.title}`;
  document.getElementById('triviaQuestion').textContent = msg.trivia.question;
  const optBox = document.getElementById('triviaOptions');
  optBox.innerHTML = '';

  let left = msg.trivia.timeLimitSec || 10;
  const timerEl = document.getElementById('triviaTimer');
  timerEl.textContent = `${left}s`;

  triviaTimerId = setInterval(() => {
    left -= 1;
    timerEl.textContent = `${Math.max(0, left)}s`;
    if (left <= 0) {
      clearInterval(triviaTimerId);
      closeTriviaModal();
      showToast('超過作答時間，冷卻 5 秒後可重試！', 'warn');
    }
  }, 1000);

  msg.trivia.options.forEach((optText, idx) => {
    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.style.justifyContent = 'flex-start';
    btn.style.textAlign = 'left';
    btn.textContent = optText;
    btn.addEventListener('click', () => {
      client?.send({ type: 'trivia_answer', nodeId: msg.nodeId, optionIndex: idx });
    });
    optBox.appendChild(btn);
  });

  modal.classList.remove('hidden');
}

function closeTriviaModal() {
  clearInterval(triviaTimerId);
  document.getElementById('triviaModal').classList.add('hidden');
}

document.getElementById('btnStoryClose').addEventListener('click', () => {
  document.getElementById('storyModal').classList.add('hidden');
});

function sendMove(dc, dr) {
  if (!client) return;
  if (dc === 0 && dr === 0) {
    renderAll();
    return;
  }
  client.send({ type: 'player_move', dc, dr });
}

document.querySelectorAll('.dpad-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const dc = Number(btn.dataset.dc || 0);
    const dr = Number(btn.dataset.dr || 0);
    sendMove(dc, dr);
  });
});

document.getElementById('btnInteract').addEventListener('click', () => {
  client?.send({ type: 'player_interact' });
});

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[m]));
}

function initStickerGrid() {
  const grid = document.getElementById('stickerGrid');
  if (!grid || grid.childElementCount > 0) return;
  for (const st of STICKERS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sticker-btn';
    btn.dataset.stickerId = st.id;
    btn.innerHTML = `<img class="sticker-img" src="${escapeHtml(st.iconUrl)}" alt="" /><span class="st-label">${escapeHtml(st.label)}</span>`;
    btn.addEventListener('click', () => {
      client?.send({ type: 'player_chat', stickerId: st.id });
    });
    grid.appendChild(btn);
  }
}
initStickerGrid();

function renderInventory(me) {
  const grid = document.getElementById('inventoryGrid');
  const countEl = document.getElementById('invCountBadge');
  const imgEl = document.getElementById('invDetailImg');
  const titleEl = document.getElementById('invDetailTitle');
  const kindEl = document.getElementById('invDetailKind');
  const loreEl = document.getElementById('invDetailLore');
  const useBtn = document.getElementById('btnUseItem');
  if (!grid || !countEl) return;

  const mergedIds = Array.from(new Set([
    ...(me.holdingItem ? [me.holdingItem] : []),
    ...(me.inventory || ['turtleneck', 'idea_note']),
    ...(latestState.teamInventory || []),
  ])).filter((id) => ITEMS[id]);

  countEl.textContent = `${mergedIds.length} 件道具`;
  if (!mergedIds.includes(selectedItemId)) {
    selectedItemId = mergedIds[0] || 'turtleneck';
  }

  grid.innerHTML = '';
  for (const id of mergedIds) {
    const item = ITEMS[id];
    const isHeld = me.holdingItem === id;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'inv-item-chip' + (selectedItemId === id ? ' selected' : '') + (isHeld ? ' is-held' : '');
    chip.innerHTML = `
      <img class="item-icon" src="${escapeHtml(item.iconUrl)}" alt="" />
      <span class="inv-item-name">${escapeHtml(item.name)}${isHeld ? ' (手中)' : ''}</span>
    `;
    chip.addEventListener('click', () => {
      selectedItemId = id;
      renderInventory(me);
    });
    grid.appendChild(chip);
  }

  const active = ITEMS[selectedItemId];
  if (active && titleEl && kindEl && loreEl && useBtn) {
    if (imgEl && active.iconUrl) imgEl.src = active.iconUrl;
    titleEl.textContent = active.name;
    kindEl.textContent = me.holdingItem === active.id ? '任務手持中' : active.kind;
    loreEl.textContent = active.lore;
    useBtn.disabled = false;
  }
}

function renderChatPanel() {
  const listEl = document.getElementById('mobileChatList');
  const muteEl = document.getElementById('chatMuteStatus');
  const inEl = document.getElementById('inMobileChat');
  const sendBtn = document.getElementById('btnSendChat');
  if (!listEl) return;

  const muted = Boolean(latestState.chatMuted);
  if (muteEl) {
    muteEl.textContent = muted ? '🔇 主持人暫時禁言中' : '🟢 公開討論中';
    muteEl.style.color = muted ? 'var(--red)' : 'var(--ink-muted)';
  }
  if (inEl) {
    inEl.disabled = muted;
    inEl.placeholder = muted ? '主持人講解中，暫停發言…' : '輸入 40 字內公評或討論…';
  }
  if (sendBtn) sendBtn.disabled = muted;

  const msgs = (latestState.chatMessages || []).slice().reverse();
  if (msgs.length === 0) {
    listEl.innerHTML = '<div style="font-size:0.74rem; color:var(--ink-muted); text-align:center; padding:8px 0;">還沒有公評訊息，點上方表情貼或輸入想法聊聊！</div>';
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

document.getElementById('btnUseItem')?.addEventListener('click', () => {
  if (!selectedItemId) return;
  client?.send({ type: 'player_use_item', itemId: selectedItemId });
});

function submitMobileChat() {
  const inEl = document.getElementById('inMobileChat');
  if (!inEl) return;
  const text = inEl.value.trim();
  if (!text) return;
  client?.send({ type: 'player_chat', text });
  inEl.value = '';
}

document.getElementById('btnSendChat')?.addEventListener('click', submitMobileChat);
document.getElementById('inMobileChat')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    submitMobileChat();
  }
});

// 支援桌機/筆電測試直接用鍵盤方向鍵 / WASD / 空白鍵操作手機端
window.addEventListener('keydown', (e) => {
  if (!myUid) return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); sendMove(0, -1); }
  else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); sendMove(0, 1); }
  else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); sendMove(-1, 0); }
  else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); sendMove(1, 0); }
  else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); client?.send({ type: 'player_interact' }); }
});

// 投票倒數畫面每秒刷新
setInterval(() => {
  if (latestState?.phase === 'voting') renderVotePanel();
}, 1000);

// 個人成就雲端保存（延遲登入：點擊保存時觸發 Google 登入，並僅在登入後讀取個人成就文件）
let mobileFbUser = null;
(async function initMobileAchievementsAuth() {
  const statusEl = document.getElementById('mobileAuthStatus');
  const fallbackWrap = document.getElementById('mobileAuthFallback');
  const fallbackLink = document.getElementById('mobileAuthFallbackLink');
  if (isEmbeddedPreview()) {
    fallbackLink.href = window.location.href;
    fallbackWrap.style.display = 'block';
  }
  try {
    const { auth, db, authMod, fsMod } = await loadFirebaseClient();
    authMod.onAuthStateChanged(auth, async (user) => {
      mobileFbUser = user;
      if (!user) {
        statusEl.textContent = '登入後可保存本場個人徽章紀錄';
        return;
      }
      statusEl.textContent = `已登入：${user.displayName || user.email || '探險者'}`;
      try {
        const snap = await fsMod.getDoc(fsMod.doc(db, 'user_achievements', user.uid));
        if (snap.exists()) {
          const prevCount = (snap.data()?.achievements || []).length;
          statusEl.textContent = `已連結雲端徽章庫（已存 ${prevCount} 項）`;
        }
      } catch (err) {
        handleFirestoreError(auth, err, OperationType.GET, `user_achievements/${user.uid}`);
      }
    });

    document.getElementById('btnSaveMyAch').addEventListener('click', async () => {
      const me = latestState?.players?.find((p) => p.uid === myUid);
      if (!me) {
        showToast('請先加入房間後再保存個人成就！', 'warn');
        return;
      }
      try {
        let user = mobileFbUser || auth.currentUser;
        if (!user) {
          user = await signInWithGooglePopup();
          if (!user) return;
        }
        const payload = {
          uid: user.uid,
          nickname: String(me.nickname || '探險者').slice(0, 16),
          role: me.role || 'hardware',
          achievements: Array.from(new Set(me.achievements || [])).slice(0, 20),
          eggsFound: Array.from(new Set(me.eggsFound || [])).slice(0, 20),
          updatedAt: new Date().toISOString(),
        };
        await fsMod.setDoc(fsMod.doc(db, 'user_achievements', user.uid), payload);
        showToast('已成功保存你的職能個人成就至雲端帳號！', 'good');
      } catch (err) {
        if (err?.needsExternalBrowser) {
          fallbackLink.href = window.location.href;
          fallbackWrap.style.display = 'block';
        }
        showToast('保存失敗：' + (err.message || '請於瀏覽器完成 Google 登入'), 'error');
      }
    });
  } catch {
    statusEl.textContent = '目前僅於本場記錄成就';
  }
})();

