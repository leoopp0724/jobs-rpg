import { GRID, ROLES, CHARACTERS, SCENES, ACTS, ITEMS, STICKERS, UI_ICONS, GROUP_CREDITS } from './game-data.js';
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
      act1: '/assets/act1_garage_map.jpg',
      act2: '/assets/act2_exile_map.jpg',
      act3: '/assets/act3_keynote_map.jpg',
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

  start() {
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

    // 2. 地圖底圖 (x=0..1280, y=56..668) -> 對齊 GRID (OX=40, OY=60, CELL=50)
    if (bgImg?.complete && bgImg.naturalWidth > 0) {
      ctx.drawImage(bgImg, 0, 0, W, H, 0, 56, W, H - 96);
    }

    // 若直接用全圖 1280x720 在 (OX=40, OY=60) 下我們其實把 bgImg 繪製於 0..1280, 0..720 再用上下條覆蓋最精準！
    // 修正：直接覆蓋於全幅 (0, 0, W, H) 再畫頂底 HUD 條，座標與網格 100% 吻合！
    if (bgImg?.complete && bgImg.naturalWidth > 0) {
      ctx.drawImage(bgImg, 0, 0, W, H);
    }
    // 重繪頂部 HUD 覆蓋上方留白區
    ctx.fillStyle = '#202326';
    ctx.fillRect(0, 0, W, 54);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4C84C';
    ctx.font = '800 13px "JetBrains Mono", monospace';
    ctx.fillText(`${actDef.code} · ${actDef.years}`, 20, 21);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 18px "Noto Sans TC", sans-serif';
    ctx.fillText(actDef.title, 20, 44);

    ctx.textAlign = 'center';
    ctx.fillStyle = lockSec > 0 ? '#F47742' : '#82A391';
    roundRect(ctx, 438, 10, 204, 34, 17);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 14px "Noto Sans TC", sans-serif';
    ctx.fillText(lockSec > 0 ? `⏳ 階段時間鎖 ${lockSec}s` : '🔓 階段門鎖已解開', 540, 32);

    for (const b of bars) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#F6F1E7';
      ctx.font = '700 12px "Noto Sans TC", sans-serif';
      ctx.fillText(`${b.label} ${b.val}`, b.x, 21);
      ctx.fillStyle = '#3B4046';
      roundRect(ctx, b.x, 28, 152, 12, 6);
      ctx.fill();
      ctx.fillStyle = b.color;
      roundRect(ctx, b.x, 28, Math.max(8, (152 * b.val) / 100), 12, 6);
      ctx.fill();
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = '#F4C84C';
    ctx.font = '700 13px "Noto Sans TC", sans-serif';
    ctx.fillText(`線上活躍 ${activeCount}/${(this.state.players || []).length}`, W - 18, 33);

    // 3. 展區標籤（對應地圖三大區域）
    for (const z of actDef.zones) {
      const zx = GRID.OX + z.c * GRID.CELL;
      const zy = GRID.OY + z.r * GRID.CELL;
      ctx.font = '800 13px "Noto Sans TC", sans-serif';
      const tw = ctx.measureText(z.label).width + 20;
      ctx.fillStyle = 'rgba(32, 35, 38, 0.86)';
      roundRect(ctx, zx - tw / 2, zy - 12, tw, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#F6F1E7';
      ctx.textAlign = 'center';
      ctx.fillText(z.label, zx, zy + 4.5);
    }

    // 4. 鎖定門鎖障礙指示（搭配專屬繪本鎖頭圖示）
    const unlocked = new Set(this.state.unlockedGates || []);
    const lockIc = this.getIcon(UI_ICONS.lock);
    for (const [gid, cells] of Object.entries(actDef.walkableDef.gates)) {
      if (unlocked.has(gid)) continue;
      const cellArr = Array.from(cells);
      cellArr.forEach((key, idx) => {
        const [c, r] = key.split(',').map(Number);
        const x = GRID.OX + c * GRID.CELL;
        const y = GRID.OY + r * GRID.CELL;
        ctx.fillStyle = 'rgba(217, 84, 70, 0.24)';
        ctx.fillRect(x + 2, y + 2, GRID.CELL - 4, GRID.CELL - 4);
        ctx.strokeStyle = '#D95446';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(x + 3, y + 3, GRID.CELL - 6, GRID.CELL - 6);
        ctx.setLineDash([]);
        if (lockIc && idx === Math.floor(cellArr.length / 2)) {
          ctx.drawImage(lockIc, x + 9, y + 9, 32, 32);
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
        const npcIc = this.getIcon(ch?.chibiUrl || node.iconUrl);
        const breath = Math.sin(now / 360 + node.c * 1.7) * 1.4;
        const hop = !isSolved ? Math.abs(Math.sin(now / 420 + node.c)) * 3.5 : 0;

        ctx.save();
        ctx.translate(x, y);

        // 地面角色光環與柔和腳底陰影
        ctx.fillStyle = isSolved ? 'rgba(130, 163, 145, 0.24)' : 'rgba(244, 200, 76, 0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 16, 18, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ch?.color || '#F4C84C';
        ctx.lineWidth = 2;
        ctx.stroke();

        // 繪製全身 Q 版角色立繪（支援輕微呼吸起伏）
        if (npcIc) {
          ctx.drawImage(npcIc, -22, -29 - hop + breath * 0.4, 44, 44);
        } else {
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(0, -4, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = '20px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(node.icon || '💬', 0, -4);
        }

        // 頭頂任務驚嘆號或已對話勾選氣泡
        const qbY = -34 - hop - Math.sin(now / 260 + node.c) * 2.5;
        ctx.fillStyle = isSolved ? '#2E7D5B' : '#F47742';
        ctx.beginPath();
        ctx.arc(14, qbY, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 11px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isSolved ? '✓' : '!', 14, qbY + 0.5);

        // 腳下精簡角色銘牌
        const shortName = ch?.name?.replace(/（.*）/, '') || node.title.slice(0, 6);
        ctx.font = '800 10px "PingFang TC", "Microsoft JhengHei", sans-serif';
        const nw = ctx.measureText(shortName).width + 10;
        ctx.fillStyle = 'rgba(32, 35, 38, 0.88)';
        roundRect(ctx, -nw / 2, 18, nw, 15, 6);
        ctx.fill();
        ctx.fillStyle = '#F4C84C';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(shortName, 0, 25.5);
        ctx.restore();
      } else {
        // 一般圖示節點（Nanobanana3 專屬去背插畫徽章）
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
        else if (node.type === 'act_portal') ringColor = '#438CC8';

        ctx.globalAlpha = isSolved ? 0.54 : 1;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 3.5;
        ctx.stroke();

        const nodeIc = this.getIcon(node.iconUrl);
        if (nodeIc) {
          ctx.drawImage(nodeIc, -14, -14, 28, 28);
        } else {
          ctx.font = '18px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(node.icon, 0, 1);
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

    // Pass A：繪製全身 Q 版角色立繪（走路彈跳、左右轉向、角色光環、持有道具與睡眠特效）
    for (const item of drawItems) {
      const { p, vp, recentlyActive, isSleeping, isFrozen, idx } = item;
      const role = ROLES[p.role] || ROLES.hardware;
      const chibiIc = this.getIcon(role.chibiUrl || role.iconUrl);
      const roleIc = this.getIcon(role.iconUrl);

      const walkPhase = now / 78 + idx * 1.3;
      const hopY = vp.isMoving && !isSleeping
        ? -Math.abs(Math.sin(walkPhase)) * 6.5
        : !isSleeping
        ? Math.sin(now / 480 + idx) * 1.1
        : 3;
      const wobble = vp.isMoving && !isSleeping ? Math.sin(walkPhase) * 0.08 : 0;

      ctx.save();
      ctx.globalAlpha = vp.alpha;
      ctx.translate(vp.px, vp.py);
      ctx.scale(vp.scale, vp.scale);

      // 腳底職能彩色光環與陰影
      ctx.fillStyle = isFrozen ? 'rgba(140, 200, 245, 0.45)' : 'rgba(32, 35, 38, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 14, 15, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isFrozen ? '#438CC8' : role.color;
      ctx.lineWidth = recentlyActive ? 2.8 : 2;
      ctx.stroke();

      if (recentlyActive && !isSleeping) {
        ctx.fillStyle = role.color + '30';
        ctx.beginPath();
        ctx.ellipse(0, 14, 19, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (chibiIc) {
        ctx.save();
        ctx.translate(0, hopY);
        ctx.rotate(wobble);
        if (vp.facingLeft) ctx.scale(-1, 1);
        ctx.drawImage(chibiIc, -21, -26, 42, 42);
        ctx.restore();
      } else {
        ctx.fillStyle = isFrozen ? '#BCE3FA' : '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, hopY, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = role.color;
        ctx.lineWidth = 3;
        ctx.stroke();
        if (roleIc && !isFrozen) {
          ctx.drawImage(roleIc, -10, hopY - 10, 20, 20);
        }
      }

      if (isFrozen) {
        ctx.fillStyle = '#438CC8';
        ctx.font = '800 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('❄', 0, -24);
      }

      if (p.holdingItem) {
        const heldObj = ITEMS[p.holdingItem];
        const heldIc = this.getIcon(heldObj?.iconUrl);
        ctx.fillStyle = '#F4C84C';
        ctx.beginPath();
        ctx.arc(14, -18 + hopY * 0.5, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#202326';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        if (heldIc) {
          ctx.drawImage(heldIc, 7, -25 + hopY * 0.5, 14, 14);
        }
      }

      if (isSleeping) {
        const zOff = Math.sin(now / 350 + idx) * 2.5;
        ctx.fillStyle = '#202326';
        ctx.font = '800 10px monospace';
        ctx.fillText('Zzz', 15, -18 + zOff);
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
}
