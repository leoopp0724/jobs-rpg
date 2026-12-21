import {
  GRID,
  ROLES,
  CHARACTERS,
  SCENES,
  SAT_MAPS,
  ACTS,
  ITEMS,
  STICKERS,
  UI_ICONS,
  AUTHORITIES,
  evaluateDualImpactParadox,
  GROUP_CREDITS,
} from './game-data.js';
import { buildQrCanvas } from './qr-helper.js';

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapTextLines(ctx, text, maxWidth) {
  const tokens = String(text || '').match(/\n|[A-Za-z0-9.+/-]+|\s+|./g) || [];
  const lines = [];
  let cur = '';
  for (const tok of tokens) {
    if (tok === '\n') {
      lines.push(cur);
      cur = '';
      continue;
    }
    const next = cur + tok;
    if (ctx.measureText(next).width > maxWidth && cur.length > 0) {
      lines.push(cur.trimEnd());
      cur = tok.trimStart();
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export class StageRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.state = null;
    this.joinUrl = '';
    this.qrCanvas = null;
    this.images = {};
    this.iconCache = new Map();
    this.visualPlayers = new Map(); // uid -> { px, py, scale, alpha, facingLeft }
    this.particles = [];
    this.floatingPopups = [];
    this.prevMetrics = null;
    this.prevSolvedSet = new Set();
    this.prevAct = null;
    this.prevPhase = null;
    this.endingEnteredAt = 0;
    this.voteDisplayPct = { A: 0, B: 0 };
    this.rafId = null;
    this.preloadAssets();
  }

  getIcon(url) {
    if (!url) return null;
    if (!this.iconCache.has(url)) {
      const img = new Image();
      img.src = url;
      this.iconCache.set(url, img);
    }
    const im = this.iconCache.get(url);
    return im && im.complete && im.naturalWidth > 0 ? im : null;
  }

  preloadAssets() {
    const urls = {
      act1: SAT_MAPS[1] || '/assets/act1_garage_map.jpg',
      act2: SAT_MAPS[2] || '/assets/act2_exile_map.jpg',
      act3: SAT_MAPS[3] || '/assets/act3_keynote_map.jpg',
      emblem: '/assets/jobs_hero_emblem.jpg',
    };
    for (const [k, src] of Object.entries(urls)) {
      const img = new Image();
      img.src = src;
      this.images[k] = img;
    }
    const iconUrls = new Set([
      ...Object.values(ROLES).flatMap((r) => [r.iconUrl, r.chibiUrl]),
      ...Object.values(CHARACTERS).flatMap((c) => [c.portraitUrl, c.chibiUrl]),
      ...Object.values(SCENES),
      ...Object.values(ITEMS).map((i) => i.iconUrl),
      ...STICKERS.map((s) => s.iconUrl),
      ...Object.values(UI_ICONS),
      ...Object.values(ACTS).flatMap((a) => [
        ...a.nodes.map((n) => n.iconUrl),
        a.vote?.sceneUrl,
      ]),
    ]);
    for (const u of iconUrls) {
      if (u) this.getIcon(u);
    }
  }

  setJoinUrl(url) {
    if (url && url !== this.joinUrl) {
      this.joinUrl = url;
      this.qrCanvas = buildQrCanvas(url, 220, '#202326', '#FFFFFF');
    }
  }

  emitBurst(x, y, color = '#F4C84C', count = 14) {
    if (this.particles.length > 180) return;
    this.particles.push({
      type: 'ring',
      x,
      y,
      r: 8,
      maxR: 48,
      color,
      life: 0,
      maxLife: 28,
    });
    const palette = [color, '#F4C84C', '#F47742', '#438CC8', '#FFFFFF'];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 1.6 + Math.random() * 3.4;
      this.particles.push({
        type: 'spark',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.8,
        r: 2.5 + Math.random() * 2.5,
        color: palette[i % palette.length],
        life: 0,
        maxLife: 24 + Math.floor(Math.random() * 14),
      });
    }
  }

  emitDust(x, y) {
    if (this.particles.length > 180) return;
    this.particles.push({
      type: 'dust',
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * 0.5,
      vy: -0.35 - Math.random() * 0.35,
      r: 2.8 + Math.random() * 2.2,
      color: 'rgba(175, 162, 140, 0.72)',
      life: 0,
      maxLife: 18,
    });
  }

  emitConfetti(count = 28) {
    if (this.particles.length > 210) return;
    const colors = ['#F4C84C', '#F47742', '#438CC8', '#82A391', '#D95446'];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        type: 'confetti',
        x: 60 + Math.random() * (GRID.CANVAS_W - 120),
        y: 20 + Math.random() * 110,
        vx: (Math.random() - 0.5) * 2.2,
        vy: 1.4 + Math.random() * 2.4,
        r: 5 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.2,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 130 + Math.floor(Math.random() * 50),
      });
    }
  }

  emitPopup(x, y, text, color = '#202326', vy = -1.1) {
    if (this.floatingPopups.length > 24) this.floatingPopups.shift();
    this.floatingPopups.push({ x, y, vy, text, color, life: 0, maxLife: 48 });
  }

  updateAndDrawEffects(ctx, W, H, confettiOnly = false) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life++;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (confettiOnly && pt.type !== 'confetti') continue;
      const t = pt.life / pt.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      if (pt.type === 'ring') {
        const rad = pt.r + (pt.maxR - pt.r) * (1 - Math.pow(1 - t, 2));
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1, 3.5 * (1 - t));
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.type === 'spark') {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.08;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.type === 'dust') {
        pt.x += pt.vx;
        pt.y += pt.vy;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * (1 + t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.type === 'confetti') {
        pt.x += pt.vx + Math.sin(pt.life * 0.12) * 0.5;
        pt.y += pt.vy;
        pt.rot += pt.vrot;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.fillStyle = pt.color;
        ctx.fillRect(-pt.r / 2, -pt.r / 3, pt.r, pt.r * 0.65);
      }
      ctx.restore();
    }

    if (!confettiOnly) {
      for (let i = this.floatingPopups.length - 1; i >= 0; i--) {
        const pop = this.floatingPopups[i];
        pop.life++;
        if (pop.life >= pop.maxLife) {
          this.floatingPopups.splice(i, 1);
          continue;
        }
        pop.y += pop.vy;
        const alpha = pop.life > pop.maxLife * 0.6 ? Math.max(0, 1 - (pop.life - pop.maxLife * 0.6) / (pop.maxLife * 0.4)) : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 15px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#FFFFFF';
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }
    }

    if (confettiOnly && this.state?.phase === 'ended') {
      const secrets = this.state.truthRevealTimeline || [];
      const dual = this.state.dualImpact;
      if (secrets.length > 0) {
        const cardW = 540;
        const cardH = 124;
        const cardX = W - cardW - 28;
        const cardY = H - cardH - 54;
        const idx = Math.floor((Date.now() / 4200) % secrets.length);
        const item = secrets[idx];
        ctx.save();
        ctx.fillStyle = 'rgba(20, 23, 30, 0.92)';
        roundRect(ctx, cardX, cardY, cardW, cardH, 14);
        ctx.fill();
        ctx.strokeStyle = item.isLie || item.betrayalTriggered ? '#D95446' : '#F4C84C';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#F4C84C';
        ctx.font = '800 13px "Noto Sans TC", sans-serif';
        ctx.fillText(
          `🕵️ NPC 陰暗面黑箱解密 (${idx + 1}/${secrets.length})｜${item.npcName} ${item.isLie ? '【當時其實在說謊！】' : ''}`,
          cardX + 16,
          cardY + 24
        );
        ctx.fillStyle = '#D9E0EB';
        ctx.font = '600 12.5px "Noto Sans TC", sans-serif';
        ctx.fillText(`表面回應：「${String(item.publicReply || '').slice(0, 34)}…」`, cardX + 16, cardY + 50);
        ctx.fillStyle = '#FF9F89';
        ctx.font = '700 12.5px "Noto Sans TC", sans-serif';
        const innerLines = wrapTextLines(ctx, `真實內心戲：${item.privateThought || ''}`, cardW - 32);
        innerLines.slice(0, 2).forEach((ln, i) => {
          ctx.fillText(ln, cardX + 16, cardY + 76 + i * 20);
        });
        ctx.restore();
      }
      if (dual?.evaluation) {
        ctx.save();
        ctx.fillStyle = 'rgba(32, 35, 38, 0.9)';
        roundRect(ctx, 28, H - 98, 430, 44, 12);
        ctx.fill();
        ctx.strokeStyle = '#82A391';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#F4C84C';
        ctx.font = '800 12.5px "Noto Sans TC", sans-serif';
        ctx.fillText(`⚖️ 雙極結果 (+${dual.posImpact} / -${dual.negCost})：${dual.evaluation.label}`.slice(0, 42), 42, H - 72);
        ctx.restore();
      }
    }
  }

  setState(state) {
    this.state = state;
    const now = Date.now();
    const beat = state?.storyBeat;
    if (beat?.id && beat.id !== this.lastBeatId) {
      this.lastBeatId = beat.id;
      this.lastBeatReceivedAt = now;
    }

    if (state?.act !== this.prevAct) {
      this.prevAct = state?.act;
      this.prevSolvedSet = new Set(state?.solvedNodes || []);
    } else if (state?.phase === 'playing' && Array.isArray(state?.solvedNodes)) {
      const actNodes = ACTS[state.act || 1]?.nodes || [];
      for (const id of state.solvedNodes) {
        if (!this.prevSolvedSet.has(id)) {
          this.prevSolvedSet.add(id);
          const node = actNodes.find((n) => n.id === id);
          if (node) {
            const pt = this.cellCenter(node.c, node.r);
            const burstColor = node.type === 'easter_egg' ? '#D95446' : node.type === 'npc' ? '#438CC8' : '#F4C84C';
            this.emitBurst(pt.x, pt.y, burstColor, 18);
            const label = node.type === 'npc' ? '💬 人物洞察' : node.type === 'easter_egg' ? '🥚 彩蛋突破!' : '✨ 解鎖突破!';
            this.emitPopup(pt.x, pt.y - 24, label, burstColor === '#D95446' ? '#B33B2E' : '#202326');
          }
        }
      }
    }

    if (state?.metrics && this.prevMetrics) {
      const diffs = [
        ['產品極致', (state.metrics.product || 0) - (this.prevMetrics.product || 0), '#F47742', 752],
        ['商業存活', (state.metrics.survival || 0) - (this.prevMetrics.survival || 0), '#438CC8', 932],
        ['團隊耐受', (state.metrics.team || 0) - (this.prevMetrics.team || 0), '#82A391', 1112],
      ];
      diffs.forEach(([name, delta, col, hx]) => {
        if (delta !== 0) {
          const sign = delta > 0 ? '+' : '';
          this.emitPopup(hx, 74, `${name} ${sign}${delta}`, delta > 0 ? col : '#D95446', 0.45);
          this.emitBurst(hx, 62, col, 8);
        }
      });
    }
    if (state?.metrics) {
      this.prevMetrics = { ...state.metrics };
    }

    if (state?.phase !== this.prevPhase) {
      this.prevPhase = state?.phase;
      if (state?.phase === 'voting') {
        this.voteDisplayPct = { A: 0, B: 0 };
      } else if (state?.phase === 'ended') {
        this.endingEnteredAt = now;
        this.emitConfetti(48);
      }
    }
  }

  preloadSpriteFrames() {
    if (this._preloadedFrames) return;
    this._preloadedFrames = true;
    if (!this.frameCache) this.frameCache = new Map();
    const urls = new Set([
      '/assets/scenes/scene_act1_boardroom.jpg',
      '/assets/scenes/scene_act2_negotiation.jpg',
      '/assets/scenes/scene_act3_keynote.jpg',
      '/assets/act1_garage_map.jpg',
      '/assets/act2_exile_map.jpg',
      '/assets/act3_keynote_map.jpg',
    ]);
    for (const c of Object.values(CHARACTERS || {})) {
      if (c?.portraitUrl) urls.add(c.portraitUrl);
      if (c?.chibiUrl) urls.add(c.chibiUrl);
      if (Array.isArray(c?.spriteFrames)) {
        for (const f of c.spriteFrames) urls.add(f);
      }
    }
    for (const u of urls) this.getFrameImg(u);
  }

  getFrameImg(url) {
    if (!url) return null;
    if (!this.frameCache) this.frameCache = new Map();
    let img = this.frameCache.get(url);
    if (!img) {
      img = new Image();
      img.src = url;
      this.frameCache.set(url, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  getAnimatedCharImg(charId, now, phaseOffset = 0) {
    const ch = CHARACTERS[charId];
    if (!ch) return null;
    if (Array.isArray(ch.spriteFrames) && ch.spriteFrames.length > 0) {
      const idx = Math.floor((now / 260 + phaseOffset) % ch.spriteFrames.length);
      const frame = this.getFrameImg(ch.spriteFrames[idx]);
      if (frame) return frame;
    }
    return this.getFrameImg(ch.portraitUrl);
  }

  start() {
    this.preloadSpriteFrames();
    if (this.rafId) return;
    const tick = () => {
      this.draw();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  cellCenter(c, r) {
    return {
      x: GRID.OX + c * GRID.CELL + GRID.CELL / 2,
      y: GRID.OY + r * GRID.CELL + GRID.CELL / 2,
    };
  }

  draw() {
    const ctx = this.ctx;
    const W = GRID.CANVAS_W;
    const H = GRID.CANVAS_H;
    const now = Date.now();

    // 暖米白紙感底色（延續簡報 #F6F1E7）
    ctx.fillStyle = '#F6F1E7';
    ctx.fillRect(0, 0, W, H);

    if (!this.state) {
      this.drawLoading(ctx, W, H);
      return;
    }

    if (this.state.phase === 'lobby') {
      this.drawLobby(ctx, W, H, now);
      return;
    }

    if (this.state.phase === 'ended' && this.state.ending) {
      this.drawEndingDebrief(ctx, W, H, now);
      return;
    }

    if (this.state.phase === 'cutscene' && this.state.activeCutscene) {
      this.drawCutsceneTheater(ctx, W, H, now);
      return;
    }

    if (this.state.phase === 'battle' && this.state.activeBattle) {
      this.drawBattleArena(ctx, W, H, now);
      return;
    }

    this.drawPlayingStage(ctx, W, H, now);
  }

  drawLoading(ctx, W, H) {
    ctx.fillStyle = '#202326';
    ctx.font = '700 28px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('正在初始化 1976–2011 賈伯斯互動展示廳…', W / 2, H / 2);
  }

  drawLobby(ctx, W, H, now) {
    // 編輯風雙欄大廳：左側主題插畫與標題，右側即時掃碼 QR 與進房人數
    ctx.strokeStyle = '#202326';
    ctx.lineWidth = 3;
    roundRect(ctx, 26, 26, W - 52, H - 52, 18);
    ctx.stroke();

    // 左側視覺主徽章
    const emblem = this.images.emblem;
    if (emblem?.complete && emblem.naturalWidth > 0) {
      ctx.save();
      roundRect(ctx, 54, 62, 370, 370, 16);
      ctx.clip();
      ctx.drawImage(emblem, 54, 62, 370, 370);
      ctx.restore();
      ctx.strokeStyle = '#202326';
      ctx.lineWidth = 2.5;
      roundRect(ctx, 54, 62, 370, 370, 16);
      ctx.stroke();
    }

    // 副標與主標
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F47742';
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillText('1955 → 2011 · STEVE JOBS: THE INNOVATION PARADOX', 456, 86);

    ctx.fillStyle = '#202326';
    ctx.font = '900 44px "Noto Sans TC", sans-serif';
    ctx.fillText('改變世界的創新者，', 456, 144);
    ctx.fillText('為什麼也會不斷失敗？', 456, 198);

    ctx.fillStyle = '#5F625F';
    ctx.font = '500 16.5px "PingFang TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText('手機掃碼 5×5 戰爭迷霧探索 × 大螢幕上帝視角實況紀錄', 456, 240);

    // 職能圖例 4 小卡
    const roleList = Object.values(ROLES);
    roleList.forEach((role, i) => {
      const rx = 456 + (i % 2) * 235;
      const ry = 272 + Math.floor(i / 2) * 82;
      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, rx, ry, 220, 68, 12);
      ctx.fill();
      ctx.strokeStyle = '#202326';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#F6F1E7';
      ctx.beginPath();
      ctx.arc(rx + 28, ry + 34, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = role.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      const roleIc = this.getIcon(role.iconUrl);
      if (roleIc) {
        ctx.drawImage(roleIc, rx + 15, ry + 21, 26, 26);
      } else {
        ctx.fillStyle = role.color;
        ctx.font = '700 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(role.icon, rx + 28, ry + 39);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#202326';
      ctx.font = '700 16px "Noto Sans TC", sans-serif';
      ctx.fillText(role.name, rx + 54, ry + 30);
      ctx.fillStyle = '#716C67';
      ctx.font = '500 13px "Noto Sans TC", sans-serif';
      ctx.fillText(role.archetype, rx + 54, ry + 51);
    });

    // 右上掃碼卡片
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 960, 62, 266, 370, 16);
    ctx.fill();
    ctx.strokeStyle = '#202326';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const phoneIc = this.getIcon(ITEMS.iphone_prototype?.iconUrl);
    if (phoneIc) ctx.drawImage(phoneIc, 980, 76, 24, 24);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#202326';
    ctx.font = '800 17.5px "Noto Sans TC", sans-serif';
    ctx.fillText('手機掃碼免安裝進房', phoneIc ? 1106 : 1093, 95);

    if (this.qrCanvas) {
      ctx.drawImage(this.qrCanvas, 993, 114, 200, 200);
    }

    ctx.fillStyle = '#F47742';
    ctx.font = '800 22px "JetBrains Mono", monospace';
    ctx.fillText(`房間代碼：${this.state.code}`, 1093, 344);

    ctx.fillStyle = '#716C67';
    ctx.font = '500 13px "Noto Sans TC", sans-serif';
    ctx.fillText('請輸入【學號】＋【4 字內短暱稱】', 1093, 374);
    ctx.fillText('（學號僅供後台核對，絕不上鏡）', 1093, 396);

    // 底部：已就緒玩家名牌列（絕不印學號）
    ctx.fillStyle = '#EFE9DD';
    roundRect(ctx, 54, 456, 1172, 210, 16);
    ctx.fill();
    ctx.strokeStyle = '#202326';
    ctx.lineWidth = 2;
    ctx.stroke();

    const players = this.state.players || [];
    ctx.textAlign = 'left';
    ctx.fillStyle = '#202326';
    ctx.font = '800 20px "Noto Sans TC", sans-serif';
    ctx.fillText(`已連線探險者：${players.length} 人`, 78, 492);

    ctx.fillStyle = '#5F625F';
    ctx.font = '500 14px "Noto Sans TC", sans-serif';
    ctx.fillText(GROUP_CREDITS.course + ' · ' + GROUP_CREDITS.members.join(' / '), 320, 491);

    const maxChips = 32;
    players.slice(0, maxChips).forEach((p, idx) => {
      const col = idx % 8;
      const row = Math.floor(idx / 8);
      const cx = 78 + col * 141;
      const cy = 514 + row * 36;
      const role = ROLES[p.role] || ROLES.hardware;

      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, cx, cy, 131, 29, 14);
      ctx.fill();
      ctx.strokeStyle = role.color;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx + 15, cy + 14.5, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = role.color;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      const chipIc = this.getIcon(role.iconUrl);
      if (chipIc) {
        ctx.drawImage(chipIc, cx + 7, cy + 6.5, 16, 16);
      } else {
        ctx.fillStyle = role.color;
        ctx.font = '700 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(role.icon, cx + 15, cy + 18);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#202326';
      ctx.font = '700 14px "Noto Sans TC", sans-serif';
      ctx.fillText(p.nickname, cx + 30, cy + 19.5);
    });
    if (players.length > maxChips) {
      ctx.fillStyle = '#5F625F';
      ctx.font = '700 14px "Noto Sans TC", sans-serif';
      ctx.fillText(`…還有 ${players.length - maxChips} 位同學`, 78, 658);
    }

    // 隱微呼吸提示
    const pulse = 0.65 + 0.35 * Math.sin(now / 450);
    ctx.globalAlpha = pulse;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#D95446';
    ctx.font = '700 15px "Noto Sans TC", sans-serif';
    ctx.fillText('● 等待主持人按下「開始遊戲並自動錄影」', 1202, 492);
    ctx.globalAlpha = 1;

    this.drawStageChatFeed(ctx, W, H, now, 38);
  }

  drawPlayingStage(ctx, W, H, now) {
    const actNum = this.state.act || 1;
    const actDef = ACTS[actNum];
    const mapKey = actNum === 1 ? 'act1' : actNum === 2 ? 'act2' : 'act3';
    const bgImg = this.images[mapKey];

    // 1. 頂部 HUD 帶 (0..56px)
    ctx.fillStyle = '#202326';
    ctx.fillRect(0, 0, W, 56);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4C84C';
    ctx.font = '800 14px "JetBrains Mono", monospace';
    ctx.fillText(`${actDef.code} · ${actDef.years}`, 24, 24);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 19px "Noto Sans TC", sans-serif';
    ctx.fillText(actDef.title, 24, 46);

    // 階段時間鎖狀態
    const lockSec = Math.ceil((this.state.lockRemainingMs || 0) / 1000);
    ctx.textAlign = 'center';
    if (lockSec > 0) {
      ctx.fillStyle = '#F47742';
      roundRect(ctx, 452, 11, 188, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 14px "Noto Sans TC", sans-serif';
      ctx.fillText(`⏳ 階段時間鎖 ${lockSec}s`, 546, 33);
    } else {
      ctx.fillStyle = '#82A391';
      roundRect(ctx, 452, 11, 188, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 14px "Noto Sans TC", sans-serif';
      ctx.fillText('🔓 主線大門投票已就緒', 546, 33);
    }

    // 三維指標迷你儀表（產品極致度 / 商業存活 / 團隊耐受度）
    const m = this.state.metrics || { product: 50, survival: 50, team: 50 };
    const bars = [
      { label: '產品極致', val: m.product, color: '#F47742', x: 676 },
      { label: '商業存活', val: m.survival, color: '#438CC8', x: 856 },
      { label: '團隊耐受', val: m.team, color: '#82A391', x: 1036 },
    ];
    for (const b of bars) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#E6DFD3';
      ctx.font = '700 12px "Noto Sans TC", sans-serif';
      ctx.fillText(`${b.label} ${b.val}`, b.x, 22);
      ctx.fillStyle = '#3B4046';
      roundRect(ctx, b.x, 29, 152, 12, 6);
      ctx.fill();
      ctx.fillStyle = b.color;
      roundRect(ctx, b.x, 29, Math.max(8, (152 * b.val) / 100), 12, 6);
      ctx.fill();
    }

    // 活躍人數計數
    const activeCount = (this.state.players || []).filter((p) => p.status !== 'sleeping').length;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#F6F1E7';
    ctx.font = '700 13px "Noto Sans TC", sans-serif';
    ctx.fillText(`線上活躍 ${activeCount}/${(this.state.players || []).length}`, W - 20, 22);

    // 2. 地圖底圖＋ 32×16 建築藍圖房間、走廊、門鎖與不可逆封鎖捲門
    const pxGridW = GRID.COLS * GRID.CELL;
    const pxGridH = GRID.ROWS * GRID.CELL;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 54, W, H - 100);
    ctx.clip();
    if (bgImg?.complete && bgImg.naturalWidth > 0) {
      ctx.globalAlpha = 0.90;
      ctx.drawImage(bgImg, 0, 54, W, H - 100);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(246, 241, 231, 0.08)';
      ctx.fillRect(0, 54, W, H - 100);
    }

    // 畫出可通行走廊光徑（通透不遮擋衛星圖）
    const unlocked = new Set(this.state.unlockedGates || []);
    const sealedSet = new Set(this.state.sealedZones || []);
    const walkSet = new Set(actDef.walkableDef?.base || []);
    for (const [gid, cells] of Object.entries(actDef.walkableDef?.gates || {})) {
      if (unlocked.has(gid)) {
        for (const k of cells) walkSet.add(k);
      }
    }
    ctx.fillStyle = 'rgba(255, 250, 236, 0.14)';
    for (const key of walkSet) {
      const [c, r] = key.split(',').map(Number);
      const x = GRID.OX + c * GRID.CELL + 3;
      const y = GRID.OY + r * GRID.CELL + 3;
      roundRect(ctx, x, y, GRID.CELL - 6, GRID.CELL - 6, 8);
      ctx.fill();
    }

    // 畫出各領地半透明染色與 MMORPG 地標邊線（不覆蓋底圖景色）
    for (const rm of actDef.rooms || []) {
      const [c1, r1, c2, r2] = rm.rect;
      const rx = GRID.OX + c1 * GRID.CELL;
      const ry = GRID.OY + r1 * GRID.CELL;
      const rw = (c2 - c1 + 1) * GRID.CELL;
      const rh = (r2 - r1 + 1) * GRID.CELL;
      ctx.save();
      ctx.globalAlpha = 0.17;
      ctx.fillStyle = rm.tone || '#F2EBDD';
      roundRect(ctx, rx, ry, rw, rh, 12);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(244, 200, 76, 0.45)';
      ctx.lineWidth = 4;
      roundRect(ctx, rx, ry, rw, rh, 12);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(32, 35, 38, 0.56)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // 不可逆封鎖房間（鋼鐵斜紋捲門＋🔒 提示）
    for (const rm of actDef.rooms || []) {
      if (!sealedSet.has(rm.id)) continue;
      const [c1, r1, c2, r2] = rm.rect;
      const rx = GRID.OX + c1 * GRID.CELL;
      const ry = GRID.OY + r1 * GRID.CELL;
      const rw = (c2 - c1 + 1) * GRID.CELL;
      const rh = (r2 - r1 + 1) * GRID.CELL;
      ctx.save();
      roundRect(ctx, rx, ry, rw, rh, 6);
      ctx.clip();
      ctx.fillStyle = 'rgba(20, 23, 28, 0.78)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = 'rgba(217, 84, 70, 0.36)';
      ctx.lineWidth = 8;
      for (let d = -rh; d < rw + rh; d += 22) {
        ctx.beginPath();
        ctx.moveTo(rx + d, ry);
        ctx.lineTo(rx + d - rh, ry + rh);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = '#D95446';
      ctx.lineWidth = 3;
      roundRect(ctx, rx, ry, rw, rh, 6);
      ctx.stroke();

      const badgeW = Math.min(rw - 12, 196);
      ctx.fillStyle = 'rgba(217, 84, 70, 0.94)';
      roundRect(ctx, rx + rw / 2 - badgeW / 2, ry + rh / 2 - 15, badgeW, 30, 15);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 12px "Noto Sans TC", sans-serif';
      ctx.fillText('🔒 已永久封鎖・禁止進入', rx + rw / 2, ry + rh / 2 + 0.5);
    }
    ctx.restore();

    // 3. 展區標籤（對應地圖區域上方）
    for (const z of actDef.zones || []) {
      const zx = GRID.OX + z.c * GRID.CELL;
      const zy = GRID.OY + z.r * GRID.CELL;
      ctx.font = '800 12.5px "Noto Sans TC", sans-serif';
      const tw = ctx.measureText(z.label).width + 18;
      ctx.fillStyle = 'rgba(32, 35, 38, 0.9)';
      roundRect(ctx, zx - tw / 2, zy - 12, tw, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#F6F1E7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(z.label, zx, zy + 0.5);
    }

    // 4. 鎖定門鎖障礙指示（搭配專屬繪本鎖頭圖示）
    const lockIc = this.getIcon(UI_ICONS.lock);
    for (const [gid, cells] of Object.entries(actDef.walkableDef?.gates || {})) {
      if (unlocked.has(gid)) continue;
      const cellArr = Array.from(cells);
      cellArr.forEach((key, idx) => {
        const [c, r] = key.split(',').map(Number);
        const x = GRID.OX + c * GRID.CELL;
        const y = GRID.OY + r * GRID.CELL;
        ctx.fillStyle = 'rgba(217, 84, 70, 0.28)';
        ctx.fillRect(x + 2, y + 2, GRID.CELL - 4, GRID.CELL - 4);
        ctx.strokeStyle = '#D95446';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(x + 3, y + 3, GRID.CELL - 6, GRID.CELL - 6);
        ctx.setLineDash([]);
        if (lockIc && idx === Math.floor(cellArr.length / 2)) {
          ctx.drawImage(lockIc, x + 5, y + 5, GRID.CELL - 10, GRID.CELL - 10);
        }
      });
    }

    // 5. 繪製互動機關、寶箱、集氣光圈與隱藏彩蛋
    const solved = new Set(this.state.solvedNodes || []);
    for (const node of actDef.nodes) {
      const { x, y } = this.cellCenter(node.c, node.r);
      const isSolved = solved.has(node.id);

      if (node.type === 'charge_circle') {
        const prog = this.state.chargeProgress?.[node.id] || { ms: 0, holders: [], required: node.requiredCount };
        const rad = (node.radius + 0.5) * GRID.CELL;
        const ratio = Math.min(1, (prog.ms || 0) / (node.holdSeconds * 1000));

        ctx.save();
        ctx.fillStyle = isSolved ? 'rgba(130, 163, 145, 0.22)' : 'rgba(244, 200, 76, 0.18)';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();

        const portalIc = this.getIcon(node.iconUrl || UI_ICONS.portal);
        if (portalIc) {
          ctx.globalAlpha = isSolved ? 0.55 : 0.85;
          const sz = 54 + Math.sin(now / 320) * 3;
          ctx.drawImage(portalIc, x - sz / 2, y - sz / 2, sz, sz);
          ctx.globalAlpha = 1;
        }

        ctx.strokeStyle = isSolved ? '#82A391' : '#F47742';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (!isSolved && ratio > 0) {
          ctx.strokeStyle = '#438CC8';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.arc(x, y, rad - 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
          ctx.stroke();
        }
        ctx.restore();

        // 光圈提示牌
        const badgeText = isSolved
          ? `完成｜${node.title}`
          : `集氣 ${prog.holders?.length || 0}/${prog.required || node.requiredCount} 人 (${Math.round(ratio * 100)}%)`;
        ctx.font = '800 13px "Noto Sans TC", sans-serif';
        const bw = ctx.measureText(badgeText).width + 20;
        ctx.fillStyle = isSolved ? '#82A391' : '#202326';
        roundRect(ctx, x - bw / 2, y + rad - 12, bw, 24, 12);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.fillText(badgeText, x, y + rad + 4);
      } else if (node.type === 'npc') {
        const ch = CHARACTERS[node.speakerId || ''] || null;
        const npcIc = this.getAnimatedCharImg(node.speakerId || '', now, node.c * 0.9) || this.getIcon(ch?.chibiUrl || node.iconUrl);
        const breath = Math.sin(now / 300 + node.c * 1.7) * 1.5;
        const scaleY = 1 + Math.sin(now / 420 + node.c) * 0.035;
        const hop = !isSolved ? Math.abs(Math.sin(now / 380 + node.c)) * 3.8 : 0;

        ctx.save();
        ctx.translate(x, y);

        // 地面角色光環與柔和腳底陰影
        ctx.fillStyle = isSolved ? 'rgba(130, 163, 145, 0.24)' : 'rgba(244, 200, 76, 0.30)';
        ctx.beginPath();
        ctx.ellipse(0, 14, 16, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ch?.color || '#F4C84C';
        ctx.lineWidth = 2;
        ctx.stroke();

        // 繪製多幀動畫 NPC 立繪（支援呼吸與待機彈跳）
        if (npcIc) {
          const targetH = 44;
          const dw = Math.min(48, (npcIc.width / Math.max(1, npcIc.height)) * targetH);
          ctx.save();
          ctx.translate(0, -hop + breath * 0.35);
          ctx.scale(1, scaleY);
          ctx.drawImage(npcIc, -dw / 2, -targetH + 14, dw, targetH);
          ctx.restore();
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(0, -4, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = '18px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(node.icon || '💬', 0, -4);
        }

        // 頭頂任務驚嘆號或已對話勾選氣泡
        const qbY = -33 - hop - Math.sin(now / 260 + node.c) * 2.2;
        ctx.fillStyle = isSolved ? '#2E7D5B' : '#F47742';
        ctx.beginPath();
        ctx.arc(13, qbY, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 10.5px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isSolved ? '✓' : '!', 13, qbY + 0.5);

        // 腳下精簡角色銘牌
        const shortName = ch?.name?.replace(/（.*）/, '') || node.title.slice(0, 6);
        ctx.font = '800 9.5px "PingFang TC", "Microsoft JhengHei", sans-serif';
        const nw = ctx.measureText(shortName).width + 9;
        ctx.fillStyle = 'rgba(32, 35, 38, 0.90)';
        roundRect(ctx, -nw / 2, 15, nw, 14, 5);
        ctx.fill();
        ctx.fillStyle = '#F4C84C';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(shortName, 0, 22);
        ctx.restore();
      } else {
        // 一般圖示節點（Nanobanana3 專屬去背插畫徽章 + 支線與分支扉門辨識）
        const pulse = isSolved ? 1 : 1 + 0.08 * Math.sin(now / 280 + node.c);
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(pulse, pulse);

        let ringColor = '#202326';
        if (node.type === 'pickup') ringColor = ROLES[node.requiredRole]?.color || '#438CC8';
        else if (node.type === 'relay') ringColor = '#F47742';
        else if (node.type === 'trivia_chest') ringColor = '#F4C84C';
        else if (node.type === 'easter_egg') ringColor = '#D95446';
        else if (node.type === 'role_clue') ringColor = ROLES[node.role]?.color || '#82A391';
        else if (node.type === 'branch_door') ringColor = '#8B5CF6';
        else if (node.type === 'act_portal') ringColor = '#438CC8';

        ctx.globalAlpha = isSolved ? 0.54 : 1;
        if (node.type === 'role_clue') {
          ctx.setLineDash([4, 3]);
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = node.type === 'branch_door' ? 3.5 : 3;
        ctx.stroke();
        ctx.setLineDash([]);

        const nodeIc = this.getIcon(node.iconUrl);
        if (nodeIc) {
          ctx.drawImage(nodeIc, -11, -11, 22, 22);
        } else {
          ctx.font = '15px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(node.icon, 0, 1);
        }

        if (node.type === 'role_clue' && !isSolved) {
          ctx.fillStyle = ROLES[node.role]?.color || '#82A391';
          ctx.beginPath();
          ctx.arc(-11, -11, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '900 8px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★', -11, -10.5);
        }

        if (isSolved && node.type !== 'act_portal') {
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#2E7D5B';
          ctx.beginPath();
          ctx.arc(13, -13, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '900 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✓', 13, -12.5);
        }
        ctx.restore();
      }
    }

    // 6. 玩家群聚防重疊微散開 ＋ 動態名牌顯隱（雙階段繪製：先畫頭像、再做標籤碰撞錯開，絕不顯示學號）
    const players = this.state.players || [];
    const cellGroups = new Map();
    for (const p of players) {
      const k = `${p.c},${p.r}`;
      if (!cellGroups.has(k)) cellGroups.set(k, []);
      cellGroups.get(k).push(p);
    }

    const drawItems = [];
    for (const [, group] of cellGroups) {
      group.sort((a, b) => a.uid.localeCompare(b.uid));
      const base = this.cellCenter(group[0].c, group[0].r);
      const count = group.length;

      group.forEach((p, idx) => {
        let offX = 0;
        let offY = 0;
        if (count > 1) {
          // 黃金角微散開，避開同一格重疊
          const angle = idx * 2.39996 - Math.PI / 2;
          const ring = Math.floor(idx / 5);
          const dist = count === 2 ? 14 : Math.min(24, 13 + ring * 8);
          offX = Math.cos(angle) * dist;
          offY = Math.sin(angle) * dist;
        }
        const tx = base.x + offX;
        const ty = base.y + offY;

        let vp = this.visualPlayers.get(p.uid);
        if (!vp) {
          vp = { px: tx, py: ty, scale: 1, alpha: 1, facingLeft: false, isMoving: false };
          this.visualPlayers.set(p.uid, vp);
        }
        const dx = tx - vp.px;
        const dy = ty - vp.py;
        const distLeft = Math.hypot(dx, dy);
        if (Math.abs(dx) > 1.5) vp.facingLeft = dx < 0;
        vp.isMoving = distLeft > 2.2;
        vp.px += dx * 0.28;
        vp.py += dy * 0.28;

        const recentlyActive =
          now - (p.lastMoveAt || 0) < 2800 ||
          now - (p.lastInteractAt || 0) < 3500 ||
          Boolean(p.holdingItem);
        const isSleeping = p.status === 'sleeping';
        const isFrozen = p.status === 'frozen';

        if (vp.isMoving && !isSleeping && Math.random() < 0.28) {
          this.emitDust(vp.px, vp.py + 15);
        }

        const targetScale = isSleeping ? 0.72 : recentlyActive ? 1.08 : 0.78;
        const targetAlpha = isSleeping ? 0.44 : recentlyActive ? 1.0 : 0.56;
        vp.scale += (targetScale - vp.scale) * 0.2;
        vp.alpha += (targetAlpha - vp.alpha) * 0.2;

        drawItems.push({ p, vp, recentlyActive, isSleeping, isFrozen, idx });
      });
    }

    // 靜止與睡眠先畫，正在移動或持道具者優先畫在最上層
    drawItems.sort((a, b) => Number(a.recentlyActive) - Number(b.recentlyActive));

    // Pass A：繪製全身 Q 版角色立繪（走路彈跳、左右轉向、手機選擇動作演出、持有道具與睡眠特效）
    for (const item of drawItems) {
      const { p, vp, recentlyActive, isSleeping, isFrozen, idx } = item;
      const role = ROLES[p.role] || ROLES.hardware;
      const chibiIc = this.getIcon(role.chibiUrl || role.iconUrl);
      const roleIc = this.getIcon(role.iconUrl);
      const activePose = !isSleeping && p.activePose && now - (p.activePose.at || 0) < 3800 ? p.activePose : null;

      const walkPhase = now / 78 + idx * 1.3;
      let hopY = vp.isMoving && !isSleeping
        ? -Math.abs(Math.sin(walkPhase)) * 6
        : !isSleeping
        ? Math.sin(now / 480 + idx) * 1.1
        : 3;
      let wobble = vp.isMoving && !isSleeping ? Math.sin(walkPhase) * 0.08 : 0;
      let poseOffX = 0;
      let poseScale = 1;

      if (activePose) {
        if (activePose.id === 'pose_speech') {
          hopY = -Math.abs(Math.sin(now / 95)) * 12;
          poseScale = 1.16;
          wobble = Math.sin(now / 110) * 0.1;
        } else if (activePose.id === 'pose_idea') {
          hopY = -Math.abs(Math.sin(now / 120)) * 9;
          poseScale = 1.14;
        } else if (activePose.id === 'pose_rdf') {
          poseOffX = Math.sin(now * 0.06) * 2.4;
          poseScale = 1.18 + Math.sin(now / 90) * 0.05;
        } else if (activePose.id === 'pose_clap') {
          hopY = -Math.abs(Math.sin(now / 130)) * 7;
          poseScale = 1.12;
        } else if (activePose.id === 'pose_panic') {
          poseOffX = Math.sin(now * 0.14) * 3.8;
          wobble = Math.sin(now * 0.11) * 0.14;
        } else if (activePose.id === 'pose_deal') {
          hopY = Math.sin(now / 180) * 3.5 - 3;
          poseScale = 1.14;
        }
      }

      ctx.save();
      ctx.globalAlpha = activePose ? 1 : vp.alpha;
      ctx.translate(vp.px + poseOffX, vp.py);
      ctx.scale(vp.scale * poseScale, vp.scale * poseScale);

      // 腳底職能彩色光環與陰影
      ctx.fillStyle = isFrozen ? 'rgba(140, 200, 245, 0.45)' : 'rgba(32, 35, 38, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 12, 13, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = activePose ? (activePose.color || '#F4C84C') : isFrozen ? '#438CC8' : role.color;
      ctx.lineWidth = activePose ? 3 : recentlyActive ? 2.5 : 1.8;
      ctx.stroke();

      if (activePose || (recentlyActive && !isSleeping)) {
        ctx.fillStyle = (activePose?.color || role.color) + (activePose ? '44' : '2A');
        ctx.beginPath();
        ctx.ellipse(0, 12, activePose ? 21 : 17, activePose ? 9 : 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (chibiIc) {
        ctx.save();
        ctx.translate(0, hopY);
        ctx.rotate(wobble);
        if (vp.facingLeft) ctx.scale(-1, 1);
        ctx.drawImage(chibiIc, -18, -23, 36, 36);
        ctx.restore();
      } else {
        ctx.fillStyle = isFrozen ? '#BCE3FA' : '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, hopY, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = role.color;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        if (roleIc && !isFrozen) {
          ctx.drawImage(roleIc, -9, hopY - 9, 18, 18);
        }
      }

      if (activePose) {
        const poseLabel = `${activePose.icon || ''} ${activePose.label || ''}`.trim();
        ctx.font = '800 9.5px "Noto Sans TC", sans-serif';
        const pw = ctx.measureText(poseLabel).width + 12;
        const pyOff = -33 + hopY * 0.6;
        ctx.fillStyle = activePose.color || '#F4C84C';
        roundRect(ctx, -pw / 2, pyOff - 9, pw, 17, 8.5);
        ctx.fill();
        ctx.strokeStyle = '#202326';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(poseLabel, 0, pyOff);
      }

      if (isFrozen) {
        ctx.fillStyle = '#438CC8';
        ctx.font = '800 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('❄', 0, -22);
      }

      if (p.holdingItem) {
        const heldObj = ITEMS[p.holdingItem];
        const heldIc = this.getIcon(heldObj?.iconUrl);
        ctx.fillStyle = '#F4C84C';
        ctx.beginPath();
        ctx.arc(13, -15 + hopY * 0.5, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#202326';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (heldIc) {
          ctx.drawImage(heldIc, 7, -21 + hopY * 0.5, 12, 12);
        }
      }

      if (isSleeping) {
        const zOff = Math.sin(now / 350 + idx) * 2.5;
        ctx.fillStyle = '#202326';
        ctx.font = '800 9.5px monospace';
        ctx.fillText('Zzz', 13, -16 + zOff);
      }

      ctx.restore();
    }

    // Pass B：2D 名牌避讓排版（優先保護活躍玩家名牌，避免 30 人擠一起時標籤重疊成黑塊）
    const placedBoxes = [];
    const labelItems = drawItems.slice().reverse(); // 活躍玩家最先佔位
    for (const item of labelItems) {
      const { p, vp, recentlyActive, isSleeping } = item;
      const fontSize = recentlyActive ? 11 : 9.5;
      ctx.font = `700 ${fontSize}px "PingFang TC", "Microsoft JhengHei", sans-serif`;
      const boxW = ctx.measureText(p.nickname).width + 9;
      const boxH = recentlyActive ? 16 : 13.5;

      const candidates = [
        [vp.px, vp.py - 29 * vp.scale],
        [vp.px, vp.py + 22 * vp.scale],
        [vp.px + 22 * vp.scale + boxW / 2, vp.py - 4],
        [vp.px - 22 * vp.scale - boxW / 2, vp.py - 4],
      ];

      let chosen = null;
      for (const [cx, cy] of candidates) {
        const x1 = cx - boxW / 2;
        const y1 = cy - boxH / 2;
        if (x1 < 10 || x1 + boxW > W - 10 || y1 < 58 || y1 + boxH > H - 50) continue;
        const collides = placedBoxes.some(
          (b) => !(x1 + boxW + 2 < b.x1 || x1 - 2 > b.x2 || y1 + boxH + 2 < b.y1 || y1 - 2 > b.y2)
        );
        if (!collides) {
          chosen = { cx, cy, x1, y1, x2: x1 + boxW, y2: y1 + boxH };
          break;
        }
      }

      // 活躍玩家即使微碰撞也保留上方位置，靜止／睡眠玩家若全位置皆衝突則暫隱標籤以保持大螢幕清爽
      if (!chosen && !recentlyActive) continue;
      if (!chosen) {
        const cx = vp.px;
        const cy = Math.max(66, vp.py - 29 * vp.scale);
        chosen = { cx, cy, x1: cx - boxW / 2, y1: cy - boxH / 2, x2: cx + boxW / 2, y2: cy + boxH / 2 };
      }

      placedBoxes.push(chosen);
      ctx.save();
      ctx.globalAlpha = isSleeping ? 0.35 : recentlyActive ? 0.96 : 0.56;
      ctx.fillStyle = recentlyActive ? '#202326' : 'rgba(32, 35, 38, 0.78)';
      roundRect(ctx, chosen.x1, chosen.y1, boxW, boxH, 6);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.nickname, chosen.cx, chosen.cy + 0.5);
      ctx.restore();
    }

    // Pass C：角色頭上表情貼、聊天氣泡與 RPG 道具共鳴光環
    for (const item of drawItems) {
      const { p, vp } = item;
      const st = p.lastSticker;
      if (!st || !st.at) continue;
      const age = now - st.at;
      if (age < 0 || age > 4500) continue;
      const alpha = age > 3800 ? Math.max(0, (4500 - age) / 700) : 1;
      const role = ROLES[p.role] || ROLES.hardware;
      const ic = this.getIcon(st.iconUrl || UI_ICONS.chat);

      ctx.save();
      ctx.globalAlpha = alpha;
      if (st.isItemEffect) {
        const ringR = 16 + ((age % 900) / 900) * 32;
        ctx.strokeStyle = '#F4C84C';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(vp.px, vp.py, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }

      const rawMsg = String(st.label || '').trim();
      const shortMsg = Array.from(rawMsg).slice(0, 12).join('') + (Array.from(rawMsg).length > 12 ? '…' : '');
      ctx.font = '800 12.5px "PingFang TC", "Microsoft JhengHei", sans-serif';
      const txtW = ctx.measureText(shortMsg).width;
      const bw = Math.min(235, txtW + (ic ? 38 : 22));
      const bh = 28;
      const bx = Math.max(12, Math.min(W - bw - 12, vp.px - bw / 2));
      const floatUp = Math.sin(Math.min(1, age / 240) * (Math.PI / 2)) * 6;
      const by = Math.max(58, vp.py - 56 * vp.scale - floatUp);

      ctx.fillStyle = st.isItemEffect ? '#FFF4D4' : '#FFFFFF';
      roundRect(ctx, bx, by, bw, bh, 14);
      ctx.fill();
      ctx.strokeStyle = st.isItemEffect ? '#F47742' : role.color;
      ctx.lineWidth = 2;
      ctx.stroke();

      if (ic) {
        ctx.drawImage(ic, bx + 5, by + 3, 22, 22);
      }

      ctx.fillStyle = '#202326';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(shortMsg, bx + (ic ? 30 : 11), by + bh / 2 + 0.5);
      ctx.restore();
    }

    // 6b. Google Maps 衛星圖層專用疊層：玩家面朝第一人稱視野錐 + 即時📍定位分享連線 + 左上地圖搜尋膠囊 + 財經快訊跑馬燈
    for (const p of this.state.players || []) {
      const vp = this.visualPlayers.get(p.uid);
      if (!vp || p.status === 'sleeping') continue;
      const yaw = typeof p.yaw === 'number' ? p.yaw : 0;
      ctx.save();
      ctx.translate(vp.px, vp.py);
      ctx.rotate(yaw);
      const fovGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 48);
      fovGrad.addColorStop(0, 'rgba(67, 140, 200, 0.34)');
      fovGrad.addColorStop(1, 'rgba(67, 140, 200, 0)');
      ctx.fillStyle = fovGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 48, -0.45, 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const pins = this.state.locationPins || [];
    for (const pin of pins) {
      if (pin.act !== actNum) continue;
      const age = now - pin.at;
      if (age > 65_000) continue;
      const px = GRID.OX + (pin.c + 0.5) * GRID.CELL;
      const py = GRID.OY + (pin.r + 0.5) * GRID.CELL;
      const targetPl = pin.toUid !== 'all' ? (this.state.players || []).find((x) => x.uid === pin.toUid) : null;
      const tvp = targetPl ? this.visualPlayers.get(targetPl.uid) : null;

      ctx.save();
      if (tvp) {
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = '#D95446';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(tvp.px, tvp.py);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const pulseR = 14 + ((age % 1200) / 1200) * 20;
      ctx.strokeStyle = 'rgba(217, 84, 70, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, pulseR, 0, Math.PI * 2);
      ctx.stroke();

      // Google Maps Drop Pin Shape
      ctx.fillStyle = '#D95446';
      ctx.beginPath();
      ctx.arc(px, py - 14, 9, Math.PI, 0, false);
      ctx.lineTo(px, py + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(px, py - 14, 3.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '800 11px "Noto Sans TC", sans-serif';
      const lbl = `📍${pin.fromName}→${pin.toName}`;
      const lw = ctx.measureText(lbl).width + 14;
      ctx.fillStyle = 'rgba(255, 252, 246, 0.94)';
      roundRect(ctx, px - lw / 2, py - 42, lw, 18, 9);
      ctx.fill();
      ctx.strokeStyle = '#D95446';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#202326';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, px, py - 33);
      ctx.restore();
    }

    // Google Maps 地圖資訊膠囊 ＋ 矽谷財經新聞快訊 ＋ 5分鐘免疫／雙極天平微條
    ctx.save();
    ctx.fillStyle = 'rgba(255, 252, 246, 0.93)';
    roundRect(ctx, 18, 66, 332, 28, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(32, 35, 38, 0.25)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#D95446';
    ctx.font = '800 12px "Noto Sans TC", sans-serif';
    ctx.fillText('📍 Cupertino 衛星圖', 28, 80);
    ctx.fillStyle = '#333';
    ctx.font = '600 11.5px "Noto Sans TC", sans-serif';
    const modeLabel = this.state.gameMode === 'full' ? '完整版' : '15分精簡版';
    const elapsedSec = this.state.elapsedSec || 0;
    const minStr = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;
    ctx.fillText(`｜${modeLabel} ${minStr}`, 142, 80);

    const isImm = Boolean(this.state.immunityActive && !this.state.miracleTriggered);
    const pillColor = this.state.miracleTriggered ? '#F4C84C' : isImm ? '#D95446' : '#2E7D5B';
    const pillTxt = this.state.miracleTriggered
      ? '🌟 5分鐘前世紀奇蹟已改寫規則'
      : isImm
      ? '🛡️ 5:00 菁英免疫生效（拒絕口號）'
      : '🔥 黃金紅利期（第 5 分後轉免疫）';
    ctx.fillStyle = pillColor;
    roundRect(ctx, 362, 66, 260, 28, 14);
    ctx.fill();
    ctx.fillStyle = this.state.miracleTriggered ? '#202326' : '#FFFFFF';
    ctx.font = '800 11.5px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pillTxt, 492, 80);

    const dual = this.state.dualImpact;
    if (dual) {
      ctx.fillStyle = 'rgba(20, 23, 30, 0.88)';
      roundRect(ctx, 634, 66, 250, 28, 14);
      ctx.fill();
      ctx.fillStyle = '#F4C84C';
      ctx.font = '700 11.5px "Noto Sans TC", sans-serif';
      const aaplPrice = this.state.stocks?.AAPL?.price || 18;
      ctx.fillText(`⚖️ +${dual.posImpact} / -${dual.negCost} · AAPL $${aaplPrice}`, 759, 80);
    }

    const newsTxt = this.state.newsTicker?.[0]?.text;
    if (newsTxt) {
      ctx.fillStyle = 'rgba(32, 35, 38, 0.90)';
      roundRect(ctx, 896, 66, 368, 28, 14);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#F4C84C';
      ctx.font = '700 11.5px "Noto Sans TC", sans-serif';
      ctx.fillText(newsTxt.length > 29 ? newsTxt.slice(0, 29) + '…' : newsTxt, 910, 80);
    }
    ctx.restore();

    // 7. 底部即時事件紀錄條 (674..720px)
    ctx.fillStyle = '#202326';
    ctx.fillRect(0, H - 46, W, 46);
    const latestLog = this.state.logs?.[0]?.text || actDef.subtitle;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4C84C';
    ctx.font = '700 14px "Noto Sans TC", sans-serif';
    ctx.fillText('LIVE 實況｜', 20, H - 18);
    ctx.fillStyle = '#F6F1E7';
    ctx.font = '500 15px "Noto Sans TC", sans-serif';
    ctx.fillText(latestLog, 108, H - 18);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#A8A298';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(`ROOM: ${this.state.code}`, W - 20, H - 18);

    // 7b. 粒子特效與浮動分數回饋
    this.updateAndDrawEffects(ctx, W, H, false);

    // 7c. 右下角即時公評／彈幕浮動氣泡（若有 Visual Novel 立繪對話盒則自動避讓上移）
    const isOverlayDim =
      (this.state.phase === 'voting' && this.state.currentVote?.active) ||
      this.state.phase === 'act_complete';
    const beatVisible =
      !isOverlayDim &&
      Boolean(this.state.storyBeat && this.lastBeatReceivedAt && now - this.lastBeatReceivedAt < 6600);
    if (!isOverlayDim) {
      this.drawStageChatFeed(ctx, W, H, now, beatVisible ? 202 : 56);
    }

    // 8. 若正在進行全班投票，於舞台中央覆蓋高對比圖文投票卡片；否則若剛發生劇情轉折，顯示 Visual Novel 角色立繪過場盒
    if (this.state.phase === 'voting' && this.state.currentVote?.active) {
      this.drawVoteOverlay(ctx, W, H, now);
    } else if (this.state.phase === 'act_complete') {
      this.drawActCompleteOverlay(ctx, W, H, now);
    } else if (beatVisible) {
      this.drawStoryBeatBanner(ctx, W, H, this.state.storyBeat, now);
    }
  }

  drawStoryBeatBanner(ctx, W, H, beat, now = Date.now()) {
    const elapsed = Math.max(0, now - (this.lastBeatReceivedAt || now));
    const slideT = Math.min(1, elapsed / 320);
    const ease = 1 - Math.pow(1 - slideT, 3);

    const cardW = 900;
    const cardH = 128;
    const cx = (W - cardW) / 2;
    const cy = H - 186 + (1 - ease) * 32;
    const accent = beat.speakerColor || '#F47742';

    ctx.save();
    ctx.globalAlpha = ease;

    // 卡片外陰影
    ctx.fillStyle = 'rgba(20, 22, 24, 0.28)';
    roundRect(ctx, cx + 6, cy + 7, cardW, cardH, 18);
    ctx.fill();

    // 卡片主體
    ctx.fillStyle = 'rgba(248, 243, 234, 0.98)';
    roundRect(ctx, cx, cy, cardW, cardH, 18);
    ctx.fill();
    ctx.strokeStyle = '#202326';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // 角色立繪畫框（經典 RPG 半身立繪破框表現）
    const px = cx + 16;
    const py = cy + 11;
    const pw = 108;
    const ph = 106;
    ctx.fillStyle = '#EAE1D2';
    roundRect(ctx, px, py, pw, ph, 14);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const portraitIc = this.getIcon(beat.portraitUrl || '/assets/characters/char_jobs_young.png');
    if (portraitIc) {
      const bob = elapsed < 1800 ? Math.sin(elapsed / 95) * 1.8 : 0;
      ctx.save();
      ctx.beginPath();
      roundRect(ctx, px - 6, cy - 22, pw + 12, ph + 33, 14);
      ctx.clip();
      ctx.drawImage(portraitIc, px - 8, cy - 16 + bob, 124, 124);
      ctx.restore();
    }

    // 右側文本區
    const tx = cx + 140;
    const textMaxW = cardW - 162;

    // 上排：劇情徽章 + 說話角色銘牌
    const badgeStr = beat.badge || '📜 劇情進展';
    ctx.font = '800 12px "PingFang TC", "Microsoft JhengHei", sans-serif';
    const bdgW = Math.min(210, ctx.measureText(badgeStr).width + 18);
    ctx.fillStyle = accent;
    roundRect(ctx, tx, cy + 14, bdgW, 22, 11);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(badgeStr, tx + bdgW / 2, cy + 25.5);

    if (beat.speakerName) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#202326';
      ctx.font = '800 13px "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.fillText(beat.speakerName, tx + bdgW + 10, cy + 25.5);
    }

    if (beat.actor) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#6A655D';
      ctx.font = '700 12.5px "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.fillText(`觸發者：${beat.actor}`, cx + cardW - 22, cy + 25.5);
    }

    // 中排：事件標題
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#202326';
    ctx.font = '900 19.5px "PingFang TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText(beat.title || '', tx, cy + 62);

    // 下排：打字機動態對白呈現
    const fullDetail = String(beat.detail || '');
    const revealLen = Math.max(10, Math.floor(elapsed / 15));
    const shownDetail = Array.from(fullDetail).slice(0, revealLen).join('');
    ctx.fillStyle = '#3C403F';
    ctx.font = '500 14.5px "PingFang TC", "Microsoft JhengHei", sans-serif';
    const lines = wrapTextLines(ctx, shownDetail, textMaxW);
    lines.slice(0, 2).forEach((ln, idx) => {
      ctx.fillText(ln, tx, cy + 88 + idx * 21);
    });
    ctx.restore();
  }

  drawVoteOverlay(ctx, W, H, now) {
    const v = this.state.currentVote;
    const remSec = Math.max(0, Math.ceil((v.endsAt - now) / 1000));

    ctx.fillStyle = 'rgba(24, 27, 30, 0.76)';
    ctx.fillRect(0, 54, W, H - 100);

    const cardW = 920;
    const cardH = 472;
    const cx = (W - cardW) / 2;
    const cy = (H - cardH) / 2 - 4;

    ctx.save();
    ctx.fillStyle = '#F6F1E7';
    roundRect(ctx, cx, cy, cardW, cardH, 20);
    ctx.fill();
    ctx.strokeStyle = '#202326';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 左上：投票標題與問題敘述
    const headerW = 538;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#D95446';
    ctx.font = '800 14px "Noto Sans TC", sans-serif';
    ctx.fillText(`🗳️ 全班即時投票（剩餘 ${remSec} 秒 · 已投 ${v.votedCount} 票）`, cx + 32, cy + 38);

    ctx.fillStyle = '#202326';
    ctx.font = '900 24px "Noto Sans TC", sans-serif';
    const titleLines = wrapTextLines(ctx, v.title, headerW);
    titleLines.slice(0, 2).forEach((ln, idx) => {
      ctx.fillText(ln, cx + 32, cy + 72 + idx * 30);
    });

    const promptStartY = cy + 72 + Math.min(2, titleLines.length) * 30 + 10;
    ctx.fillStyle = '#4A4E4D';
    ctx.font = '500 15.5px "Noto Sans TC", sans-serif';
    const promptLines = wrapTextLines(ctx, v.prompt, headerW);
    promptLines.slice(0, 4).forEach((line, idx) => {
      ctx.fillText(line, cx + 32, promptStartY + idx * 22);
    });

    // 右上：Nanobanana3 史詩劇情插畫＋對峙角色半身立繪
    const sx = cx + 592;
    const sy = cy + 24;
    const sw = 296;
    const sh = 166;
    ctx.save();
    roundRect(ctx, sx, sy, sw, sh, 14);
    ctx.clip();
    const sceneImg = this.getIcon(v.sceneUrl);
    if (sceneImg) {
      const srcRatio = sceneImg.width / sceneImg.height;
      const dstRatio = sw / sh;
      let dw = sw;
      let dh = sh;
      let dx = sx;
      let dy = sy;
      if (srcRatio > dstRatio) {
        dw = sh * srcRatio;
        dx = sx - (dw - sw) / 2;
      } else {
        dh = sw / srcRatio;
        dy = sy - (dh - sh) / 2;
      }
      ctx.drawImage(sceneImg, dx, dy, dw, dh);
    } else {
      ctx.fillStyle = '#202326';
      ctx.fillRect(sx, sy, sw, sh);
    }
    const grad = ctx.createLinearGradient(0, sy + sh - 54, 0, sy + sh);
    grad.addColorStop(0, 'rgba(20, 22, 24, 0)');
    grad.addColorStop(1, 'rgba(20, 22, 24, 0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy + sh - 54, sw, 54);
    ctx.restore();

    ctx.strokeStyle = '#202326';
    ctx.lineWidth = 3;
    roundRect(ctx, sx, sy, sw, sh, 14);
    ctx.stroke();

    const leftCh = CHARACTERS[v.leftSpeaker || ''] || null;
    const rightCh = CHARACTERS[v.rightSpeaker || ''] || null;
    [
      { ch: leftCh, px: sx + 30, py: sy + sh - 4, color: '#F47742' },
      { ch: rightCh, px: sx + sw - 30, py: sy + sh - 4, color: '#438CC8' },
    ].forEach(({ ch, px, py, color }) => {
      if (!ch) return;
      const pIc = this.getIcon(ch.portraitUrl);
      ctx.fillStyle = '#F6F1E7';
      ctx.beginPath();
      ctx.arc(px, py - 18, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();
      if (pIc) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py - 18, 22, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(pIc, px - 22, py - 40, 44, 44);
        ctx.restore();
      }
    });

    // 中間 VS 徽章
    ctx.fillStyle = '#202326';
    roundRect(ctx, sx + sw / 2 - 20, sy + sh - 28, 40, 20, 10);
    ctx.fill();
    ctx.fillStyle = '#F4C84C';
    ctx.font = '900 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VS', sx + sw / 2, sy + sh - 17.5);

    // 下方：A / B 選項投票進度條（含角色代表頭像與平滑動態條）
    const totalVotes = Math.max(1, (v.counts?.A || 0) + (v.counts?.B || 0));
    v.options.forEach((opt, i) => {
      const oy = cy + 236 + i * 102;
      const count = v.counts?.[opt.id] || 0;
      const pct = Math.round((count / totalVotes) * 100);
      this.voteDisplayPct[opt.id] = (this.voteDisplayPct[opt.id] || 0) + (pct - (this.voteDisplayPct[opt.id] || 0)) * 0.16;
      const animPct = this.voteDisplayPct[opt.id];
      const barColor = opt.id === 'A' ? '#F47742' : '#438CC8';
      const optChar = i === 0 ? leftCh : rightCh;
      const optIc = optChar ? this.getIcon(optChar.portraitUrl) : null;

      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, cx + 32, oy, cardW - 64, 84, 15);
      ctx.fill();
      ctx.strokeStyle = '#202326';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = barColor + '33';
      roundRect(ctx, cx + 32, oy, Math.max(20, ((cardW - 64) * animPct) / 100), 84, 15);
      ctx.fill();

      if (optIc) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx + 66, oy + 42, 22, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = '#F6F1E7';
        ctx.fillRect(cx + 44, oy + 20, 44, 44);
        ctx.drawImage(optIc, cx + 44, oy + 20, 44, 44);
        ctx.restore();
        ctx.strokeStyle = barColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx + 66, oy + 42, 22, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#202326';
      ctx.font = '800 16.5px "Noto Sans TC", sans-serif';
      const labelLines = wrapTextLines(ctx, opt.label, cardW - 290);
      if (labelLines.length <= 1) {
        ctx.fillText(opt.label, cx + 102, oy + 42);
      } else {
        ctx.fillText(labelLines[0], cx + 102, oy + 30);
        ctx.fillText(labelLines[1], cx + 102, oy + 54);
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = barColor;
      ctx.font = '900 22px "JetBrains Mono", monospace';
      ctx.fillText(`${count} 票 (${pct}%)`, cx + cardW - 52, oy + 42);
    });
    ctx.restore();
  }

  drawActCompleteOverlay(ctx, W, H, now = Date.now()) {
    const v = this.state.currentVote;
    const winOpt = v?.options?.find((o) => o.id === v.winner);
    const winSpeakerId = v?.winner === 'A' ? v?.leftSpeaker : v?.rightSpeaker;
    const winCh = CHARACTERS[winSpeakerId || ''] || null;
    const winIc = winCh ? this.getIcon(winCh.portraitUrl) : null;

    ctx.fillStyle = 'rgba(24, 27, 30, 0.76)';
    ctx.fillRect(0, 54, W, H - 100);

    const cardW = 860;
    const cardH = 340;
    const cx = (W - cardW) / 2;
    const cy = (H - cardH) / 2;

    ctx.save();
    ctx.fillStyle = '#F6F1E7';
    roundRect(ctx, cx, cy, cardW, cardH, 20);
    ctx.fill();
    ctx.strokeStyle = '#202326';
    ctx.lineWidth = 4;
    ctx.stroke();

    if (winIc) {
      const bob = Math.sin(now / 260) * 2.5;
      ctx.fillStyle = '#EAE1D2';
      roundRect(ctx, cx + 34, cy + 38, 128, 146, 16);
      ctx.fill();
      ctx.strokeStyle = winCh.color || '#F47742';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.save();
      roundRect(ctx, cx + 34, cy + 38, 128, 146, 16);
      ctx.clip();
      ctx.drawImage(winIc, cx + 30, cy + 40 + bob, 136, 136);
      ctx.restore();
    }

    const tx = winIc ? cx + 188 : W / 2;
    ctx.textAlign = winIc ? 'left' : 'center';
    ctx.fillStyle = '#2E7D5B';
    ctx.font = '800 15px "Noto Sans TC", sans-serif';
    ctx.fillText(`第 ${this.state.act} 幕投票結果出爐！準備切換下一幕並分段匯出故事影片`, tx, cy + 56);

    ctx.fillStyle = '#202326';
    ctx.font = '900 28px "Noto Sans TC", sans-serif';
    ctx.fillText(winOpt ? `多數決選擇：選項 ${winOpt.id}` : '本幕完成', tx, cy + 102);

    ctx.font = '500 17.5px "Noto Sans TC", sans-serif';
    ctx.fillStyle = '#4A4E4D';
    const maxW = winIc ? cardW - 220 : cardW - 90;
    const lines = wrapTextLines(ctx, winOpt?.effectText || '', maxW);
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, tx, cy + 148 + idx * 28);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#F47742';
    ctx.font = '800 16px "Noto Sans TC", sans-serif';
    ctx.fillText('▶ 請主持人於右側面板按「進入下一幕（自動分段匯出影片）」', W / 2, cy + 296);
    ctx.restore();
  }

  drawEndingDebrief(ctx, W, H, now = Date.now()) {
    const ending = this.state.ending;
    const m = this.state.metrics || { product: 50, survival: 50, team: 50 };
    const el = Math.max(0, now - (this.endingEnteredAt || now));
    const barEase = 1 - Math.pow(1 - Math.min(1, el / 950), 3);

    // 持續灑落慶祝彩帶
    if (this.particles.filter((pt) => pt.type === 'confetti').length < 22 && Math.random() < 0.14) {
      this.emitConfetti(4);
    }

    // 頂部標題帶
    ctx.fillStyle = '#202326';
    ctx.fillRect(0, 0, W, 92);
    ctx.textAlign = 'left';
    ctx.fillStyle = ending.toneColor || '#F4C84C';
    ctx.font = '800 14px "JetBrains Mono", monospace';
    ctx.fillText(`${ending.badge} · STEVE JOBS: THE INNOVATION PARADOX`, 40, 32);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 30px "Noto Sans TC", sans-serif';
    ctx.fillText(ending.title, 40, 72);

    // 左欄：企管三維指標復盤卡 ＋ 故事結局解析
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 40, 114, 710, 480, 18);
    ctx.fill();
    ctx.strokeStyle = '#202326';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#202326';
    ctx.font = '800 20px "Noto Sans TC", sans-serif';
    ctx.fillText('📊 企業管理三維決策復盤卡', 68, 152);

    const dims = [
      { label: '產品極致度（創新 × 美學突破）', val: m.product, color: '#F47742' },
      { label: '商業存活度（定價 × 現金流 × 停損）', val: m.survival, color: '#438CC8' },
      { label: '團隊耐受度（組織治理 × 傾聽協作）', val: m.team, color: '#82A391' },
    ];
    dims.forEach((d, idx) => {
      const y = 182 + idx * 54;
      const shownVal = Math.round(d.val * barEase);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#202326';
      ctx.font = '700 15px "Noto Sans TC", sans-serif';
      ctx.fillText(d.label, 68, y);
      ctx.textAlign = 'right';
      ctx.font = '900 17px "JetBrains Mono", monospace';
      ctx.fillText(`${shownVal} / 100`, 720, y);

      ctx.fillStyle = '#EFE9DD';
      roundRect(ctx, 68, y + 8, 652, 16, 8);
      ctx.fill();
      ctx.fillStyle = d.color;
      roundRect(ctx, 68, y + 8, Math.max(12, (652 * shownVal) / 100), 16, 8);
      ctx.fill();
    });

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F47742';
    ctx.font = '800 17px "Noto Sans TC", sans-serif';
    ctx.fillText(ending.subtitle, 68, 372);

    const keynoteJobs = this.getIcon(CHARACTERS.jobs_keynote?.portraitUrl);
    if (keynoteJobs) {
      ctx.save();
      ctx.fillStyle = '#EFE9DD';
      roundRect(ctx, 594, 384, 126, 122, 14);
      ctx.fill();
      ctx.strokeStyle = '#202326';
      ctx.lineWidth = 2;
      ctx.stroke();
      roundRect(ctx, 594, 384, 126, 122, 14);
      ctx.clip();
      ctx.drawImage(keynoteJobs, 592, 384, 130, 130);
      ctx.restore();
    }

    ctx.fillStyle = '#202326';
    ctx.font = '500 15.5px "Noto Sans TC", sans-serif';
    const sumLines = wrapTextLines(ctx, ending.summary, keynoteJobs ? 508 : 652);
    sumLines.forEach((ln, idx) => {
      ctx.fillText(ln, 68, 404 + idx * 25);
    });

    ctx.fillStyle = '#EFE9DD';
    roundRect(ctx, 68, 514, 652, 58, 12);
    ctx.fill();
    const ideaIc = this.getIcon(ITEMS.idea_note?.iconUrl);
    if (ideaIc) ctx.drawImage(ideaIc, 78, 528, 28, 28);
    ctx.fillStyle = '#202326';
    ctx.font = '700 14.5px "Noto Sans TC", sans-serif';
    const tkLines = wrapTextLines(ctx, `企管啟示：${ending.takeaway}`, 606);
    tkLines.forEach((ln, idx) => {
      ctx.fillText(ln, 112, 538 + idx * 22);
    });

    // 右欄：彩蛋與關鍵發現者表揚名單（僅顯示 4 字短暱稱＋職能色徽，絕無學號）
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 774, 114, 466, 480, 18);
    ctx.fill();
    ctx.strokeStyle = '#202326';
    ctx.lineWidth = 3;
    ctx.stroke();

    const trophyIc = this.getIcon(UI_ICONS.trophy);
    if (trophyIc) ctx.drawImage(trophyIc, 798, 128, 30, 30);
    ctx.fillStyle = '#202326';
    ctx.font = '800 20px "Noto Sans TC", sans-serif';
    ctx.fillText('彩蛋與史料關鍵發現者表揚', trophyIc ? 836 : 802, 150);

    const list = (this.state.discoverers || []).slice(0, 8);
    if (list.length === 0) {
      ctx.fillStyle = '#716C67';
      ctx.font = '500 15px "Noto Sans TC", sans-serif';
      ctx.fillText('本場以極速主線推進，歡迎下次探索隱藏彩蛋！', 802, 200);
    } else {
      list.forEach((item, idx) => {
        const y = 178 + idx * 48;
        const role = ROLES[item.role] || ROLES.hardware;
        ctx.fillStyle = '#F6F1E7';
        roundRect(ctx, 800, y, 414, 40, 10);
        ctx.fill();

        const chibiIc = this.getIcon(role.chibiUrl || role.iconUrl);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(822, y + 20, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = role.color;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        if (chibiIc) {
          ctx.drawImage(chibiIc, 809, y + 6, 26, 26);
        } else {
          ctx.fillStyle = role.color;
          ctx.font = '700 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(role.icon, 822, y + 24);
        }

        ctx.textAlign = 'left';
        ctx.fillStyle = '#202326';
        ctx.font = '800 15px "Noto Sans TC", sans-serif';
        ctx.fillText(item.nickname, 844, y + 25);

        ctx.fillStyle = '#5F625F';
        ctx.font = '500 13px "Noto Sans TC", sans-serif';
        ctx.fillText(item.title.slice(0, 18), 918, y + 25);
      });
    }

    // 底部第一組署名條
    ctx.fillStyle = '#202326';
    ctx.fillRect(0, H - 96, W, 96);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4C84C';
    ctx.font = '800 15px "Noto Sans TC", sans-serif';
    ctx.fillText(`${GROUP_CREDITS.course}｜組員：${GROUP_CREDITS.members.join('、')}`, 40, H - 58);
    ctx.fillStyle = '#E6DFD3';
    ctx.font = '500 14px "Noto Sans TC", sans-serif';
    ctx.fillText(`核心結論：${GROUP_CREDITS.keyPoints.join(' · ')}`, 40, H - 28);

    // 結算慶祝彩帶前景＋頂部右上角公評氣泡
    this.updateAndDrawEffects(ctx, W, H, true);
    if (this.state.showStageChat !== false) {
      this.drawEndingChatToast(ctx, W, now);
    }
  }

  drawEndingChatToast(ctx, W, now) {
    const msgs = (this.state.chatMessages || []).filter((m) => now - (m.at || 0) < 12000).slice(0, 2);
    if (msgs.length === 0) return;
    msgs.forEach((m, idx) => {
      const age = now - (m.at || 0);
      const alpha = age > 10000 ? Math.max(0, (12000 - age) / 2000) : 1;
      const role = ROLES[m.role] || ROLES.hardware;
      const ic = this.getIcon(m.stickerIconUrl || UI_ICONS.chat);
      const txt = `${m.nickname}：${m.text}`;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 13px "PingFang TC", "Microsoft JhengHei", sans-serif';
      const w = Math.min(370, ctx.measureText(txt).width + (ic ? 44 : 28));
      const x = W - w - 24;
      const y = 14 + idx * 34;
      ctx.fillStyle = m.isHost ? '#F4C84C' : '#31363B';
      roundRect(ctx, x, y, w, 28, 14);
      ctx.fill();
      if (ic) {
        ctx.drawImage(ic, x + 7, y + 3, 22, 22);
      } else {
        ctx.fillStyle = m.isHost ? '#202326' : role.color;
        ctx.beginPath();
        ctx.arc(x + 14, y + 14, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = m.isHost ? '#202326' : '#FFFFFF';
      ctx.fillText(txt.slice(0, 26), x + (ic ? 33 : 25), y + 19);
      ctx.restore();
    });
  }

  drawStageChatFeed(ctx, W, H, now, baseBottom = 56) {
    if (this.state.showStageChat === false) return;
    const msgs = (this.state.chatMessages || []).filter((m) => now - (m.at || 0) < 13000).slice(0, 3);
    if (msgs.length === 0) return;

    msgs.forEach((m, idx) => {
      const age = now - (m.at || 0);
      const alpha = age > 11000 ? Math.max(0, (13000 - age) / 2000) : 1;
      const role = ROLES[m.role] || ROLES.hardware;
      const prefix = m.isHost ? '主持人' : m.nickname;
      const label = `${prefix}：${m.text}`;
      const ic = this.getIcon(m.stickerIconUrl || UI_ICONS.chat);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 13px "PingFang TC", "Microsoft JhengHei", sans-serif';
      const boxW = Math.min(370, ctx.measureText(label).width + (ic ? 54 : 32));
      const boxH = 34;
      const x = W - boxW - 18;
      const y = H - baseBottom - boxH - idx * 40;

      ctx.fillStyle = m.isHost
        ? 'rgba(244, 200, 76, 0.96)'
        : m.isItemEffect
        ? 'rgba(255, 246, 216, 0.95)'
        : 'rgba(32, 35, 38, 0.88)';
      roundRect(ctx, x, y, boxW, boxH, 17);
      ctx.fill();
      ctx.strokeStyle = m.isHost || m.isItemEffect ? '#202326' : role.color;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = m.isHost ? '#202326' : role.color;
      ctx.beginPath();
      ctx.arc(x + 13, y + boxH / 2, 4.5, 0, Math.PI * 2);
      ctx.fill();

      if (ic) {
        ctx.drawImage(ic, x + 22, y + 5, 24, 24);
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = m.isHost || m.isItemEffect ? '#202326' : '#FFFFFF';
      const clipped = label.length > 26 ? label.slice(0, 26) + '…' : label;
      ctx.fillText(clipped, x + (ic ? 50 : 25), y + boxH / 2 + 0.5);
      ctx.restore();
    });
  }

  wrapCjkLines(ctx, text, maxWidth, maxLines = 3) {
    const chars = Array.from(String(text || ''));
    const lines = [];
    let cur = '';
    for (const ch of chars) {
      if (ch === '\n') {
        lines.push(cur);
        cur = '';
        if (lines.length >= maxLines) break;
        continue;
      }
      const next = cur + ch;
      if (ctx.measureText(next).width > maxWidth && cur.length > 0) {
        lines.push(cur);
        cur = ch;
        if (lines.length >= maxLines) break;
      } else {
        cur = next;
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    return lines;
  }

  drawTopBarCompactChips(ctx, startX, y = 10) {
    const metrics = this.state.metrics || { product: 50, survival: 50, team: 50 };
    const metricDefs = [
      { label: '產品', val: metrics.product, color: '#438CC8' },
      { label: '存活', val: metrics.survival, color: '#82A391' },
      { label: '耐受', val: metrics.team, color: '#D95446' },
    ];
    metricDefs.forEach((m, i) => {
      const mx = startX + i * 116;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      roundRect(ctx, mx, y + 3, 108, 28, 14);
      ctx.fill();
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(mx + 14, y + 17, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#E6DFD3';
      ctx.font = '700 12px "Noto Sans TC", sans-serif';
      ctx.fillText(`${m.label} ${Math.round(m.val)}`, mx + 25, y + 17.5);
    });
  }

  drawCutsceneTheater(ctx, W, H, now) {
    const cs = this.state.activeCutscene;
    const step = cs?.step;
    if (!cs || !step) return;

    const topBarH = 54;
    const botBandTop = H - 178; // 542px，預留電影寬銀幕底部字幕帶
    const filmMidH = botBandTop - topBarH;
    const stepDuration = Math.max(4000, Number(step.durationMs || cs.autoAdvanceMs || 5600));
    const panT = Math.min(1, Math.max(0, (now - (cs.stepStartedAt || now)) / stepDuration));
    const panDir = (cs.stepIdx || 0) % 2 === 0 ? 1 : -1;

    // 1. 紀錄片動態運鏡底圖（隨段落切換場景＋Ken Burns 緩慢推拉平移）
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, topBarH, W, filmMidH);
    ctx.clip();
    const bg = this.getFrameImg(step.sceneUrl || cs.sceneUrl);
    if (bg) {
      const baseScale = Math.max(W / bg.width, filmMidH / bg.height);
      const zoom = 1.0 + 0.085 * panT;
      const dw = bg.width * baseScale * zoom;
      const dh = bg.height * baseScale * zoom;
      const panX = panDir * (panT - 0.5) * 44;
      const panY = (0.5 - panT) * 16;
      ctx.drawImage(bg, (W - dw) / 2 + panX, topBarH + (filmMidH - dh) / 2 + panY, dw, dh);
    } else {
      const grad = ctx.createLinearGradient(0, topBarH, 0, botBandTop);
      grad.addColorStop(0, '#1B2230');
      grad.addColorStop(1, '#0E121B');
      ctx.fillStyle = grad;
      ctx.fillRect(0, topBarH, W, filmMidH);
    }
    const vig = ctx.createLinearGradient(0, topBarH, 0, botBandTop);
    vig.addColorStop(0, 'rgba(8, 10, 15, 0.42)');
    vig.addColorStop(0.5, 'rgba(8, 10, 15, 0.14)');
    vig.addColorStop(1, 'rgba(8, 10, 15, 0.72)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, topBarH, W, filmMidH);

    // 2. 紀錄片歷史人物疊影（自然裁切在寬銀幕電影畫面框內）
    const resolved = cs.resolvedChoice;
    const activeSpeakerId = resolved?.replySpeaker || step.speaker;
    const cast = Array.isArray(step.cast) && step.cast.length > 0 ? step.cast : [activeSpeakerId];
    const slotXs = cast.length === 1 ? [860] : cast.length === 2 ? [300, 960] : [230, 640, 1045];
    const entries = cast.map((cid, idx) => {
      const posSpeaker =
        (cast.length === 2 && ((step.activePos === 'left' && idx === 0) || (step.activePos === 'right' && idx === 1))) ||
        (cast.length === 3 &&
          ((step.activePos === 'left' && idx === 0) ||
            (step.activePos === 'center' && idx === 1) ||
            (step.activePos === 'right' && idx === 2)));
      const isActive = cid === activeSpeakerId || (!resolved && posSpeaker && cid === step.speaker);
      return { cid, idx, cx: slotXs[idx] || 860, isActive };
    });
    entries.sort((a, b) => Number(a.isActive) - Number(b.isActive));

    for (const ent of entries) {
      const ch = CHARACTERS[ent.cid];
      const img = this.getAnimatedCharImg(ent.cid, now, ent.idx * 1.4);
      if (!img) continue;
      const targetH = ent.isActive ? 410 : 335;
      const scale = targetH / img.height;
      const dw = img.width * scale;
      const dh = img.height * scale;
      const bob = ent.isActive ? Math.sin(now / 210) * 2.5 : Math.sin(now / 480 + ent.idx) * 1.2;
      const baseY = botBandTop + 48;
      const dx = ent.cx - dw / 2;
      const dy = baseY - dh + bob;

      ctx.save();
      if (ent.isActive) {
        const spot = ctx.createRadialGradient(ent.cx, baseY - dh * 0.45, 16, ent.cx, baseY - dh * 0.45, 220);
        spot.addColorStop(0, 'rgba(244, 200, 76, 0.30)');
        spot.addColorStop(1, 'rgba(244, 200, 76, 0)');
        ctx.fillStyle = spot;
        ctx.beginPath();
        ctx.arc(ent.cx, baseY - dh * 0.45, 220, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.98;
      } else {
        ctx.globalAlpha = 0.52;
      }
      ctx.drawImage(img, dx, dy, dw, dh);

      if (ent.isActive && step.mood && !resolved) {
        const mx = ent.cx + dw * 0.25;
        const my = Math.max(topBarH + 34, dy + 22);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(mx, my, 19, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ch?.color || '#F4C84C';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.font = '700 18px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#202326';
        ctx.fillText(step.mood, mx, my + 1);
      }
      ctx.restore();
    }

    // 紀錄片左下角紀實標題字卡（年份＋歷史篇章）
    if (step.yearTag || step.headline) {
      ctx.save();
      const cardX = 34;
      const cardY = botBandTop - 82;
      ctx.fillStyle = 'rgba(10, 12, 18, 0.78)';
      roundRect(ctx, cardX, cardY, 490, 62, 10);
      ctx.fill();
      ctx.fillStyle = '#F4C84C';
      ctx.fillRect(cardX + 12, cardY + 11, 5, 40);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#F4C84C';
      ctx.font = '800 12.5px "JetBrains Mono", "Noto Sans TC", sans-serif';
      ctx.fillText(step.yearTag || `ACT ${this.state.act} ARCHIVE`, cardX + 26, cardY + 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 18px "Noto Sans TC", sans-serif';
      ctx.fillText(step.headline || cs.badge || '', cardX + 26, cardY + 29);
      ctx.restore();
    }
    ctx.restore(); // 結束電影主銀幕 clip

    // 3. 電影 2.39:1 上方寬銀幕黑邊＋章節導覽 HUD
    ctx.fillStyle = '#090B10';
    ctx.fillRect(0, 0, W, topBarH);
    ctx.fillStyle = 'rgba(244, 200, 76, 0.28)';
    ctx.fillRect(0, topBarH - 1, W, 1);

    const badgeTxt = cs.badge || `ACT ${this.state.act} 紀實劇情影像`;
    ctx.font = '800 13.5px "Noto Sans TC", sans-serif';
    const badgeW = Math.min(350, Math.max(210, ctx.measureText(badgeTxt).width + 32));
    ctx.fillStyle = '#F4C84C';
    roundRect(ctx, 20, 11, badgeW, 32, 16);
    ctx.fill();
    ctx.fillStyle = '#202326';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt, 20 + badgeW / 2, 27.5);

    const stepX = 20 + badgeW + 10;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, stepX, 12, 108, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(`段落 ${cs.stepIdx + 1}/${cs.totalSteps}`, stepX + 54, 27.5);

    this.drawTopBarCompactChips(ctx, stepX + 118, 10);

    const isPromptPending = Boolean(step.promptRole && step.choices?.length && !resolved);
    const secLeft = Math.max(1, Math.ceil(((cs.autoAdvanceAt || now + 5000) - now) / 1000));
    const rightTxt = isPromptPending
      ? `⚡ 等待【${ROLES[step.promptRole]?.name || step.promptRole}】手機抉擇！`
      : resolved
      ? `✅ 已定案｜${secLeft}s 後續播`
      : `🎞️ ${secLeft}s 自動下段`;
    ctx.fillStyle = isPromptPending ? '#D95446' : resolved ? '#3E7B5E' : 'rgba(255,255,255,0.14)';
    roundRect(ctx, W - 310, 11, 290, 32, 16);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = '700 13.5px "Noto Sans TC", sans-serif';
    ctx.fillText(rightTxt, W - 165, 27.5);

    // 4. 特定職能分支選擇浮動決策卡
    if (step.promptRole && Array.isArray(step.choices) && step.choices.length > 0) {
      const roleObj = ROLES[step.promptRole] || ROLES.ops;
      ctx.save();
      ctx.fillStyle = 'rgba(12, 15, 22, 0.90)';
      roundRect(ctx, 350, 72, 580, 148, 16);
      ctx.fill();
      ctx.strokeStyle = resolved ? '#82A391' : '#F4C84C';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = roleObj.color;
      roundRect(ctx, 368, 84, 220, 26, 13);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 12.5px "Noto Sans TC", sans-serif';
      ctx.fillText(`${roleObj.icon} ${roleObj.name}專屬關鍵決策`, 478, 97.5);

      step.choices.slice(0, 2).forEach((c, idx) => {
        const cy = 118 + idx * 46;
        const isChosen = resolved?.id === c.id;
        ctx.fillStyle = isChosen ? 'rgba(244, 200, 76, 0.25)' : 'rgba(255,255,255,0.08)';
        roundRect(ctx, 368, cy, 544, 38, 10);
        ctx.fill();
        ctx.strokeStyle = isChosen ? '#F4C84C' : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = isChosen ? 2.5 : 1.2;
        ctx.stroke();
        ctx.fillStyle = isChosen ? '#F4C84C' : '#F6F1E7';
        ctx.textAlign = 'left';
        ctx.font = isChosen ? '800 14px "Noto Sans TC", sans-serif' : '600 13.5px "Noto Sans TC", sans-serif';
        const label = (isChosen ? '✅ ' : '') + (c.label || '');
        ctx.fillText(label.length > 38 ? label.slice(0, 38) + '…' : label, 382, cy + 19.5);
      });
      ctx.restore();
    }

    // 5. 下方寬銀幕紀錄片黑邊字幕軌（無方形 RPG 對白盒，電影質感字幕＋播放進度軸）
    const filmBotH = H - 36 - botBandTop;
    const subGrad = ctx.createLinearGradient(0, botBandTop - 16, 0, H - 36);
    subGrad.addColorStop(0, 'rgba(9, 11, 16, 0.72)');
    subGrad.addColorStop(0.18, 'rgba(9, 11, 16, 0.96)');
    subGrad.addColorStop(1, '#080A0E');
    ctx.fillStyle = subGrad;
    ctx.fillRect(0, botBandTop, W, filmBotH);
    ctx.fillStyle = 'rgba(244, 200, 76, 0.35)';
    ctx.fillRect(0, botBandTop, W, 1.5);

    const speakerCh = CHARACTERS[activeSpeakerId] || { name: activeSpeakerId || '紀實旁白', roleTitle: '', color: '#F4C84C' };
    const spName = speakerCh.name;
    ctx.font = '800 16.5px "Noto Sans TC", sans-serif';
    const tabW = Math.max(152, ctx.measureText(spName).width + 36);
    ctx.fillStyle = speakerCh.color || '#F4C84C';
    roundRect(ctx, 56, botBandTop + 14, tabW, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spName, 56 + tabW / 2, botBandTop + 29.5);

    if (speakerCh.roleTitle) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#F4C84C';
      ctx.font = '700 13.5px "Noto Sans TC", sans-serif';
      ctx.fillText(speakerCh.roleTitle, 56 + tabW + 14, botBandTop + 29.5);
    }

    // 紀錄片漸顯台詞字幕
    const fullText = resolved?.replyText || step.text || '';
    const textStartAt = resolved?.at || cs.stepStartedAt || now;
    const shownCount = Math.max(1, Math.floor(Math.max(0, now - textStartAt) / 22));
    const charsArr = Array.from(fullText);
    const visibleStr = charsArr.slice(0, shownCount).join('');

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#F8F4EC';
    ctx.font = '600 22px "Noto Sans TC", sans-serif';
    const lines = this.wrapCjkLines(ctx, visibleStr, W - 120, 3);
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, 56, botBandTop + 52 + idx * 31);
    });

    // 紀錄片播放進度條
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(56, H - 46, W - 112, 3);
    ctx.fillStyle = '#F4C84C';
    ctx.fillRect(56, H - 46, (W - 112) * panT, 3);

    // 最底層實況條＋公評
    ctx.fillStyle = '#14171F';
    ctx.fillRect(0, H - 36, W, 36);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4C84C';
    ctx.font = '700 13px "Noto Sans TC", sans-serif';
    ctx.fillText('FILM｜', 20, H - 18);
    ctx.fillStyle = '#E2DDD4';
    ctx.font = '500 13.5px "Noto Sans TC", sans-serif';
    ctx.fillText(this.state.logs?.[0]?.text || cs.badge || '', 84, H - 18);
    this.drawStageChatFeed(ctx, W, H, now, 44);
  }

  drawBattleArena(ctx, W, H, now) {
    const b = this.state.activeBattle;
    if (!b) return;

    // 1. 談判戰場底圖＋戰術透視網格
    const bg = this.getFrameImg(b.sceneUrl);
    if (bg) {
      const scale = Math.max(W / bg.width, H / bg.height);
      const dw = bg.width * scale;
      const dh = bg.height * scale;
      ctx.drawImage(bg, (W - dw) / 2, (H - dh) / 2, dw, dh);
    }
    ctx.fillStyle = b.phaseIdx > 0 ? 'rgba(32, 10, 14, 0.72)' : 'rgba(14, 18, 28, 0.74)';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = b.phaseIdx > 0 ? 'rgba(217, 84, 70, 0.22)' : 'rgba(67, 140, 200, 0.22)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i <= 10; i++) {
      const xTop = 260 + i * 76;
      const xBot = -80 + i * 144;
      ctx.beginPath();
      ctx.moveTo(xTop, 260);
      ctx.lineTo(xBot, 480);
      ctx.stroke();
    }
    ctx.restore();

    // 2. 頂部戰況列
    ctx.fillStyle = '#151923';
    ctx.fillRect(0, 0, W, 54);
    ctx.fillStyle = b.phaseIdx > 0 ? '#D95446' : '#F47742';
    roundRect(ctx, 18, 10, 232, 34, 17);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 14px "Noto Sans TC", sans-serif';
    ctx.fillText(`⚔️ 談判對戰 · 回合 ${b.round || 1}`, 134, 27.5);

    this.drawTopBarCompactChips(ctx, 276, 10);

    const turnSec = Math.max(0, Math.ceil(((b.turnEndsAt || now) - now) / 1000));
    const subLen = b.submittedUids?.length || 0;
    const totLen = Math.max(1, b.totalEligible || 1);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, W - 360, 10, 176, 34, 17);
    ctx.fill();
    ctx.fillStyle = '#F6F1E7';
    ctx.font = '700 13px "Noto Sans TC", sans-serif';
    ctx.fillText(`已出招 ${subLen} / ${totLen} 人`, W - 272, 27.5);

    ctx.fillStyle = turnSec <= 5 ? '#D95446' : '#F4C84C';
    roundRect(ctx, W - 172, 10, 154, 34, 17);
    ctx.fill();
    ctx.fillStyle = turnSec <= 5 ? '#FFFFFF' : '#202326';
    ctx.font = '800 14px "JetBrains Mono", monospace';
    ctx.fillText(`⏳ ${turnSec}s 結算`, W - 95, 27.5);

    // 3. 左側我方四職能陣列（顯示各職能出招狀況＋增益護盾）
    const players = this.state.players || [];
    const subSet = new Set(b.submittedUids || []);
    const roleOrder = ['hardware', 'design', 'strategy', 'ops'];
    roleOrder.forEach((rk, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = 44 + col * 290;
      const cy = 74 + row * 162;
      const rDef = ROLES[rk];
      const members = players.filter((p) => p.role === rk && p.status !== 'sleeping');
      const readyMembers = members.filter((p) => subSet.has(p.uid));
      const isWeak = b.weakRole === rk;

      ctx.fillStyle = 'rgba(24, 29, 41, 0.88)';
      roundRect(ctx, cx, cy, 274, 148, 16);
      ctx.fill();
      ctx.strokeStyle = readyMembers.length > 0 ? '#82A391' : isWeak ? '#F4C84C' : rDef.color;
      ctx.lineWidth = readyMembers.length > 0 || isWeak ? 2.8 : 2;
      ctx.stroke();

      const rImg = this.getIcon(rDef.iconUrl);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx + 38, cy + 44, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rDef.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      if (rImg) {
        ctx.drawImage(rImg, cx + 18, cy + 24, 40, 40);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 16px "Noto Sans TC", sans-serif';
      ctx.fillText(rDef.name, cx + 72, cy + 32);
      ctx.fillStyle = isWeak ? '#F4C84C' : '#A9B2C3';
      ctx.font = '700 12px "Noto Sans TC", sans-serif';
      ctx.fillText(isWeak ? '★ 本場弱點破盾職能！' : `在場 ${members.length} 人`, cx + 72, cy + 54);

      const skill0 = rDef.battleSkills?.[0];
      ctx.fillStyle = '#DCE2EE';
      ctx.font = '600 12px "Noto Sans TC", sans-serif';
      ctx.fillText(`技能：${skill0?.name || '職能說服'}`, cx + 16, cy + 88);

      ctx.fillStyle = readyMembers.length > 0 ? '#82A391' : 'rgba(255,255,255,0.12)';
      roundRect(ctx, cx + 16, cy + 106, 242, 28, 14);
      ctx.fill();
      ctx.fillStyle = readyMembers.length > 0 ? '#11161C' : '#D8DFEB';
      ctx.textAlign = 'center';
      ctx.font = '800 12.5px "Noto Sans TC", sans-serif';
      ctx.fillText(
        readyMembers.length > 0 ? `✓ 已出招 ${readyMembers.length}/${Math.max(1, members.length)} 人` : '⏳ 等待手機選招…',
        cx + 137,
        cy + 120.5
      );
    });

    // Buff 狀態列
    let buffX = 44;
    if (b.buffNextTurnPct > 0) {
      ctx.fillStyle = '#F4C84C';
      roundRect(ctx, buffX, 404, 260, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#202326';
      ctx.textAlign = 'center';
      ctx.font = '800 13px "Noto Sans TC", sans-serif';
      ctx.fillText(`🔥 團隊說服氣場 +${b.buffNextTurnPct}%`, buffX + 130, 421.5);
      buffX += 272;
    }
    if (b.immuneThisTurn) {
      ctx.fillStyle = '#438CC8';
      roundRect(ctx, buffX, 404, 280, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.font = '800 13px "Noto Sans TC", sans-serif';
      ctx.fillText('🛡 本回開啟共識護盾（防禦反擊）', buffX + 140, 421.5);
    }

    // 4. 右側 BOSS 對峙區（血條＋護盾＋二階段狂暴光環＋多幀動畫）
    const bx = 668;
    const bw = 564;
    ctx.fillStyle = 'rgba(20, 23, 33, 0.92)';
    roundRect(ctx, bx, 74, bw, 118, 16);
    ctx.fill();
    ctx.strokeStyle = b.phaseIdx > 0 ? '#D95446' : '#F4C84C';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 21px "Noto Sans TC", sans-serif';
    ctx.fillText(b.bossName || '談判對手', bx + 20, 98);

    ctx.fillStyle = b.phaseIdx > 0 ? '#D95446' : '#F47742';
    roundRect(ctx, bx + bw - 210, 82, 192, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = '800 12px "Noto Sans TC", sans-serif';
    const pTitle = b.phaseName || `Phase ${Number(b.phaseIdx || 0) + 1}`;
    ctx.fillText(pTitle.length > 18 ? pTitle.slice(0, 18) + '…' : pTitle, bx + bw - 114, 95.5);

    // HP Bar
    const hpPct = Math.max(0, Math.min(1, Number(b.hp || 0) / Math.max(1, b.maxHp || 1)));
    ctx.fillStyle = '#0F1219';
    roundRect(ctx, bx + 20, 122, bw - 40, 22, 11);
    ctx.fill();
    if (hpPct > 0) {
      const hpGrad = ctx.createLinearGradient(bx + 20, 0, bx + bw - 20, 0);
      hpGrad.addColorStop(0, '#D95446');
      hpGrad.addColorStop(1, '#F47742');
      ctx.fillStyle = hpGrad;
      roundRect(ctx, bx + 20, 122, Math.max(18, (bw - 40) * hpPct), 22, 11);
      ctx.fill();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 12.5px "JetBrains Mono", monospace';
    ctx.fillText(`HP ${b.hp} / ${b.maxHp}`, bx + bw / 2, 133.5);

    // 心理防線護盾＋弱點
    ctx.textAlign = 'left';
    ctx.fillStyle = '#A9B8D0';
    ctx.font = '700 12.5px "Noto Sans TC", sans-serif';
    ctx.fillText('心理防線護盾：', bx + 20, 168);
    const maxSh = Math.max(1, b.maxShield || 3);
    for (let s = 0; s < maxSh; s++) {
      const sx = bx + 116 + s * 28;
      const activeSh = s < (b.shield || 0);
      ctx.fillStyle = activeSh ? '#438CC8' : 'rgba(255,255,255,0.12)';
      roundRect(ctx, sx, 157, 22, 20, 6);
      ctx.fill();
      ctx.strokeStyle = activeSh ? '#9BD0FF' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    const weakRole = ROLES[b.weakRole] || ROLES.ops;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#F4C84C';
    ctx.font = '800 13px "Noto Sans TC", sans-serif';
    ctx.fillText(`弱點職能：${weakRole.icon} ${weakRole.name}`, bx + bw - 20, 168);

    // Boss Animated Sprite + 受擊震動 + 狂暴光環
    const isHitFlash = Boolean(b.lastResolved && now - b.lastResolved.at < 1050 && b.lastResolved.totalDmg > 0);
    const shakeX = isHitFlash ? Math.sin(now * 0.08) * 9 : 0;
    const bossCx = bx + bw / 2 + shakeX;
    const bossCy = 326 + Math.sin(now / 280) * 4;
    if (b.phaseIdx > 0) {
      const auraR = 128 + Math.sin(now / 160) * 10;
      const aura = ctx.createRadialGradient(bossCx, bossCy - 20, 18, bossCx, bossCy - 20, auraR);
      aura.addColorStop(0, 'rgba(217, 84, 70, 0.55)');
      aura.addColorStop(1, 'rgba(217, 84, 70, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(bossCx, bossCy - 20, auraR, 0, Math.PI * 2);
      ctx.fill();
    }
    const bossImg = this.getAnimatedCharImg(b.bossId, now, 0);
    if (bossImg) {
      const bh = 248;
      const bScale = bh / bossImg.height;
      const bwImg = bossImg.width * bScale;
      ctx.drawImage(bossImg, bossCx - bwImg / 2, bossCy - bh / 2 - 14, bwImg, bh);
    }

    // 下回反擊預告條
    ctx.fillStyle = 'rgba(244, 200, 76, 0.16)';
    roundRect(ctx, bx, 408, bw, 42, 12);
    ctx.fill();
    ctx.strokeStyle = '#F4C84C';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4C84C';
    ctx.font = '800 13px "Noto Sans TC", sans-serif';
    const intentName = b.nextIntent?.name || '高壓質疑';
    const intentDesc = b.nextIntent?.text || '將扣減團隊指標！建議出招破盾或開啟護盾道具';
    const intentLine = `⚠️ Boss 下回預告【${intentName}】：${intentDesc}`;
    ctx.fillText(intentLine.length > 42 ? intentLine.slice(0, 42) + '…' : intentLine, bx + 16, 429.5);

    // 5. 底部戰報＆操作指示面板
    const logY = 472;
    const logH = 196;
    ctx.fillStyle = 'rgba(16, 20, 29, 0.94)';
    roundRect(ctx, 44, logY, W - 88, logH, 16);
    ctx.fill();
    ctx.strokeStyle = b.lastResolved?.phaseTransformed ? '#D95446' : '#F4C84C';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4C84C';
    ctx.font = '800 15px "Noto Sans TC", sans-serif';
    const dual = this.state.dualImpact;
    const dualStr = dual
      ? `⚖️ 雙極商業天平：正向 +${dual.posImpact} ／ 負面 -${dual.negCost}（${dual.evaluation?.label || ''}）`
      : '📜 本場商業談判即時戰報';
    ctx.fillText(dualStr.slice(0, 48), 68, logY + 28);

    const lr = b.lastResolved;
    if (lr) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 17.5px "Noto Sans TC", sans-serif';
      const immBlocked = lr.blockedByImmunityCount ? `（⛔ ${lr.blockedByImmunityCount} 招遭免疫反彈！）` : '';
      const dmgTxt = `我方團隊商業推動 ${lr.totalDmg} 點` + (lr.shieldBroken ? '（💥 擊破防線！）' : '') + immBlocked;
      ctx.fillText(dmgTxt, 68, logY + 62);
      ctx.fillStyle = '#F4C84C';
      ctx.font = '600 14.5px "Noto Sans TC", sans-serif';
      const moveLabel = lr.bossMove && typeof lr.bossMove === 'object' ? `${lr.bossMove.name}：${lr.bossMove.text || ''}` : lr.bossMove || '';
      const sumLines = this.wrapCjkLines(ctx, lr.summary || moveLabel || '', 680, 2);
      sumLines.forEach((s, i) => ctx.fillText(s, 68, logY + 94 + i * 24));
      if (lr.phaseTransformed) {
        ctx.fillStyle = '#FF7E6E';
        ctx.font = '800 15px "Noto Sans TC", sans-serif';
        ctx.fillText('⚡ BOSS 進入二階段狂暴形態！', 68, logY + 158);
      } else if (moveLabel) {
        ctx.fillStyle = '#A8B7CC';
        ctx.font = '600 14px "Noto Sans TC", sans-serif';
        ctx.fillText(`對手動向：${moveLabel}`.slice(0, 50), 68, logY + 158);
      }
    } else {
      ctx.fillStyle = '#E6E2D8';
      ctx.font = '600 16.5px "Noto Sans TC", sans-serif';
      ctx.fillText(b.bossTitle || '商業談判開始！請用手機選擇「職能籌碼技」或「稀有道具」出招！', 68, logY + 66);
      ctx.fillStyle = '#82A391';
      ctx.font = '700 14px "Noto Sans TC", sans-serif';
      ctx.fillText(`💡 正面過載會反噬、負極能淬鍊；正 ≫ 負時將直接略過負面代價！`, 68, logY + 106);
    }

    // 右側商業策略與權能提示卡
    ctx.fillStyle = b.immunityActive ? 'rgba(217, 84, 70, 0.16)' : 'rgba(255,255,255,0.06)';
    roundRect(ctx, W - 442, logY + 18, 376, logH - 36, 12);
    ctx.fill();
    if (b.immunityActive) {
      ctx.strokeStyle = '#D95446';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.fillStyle = b.immunityActive ? '#FF9F89' : '#F4C84C';
    ctx.font = '800 14px "Noto Sans TC", sans-serif';
    ctx.fillText(b.immunityActive ? '🛡️ 第5分鐘免疫警報：禁止空口畫大餅！' : '📱 商業決策提示', W - 422, logY + 42);
    ctx.fillStyle = '#DCE2EC';
    ctx.font = '600 13px "Noto Sans TC", sans-serif';
    ctx.fillText(
      b.immunityActive
        ? '1. 需「技術壁壘 Lv.3+」或「槓桿 Lv.3+ / 權能」突破'
        : '1. 點選任一【職務談判技】即可投入本回拉鋸',
      W - 422,
      logY + 76
    );
    const plunderAuth = b.plunderAuthority ? AUTHORITIES[b.plunderAuthority]?.name : null;
    ctx.fillText(
      plunderAuth ? `2. MVP 將掠奪稀缺權能【${plunderAuth}】` : '2. 結合公司現金流與稀缺道具效果極佳化',
      W - 422,
      logY + 104
    );
    ctx.fillText('3. 注意正負影響差值：正極過高也可能觸發反噬！', W - 422, logY + 132);

    this.updateAndDrawEffects(ctx, W, H, true);
    ctx.fillStyle = '#12151C';
    ctx.fillRect(0, H - 36, W, 36);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4C84C';
    ctx.font = '700 13px "Noto Sans TC", sans-serif';
    ctx.fillText('COMMERCIAL DUEL｜', 20, H - 18);
    ctx.fillStyle = '#E2DDD4';
    ctx.font = '500 13.5px "Noto Sans TC", sans-serif';
    ctx.fillText(this.state.logs?.[0]?.text || '', 156, H - 18);
    this.drawStageChatFeed(ctx, W, H, now, 44);
  }
}
