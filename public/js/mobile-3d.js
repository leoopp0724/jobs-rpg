// True WebGL 3D Stylized Storybook World Engine (Three.js)
// Maps the 32x16 multi-room campus 1:1 into continuous 60fps 3D space with architectural props,
// mounted gallery murals, animated NPC/teammate standees, dynamic gates, and pixel-locked HUD projection.
import * as THREE from '/vendor/three/three.module.js';
import { GRID, ROLES, CHARACTERS, ACTS, FP_SCENES, UI_ICONS } from './game-data.js';

export const TILE_SIZE = 2.4;
export const WALL_HEIGHT = 3.9;

export class Jobs3DWorld {
  constructor(glCanvas) {
    this.canvas = glCanvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas: glCanvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#EFE7D8');
    this.scene.fog = new THREE.Fog('#EFE7D8', 22, 68);

    const w = Math.max(320, glCanvas.clientWidth || glCanvas.width || 760);
    const h = Math.max(200, glCanvas.clientHeight || glCanvas.height || 440);
    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.15, 110);
    this.renderer.setSize(w, h, false);

    this.texLoader = new THREE.TextureLoader();
    this.texCache = new Map();
    this.procTex = this.buildProceduralTextures();

    this.worldGroup = new THREE.Group();
    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.scene.add(this.dynamicGroup);

    // 柔和簡報繪本三點光源
    this.hemiLight = new THREE.HemisphereLight(0xfffaf0, 0xcab89c, 1.15);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(0xfff4df, 1.1);
    this.sunLight.position.set(28, 46, 22);
    this.scene.add(this.sunLight);
    this.fillLight = new THREE.DirectionalLight(0xc9dcf5, 0.42);
    this.fillLight.position.set(-22, 18, -16);
    this.scene.add(this.fillLight);

    this.builtActNum = 0;
    this.builtGateSig = '';
    this.builtSealSig = '';
    this.blockSet = new Set();
    this.sealedSet = new Set();
    this.lockedGateSet = new Set();

    // 動態追蹤物件快取（平滑插值走動 + 動畫）
    this.playerVisuals = new Map(); // uid -> { group, sprite, ring, curX, curZ, roleId }
    this.nodeVisuals = new Map();   // nodeId -> { group, mesh, sprite, ring }
    this.animatedProps = [];        // 旋轉／飄浮道具（Pirate flag, G4 Cube, iPod disc...）
    this.waypointMesh = null;
    this.pinMeshes = new Map();

