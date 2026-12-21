// 手機端「第一人稱 2.5D 實景透視視窗」＋「Minecraft 手機版（PE）操控引擎」
import { GRID, ROLES, CHARACTERS, ACTS, FP_SCENES, UI_ICONS } from './game-data.js';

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

    this.visC = 3;
    this.visR = 6;
    this.yaw = 0; // 0 = East (+c), PI/2 = South (+r), PI = West (-c), -PI/2 = North (-r)
    this.targetYaw = 0;
    this.stepPhase = 0;
    this.isStepping = false;
    this.lastMoveTapAt = 0;
    this.lastTurnSentAt = 0;
    this.currentTarget = null;
    this.showMiniMap = true;
    this.lastSceneUrl = '';
    this.prevSceneUrl = '';
    this.sceneFade = 1;

    this.imgCache = new Map();
    this.dragState = null;
    this.dpadRepeatTimer = null;

    this.preloadScenes();
    this.bindPointerLook();
    this.startLoop();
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

  // 把 Minecraft 十字鍵「前進/後退/左橫移/右橫移」換算成當前視角面朝的最近可行走格子（遇牆自動斜向滑步）
  stepRelative(forwardDir, strafeDir) {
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

    const walkable = new Set(actDef.walkableDef.base);
    for (const gid of state.unlockedGates || []) {
      const cells = actDef.walkableDef.gates[gid];
      if (cells) cells.forEach((cell) => walkable.add(cell));
    }
    for (const rm of actDef.rooms || []) {
      if ((state.sealedZones || []).includes(rm.id)) {
        const [c1, r1, c2, r2] = rm.rect;
        for (let c = c1; c <= c2; c++) {
          for (let r = r1; r <= r2; r++) walkable.delete(`${c},${r}`);
        }
      }
    }

    let chosen = candA;
    if (!walkable.has(`${me.c + candA.dc},${me.r + candA.dr}`)) {
      if (walkable.has(`${me.c + candB.dc},${me.r + candB.dr}`)) {
        chosen = candB;
      }
    }
    this.isStepping = true;
    this.lastMoveTapAt = Date.now();
    this.onMove?.(chosen.dc, chosen.dr, this.targetYaw);
  }

  bindPointerLook() {
    if (!this.canvas) return;
    this.canvas.style.touchAction = 'none';

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragState = { id: e.pointerId, startX: e.clientX, lastX: e.clientX, moved: 0 };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragState || e.pointerId !== this.dragState.id) return;
      const dx = e.clientX - this.dragState.lastX;
      this.dragState.lastX = e.clientX;
      this.dragState.moved += Math.abs(dx);
      this.targetYaw += dx * 0.0085;
      this.sendYawThrottled();
    });

    const endDrag = (e) => {
      if (!this.dragState || e.pointerId !== this.dragState.id) return;
      const wasTap = this.dragState.moved < 8;
      this.dragState = null;
      if (wasTap && this.currentTarget) {
        this.triggerTargetAction(this.currentTarget);
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  triggerTargetAction(target) {
    if (!target) {
      this.onInteract?.(null);
      return;
    }
    if (target.kind === 'node' && target.node?.type === 'npc' && target.node.speakerId) {
      // 如果眼前對著 NPC 且就在互動範圍內，開啟互動並引導對話！
      this.onOpenNpcChat?.(target.node.speakerId);
      return;
    }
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

  render() {
    const ctx = this.ctx;
    if (!ctx || !this.canvas) return;
    const state = this.getState();
    const uid = this.getMyUid();
    const W = this.canvas.width;
    const H = this.canvas.height;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#EAE2D2';
    ctx.fillRect(0, 0, W, H);

    const me = state?.players?.find((p) => p.uid === uid);
    if (!state || !me) {
      ctx.fillStyle = '#5F625F';
      ctx.font = '700 16px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('連線進入矽谷園區現場中…', W / 2, H / 2);
      return;
    }

    // 平滑追蹤位置與視角旋轉
    const tx = me.c + 0.5;
    const ty = me.r + 0.5;
    const stepDelta = Math.hypot(tx - this.visC, ty - this.visR);
    this.visC += (tx - this.visC) * 0.24;
    this.visR += (ty - this.visR) * 0.24;
    this.yaw += (this.targetYaw - this.yaw) * 0.26;
    if (stepDelta > 0.04 || Date.now() - this.lastMoveTapAt < 260) {
      this.stepPhase += 0.22;
    }

    const actDef = ACTS[state.act || 1];
    const room = this.getCurrentRoom(actDef, this.visC, this.visR);
    const normYaw = this.normalizeAngle(this.yaw);
    const dirInfo = this.getCompassSector(normYaw);
    const sceneUrl =
      room?.fpViews?.[dirInfo.key] || room?.fpScene || FP_SCENES.cupertino;
    if (sceneUrl !== this.lastSceneUrl) {
      if (this.lastSceneUrl) this.prevSceneUrl = this.lastSceneUrl;
      this.lastSceneUrl = sceneUrl;
      this.sceneFade = this.prevSceneUrl ? 0.08 : 1;
    }
    this.sceneFade = Math.min(1, this.sceneFade + 0.14);

    const bgImg = this.getImg(sceneUrl);
    const prevImg = this.prevSceneUrl && this.prevSceneUrl !== sceneUrl ? this.getImg(this.prevSceneUrl) : null;
    const now = Date.now();
    const bobY = Math.sin(this.stepPhase) * (stepDelta > 0.03 ? 4.5 : 1.0);
    const horizonY = H * 0.54 + bobY;

    // 1. 畫出第一人稱多角度眼平實景透視圖（隨東南西北方向切換房間不同視角＋扇區內微幅視差＋轉頭淡入）
    const relYaw = this.normalizeAngle(normYaw - dirInfo.centerRad); // -PI/4..PI/4
    const drawW = W * 1.32;
    const drawH = H * 1.12;
    const offsetX = (W - drawW) / 2 - (relYaw / (Math.PI / 4)) * (drawW - W) * 0.36;
    const offsetY = (H - drawH) / 2 + bobY * 0.7;

    if (prevImg && this.sceneFade < 1) {
      ctx.drawImage(prevImg, offsetX, offsetY, drawW, drawH);
    }
    if (bgImg) {
      ctx.save();
      ctx.globalAlpha = this.sceneFade;
      ctx.drawImage(bgImg, offsetX, offsetY, drawW, drawH);
      ctx.restore();
    }

    // 柔和氛圍壓暗底部以突出透視地板與人物站立立體感
    const floorGrad = ctx.createLinearGradient(0, horizonY - 20, 0, H);
    floorGrad.addColorStop(0, 'rgba(28, 25, 22, 0)');
    floorGrad.addColorStop(1, 'rgba(24, 22, 19, 0.34)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY - 20, W, H - horizonY + 20);

    // 1b. 若眼前 1～3 格內正對未解鎖的門閘或封鎖牆，顯示立體門鎖警示線
    const aheadC = Math.round(me.c + Math.cos(normYaw) * 1.5);
    const aheadR = Math.round(me.r + Math.sin(normYaw) * 1.5);
    const unlockedSet = new Set(state.unlockedGates || []);
    let aheadLockedGate = false;
    for (const [gid, cells] of Object.entries(actDef?.walkableDef?.gates || {})) {
      if (!unlockedSet.has(gid) && (cells.has(`${aheadC},${aheadR}`) || cells.has(`${Math.round(me.c + Math.cos(normYaw))},${Math.round(me.r + Math.sin(normYaw))}`))) {
        aheadLockedGate = true;
        break;
      }
    }
    if (aheadLockedGate) {
      ctx.save();
      ctx.fillStyle = 'rgba(217, 84, 70, 0.16)';
      ctx.fillRect(W * 0.28, H * 0.24, W * 0.44, H * 0.42);
      ctx.strokeStyle = 'rgba(217, 84, 70, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(W * 0.28, H * 0.24, W * 0.44, H * 0.42);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(32, 35, 38, 0.88)';
      this.roundRect(ctx, W / 2 - 110, H * 0.25, 220, 28, 14);
      ctx.fill();
      ctx.fillStyle = '#FFE3DD';
      ctx.font = '800 12px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔒 前方通道鎖定中（需解開本區主線）', W / 2, H * 0.25 + 14);
      ctx.restore();
    }

    // 1c. 極細微透視走廊地面導引線（強化前進步伐與距離空間感）
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 248, 232, 0.16)';
    ctx.lineWidth = 1;
    const vpX = W / 2 - relYaw * 160;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(vpX + i * 26, horizonY + 6);
      ctx.lineTo(W / 2 + i * 195, H);
      ctx.stroke();
    }
    ctx.restore();

    // 2. 收集視野內的全部互動物件、NPC、同房同學與 GPS 定位信標，做遠近透視投影！
    const projected = [];
    const fovHalf = 1.05; // ~120 度寬廣可視角
    const focalX = W * 0.64;

    const pushEntity = (ent) => {
      const dx = ent.ec - this.visC;
      const dy = ent.er - this.visR;
      const dist = Math.hypot(dx, dy);
      if (dist > 11.5 || dist < 0.25) return;

      const cos = Math.cos(this.yaw);
      const sin = Math.sin(this.yaw);
      // Camera space: forward = depth, right = lateral
      const depth = dx * cos + dy * sin;
      const lateral = -dx * sin + dy * cos;
      if (depth <= 0.35) return;
      const relAngle = Math.atan2(lateral, depth);
      if (Math.abs(relAngle) > fovHalf) return;

      const sx = W / 2 + (lateral / depth) * focalX;
      const scale = Math.min(2.15, Math.max(0.24, 2.2 / (depth + 0.35)));
      const groundY = horizonY + Math.min(H * 0.42, (0.98 / (depth + 0.35)) * (H * 0.48));
      projected.push({ ...ent, dist, depth, sx, scale, groundY });
    };

    // 節點（NPC / 拾取 / 寶箱 / 分歧門 / 集氣區 / 個人支線）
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

    // 其他同場同學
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

    // 收到或發出的即時 GPS 定位 Pin
    for (const pin of state.locationPins || []) {
      if (pin.act !== state.act) continue;
      if (now - pin.at > 65_000) continue;
      pushEntity({
        kind: 'pin',
        id: pin.id,
        ec: pin.c + 0.5,
        er: pin.r + 0.5,
        pin,
        label: `📍 ${pin.fromName} 位置`,
      });
    }

    // 遠到近排序繪製（Painter's Algorithm）
    projected.sort((a, b) => b.depth - a.depth);
    let bestTarget = null;
    let bestCenterScore = Infinity;

    for (const ent of projected) {
      const centerDist = Math.abs(ent.sx - W / 2);
      if (centerDist < 85 && ent.dist < 3.6 && centerDist + ent.dist * 10 < bestCenterScore) {
        bestCenterScore = centerDist + ent.dist * 10;
        bestTarget = ent;
      }

      ctx.save();
      const s = ent.scale;
      // 地面投影橢圓
      ctx.fillStyle = 'rgba(18, 20, 24, 0.34)';
      ctx.beginPath();
      ctx.ellipse(ent.sx, ent.groundY + 4 * s, 32 * s, 9 * s, 0, 0, Math.PI * 2);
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
          if (img) {
            ctx.drawImage(img, ent.sx - figW / 2, ent.groundY - figH + 6 * s, figW, figH);
          }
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
          if (ic) {
            ctx.drawImage(ic, ent.sx - pedW * 0.36, py + pedH * 0.14, pedW * 0.72, pedH * 0.72);
          }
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
      } else if (ent.kind === 'pin') {
        const pulse = 1 + 0.14 * Math.sin(now / 220);
        const beamH = 140 * s * pulse;
        ctx.fillStyle = 'rgba(217, 84, 70, 0.22)';
        ctx.fillRect(ent.sx - 10 * s, ent.groundY - beamH, 20 * s, beamH);
        this.drawFloatingTag(ctx, ent.sx, ent.groundY - beamH - 8 * s, ent.label, '#D95446', s);
      }
      ctx.restore();
    }

    this.currentTarget = bestTarget;

    // 3. 左上第一人稱當前空間與方向指示徽章
    ctx.save();
    const badgeLabel = `👁 ${room?.label || actDef?.title || '園區'} · ${dirInfo.label}（可滑動轉頭換角）`;
    ctx.font = '800 12px "Noto Sans TC", sans-serif';
    const bw = Math.min(W - 154, ctx.measureText(badgeLabel).width + 20);
    ctx.fillStyle = 'rgba(24, 26, 32, 0.82)';
    this.roundRect(ctx, 12, 10, bw, 34, 10);
    ctx.fill();
    ctx.fillStyle = '#F4C84C';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeLabel, 22, 27, bw - 18);
    ctx.restore();

    // 4. 右上 Google Maps 迷你方向雷達小地圖
    if (this.showMiniMap && actDef) {
      this.drawMiniRadar(ctx, W, state, actDef, me);
    }

    // 5. 正中央 Minecraft 準星 (Crosshair) 與鎖定互動目標框
    const cx = W / 2;
    const cy = H * 0.52;
    ctx.save();
    ctx.strokeStyle = bestTarget ? '#F4C84C' : 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = bestTarget ? 2.8 : 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy);
    ctx.lineTo(cx + 10, cy);
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx, cy + 10);
    ctx.stroke();

    if (bestTarget) {
      const prompt = bestTarget.kind === 'node' && bestTarget.node?.type === 'npc'
        ? `💬 準星鎖定：${bestTarget.label}（點擊談判／套話）`
        : bestTarget.kind === 'player'
        ? `👤 眼前夥伴：${bestTarget.label}（距離 ${bestTarget.dist.toFixed(1)}m）`
        : `🖐 準星鎖定：${bestTarget.label}（點擊互動）`;
      ctx.font = '800 12.5px "Noto Sans TC", sans-serif';
      const pw = Math.min(W - 36, ctx.measureText(prompt).width + 26);
      ctx.fillStyle = 'rgba(24, 26, 32, 0.9)';
      this.roundRect(ctx, cx - pw / 2, H - 46, pw, 30, 15);
      ctx.fill();
      ctx.strokeStyle = '#F4C84C';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#F4C84C';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(prompt, cx, H - 31);
    }
    ctx.restore();
  }

  getCompassSector(yaw) {
    const deg = ((Math.round((yaw * 180) / Math.PI) % 360) + 360) % 360;
    if (deg >= 315 || deg < 45) return { key: 'east', label: '面東 E', centerRad: 0 };
    if (deg >= 45 && deg < 135) return { key: 'south', label: '面南 S', centerRad: Math.PI / 2 };
    if (deg >= 135 && deg < 225) return { key: 'west', label: '面西 W', centerRad: Math.PI };
    return { key: 'north', label: '面北 N', centerRad: -Math.PI / 2 };
  }

  getCompassLabel(yaw) {
    return this.getCompassSector(yaw).label;
  }

  drawFloatingTag(ctx, x, y, text, borderColor, scale) {
    if (scale < 0.34) return;
    ctx.save();
    ctx.font = '800 11.5px "Noto Sans TC", sans-serif';
    const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = 'rgba(255, 252, 246, 0.94)';
    this.roundRect(ctx, x - w / 2, y - 10, w, 20, 10);
    ctx.fill();
    ctx.strokeStyle = borderColor || '#202326';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#202326';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  drawMiniRadar(ctx, W, state, actDef, me) {
    const mw = 128;
    const mh = 68;
    const mx = W - mw - 10;
    const my = 10;
    const sx = mw / GRID.COLS;
    const sy = mh / GRID.ROWS;

    ctx.save();
    ctx.fillStyle = 'rgba(24, 26, 32, 0.84)';
    this.roundRect(ctx, mx, my, mw, mh, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 200, 76, 0.7)';
    ctx.lineWidth = 1.4;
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

    for (const pin of state.locationPins || []) {
      if (pin.act !== state.act || Date.now() - pin.at > 65_000) continue;
      ctx.fillStyle = '#D95446';
      ctx.beginPath();
      ctx.arc(mx + (pin.c + 0.5) * sx, my + (pin.r + 0.5) * sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 自己位置與視野錐
    const px = mx + (this.visC) * sx;
    const py = my + (this.visR) * sy;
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
