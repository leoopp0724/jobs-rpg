// V4 手機端整合模組：Minecraft 操控首人稱切換、NPC AI 雙軌心理戰、企業私訊+📍傳定位、層數疊加槓桿突破、簡明股市與法規合作、leoopp 開發者面板
import {
  ACTS,
  ROLES,
  ITEMS,
  LEVERAGE_TIERS,
  STOCK_MARKETS,
  CORPORATE_LAWS,
  AUTHORITIES,
  NPC_PUBLIC_CAST,
  TECH_MASTERY_CHALLENGES,
  getNpcQuickPrompts,
} from './game-data.js';
import { FirstPersonEngine } from './mobile-fp.js?v=20261222c';

export function initMobileV4(ctxHooks) {
  const {
    getClient,
    getState,
    getMyUid,
    sendMove,
    showToast,
    openStoryModal,
    escapeHtml,
  } = ctxHooks;

  let fpEngine = null;
  let activeTab = 'npc';
  let selectedNpcId = 'board';
  let selectedDmTarget = 'all';
  let selectedCoopTarget = '';
  let useClassicGrid = false;
  let dmInbox = [];
  let devSecrets = [];
  let npcChatsLocal = {};
  let lastTrainBanner = '';
  let lastSkillBanner = '';
  let selectedTechChallengeId = '';

  let isFullscreen = false;
  let isLandscapeMode = false;
  let openDrawerKey = null; // 'npc' | 'bag' | 'market' | 'msg' | 'action' | 'chat' | 'quest' | 'dev'
  let hudToastTimer = null;
  let soundMuted = false;
  const domAnchors = new Map();

  function ensureAnchor(elId) {
    const el = document.getElementById(elId);
    if (!el || domAnchors.has(elId)) return el;
    const marker = document.createComment(`slot-anchor:${elId}`);
    if (el.parentNode) {
      el.parentNode.insertBefore(marker, el);
      domAnchors.set(elId, { el, marker });
    }
    return el;
  }

  function moveElementTo(elId, container) {
    const el = ensureAnchor(elId);
    if (el && container && el.parentElement !== container) {
      container.appendChild(el);
    }
    return el;
  }

  function restoreElement(elId) {
    const entry = domAnchors.get(elId);
    if (!entry) return;
    const { el, marker } = entry;
    if (marker.parentNode && el.parentNode !== marker.parentNode) {
      marker.parentNode.insertBefore(el, marker.nextSibling);
    }
  }

  function showHudToast(text, tone = 'info') {
    const el = document.getElementById('fpHudToast');
    if (!el || !text) return;
    el.textContent = text;
    el.className = `fp-hud-toast ${tone}`;
    clearTimeout(hudToastTimer);
    hudToastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 3400);
  }

  function pulseBackpackBadge() {
    const btn = document.getElementById('fpDockBtnBag');
    if (!btn) return;
    btn.classList.remove('is-pop');
    void btn.offsetWidth;
    btn.classList.add('is-pop');
  }

  // 自動補助 leoopp 登入暱稱
  const studentIn = document.getElementById('inStudentId');
  const nickIn = document.getElementById('inNickname');
  if (studentIn && nickIn) {
    studentIn.addEventListener('input', () => {
      if (studentIn.value.trim().toLowerCase() === 'leoopp' && !nickIn.value.trim()) {
        nickIn.value = '作者';
      }
    });
  }

  function showStoryGuideModal(state, me) {
    const badgeEl = document.getElementById('storyBadge');
    const titleEl = document.getElementById('storyTitle');
    const bodyEl = document.getElementById('storyBody');
    const spBox = document.getElementById('storySpeakerBox');
    const modal = document.getElementById('storyModal');
    if (!modal || !titleEl || !bodyEl) return;
    if (spBox) spBox.classList.add('hidden');
    if (badgeEl) badgeEl.textContent = '📖 賈伯斯互動 RPG｜劇情與玩法說明';
    titleEl.textContent = me?.isDev
      ? '全部功能如何串接劇情？（含 leoopp 測試帳號說明）'
      : '全部功能如何串接主線劇情？';
    bodyEl.textContent =
      '【核心流程】全班分成硬體／設計／商策／治理四個部門，走過 1976車庫 ➔ 1986流亡與微軟談判 ➔ 2007iPhone與創新悖論審判！\n\n' +
      '1. 真 3D 物件直點拿取：看到桌上的電路板、史料寶箱或 iPod 時，可直接點擊畫面內的 3D 物件或按右下「拾取／互動」直接飛入背包！\n' +
      '2. 橫向全螢幕＆畫面內 UI：按畫面右上角「🔄 橫向」或「⛶ 全螢幕」，立刻展開掌機級橫向大視野，下方工具列可在畫面內開啟全部功能。\n' +
      '3. 🔧 技術壁壘與 NPC 心理戰：在「技能／股」解鎖實戰商業決策，在「NPC」與人物對話影響下場 Boss 戰護盾！\n' +
      (me?.isDev
        ? '\n【🛠️ 你目前是測試帳號 (leoopp)】你的主線劇情和一般同學「完全相同」，只差在起始多給 $120M 本金、看得見所有職能支線，以及多了跳幕與改數值測試鈕！'
        : '');
    modal.classList.remove('hidden');
  }

  function closeDockDrawer() {
    openDrawerKey = null;
    const backdrop = document.getElementById('fpDrawerBackdrop');
    if (backdrop) backdrop.classList.add('hidden');
    ['v4MobileDeck', 'inventoryCard', 'actionCard', 'chatCard', 'achCard', 'soloRoleBar', 'missionGuide'].forEach(restoreElement);
    document.querySelectorAll('#fpHudDock .fp-dock-btn').forEach((b) => b.classList.remove('is-active'));
  }

  function openDockDrawer(key) {
    const immersiveNow = isFullscreen || isLandscapeMode;
    if (openDrawerKey === key) {
      closeDockDrawer();
      return;
    }

    if (!immersiveNow) {
      // 嵌入模式：先對應切換/捲動至該區塊，或提示右上角全螢幕可畫面內開啟
      if (key === 'npc' || key === 'market' || key === 'msg' || key === 'dev') {
        switchTab(key);
        renderV4Panels(true);
        document.getElementById('v4MobileDeck')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else if (key === 'bag') {
        document.getElementById('inventoryCard')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else if (key === 'action') {
        document.getElementById('actionCard')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else if (key === 'chat') {
        document.getElementById('chatCard')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else if (key === 'quest') {
        document.getElementById('achCard')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      return;
    }

    // 全螢幕／橫向全螢幕模式：直接在 3D 畫面內開啟半透明 RPG 功能視窗！
    ['v4MobileDeck', 'inventoryCard', 'actionCard', 'chatCard', 'achCard', 'soloRoleBar', 'missionGuide'].forEach(restoreElement);
    openDrawerKey = key;

    const backdrop = document.getElementById('fpDrawerBackdrop');
    const titleEl = document.getElementById('fpDrawerTitle');
    const bodyEl = document.getElementById('fpDrawerBody');
    if (!backdrop || !bodyEl || !titleEl) return;

    const titles = {
      npc: '💬 NPC 多輪心理戰博弈',
      bag: '🎒 我的 RPG 道具欄',
      market: '⚡ 技能工坊 · 槓桿 · 股市協作',
      msg: '📡 團隊雷達與衛星定位集結',
      action: '🎭 大螢幕即時角色舞台動作',
      chat: '💭 全班聊天公評與表情貼',
      quest: '📜 主線任務 · 職能切換 · 成就',
      dev: '🛠️ leoopp 測試管理控制台',
    };
    titleEl.textContent = titles[key] || '🎮 RPG 遊戲面板';

    if (key === 'npc' || key === 'market' || key === 'msg' || key === 'dev') {
      switchTab(key);
      renderV4Panels(true);
      moveElementTo('v4MobileDeck', bodyEl);
    } else if (key === 'bag') {
      moveElementTo('inventoryCard', bodyEl);
    } else if (key === 'action') {
      moveElementTo('actionCard', bodyEl);
    } else if (key === 'chat') {
      moveElementTo('chatCard', bodyEl);
    } else if (key === 'quest') {
      moveElementTo('missionGuide', bodyEl);
      moveElementTo('soloRoleBar', bodyEl);
      moveElementTo('achCard', bodyEl);
    }

    document.querySelectorAll('#fpHudDock .fp-dock-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.dock === key);
    });
    backdrop.classList.remove('hidden');
  }

  function applyImmersiveLayout() {
    const stageWrap = document.getElementById('fpStageWrap');
    const dockShell = document.getElementById('fpDockShell');
    const dockEl = document.getElementById('fpHudDock');
    const modalPortal = document.getElementById('fpModalPortal');
    const btnFs = document.getElementById('btnHudFullscreen');
    const btnLs = document.getElementById('btnHudLandscape');
    if (!stageWrap) return;

    const immersiveNow = isFullscreen || isLandscapeMode;
    const portraitViewport = window.innerHeight > window.innerWidth;
    const useCssRot = Boolean(isLandscapeMode && portraitViewport);

    stageWrap.classList.toggle('is-immersive', immersiveNow);
    stageWrap.classList.toggle('is-landscape-rot', useCssRot);
    document.body.classList.toggle('is-fp-immersive', immersiveNow);

    if (immersiveNow) {
      if (dockEl && dockEl.parentElement !== stageWrap) stageWrap.appendChild(dockEl);
      if (modalPortal) {
        ['cutscenePanel', 'battlePanel', 'votePanel', 'triviaModal', 'storyModal'].forEach((id) =>
          moveElementTo(id, modalPortal)
        );
      }
      if (useClassicGrid) {
        useClassicGrid = false;
        stageWrap.classList.remove('hidden');
        document.getElementById('fogCard')?.classList.add('v4-hidden-classic');
        document.getElementById('exploreControls')?.classList.add('v4-hidden-classic');
      }
    } else {
      closeDockDrawer();
      if (dockEl && dockShell && dockEl.parentElement !== dockShell) dockShell.appendChild(dockEl);
      ['cutscenePanel', 'battlePanel', 'votePanel', 'triviaModal', 'storyModal'].forEach(restoreElement);
    }

    if (btnFs) {
      btnFs.textContent = immersiveNow ? '✖ 退出' : '⛶ 全螢幕';
      btnFs.classList.toggle('is-active', isFullscreen && !isLandscapeMode);
    }
    if (btnLs) {
      btnLs.textContent = isLandscapeMode ? '📱 直向' : '🔄 橫向';
      btnLs.classList.toggle('is-active', isLandscapeMode);
    }

    requestAnimationFrame(() => fpEngine?.syncCanvasSize());
  }

  async function toggleFullscreenMode(targetLandscape = false) {
    const stageWrap = document.getElementById('fpStageWrap');
    if (!stageWrap) return;

    if (targetLandscape) {
      isLandscapeMode = !isLandscapeMode;
      isFullscreen = isLandscapeMode;
    } else {
      if (isFullscreen || isLandscapeMode) {
        isFullscreen = false;
        isLandscapeMode = false;
      } else {
        isFullscreen = true;
        isLandscapeMode = false;
      }
    }

    try {
      if (isFullscreen || isLandscapeMode) {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen().catch(() => {});
        }
        if (isLandscapeMode && screen.orientation?.lock) {
          await screen.orientation.lock('landscape').catch(() => {});
        }
      } else {
        if (screen.orientation?.unlock) {
          try { screen.orientation.unlock(); } catch { /* ignore */ }
        }
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen().catch(() => {});
        }
      }
    } catch {
      // iOS Safari / desktop preview cleanly falls back to CSS full-screen / rotated landscape
    }

    applyImmersiveLayout();
  }

  function updateContextualInteractBtn(target, inRange) {
    const btn = document.getElementById('btnMcInteract');
    if (!btn) return;
    if (!target || target.kind !== 'node' || !target.node) {
      btn.textContent = '✋ 互動 / 拾取';
      btn.classList.remove('is-locked');
      return;
    }
    const n = target.node;
    const shortName = (n.itemLabel || n.title || '').replace(/^主線｜/, '').slice(0, 8);
    btn.classList.add('is-locked');
    if (n.type === 'npc') {
      btn.textContent = inRange ? `💬 對話 ${shortName}` : `🚶 走去問 ${shortName}`;
    } else if (n.type === 'trivia_chest') {
      btn.textContent = inRange ? `📦 開箱 ${shortName}` : `🚶 去開 ${shortName}`;
    } else if (n.type === 'pickup') {
      btn.textContent = inRange ? `✋ 拾取 ${shortName}` : `🚶 走近拿 ${shortName}`;
    } else {
      btn.textContent = inRange ? `✋ 互動 ${shortName}` : `🚶 前往 ${shortName}`;
    }
  }

  function ensureV4Dom() {
    const playSec = document.getElementById('playSection');
    const fogCard = document.getElementById('fogCard');
    if (!playSec || document.getElementById('fpViewportSection')) return;

    const fpSec = document.createElement('div');
    fpSec.id = 'fpViewportSection';
    fpSec.className = 'card fp-viewport-section';
    fpSec.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; gap:6px; flex-wrap:wrap;">
        <div style="font-size:0.76rem; font-weight:800; color:var(--ink);">🧊 真 3D 實景探索 <span style="font-weight:500; color:var(--ink-muted);">（點擊 3D 物件可直接拿取｜右上切換橫向全螢幕）</span></div>
        <span style="font-size:0.68rem; color:var(--ink-muted);">滑動轉向 360°</span>
      </div>
      <div class="fp-stage-wrap" id="fpStageWrap">
        <canvas id="fpCanvas" width="760" height="440" class="fp-canvas"></canvas>

        <!-- 畫面內頂部 HUD（經濟指標＋全螢幕／橫向／2D／音效按鈕） -->
        <div class="fp-hud-topbar" id="fpHudTopBar">
          <button type="button" class="fp-hud-kpi-chip" id="fpHudKpiChip" title="查看任務與職能設定">載入中…</button>
          <div class="fp-hud-win-btns">
            <button type="button" class="fp-hud-pill-btn" id="btnHudSound" title="音效開關">🔊</button>
            <button type="button" class="fp-hud-pill-btn" id="btnToggleFogView" title="切換 5×5 平面圖">🗺 2D</button>
            <button type="button" class="fp-hud-pill-btn" id="btnHudLandscape" title="切換橫向全螢幕掌機模式">🔄 橫向</button>
            <button type="button" class="fp-hud-pill-btn" id="btnHudFullscreen" title="切換全螢幕互動視角">⛶ 全螢幕</button>
          </div>
        </div>

        <div id="fpHudToast" class="fp-hud-toast hidden"></div>

        <!-- 左下 Minecraft PE 半透明移動鍵 -->
        <div class="mc-dpad" id="mcDpad">
          <button type="button" class="mc-key mc-up" data-mc-fwd="1" data-mc-str="0" aria-label="前進">▲</button>
          <button type="button" class="mc-key mc-left" data-mc-fwd="0" data-mc-str="-1" aria-label="左移">◀</button>
          <button type="button" class="mc-key mc-mid" id="btnMcInteractCenter" aria-label="互動">●</button>
          <button type="button" class="mc-key mc-right" data-mc-fwd="0" data-mc-str="1" aria-label="右移">▶</button>
          <button type="button" class="mc-key mc-down" data-mc-fwd="-1" data-mc-str="0" aria-label="後退">▼</button>
        </div>

        <!-- 右下視角轉向＋3D 目標動態拿取按鈕 -->
        <div class="mc-right-pad">
          <div style="display:flex; gap:6px;">
            <button type="button" class="mc-turn-btn" id="btnMcTurnLeft" title="向左轉 45°">↺</button>
            <button type="button" class="mc-turn-btn" id="btnMcTurnRight" title="向右轉 45°">↻</button>
          </div>
          <button type="button" class="mc-act-btn" id="btnMcInteract">✋ 互動 / 拾取</button>
          <button type="button" class="mc-act-btn mc-pin-btn" id="btnMcQuickPin">🧭 導航主線</button>
        </div>

        <!-- 全螢幕內建功能視窗（點下方 Dock 開啟） -->
        <div class="fp-drawer-backdrop hidden" id="fpDrawerBackdrop">
          <div class="fp-drawer-card">
            <div class="fp-drawer-head">
              <span id="fpDrawerTitle">🎒 遊戲視窗</span>
              <button type="button" class="fp-hud-pill-btn" id="btnFpDrawerClose">✖ 回到 3D 畫面</button>
            </div>
            <div class="fp-drawer-body" id="fpDrawerBody"></div>
          </div>
        </div>

        <!-- 全螢幕內建劇場／對戰／投票／問答／史料彈窗掛載區 -->
        <div class="fp-modal-portal" id="fpModalPortal"></div>
      </div>

      <!-- 內嵌畫面下方／全螢幕畫面內底部快捷 HUD 工具列 -->
      <div class="fp-dock-shell" id="fpDockShell">
        <div class="fp-hud-dock" id="fpHudDock">
          <button type="button" class="fp-dock-btn" data-dock="npc">💬 NPC</button>
          <button type="button" class="fp-dock-btn" id="fpDockBtnBag" data-dock="bag">🎒 背包 <span class="fp-dock-badge" id="fpDockBagCount">2</span></button>
          <button type="button" class="fp-dock-btn" data-dock="market">⚡ 技能/股</button>
          <button type="button" class="fp-dock-btn" data-dock="msg">📡 團隊</button>
          <button type="button" class="fp-dock-btn" data-dock="action">🎭 動作</button>
          <button type="button" class="fp-dock-btn" data-dock="chat">💭 公評</button>
          <button type="button" class="fp-dock-btn" data-dock="quest">📜 任務</button>
          <button type="button" class="fp-dock-btn hidden" id="fpDockBtnDev" data-dock="dev">🛠️ leoopp</button>
        </div>
      </div>
    `;

    if (fogCard && fogCard.parentNode) {
      fogCard.parentNode.insertBefore(fpSec, fogCard);
    } else {
      playSec.prepend(fpSec);
    }

    const deck = document.createElement('div');
    deck.id = 'v4MobileDeck';
    deck.className = 'card v4-deck';
    deck.innerHTML = `
      <div id="v4StoryBrief" style="background:#FFF8EA; border:1px solid rgba(244,119,66,0.35); border-radius:10px; padding:7px 10px; margin-bottom:7px; font-size:0.72rem; line-height:1.4;"></div>
      <div id="v4CorpHud" class="v4-corp-hud"></div>
      <div class="v4-tabs" id="v4TabsBar">
        <button type="button" class="v4-tab-btn is-active" data-v4tab="npc">🗣️ NPC博弈</button>
        <button type="button" class="v4-tab-btn" data-v4tab="msg">🧭 團隊雷達</button>
        <button type="button" class="v4-tab-btn" data-v4tab="market">⚡ 技能／股市</button>
        <button type="button" class="v4-tab-btn hidden" id="v4TabBtnDev" data-v4tab="dev">🛠️ leoopp</button>
      </div>
      <div id="v4PanelNpc" class="v4-panel"></div>
      <div id="v4PanelMsg" class="v4-panel hidden"></div>
      <div id="v4PanelMarket" class="v4-panel hidden"></div>
      <div id="v4PanelDev" class="v4-panel hidden"></div>
    `;

    const actionCard = document.getElementById('actionCard');
    if (actionCard && actionCard.parentNode) {
      actionCard.parentNode.insertBefore(deck, actionCard);
    } else {
      playSec.appendChild(deck);
    }

    const fpCanvas = document.getElementById('fpCanvas');
    fpEngine = new FirstPersonEngine({
      canvas: fpCanvas,
      getState,
      getMyUid,
      onMove: (dc, dr, yaw) => {
        getClient()?.send({ type: 'player_move', dc, dr, yaw });
      },
      onTurn: (yaw) => {
        getClient()?.send({ type: 'player_turn', yaw });
      },
      onInteract: (target) => {
        getClient()?.send({
          type: 'player_interact',
          nodeId: target?.node?.id || target?.id || undefined,
        });
      },
      onOpenNpcChat: (npcId, nodeId) => {
        selectedNpcId = npcId;
        switchTab('npc');
        renderV4Panels(true);
        getClient()?.send({ type: 'player_interact', nodeId: nodeId || undefined });
        const note = `已對準【${NPC_PUBLIC_CAST[npcId]?.name || npcId}】，點下方 NPC 即可隨時自由對話或試探！`;
        showToast(note, 'good');
        showHudToast(note, 'good');
      },
      onTargetChange: updateContextualInteractBtn,
      onStatusToast: (txt, tone) => {
        showToast(txt, tone || 'info');
        showHudToast(txt, tone || 'info');
      },
    });

    bindMinecraftControls();
    bindTabs();
  }

  function bindMinecraftControls() {
    const mcDpad = document.getElementById('mcDpad');
    if (mcDpad) {
      let holdTimer = null;
      const stopHold = () => {
        clearInterval(holdTimer);
        holdTimer = null;
      };
      mcDpad.querySelectorAll('button[data-mc-fwd]').forEach((btn) => {
        const fwd = Number(btn.dataset.mcFwd || 0);
        const str = Number(btn.dataset.mcStr || 0);
        const fire = () => fpEngine?.stepRelative(fwd, str);
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          fire();
          stopHold();
          holdTimer = setInterval(fire, 530);
        });
        btn.addEventListener('pointerup', stopHold);
        btn.addEventListener('pointercancel', stopHold);
        btn.addEventListener('pointerleave', stopHold);
      });
    }

    document.getElementById('btnMcInteractCenter')?.addEventListener('click', () => {
      if (fpEngine?.currentTarget) fpEngine.triggerTargetAction(fpEngine.currentTarget);
      else getClient()?.send({ type: 'player_interact' });
    });
    document.getElementById('btnMcInteract')?.addEventListener('click', () => {
      if (fpEngine?.currentTarget) fpEngine.triggerTargetAction(fpEngine.currentTarget);
      else getClient()?.send({ type: 'player_interact' });
    });
    document.getElementById('btnMcTurnLeft')?.addEventListener('click', () => fpEngine?.turnBy(-Math.PI / 4));
    document.getElementById('btnMcTurnRight')?.addEventListener('click', () => fpEngine?.turnBy(Math.PI / 4));
    document.getElementById('btnMcQuickPin')?.addEventListener('click', () => {
      const st = getState();
      const me = st?.players?.find((p) => p.uid === getMyUid());
      const actDef = ACTS[st?.act || 1];
      if (!st || !me || !actDef || !fpEngine) return;
      const solved = new Set(st.solvedNodes || []);
      const targets = (actDef.nodes || []).filter((n) => {
        if (solved.has(n.id)) return false;
        if (n.missionType === 'side' && n.role !== me.role && !me.isDev) return false;
        if (me.holdingItem && n.type === 'relay') return true;
        if (n.type === 'pickup' && n.requiredRole && n.requiredRole !== me.role && !me.isDev) return false;
        return n.type !== 'npc' || !solved.has(n.id);
      });
      targets.sort((a, b) => Math.hypot(a.c - me.c, a.r - me.r) - Math.hypot(b.c - me.c, b.r - me.r));
      const pick = (me.holdingItem ? targets.find((n) => n.type === 'relay') : null) || targets[0];
      if (!pick) {
        const msg = '🎉 本幕主要現場目標均已解鎖！可轉往中央傳送點或開啟下方按鈕。';
        showToast(msg, 'good');
        showHudToast(msg, 'good');
        return;
      }
      fpEngine.setWaypoint({ c: pick.c, r: pick.r, label: pick.title, kind: 'quest' });
      fpEngine.targetYaw = Math.atan2(pick.r + 0.5 - (me.r + 0.5), pick.c + 0.5 - (me.c + 0.5));
      fpEngine.sendYawThrottled();
      const msg = `🧭 已設定導航目標【${pick.title}】，鏡頭已轉正！點該 3D 物件還可直接走過去`;
      showToast(msg, 'good');
      showHudToast(msg, 'good');
    });

    document.getElementById('btnToggleFogView')?.addEventListener('click', () => {
      if (isFullscreen || isLandscapeMode) {
        isFullscreen = false;
        isLandscapeMode = false;
        applyImmersiveLayout();
      }
      useClassicGrid = !useClassicGrid;
      const fogCard = document.getElementById('fogCard');
      const exploreCtrl = document.getElementById('exploreControls');
      const fpWrap = document.getElementById('fpStageWrap');
      const dockShell = document.getElementById('fpDockShell');
      if (fpWrap) fpWrap.classList.toggle('hidden', useClassicGrid);
      if (dockShell) dockShell.classList.toggle('hidden', useClassicGrid);
      if (fogCard) fogCard.classList.toggle('v4-hidden-classic', !useClassicGrid);
      if (exploreCtrl) exploreCtrl.classList.toggle('v4-hidden-classic', !useClassicGrid);
      const btn = document.getElementById('btnToggleFogView');
      if (btn) btn.textContent = useClassicGrid ? '👁 3D' : '🗺 2D';
      const secTitle = document.querySelector('#fpViewportSection > div:first-child');
      if (secTitle && !document.getElementById('btnRestore3DInline')) {
        const backBtn = document.createElement('button');
        backBtn.id = 'btnRestore3DInline';
        backBtn.type = 'button';
        backBtn.className = 'btn btn-sm btn-primary';
        backBtn.style.cssText = 'padding:3px 8px; font-size:0.7rem;';
        backBtn.textContent = '👁 切回真 3D 畫面';
        backBtn.addEventListener('click', () => document.getElementById('btnToggleFogView')?.click());
        secTitle.appendChild(backBtn);
      }
      const rb = document.getElementById('btnRestore3DInline');
      if (rb) rb.style.display = useClassicGrid ? 'inline-flex' : 'none';
    });

    document.getElementById('btnHudFullscreen')?.addEventListener('click', () => toggleFullscreenMode(false));
    document.getElementById('btnHudLandscape')?.addEventListener('click', () => toggleFullscreenMode(true));
    document.getElementById('btnHudSound')?.addEventListener('click', () => {
      soundMuted = !soundMuted;
      fpEngine?.setSoundMuted(soundMuted);
      const btn = document.getElementById('btnHudSound');
      if (btn) btn.textContent = soundMuted ? '🔇' : '🔊';
      showHudToast(soundMuted ? '已靜音手機 3D 音效' : '🔊 已開啟 3D 互動音效', 'info');
    });
    document.getElementById('fpHudKpiChip')?.addEventListener('click', () => {
      if (isFullscreen || isLandscapeMode) {
        openDockDrawer('quest');
      } else {
        toggleFullscreenMode(false);
        openDockDrawer('quest');
      }
    });
    document.getElementById('btnFpDrawerClose')?.addEventListener('click', closeDockDrawer);
    document.getElementById('fpHudDock')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-dock]');
      if (!btn) return;
      fpEngine?.playSfx('ui');
      openDockDrawer(btn.dataset.dock);
    });

    window.addEventListener('resize', () => {
      if (isFullscreen || isLandscapeMode) applyImmersiveLayout();
    });
    document.addEventListener('fullscreenchange', () => {
      requestAnimationFrame(() => fpEngine?.syncCanvasSize());
    });

    // 預設隱藏舊的平面小格子＆十字鍵（點上方 🗺 2D 可切回），聚焦乾淨 Minecraft 第一人稱
    document.getElementById('fogCard')?.classList.add('v4-hidden-classic');
    document.getElementById('exploreControls')?.classList.add('v4-hidden-classic');
  }

  function switchTab(tabId) {
    activeTab = tabId;
    document.querySelectorAll('#v4TabsBar .v4-tab-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.v4tab === tabId);
    });
    document.getElementById('v4PanelNpc')?.classList.toggle('hidden', tabId !== 'npc');
    document.getElementById('v4PanelMsg')?.classList.toggle('hidden', tabId !== 'msg');
    document.getElementById('v4PanelMarket')?.classList.toggle('hidden', tabId !== 'market');
    document.getElementById('v4PanelDev')?.classList.toggle('hidden', tabId !== 'dev');
  }

  function bindTabs() {
    document.getElementById('v4TabsBar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-v4tab]');
      if (!btn) return;
      switchTab(btn.dataset.v4tab);
      renderV4Panels();
    });
  }

  function renderCorpHud(state, me) {
    const hud = document.getElementById('v4CorpHud');
    const roleInfo = ROLES[me?.role] || ROLES.hardware;
    const bagItems = Array.from(new Set([
      ...(me?.holdingItem ? [me.holdingItem] : []),
      ...(me?.inventory || ['turtleneck', 'idea_note']),
      ...(state?.teamInventory || []),
    ])).filter((id) => ITEMS[id]);

    const kpiChip = document.getElementById('fpHudKpiChip');
    if (kpiChip && me) {
      kpiChip.innerHTML = `
        <span class="hud-role-tag" style="background:${escapeHtml(roleInfo.color || '#438CC8')};">${escapeHtml(roleInfo.shortTag || '組員')}</span>
        <span>💰$${me.cash ?? 35}M</span>
        <span>📈${me.valuationMult ?? 1}x</span>
        <span>🔧Lv.${me.techMoat || 1}</span>
        <span>🏛${me.boardEquity || 8}%</span>
      `;
    }
    const bagBadge = document.getElementById('fpDockBagCount');
    if (bagBadge) bagBadge.textContent = String(bagItems.length);
    const devDockBtn = document.getElementById('fpDockBtnDev');
    if (devDockBtn && me) devDockBtn.classList.toggle('hidden', !me.isDev);

    if (!hud || !me) return;
    const tier = LEVERAGE_TIERS[Math.min(10, Math.max(0, me.leverageLevel || 0))];
    const auth = me.authority ? AUTHORITIES[me.authority] : null;
    const immBadge = state.miracleTriggered
      ? '<span class="v4-pill gold">🌟 5分前奇蹟</span>'
      : state.immunityActive
      ? '<span class="v4-pill red">🛡️ 5分鐘免疫中</span>'
      : '<span class="v4-pill sage">🔥 黃金紅利期</span>';

    const skillsCount = (me.learnedSkills || []).length;
    const skillNames = (me.learnedSkills || [])
      .map((sid) => TECH_MASTERY_CHALLENGES.find((ch) => ch.skillId === sid)?.skillName || sid)
      .slice(-2);
    hud.innerHTML = `
      <div class="v4-hud-row">
        <span>💰 <strong>$${me.cash ?? 35}M</strong></span>
        <span>📈 槓桿 <strong>${me.valuationMult ?? 1}x</strong> (Lv.${me.leverageLevel || 0})</span>
        <span>🔧 壁壘 <strong>Lv.${me.techMoat || 1}</strong></span>
        <span>🎓 技能 <strong>${skillsCount}</strong></span>
        <span>🏛 股權 <strong>${me.boardEquity || 8}%</strong></span>
      </div>
      <div class="v4-hud-row" style="margin-top:4px;">
        ${immBadge}
        ${auth ? `<span class="v4-pill gold">👑 隱藏覺醒：${escapeHtml(auth.name)}</span>` : ''}
        ${skillNames.map((sn) => `<span class="v4-pill sage">🎓 ${escapeHtml(sn)}</span>`).join('')}
        ${me.tradeFrozen ? '<span class="v4-pill red">⚖️ SEC停權中</span>' : ''}
      </div>
      <div style="font-size:0.68rem; color:var(--ink-muted); margin-top:3px;">當前階級效應：${escapeHtml(tier?.perk || '')}</div>
    `;

    const devTabBtn = document.getElementById('v4TabBtnDev');
    if (devTabBtn) devTabBtn.classList.toggle('hidden', !me.isDev);
  }

  function renderNpcTab(state, me) {
    const el = document.getElementById('v4PanelNpc');
    if (!el || !me) return;

    const act = state.act || 1;
    const npc = NPC_PUBLIC_CAST[selectedNpcId] || NPC_PUBLIC_CAST.board;
    const chatList = npcChatsLocal[npc.id] || [];

    const npcBtns = Object.values(NPC_PUBLIC_CAST)
      .map((n) => {
        const isHot = Array.isArray(n.actFocus) && n.actFocus.includes(act);
        return `
        <button type="button" class="v4-chip ${n.id === npc.id ? 'is-selected' : ''}" data-npc-pick="${n.id}" style="${isHot ? 'border-color:#F47742;' : ''}">
          <img src="${escapeHtml(n.chibiUrl)}" alt="" style="width:18px; height:18px; border-radius:50%;" />
          ${isHot ? '🔥' : ''}${escapeHtml(n.name.split('（')[0])}
        </button>
      `;
      })
      .join('');

    const historyHtml = chatList.length
      ? chatList
          .slice(-8)
          .map((m) => `
            <div class="v4-chat-bubble ${m.from === 'player' ? 'is-me' : 'is-npc'}">
              <strong>${m.from === 'player' ? '你' : escapeHtml(npc.name.split('（')[0])}：</strong>${escapeHtml(m.text)}
              ${m.effectText ? `<div class="v4-effect-note">⚡ ${escapeHtml(m.effectText)}</div>` : ''}
            </div>
          `)
          .join('')
      : `<div style="font-size:0.74rem; color:var(--ink-muted); padding:8px;">尚未與 ${escapeHtml(npc.name)} 對話。試著自己輸入任何條件／問題，或點下方第 ${act} 幕情境提問來套出他的真實底牌！</div>`;

    const quickPrompts = getNpcQuickPrompts(npc.id, act);
    const optsHtml = quickPrompts
      .map(
        (o) => `<button type="button" class="v4-opt-btn" data-npc-opt="${escapeHtml(o.id)}" data-prompt-text="${escapeHtml(o.text)}">${escapeHtml(o.label)}</button>`
      )
      .join('');

    el.innerHTML = `
      <div class="v4-chip-row">${npcBtns}</div>
      <div class="v4-npc-header">
        <img src="${escapeHtml(npc.portraitUrl)}" alt="" style="width:42px; height:42px; border-radius:10px; border:1.5px solid var(--ink); object-fit:cover;" />
        <div>
          <div style="font-weight:800; font-size:0.84rem;">${escapeHtml(npc.name)} <span style="font-size:0.7rem; color:var(--ink-muted);">· ${escapeHtml(npc.roleTitle)}</span></div>
          <div style="font-size:0.71rem; color:var(--ink-muted);">${escapeHtml(npc.publicBio)}（⚡對話成果會直接增減下場 Boss 戰護盾／技術火力！）</div>
        </div>
      </div>
      <div class="v4-npc-log" id="v4NpcLogBox">${historyHtml}</div>
      <div style="display:flex; gap:6px; margin-top:6px;">
        <input id="inNpcFreeText" class="v4-input" maxlength="160" placeholder="自由輸入任何話：問產品、試探暗算、談分潤條件…" />
        <button id="btnSendNpcFree" type="button" class="btn btn-sm btn-primary">送出</button>
      </div>
      <div style="font-size:0.66rem; color:var(--ink-muted); margin-top:6px;">💡 第 ${act} 幕推薦切入話題（可不限選項自由發言）：</div>
      <div class="v4-npc-opts">${optsHtml}</div>
    `;

    const logBox = document.getElementById('v4NpcLogBox');
    if (logBox) logBox.scrollTop = logBox.scrollHeight;

    el.querySelectorAll('button[data-npc-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedNpcId = b.dataset.npcPick;
        renderNpcTab(getState(), me);
      });
    });
    el.querySelectorAll('button[data-npc-opt]').forEach((b) => {
      b.addEventListener('click', () => {
        getClient()?.send({
          type: 'player_npc_talk',
          npcId: selectedNpcId,
          optionId: b.dataset.npcOpt,
          text: b.dataset.promptText || '',
        });
      });
    });
    const sendFree = () => {
      const inp = document.getElementById('inNpcFreeText');
      const txt = inp?.value.trim();
      if (!txt) return;
      getClient()?.send({ type: 'player_npc_talk', npcId: selectedNpcId, text: txt });
      inp.value = '';
    };
    document.getElementById('btnSendNpcFree')?.addEventListener('click', sendFree);
    document.getElementById('inNpcFreeText')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendFree();
      }
    });
  }

  function renderMsgTab(state, me) {
    const el = document.getElementById('v4PanelMsg');
    if (!el || !me) return;
    const allOthers = (state.players || [])
      .filter((p) => p.uid !== me.uid && p.status !== 'kicked')
      .map((p) => ({
        ...p,
        dist: Math.hypot((p.c || 0) - (me.c || 0), (p.r || 0) - (me.r || 0)),
      }))
      .sort((a, b) => Number(Boolean(a.isBot)) - Number(Boolean(b.isBot)) || a.dist - b.dist);

    const radarRows = allOthers.slice(0, 14).map((p) => {
      const roleInfo = ROLES[p.role] || {};
      const stLabel = p.status === 'sleeping' ? '💤 休息中' : `${escapeHtml(p.zoneLabel || '園區中')}`;
      return `
        <div class="v4-radar-row" style="display:flex; align-items:center; justify-content:space-between; gap:6px; padding:6px 8px; border-radius:10px; background:rgba(255,255,255,0.72); border:1px solid rgba(28,31,38,0.1); margin-bottom:5px;">
          <div style="min-width:0; flex:1;">
            <div style="display:flex; align-items:center; gap:5px; font-size:0.78rem; font-weight:800;">
              <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${escapeHtml(roleInfo.color || '#4A7B9D')}; flex-shrink:0;"></span>
              <span>${escapeHtml(p.nickname)}</span>
              <span style="font-size:0.66rem; color:var(--ink-muted); font-weight:700;">${escapeHtml(roleInfo.shortTag || '')}${p.isBot ? ' · 模擬' : ''}</span>
            </div>
            <div style="font-size:0.68rem; color:var(--ink-muted); margin-top:1px;">
              📍 ${stLabel} (${p.c},${p.r}) · 距你 <strong>${p.dist.toFixed(1)}</strong> 格
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-sage" style="flex-shrink:0; font-size:0.7rem;" data-nav-c="${p.c}" data-nav-r="${p.r}" data-nav-name="${escapeHtml(p.nickname)}">🧭 導航他</button>
        </div>
      `;
    }).join('');

    const opts = `<option value="all">📢 全公司群組</option>` +
      allOthers.slice(0, 14).map((p) => `<option value="${escapeHtml(p.uid)}" ${selectedDmTarget === p.uid ? 'selected' : ''}>${escapeHtml(p.nickname)}（${escapeHtml(ROLES[p.role]?.shortTag || '')}）</option>`).join('');

    const inboxHtml = dmInbox.length
      ? dmInbox
          .slice(0, 8)
          .map((dm) => `
            <div class="v4-dm-card ${dm.pin ? 'has-pin' : ''}">
              <div style="font-size:0.72rem; font-weight:800;">
                ${escapeHtml(dm.fromName)} → ${escapeHtml(dm.toName)}
              </div>
              <div style="font-size:0.75rem; margin-top:2px;">${escapeHtml(dm.text)}</div>
              ${
                dm.pin
                  ? `<button type="button" class="btn btn-sm btn-sage" style="margin-top:5px; font-size:0.7rem;" data-nav-c="${dm.pin.c}" data-nav-r="${dm.pin.r}" data-nav-name="${escapeHtml(dm.fromName)}">🧭 跟隨這道集結訊號 (${dm.pin.c},${dm.pin.r})</button>`
                  : ''
              }
            </div>
          `)
          .join('')
      : '<div style="font-size:0.72rem; color:var(--ink-muted); padding:6px;">還沒有團隊密話。右上雷達已自動顯示所有人座標，無須手動「傳送定位」即可一鍵追蹤會合！</div>';

    el.innerHTML = `
      <div class="v4-subbox" style="margin-bottom:8px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
          <strong>🧭 全班即時位置雷達（自動同步）</strong>
          <span style="font-size:0.68rem; color:var(--ink-muted);">目前所在：${escapeHtml(me.zoneLabel || `(${me.c},${me.r})`)}</span>
        </div>
        <div style="font-size:0.66rem; color:var(--ink-muted); margin-bottom:6px;">
          大螢幕與手機右上雷達皆會自動顯示所有隊友座標；點下方「導航他」就會立刻在第一人稱畫出藍色指引光束！
        </div>
        <div style="max-height:190px; overflow-y:auto;">${radarRows || '<div style="font-size:0.73rem; color:var(--ink-muted);">尚無其他隊友在場上，可在大螢幕「加入測試機器人」測試多人連線。</div>'}</div>
      </div>

      <div class="v4-subbox">
        <strong style="display:block; margin-bottom:5px;">📣 團隊廣播 / 秘密暗號（附帶一鍵集結）</strong>
        <div style="display:flex; gap:6px; align-items:center; margin-bottom:6px;">
          <select id="selDmTarget" class="v4-input" style="flex:1;">${opts}</select>
          <button id="btnDmRallyFlare" type="button" class="btn btn-sm btn-danger">🚩 呼叫來我這集合</button>
        </div>
        <div style="display:flex; gap:6px; margin-bottom:8px;">
          <input id="inDmText" class="v4-input" maxlength="80" placeholder="輸入策略暗號或集結訊號…" />
          <button id="btnDmSendText" type="button" class="btn btn-sm btn-primary">傳訊</button>
        </div>
        <div class="v4-dm-inbox">${inboxHtml}</div>
      </div>
    `;

    document.getElementById('selDmTarget')?.addEventListener('change', (e) => {
      selectedDmTarget = e.target.value;
    });
    document.getElementById('btnDmRallyFlare')?.addEventListener('click', () => {
      const txt = document.getElementById('inDmText')?.value.trim() || `我正在「${me.zoneLabel || '任務點'}」需要支援，快來會合！`;
      getClient()?.send({ type: 'player_send_dm', toUid: selectedDmTarget, text: txt, shareLocation: true });
      if (document.getElementById('inDmText')) document.getElementById('inDmText').value = '';
      showToast('🚩 已送出集結訊號與當前座標光束！', 'good');
    });
    const sendDm = () => {
      const inp = document.getElementById('inDmText');
      const txt = inp?.value.trim();
      if (!txt) return;
      getClient()?.send({ type: 'player_send_dm', toUid: selectedDmTarget, text: txt, shareLocation: false });
      inp.value = '';
    };
    document.getElementById('btnDmSendText')?.addEventListener('click', sendDm);
    document.getElementById('inDmText')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendDm();
      }
    });

    el.querySelectorAll('button[data-nav-c]').forEach((b) => {
      b.addEventListener('click', () => {
        const nc = Number(b.dataset.navC);
        const nr = Number(b.dataset.navR);
        const label = b.dataset.navName || '隊友';
        const curMe = getState()?.players?.find((p) => p.uid === getMyUid());
        if (curMe && fpEngine) {
          fpEngine.setWaypoint({ c: nc, r: nr, label, kind: 'ally' });
          fpEngine.targetYaw = Math.atan2(nr + 0.5 - (curMe.r + 0.5), nc + 0.5 - (curMe.c + 0.5));
          fpEngine.sendYawThrottled();
          showToast(`🧭 第一人稱已鎖定導航【${label}】！跟著藍色指引光束走`, 'good');
        }
      });
    });
  }

  function renderMarketTab(state, me) {
    const el = document.getElementById('v4PanelMarket');
    if (!el || !me) return;

    const actNow = state.act || 1;
    const completedDrills = Array.isArray(me.completedDrills) ? me.completedDrills : [];
    const learnedSkills = Array.isArray(me.learnedSkills) ? me.learnedSkills : [];

    if (!selectedTechChallengeId || !TECH_MASTERY_CHALLENGES.some((c) => c.id === selectedTechChallengeId)) {
      const nextUndone = TECH_MASTERY_CHALLENGES.find(
        (c) => (c.act <= actNow || me.isDev) && !completedDrills.includes(c.id)
      );
      selectedTechChallengeId = (nextUndone || TECH_MASTERY_CHALLENGES[0]).id;
    }
    const activeDrill = TECH_MASTERY_CHALLENGES.find((c) => c.id === selectedTechChallengeId) || TECH_MASTERY_CHALLENGES[0];
    const drillLocked = !me.isDev && activeDrill.act > actNow;
    const drillDone = completedDrills.includes(activeDrill.id);

    const drillChips = TECH_MASTERY_CHALLENGES.map((ch) => {
      const done = completedDrills.includes(ch.id);
      const locked = !me.isDev && ch.act > actNow;
      const picked = ch.id === activeDrill.id;
      return `
        <button type="button" class="v4-chip ${picked ? 'is-selected' : ''}" data-drill-pick="${ch.id}" style="${done ? 'border-color:#2E7D5B; background:rgba(46,125,91,0.1);' : locked ? 'opacity:0.55;' : ''}">
          ${done ? '✅' : locked ? '🔒' : '🔧'} M${ch.act}·${escapeHtml(ch.skillName)}
        </button>
      `;
    }).join('');

    const drillOptionsHtml = (activeDrill.options || []).map((choiceText, idx) => `
      <button type="button" class="btn btn-sm ${drillDone ? '' : 'btn-primary'}" style="width:100%; text-align:left; justify-content:flex-start; margin-top:5px; line-height:1.35;" data-drill-choice="${idx}" ${drillLocked || drillDone ? 'disabled' : ''}>
        ${escapeHtml(choiceText)}
      </button>
    `).join('');

    const skillBadgesHtml = learnedSkills.length
      ? learnedSkills.map((sid) => {
          const def = TECH_MASTERY_CHALLENGES.find((c) => c.skillId === sid);
          return `<span class="v4-pill sage" style="display:inline-flex; margin:2px 4px 2px 0;">🎓 ${escapeHtml(def ? def.skillName : sid)}</span>`;
        }).join('')
      : '<span style="font-size:0.68rem; color:var(--ink-muted);">尚未習得實戰技能（完成上方案例推演即可解鎖，對 Boss 戰每項 +12% 說服攻防！）</span>';

    const curLv = me.leverageLevel || 0;
    const nextTier = curLv < 10 ? LEVERAGE_TIERS[curLv + 1] : null;
    const disc = (me.techMoat || 1) >= 2 ? 0.75 : 1.0;
    const cost = nextTier ? Math.max(2, Math.round(nextTier.costCash * disc)) : 0;

    const stockRows = Object.values(STOCK_MARKETS)
      .map((s) => {
        const st = state.stocks?.[s.id] || { price: s.basePrice, deltaPct: 0 };
        const owned = me.portfolio?.[s.id] || 0;
        const dColor = st.deltaPct >= 0 ? '#2E7D5B' : '#D95446';
        const lockedByAct = (state.act || 1) < (s.unlockAct || 1) && !me.isDev;
        return `
          <div class="v4-stock-row">
            <div style="flex:1; padding-right:6px;">
              <strong>${escapeHtml(s.id)}</strong> <span style="font-size:0.7rem; color:var(--ink-muted);">持股 ${owned}</span>
              <div style="font-size:0.68rem; color:var(--ink);">${escapeHtml(s.name)}</div>
              <div style="font-size:0.63rem; color:var(--ink-muted);">${escapeHtml(s.desc || '')}</div>
            </div>
            <div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">
              ${
                lockedByAct
                  ? `<span style="font-size:0.68rem; background:rgba(28,31,38,0.08); padding:3px 7px; border-radius:6px; font-weight:700;">⏳ 第${s.unlockAct}幕解鎖</span>`
                  : `<strong class="mono" style="color:${dColor}; font-size:0.8rem;">$${st.price}</strong>
                     <button type="button" class="btn btn-sm btn-primary" style="padding:3px 8px;" data-stock="${s.id}" data-side="buy">買</button>
                     <button type="button" class="btn btn-sm" style="padding:3px 8px;" data-stock="${s.id}" data-side="sell">賣</button>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    const teammates = (state.players || []).filter((p) => p.uid !== me.uid).slice(0, 12);
    if (!selectedCoopTarget && teammates[0]) selectedCoopTarget = teammates[0].uid;
    const peerOpts = teammates
      .map((p) => `<option value="${escapeHtml(p.uid)}" ${selectedCoopTarget === p.uid ? 'selected' : ''}>${escapeHtml(p.nickname)} (${escapeHtml(ROLES[p.role]?.shortTag || '')}${p.auditRisk >= 2 ? ' · ⚠異常交易' : ''})</option>`)
      .join('');

    const myAuth = me.authority ? AUTHORITIES[me.authority] : null;
    const lawsTxt = CORPORATE_LAWS.map((l) => `<li><strong>${escapeHtml(l.title)}</strong>：${escapeHtml(l.desc)}</li>`).join('');
    const moatBonus = Math.min(16, (me.techMoat || 1) * 4);
    const streakBonus = Math.min(30, me.trainStreakBonus || 0);
    const effectiveRate = nextTier
      ? Math.min(98, Math.round((nextTier.ratePct + moatBonus + streakBonus) * 10) / 10)
      : 100;

    el.innerHTML = `
      <div class="v4-subbox" style="border-color:#2E7D5B; background:rgba(246,251,247,0.92);">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>🔧 技術壁壘工坊（互動實戰習得技能）</strong>
          <span class="mono" style="font-size:0.74rem; color:#2E7D5B;">壁壘 Lv.${me.techMoat || 1}｜已習 ${learnedSkills.length} 招</span>
        </div>
        <div style="font-size:0.66rem; color:var(--ink-muted); margin:3px 0 6px;">
          不再只是點按鈕！針對賈伯斯創業難題做出正確商業／工程決策，即可永久習得實戰技能並疊加 Boss 談判戰力。
        </div>
        <div class="v4-chips" style="margin-bottom:6px;">${drillChips}</div>
        <div style="padding:8px; border-radius:10px; background:rgba(255,255,255,0.85); border:1px solid rgba(28,31,38,0.12);">
          <div style="font-size:0.75rem; font-weight:800;">
            ${escapeHtml(activeDrill.badge)}｜${escapeHtml(activeDrill.skillName)} ${drillDone ? '<span style="color:#2E7D5B;">（✅ 已習得）</span>' : drillLocked ? `<span style="color:#D95446;">（⏳ 第 ${activeDrill.act} 幕解鎖）</span>` : ''}
          </div>
          <div style="font-size:0.72rem; margin:4px 0 6px; line-height:1.4;">${escapeHtml(activeDrill.question)}</div>
          <div>${drillOptionsHtml}</div>
          <div style="font-size:0.66rem; color:var(--ink-muted); margin-top:6px;">
            🎁 過關獎勵：<strong>${escapeHtml(activeDrill.skillName)}</strong>（技術壁壘 +1、資金 +$4M、Boss 談判傷害 +12%）
          </div>
        </div>
        ${lastSkillBanner ? `<div style="font-size:0.72rem; margin-top:6px; font-weight:800; color:#204E3B;">${escapeHtml(lastSkillBanner)}</div>` : ''}
        <div style="margin-top:6px; padding-top:5px; border-top:1px dashed rgba(28,31,38,0.12);">
          ${skillBadgesHtml}
        </div>
      </div>

      <div class="v4-subbox" style="margin-top:8px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>⚡ 商業槓桿質變訓練</strong>
          <span class="mono" style="font-size:0.74rem; color:#F47742;">目前 ${me.valuationMult}x (Lv.${curLv})</span>
        </div>
        <div style="font-size:0.66rem; color:var(--ink-muted); margin-top:2px;">💡 槓桿倍率會直接放大每幕 Boss 戰的團隊說服火力與產品極致度！</div>
        ${
          nextTier
            ? `<div style="font-size:0.72rem; margin:4px 0;">
                 下一階：<strong>${escapeHtml(nextTier.title)} (${nextTier.mult}x)</strong>｜實算機率 <strong style="color:#D95446;">${effectiveRate}%</strong>｜費用 $${cost}M
               </div>
               <div style="font-size:0.67rem; color:var(--ink-muted); margin-bottom:5px;">
                 基礎 ${nextTier.ratePct}% + 技術壁壘 +${moatBonus}% + 試錯累進 +${streakBonus}%（Lv.1 90% → Lv.5 52% → Lv.10 10% 依層數疊加）
               </div>
               <button id="btnTrainLeverage" type="button" class="btn btn-sm btn-primary" style="width:100%;">🎲 押注突破（失敗將累進 +6% 下次成功率）</button>`
            : `<div style="font-size:0.74rem; color:#2E7D5B; font-weight:800;">👑 已達滿層《+10 企業奇蹟》極限（25.0x 估值倍率）！</div>`
        }
        ${lastTrainBanner ? `<div style="font-size:0.72rem; margin-top:5px; font-weight:700;">${escapeHtml(lastTrainBanner)}</div>` : ''}
      </div>

      <div class="v4-subbox" style="margin-top:8px;">
        <div style="display:flex; justify-content:space-between;">
          <strong>💹 劇情連動股市（AAPL / NeXT / Wintel）</strong>
          <span style="font-size:0.68rem; color:${me.auditRisk >= 2 ? '#D95446' : 'var(--ink-muted)'};">合規風險值：${me.auditRisk || 0}</span>
        </div>
        <div style="font-size:0.66rem; color:var(--ink-muted); margin:2px 0 4px;">💡 股價隨主線破關漲跌；買 AAPL 加董事股權話語權，第 2 幕解鎖 NeXT/Pixar！</div>
        ${stockRows}
      </div>

      <div class="v4-subbox" style="margin-top:8px;">
        <strong>🤝 股東協作 ／ ⚖️ SEC 違法舉報</strong>
        <div style="font-size:0.66rem; color:var(--ink-muted); margin:2px 0;">💡 董事聯手注資可疊加 Boss 戰全隊傷害；抓出套內線炒股者直接削弱對手防盾！</div>
        <select id="selCoopTarget" class="v4-input" style="margin:5px 0;">${peerOpts || '<option value="">尚無其他股東</option>'}</select>
        <div style="display:flex; gap:5px; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-sage" data-coop="fund_cash">💵 注資 $10M</button>
          <button type="button" class="btn btn-sm" data-coop="share_tech">🔧 授權技術</button>
          <button type="button" class="btn btn-sm" data-coop="pool_equity">🤝 董事聯手</button>
          <button type="button" class="btn btn-sm btn-danger" id="btnReportViolation">⚖️ 舉報內線</button>
        </div>
      </div>

      ${
        myAuth
          ? `<div class="v4-subbox" style="margin-top:8px; border-color:#F4C84C;">
               <strong>👑 唯一權能（每人限 1）：${escapeHtml(myAuth.name)}</strong>
               <div style="font-size:0.71rem; margin:3px 0;">${escapeHtml(myAuth.desc)}</div>
               <button type="button" class="btn btn-sm" id="btnTransferAuthority">🎁 讓渡權能給上方選中隊友</button>
             </div>`
          : ''
      }
      <details style="margin-top:8px; font-size:0.69rem; color:var(--ink-muted);">
        <summary style="cursor:pointer; font-weight:700;">📜 企業規則與法規規範（點擊檢視）</summary>
        <ul style="padding-left:16px; margin:4px 0;">${lawsTxt}</ul>
      </details>
    `;

    el.querySelectorAll('button[data-drill-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedTechChallengeId = b.dataset.drillPick;
        renderMarketTab(getState(), getState()?.players?.find((p) => p.uid === getMyUid()));
      });
    });
    el.querySelectorAll('button[data-drill-choice]').forEach((b) => {
      b.addEventListener('click', () => {
        getClient()?.send({
          type: 'player_skill_challenge',
          challengeId: activeDrill.id,
          choiceIndex: Number(b.dataset.drillChoice),
        });
      });
    });
    document.getElementById('btnTrainLeverage')?.addEventListener('click', () => {
      getClient()?.send({ type: 'player_train_leverage' });
    });
    el.querySelectorAll('button[data-stock]').forEach((b) => {
      b.addEventListener('click', () => {
        getClient()?.send({ type: 'player_stock_trade', ticker: b.dataset.stock, side: b.dataset.side });
      });
    });
    document.getElementById('selCoopTarget')?.addEventListener('change', (e) => {
      selectedCoopTarget = e.target.value;
    });
    el.querySelectorAll('button[data-coop]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!selectedCoopTarget) return;
        getClient()?.send({ type: 'player_coop_deal', targetUid: selectedCoopTarget, kind: b.dataset.coop });
      });
    });
    document.getElementById('btnReportViolation')?.addEventListener('click', () => {
      if (!selectedCoopTarget) return;
      getClient()?.send({ type: 'player_report_violation', targetUid: selectedCoopTarget });
    });
    document.getElementById('btnTransferAuthority')?.addEventListener('click', () => {
      if (!selectedCoopTarget) return;
      getClient()?.send({ type: 'player_transfer_authority', targetUid: selectedCoopTarget });
    });
  }

  function renderDevTab(state, me) {
    const el = document.getElementById('v4PanelDev');
    if (!el || !me || !me.isDev) return;

    const roleBtns = Object.values(ROLES)
      .map((r) => `<button type="button" class="btn btn-sm ${me.role === r.id ? 'btn-primary' : ''}" data-dev-role="${r.id}">${escapeHtml(r.shortTag)}</button>`)
      .join('');

    const authOpts = Object.values(AUTHORITIES)
      .map((a) => `<option value="${a.id}">${escapeHtml(a.name)}</option>`)
      .join('');

    const secretsHtml = devSecrets.length
      ? devSecrets
          .slice()
          .reverse()
          .map((s) => `<div style="border-top:1px solid rgba(255,255,255,0.14); padding:4px 0;"><strong>${escapeHtml(s.npcName)}</strong> (${s.isLie ? '謊言' : '誠實'})：${escapeHtml(s.privateThought)}</div>`)
          .join('')
      : '<div>尚未有 NPC 對話紀錄</div>';

    el.innerHTML = `
      <div class="v4-subbox" style="background:#1E222A; color:#F6F1E7;">
        <div style="font-weight:800; color:#F4C84C; margin-bottom:4px;">🛠️ leoopp 測試員權限（無視多人限制）</div>
        <div style="font-size:0.68rem; color:#B9C4D6; line-height:1.45; margin-bottom:6px;">
          你的主線劇情、Boss 談判與 NPC 性格跟一般同學「完全相同」，只是起始多給 $120M、看得見所有部門支線與下方強制跳關工具。
        </div>
        <button id="btnDevStoryGuide" type="button" class="btn btn-sm btn-primary" style="width:100%; margin-bottom:8px;">📖 查看劇情與所有系統串聯總覽</button>
        <div style="font-size:0.72rem; margin-bottom:4px;">切換任意職能（可查看該職能隱藏支線）：</div>
        <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:8px;">${roleBtns}</div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; font-size:0.72rem; margin-bottom:8px;">
          <label>現金 $M <input id="devCash" type="number" class="v4-input" value="${me.cash ?? 120}" /></label>
          <label>槓桿 Lv(0-10) <input id="devLev" type="number" min="0" max="10" class="v4-input" value="${me.leverageLevel ?? 0}" /></label>
          <label>技術壁壘 <input id="devMoat" type="number" min="0" max="20" class="v4-input" value="${me.techMoat ?? 1}" /></label>
          <label>股權 % <input id="devEquity" type="number" min="0" max="100" class="v4-input" value="${me.boardEquity ?? 8}" /></label>
          <label>全隊正向+ <input id="devPos" type="number" min="0" max="140" class="v4-input" value="${state.dualImpact?.posImpact ?? 22}" /></label>
          <label>全隊負面- <input id="devNeg" type="number" min="0" max="140" class="v4-input" value="${state.dualImpact?.negCost ?? 10}" /></label>
        </div>
        <button id="btnDevApplyStats" type="button" class="btn btn-sm btn-primary" style="width:100%; margin-bottom:8px;">💾 套用自訂數值</button>

        <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:8px;">
          <button type="button" class="btn btn-sm btn-sage" id="btnDevUnlockAll">🔓 解鎖本幕門鎖與全道具</button>
          <button type="button" class="btn btn-sm" id="btnDevImmunity">🛡️ 切換 5分免疫</button>
          <button type="button" class="btn btn-sm" id="btnDevMiracle">🌟 觸發 5分前奇蹟</button>
          <button type="button" class="btn btn-sm" data-dev-act="1">跳第1幕</button>
          <button type="button" class="btn btn-sm" data-dev-act="2">跳第2幕</button>
          <button type="button" class="btn btn-sm" data-dev-act="3">跳第3幕</button>
        </div>

        <div style="display:flex; gap:6px; margin-bottom:8px;">
          <select id="selDevAuth" class="v4-input">${authOpts}</select>
          <button id="btnDevGiveAuth" type="button" class="btn btn-sm btn-primary">👑 取得權能</button>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
          <span style="font-size:0.72rem; color:#FF9F89;">🕵️ 隱藏 NPC 內心預覽（僅測試帳號可見）</span>
          <button id="btnDevRefreshSecrets" type="button" class="btn btn-sm" style="font-size:0.68rem;">刷新</button>
        </div>
        <div style="font-size:0.68rem; max-height:110px; overflow-y:auto; background:rgba(0,0,0,0.28); padding:6px; border-radius:6px;">
          ${secretsHtml}
        </div>
      </div>
    `;

    el.querySelectorAll('button[data-dev-role]').forEach((b) => {
      b.addEventListener('click', () => {
        getClient()?.send({ type: 'player_switch_role', role: b.dataset.devRole });
      });
    });
    el.querySelectorAll('button[data-dev-act]').forEach((b) => {
      b.addEventListener('click', () => {
        getClient()?.send({ type: 'dev_command', cmd: 'jump_act', act: Number(b.dataset.devAct) });
      });
    });
    document.getElementById('btnDevApplyStats')?.addEventListener('click', () => {
      getClient()?.send({
        type: 'dev_command',
        cmd: 'set_stats',
        cash: Number(document.getElementById('devCash')?.value),
        leverageLevel: Number(document.getElementById('devLev')?.value),
        techMoat: Number(document.getElementById('devMoat')?.value),
        boardEquity: Number(document.getElementById('devEquity')?.value),
        posImpact: Number(document.getElementById('devPos')?.value),
        negCost: Number(document.getElementById('devNeg')?.value),
      });
    });
    document.getElementById('btnDevUnlockAll')?.addEventListener('click', () => {
      getClient()?.send({ type: 'dev_command', cmd: 'unlock_all_progress' });
    });
    document.getElementById('btnDevImmunity')?.addEventListener('click', () => {
      getClient()?.send({ type: 'dev_command', cmd: 'toggle_immunity' });
    });
    document.getElementById('btnDevMiracle')?.addEventListener('click', () => {
      getClient()?.send({ type: 'dev_command', cmd: 'trigger_miracle' });
    });
    document.getElementById('btnDevGiveAuth')?.addEventListener('click', () => {
      const authId = document.getElementById('selDevAuth')?.value;
      getClient()?.send({ type: 'dev_command', cmd: 'grant_authority', authId });
    });
    document.getElementById('btnDevStoryGuide')?.addEventListener('click', () => {
      showStoryGuideModal(getState(), me);
    });
    document.getElementById('btnDevRefreshSecrets')?.addEventListener('click', () => {
      getClient()?.send({ type: 'dev_command', cmd: 'peek_secrets' });
    });
  }

  function renderStoryBrief(state, me) {
    const briefEl = document.getElementById('v4StoryBrief');
    if (!briefEl || !state || !me) return;
    const act = state.act || 1;
    const actStoryMap = {
      1: '🎬 第1幕《車庫與逐出》：蒐集零件拼裝 Apple I/II、說服 Woz／Sculley，並用槓桿與 AAPL 持股備戰董事會攤牌。',
      2: '🎬 第2幕《流亡 NeXT／Pixar》：解鎖 NeXT/Pixar 股市、破解皮克斯與 1997 微軟謎題，談妥 Gates 後回歸蘋果！',
      3: '🎬 第3幕《王者歸來》：靠技術壁壘與董事聯手抵禦畫大餅反噬，完成 iPod→iPhone→App Store 迎接終極審判！',
    };
    const devNote = me.isDev ? '<span style="color:#B45309; font-weight:800;">（🛠️ leoopp 與學生同一劇本）</span>' : '';
    briefEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
        <div>
          <strong>📌 主線串聯提示${devNote}：</strong>${escapeHtml(actStoryMap[act] || actStoryMap[1])}
        </div>
        <button id="btnV4StoryGuide" type="button" class="btn btn-sm" style="padding:3px 8px; font-size:0.68rem; flex-shrink:0; border:1px solid var(--ink);">❓ 玩法</button>
      </div>
    `;
    document.getElementById('btnV4StoryGuide')?.addEventListener('click', () => {
      showStoryGuideModal(getState(), me);
    });
  }

  function renderV4Panels(forceRedraw = false) {
    const state = getState();
    const uid = getMyUid();
    const me = state?.players?.find((p) => p.uid === uid);
    if (!state || !me) return;
    ensureV4Dom();
    document.getElementById('fogCard')?.classList.toggle('v4-hidden-classic', !useClassicGrid);
    document.getElementById('exploreControls')?.classList.toggle('v4-hidden-classic', !useClassicGrid);

    if (
      (isFullscreen || isLandscapeMode) &&
      openDrawerKey &&
      (state.phase === 'cutscene' || state.phase === 'battle' || state.phase === 'voting')
    ) {
      closeDockDrawer();
    }

    fpEngine?.syncFromMe(me);
    renderStoryBrief(state, me);
    renderCorpHud(state, me);

    const deckEl = document.getElementById('v4MobileDeck');
    const activeEl = document.activeElement;
    const isTypingInDeck = Boolean(
      !forceRedraw &&
        deckEl &&
        activeEl &&
        deckEl.contains(activeEl) &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')
    );

    if (!isTypingInDeck) {
      if (activeTab === 'npc') renderNpcTab(state, me);
      else if (activeTab === 'msg') renderMsgTab(state, me);
      else if (activeTab === 'market') renderMarketTab(state, me);
      else if (activeTab === 'dev') renderDevTab(state, me);
    }

    // 結局時把陰暗面黑箱解密同步附到手機結算頁下方
    if (state.phase === 'ended' && Array.isArray(state.truthRevealTimeline) && state.truthRevealTimeline.length) {
      let truthCard = document.getElementById('v4MobileTruthReveal');
      const endCard = document.getElementById('endingCard');
      if (endCard && !truthCard) {
        truthCard = document.createElement('div');
        truthCard.id = 'v4MobileTruthReveal';
        truthCard.style.cssText = 'margin-top:12px; padding:12px; border-radius:12px; background:#1B1E26; color:#F6F1E7; font-size:0.78rem;';
        endCard.appendChild(truthCard);
      }
      if (truthCard) {
        truthCard.innerHTML = `<div style="font-weight:800; color:#F4C84C; margin-bottom:6px;">🕵️ 幕後陰暗面黑箱解密（NPC 隱藏內心實錄）</div>` +
          state.truthRevealTimeline.slice(-5).map((s) => `
            <div style="border-top:1px solid rgba(255,255,255,0.14); padding-top:6px; margin-top:6px;">
              <div><strong>${escapeHtml(s.npcName)}</strong> ${s.isLie ? '<span style="color:#FF7E6E;">[當時在撒謊]</span>' : ''}</div>
              <div style="color:#B9C4D6;">對你說：「${escapeHtml(s.publicReply)}」</div>
              <div style="color:#FF9F89; font-weight:700;">真實想法：「${escapeHtml(s.privateThought)}」</div>
            </div>
          `).join('');
      }
    }
  }

  function handleV4Message(msg) {
    if (!msg) return false;
    if (msg.type === 'npc_reply') {
      npcChatsLocal[msg.npcId] = msg.history || [];
      if (msg.effectText) {
        showToast(msg.effectText, 'info');
        showHudToast(msg.effectText, 'info');
      }
      renderV4Panels(true);
      return true;
    }
    if (msg.type === 'dm_received' && msg.dm) {
      dmInbox.unshift(msg.dm);
      if (dmInbox.length > 24) dmInbox.length = 24;
      if (msg.dm.fromUid !== getMyUid()) {
        const t = `💬 ${msg.dm.fromName}：${msg.dm.text.slice(0, 28)}`;
        showToast(t, msg.dm.pin ? 'good' : 'info');
        showHudToast(t, msg.dm.pin ? 'good' : 'info');
      }
      renderV4Panels(true);
      return true;
    }
    if (msg.type === 'train_result') {
      lastTrainBanner = msg.message || '';
      showToast(msg.message, msg.ok ? 'good' : 'warn');
      showHudToast(msg.message, msg.ok ? 'good' : 'warn');
      renderV4Panels(true);
      return true;
    }
    if (msg.type === 'skill_drill_result') {
      lastSkillBanner = msg.message || '';
      showToast(msg.message, msg.ok ? 'good' : 'warn');
      showHudToast(msg.message, msg.ok ? 'good' : 'warn');
      renderV4Panels(true);
      return true;
    }
    if (msg.type === 'dev_debug_secrets') {
      devSecrets = msg.timeline || [];
      renderV4Panels(true);
      return true;
    }
    return false;
  }

  function onNodeCollected3D(node, opts = {}) {
    if (!node || !fpEngine) return;
    fpEngine.triggerPickupFx(node, () => {
      pulseBackpackBadge();
    });
    const label = opts.customText || `✨ 取得【${node.itemLabel || node.title}】！已收入道具欄`;
    showHudToast(label, 'good');
  }

  return {
    onStateUpdate: () => renderV4Panels(false),
    handleMessage: handleV4Message,
    getFpEngine: () => fpEngine,
    onNodeCollected3D,
    showHudToast,
  };
}
