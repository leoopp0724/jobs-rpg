// 手機端「WebGL 真 3D 實景世界」＋「Minecraft 手機版（PE）操控引擎」（含 3D 射線直點拾取＋橫向全螢幕座標映射＋Web Audio 音效）
import { GRID, ROLES, CHARACTERS, ACTS, FP_SCENES, UI_ICONS } from './game-data.js';
import { Jobs3DWorld } from './mobile-3d.js?v=20261222c';

export class FirstPersonEngine {
  constructor(options) {
    this.canvas = options.canvas;
    this.ctx = this.canvas?.getContext('2d') || null;
    this.getState = options.getState;
    this.getMyUid = options.getMyUid;
    this.onMove = options.onMove;       // (dc, dr, yaw) => void
    this.onTurn = options.onTurn;       // (yaw) => void
    this.onInteract = options.onInteract; // (targetInfo) => void
    this.onOpenNpcChat = options.onOpenNpcChat; // (npcId) => void
    this.onTargetChange = options.onTargetChange; // (targetInfo, inRange) => void
    this.onStatusToast = options.onStatusToast; // (text, tone) => void

    this.visC = 3;
    this.visR = 6;
    this.yaw = 0; // 0 = East (+c), PI/2 = South (+r), PI = West (-c), -PI/2 = North (-r)
    this.targetYaw = 0;
    this.pitch = 0;
    this.targetPitch = 0;
    this.stepPhase = 0;
    this.isStepping = false;
    this.lastMoveTapAt = 0;
    this.lastTurnSentAt = 0;
    this.currentTarget = null;
    this.currentTargetKey = '';
    this.waypoint = null;
    this.showMiniMap = true;
    this.lastSceneUrl = '';
    this.prevSceneUrl = '';
    this.sceneFade = 1;

    this.logicalW = 760;
    this.logicalH = 440;
    this.dpr = 1;

    this.imgCache = new Map();
    this.dragState = null;
    this.autoWalkTimer = null;
    this.autoWalkNode = null;
    this.world3d = null;
    this.glCanvas = null;

    this.audioCtx = null;
    this.soundMuted = false;

    if (this.canvas?.parentElement) {
      try {
        const glCanvas = document.createElement('canvas');
        glCanvas.className = 'fp-gl-canvas';
        glCanvas.width = this.canvas.width || 760;
        glCanvas.height = this.canvas.height || 440;
        this.canvas.parentElement.insertBefore(glCanvas, this.canvas);
        this.world3d = new Jobs3DWorld(glCanvas);
        this.glCanvas = glCanvas;
      } catch (err) {
        console.warn('WebGL 3D unavailable, using 2.5D raycaster fallback:', err?.message);
        this.world3d = null;
        if (this.glCanvas) {
          this.glCanvas.remove();
          this.glCanvas = null;
        }
      }
    }

    this.preloadScenes();
    this.bindPointerLook();
    this.startLoop();
  }

