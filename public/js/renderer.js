import { GRID, ROLES, ACTS, ITEMS, STICKERS, UI_ICONS, GROUP_CREDITS } from './game-data.js';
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
    this.visualPlayers = new Map(); // uid -> { px, py, scale, alpha }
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
      ...Object.values(ROLES).map((r) => r.iconUrl),
      ...Object.values(ITEMS).map((i) => i.iconUrl),
      ...STICKERS.map((s) => s.iconUrl),
      ...Object.values(UI_ICONS),
      ...Object.values(ACTS).flatMap((a) => a.nodes.map((n) => n.iconUrl)),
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

  setState(state) {
    this.state = state;
    const beat = state?.storyBeat;
    if (beat?.id && beat.id !== this.lastBeatId) {
      this.lastBeatId = beat.id;
      this.lastBeatReceivedAt = Date.now();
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
          vp = { px: tx, py: ty, scale: 1, alpha: 1 };
          this.visualPlayers.set(p.uid, vp);
        }
        vp.px += (tx - vp.px) * 0.28;
        vp.py += (ty - vp.py) * 0.28;

        const recentlyActive =
          now - (p.lastMoveAt || 0) < 2800 ||
          now - (p.lastInteractAt || 0) < 3500 ||
          Boolean(p.holdingItem);
        const isSleeping = p.status === 'sleeping';
        const isFrozen = p.status === 'frozen';

        const targetScale = isSleeping ? 0.68 : recentlyActive ? 1.12 : 0.76;
        const targetAlpha = isSleeping ? 0.38 : recentlyActive ? 1.0 : 0.46;
        vp.scale += (targetScale - vp.scale) * 0.2;
        vp.alpha += (targetAlpha - vp.alpha) * 0.2;

        drawItems.push({ p, vp, recentlyActive, isSleeping, isFrozen, idx });
      });
    }

    // 靜止與睡眠先畫，正在移動或持道具者優先畫在最上層
    drawItems.sort((a, b) => Number(a.recentlyActive) - Number(b.recentlyActive));

    // Pass A：繪製角色圓形與職能外環＋專屬繪本徽章
    for (const item of drawItems) {
      const { p, vp, recentlyActive, isSleeping, isFrozen, idx } = item;
      const role = ROLES[p.role] || ROLES.hardware;
      const roleIc = this.getIcon(role.iconUrl);

      ctx.save();
      ctx.globalAlpha = vp.alpha;
      ctx.translate(vp.px, vp.py);
      ctx.scale(vp.scale, vp.scale);

      if (recentlyActive && !isSleeping) {
        ctx.fillStyle = role.color + '44';
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = isFrozen ? '#BCE3FA' : '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isFrozen ? '#438CC8' : role.color;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      if (roleIc && !isFrozen) {
        ctx.drawImage(roleIc, -10, -10, 20, 20);
      } else {
        ctx.fillStyle = isFrozen ? '#202326' : role.color;
        ctx.font = '700 10.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isFrozen ? '❄' : role.icon, 0, 0.5);
      }

      if (p.holdingItem) {
        const heldObj = ITEMS[p.holdingItem];
        const heldIc = this.getIcon(heldObj?.iconUrl);
        ctx.fillStyle = '#F4C84C';
        ctx.beginPath();
        ctx.arc(11, -11, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#202326';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        if (heldIc) {
          ctx.drawImage(heldIc, 5, -17, 12, 12);
        }
      }

      if (isSleeping) {
        const zOff = Math.sin(now / 350 + idx) * 2;
        ctx.fillStyle = '#202326';
        ctx.font = '800 10px monospace';
        ctx.fillText('Zzz', 15, -12 + zOff);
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
        [vp.px, vp.py - 18 * vp.scale],
        [vp.px, vp.py + 18 * vp.scale],
        [vp.px + 20 * vp.scale + boxW / 2, vp.py],
        [vp.px - 20 * vp.scale - boxW / 2, vp.py],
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
        const cy = Math.max(66, vp.py - 18 * vp.scale);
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
        const ringR = 14 + ((age % 900) / 900) * 28;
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
      const by = Math.max(58, vp.py - 48 * vp.scale - floatUp);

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

    // 7b. 右下角即時公評／彈幕浮動氣泡（若有紀錄片轉折字卡則自動避讓上移，13秒淡出）
    const isOverlayDim =
      (this.state.phase === 'voting' && this.state.currentVote?.active) ||
      this.state.phase === 'act_complete';
    const beatVisible =
      !isOverlayDim &&
      Boolean(this.state.storyBeat && this.lastBeatReceivedAt && now - this.lastBeatReceivedAt < 5600);
    if (!isOverlayDim) {
      this.drawStageChatFeed(ctx, W, H, now, beatVisible ? 168 : 56);
    }

    // 8. 若正在進行全班投票，於舞台中央覆蓋高對比投票卡片；否則若剛發生劇情轉折，顯示電影級紀錄字幕卡
    if (this.state.phase === 'voting' && this.state.currentVote?.active) {
      this.drawVoteOverlay(ctx, W, H, now);
    } else if (this.state.phase === 'act_complete') {
      this.drawActCompleteOverlay(ctx, W, H);
    } else if (beatVisible) {
      this.drawStoryBeatBanner(ctx, W, H, this.state.storyBeat);
    }
  }

  drawStoryBeatBanner(ctx, W, H, beat) {
    const cardW = 860;
    const cardH = 98;
    const cx = (W - cardW) / 2;
    const cy = H - 158;

    ctx.save();
    ctx.fillStyle = 'rgba(246, 241, 231, 0.96)';
    roundRect(ctx, cx, cy, cardW, cardH, 16);
    ctx.fill();
    ctx.strokeStyle = '#202326';
    ctx.lineWidth = 3;
    ctx.stroke();

    // 左側強調色條
    ctx.fillStyle = '#F47742';
    roundRect(ctx, cx + 12, cy + 12, 8, cardH - 24, 4);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F47742';
    ctx.font = '800 13px "PingFang TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText(beat.badge || '📜 劇情進展', cx + 32, cy + 27);

    if (beat.actor) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#5F625F';
      ctx.font = '700 13px "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.fillText(`觸發者：${beat.actor}`, cx + cardW - 22, cy + 27);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#202326';
    ctx.font = '900 20px "PingFang TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText(beat.title || '', cx + 32, cy + 54);

    ctx.fillStyle = '#4A4E4D';
    ctx.font = '500 14px "PingFang TC", "Microsoft JhengHei", sans-serif';
    const lines = wrapTextLines(ctx, beat.detail || '', cardW - 56);
    if (lines[0]) ctx.fillText(lines[0], cx + 32, cy + 80);
    ctx.restore();
  }

  drawVoteOverlay(ctx, W, H, now) {
    const v = this.state.currentVote;
    const remSec = Math.max(0, Math.ceil((v.endsAt - now) / 1000));

    ctx.fillStyle = 'rgba(32, 35, 38, 0.72)';
    ctx.fillRect(0, 54, W, H - 100);

    const cardW = 860;
    const cardH = 440;
    const cx = (W - cardW) / 2;
    const cy = (H - cardH) / 2;

    ctx.fillStyle = '#F6F1E7';
    roundRect(ctx, cx, cy, cardW, cardH, 20);
    ctx.fill();
    ctx.strokeStyle = '#202326';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#D95446';
    ctx.font = '800 15px "Noto Sans TC", sans-serif';
    ctx.fillText(`🗳️ 全班即時投票（剩餘 ${remSec} 秒 · 已投 ${v.votedCount} 票）`, cx + 36, cy + 44);

    ctx.fillStyle = '#202326';
    ctx.font = '900 28px "Noto Sans TC", sans-serif';
    ctx.fillText(v.title, cx + 36, cy + 84);

    ctx.fillStyle = '#4A4E4D';
    ctx.font = '500 18px "Noto Sans TC", sans-serif';
    const lines = wrapTextLines(ctx, v.prompt, cardW - 72);
    lines.forEach((line, idx) => {
      ctx.fillText(line, cx + 36, cy + 124 + idx * 28);
    });

    const totalVotes = Math.max(1, (v.counts?.A || 0) + (v.counts?.B || 0));
    v.options.forEach((opt, i) => {
      const oy = cy + 216 + i * 98;
      const count = v.counts?.[opt.id] || 0;
      const pct = Math.round((count / totalVotes) * 100);
      const barColor = opt.id === 'A' ? '#F47742' : '#438CC8';

      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, cx + 36, oy, cardW - 72, 78, 14);
      ctx.fill();
      ctx.strokeStyle = '#202326';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = barColor + '33';
      roundRect(ctx, cx + 36, oy, Math.max(18, ((cardW - 72) * pct) / 100), 78, 14);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#202326';
      ctx.font = '800 17px "Noto Sans TC", sans-serif';
      ctx.fillText(opt.label, cx + 56, oy + 45);

      ctx.textAlign = 'right';
      ctx.fillStyle = barColor;
      ctx.font = '900 22px "JetBrains Mono", monospace';
      ctx.fillText(`${count} 票 (${pct}%)`, cx + cardW - 56, oy + 46);
    });
  }

  drawActCompleteOverlay(ctx, W, H) {
    const v = this.state.currentVote;
    const winOpt = v?.options?.find((o) => o.id === v.winner);
    ctx.fillStyle = 'rgba(32, 35, 38, 0.72)';
    ctx.fillRect(0, 54, W, H - 100);

    const cardW = 820;
    const cardH = 310;
    const cx = (W - cardW) / 2;
    const cy = (H - cardH) / 2;

    ctx.fillStyle = '#F6F1E7';
    roundRect(ctx, cx, cy, cardW, cardH, 20);
    ctx.fill();
    ctx.strokeStyle = '#202326';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#82A391';
    ctx.font = '800 16px "Noto Sans TC", sans-serif';
    ctx.fillText(`第 ${this.state.act} 幕投票結果出爐！準備自動切換下一幕並分段存檔影片`, W / 2, cy + 48);

    ctx.fillStyle = '#202326';
    ctx.font = '900 28px "Noto Sans TC", sans-serif';
    ctx.fillText(winOpt ? `多數決選擇：選項 ${winOpt.id}` : '本幕完成', W / 2, cy + 94);

    ctx.font = '500 18px "Noto Sans TC", sans-serif';
    ctx.fillStyle = '#4A4E4D';
    const lines = wrapTextLines(ctx, winOpt?.effectText || '', cardW - 90);
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, W / 2, cy + 144 + idx * 30);
    });

    ctx.fillStyle = '#F47742';
    ctx.font = '800 16px "Noto Sans TC", sans-serif';
    ctx.fillText('▶ 請主持人於右側面板按「進入下一幕（自動分段匯出影片）」', W / 2, cy + 266);
  }

  drawEndingDebrief(ctx, W, H, now = Date.now()) {
    const ending = this.state.ending;
    const m = this.state.metrics || { product: 50, survival: 50, team: 50 };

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
      ctx.textAlign = 'left';
      ctx.fillStyle = '#202326';
      ctx.font = '700 15px "Noto Sans TC", sans-serif';
      ctx.fillText(d.label, 68, y);
      ctx.textAlign = 'right';
      ctx.font = '900 17px "JetBrains Mono", monospace';
      ctx.fillText(`${d.val} / 100`, 720, y);

      ctx.fillStyle = '#EFE9DD';
      roundRect(ctx, 68, y + 8, 652, 16, 8);
      ctx.fill();
      ctx.fillStyle = d.color;
      roundRect(ctx, 68, y + 8, Math.max(12, (652 * d.val) / 100), 16, 8);
      ctx.fill();
    });

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F47742';
    ctx.font = '800 17px "Noto Sans TC", sans-serif';
    ctx.fillText(ending.subtitle, 68, 372);

    ctx.fillStyle = '#202326';
    ctx.font = '500 15.5px "Noto Sans TC", sans-serif';
    const sumLines = wrapTextLines(ctx, ending.summary, 652);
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

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(822, y + 20, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = role.color;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        const roleIc = this.getIcon(role.iconUrl);
        if (roleIc) {
          ctx.drawImage(roleIc, 812, y + 10, 20, 20);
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

    // 結算畫面的即時表情與公評氣泡（頂部右側黑色區域內，不擋任何成績文字）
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