    this._projVec = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
  }

  getTexture(url) {
    if (!url) return null;
    if (!this.texCache.has(url)) {
      const tex = this.texLoader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      this.texCache.set(url, tex);
    }
    return this.texCache.get(url);
  }

  buildProceduralTextures() {
    const makeCanvas = (size = 256) => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      return [c, c.getContext('2d')];
    };
    const wrapTex = (c, repX = 1, repY = 1) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repX, repY);
      return t;
    };

    // 1. 暖色車庫木地板／工作檯木紋
    const [woodC, woodCtx] = makeCanvas(256);
    woodCtx.fillStyle = '#B8926A';
    woodCtx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      woodCtx.fillStyle = y % 64 === 0 ? 'rgba(90, 56, 30, 0.14)' : 'rgba(255, 240, 215, 0.10)';
      woodCtx.fillRect(0, y, 256, 30);
      woodCtx.fillStyle = '#6E4828';
      woodCtx.fillRect(0, y + 30, 256, 2);
    }

    // 2. 簡報米白建築地磚（園區公共廣場）
    const [tileC, tileCtx] = makeCanvas(256);
    tileCtx.fillStyle = '#EAE2D2';
    tileCtx.fillRect(0, 0, 256, 256);
    tileCtx.strokeStyle = 'rgba(32, 35, 38, 0.14)';
    tileCtx.lineWidth = 3;
    tileCtx.strokeRect(2, 2, 124, 124);
    tileCtx.strokeRect(130, 2, 124, 124);
    tileCtx.strokeRect(2, 130, 124, 124);
    tileCtx.strokeRect(130, 130, 124, 124);

    // 3. 博物館亮白展廳地磚（Cube / Apple Store / Keynote）
    const [marbleC, marbleCtx] = makeCanvas(256);
    marbleCtx.fillStyle = '#ECEFF4';
    marbleCtx.fillRect(0, 0, 256, 256);
    marbleCtx.strokeStyle = 'rgba(90, 104, 124, 0.16)';
    marbleCtx.lineWidth = 2;
    marbleCtx.strokeRect(2, 2, 252, 252);

    // 4. NeXT 工業深灰石板
    const [slateC, slateCtx] = makeCanvas(256);
    slateCtx.fillStyle = '#303642';
    slateCtx.fillRect(0, 0, 256, 256);
    slateCtx.strokeStyle = 'rgba(130, 163, 145, 0.25)';
    slateCtx.lineWidth = 2;
    slateCtx.strokeRect(4, 4, 248, 248);

    // 5. 牆面繪本壓條貼圖（暖白粉牆＋木質腰帶＋深墨頂線）
    const makeWallTex = (topCol, trimCol, wainscotCol) => {
      const [wc, wctx] = makeCanvas(256);
      wctx.fillStyle = topCol;
      wctx.fillRect(0, 0, 256, 256);
      // 頂部建築簷條
      wctx.fillStyle = '#24272E';
      wctx.fillRect(0, 0, 256, 12);
      wctx.fillStyle = trimCol;
      wctx.fillRect(0, 12, 256, 10);
      // 垂直建築分格線（簡報插畫線條感）
      wctx.fillStyle = 'rgba(32, 35, 38, 0.08)';
      wctx.fillRect(0, 0, 3, 256);
      wctx.fillRect(253, 0, 3, 256);
      // 下半部護牆板
      wctx.fillStyle = wainscotCol;
      wctx.fillRect(0, 178, 256, 78);
      wctx.fillStyle = 'rgba(32, 35, 38, 0.28)';
      wctx.fillRect(0, 175, 256, 4);
      wctx.fillRect(0, 244, 256, 12);
      return wrapTex(wc, 1, 1);
    };

    // 6. 2x2 產品矩陣白板（1997 作戰室核心史料實體！）
    const [wbC, wbCtx] = makeCanvas(512);
    wbCtx.fillStyle = '#FBF9F4';
    wbCtx.fillRect(0, 0, 512, 512);
    wbCtx.strokeStyle = '#202326';
    wbCtx.lineWidth = 10;
    wbCtx.strokeRect(10, 10, 492, 492);
    wbCtx.beginPath();
    wbCtx.moveTo(256, 86);
    wbCtx.lineTo(256, 476);
    wbCtx.moveTo(36, 280);
    wbCtx.lineTo(476, 280);
    wbCtx.stroke();
    wbCtx.fillStyle = '#202326';
    wbCtx.font = 'bold 34px "Noto Sans TC", sans-serif';
    wbCtx.textAlign = 'center';
    wbCtx.fillText('1997 產品 2×2 大減法', 256, 56);
    wbCtx.fillStyle = '#F47742';
    wbCtx.font = 'bold 36px "Noto Sans TC", sans-serif';
    wbCtx.fillText('消費級 桌機 (iMac)', 146, 195);
    wbCtx.fillStyle = '#438CC8';
    wbCtx.fillText('專業級 桌機 (PowerMac)', 366, 195);
    wbCtx.fillStyle = '#2E7D5B';
    wbCtx.fillText('消費級 可攜 (iBook)', 146, 390);
    wbCtx.fillStyle = '#7E57C2';
    wbCtx.fillText('專業級 可攜 (PowerBook)', 366, 390);

    // 7. Mac 團隊海盜旗幟
    const [pirC, pirCtx] = makeCanvas(256);
    pirCtx.fillStyle = '#1D2129';
    pirCtx.fillRect(0, 0, 256, 256);
    pirCtx.fillStyle = '#FFFFFF';
    pirCtx.beginPath();
    pirCtx.arc(128, 105, 42, 0, Math.PI * 2);
    pirCtx.fill();
    // Rainbow Apple patch eye
    pirCtx.fillStyle = '#F47742';
    pirCtx.beginPath();
    pirCtx.arc(110, 98, 10, 0, Math.PI * 2);
    pirCtx.fill();
    pirCtx.fillStyle = '#1D2129';
    pirCtx.beginPath();
    pirCtx.arc(146, 98, 9, 0, Math.PI * 2);
    pirCtx.fill();
    pirCtx.strokeStyle = '#FFFFFF';
    pirCtx.lineWidth = 14;
    pirCtx.beginPath();
    pirCtx.moveTo(64, 158);
    pirCtx.lineTo(192, 210);
    pirCtx.moveTo(192, 158);
    pirCtx.lineTo(64, 210);
    pirCtx.stroke();

    // 8. 封鎖鋼鐵鐵捲門條紋
    const [shutC, shutCtx] = makeCanvas(256);
    shutCtx.fillStyle = '#242730';
    shutCtx.fillRect(0, 0, 256, 256);
    shutCtx.fillStyle = '#8F312A';
    for (let x = -256; x < 512; x += 48) {
      shutCtx.beginPath();
      shutCtx.moveTo(x, 0);
      shutCtx.lineTo(x + 24, 0);
      shutCtx.lineTo(x - 104, 256);
      shutCtx.lineTo(x - 128, 256);
      shutCtx.closePath();
      shutCtx.fill();
    }

    // 9. 紅色科技封鎖門欄柵
    const [gateC, gateCtx] = makeCanvas(256);
    gateCtx.clearRect(0, 0, 256, 256);
    gateCtx.fillStyle = 'rgba(217, 84, 70, 0.24)';
    gateCtx.fillRect(0, 0, 256, 256);
    gateCtx.fillStyle = 'rgba(217, 84, 70, 0.88)';
    for (let x = 18; x < 256; x += 44) {
      gateCtx.fillRect(x, 0, 14, 256);
    }
    gateCtx.fillRect(0, 12, 256, 16);
    gateCtx.fillRect(0, 122, 256, 12);
    gateCtx.fillRect(0, 228, 256, 16);

    return {
      wood: wrapTex(woodC, 1, 1),
      tile: wrapTex(tileC, 1, 1),
      marble: wrapTex(marbleC, 1, 1),
      slate: wrapTex(slateC, 1, 1),
      wallWarm: makeWallTex('#F3EDE1', '#E5B75D', '#9B754E'),
      wallCool: makeWallTex('#E7EEF7', '#438CC8', '#4B678C'),
      wallDark: makeWallTex('#2C333F', '#82A391', '#1E232B'),
      wallHall: makeWallTex('#F5EFE5', '#F47742', '#7D6048'),
      whiteboard: wrapTex(wbC, 1, 1),
      pirateFlag: wrapTex(pirC, 1, 1),
      shutter: wrapTex(shutC, 1, 1),
      gateHolo: wrapTex(gateC, 1, 1),
    };
  }

  makeSignTexture(text, bgColor = '#202326', fgColor = '#F4C84C') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = fgColor;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = fgColor;
    ctx.font = '800 40px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text || '').slice(0, 18), 256, 66);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  getRoomThemeSpec(roomId = '') {
    const id = String(roomId || '');
    if (id.includes('garage')) return { floor: 'wood', wall: 'wallWarm', roof: true, accent: '#C48E54' };
    if (id.includes('mac')) return { floor: 'tile', wall: 'wallCool', roof: true, accent: '#438CC8' };
    if (id.includes('lisa') || id.includes('pixar')) return { floor: 'wood', wall: 'wallHall', roof: true, accent: '#D67C49' };
    if (id.includes('next') || id.includes('stage')) return { floor: 'slate', wall: 'wallDark', roof: false, accent: '#82A391' };
    if (id.includes('cube') || id.includes('retail') || id.includes('ipod')) return { floor: 'marble', wall: 'wallCool', roof: false, accent: '#5D8AA8' };
    return { floor: 'tile', wall: 'wallHall', roof: true, accent: '#C8A464' };
  }

  findRoomForCell(actDef, c, r) {
    for (const rm of actDef?.rooms || []) {
      const [c1, r1, c2, r2] = rm.rect;
      if (c >= c1 && c <= c2 && r >= r1 && r <= r2) return rm;
    }
    return null;
  }

  clearGroup(group) {
    while (group.children.length > 0) {
      const obj = group.children[0];
      group.remove(obj);
      obj.traverse?.((ch) => {
        if (ch.geometry && !ch.geometry._shared) ch.geometry.dispose();
        if (ch.material && !ch.material._shared) {
          if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose());
          else ch.material.dispose();
        }
      });
    }
  }

  rebuildWorld(actNum, unlockedGates = [], sealedZones = []) {
    const actDef = ACTS[actNum];
    if (!actDef) return;

    this.builtActNum = actNum;
    this.builtGateSig = [...unlockedGates].sort().join(',');
    this.builtSealSig = [...sealedZones].sort().join(',');

    this.clearGroup(this.worldGroup);
    this.clearGroup(this.dynamicGroup);
    this.playerVisuals.clear();
    this.nodeVisuals.clear();
    this.pinMeshes.clear();
    this.animatedProps = [];
    if (this.waypointMesh) this.waypointMesh = null;

    // 依幕數切換時代天光色溫
    const skyColors = { 1: '#EFE7D8', 2: '#DCE3EE', 3: '#E7ECF4' };
    const skyCol = new THREE.Color(skyColors[actNum] || '#EFE7D8');
    this.scene.background = skyCol;
    this.scene.fog.color.copy(skyCol);

    const baseSet = new Set(actDef.walkableDef?.base || []);
    const unlockedSet = new Set(unlockedGates);
    const sealedRoomSet = new Set(sealedZones);
    this.sealedSet = new Set();
    this.lockedGateSet = new Set();

    const allSpaceSet = new Set(baseSet);
    for (const [gid, cells] of Object.entries(actDef.walkableDef?.gates || {})) {
      for (const cell of cells) {
        allSpaceSet.add(cell);
        if (!unlockedSet.has(gid)) this.lockedGateSet.add(cell);
      }
    }

    for (const rm of actDef.rooms || []) {
      if (sealedRoomSet.has(rm.id)) {
        const [c1, r1, c2, r2] = rm.rect;
        for (let c = c1; c <= c2; c++) {
          for (let r = r1; r <= r2; r++) {
            this.sealedSet.add(`${c},${r}`);
          }
        }
      }
    }

    this.blockSet = new Set([...this.lockedGateSet, ...this.sealedSet]);

    // 外圍園區大地草坪／庭園底面（保證無視覺懸空黑洞）
    const groundGeo = new THREE.PlaneGeometry(GRID.COLS * TILE_SIZE + 80, GRID.ROWS * TILE_SIZE + 80);
    const groundMat = new THREE.MeshLambertMaterial({ color: actNum === 2 ? '#C5CFCE' : '#C9D3BF' });
    const outerGround = new THREE.Mesh(groundGeo, groundMat);
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.set((GRID.COLS * TILE_SIZE) / 2, -0.05, (GRID.ROWS * TILE_SIZE) / 2);
    this.worldGroup.add(outerGround);

    // 1. 建立地磚群組（依地板材質分 InstancedMesh，效能極佳）
    const bucketsFloor = { wood: [], tile: [], marble: [], slate: [] };
    for (const key of allSpaceSet) {
      const [c, r] = key.split(',').map(Number);
      const rm = this.findRoomForCell(actDef, c, r);
      const spec = this.getRoomThemeSpec(rm?.id);
      bucketsFloor[spec.floor].push([c, r]);
    }

    const tileGeo = new THREE.BoxGeometry(TILE_SIZE, 0.16, TILE_SIZE);
    const dummy = new THREE.Object3D();
    for (const [k, coords] of Object.entries(bucketsFloor)) {
      if (!coords.length) continue;
      const mat = new THREE.MeshLambertMaterial({ map: this.procTex[k] });
      const inst = new THREE.InstancedMesh(tileGeo, mat, coords.length);
      coords.forEach(([c, r], idx) => {
        dummy.position.set((c + 0.5) * TILE_SIZE, -0.08, (r + 0.5) * TILE_SIZE);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.worldGroup.add(inst);
    }

    // 2. 建立周邊連續實體 3D 牆面（對每個可行走格子的四個鄰邊檢查）
    const wallBuckets = { wallWarm: [], wallCool: [], wallDark: [], wallHall: [], shutter: [] };
    const gateInstances = [];

    const addWallPanel = (bucketKey, cx, cz, rotY, sealedOverride = false) => {
      const target = sealedOverride ? 'shutter' : bucketKey;
      wallBuckets[target].push({ x: cx, z: cz, ry: rotY });
    };

    for (const key of allSpaceSet) {
      const [c, r] = key.split(',').map(Number);
      const rm = this.findRoomForCell(actDef, c, r);
      const spec = this.getRoomThemeSpec(rm?.id);
      const cx = (c + 0.5) * TILE_SIZE;
      const cz = (r + 0.5) * TILE_SIZE;
      const isThisGate = this.lockedGateSet.has(key);
      const isThisSealed = this.sealedSet.has(key);

      // 若是未解鎖大門格，豎立半透明紅色光柵入口門（面對開放室側）
      if (isThisGate) {
        const hasEast = allSpaceSet.has(`${c + 1},${r}`) && !this.lockedGateSet.has(`${c + 1},${r}`);
        const hasWest = allSpaceSet.has(`${c - 1},${r}`) && !this.lockedGateSet.has(`${c - 1},${r}`);
        const rotY = (hasEast || hasWest) ? Math.PI / 2 : 0;
        gateInstances.push({ x: cx, z: cz, ry: rotY });
      }

      // 檢查四面外牆（非 allSpaceSet 則蓋實體牆）
      const dirs = [
        { dc: 0, dr: -1, dx: 0, dz: -TILE_SIZE / 2, ry: 0 },
        { dc: 0, dr: 1, dx: 0, dz: TILE_SIZE / 2, ry: Math.PI },
        { dc: 1, dr: 0, dx: TILE_SIZE / 2, dz: 0, ry: -Math.PI / 2 },
        { dc: -1, dr: 0, dx: -TILE_SIZE / 2, dz: 0, ry: Math.PI / 2 },
      ];
      for (const d of dirs) {
        const nKey = `${c + d.dc},${r + d.dr}`;
        if (!allSpaceSet.has(nKey)) {
          addWallPanel(spec.wall, cx + d.dx, cz + d.dz, d.ry, isThisSealed);
        } else if (isThisSealed && !this.sealedSet.has(nKey)) {
          // 封鎖區與一般走廊交界處放上降下的鋼鐵封鎖捲門
          addWallPanel('shutter', cx + d.dx * 0.94, cz + d.dz * 0.94, d.ry, true);
        }
      }
    }

    const wallPanelGeo = new THREE.BoxGeometry(TILE_SIZE + 0.04, WALL_HEIGHT, 0.24);
    for (const [k, items] of Object.entries(wallBuckets)) {
      if (!items.length) continue;
      const mat = new THREE.MeshLambertMaterial({ map: this.procTex[k] });
      const inst = new THREE.InstancedMesh(wallPanelGeo, mat, items.length);
      items.forEach((it, idx) => {
        dummy.position.set(it.x, WALL_HEIGHT / 2, it.z);
        dummy.rotation.set(0, it.ry, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.worldGroup.add(inst);
    }

    if (gateInstances.length) {
      const gateGeo = new THREE.PlaneGeometry(TILE_SIZE, WALL_HEIGHT * 0.9);
      const gateMat = new THREE.MeshBasicMaterial({
        map: this.procTex.gateHolo,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const gateInst = new THREE.InstancedMesh(gateGeo, gateMat, gateInstances.length);
      gateInstances.forEach((g, idx) => {
        dummy.position.set(g.x, WALL_HEIGHT * 0.46, g.z);
        dummy.rotation.set(0, g.ry, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        gateInst.setMatrixAt(idx, dummy.matrix);
      });
      gateInst.instanceMatrix.needsUpdate = true;
      this.worldGroup.add(gateInst);
    }

    // 3. 每個房間專屬 3D 建築屋樑、懸掛房間招牌與歷史巨幅畫廊看板
    for (const rm of actDef.rooms || []) {
      this.buildRoomDecorAndGallery(actNum, rm, sealedRoomSet.has(rm.id), allSpaceSet);
    }
  }

  buildRoomDecorAndGallery(actNum, rm, isSealed, allSpaceSet = new Set()) {
    const [c1, r1, c2, r2] = rm.rect;
    const midX = ((c1 + c2 + 1) / 2) * TILE_SIZE;
    const midZ = ((r1 + r2 + 1) / 2) * TILE_SIZE;
    const spanW = (c2 - c1 + 1) * TILE_SIZE;
    const spanD = (r2 - r1 + 1) * TILE_SIZE;
    const spec = this.getRoomThemeSpec(rm.id);

    // 3a. 房間頂部開放式天窗橫樑（保持室內外通透感與空間高度）
    if (spec.roof) {
      const beamMat = new THREE.MeshLambertMaterial({ color: spec.accent });
      const beamCount = Math.min(4, Math.max(2, Math.floor((r2 - r1 + 1) / 3)));
      for (let i = 0; i < beamCount; i++) {
        const t = (i + 0.5) / beamCount;
        const bz = (r1 + t * (r2 - r1 + 1)) * TILE_SIZE;
        const beam = new THREE.Mesh(new THREE.BoxGeometry(spanW - 0.3, 0.16, 0.22), beamMat);
        beam.position.set(midX, WALL_HEIGHT - 0.1, bz);
        this.worldGroup.add(beam);
      }
    }

    // 3b. 房間入口／頂部 3D 區域懸掛牌坊標示
    const signTex = this.makeSignTexture(
      isSealed ? `🔒 ${rm.label}` : rm.label,
      isSealed ? '#59201C' : '#202326',
      isSealed ? '#FFB4AB' : '#F4C84C'
    );
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.92), signMat);
    signMesh.position.set(midX, WALL_HEIGHT - 0.52, (r1 + 0.5) * TILE_SIZE);
    this.worldGroup.add(signMesh);

    // 3c. 把 nanobanana3 繪製的歷史實景圖掛在實體牆面上（僅掛在實牆背側，絕不遮擋走廊或通道）
    const mountMural = (imgUrl, x, y, z, ry, mw = 4.6, mh = 2.6) => {
      if (!imgUrl) return;
      const tex = this.getTexture(imgUrl);
      const grp = new THREE.Group();
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(mw + 0.24, mh + 0.24, 0.08),
        new THREE.MeshLambertMaterial({ color: '#2B241D' })
      );
      const art = new THREE.Mesh(
        new THREE.PlaneGeometry(mw, mh),
        new THREE.MeshBasicMaterial({ map: tex || this.procTex.tile })
      );
      art.position.z = 0.05;
      grp.add(frame, art);
      grp.position.set(x, y, z);
      grp.rotation.y = ry;
      this.worldGroup.add(grp);
    };

    const isSpanSolid = (cells) => cells.every(([tc, tr]) => !allSpaceSet.has(`${tc},${tr}`));
    const midC = Math.floor((c1 + c2) / 2);
    const midR = Math.floor((r1 + r2) / 2);
    const views = rm.fpViews || {};
    // 北牆畫作 (face +Z)
    if (isSpanSolid([[c1 + 1, r1 - 1], [midC, r1 - 1]])) {
      const mx = (c1 + 2.0) * TILE_SIZE;
      mountMural(views.north || rm.fpScene, Math.min(midX, mx), 2.05, r1 * TILE_SIZE + 0.2, 0, Math.min(4.6, spanW * 0.52), 2.5);
    }
    // 南牆畫作 (face -Z)
    if (isSpanSolid([[c1 + 1, r2 + 1], [midC, r2 + 1]])) {
      const mx = (c1 + 2.0) * TILE_SIZE;
      mountMural(views.south || rm.fpScene, Math.min(midX, mx), 2.05, (r2 + 1) * TILE_SIZE - 0.2, Math.PI, Math.min(4.6, spanW * 0.52), 2.45);
    }
    // 西牆畫作 (face +X)
    if (isSpanSolid([[c1 - 1, midR - 1], [c1 - 1, midR], [c1 - 1, midR + 1]])) {
      mountMural(views.west || rm.fpScene, c1 * TILE_SIZE + 0.2, 2.05, midZ, Math.PI / 2, Math.min(5.0, spanD * 0.44), 2.45);
    }
    // 東牆畫作 (face -X，例如董事會／談判／2007 Keynote 主牆面)
    if (isSpanSolid([[c2 + 1, midR - 1], [c2 + 1, midR], [c2 + 1, midR + 1]])) {
      mountMural(views.east || rm.fpScene, (c2 + 1) * TILE_SIZE - 0.2, 2.05, midZ, -Math.PI / 2, Math.min(5.0, spanD * 0.44), 2.45);
    }

    // 3d. 各歷史空間專屬 3D 立體造景物件（低多邊形簡報繪本美學）
    const rid = String(rm.id || '');
    if (rid.includes('garage')) {
      // Apple II 車庫原木工作檯＋發光綠螢幕主機雕塑
      const desk = new THREE.Group();
      const woodMat = new THREE.MeshLambertMaterial({ map: this.procTex.wood });
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 1.15), woodMat);
      top.position.y = 0.88;
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.28, 0.72), new THREE.MeshLambertMaterial({ color: '#E8DFCC' }));
      body.position.set(0, 1.1, 0);
      const crt = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.54, 0.56), new THREE.MeshLambertMaterial({ color: '#DDD3BE' }));
      crt.position.set(0, 1.5, -0.05);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.36), new THREE.MeshBasicMaterial({ color: '#45D97E' }));
      screen.position.set(0, 1.51, 0.24);
      desk.add(top, body, crt, screen);
      desk.position.set((c1 + 1.2) * TILE_SIZE, 0, (r1 + 1.3) * TILE_SIZE);
      this.worldGroup.add(desk);
    }

    if (rid.includes('hq') || rid.includes('crisis')) {
      // 1997 2×2 大減法實體立式白板
      const easel = new THREE.Group();
      const legMat = new THREE.MeshLambertMaterial({ color: '#4E5560' });
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.9, 0.1), new THREE.MeshLambertMaterial({ color: '#2B3038' }));
      board.position.y = 1.65;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 1.72), new THREE.MeshBasicMaterial({ map: this.procTex.whiteboard }));
      face.position.set(0, 1.65, 0.06);
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), legMat);
      postL.position.set(-0.95, 1.1, 0);
      const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), legMat);
      postR.position.set(0.95, 1.1, 0);
      easel.add(board, face, postL, postR);
      easel.position.set(midX - 1.8, 0, (r1 + 1.35) * TILE_SIZE);
      this.worldGroup.add(easel);
    }

    if (rid.includes('mac')) {
      // Macintosh 團隊屋頂海盜旗旗桿（微幅飄揚動畫）
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.4, 10), new THREE.MeshLambertMaterial({ color: '#D0D6DE' }));
      pole.position.set((c2 - 0.5) * TILE_SIZE, 1.7, (r1 + 1.2) * TILE_SIZE);
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 1.05),
        new THREE.MeshBasicMaterial({ map: this.procTex.pirateFlag, side: THREE.DoubleSide })
      );
      flag.position.set((c2 - 0.5) * TILE_SIZE - 0.8, 2.85, (r1 + 1.2) * TILE_SIZE);
      this.worldGroup.add(pole, flag);
      this.animatedProps.push({ kind: 'flag', mesh: flag, baseRot: 0 });
    }

    if (rid.includes('boardroom') || rid.includes('negotiation')) {
      // 董事會／世紀談判紅木長會議桌
      const tableMat = new THREE.MeshLambertMaterial({ color: '#5A3A24' });
      const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 5.2), tableMat);
      tableTop.position.set(midX, 0.92, midZ);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.88, 3.6), new THREE.MeshLambertMaterial({ color: '#3B2516' }));
      base.position.set(midX, 0.44, midZ);
      this.worldGroup.add(tableTop, base);
    }

    if (rid.includes('next')) {
      // NeXTcube 消光黑方塊伺服器機柱
      for (const offsetZ of [-2.4, 2.4]) {
        const monolith = new THREE.Mesh(
          new THREE.BoxGeometry(1.05, 1.65, 1.05),
          new THREE.MeshLambertMaterial({ color: '#1A1D24' })
        );
        monolith.position.set((c1 + 0.9) * TILE_SIZE, 0.82, midZ + offsetZ);
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.12), new THREE.MeshBasicMaterial({ color: '#57E39C' }));
        led.position.set((c1 + 0.9) * TILE_SIZE + 0.52, 0.95, midZ + offsetZ);
        this.worldGroup.add(monolith, led);
      }
    }

    if (rid.includes('cube')) {
      // 懸浮透明 G4 Cube 展示玻璃櫃
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 1.2), new THREE.MeshLambertMaterial({ color: '#FFFFFF' }));
      plinth.position.set((c1 + 1.1) * TILE_SIZE, 0.45, (r1 + 1.4) * TILE_SIZE);
      const vitrine = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 1.15, 1.15),
        new THREE.MeshBasicMaterial({ color: '#BFE4FF', transparent: true, opacity: 0.25 })
      );
      vitrine.position.set((c1 + 1.1) * TILE_SIZE, 1.48, (r1 + 1.4) * TILE_SIZE);
      const core = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.58, 0.58),
        new THREE.MeshLambertMaterial({ color: '#DCE7F2', emissive: '#223344' })
      );
      core.position.copy(vitrine.position);
      this.worldGroup.add(plinth, vitrine, core);
      this.animatedProps.push({ kind: 'spin', mesh: core, baseY: core.position.y });
    }

    if (rid.includes('ipod') || rid.includes('music')) {
      // iPod 巨型白色經典轉盤拱門雕塑
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(1.25, 0.24, 12, 28),
        new THREE.MeshLambertMaterial({ color: '#FFFFFF' })
      );
      arch.position.set((c1 + 1.2) * TILE_SIZE, 1.9, (r1 + 1.4) * TILE_SIZE);
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 0.08, 24),
        new THREE.MeshBasicMaterial({ color: '#F4C84C' })
      );
      disc.rotation.x = Math.PI / 2;
      disc.position.copy(arch.position);
      this.worldGroup.add(arch, disc);
      this.animatedProps.push({ kind: 'spin', mesh: disc, baseY: disc.position.y });
    }

    if (rid.includes('retail')) {
      // Apple Store 第五大道全透明玻璃正方體門面
      const glassCube = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 2.8, 2.8),
        new THREE.MeshBasicMaterial({ color: '#D8EEFF', transparent: true, opacity: 0.24 })
      );
      glassCube.position.set(midX, 1.45, midZ - 1.2);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(2.82, 2.82, 2.82)),
        new THREE.LineBasicMaterial({ color: '#FFFFFF' })
      );
      edges.position.copy(glassCube.position);
      this.worldGroup.add(glassCube, edges);
    }

    if (rid.includes('stage')) {
      // 2007 Keynote 發表會聚光燈圓台＋雙道光束
      const podium = new THREE.Mesh(
        new THREE.CylinderGeometry(2.2, 2.5, 0.35, 28),
        new THREE.MeshLambertMaterial({ color: '#1B1E26' })
      );
      podium.position.set(midX, 0.17, midZ);
      const beamMat = new THREE.MeshBasicMaterial({
        color: '#FFF4C8',
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 5.2, 24, 1, true), beamMat);
      cone.position.set(midX, 2.75, midZ);
      this.worldGroup.add(podium, cone);
    }
  }

  // 在 32×16 網格上檢查玩家到目標點是否被實體牆面阻擋（防止隔牆顯示互動標籤）
  isOccludedOnGrid(visC, visR, targetC, targetR) {
    const dc = targetC - visC;
    const dr = targetR - visR;
    const dist = Math.hypot(dc, dr);
    const steps = Math.ceil(dist * 2.5);
    const actDef = ACTS[this.builtActNum];
    if (!actDef) return false;

    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const mc = Math.floor(visC + dc * t);
      const mr = Math.floor(visR + dr * t);
      if (mc === Math.floor(targetC) && mr === Math.floor(targetR)) break;
      const key = `${mc},${mr}`;
      if (this.blockSet.has(key)) return true;
      const inBase = actDef.walkableDef?.base?.has(key);
      let inGates = false;
      if (!inBase) {
        for (const cells of Object.values(actDef.walkableDef?.gates || {})) {
          if (cells.has(key)) {
            inGates = true;
            break;
          }
        }
      }
      if (!inBase && !inGates) return true;
    }
    return false;
  }

  syncDynamicEntities(state, me, actDef, waypoint, now) {
    // A. 更新／建立場上互動物件與 NPC
    const seenNodes = new Set();
    for (const node of actDef?.nodes || []) {
      if (node.missionType === 'side' && node.role !== me.role && !me.isDev) continue;
      const solved = (state.solvedNodes || []).includes(node.id);
      if (node.type === 'pickup' && solved) continue;

      seenNodes.add(node.id);
      let vis = this.nodeVisuals.get(node.id);
      if (!vis) {
        const grp = new THREE.Group();
        grp.position.set((node.c + 0.5) * TILE_SIZE, 0, (node.r + 0.5) * TILE_SIZE);

        const isNpc = node.type === 'npc' && node.speakerId && CHARACTERS[node.speakerId];
        const glowColor = isNpc
          ? CHARACTERS[node.speakerId].color || '#F47742'
          : node.type === 'charge_circle'
          ? '#438CC8'
          : node.missionType === 'side'
          ? '#9C6ADE'
          : '#F4C84C';

        const ringRadius = node.type === 'charge_circle' ? ((node.radius || 1) + 0.4) * TILE_SIZE * 0.55 : 0.78;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(ringRadius * 0.76, ringRadius, 28),
          new THREE.MeshBasicMaterial({ color: glowColor, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;
        grp.add(ring);

        let mesh = null;
        if (!isNpc) {
          mesh = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.42, 0),
            new THREE.MeshLambertMaterial({ color: glowColor, emissive: glowColor, emissiveIntensity: 0.25 })
          );
          mesh.position.y = 0.85;
          grp.add(mesh);
        }

        const spMat = new THREE.SpriteMaterial({
          map: this.getTexture(
            isNpc
              ? (CHARACTERS[node.speakerId].portraitUrl || CHARACTERS[node.speakerId].chibiUrl)
              : (node.iconUrl || UI_ICONS.interact)
          ),
          transparent: true,
        });
        const sprite = new THREE.Sprite(spMat);
        if (isNpc) {
          sprite.scale.set(1.95, 1.95, 1);
          sprite.position.y = 1.15;
        } else {
          sprite.scale.set(1.05, 1.05, 1);
          sprite.position.y = 1.72;
        }
        grp.add(sprite);

        this.dynamicGroup.add(grp);
        vis = { grp, ring, mesh, sprite, isNpc, node };
        this.nodeVisuals.set(node.id, vis);
      }

      // 動畫效果（NPC 四幀交替、寶箱水晶自轉上下浮動、完成後變綠減暗）
      if (vis.isNpc) {
        const ch = CHARACTERS[node.speakerId];
        const frames = ch?.spriteFrames;
        if (Array.isArray(frames) && frames.length) {
          const tex = this.getTexture(frames[Math.floor(now / 380) % frames.length]);
          if (tex && vis.sprite.material.map !== tex) {
            vis.sprite.material.map = tex;
            vis.sprite.material.needsUpdate = true;
          }
        }
      } else {
        if (vis.mesh) {
          vis.mesh.rotation.y = now * 0.0018;
          vis.mesh.position.y = 0.78 + Math.sin(now * 0.003 + node.c) * 0.14;
        }
        vis.sprite.position.y = 1.65 + Math.sin(now * 0.003 + node.c) * 0.14;
        vis.sprite.material.opacity = solved ? 0.45 : 1.0;
        vis.ring.material.opacity = solved ? 0.3 : 0.8;
      }
    }

    for (const [id, vis] of this.nodeVisuals) {
      if (!seenNodes.has(id)) {
        this.dynamicGroup.remove(vis.grp);
        this.nodeVisuals.delete(id);
      }
    }

    // B. 更新／平滑插值全部場上同班同學／模擬隊友的 3D 位置
    const seenPlayers = new Set();
    for (const p of state.players || []) {
      if (p.uid === me.uid) continue;
      seenPlayers.add(p.uid);
      const roleInfo = ROLES[p.role] || ROLES.hardware;
      let pv = this.playerVisuals.get(p.uid);
      if (!pv) {
        const grp = new THREE.Group();
        const wx = (p.c + 0.5) * TILE_SIZE;
        const wz = (p.r + 0.5) * TILE_SIZE;
        grp.position.set(wx, 0, wz);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 0.68, 22),
          new THREE.MeshBasicMaterial({ color: roleInfo.color || '#438CC8', side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;

        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: this.getTexture(roleInfo.chibiUrl), transparent: true })
        );
        sp.scale.set(1.65, 1.65, 1);
        sp.position.y = 0.96;

        grp.add(ring, sp);
        this.dynamicGroup.add(grp);
        pv = { grp, ring, sp, curX: wx, curZ: wz, roleId: p.role };
        this.playerVisuals.set(p.uid, pv);
      }

      if (pv.roleId !== p.role) {
        pv.roleId = p.role;
        pv.sp.material.map = this.getTexture(roleInfo.chibiUrl);
        pv.ring.material.color.set(roleInfo.color || '#438CC8');
      }

      const targetX = (p.c + 0.5) * TILE_SIZE;
      const targetZ = (p.r + 0.5) * TILE_SIZE;
      pv.curX += (targetX - pv.curX) * 0.2;
      pv.curZ += (targetZ - pv.curZ) * 0.2;
      pv.grp.position.set(pv.curX, 0, pv.curZ);
      pv.sp.material.opacity = p.status === 'sleeping' ? 0.52 : 1.0;
    }

    for (const [uid, pv] of this.playerVisuals) {
      if (!seenPlayers.has(uid)) {
        this.dynamicGroup.remove(pv.grp);
        this.playerVisuals.delete(uid);
      }
    }

    // C. 3D 追蹤目標與集結訊號直衝天際光柱
    if (waypoint) {
      if (!this.waypointMesh) {
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.48, 16, 16, 1, true),
          new THREE.MeshBasicMaterial({
            color: '#438CC8',
            transparent: true,
            opacity: 0.34,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        this.dynamicGroup.add(beam);
        this.waypointMesh = beam;
      }
      this.waypointMesh.position.set((waypoint.c + 0.5) * TILE_SIZE, 8, (waypoint.r + 0.5) * TILE_SIZE);
      this.waypointMesh.material.opacity = 0.24 + 0.14 * Math.sin(now * 0.005);
    } else if (this.waypointMesh) {
      this.dynamicGroup.remove(this.waypointMesh);
      this.waypointMesh = null;
    }

    const activePinIds = new Set();
    for (const pin of state.locationPins || []) {
      if (pin.act !== state.act || now - pin.at > 65_000) continue;
      activePinIds.add(pin.id);
      let pm = this.pinMeshes.get(pin.id);
      if (!pm) {
        pm = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.42, 13, 14, 1, true),
          new THREE.MeshBasicMaterial({
            color: '#D95446',
            transparent: true,
            opacity: 0.28,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        this.dynamicGroup.add(pm);
        this.pinMeshes.set(pin.id, pm);
      }
      pm.position.set((pin.c + 0.5) * TILE_SIZE, 6.5, (pin.r + 0.5) * TILE_SIZE);
    }
    for (const [id, pm] of this.pinMeshes) {
      if (!activePinIds.has(id)) {
        this.dynamicGroup.remove(pm);
        this.pinMeshes.delete(id);
      }
    }

    // D. 場館旋轉雕塑／飄揚海盜旗動畫
    for (const prop of this.animatedProps) {
      if (prop.kind === 'spin') {
        prop.mesh.rotation.y = now * 0.0011;
        prop.mesh.position.y = prop.baseY + Math.sin(now * 0.0022) * 0.08;
      } else if (prop.kind === 'flag') {
        prop.mesh.rotation.y = Math.sin(now * 0.0035) * 0.24;
      }
    }
  }

  projectToOverlay(wx, wy, wz, visC, visR, yaw, W, H) {
    const dx = wx - visC * TILE_SIZE;
    const dz = wz - visR * TILE_SIZE;
    const forwardDot = dx * Math.cos(yaw) + dz * Math.sin(yaw);
    if (forwardDot <= 0.45) return null;

    this._projVec.set(wx, wy, wz);
    this._projVec.project(this.camera);
    const sx = (this._projVec.x * 0.5 + 0.5) * W;
    const sy = (-this._projVec.y * 0.5 + 0.5) * H;
    if (sx < -100 || sx > W + 100 || sy < -80 || sy > H + 80) return null;
    return { sx, sy, depth: forwardDot / TILE_SIZE };
  }

  renderAndCollectProjections({ state, me, actDef, visC, visR, yaw, pitch, bobOffset, waypoint, hudWidth, hudHeight }) {
    const now = Date.now();
    const actNum = state.act || 1;
    const gateSig = [...(state.unlockedGates || [])].sort().join(',');
    const sealSig = [...(state.sealedZones || [])].sort().join(',');

    if (actNum !== this.builtActNum || gateSig !== this.builtGateSig || sealSig !== this.builtSealSig) {
      this.rebuildWorld(actNum, state.unlockedGates || [], state.sealedZones || []);
    }

    // 同步解析度（手機直橫屏自適應）
    const rw = Math.max(320, hudWidth || this.canvas.width || 760);
    const rh = Math.max(200, hudHeight || this.canvas.height || 440);
    if (this.camera.aspect !== rw / rh) {
      this.camera.aspect = rw / rh;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(rw, rh, false);
    }

    // 更新 3D 攝影機位置與朝向（零跳圖、真實 360° 連續視角！）
    const camX = visC * TILE_SIZE;
    const camZ = visR * TILE_SIZE;
    const camY = 1.62 + bobOffset;
    this.camera.position.set(camX, camY, camZ);
    const lookDist = 10;
    this._lookTarget.set(
      camX + Math.cos(yaw) * lookDist,
      camY + Math.sin(pitch) * lookDist,
      camZ + Math.sin(yaw) * lookDist
    );
    this.camera.lookAt(this._lookTarget);
    this.camera.updateMatrixWorld();

    this.syncDynamicEntities(state, me, actDef, waypoint, now);
    this.renderer.render(this.scene, this.camera);

    // 把 3D 世界裡的所有物件標籤精準投影回 2D HUD 座標，供浮動名稱牌與準星鎖定使用
    const projectedEntities = [];
    for (const [nodeId, vis] of this.nodeVisuals) {
      const n = vis.node;
      const ec = n.c + 0.5;
      const er = n.r + 0.5;
      const dist = Math.hypot(ec - visC, er - visR);
      if (dist > 16) continue;
      if (this.isOccludedOnGrid(visC, visR, ec, er)) continue;

      const labelY = vis.isNpc ? 2.28 : 2.38;
      const pt = this.projectToOverlay(ec * TILE_SIZE, labelY, er * TILE_SIZE, visC, visR, yaw, rw, rh);
      if (!pt) continue;

      const ch = n.speakerId ? CHARACTERS[n.speakerId] : null;
      const glowColor = vis.isNpc
        ? ch?.color || '#F47742'
        : (state.solvedNodes || []).includes(n.id)
        ? '#82A391'
        : n.missionType === 'side'
        ? '#9C6ADE'
        : '#F4C84C';

      projectedEntities.push({
        kind: 'node',
        id: nodeId,
        node: n,
        dist,
        sx: pt.sx,
        sy: pt.sy,
        scale: Math.min(1.15, Math.max(0.42, 2.4 / (dist + 0.7))),
        color: glowColor,
        label: vis.isNpc ? `💬 ${ch?.name || n.title}` : n.title,
      });
    }

    for (const p of state.players || []) {
      if (p.uid === me.uid) continue;
      const pv = this.playerVisuals.get(p.uid);
      if (!pv) continue;
      const ec = pv.curX / TILE_SIZE;
      const er = pv.curZ / TILE_SIZE;
      const dist = Math.hypot(ec - visC, er - visR);
      if (dist > 16) continue;
      if (this.isOccludedOnGrid(visC, visR, ec, er)) continue;

      const pt = this.projectToOverlay(pv.curX, 2.02, pv.curZ, visC, visR, yaw, rw, rh);
      if (!pt) continue;

      const role = ROLES[p.role] || ROLES.hardware;
      projectedEntities.push({
        kind: 'player',
        id: p.uid,
        player: p,
        dist,
        sx: pt.sx,
        sy: pt.sy,
        scale: Math.min(1.1, Math.max(0.42, 2.2 / (dist + 0.7))),
        color: role.color || '#438CC8',
        label: p.status === 'sleeping' ? `${p.nickname} (Zzz)` : p.nickname,
      });
    }

    if (waypoint) {
      const ec = waypoint.c + 0.5;
      const er = waypoint.r + 0.5;
      const dist = Math.hypot(ec - visC, er - visR);
      const dupNode = projectedEntities.some(
        (e) => e.kind === 'node' && Math.hypot((e.node.c + 0.5) - ec, (e.node.r + 0.5) - er) < 0.8
      );
      if (!dupNode) {
        const pt = this.projectToOverlay(ec * TILE_SIZE, 3.55, er * TILE_SIZE, visC, visR, yaw, rw, rh);
        if (pt) {
          projectedEntities.push({
            kind: 'waypoint',
            id: 'active_wp',
            dist,
            sx: pt.sx,
            sy: pt.sy,
            scale: Math.min(1.05, Math.max(0.55, 2.6 / (dist + 1))),
            color: '#438CC8',
            label: `🎯 ${waypoint.label || '追蹤目標'} (${dist.toFixed(0)}m)`,
          });
        }
      }
    }

    for (const pin of state.locationPins || []) {
      if (pin.act !== state.act || now - pin.at > 65_000) continue;
      const ec = pin.c + 0.5;
      const er = pin.r + 0.5;
      const dist = Math.hypot(ec - visC, er - visR);
      const pt = this.projectToOverlay(ec * TILE_SIZE, 2.6, er * TILE_SIZE, visC, visR, yaw, rw, rh);
      if (pt) {
        projectedEntities.push({
          kind: 'pin',
          id: pin.id,
          dist,
          sx: pt.sx,
          sy: pt.sy,
          scale: Math.min(1.05, Math.max(0.55, 2.6 / (dist + 1))),
          color: '#D95446',
          label: `🚩 ${pin.fromName} 集結中 (${dist.toFixed(0)}m)`,
        });
      }
    }

    return projectedEntities;
  }

  dispose() {
    this.clearGroup(this.worldGroup);
    this.clearGroup(this.dynamicGroup);
    this.renderer.dispose();
  }
}