  ensureAudio() {
    if (this.soundMuted) return null;
    try {
      if (!this.audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.audioCtx = new AC();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  setSoundMuted(muted) {
    this.soundMuted = Boolean(muted);
  }

  playTone(freq, duration = 0.14, type = 'triangle', vol = 0.16, delay = 0) {
    if (this.soundMuted) return;
    const ctx = this.ensureAudio();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.03);
    } catch {
      // ignore
    }
  }

  playSfx(kind = 'ui') {
    if (this.soundMuted) return;
    if (kind === 'pickup') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) =>
        this.playTone(f, 0.16, 'triangle', 0.18, idx * 0.055)
      );
    } else if (kind === 'chest') {
      [392.0, 523.25, 659.25, 987.77].forEach((f, idx) =>
        this.playTone(f, 0.22, 'sine', 0.2, idx * 0.065)
      );
    } else if (kind === 'step') {
      this.playTone(150, 0.045, 'sine', 0.05, 0);
    } else if (kind === 'interact') {
      this.playTone(587.33, 0.09, 'triangle', 0.12, 0);
      this.playTone(880.0, 0.12, 'triangle', 0.12, 0.045);
    } else {
      this.playTone(640, 0.06, 'sine', 0.09, 0);
    }
  }

  triggerPickupFx(node, onComplete) {
    if (!node) return;
    this.playSfx(node.type === 'trivia_chest' ? 'chest' : 'pickup');
    this.world3d?.playPickupAnimation(node, { onComplete });
  }

  setWaypoint(wp) {
    this.waypoint = wp && Number.isFinite(wp.c) && Number.isFinite(wp.r) ? wp : null;
  }

  isLandscapeRotated() {
    return Boolean(this.canvas?.closest('.is-landscape-rot'));
  }

  syncCanvasSize() {
    const stage = this.canvas?.parentElement;
    if (!this.canvas || !stage) return;
    const w = Math.max(300, Math.round(stage.clientWidth || this.canvas.clientWidth || 760));
    const h = Math.max(180, Math.round(stage.clientHeight || this.canvas.clientHeight || 440));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    this.logicalW = w;
    this.logicalH = h;
    this.dpr = dpr;
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
  }

  getImg(url) {
    if (!url) return null;
    if (!this.imgCache.has(url)) {
      const im = new Image();
      im.src = url;
      this.imgCache.set(url, im);
    }
    const cached = this.imgCache.get(url);
    return cached && cached.complete && cached.naturalWidth > 0 ? cached : null;
  }

  preloadScenes() {
    for (const url of Object.values(FP_SCENES)) {
      this.getImg(url);
    }
    for (const c of Object.values(CHARACTERS)) {
      this.getImg(c.portraitUrl);
      this.getImg(c.chibiUrl);
      if (Array.isArray(c.spriteFrames)) c.spriteFrames.forEach((u) => this.getImg(u));
    }
    for (const r of Object.values(ROLES)) {
      this.getImg(r.chibiUrl);
      this.getImg(r.iconUrl);
    }
    for (const u of Object.values(UI_ICONS)) {
      this.getImg(u);
    }
  }

  syncFromMe(me) {
    if (!me) return;
    const dist = Math.hypot((me.c + 0.5) - this.visC, (me.r + 0.5) - this.visR);
    if (dist > 6) {
      this.visC = me.c + 0.5;
      this.visR = me.r + 0.5;
    }
  }

  turnBy(deltaRad) {
    this.targetYaw += deltaRad;
    this.sendYawThrottled();
  }

  sendYawThrottled() {
    const now = Date.now();
    if (now - this.lastTurnSentAt > 240) {
      this.lastTurnSentAt = now;
      this.onTurn?.(this.targetYaw);
    }
  }

  buildWalkableSet(state, actDef) {
    const walkable = new Set(actDef?.walkableDef?.base || []);
    for (const gid of state?.unlockedGates || []) {
      const cells = actDef?.walkableDef?.gates?.[gid];
      if (cells) cells.forEach((cell) => walkable.add(cell));
    }
    for (const rm of actDef?.rooms || []) {
      if ((state?.sealedZones || []).includes(rm.id)) {
        const [c1, r1, c2, r2] = rm.rect;
        for (let c = c1; c <= c2; c++) {
          for (let r = r1; r <= r2; r++) walkable.delete(`${c},${r}`);
        }
      }
    }
    return walkable;
  }

  findBfsStep(walkable, sc, sr, gc, gr) {
    if (Math.max(Math.abs(sc - gc), Math.abs(sr - gr)) <= 1) return null;
    const startKey = `${sc},${sr}`;
    const visited = new Set([startKey]);
    const queue = [{ c: sc, r: sr, firstStep: null }];
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = cur.c + dc;
        const nr = cur.r + dr;
        const key = `${nc},${nr}`;
        if (!walkable.has(key) || visited.has(key)) continue;
        visited.add(key);
        const step = cur.firstStep || { dc, dr };
        if (Math.max(Math.abs(nc - gc), Math.abs(nr - gr)) <= 1) return step;
        queue.push({ c: nc, r: nr, firstStep: step });
      }
    }
    return null;
  }

  cancelAutoWalk() {
    if (this.autoWalkTimer) {
      clearInterval(this.autoWalkTimer);
      this.autoWalkTimer = null;
    }
    this.autoWalkNode = null;
  }

  startWalkToNode(node) {
    if (!node) return;
    this.cancelAutoWalk();
    this.autoWalkNode = node;
    this.setWaypoint({ c: node.c, r: node.r, label: node.title, kind: 'quest' });

    const stepTick = () => {
      const state = this.getState();
      const uid = this.getMyUid();
      const me = state?.players?.find((p) => p.uid === uid);
      if (!state || !me || state.phase !== 'playing' || !this.autoWalkNode) {
        this.cancelAutoWalk();
        return;
      }
      const targetNode = this.autoWalkNode;
      if (Math.max(Math.abs(me.c - targetNode.c), Math.abs(me.r - targetNode.r)) <= 1) {
        this.cancelAutoWalk();
        this.targetYaw = Math.atan2(targetNode.r + 0.5 - (me.r + 0.5), targetNode.c + 0.5 - (me.c + 0.5));
        this.sendYawThrottled();
        this.triggerTargetAction({ kind: 'node', id: targetNode.id, node: targetNode });
        return;
      }
      const actDef = ACTS[state.act || 1];
      const walkable = this.buildWalkableSet(state, actDef);
      const step = this.findBfsStep(walkable, me.c, me.r, targetNode.c, targetNode.r);
      if (!step) {
        this.cancelAutoWalk();
        this.onStatusToast?.(`🚧 【${targetNode.title}】前方有尚未解鎖的大門或隔間，請先查看任務提示！`, 'warn');
        return;
      }
      this.targetYaw = Math.atan2(targetNode.r + 0.5 - (me.r + 0.5), targetNode.c + 0.5 - (me.c + 0.5));
      this.isStepping = true;
      this.lastMoveTapAt = Date.now();
      this.playSfx('step');
      this.onMove?.(step.dc, step.dr, this.targetYaw);
    };

    stepTick();
    this.autoWalkTimer = setInterval(stepTick, 540);
  }

  // 把 Minecraft 十字鍵「前進/後退/左橫移/右橫移」換算成當前視角面朝的最近可行走格子（遇牆自動斜向滑步）
  stepRelative(forwardDir, strafeDir) {
    this.cancelAutoWalk();
    this.ensureAudio();
    const state = this.getState();
    const uid = this.getMyUid();
    const me = state?.players?.find((p) => p.uid === uid);
    if (!me) return;
    const actDef = ACTS[state.act || 1];
    if (!actDef) return;

    const fx = Math.cos(this.targetYaw) * forwardDir - Math.sin(this.targetYaw) * strafeDir;
    const fy = Math.sin(this.targetYaw) * forwardDir + Math.cos(this.targetYaw) * strafeDir;

    const candA = Math.abs(fx) >= Math.abs(fy)
      ? { dc: fx >= 0 ? 1 : -1, dr: 0 }
      : { dc: 0, dr: fy >= 0 ? 1 : -1 };
    const candB = Math.abs(fx) >= Math.abs(fy)
      ? { dc: 0, dr: fy >= 0 ? 1 : -1 }
      : { dc: fx >= 0 ? 1 : -1, dr: 0 };

    const walkable = this.buildWalkableSet(state, actDef);
    let chosen = candA;
    if (!walkable.has(`${me.c + candA.dc},${me.r + candA.dr}`)) {
      if (walkable.has(`${me.c + candB.dc},${me.r + candB.dr}`)) {
        chosen = candB;
      }
    }
    this.isStepping = true;
    this.lastMoveTapAt = Date.now();
    this.playSfx('step');
    this.onMove?.(chosen.dc, chosen.dr, this.targetYaw);
  }

  bindPointerLook() {
    if (!this.canvas) return;
    this.canvas.style.touchAction = 'none';

    this.canvas.addEventListener('pointerdown', (e) => {
      this.ensureAudio();
      this.dragState = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: 0,
      };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragState || e.pointerId !== this.dragState.id) return;
      const dxScreen = e.clientX - this.dragState.lastX;
      const dyScreen = e.clientY - this.dragState.lastY;
      this.dragState.lastX = e.clientX;
      this.dragState.lastY = e.clientY;
      this.dragState.moved += Math.abs(dxScreen) + Math.abs(dyScreen);

      const rotated = this.isLandscapeRotated();
      const dx = rotated ? dyScreen : dxScreen;
      const dy = rotated ? -dxScreen : dyScreen;

      this.targetYaw += dx * 0.0072;
      this.targetPitch = Math.max(-0.28, Math.min(0.3, this.targetPitch - dy * 0.0045));
      this.sendYawThrottled();
    });

    const endDrag = (e) => {
      if (!this.dragState || e.pointerId !== this.dragState.id) return;
      const wasTap = this.dragState.moved < 10;
      this.dragState = null;
      if (!wasTap) return;

      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const rotated = this.isLandscapeRotated();
      const u = rotated ? (e.clientY - rect.top) / rect.height : (e.clientX - rect.left) / rect.width;
      const v = rotated ? (rect.right - e.clientX) / rect.width : (e.clientY - rect.top) / rect.height;
      const ndcX = Math.max(-1, Math.min(1, u * 2 - 1));
      const ndcY = Math.max(-1, Math.min(1, -(v * 2 - 1)));

      const hit = this.world3d?.pickInteractableAt(ndcX, ndcY);
      const state = this.getState();
      const me = state?.players?.find((p) => p.uid === this.getMyUid());

      if (hit && hit.kind === 'node' && hit.node && me) {
        this.world3d?.setHighlightedTarget(hit.id);
        this.targetYaw = Math.atan2(hit.node.r + 0.5 - (me.r + 0.5), hit.node.c + 0.5 - (me.c + 0.5));
        this.sendYawThrottled();
        const inRange = Math.max(Math.abs(hit.node.c - me.c), Math.abs(hit.node.r - me.r)) <= 1;
        if (inRange) {
          this.triggerTargetAction(hit);
        } else {
          this.playSfx('ui');
          this.onStatusToast?.(`🚶 已點擊【${hit.node.title}】，正在自動走上前拿取／互動！`, 'info');
          this.startWalkToNode(hit.node);
        }
        return;
      }

      if (hit && hit.kind === 'player' && hit.player) {
        this.playSfx('ui');
        this.onStatusToast?.(`👋 隊友「${hit.player.nickname}」就在前方 ${hit.dist.toFixed(1)} 步處！`, 'info');
        return;
      }

      if (this.currentTarget && Math.hypot(ndcX, ndcY) < 0.45) {
        this.triggerTargetAction(this.currentTarget);
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  triggerTargetAction(target) {
    if (!target) {
      this.playSfx('interact');
      this.onInteract?.(null);
      return;
    }
    const state = this.getState();
    const me = state?.players?.find((p) => p.uid === this.getMyUid());
    if (target.kind === 'node' && target.node && me) {
      const inRange = Math.max(Math.abs(target.node.c - me.c), Math.abs(target.node.r - me.r)) <= 1;
      if (!inRange) {
        this.startWalkToNode(target.node);
        return;
      }
    }
    if (target.kind === 'node' && target.node?.type === 'npc' && target.node.speakerId) {
      this.playSfx('interact');
      this.onOpenNpcChat?.(target.node.speakerId, target.node.id);
      return;
    }
    this.playSfx('interact');
    this.onInteract?.(target);
  }

  startLoop() {
    const tick = () => {
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  getCurrentRoom(actDef, c, r) {
    if (!actDef?.rooms) return null;
    for (const rm of actDef.rooms) {
      const [c1, r1, c2, r2] = rm.rect;
      if (c >= c1 - 0.6 && c <= c2 + 0.6 && r >= r1 - 0.6 && r <= r2 + 0.6) {
        return rm;
      }
    }
    return actDef.rooms[0] || null;
  }

  normalizeAngle(a) {
    let x = a;
    while (x > Math.PI) x -= Math.PI * 2;
    while (x < -Math.PI) x += Math.PI * 2;
    return x;
  }

  getRoomWallTheme(roomId = '') {
    const id = String(roomId || '');
    if (id.includes('garage')) return { light: '#A67D53', dark: '#7D5836', trim: '#EEDBBE', floorA: '#B8A891', floorB: '#A6967E' };
    if (id.includes('mac')) return { light: '#4B678C', dark: '#364D6B', trim: '#D6E4F7', floorA: '#CFD6DF', floorB: '#C0C8D4' };
    if (id.includes('lisa')) return { light: '#9E6E52', dark: '#7A5139', trim: '#F6E2CE', floorA: '#DFCFC1', floorB: '#D1BFAE' };
    if (id.includes('pixar')) return { light: '#B06A4B', dark: '#8A4F35', trim: '#FAD8BE', floorA: '#DFD2C3', floorB: '#CFC0AF' };
    if (id.includes('next')) return { light: '#2D3440', dark: '#1E232B', trim: '#82A391', floorA: '#353C49', floorB: '#2A303B' };
    if (id.includes('boardroom') || id.includes('negotiation')) return { light: '#7A5E46', dark: '#5A4330', trim: '#F4C84C', floorA: '#CFC5B4', floorB: '#C0B5A2' };
    if (id.includes('cube') || id.includes('store') || id.includes('keynote')) return { light: '#8E97A4', dark: '#67707D', trim: '#F5F7FA', floorA: '#DFE3EA', floorB: '#CFD5DE' };
    return { light: '#D8CFC0', dark: '#B9AF9E', trim: '#202326', floorA: '#E5DEC9', floorB: '#D7CEB7' };
  }

  render() {
    const ctx = this.ctx;
    if (!ctx || !this.canvas) return;
    this.syncCanvasSize();
    const state = this.getState();
    const uid = this.getMyUid();
    const W = this.logicalW;
    const H = this.logicalH;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const me = state?.players?.find((p) => p.uid === uid);
    if (!state || !me) {
      ctx.fillStyle = '#EAE2D2';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#5F625F';
      ctx.font = '700 15px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('連線進入矽谷園區 3D 現場中…', W / 2, H / 2);
      return;
    }

    // 1. 連續插值追蹤移動與 360° 旋轉
    const tx = me.c + 0.5;
    const ty = me.r + 0.5;
    const stepDelta = Math.hypot(tx - this.visC, ty - this.visR);
    this.visC += (tx - this.visC) * 0.24;
    this.visR += (ty - this.visR) * 0.24;
    this.yaw += (this.targetYaw - this.yaw) * 0.26;
    this.pitch += (this.targetPitch - this.pitch) * 0.24;
    if (!this.dragState) {
      this.targetPitch *= 0.985;
    }
    if (stepDelta > 0.04 || Date.now() - this.lastMoveTapAt < 260) {
      this.stepPhase += 0.22;
    }

    const actDef = ACTS[state.act || 1];
    const room = this.getCurrentRoom(actDef, this.visC, this.visR);
    const normYaw = this.normalizeAngle(this.yaw);
    const dirInfo = this.getCompassSector(normYaw);
    const now = Date.now();
    const bobMeters = Math.sin(this.stepPhase) * (stepDelta > 0.03 ? 0.055 : 0.008);

    // ★ 主路徑：True WebGL 3D World（Three.js）— 真正 360° 零切圖實景空間＋3D 物品直點拾取！
    if (this.world3d) {
      const projected = this.world3d.renderAndCollectProjections({
        state,
        me,
        actDef,
        visC: this.visC,
        visR: this.visR,
        yaw: this.yaw,
        pitch: this.pitch,
        bobOffset: bobMeters,
        waypoint: this.waypoint,
        hudWidth: W,
        hudHeight: H,
      });

      projected.sort((a, b) => b.dist - a.dist);
      let bestTarget = null;
      let bestCenterScore = Infinity;

      for (const ent of projected) {
        const centerDist = Math.abs(ent.sx - W / 2);
        if (
          (ent.kind === 'node' || ent.kind === 'player') &&
          centerDist < Math.min(95, W * 0.24) &&
          ent.dist < 4.5 &&
          centerDist + ent.dist * 10 < bestCenterScore
        ) {
          bestCenterScore = centerDist + ent.dist * 10;
          bestTarget = ent;
        }
        const shortLbl = ent.label.length > 15 ? ent.label.slice(0, 15) + '…' : ent.label;
        this.drawFloatingTag(ctx, ent.sx, ent.sy, shortLbl, ent.color, ent.scale);
      }

      this.world3d.setHighlightedTarget(bestTarget?.kind === 'node' ? bestTarget.id : null);
      this.currentTarget = bestTarget;
      const tInRange = bestTarget?.kind === 'node' && bestTarget.node
        ? Math.max(Math.abs(bestTarget.node.c - me.c), Math.abs(bestTarget.node.r - me.r)) <= 1
        : false;
      const nextKey = `${bestTarget?.id || ''}:${tInRange}`;
      if (nextKey !== this.currentTargetKey) {
        this.currentTargetKey = nextKey;
        this.onTargetChange?.(bestTarget, tInRange);
      }

      this.drawHudOverlay(ctx, W, H, state, actDef, me, room, dirInfo, normYaw, bestTarget, true);
      return;
    }

    // 備援路徑（僅當瀏覽器無 WebGL 時使用 2.5D 光線投射）
    ctx.fillStyle = '#EAE2D2';
    ctx.fillRect(0, 0, W, H);
    const sceneUrl = room?.fpViews?.[dirInfo.key] || room?.fpScene || FP_SCENES.cupertino;
    if (sceneUrl !== this.lastSceneUrl) {
      if (this.lastSceneUrl) this.prevSceneUrl = this.lastSceneUrl;
      this.lastSceneUrl = sceneUrl;
      this.sceneFade = this.prevSceneUrl ? 0.12 : 1;
    }
    this.sceneFade = Math.min(1, this.sceneFade + 0.14);

    const bgImg = this.getImg(sceneUrl);
    const bobY = Math.sin(this.stepPhase) * (stepDelta > 0.03 ? 4.2 : 0.7);
    const horizonY = Math.round(H * 0.5 + bobY);

    // 2. 天空／場域全景藝術天花與開闊天窗（隨完整 360° yaw 連續環景平移）
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, '#222834');
    skyGrad.addColorStop(1, '#4C5566');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, horizonY + 8);

    if (bgImg) {
      const panoW = W * 1.45;
      const panoH = H * 0.86;
      const panRatio = (normYaw / Math.PI) * 0.48; // -0.48..0.48
      const px = (W - panoW) / 2 - panRatio * (panoW - W);
      ctx.save();
      ctx.globalAlpha = 0.78 * this.sceneFade;
      ctx.drawImage(bgImg, px, Math.max(-30, bobY * 0.5 - 14), panoW, panoH);
      ctx.restore();
    }

    // 3. 世界座標透視地板（與牆體同一水平線與空間深度感）
    const theme = this.getRoomWallTheme(room?.id);
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, H);
    floorGrad.addColorStop(0, '#2F2C27');
    floorGrad.addColorStop(0.28, theme.floorB);
    floorGrad.addColorStop(1, theme.floorA);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, W, H - horizonY);

    // 4. 建立即時格線障礙圖供 360° 連續光線投射（walkable / locked gates / sealed rooms）
    const walkable = new Set(actDef?.walkableDef?.base || []);
    const unlockedSet = new Set(state.unlockedGates || []);
    const lockedGateCells = new Set();
    for (const [gid, cells] of Object.entries(actDef?.walkableDef?.gates || {})) {
      if (unlockedSet.has(gid)) {
        cells.forEach((cell) => walkable.add(cell));
      } else {
        cells.forEach((cell) => lockedGateCells.add(cell));
      }
    }
    const sealedCells = new Set();
    for (const rm of actDef?.rooms || []) {
      if ((state.sealedZones || []).includes(rm.id)) {
        const [c1, r1, c2, r2] = rm.rect;
        for (let c = c1; c <= c2; c++) {
          for (let r = r1; r <= r2; r++) {
            walkable.delete(`${c},${r}`);
            sealedCells.add(`${c},${r}`);
          }
        }
      }
    }

    // 5. 真・360° 無縫 DDA 光線投射牆面（無魚眼變形！每一度轉頭都會看到牆角、走廊與閘門平滑轉動）
    const dirX = Math.cos(this.yaw);
    const dirY = Math.sin(this.yaw);
    const fovScale = 0.78;
    const planeX = -dirY * fovScale;
    const planeY = dirX * fovScale;
    const numRays = 112;
    const colW = W / numRays;
    const zBuffer = new Float32Array(numRays);

    for (let i = 0; i < numRays; i++) {
      const cameraX = (2 * i) / numRays - 1;
      const rayDirX = dirX + planeX * cameraX;
      const rayDirY = dirY + planeY * cameraX;

      let mapX = Math.floor(this.visC);
      let mapY = Math.floor(this.visR);
      const deltaDistX = Math.abs(rayDirX) < 1e-6 ? 1e30 : Math.abs(1 / rayDirX);
      const deltaDistY = Math.abs(rayDirY) < 1e-6 ? 1e30 : Math.abs(1 / rayDirY);

      let stepX = 1;
      let sideDistX = 0;
      if (rayDirX < 0) {
        stepX = -1;
        sideDistX = (this.visC - mapX) * deltaDistX;
      } else {
        stepX = 1;
        sideDistX = (mapX + 1.0 - this.visC) * deltaDistX;
      }

      let stepY = 1;
      let sideDistY = 0;
      if (rayDirY < 0) {
        stepY = -1;
        sideDistY = (this.visR - mapY) * deltaDistY;
      } else {
        stepY = 1;
        sideDistY = (mapY + 1.0 - this.visR) * deltaDistY;
      }

      let hitKind = null; // null | 'wall' | 'gate' | 'sealed'
      let side = 0;
      for (let step = 0; step < 22; step++) {
        if (sideDistX < sideDistY) {
          sideDistX += deltaDistX;
          mapX += stepX;
          side = 0;
        } else {
          sideDistY += deltaDistY;
          mapY += stepY;
          side = 1;
        }
        const key = `${mapX},${mapY}`;
        if (mapX < 0 || mapY < 0 || mapX >= GRID.COLS || mapY >= GRID.ROWS) {
          hitKind = 'wall';
          break;
        }
        if (sealedCells.has(key)) {
          hitKind = 'sealed';
          break;
        }
        if (lockedGateCells.has(key)) {
          hitKind = 'gate';
          break;
        }
        if (!walkable.has(key)) {
          hitKind = 'wall';
          break;
        }
      }

      if (!hitKind) {
        zBuffer[i] = 22;
        continue;
      }

      const perpDist = Math.max(0.22, side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY);
      zBuffer[i] = perpDist;

      // 讓太遠處 (> 9 格) 自然半透明露出後方時代風景畫，兼顧開放園區景深美感
      const fogAlpha = Math.max(0, Math.min(0.92, 1.05 - perpDist / 13.5));
      if (fogAlpha <= 0.04) continue;

      const wallH = Math.min(H * 1.4, (H * 0.78) / perpDist);
      const topY = horizonY - wallH * 0.56;
      const sx = i * colW;

      let wallX = side === 0 ? this.visR + perpDist * rayDirY : this.visC + perpDist * rayDirX;
      wallX -= Math.floor(wallX);
      const isCornerSeam = wallX < 0.055 || wallX > 0.945;

      ctx.save();
      ctx.globalAlpha = fogAlpha;
      if (hitKind === 'gate') {
        // 半穿透紅色科技門閘欄柵（看得出未解鎖大門擋路與後方光影）
        const isBar = Math.floor(wallX * 6) % 2 === 0;
        ctx.fillStyle = isBar ? 'rgba(217, 84, 70, 0.72)' : 'rgba(255, 220, 210, 0.16)';
        ctx.fillRect(sx, topY, colW + 0.8, wallH);
        ctx.fillStyle = '#D95446';
        ctx.fillRect(sx, topY, colW + 0.8, Math.max(3, wallH * 0.08));
        ctx.fillRect(sx, topY + wallH - Math.max(3, wallH * 0.08), colW + 0.8, Math.max(3, wallH * 0.08));
      } else if (hitKind === 'sealed') {
        const stripe = Math.floor((wallX + (side ? 0.25 : 0)) * 5) % 2 === 0;
        ctx.fillStyle = stripe ? '#242730' : '#7A2D26';
        ctx.fillRect(sx, topY, colW + 0.8, wallH);
      } else {
        const cellRoom = this.getCurrentRoom(actDef, mapX, mapY);
        const wTheme = this.getRoomWallTheme(cellRoom?.id || room?.id);
        ctx.fillStyle = isCornerSeam ? 'rgba(32, 35, 38, 0.6)' : side === 1 ? wTheme.dark : wTheme.light;
        ctx.fillRect(sx, topY, colW + 0.8, wallH);
        // 建築上緣壓條與下緣踢腳線
        ctx.fillStyle = wTheme.trim;
        ctx.fillRect(sx, topY, colW + 0.8, Math.max(2, wallH * 0.045));
        ctx.fillStyle = 'rgba(20, 23, 28, 0.45)';
        ctx.fillRect(sx, topY + wallH - Math.max(2, wallH * 0.06), colW + 0.8, Math.max(2, wallH * 0.06));
      }
      ctx.restore();
    }

    // 6. 使用與射線牆面完全一致的攝影機矩陣 [dir, plane] 投影全部 3D 物件／NPC／同班隊友／追蹤導航信標！
    const invDet = 1.0 / (planeX * dirY - dirX * planeY);
    const projected = [];

    const pushEntity = (ent) => {
      const dx = ent.ec - this.visC;
      const dy = ent.er - this.visR;
      const dist = Math.hypot(dx, dy);
      if (dist > 14 || dist < 0.22) return;

      const transformX = invDet * (dirY * dx - dirX * dy);
      const transformY = invDet * (-planeY * dx + planeX * dy); // 真實前後深度
      if (transformY <= 0.28) return;

      const sx = (W / 2) * (1 + transformX / transformY);
      if (sx < -90 || sx > W + 90) return;

      // 確認是否有實牆擋在前面（除非是導航光束或全場廣播 GPS）
      const rayIdx = Math.max(0, Math.min(numRays - 1, Math.floor((sx / W) * numRays)));
      const occluded = transformY > zBuffer[rayIdx] + 0.35;
      if (occluded && ent.kind !== 'waypoint' && ent.kind !== 'pin') return;

      const scale = Math.min(2.15, Math.max(0.24, 2.05 / (transformY + 0.25)));
      const groundY = horizonY + Math.min(H * 0.44, (0.39 * H) / transformY);
      projected.push({ ...ent, dist, depth: transformY, sx, scale, groundY, occluded });
    };

    for (const node of actDef?.nodes || []) {
      if (node.missionType === 'side' && node.role !== me.role && !me.isDev) continue;
      if (node.type === 'pickup' && (state.solvedNodes || []).includes(node.id)) continue;
      const solved = (state.solvedNodes || []).includes(node.id);
      pushEntity({
        kind: 'node',
        id: node.id,
        ec: node.c + 0.5,
        er: node.r + 0.5,
        node,
        solved,
        label: node.title,
      });
    }

    for (const p of state.players || []) {
      if (p.uid === me.uid) continue;
      pushEntity({
        kind: 'player',
        id: p.uid,
        ec: p.c + 0.5,
        er: p.r + 0.5,
        player: p,
        label: p.nickname,
      });
    }

    for (const pin of state.locationPins || []) {
      if (pin.act !== state.act || now - pin.at > 65_000) continue;
      pushEntity({
        kind: 'pin',
        id: pin.id,
        ec: pin.c + 0.5,
        er: pin.r + 0.5,
        pin,
        label: `🚩 ${pin.fromName} 集結中`,
      });
    }

    if (this.waypoint) {
      pushEntity({
        kind: 'waypoint',
        id: 'active_wp',
        ec: this.waypoint.c + 0.5,
        er: this.waypoint.r + 0.5,
        label: `🎯 ${this.waypoint.label || '追蹤目標'}`,
      });
    }

    projected.sort((a, b) => b.depth - a.depth);
    let bestTarget = null;
    let bestCenterScore = Infinity;

    for (const ent of projected) {
      const centerDist = Math.abs(ent.sx - W / 2);
      if (
        (ent.kind === 'node' || ent.kind === 'player') &&
        !ent.occluded &&
        centerDist < 85 &&
        ent.dist < 3.6 &&
        centerDist + ent.dist * 10 < bestCenterScore
      ) {
        bestCenterScore = centerDist + ent.dist * 10;
        bestTarget = ent;
      }

      ctx.save();
      const s = ent.scale;
      if (ent.occluded) ctx.globalAlpha = 0.62;

      ctx.fillStyle = 'rgba(18, 20, 24, 0.34)';
      ctx.beginPath();
      ctx.ellipse(ent.sx, ent.groundY + 4 * s, 30 * s, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      if (ent.kind === 'node') {
        const n = ent.node;
        if (n.type === 'npc' && n.speakerId && CHARACTERS[n.speakerId]) {
          const ch = CHARACTERS[n.speakerId];
          const frames = ch.spriteFrames;
          const imgUrl = Array.isArray(frames) && frames.length
            ? frames[Math.floor(now / 380) % frames.length]
            : ch.portraitUrl || ch.chibiUrl;
          const img = this.getImg(imgUrl);
          const figH = 148 * s;
          const figW = 148 * s;
          if (img) ctx.drawImage(img, ent.sx - figW / 2, ent.groundY - figH + 6 * s, figW, figH);
          this.drawFloatingTag(ctx, ent.sx, ent.groundY - figH - 8 * s, `💬 ${ch.name}`, ch.color || '#F47742', s);
        } else {
          const pedW = 54 * s;
          const pedH = 54 * s;
          const ic = this.getImg(n.iconUrl || UI_ICONS.interact);
          const glowColor = ent.solved ? '#82A391' : n.missionType === 'side' ? '#9C6ADE' : '#F4C84C';
          ctx.fillStyle = 'rgba(255, 250, 240, 0.92)';
          ctx.strokeStyle = glowColor;
          ctx.lineWidth = Math.max(1.8, 3 * s);
          const py = ent.groundY - pedH - 12 * s + Math.sin(now / 340 + ent.ec) * 4 * s;
          ctx.beginPath();
          ctx.arc(ent.sx, py + pedH / 2, pedW * 0.54, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (ic) ctx.drawImage(ic, ent.sx - pedW * 0.36, py + pedH * 0.14, pedW * 0.72, pedH * 0.72);
          const shortLbl = n.title.length > 12 ? n.title.slice(0, 12) + '…' : n.title;
          this.drawFloatingTag(ctx, ent.sx, py - 10 * s, shortLbl, glowColor, s);
        }
      } else if (ent.kind === 'player') {
        const p = ent.player;
        const role = ROLES[p.role] || ROLES.hardware;
        const img = this.getImg(role.chibiUrl);
        const figH = 128 * s;
        if (img) {
          ctx.globalAlpha = p.status === 'sleeping' ? 0.58 : 1;
          ctx.drawImage(img, ent.sx - figH / 2, ent.groundY - figH + 4 * s, figH, figH);
          ctx.globalAlpha = 1;
        }
        const tagText = p.status === 'sleeping' ? `${p.nickname} (Zzz)` : p.nickname;
        this.drawFloatingTag(ctx, ent.sx, ent.groundY - figH - 8 * s, tagText, role.color, s);
      } else if (ent.kind === 'pin' || ent.kind === 'waypoint') {
        const isWp = ent.kind === 'waypoint';
        const beamH = (isWp ? 180 : 140) * s * (1 + 0.12 * Math.sin(now / 220));
        ctx.fillStyle = isWp ? 'rgba(67, 140, 200, 0.28)' : 'rgba(217, 84, 70, 0.24)';
        ctx.fillRect(ent.sx - 10 * s, ent.groundY - beamH, 20 * s, beamH);
        this.drawFloatingTag(
          ctx,
          ent.sx,
          ent.groundY - beamH - 8 * s,
          `${ent.label} (${ent.dist.toFixed(0)}m)`,
          isWp ? '#438CC8' : '#D95446',
          Math.max(0.45, s)
        );
      }
      ctx.restore();
    }

    this.currentTarget = bestTarget;
    const fbInRange = bestTarget?.kind === 'node' && bestTarget.node
      ? Math.max(Math.abs(bestTarget.node.c - me.c), Math.abs(bestTarget.node.r - me.r)) <= 1
      : false;
    const fbKey = `${bestTarget?.id || ''}:${fbInRange}`;
    if (fbKey !== this.currentTargetKey) {
      this.currentTargetKey = fbKey;
      this.onTargetChange?.(bestTarget, fbInRange);
    }
    this.drawHudOverlay(ctx, W, H, state, actDef, me, room, dirInfo, normYaw, bestTarget, false);
  }

  drawHudOverlay(ctx, W, H, state, actDef, me, room, dirInfo, normYaw, bestTarget, is3dMode = false) {
    // 7. 空間羅盤＋全向角＋導航距離（預留頂端 y=42px 給畫面內 HUD 狀態列，零重疊）
    const topOffset = 42;
    const deg = ((Math.round((normYaw * 180) / Math.PI) % 360) + 360) % 360;
    let wpHint = '';
    if (this.waypoint) {
      const wpDist = Math.hypot(this.waypoint.c + 0.5 - this.visC, this.waypoint.r + 0.5 - this.visR);
      if (wpDist < 1.3) {
        this.waypoint = null;
        this.cancelAutoWalk();
      } else {
        const wpAng = Math.atan2(this.waypoint.r + 0.5 - this.visR, this.waypoint.c + 0.5 - this.visC);
        const rel = this.normalizeAngle(wpAng - normYaw);
        const arrow = Math.abs(rel) < 0.35 ? '⬆ 前方' : rel > 0 ? '➡ 右轉' : '⬅ 左轉';
        wpHint = ` · 🎯 ${arrow} ${wpDist.toFixed(0)}步`;
      }
    }

    const radarW = W < 480 ? 94 : 124;
    ctx.save();
    const compactRoom = W < 480 ? (room?.label || '園區').slice(0, 12) : (room?.label || actDef?.title || '園區');
    const modePrefix = is3dMode ? '🧊' : '👁';
    const badgeLabel = `${modePrefix} ${compactRoom} · ${dirInfo.label.split(' ')[0]} ${deg}°${wpHint}`;
    ctx.font = `800 ${W < 480 ? 10.5 : 11.5}px "Noto Sans TC", sans-serif`;
    const bw = Math.min(W - radarW - 26, ctx.measureText(badgeLabel).width + 16);
    ctx.fillStyle = 'rgba(20, 23, 30, 0.78)';
    this.roundRect(ctx, 8, topOffset, bw, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#F4C84C';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeLabel, 16, topOffset + 13, bw - 14);
    ctx.restore();

    if (this.showMiniMap && actDef) {
      this.drawMiniRadar(ctx, W, state, actDef, me, topOffset, radarW);
    }

    // 8. 準星鎖定光環（對準或靠近 3D 物件時亮金提示直接點拿！）
    const cx = W / 2;
    const cy = H * 0.48;
    ctx.save();
    ctx.strokeStyle = bestTarget ? '#F4C84C' : 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = bestTarget ? 2.4 : 1.8;
    if (bestTarget) {
      ctx.beginPath();
      ctx.arc(cx, cy, 15, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy);
    ctx.lineTo(cx + 8, cy);
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx, cy + 8);
    ctx.stroke();

    if (bestTarget && W >= 520) {
      const prompt = bestTarget.kind === 'node' && bestTarget.node?.type === 'npc'
        ? `💬 對準 ${bestTarget.label}（直接點擊人物即可對話）`
        : bestTarget.kind === 'player'
        ? `👤 隊友 ${bestTarget.label} (${bestTarget.dist.toFixed(1)}步)`
        : `✋ 可點擊 3D 物件拿取／互動：${bestTarget.label}`;
      ctx.font = '800 11.5px "Noto Sans TC", sans-serif';
      const pw = Math.min(W - 280, ctx.measureText(prompt).width + 24);
      ctx.fillStyle = 'rgba(20, 23, 30, 0.86)';
      this.roundRect(ctx, cx - pw / 2, H - 78, pw, 26, 13);
      ctx.fill();
      ctx.strokeStyle = '#F4C84C';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#F4C84C';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(prompt, cx, H - 65, pw - 16);
    }
    ctx.restore();
  }

  getCompassSector(yaw) {
    const deg = ((Math.round((yaw * 180) / Math.PI) % 360) + 360) % 360;
    if (deg >= 315 || deg < 45) return { key: 'east', label: '朝東 E', centerRad: 0 };
    if (deg >= 45 && deg < 135) return { key: 'south', label: '朝南 S', centerRad: Math.PI / 2 };
    if (deg >= 135 && deg < 225) return { key: 'west', label: '朝西 W', centerRad: Math.PI };
    return { key: 'north', label: '朝北 N', centerRad: -Math.PI / 2 };
  }

  getCompassLabel(yaw) {
    return this.getCompassSector(yaw).label;
  }

  drawFloatingTag(ctx, x, y, text, borderColor, scale) {
    if (scale < 0.34) return;
    const isNarrow = this.logicalW < 460;
    const fontSize = isNarrow ? 10 : 11;
    ctx.save();
    ctx.font = `800 ${fontSize}px "Noto Sans TC", sans-serif`;
    const w = ctx.measureText(text).width + 12;
    const h = isNarrow ? 18 : 20;
    ctx.fillStyle = 'rgba(255, 252, 246, 0.94)';
    this.roundRect(ctx, x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fill();
    ctx.strokeStyle = borderColor || '#202326';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#202326';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  drawMiniRadar(ctx, W, state, actDef, me, topOffset = 42, mw = 120) {
    const mh = mw < 105 ? 48 : 62;
    const mx = W - mw - 8;
    const my = topOffset;
    const sx = mw / GRID.COLS;
    const sy = mh / GRID.ROWS;

    ctx.save();
    ctx.fillStyle = 'rgba(20, 23, 30, 0.84)';
    this.roundRect(ctx, mx, my, mw, mh, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 200, 76, 0.72)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    for (const rm of actDef.rooms || []) {
      const [c1, r1, c2, r2] = rm.rect;
      const sealed = (state.sealedZones || []).includes(rm.id);
      ctx.fillStyle = sealed ? 'rgba(217, 84, 70, 0.25)' : 'rgba(255, 252, 246, 0.16)';
      ctx.fillRect(mx + c1 * sx, my + r1 * sy, (c2 - c1 + 1) * sx, (r2 - r1 + 1) * sy);
    }

    for (const n of actDef.nodes || []) {
      if (n.missionType === 'side' && n.role !== me.role && !me.isDev) continue;
      if ((state.solvedNodes || []).includes(n.id)) continue;
      ctx.fillStyle = n.type === 'npc' ? '#F47742' : '#F4C84C';
      ctx.beginPath();
      ctx.arc(mx + (n.c + 0.5) * sx, my + (n.r + 0.5) * sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 自動同步繪製全班每位同事在雷達上的位置（免手動傳定位就找得到人！）
    for (const pl of state.players || []) {
      if (pl.uid === me.uid) continue;
      const roleCol = ROLES[pl.role]?.color || '#82A391';
      ctx.fillStyle = pl.status === 'sleeping' ? 'rgba(180,180,180,0.55)' : roleCol;
      ctx.beginPath();
      ctx.arc(mx + (pl.c + 0.5) * sx, my + (pl.r + 0.5) * sy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pin of state.locationPins || []) {
      if (pin.act !== state.act || Date.now() - pin.at > 65_000) continue;
      ctx.fillStyle = '#D95446';
      ctx.beginPath();
      ctx.arc(mx + (pin.c + 0.5) * sx, my + (pin.r + 0.5) * sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const px = mx + this.visC * sx;
    const py = my + this.visR * sy;

    if (this.waypoint) {
      const wx = mx + (this.waypoint.c + 0.5) * sx;
      const wy = my + (this.waypoint.r + 0.5) * sy;
      ctx.strokeStyle = 'rgba(67, 140, 200, 0.85)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#438CC8';
      ctx.beginPath();
      ctx.arc(wx, wy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(this.yaw);
    ctx.fillStyle = 'rgba(244, 200, 76, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 14, -0.5, 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(px, py, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}
