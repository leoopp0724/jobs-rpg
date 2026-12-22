// True WebGL 3D Stylized Architectural World Engine (Three.js + Nanobanana3 Orthographic Wall & Floor Textures)
// Uses continuous world-space UVs (ZERO museum picture frames, ZERO perspective squishing) so walking closer,
// backing up, or strafing produces authentic 3D depth parallax against richly illustrated walls & 3D furniture.
import * as THREE from '/vendor/three/three.module.js';
import { GRID, ROLES, CHARACTERS, ACTS, UI_ICONS } from './game-data.js';

export const TILE_SIZE = 2.4;
export const WALL_HEIGHT = 3.85;
const WALL_TEX_ASPECT = 16 / 9;
const WALL_BAY_WIDTH = WALL_HEIGHT * WALL_TEX_ASPECT; // ~6.84m natural aspect span per full 16:9 wall elevation
const FLOOR_TILE_SPAN = TILE_SIZE * 1.6;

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
    this.renderer.toneMappingExposure = 1.05;

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy?.() || 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#EAE1D0');
    this.scene.fog = new THREE.Fog('#EAE1D0', 26, 78);

    const w = Math.max(320, glCanvas.clientWidth || glCanvas.width || 760);
    const h = Math.max(200, glCanvas.clientHeight || glCanvas.height || 440);
    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.15, 130);
    this.renderer.setSize(w, h, false);

    this.texLoader = new THREE.TextureLoader();
    this.texCache = new Map();
    this.textures = this.initTextures();

    this.skyGroup = new THREE.Group();
    this.worldGroup = new THREE.Group();
    this.dynamicGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.skyGroup, this.worldGroup, this.dynamicGroup, this.fxGroup);

    // 柔和暖日光環境照明（與繪本手繪牆面貼圖融合）
    this.hemiLight = new THREE.HemisphereLight(0xfff9ef, 0xc9b9a3, 1.48);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(0xfff2dc, 0.95);
    this.sunLight.position.set(28, 48, 24);
    this.scene.add(this.sunLight);
    this.fillLight = new THREE.DirectionalLight(0xd5e3f7, 0.58);
    this.fillLight.position.set(-24, 18, -18);
    this.scene.add(this.fillLight);

    this.builtActNum = 0;
    this.builtGateSig = '';
    this.builtSealSig = '';
    this.blockSet = new Set();
    this.sealedSet = new Set();
    this.lockedGateSet = new Set();

    this.playerVisuals = new Map();
    this.nodeVisuals = new Map();
    this.animatedProps = [];
    this.interactableHits = [];
    this.pickupFxList = [];
    this.highlightedNodeId = null;
    this.waypointMesh = null;
    this.pinMeshes = new Map();

    this.raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._projVec = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
    this._tmpVecC = new THREE.Vector3();
  }

  getSpriteTexture(url) {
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

  loadWallTexture(url) {
    const tex = this.texLoader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = this.maxAnisotropy;
    return tex;
  }

  loadFloorTexture(url) {
    const tex = this.texLoader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = this.maxAnisotropy;
    return tex;
  }

  initTextures() {
    const makeCanvas = (w = 256, h = 256) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return [c, c.getContext('2d')];
    };
    const wrapCanvasTex = (c, repX = true, repY = true) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = repX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.wrapT = repY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.anisotropy = this.maxAnisotropy;
      return t;
    };

    // 1. Dark slate stage floor (NeXT & Keynote auditorium)
    const [slateC, slateCtx] = makeCanvas(512, 512);
    slateCtx.fillStyle = '#2B303A';
    slateCtx.fillRect(0, 0, 512, 512);
    slateCtx.fillStyle = 'rgba(255,255,255,0.03)';
    slateCtx.fillRect(0, 0, 256, 256);
    slateCtx.fillRect(256, 256, 256, 256);
    slateCtx.strokeStyle = 'rgba(130, 163, 145, 0.24)';
    slateCtx.lineWidth = 4;
    slateCtx.strokeRect(2, 2, 252, 252);
    slateCtx.strokeRect(258, 258, 252, 252);
    slateCtx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    slateCtx.strokeRect(258, 2, 252, 252);
    slateCtx.strokeRect(2, 258, 252, 252);

    // 2. Ceiling architectural wood/coffer plaster texture
    const [ceilC, ceilCtx] = makeCanvas(256, 256);
    ceilCtx.fillStyle = '#EFE7D8';
    ceilCtx.fillRect(0, 0, 256, 256);
    ceilCtx.strokeStyle = 'rgba(90, 68, 46, 0.16)';
    ceilCtx.lineWidth = 6;
    ceilCtx.strokeRect(6, 6, 244, 244);
    ceilCtx.fillStyle = 'rgba(255, 248, 224, 0.45)';
    ceilCtx.fillRect(24, 24, 208, 208);

    // 3. 2x2 Product Matrix whiteboard texture
    const [wbC, wbCtx] = makeCanvas(512, 512);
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
    wbCtx.fillText('消費級 桌機 (iMac)', 146, 195);
    wbCtx.fillStyle = '#438CC8';
    wbCtx.fillText('專業級 桌機 (PowerMac)', 366, 195);
    wbCtx.fillStyle = '#2E7D5B';
    wbCtx.fillText('消費級 可攜 (iBook)', 146, 390);
    wbCtx.fillStyle = '#7E57C2';
    wbCtx.fillText('專業級 可攜 (PowerBook)', 366, 390);

    // 4. Apple II retro CRT monitor UI screen
    const [crtC, crtCtx] = makeCanvas(256, 192);
    crtCtx.fillStyle = '#0D2114';
    crtCtx.fillRect(0, 0, 256, 192);
    crtCtx.fillStyle = '#53F28A';
    crtCtx.font = 'bold 20px monospace';
    crtCtx.fillText('APPLE ][ INTEGER', 14, 34);
    crtCtx.font = '15px monospace';
    crtCtx.fillText('10 PRINT "THINK DIFF"', 14, 68);
    crtCtx.fillText('20 GOTO 10', 14, 94);
    crtCtx.fillText(']RUN_', 14, 128);

    // 5. Mac Pirate Flag texture
    const [pirC, pirCtx] = makeCanvas(256, 256);
    pirCtx.fillStyle = '#1D2129';
    pirCtx.fillRect(0, 0, 256, 256);
    pirCtx.fillStyle = '#FFFFFF';
    pirCtx.beginPath();
    pirCtx.arc(128, 105, 42, 0, Math.PI * 2);
    pirCtx.fill();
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

    // 6. Sealed steel shutter & locked doorway holographic barrier
    const [shutC, shutCtx] = makeCanvas(512, 512);
    shutCtx.fillStyle = '#242730';
    shutCtx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 32) {
      shutCtx.fillStyle = 'rgba(255,255,255,0.06)';
      shutCtx.fillRect(0, y, 512, 4);
    }
    shutCtx.fillStyle = 'rgba(176, 52, 42, 0.72)';
    for (let x = -512; x < 1024; x += 72) {
      shutCtx.beginPath();
      shutCtx.moveTo(x, 0);
      shutCtx.lineTo(x + 32, 0);
      shutCtx.lineTo(x - 160, 512);
      shutCtx.lineTo(x - 192, 512);
      shutCtx.closePath();
      shutCtx.fill();
    }

    const [gateC, gateCtx] = makeCanvas(256, 256);
    gateCtx.clearRect(0, 0, 256, 256);
    gateCtx.fillStyle = 'rgba(217, 84, 70, 0.22)';
    gateCtx.fillRect(0, 0, 256, 256);
    gateCtx.fillStyle = 'rgba(217, 84, 70, 0.88)';
    for (let x = 18; x < 256; x += 44) {
      gateCtx.fillRect(x, 0, 12, 256);
    }
    gateCtx.fillRect(0, 10, 256, 14);
    gateCtx.fillRect(0, 120, 256, 12);
    gateCtx.fillRect(0, 230, 256, 14);

    // 7. 2007 Keynote Main Stage Banner
    const [keyC, keyCtx] = makeCanvas(512, 256);
    const kg = keyCtx.createLinearGradient(0, 0, 0, 256);
    kg.addColorStop(0, '#0D1017');
    kg.addColorStop(1, '#1A2434');
    keyCtx.fillStyle = kg;
    keyCtx.fillRect(0, 0, 512, 256);
    keyCtx.strokeStyle = 'rgba(244, 200, 76, 0.45)';
    keyCtx.lineWidth = 4;
    keyCtx.strokeRect(10, 10, 492, 236);
    keyCtx.fillStyle = '#F6F1E7';
    keyCtx.font = '800 32px "Noto Sans TC", sans-serif';
    keyCtx.textAlign = 'center';
    keyCtx.fillText('ONE MORE THING…', 256, 108);
    keyCtx.fillStyle = '#F4C84C';
    keyCtx.font = '700 20px "Noto Sans TC", sans-serif';
    keyCtx.fillText('STEVE JOBS: THE INNOVATION PARADOX', 256, 158);

    return {
      // Nanobanana3 繪製的正視無接縫牆面貼圖
      wallGarage: this.loadWallTexture('/assets/tex3d/tex_wall_garage.jpg'),
      wallOffice: this.loadWallTexture('/assets/tex3d/tex_wall_office.jpg'),
      wallMac: this.loadWallTexture('/assets/tex3d/tex_wall_mac_studio.jpg'),
      wallBoardroom: this.loadWallTexture('/assets/tex3d/tex_wall_boardroom.jpg'),
      wallNext: this.loadWallTexture('/assets/tex3d/tex_wall_next_tech.jpg'),
      wallPixarMusic: this.loadWallTexture('/assets/tex3d/tex_wall_pixar_music.jpg'),
      wallStore: this.loadWallTexture('/assets/tex3d/tex_wall_apple_store.jpg'),
      wallKeynote: this.loadWallTexture('/assets/tex3d/tex_wall_keynote.jpg'),
      // 地板貼圖
      floorWood: this.loadFloorTexture('/assets/tex3d/tex_floor_garage_wood.jpg'),
      floorStone: this.loadFloorTexture('/assets/tex3d/tex_floor_campus_stone.jpg'),
      floorSlate: wrapCanvasTex(slateC, true, true),
      // 天花板＆道具細節貼圖
      ceiling: wrapCanvasTex(ceilC, true, true),
      whiteboard: wrapCanvasTex(wbC, false, false),
      appleCrt: wrapCanvasTex(crtC, false, false),
      pirateFlag: wrapCanvasTex(pirC, false, false),
      keynoteBanner: wrapCanvasTex(keyC, false, false),
      shutter: wrapCanvasTex(shutC, true, false),
      gateHolo: wrapCanvasTex(gateC, true, false),
    };
  }

  buildSkyDome(actNum) {
    this.clearGroup(this.skyGroup);
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    if (actNum === 1) {
      g.addColorStop(0, '#6FA2D4');
      g.addColorStop(0.55, '#B8D4EA');
      g.addColorStop(0.85, '#F2E7D3');
      g.addColorStop(1, '#DCE2D0');
    } else if (actNum === 2) {
      g.addColorStop(0, '#4E6B94');
      g.addColorStop(0.55, '#9EB5CC');
      g.addColorStop(0.85, '#EAD5BE');
      g.addColorStop(1, '#C9D0CE');
    } else {
      g.addColorStop(0, '#5F84B5');
      g.addColorStop(0.6, '#BDD1E6');
      g.addColorStop(0.88, '#F2EEE6');
      g.addColorStop(1, '#D8DEE6');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);

    // 柔和繪本感日系淡雲朵
    ctx.fillStyle = 'rgba(255, 252, 245, 0.45)';
    const clouds = [[70, 88, 62], [190, 68, 78], [320, 96, 65], [440, 74, 72]];
    for (const [cx, cy, r] of clouds) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(95, 24, 16),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
    );
    dome.position.set((GRID.COLS * TILE_SIZE) / 2, 0, (GRID.ROWS * TILE_SIZE) / 2);
    this.skyGroup.add(dome);
  }

  makeSignTexture(text, bgColor = '#202326', fgColor = '#F4C84C') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 112;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = fgColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 96);
    ctx.fillStyle = fgColor;
    ctx.font = '800 34px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text || '').slice(0, 18), 256, 56);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  getRoomThemeSpec(roomId = '') {
    const id = String(roomId || '');
    if (id.includes('garage')) return { floor: 'floorWood', wall: 'wallGarage', roof: true, woodTint: '#9C6B3F' };
    if (id.includes('mac')) return { floor: 'floorStone', wall: 'wallMac', roof: true, woodTint: '#4B678C' };
    if (id.includes('lisa') || id.includes('pixar') || id.includes('music')) {
      return { floor: 'floorWood', wall: 'wallPixarMusic', roof: true, woodTint: '#9E6240' };
    }
    if (id.includes('boardroom') || id.includes('negotiation')) {
      return { floor: 'floorStone', wall: 'wallBoardroom', roof: true, woodTint: '#5A3A24' };
    }
    if (id.includes('next')) return { floor: 'floorSlate', wall: 'wallNext', roof: true, woodTint: '#262D38' };
    if (id.includes('stage')) return { floor: 'floorSlate', wall: 'wallKeynote', roof: true, woodTint: '#1B1E26' };
    if (id.includes('cube') || id.includes('retail')) return { floor: 'floorStone', wall: 'wallStore', roof: false, woodTint: '#8FA2B2' };
    if (id.includes('ipod')) return { floor: 'floorStone', wall: 'wallStore', roof: false, woodTint: '#6B8299' };
    return { floor: 'floorStone', wall: 'wallOffice', roof: false, woodTint: '#8B6F4E' };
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

  // 把大量牆面／地板頂點依材質桶合併成精準 world-UV BufferGeometry，無接縫不拉扯且僅需極少 Draw Calls
  createBatchBuilder() {
    return { pos: [], norm: [], uv: [] };
  }

  pushQuad(bucket, p0, p1, p2, p3, normal, u0, v0, u1, v1) {
    // Two triangles: (p0, p1, p2) & (p0, p2, p3)
    const pts = [p0, p1, p2, p0, p2, p3];
    const uvs = [
      [u0, v0], [u1, v0], [u1, v1],
      [u0, v0], [u1, v1], [u0, v1],
    ];
    for (let i = 0; i < 6; i++) {
      bucket.pos.push(pts[i][0], pts[i][1], pts[i][2]);
      bucket.norm.push(normal[0], normal[1], normal[2]);
      bucket.uv.push(uvs[i][0], uvs[i][1]);
    }
  }

  buildMeshFromBucket(bucket, material) {
    if (!bucket.pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
    return new THREE.Mesh(geo, material);
  }

  rebuildWorld(actNum, unlockedGates = [], sealedZones = []) {
    const actDef = ACTS[actNum];
    if (!actDef) return;

    this.builtActNum = actNum;
    this.builtGateSig = [...unlockedGates].sort().join(',');
    this.builtSealSig = [...sealedZones].sort().join(',');

    this.clearGroup(this.worldGroup);
    this.clearGroup(this.dynamicGroup);
    this.clearGroup(this.fxGroup);
    this.playerVisuals.clear();
    this.nodeVisuals.clear();
    this.pinMeshes.clear();
    this.animatedProps = [];
    this.interactableHits = [];
    this.pickupFxList = [];
    if (this.waypointMesh) this.waypointMesh = null;

    this.buildSkyDome(actNum);
    const fogColors = { 1: '#EAE1D0', 2: '#D8DFEA', 3: '#E4E9F1' };
    const fogCol = new THREE.Color(fogColors[actNum] || '#EAE1D0');
    this.scene.background = fogCol;
    this.scene.fog.color.copy(fogCol);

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

    // 園區周邊暖色石板庭園（從門口望出去不懸空且地磚不模糊）
    const groundGeo = new THREE.PlaneGeometry(GRID.COLS * TILE_SIZE + 90, GRID.ROWS * TILE_SIZE + 90);
    const uvAttr = groundGeo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) * 32, uvAttr.getY(i) * 26);
    }
    const groundMesh = new THREE.Mesh(
      groundGeo,
      new THREE.MeshLambertMaterial({ map: this.textures.floorStone, color: '#D8DEC8' })
    );
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.set((GRID.COLS * TILE_SIZE) / 2, -0.05, (GRID.ROWS * TILE_SIZE) / 2);
    this.worldGroup.add(groundMesh);

    // 1. 世界座標無縫地磚 + 建築實景牆面合併器（完全無博物館相框！每一面牆都是真實連貫建築貼圖）
    const floorBuckets = {
      floorWood: this.createBatchBuilder(),
      floorStone: this.createBatchBuilder(),
      floorSlate: this.createBatchBuilder(),
    };
    const wallBuckets = {
      wallGarage: this.createBatchBuilder(),
      wallOffice: this.createBatchBuilder(),
      wallMac: this.createBatchBuilder(),
      wallBoardroom: this.createBatchBuilder(),
      wallNext: this.createBatchBuilder(),
      wallPixarMusic: this.createBatchBuilder(),
      wallStore: this.createBatchBuilder(),
      wallKeynote: this.createBatchBuilder(),
      shutter: this.createBatchBuilder(),
    };
    const gateInstances = [];

    for (const key of allSpaceSet) {
      const [c, r] = key.split(',').map(Number);
      const rm = this.findRoomForCell(actDef, c, r);
      const spec = this.getRoomThemeSpec(rm?.id);
      const x0 = c * TILE_SIZE;
      const x1 = (c + 1) * TILE_SIZE;
      const z0 = r * TILE_SIZE;
      const z1 = (r + 1) * TILE_SIZE;

      // 地板四邊形 (world-space UVs -> 無磚塊接縫)
      this.pushQuad(
        floorBuckets[spec.floor],
        [x0, 0, z1],
        [x1, 0, z1],
        [x1, 0, z0],
        [x0, 0, z0],
        [0, 1, 0],
        x0 / FLOOR_TILE_SPAN,
        z1 / FLOOR_TILE_SPAN,
        x1 / FLOOR_TILE_SPAN,
        z0 / FLOOR_TILE_SPAN
      );

      const isThisGate = this.lockedGateSet.has(key);
      const isThisSealed = this.sealedSet.has(key);

      if (isThisGate) {
        const hasEast = allSpaceSet.has(`${c + 1},${r}`) && !this.lockedGateSet.has(`${c + 1},${r}`);
        const hasWest = allSpaceSet.has(`${c - 1},${r}`) && !this.lockedGateSet.has(`${c - 1},${r}`);
        const rotY = hasEast || hasWest ? Math.PI / 2 : 0;
        gateInstances.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, ry: rotY });
      }

      // 檢查四向鄰邊：若是外牆則以完整連貫 16:9 比例 UV 建構實景牆面
      // 北牆 (at z0, facing +Z into room -> left=x0, right=x1)
      const nKey = `${c},${r - 1}`;
      if (!allSpaceSet.has(nKey) || (isThisSealed && !this.sealedSet.has(nKey))) {
        const target = isThisSealed ? 'shutter' : spec.wall;
        this.pushQuad(
          wallBuckets[target],
          [x0, 0, z0],
          [x1, 0, z0],
          [x1, WALL_HEIGHT, z0],
          [x0, WALL_HEIGHT, z0],
          [0, 0, 1],
          x0 / WALL_BAY_WIDTH,
          0,
          x1 / WALL_BAY_WIDTH,
          1
        );
      }

      // 南牆 (at z1, facing -Z into room -> left=x1, right=x0)
      const sKey = `${c},${r + 1}`;
      if (!allSpaceSet.has(sKey) || (isThisSealed && !this.sealedSet.has(sKey))) {
        const target = isThisSealed ? 'shutter' : spec.wall;
        const maxW = GRID.COLS * TILE_SIZE;
        this.pushQuad(
          wallBuckets[target],
          [x1, 0, z1],
          [x0, 0, z1],
          [x0, WALL_HEIGHT, z1],
          [x1, WALL_HEIGHT, z1],
          [0, 0, -1],
          (maxW - x1) / WALL_BAY_WIDTH,
          0,
          (maxW - x0) / WALL_BAY_WIDTH,
          1
        );
      }

      // 東牆 (at x1, facing -X into room -> left=z0, right=z1)
      const eKey = `${c + 1},${r}`;
      if (!allSpaceSet.has(eKey) || (isThisSealed && !this.sealedSet.has(eKey))) {
        const target = isThisSealed ? 'shutter' : spec.wall;
        this.pushQuad(
          wallBuckets[target],
          [x1, 0, z0],
          [x1, 0, z1],
          [x1, WALL_HEIGHT, z1],
          [x1, WALL_HEIGHT, z0],
          [-1, 0, 0],
          z0 / WALL_BAY_WIDTH,
          0,
          z1 / WALL_BAY_WIDTH,
          1
        );
      }

      // 西牆 (at x0, facing +X into room -> left=z1, right=z0)
      const wKey = `${c - 1},${r}`;
      if (!allSpaceSet.has(wKey) || (isThisSealed && !this.sealedSet.has(wKey))) {
        const target = isThisSealed ? 'shutter' : spec.wall;
        const maxD = GRID.ROWS * TILE_SIZE;
        this.pushQuad(
          wallBuckets[target],
          [x0, 0, z1],
          [x0, 0, z0],
          [x0, WALL_HEIGHT, z0],
          [x0, WALL_HEIGHT, z1],
          [1, 0, 0],
          (maxD - z1) / WALL_BAY_WIDTH,
          0,
          (maxD - z0) / WALL_BAY_WIDTH,
          1
        );
      }
    }

    for (const [k, bucket] of Object.entries(floorBuckets)) {
      const m = this.buildMeshFromBucket(
        bucket,
        new THREE.MeshLambertMaterial({
          map: this.textures[k],
          emissiveMap: this.textures[k],
          emissive: '#ffffff',
          emissiveIntensity: 0.14,
        })
      );
      if (m) this.worldGroup.add(m);
    }

    for (const [k, bucket] of Object.entries(wallBuckets)) {
      const m = this.buildMeshFromBucket(
        bucket,
        new THREE.MeshLambertMaterial({
          map: this.textures[k],
          emissiveMap: this.textures[k],
          emissive: '#ffffff',
          emissiveIntensity: k === 'shutter' ? 0.15 : 0.28,
          side: THREE.DoubleSide,
        })
      );
      if (m) this.worldGroup.add(m);
    }

    // 2. 走廊入口處半透明紅色科技閘門
    if (gateInstances.length) {
      const dummy = new THREE.Object3D();
      const gateGeo = new THREE.PlaneGeometry(TILE_SIZE, WALL_HEIGHT * 0.92);
      const gateMat = new THREE.MeshBasicMaterial({
        map: this.textures.gateHolo,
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

    // 3. 走廊門洞建築門框柱＋上樑（讓每個房間進出口具有實體厚度感與景深切換）
    this.buildCorridorArchways(actDef, allSpaceSet);

    // 4. 每個空間的天花結構、懸掛門牌與實景立體家具道具
    for (const rm of actDef.rooms || []) {
      this.buildRoomCeilingAndProps(actNum, rm, sealedRoomSet.has(rm.id));
    }
  }

  buildCorridorArchways(actDef, allSpaceSet) {
    const pillarMat = new THREE.MeshLambertMaterial({ color: '#383C44' });
    const trimMat = new THREE.MeshLambertMaterial({ color: '#C8A464' });
    const doorwayVisited = new Set();

    for (const cells of Object.values(actDef.walkableDef?.gates || {})) {
      let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
      for (const key of cells) {
        const [c, r] = key.split(',').map(Number);
        minC = Math.min(minC, c);
        maxC = Math.max(maxC, c);
        minR = Math.min(minR, r);
        maxR = Math.max(maxR, r);
      }
      const sig = `${minC},${minR}-${maxC},${maxR}`;
      if (!Number.isFinite(minC) || doorwayVisited.has(sig)) continue;
      doorwayVisited.add(sig);

      const cx = ((minC + maxC + 1) / 2) * TILE_SIZE;
      const cz = ((minR + maxR + 1) / 2) * TILE_SIZE;
      const spanW = (maxC - minC + 1) * TILE_SIZE;
      const spanD = (maxR - minR + 1) * TILE_SIZE;
      // 垂直牆面上的通道門樑
      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.35, spanW), 0.34, Math.max(0.35, spanD)),
        pillarMat
      );
      lintel.position.set(cx, WALL_HEIGHT - 0.17, cz);
      const sidePostA = new THREE.Mesh(new THREE.BoxGeometry(0.24, WALL_HEIGHT, 0.24), trimMat);
      sidePostA.position.set(minC * TILE_SIZE + 0.12, WALL_HEIGHT / 2, minR * TILE_SIZE + 0.12);
      const sidePostB = new THREE.Mesh(new THREE.BoxGeometry(0.24, WALL_HEIGHT, 0.24), trimMat);
      sidePostB.position.set((maxC + 1) * TILE_SIZE - 0.12, WALL_HEIGHT / 2, (maxR + 1) * TILE_SIZE - 0.12);
      this.worldGroup.add(lintel, sidePostA, sidePostB);
    }
  }

  buildRoomCeilingAndProps(actNum, rm, isSealed) {
    const [c1, r1, c2, r2] = rm.rect;
    const midX = ((c1 + c2 + 1) / 2) * TILE_SIZE;
    const midZ = ((r1 + r2 + 1) / 2) * TILE_SIZE;
    const spanW = (c2 - c1 + 1) * TILE_SIZE;
    const spanD = (r2 - r1 + 1) * TILE_SIZE;
    const spec = this.getRoomThemeSpec(rm.id);
    const rid = String(rm.id || '');

    // 4a. 室內空間加上實景天花頂棚＋木質橫樑（保留戶外／玻璃中庭如 HQ 與 Apple Store 看得到天空天窗）
    if (spec.roof) {
      const ceilMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(spanW, spanD),
        new THREE.MeshLambertMaterial({
          map: this.textures.ceiling,
          color: rid.includes('stage') || rid.includes('next') ? '#262B35' : '#EFE7D8',
        })
      );
      ceilMesh.rotation.x = Math.PI / 2;
      ceilMesh.position.set(midX, WALL_HEIGHT, midZ);
      this.worldGroup.add(ceilMesh);

      const beamMat = new THREE.MeshLambertMaterial({ color: spec.woodTint });
      const beamCount = Math.min(5, Math.max(2, Math.floor((r2 - r1 + 1) / 2.5)));
      for (let i = 0; i < beamCount; i++) {
        const t = (i + 0.5) / beamCount;
        const bz = (r1 + t * (r2 - r1 + 1)) * TILE_SIZE;
        const beam = new THREE.Mesh(new THREE.BoxGeometry(spanW - 0.2, 0.2, 0.26), beamMat);
        beam.position.set(midX, WALL_HEIGHT - 0.1, bz);
        this.worldGroup.add(beam);
      }
    } else {
      // 玻璃建築採光橫樑（抬頭看得到藍天白雲！）
      const ribMat = new THREE.MeshLambertMaterial({ color: '#D0D6DF' });
      const ribCount = Math.min(4, Math.max(2, Math.floor((r2 - r1 + 1) / 3)));
      for (let i = 0; i < ribCount; i++) {
        const t = (i + 0.5) / ribCount;
        const bz = (r1 + t * (r2 - r1 + 1)) * TILE_SIZE;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.12, 0.14), ribMat);
        rib.position.set(midX, WALL_HEIGHT - 0.06, bz);
        this.worldGroup.add(rib);
      }
    }

    // 4b. 吊掛空間指示牌匾（高掛天花樑下，完全不像牆上博物館掛畫）
    const signTex = this.makeSignTexture(
      isSealed ? `🔒 ${rm.label}` : rm.label,
      isSealed ? '#59201C' : '#1E222A',
      isSealed ? '#FFB4AB' : '#F4C84C'
    );
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 0.76),
      new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
    );
    signMesh.position.set(midX, WALL_HEIGHT - 0.58, (r1 + 0.75) * TILE_SIZE);
    this.worldGroup.add(signMesh);

    // Helper: 建立立體木桌／實驗桌
    const addDeskGroup = (x, z, rotY = 0, topW = 2.4, topD = 1.2, woodCol = '#A6784B') => {
      const grp = new THREE.Group();
      const woodMat = new THREE.MeshLambertMaterial({ map: this.textures.floorWood, color: woodCol });
      const legMat = new THREE.MeshLambertMaterial({ color: '#33363C' });
      const top = new THREE.Mesh(new THREE.BoxGeometry(topW, 0.14, topD), woodMat);
      top.position.y = 0.88;
      grp.add(top);
      for (const lx of [-topW / 2 + 0.14, topW / 2 - 0.14]) {
        for (const lz of [-topD / 2 + 0.12, topD / 2 - 0.12]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.88, 0.1), legMat);
          leg.position.set(lx, 0.44, lz);
          grp.add(leg);
        }
      }
      grp.position.set(x, 0, z);
      grp.rotation.y = rotY;
      this.worldGroup.add(grp);
      return grp;
    };

    const addExecutiveChair = (x, z, rotY = 0) => {
      const ch = new THREE.Group();
      const leather = new THREE.MeshLambertMaterial({ color: '#3E2E26' });
      const chrome = new THREE.MeshLambertMaterial({ color: '#AEB6C2' });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.12, 0.62), leather);
      seat.position.y = 0.52;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.72, 0.12), leather);
      back.position.set(0, 0.88, -0.26);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 0.48, 8), chrome);
      stem.position.y = 0.24;
      ch.add(seat, back, stem);
      ch.position.set(x, 0, z);
      ch.rotation.y = rotY;
      this.worldGroup.add(ch);
    };

    // 4c. 依房間歷史主題佈置可走近繞行的立體家具與道具群（帶來真實前後視差！）
    if (rid.includes('garage')) {
      // Apple II 角落展示實景工作檯（退至左上角，為中央與左側互動實體道具留出寬敞視線）
      const desk = addDeskGroup((c1 + 0.72) * TILE_SIZE, (r1 + 0.62) * TILE_SIZE, 0.14, 2.2, 1.05, '#BA8A5A');
      const beige = new THREE.MeshLambertMaterial({ color: '#E8DFCC' });
      const baseCase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.66), beige);
      baseCase.position.set(0, 1.06, 0);
      const crt = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.5, 0.52), beige);
      crt.position.set(0, 1.42, -0.05);
      const scr = new THREE.Mesh(
        new THREE.PlaneGeometry(0.48, 0.36),
        new THREE.MeshBasicMaterial({ map: this.textures.appleCrt })
      );
      scr.position.set(0, 1.42, 0.22);
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.15, 10), new THREE.MeshLambertMaterial({ color: '#D95446' }));
      mug.position.set(0.75, 1.02, 0.2);
      desk.add(baseCase, crt, scr, mug);

      // 角落堆疊的木箱／電子零件紙箱
      const crateMat = new THREE.MeshLambertMaterial({ color: '#C69C6D' });
      const crateA = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 0.9), crateMat);
      crateA.position.set((c1 + 0.75) * TILE_SIZE, 0.42, (r2 - 0.55) * TILE_SIZE);
      const crateB = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.68, 0.7), crateMat);
      crateB.position.set((c1 + 0.8) * TILE_SIZE, 1.18, (r2 - 0.5) * TILE_SIZE);
      crateB.rotation.y = 0.3;
      this.worldGroup.add(crateA, crateB);
    }

    if (rid.includes('hq') || rid.includes('crisis')) {
      // 1997 2×2 大減法立式白板＋工作長桌
      const easel = new THREE.Group();
      const legMat = new THREE.MeshLambertMaterial({ color: '#4E5560' });
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.95, 0.1), new THREE.MeshLambertMaterial({ color: '#2B3038' }));
      board.position.y = 1.65;
      const faceF = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.75), new THREE.MeshBasicMaterial({ map: this.textures.whiteboard }));
      faceF.position.set(0, 1.65, 0.06);
      const faceB = faceF.clone();
      faceB.position.z = -0.06;
      faceB.rotation.y = Math.PI;
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 8), legMat);
      postL.position.set(-1.0, 1.15, 0);
      const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 8), legMat);
      postR.position.set(1.0, 1.15, 0);
      easel.add(board, faceF, faceB, postL, postR);
      easel.position.set(midX - 1.5, 0, (r1 + 1.4) * TILE_SIZE);
      easel.rotation.y = 0.25;
      this.worldGroup.add(easel);

      addDeskGroup((c2 - 1.2) * TILE_SIZE, (r2 - 1.2) * TILE_SIZE, -0.15, 2.2, 1.05, '#D4B896');
    }

    if (rid.includes('mac')) {
      // Macintosh 旗艦團隊桌＋飄揚海盜旗
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.07, 3.3, 10),
        new THREE.MeshLambertMaterial({ color: '#D0D6DE' })
      );
      pole.position.set((c2 - 0.6) * TILE_SIZE, 1.65, (r1 + 1.1) * TILE_SIZE);
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 1.05),
        new THREE.MeshBasicMaterial({ map: this.textures.pirateFlag, side: THREE.DoubleSide })
      );
      flag.position.set((c2 - 0.6) * TILE_SIZE - 0.8, 2.75, (r1 + 1.1) * TILE_SIZE);
      this.worldGroup.add(pole, flag);
      this.animatedProps.push({ kind: 'flag', mesh: flag });
      addDeskGroup((c1 + 1.5) * TILE_SIZE, (r1 + 1.4) * TILE_SIZE, 0, 2.4, 1.1, '#B8C4D4');
    }

    if (rid.includes('boardroom') || rid.includes('negotiation')) {
      // 董事會紅木長桌＋環繞 6 張皮椅（雙向行走立體遮擋超明顯）
      const confTable = addDeskGroup(midX, midZ, 0, 2.4, 5.8, '#6B4229');
      const inlay = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.02, 5.2),
        new THREE.MeshLambertMaterial({ color: '#4B2B17' })
      );
      inlay.position.y = 0.96;
      confTable.add(inlay);
      for (const rz of [-1.9, 0, 1.9]) {
        addExecutiveChair(midX - 1.55, midZ + rz, Math.PI / 2);
        addExecutiveChair(midX + 1.55, midZ + rz, -Math.PI / 2);
      }
    }

    if (rid.includes('pixar') || rid.includes('lisa')) {
      addDeskGroup((c1 + 1.4) * TILE_SIZE, (r1 + 1.5) * TILE_SIZE, 0.12, 2.3, 1.15, '#B87A4F');
      // 黃金電影膠捲疊塔
      const reelMat = new THREE.MeshLambertMaterial({ color: '#D4A537' });
      for (let i = 0; i < 3; i++) {
        const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.14, 20), reelMat);
        reel.position.set((c2 - 0.8) * TILE_SIZE, 0.1 + i * 0.16, (r2 - 1.0) * TILE_SIZE);
        this.worldGroup.add(reel);
      }
    }

    if (rid.includes('next')) {
      // NeXTcube 消光黑鎂合金立方主機機柱＋髮絲紋鋁合金外框＋翡翠綠狀態光條
      const baseX = (c1 + 0.9) * TILE_SIZE;
      const bodyMat = new THREE.MeshLambertMaterial({ color: '#262C38', emissive: '#101520' });
      const bezelMat = new THREE.MeshLambertMaterial({ color: '#8B9BB0', emissive: '#222A36' });
      const slotMat = new THREE.MeshBasicMaterial({ color: '#63E2A8' });
      for (const offsetZ of [-2.4, 2.4]) {
        const monolith = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.56, 1.06), bodyMat);
        monolith.position.set(baseX, 0.78, midZ + offsetZ);
        const collar = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.12, 1.14), bezelMat);
        collar.position.set(baseX, 1.58, midZ + offsetZ);
        const cubeCap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.54, 0.84), bodyMat);
        cubeCap.position.set(baseX, 1.9, midZ + offsetZ);
        const frameTrim = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 1.1), bezelMat);
        frameTrim.position.set(baseX, 0.12, midZ + offsetZ);
        const ledFront = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.12), slotMat);
        ledFront.position.set(baseX + 0.54, 0.92, midZ + offsetZ);
        const slotBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.48), bezelMat);
        slotBar.position.set(baseX + 0.43, 1.88, midZ + offsetZ);
        this.worldGroup.add(monolith, collar, cubeCap, frameTrim, ledFront, slotBar);
      }
    }

    if (rid.includes('cube')) {
      // G4 Cube 透明展示櫃
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(1.25, 0.9, 1.25),
        new THREE.MeshLambertMaterial({ color: '#FFFFFF' })
      );
      plinth.position.set((c1 + 1.2) * TILE_SIZE, 0.45, (r1 + 1.4) * TILE_SIZE);
      const vitrine = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 1.18, 1.18),
        new THREE.MeshBasicMaterial({ color: '#BFE4FF', transparent: true, opacity: 0.25 })
      );
      vitrine.position.set((c1 + 1.2) * TILE_SIZE, 1.49, (r1 + 1.4) * TILE_SIZE);
      const core = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.58, 0.58),
        new THREE.MeshLambertMaterial({ color: '#DCE7F2', emissive: '#223344' })
      );
      core.position.copy(vitrine.position);
      this.worldGroup.add(plinth, vitrine, core);
      this.animatedProps.push({ kind: 'spin', mesh: core, baseY: core.position.y });
    }

    if (rid.includes('ipod') || rid.includes('music')) {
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
      // Apple Store 第五大道玻璃立方體＋木質 Genius Bar 展示桌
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
      addDeskGroup((c1 + 1.4) * TILE_SIZE, (r2 - 1.2) * TILE_SIZE, 0, 2.5, 1.1, '#D8BF98');
    }

    if (rid.includes('stage')) {
      // 2007 Keynote 聚光燈舞台與主螢幕背板
      const podium = new THREE.Mesh(
        new THREE.CylinderGeometry(2.2, 2.5, 0.35, 28),
        new THREE.MeshLambertMaterial({ color: '#1B1E26' })
      );
      podium.position.set(midX, 0.17, midZ);
      const stageScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 2.7),
        new THREE.MeshBasicMaterial({ map: this.textures.keynoteBanner })
      );
      stageScreen.position.set((c2 + 1) * TILE_SIZE - 0.18, 2.05, midZ);
      stageScreen.rotation.y = -Math.PI / 2;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(2.2, 5.2, 24, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#FFF4C8',
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      cone.position.set(midX, 2.75, midZ);
      this.worldGroup.add(podium, stageScreen, cone);
    }
  }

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

  // 依照歷史與節點主題建立專屬多部件 3D 實體模型（完全捨棄扁平貼圖，近看遠看皆為真實 3D 物件）
  create3DNodeModel(node, glowColor, solved = false) {
    const root = new THREE.Group();
    const id = String(node.id || '');
    const itemId = String(node.itemId || node.rewardItem || '');
    const kind = String(node.type || '');

    let modelGroup = new THREE.Group();
    let lidPivot = null;
    let spinGroup = null;
    let labelY = 2.15;
    let floatBaseY = 0.0;
    let floatAmp = 0.0;

    // 輔助：流線型陳列底座（讓小型桌麵物件在房間內腰際高度清晰顯眼、好點擊）
    const addDisplayStand = (accentCol = glowColor, h = 0.72) => {
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.5, h, 16),
        new THREE.MeshLambertMaterial({ color: '#272C36', emissive: '#0B0E14' })
      );
      ped.position.y = h / 2;
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 0.07, 16),
        new THREE.MeshLambertMaterial({ color: accentCol, emissive: accentCol, emissiveIntensity: 0.28 })
      );
      rim.position.y = h;
      root.add(ped, rim);
      return h + 0.06;
    };

    if (kind === 'relay') {
      // Apple II 商品化木質組裝工作檯 + 經典斜角米白機身 + 鍵盤矩陣 + 綠光 CRT + 雙磁碟機
      const woodMat = new THREE.MeshLambertMaterial({ map: this.textures.floorWood, color: '#BD8A55' });
      const legMat = new THREE.MeshLambertMaterial({ color: '#2E323A' });
      const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 1.15), woodMat);
      deskTop.position.y = 0.88;
      root.add(deskTop);
      for (const lx of [-0.9, 0.9]) {
        for (const lz of [-0.45, 0.45]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.88, 0.1), legMat);
          leg.position.set(lx, 0.44, lz);
          root.add(leg);
        }
      }
      const beige = new THREE.MeshLambertMaterial({ color: '#EDE2CB' });
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.72), beige);
      chassis.position.set(-0.2, 1.06, 0);
      const keys = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.06, 0.3),
        new THREE.MeshLambertMaterial({ color: '#3D352E' })
      );
      keys.position.set(-0.2, 1.16, 0.18);
      keys.rotation.x = 0.14;
      const crt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.54), beige);
      crt.position.set(-0.2, 1.43, -0.06);
      const scr = new THREE.Mesh(
        new THREE.PlaneGeometry(0.52, 0.38),
        new THREE.MeshBasicMaterial({ map: this.textures.appleCrt })
      );
      scr.position.set(-0.2, 1.43, 0.22);
      const diskA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.5), beige);
      diskA.position.set(0.62, 1.04, -0.08);
      const diskSlot = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.03, 0.04),
        new THREE.MeshLambertMaterial({ color: '#1F232A' })
      );
      diskSlot.position.set(0.62, 1.05, 0.18);
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshLambertMaterial({ color: glowColor, emissive: glowColor, emissiveIntensity: 0.45 })
      );
      beacon.position.set(0.62, 1.52, 0);
      spinGroup = beacon;
      modelGroup.add(chassis, keys, crt, scr, diskA, diskSlot, beacon);
      labelY = 2.35;
    } else if (kind === 'trivia_chest') {
      // 可掀蓋式 3D 史料寶箱（答題解鎖時箱蓋會真正 3D 向上彈開！）
      const standY = 0.32;
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, standY, 0.88),
        new THREE.MeshLambertMaterial({ color: '#2B303A' })
      );
      plinth.position.y = standY / 2;
      root.add(plinth);

      const wood = new THREE.MeshLambertMaterial({ color: '#8A5229' });
      const darkWood = new THREE.MeshLambertMaterial({ color: '#5E3417' });
      const gold = new THREE.MeshLambertMaterial({ color: '#F4C84C', emissive: '#5C4308', emissiveIntensity: 0.3 });

      const chestBase = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.52, 0.68), wood);
      chestBase.position.y = standY + 0.26;
      const innerGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.4, 0.54),
        new THREE.MeshBasicMaterial({ color: solved ? '#63E2A8' : '#FFE07D' })
      );
      innerGlow.position.y = standY + 0.34;
      const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.54, 0.71), gold);
      bandL.position.set(-0.36, standY + 0.26, 0);
      const bandR = bandL.clone();
      bandR.position.x = 0.36;
      const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.06), gold);
      lockPlate.position.set(0, standY + 0.44, 0.35);

      lidPivot = new THREE.Group();
      lidPivot.position.set(0, standY + 0.52, -0.34);
      const lidBox = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.24, 0.7), darkWood);
      lidBox.position.set(0, 0.12, 0.34);
      const lidArch = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.0, 12, 1, false, 0, Math.PI), wood);
      lidArch.rotation.z = Math.PI / 2;
      lidArch.rotation.y = Math.PI / 2;
      lidArch.position.set(0, 0.22, 0.34);
      const lidBandL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.26, 0.73), gold);
      lidBandL.position.set(-0.36, 0.13, 0.34);
      const lidBandR = lidBandL.clone();
      lidBandR.position.x = 0.36;
      lidPivot.add(lidBox, lidArch, lidBandL, lidBandR);
      if (solved) lidPivot.rotation.x = -1.25;

      modelGroup.add(chestBase, innerGlow, bandL, bandR, lockPlate, lidPivot);
      labelY = 1.95;
    } else if (kind === 'charge_circle') {
      // 多人集氣光圈發電機／發表會三合一全息投影底座
      const radius = ((node.radius || 1) + 0.42) * TILE_SIZE * 0.5;
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius * 1.06, 0.1, 32),
        new THREE.MeshLambertMaterial({ color: '#1F2938', emissive: '#10243C', emissiveIntensity: 0.4 })
      );
      pad.position.y = 0.05;
      const hoopA = new THREE.Mesh(
        new THREE.TorusGeometry(0.75, 0.045, 10, 32),
        new THREE.MeshBasicMaterial({ color: '#63D2FF' })
      );
      const hoopB = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.04, 10, 28),
        new THREE.MeshBasicMaterial({ color: '#F4C84C' })
      );
      hoopB.rotation.x = Math.PI / 3;
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshLambertMaterial({ color: '#FFFFFF', emissive: '#438CC8', emissiveIntensity: 0.65 })
      );
      spinGroup = new THREE.Group();
      spinGroup.position.y = 1.45;
      spinGroup.add(hoopA, hoopB, core);
      modelGroup.add(pad, spinGroup);
      labelY = 2.65;
    } else if (kind === 'act_portal') {
      // 幕間大事件／Boss 審判傳送拱門
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.5, 0.22, 28),
        new THREE.MeshLambertMaterial({ color: '#222630' })
      );
      base.position.y = 0.11;
      const gateRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.22, 0.13, 14, 36),
        new THREE.MeshLambertMaterial({ color: '#F4C84C', emissive: '#8A6008', emissiveIntensity: 0.45 })
      );
      gateRing.position.y = 1.5;
      const portalDisc = new THREE.Mesh(
        new THREE.CircleGeometry(1.08, 32),
        new THREE.MeshBasicMaterial({ color: '#438CC8', transparent: true, opacity: 0.34, side: THREE.DoubleSide })
      );
      portalDisc.position.y = 1.5;
      const innerSpinner = new THREE.Mesh(
        new THREE.TorusGeometry(0.86, 0.06, 10, 28),
        new THREE.MeshBasicMaterial({ color: '#8AE4FF' })
      );
      innerSpinner.position.y = 1.5;
      spinGroup = innerSpinner;
      modelGroup.add(base, gateRing, portalDisc, innerSpinner);
      labelY = 3.05;
    } else if (kind === 'branch_door') {
      // 分歧決策雙柱霓虹選擇台
      const pillarMat = new THREE.MeshLambertMaterial({ color: '#2B313D' });
      const glowMat = new THREE.MeshBasicMaterial({ color: id.includes('mac') || id.includes('music') ? '#438CC8' : '#F47742' });
      for (const sx of [-0.72, 0.72]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 0.22), pillarMat);
        col.position.set(sx, 1.1, 0);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.9, 0.25), glowMat);
        strip.position.set(sx, 1.1, 0);
        modelGroup.add(col, strip);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.22, 0.28), pillarMat);
      beam.position.y = 2.28;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), glowMat);
      orb.position.y = 1.35;
      spinGroup = orb;
      modelGroup.add(beam, orb);
      labelY = 2.7;
    } else if (kind === 'easter_egg') {
      // 黃金彩蛋膠囊＋雙環黃銅陀螺儀
      const baseY = addDisplayStand('#F4C84C', 0.68);
      const eggMat = new THREE.MeshLambertMaterial({ color: '#FFD65A', emissive: '#9B6D06', emissiveIntensity: 0.45 });
      const ringMat = new THREE.MeshBasicMaterial({ color: '#FFE9A3' });
      spinGroup = new THREE.Group();
      spinGroup.position.y = baseY + 0.45;
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), eggMat);
      egg.scale.set(1, 1.28, 1);
      const gimbalA = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 8, 24), ringMat);
      const gimbalB = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.03, 8, 24), ringMat);
      gimbalB.rotation.y = Math.PI / 2;
      spinGroup.add(egg, gimbalA, gimbalB);
      modelGroup.add(spinGroup);
      floatBaseY = 0;
      floatAmp = 0.08;
      labelY = 2.05;
    } else if (id.includes('board') || id.includes('hw_garage') || itemId === 'woz_board') {
      // Apple I 裸電路板（翠綠 PCB 板 + 金手指排針 + 6502 晶片 + 銀色電容 + 紅銅走線）
      const baseY = addDisplayStand('#438CC8', 0.72);
      const holder = new THREE.Group();
      holder.position.y = baseY + 0.28;
      holder.rotation.x = -0.42;

      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.05, 0.64),
        new THREE.MeshLambertMaterial({ color: '#1B6F3E', emissive: '#092B18', emissiveIntensity: 0.25 })
      );
      const goldPins = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.056, 0.08),
        new THREE.MeshLambertMaterial({ color: '#F4C84C', emissive: '#755606', emissiveIntensity: 0.35 })
      );
      goldPins.position.set(0, 0, 0.28);
      const cpu = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.07, 0.14),
        new THREE.MeshLambertMaterial({ color: '#1F2329' })
      );
      cpu.position.set(-0.14, 0.05, -0.02);
      const chipMat = new THREE.MeshLambertMaterial({ color: '#272C34' });
      for (let i = 0; i < 4; i++) {
        const ic = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 0.12), chipMat);
        ic.position.set(0.14 + (i % 2) * 0.15, 0.045, -0.15 + Math.floor(i / 2) * 0.18);
        holder.add(ic);
      }
      const capMat = new THREE.MeshLambertMaterial({ color: '#3988C9' });
      for (let j = 0; j < 2; j++) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 10), capMat);
        cap.position.set(-0.26 + j * 0.14, 0.09, -0.2);
        holder.add(cap);
      }
      holder.add(pcb, goldPins, cpu);
      spinGroup = holder;
      modelGroup.add(holder);
      floatAmp = 0.08;
      labelY = 1.95;
    } else if (id.includes('next') || itemId === 'next_cube') {
      // 1988 鎂合金黑盒子 NeXTcube 模型 + WWW 藍色全息環
      const baseY = addDisplayStand('#63E2A8', 0.68);
      const cube = new THREE.Group();
      cube.position.y = baseY + 0.36;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.58, 0.58),
        new THREE.MeshLambertMaterial({ color: '#232833', emissive: '#0B1018' })
      );
      const bezel = new THREE.Mesh(
        new THREE.BoxGeometry(0.61, 0.07, 0.61),
        new THREE.MeshLambertMaterial({ color: '#8FA0B5' })
      );
      bezel.position.y = 0.27;
      const slot = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.05, 0.61),
        new THREE.MeshBasicMaterial({ color: '#63E2A8' })
      );
      slot.position.y = 0.12;
      const holo = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.025, 8, 28),
        new THREE.MeshBasicMaterial({ color: '#58C4FF' })
      );
      holo.rotation.x = Math.PI / 2.6;
      cube.add(body, bezel, slot, holo);
      spinGroup = cube;
      modelGroup.add(cube);
      floatAmp = 0.08;
      labelY = 2.05;
    } else if (id.includes('pixar') || itemId === 'pixar_reel') {
      // 雙黃金電影膠捲盤＋場記板
      const baseY = addDisplayStand('#F47742', 0.68);
      const grp = new THREE.Group();
      grp.position.y = baseY + 0.34;
      const gold = new THREE.MeshLambertMaterial({ color: '#F4C84C', emissive: '#6E4C0A', emissiveIntensity: 0.3 });
      const film = new THREE.MeshLambertMaterial({ color: '#24272F' });
      for (const ox of [-0.2, 0.2]) {
        const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 20), gold);
        outer.rotation.x = Math.PI / 2;
        outer.position.set(ox, 0.12, 0);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.14, 16), film);
        core.rotation.x = Math.PI / 2;
        core.position.set(ox, 0.12, 0);
        grp.add(outer, core);
      }
      const clap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.3, 0.06), film);
      clap.position.set(0, -0.14, 0.1);
      grp.add(clap);
      spinGroup = grp;
      modelGroup.add(grp);
      floatAmp = 0.08;
      labelY = 2.0;
    } else if (id.includes('cube') || itemId === 'g4_cube_lens') {
      // G4 Cube 透明壓克力懸浮晶核
      const baseY = addDisplayStand('#7CC6FE', 0.68);
      const grp = new THREE.Group();
      grp.position.y = baseY + 0.38;
      const shell = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.66, 0.62),
        new THREE.MeshBasicMaterial({ color: '#CBE9FF', transparent: true, opacity: 0.34 })
      );
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(0.64, 0.68, 0.64)),
        new THREE.LineBasicMaterial({ color: '#FFFFFF' })
      );
      const silverCore = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.36, 0.36),
        new THREE.MeshLambertMaterial({ color: '#DDE6F0', emissive: '#3C5975', emissiveIntensity: 0.45 })
      );
      grp.add(shell, wire, silverCore);
      spinGroup = grp;
      modelGroup.add(grp);
      floatAmp = 0.09;
      labelY = 2.05;
    } else if (id.includes('ipod') || itemId === 'ipod_wheel') {
      // 2001 經典純白 iPod＋觸控點擊轉盤 (Click Wheel)＋背光螢幕
      const baseY = addDisplayStand('#F4C84C', 0.68);
      const grp = new THREE.Group();
      grp.position.y = baseY + 0.42;
      const shell = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.72, 0.14),
        new THREE.MeshLambertMaterial({ color: '#F8F9FA', emissive: '#22262E', emissiveIntensity: 0.1 })
      );
      const lcd = new THREE.Mesh(
        new THREE.PlaneGeometry(0.3, 0.22),
        new THREE.MeshBasicMaterial({ color: '#84D2FF' })
      );
      lcd.position.set(0, 0.16, 0.075);
      const wheel = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.04, 10, 24),
        new THREE.MeshLambertMaterial({ color: '#D6DCE3' })
      );
      wheel.position.set(0, -0.15, 0.072);
      const centerBtn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.02, 16),
        new THREE.MeshLambertMaterial({ color: '#FFFFFF' })
      );
      centerBtn.rotation.x = Math.PI / 2;
      centerBtn.position.set(0, -0.15, 0.075);
      grp.add(shell, lcd, wheel, centerBtn);
      spinGroup = grp;
      modelGroup.add(grp);
      floatAmp = 0.09;
      labelY = 2.05;
    } else if (id.includes('touch') || itemId === 'iphone_prototype') {
      // 2007 初代 iPhone 多點觸控玻璃原型機
      const baseY = addDisplayStand('#438CC8', 0.68);
      const grp = new THREE.Group();
      grp.position.y = baseY + 0.44;
      const aluminum = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.82, 0.09),
        new THREE.MeshLambertMaterial({ color: '#BAC2CC' })
      );
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.74, 0.025),
        new THREE.MeshLambertMaterial({ color: '#14171D' })
      );
      glass.position.z = 0.045;
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.35, 0.54),
        new THREE.MeshBasicMaterial({ color: '#4EA8F5' })
      );
      screen.position.set(0, 0.04, 0.062);
      const home = new THREE.Mesh(
        new THREE.TorusGeometry(0.036, 0.008, 8, 18),
        new THREE.MeshBasicMaterial({ color: '#D8DFE8' })
      );
      home.position.set(0, -0.3, 0.062);
      grp.add(aluminum, glass, screen, home);
      spinGroup = grp;
      modelGroup.add(grp);
      floatAmp = 0.09;
      labelY = 2.1;
    } else if (id.includes('2x2')) {
      // 1997 2×2 減法四象限琉璃矩陣板
      const baseY = addDisplayStand('#9C6ADE', 0.68);
      const grp = new THREE.Group();
      grp.position.y = baseY + 0.4;
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.68, 0.06),
        new THREE.MeshLambertMaterial({ color: '#262B35' })
      );
      const qCols = ['#F4C84C', '#438CC8', '#F47742', '#63E2A8'];
      for (let idx = 0; idx < 4; idx++) {
        const qx = idx % 2 === 0 ? -0.17 : 0.17;
        const qy = idx < 2 ? 0.15 : -0.15;
        const qTile = new THREE.Mesh(
          new THREE.BoxGeometry(0.3, 0.26, 0.08),
          new THREE.MeshBasicMaterial({ color: qCols[idx] })
        );
        qTile.position.set(qx, qy, 0);
        grp.add(qTile);
      }
      grp.add(frame);
      spinGroup = grp;
      modelGroup.add(grp);
      floatAmp = 0.08;
      labelY = 2.05;
    } else {
      // 契約訂單／書法手稿／支票／管理檔案（立體羊皮紙卷軸＋紅色火漆印＋金筆／試算板）
      const baseY = addDisplayStand(glowColor, 0.72);
      const grp = new THREE.Group();
      grp.position.y = baseY + 0.3;
      grp.rotation.x = -0.35;

      const sheet = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.06, 0.84),
        new THREE.MeshLambertMaterial({ color: '#FBF2DB', emissive: '#3D3118', emissiveIntensity: 0.18 })
      );
      const seal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.04, 16),
        new THREE.MeshLambertMaterial({ color: '#D95446', emissive: '#6B1C14', emissiveIntensity: 0.28 })
      );
      seal.position.set(0.16, 0.04, 0.22);
      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(0.69, 0.065, 0.09),
        new THREE.MeshLambertMaterial({ color: '#F4C84C' })
      );
      ribbon.position.set(0, 0, 0.22);
      const pen = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.014, 0.56, 8),
        new THREE.MeshLambertMaterial({ color: '#20242B' })
      );
      pen.rotation.z = 0.65;
      pen.rotation.x = Math.PI / 2;
      pen.position.set(-0.14, 0.08, -0.05);
      grp.add(sheet, seal, ribbon, pen);
      spinGroup = grp;
      modelGroup.add(grp);
      floatAmp = 0.08;
      labelY = 1.98;
    }

    root.add(modelGroup);
    return { root, modelGroup, lidPivot, spinGroup, labelY, floatBaseY, floatAmp };
  }

  setHighlightedTarget(targetId) {
    this.highlightedNodeId = targetId || null;
  }

  // 直接用手機畫面點擊座標（NDC -1..+1）做 3D 光線射線偵測，直覺拿取任何桌面與空間物件！
  pickInteractableAt(ndcX, ndcY, maxDistMeters = 22) {
    if (!this.interactableHits.length) return null;
    this._ndc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactableHits, false);
    if (!hits.length) return null;

    const camGridC = this.camera.position.x / TILE_SIZE;
    const camGridR = this.camera.position.z / TILE_SIZE;

    for (const h of hits) {
      if (h.distance > maxDistMeters) continue;
      const meta = h.object?.userData;
      if (!meta) continue;
      if (meta.interactKind === 'node' && meta.node) {
        const ec = meta.node.c + 0.5;
        const er = meta.node.r + 0.5;
        if (this.isOccludedOnGrid(camGridC, camGridR, ec, er)) continue;
        return {
          kind: 'node',
          id: meta.node.id,
          node: meta.node,
          dist: Math.hypot(ec - camGridC, er - camGridR),
          worldPos: h.point.clone(),
        };
      }
      if (meta.interactKind === 'player' && meta.player) {
        const ec = meta.player.c + 0.5;
        const er = meta.player.r + 0.5;
        if (this.isOccludedOnGrid(camGridC, camGridR, ec, er)) continue;
        return {
          kind: 'player',
          id: meta.player.uid,
          player: meta.player,
          dist: Math.hypot(ec - camGridC, er - camGridR),
        };
      }
    }
    return null;
  }

  // 觸發 3D 拾取動畫：若為寶箱先 3D 彈開箱蓋，接著複製該立體物件在鏡頭前旋耀綻放粒子後飛進右下角背包！
  playPickupAnimation(node, opts = {}) {
    if (!node) return;
    const vis = this.nodeVisuals.get(node.id);
    if (vis?.lidPivot) {
      vis.targetLidAngle = -1.92;
    }

    const startX = (node.c + 0.5) * TILE_SIZE;
    const startZ = (node.r + 0.5) * TILE_SIZE;
    let replica = null;

    if (vis?.modelGroup && !vis.isNpc) {
      replica = vis.modelGroup.clone();
      replica.traverse((ch) => {
        if (ch.userData) ch.userData = { ...ch.userData, isSharedClone: true };
      });
    } else {
      const built = this.create3DNodeModel(node, '#F4C84C', false);
      replica = built.modelGroup;
    }

    const fxWrapper = new THREE.Group();
    fxWrapper.userData.isFxWrapper = true;
    fxWrapper.position.set(startX, 0.8, startZ);
    replica.position.set(0, 0, 0);
    fxWrapper.add(replica);
    this.fxGroup.add(fxWrapper);

    // 地面爆發光圈波
    const ringGeo = new THREE.RingGeometry(0.32, 0.48, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#FFD95A',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    const shockRing = new THREE.Mesh(ringGeo, ringMat);
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.position.set(startX, 0.08, startZ);
    this.fxGroup.add(shockRing);

    // 18 顆 3D 金／青閃耀光粒噴泉
    const sparkGeo = new THREE.BoxGeometry(0.085, 0.085, 0.085);
    const particles = [];
    for (let i = 0; i < 18; i++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#FFE26A' : '#63E2A8',
        transparent: true,
        opacity: 1,
      });
      const pm = new THREE.Mesh(sparkGeo, pMat);
      pm.position.set(startX, 0.95, startZ);
      const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 1.6 + Math.random() * 2.2;
      this.fxGroup.add(pm);
      particles.push({
        mesh: pm,
        vx: Math.cos(ang) * spd,
        vy: 2.3 + Math.random() * 2.4,
        vz: Math.sin(ang) * spd,
      });
    }

    this.pickupFxList.push({
      startedAt: performance.now(),
      durationMs: 1050,
      startPos: new THREE.Vector3(startX, 0.85, startZ),
      wrapper: fxWrapper,
      shockRing,
      particles,
      onComplete: opts.onComplete || null,
    });
  }

  updatePickupAnimations(nowPerf) {
    if (!this.pickupFxList.length) return;
    const camForward = this._tmpVecA;
    const camRight = this._tmpVecB;
    const camUp = this._tmpVecC;
    this.camera.getWorldDirection(camForward).normalize();
    camRight.crossVectors(camForward, this.camera.up).normalize();
    camUp.crossVectors(camRight, camForward).normalize();

    for (let i = this.pickupFxList.length - 1; i >= 0; i--) {
      const fx = this.pickupFxList[i];
      const t = Math.min(1, (nowPerf - fx.startedAt) / fx.durationMs);

      // 三段電影感弧線：原位彈起綻放(0..0.32) -> 鏡頭前近距離展示旋轉(0.32..0.72) -> 飛入右下角背包 HUD(0.72..1.0)
      if (t < 0.32) {
        const k = t / 0.32;
        const ease = 1 - Math.pow(1 - k, 3);
        fx.wrapper.position.set(fx.startPos.x, fx.startPos.y + ease * 0.95, fx.startPos.z);
        fx.wrapper.scale.setScalar(1 + ease * 0.32);
        fx.wrapper.rotation.y = k * Math.PI * 1.4;
      } else if (t < 0.72) {
        const k = (t - 0.32) / 0.4;
        const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const pMid = new THREE.Vector3(
          fx.startPos.x,
          fx.startPos.y + 0.95,
          fx.startPos.z
        );
        const showcasePos = this.camera.position.clone()
          .addScaledVector(camForward, 1.65)
          .addScaledVector(camUp, -0.06);
        fx.wrapper.position.lerpVectors(pMid, showcasePos, ease);
        fx.wrapper.scale.setScalar(1.32 - ease * 0.35);
        fx.wrapper.rotation.y += 0.16;
      } else {
        const k = (t - 0.72) / 0.28;
        const ease = k * k;
        const showcasePos = this.camera.position.clone()
          .addScaledVector(camForward, 1.65)
          .addScaledVector(camUp, -0.06);
        const bagPos = this.camera.position.clone()
          .addScaledVector(camForward, 0.95)
          .addScaledVector(camRight, 0.65)
          .addScaledVector(camUp, -0.46);
        fx.wrapper.position.lerpVectors(showcasePos, bagPos, ease);
        fx.wrapper.scale.setScalar(Math.max(0.06, 0.97 * (1 - ease * 0.9)));
        fx.wrapper.rotation.y += 0.24;
      }

      const ringS = 1 + t * 3.8;
      fx.shockRing.scale.set(ringS, ringS, 1);
      fx.shockRing.material.opacity = Math.max(0, 0.92 * (1 - t * 1.45));

      const dtSec = 0.016;
      for (const p of fx.particles) {
        p.vy -= 6.5 * dtSec;
        p.mesh.position.x += p.vx * dtSec;
        p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dtSec);
        p.mesh.position.z += p.vz * dtSec;
        p.mesh.rotation.x += 0.14;
        p.mesh.rotation.y += 0.18;
        p.mesh.material.opacity = Math.max(0, 1 - t * 1.15);
      }

      if (t >= 1) {
        this.fxGroup.remove(fx.wrapper);
        this.fxGroup.remove(fx.shockRing);
        fx.shockRing.geometry.dispose();
        fx.shockRing.material.dispose();
        let disposedSparkGeo = false;
        for (const p of fx.particles) {
          this.fxGroup.remove(p.mesh);
          if (!disposedSparkGeo) {
            p.mesh.geometry.dispose();
            disposedSparkGeo = true;
          }
          p.mesh.material.dispose();
        }
        this.pickupFxList.splice(i, 1);
        fx.onComplete?.();
      }
    }
  }

  syncDynamicEntities(state, me, actDef, waypoint, now) {
    const seenNodes = new Set();
    const hits = [];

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
          new THREE.RingGeometry(ringRadius * 0.74, ringRadius, 28),
          new THREE.MeshBasicMaterial({ color: glowColor, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;
        grp.add(ring);

        // 手機點擊專用的不可見實體碰撞圓柱（手指一點就感應命中）
        const hitCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(isNpc ? 0.78 : 0.88, isNpc ? 0.78 : 0.88, isNpc ? 2.25 : 2.1, 12),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitCyl.position.y = 1.05;
        hitCyl.userData = { interactKind: 'node', interactNodeId: node.id, node };
        grp.add(hitCyl);

        let sprite = null;
        let modelBuilt = null;
        if (isNpc) {
          const spMat = new THREE.SpriteMaterial({
            map: this.getSpriteTexture(
              CHARACTERS[node.speakerId].portraitUrl || CHARACTERS[node.speakerId].chibiUrl
            ),
            transparent: true,
          });
          sprite = new THREE.Sprite(spMat);
          sprite.scale.set(1.95, 1.95, 1);
          sprite.position.y = 1.15;
          grp.add(sprite);
        } else {
          modelBuilt = this.create3DNodeModel(node, glowColor, solved);
          grp.add(modelBuilt.root);
        }

        this.dynamicGroup.add(grp);
        vis = {
          grp,
          ring,
          hitMesh: hitCyl,
          sprite,
          modelGroup: modelBuilt?.modelGroup || null,
          spinGroup: modelBuilt?.spinGroup || null,
          lidPivot: modelBuilt?.lidPivot || null,
          targetLidAngle: solved && modelBuilt?.lidPivot ? -1.45 : 0,
          floatBaseY: modelBuilt?.floatBaseY || 0,
          floatAmp: modelBuilt?.floatAmp || 0,
          labelY: modelBuilt?.labelY || (isNpc ? 2.28 : 2.15),
          baseGlowColor: glowColor,
          isNpc,
          node,
        };
        this.nodeVisuals.set(node.id, vis);
      }

      hits.push(vis.hitMesh);
      const isHighlighted = this.highlightedNodeId === node.id;

      if (vis.isNpc) {
        const ch = CHARACTERS[node.speakerId];
        const frames = ch?.spriteFrames;
        if (Array.isArray(frames) && frames.length) {
          const tex = this.getSpriteTexture(frames[Math.floor(now / 380) % frames.length]);
          if (tex && vis.sprite.material.map !== tex) {
            vis.sprite.material.map = tex;
            vis.sprite.material.needsUpdate = true;
          }
        }
      } else {
        if (vis.lidPivot) {
          const wantLid = solved ? -1.45 : vis.targetLidAngle || 0;
          vis.lidPivot.rotation.x += (wantLid - vis.lidPivot.rotation.x) * 0.14;
        }
        if (vis.spinGroup) {
          vis.spinGroup.rotation.y = now * 0.0014;
          if (vis.floatAmp > 0) {
            if (vis.spinGroup.userData._origY === undefined) {
              vis.spinGroup.userData._origY = vis.spinGroup.position.y;
            }
            vis.spinGroup.position.y = vis.spinGroup.userData._origY + Math.sin(now * 0.0032 + node.c) * vis.floatAmp;
          }
        }
      }

      const ringScale = isHighlighted ? 1.18 + Math.sin(now * 0.01) * 0.07 : 1.0;
      vis.ring.scale.set(ringScale, ringScale, 1);
      vis.ring.material.color.set(isHighlighted ? '#FFF380' : vis.baseGlowColor);
      vis.ring.material.opacity = isHighlighted ? 0.96 : solved && !vis.isNpc ? 0.34 : 0.78;
    }

    for (const [id, vis] of this.nodeVisuals) {
      if (!seenNodes.has(id)) {
        this.dynamicGroup.remove(vis.grp);
        this.nodeVisuals.delete(id);
      }
    }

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
          new THREE.SpriteMaterial({ map: this.getSpriteTexture(roleInfo.chibiUrl), transparent: true })
        );
        sp.scale.set(1.65, 1.65, 1);
        sp.position.y = 0.96;

        const hitCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 0.65, 1.9, 10),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitCyl.position.y = 0.95;
        hitCyl.userData = { interactKind: 'player', interactPlayerUid: p.uid, player: p };

        grp.add(ring, sp, hitCyl);
        this.dynamicGroup.add(grp);
        pv = { grp, ring, sp, hitMesh: hitCyl, curX: wx, curZ: wz, roleId: p.role };
        this.playerVisuals.set(p.uid, pv);
      }

      pv.hitMesh.userData.player = p;
      hits.push(pv.hitMesh);

      if (pv.roleId !== p.role) {
        pv.roleId = p.role;
        pv.sp.material.map = this.getSpriteTexture(roleInfo.chibiUrl);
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

    this.interactableHits = hits;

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

    const rw = Math.max(300, hudWidth || this.canvas.width || 760);
    const rh = Math.max(180, hudHeight || this.canvas.height || 440);
    const targetAspect = rw / rh;
    const pr = this.renderer.getPixelRatio() || 1;
    const targetBufW = Math.round(rw * pr);
    const targetBufH = Math.round(rh * pr);
    if (
      Math.abs(this.camera.aspect - targetAspect) > 0.005 ||
      Math.abs(this.canvas.width - targetBufW) > 2 ||
      Math.abs(this.canvas.height - targetBufH) > 2
    ) {
      this.camera.aspect = targetAspect;
      this.camera.fov = targetAspect >= 1.5 ? 64 : 68;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(rw, rh, false);
    }

    const camX = visC * TILE_SIZE;
    const camZ = visR * TILE_SIZE;
    const camY = 1.64 + bobOffset;
    this.camera.position.set(camX, camY, camZ);
    const lookDist = 10;
    this._lookTarget.set(
      camX + Math.cos(yaw) * Math.cos(pitch) * lookDist,
      camY + Math.sin(pitch) * lookDist,
      camZ + Math.sin(yaw) * Math.cos(pitch) * lookDist
    );
    this.camera.lookAt(this._lookTarget);
    this.camera.updateMatrixWorld();

    this.syncDynamicEntities(state, me, actDef, waypoint, now);
    this.updatePickupAnimations(performance.now());
    this.renderer.render(this.scene, this.camera);

    const projectedEntities = [];
    for (const [nodeId, vis] of this.nodeVisuals) {
      const n = vis.node;
      const ec = n.c + 0.5;
      const er = n.r + 0.5;
      const dist = Math.hypot(ec - visC, er - visR);
      if (dist > 16) continue;
      if (this.isOccludedOnGrid(visC, visR, ec, er)) continue;

      const pt = this.projectToOverlay(ec * TILE_SIZE, vis.labelY, er * TILE_SIZE, visC, visR, yaw, rw, rh);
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
    this.clearGroup(this.skyGroup);
    this.clearGroup(this.worldGroup);
    this.clearGroup(this.dynamicGroup);
    while (this.fxGroup.children.length > 0) this.fxGroup.remove(this.fxGroup.children[0]);
    this.pickupFxList = [];
    this.interactableHits = [];
    this.renderer.dispose();
  }
}
