// 賈伯斯互動 RPG 報告網站｜共用遊戲世界、32×16 大地圖、劇院過場、談判對戰、Weighted 配職與結局資料
// 史料與企管架構改編自：企業家精神 第一組《STEVE JOBS: THE INNOVATION PARADOX》48 頁報告

export const GRID = {
  COLS: 32,
  ROWS: 16,
  CELL: 38,
  OX: 32,
  OY: 58,
  CANVAS_W: 1280,
  CANVAS_H: 720,
};

// 依賈伯斯時期組織真實結構設定的隨機職務比例（40% 硬體工程 / 25% 設計美學 / 20% 商策生態 / 15% 營運治理）
export const ROLE_WEIGHTS = {
  hardware: 0.40,
  design: 0.25,
  strategy: 0.20,
  ops: 0.15,
};

export const ROLES = {
  hardware: {
    id: 'hardware',
    name: '硬體架構師',
    shortTag: '硬體',
    ratioPct: 40,
    color: '#438CC8',
    icon: '⚙',
    iconUrl: '/assets/icons/role_hardware.png',
    chibiUrl: '/assets/characters/chibi_hardware.png',
    archetype: 'Wozniak／工程骨幹（約 40%）',
    desc: '公司人數最多的研發主力：掌管電路精簡、製程良率與底層作業系統，解開「能不能做」的硬核關卡。',
    battleSkills: [
      { id: 'hw_proto', name: '亮出實機原型', desc: '用穩定可運行的硬體證明可行性：說服傷害 28，破盾 1 格', dmg: 28, shieldBreak: 1, delta: { product: 2 } },
      { id: 'hw_yield', name: '製程良率調校', desc: '降低失效率並幫全隊擋下品管質疑：團隊耐受 +4、商業存活 +3', dmg: 12, shieldBreak: 0, delta: { survival: 3, team: 4 } },
    ],
    achievements: [
      { id: 'hw_apple1', title: '車庫零件賒帳單', desc: '在 1976 車庫角落找回 Byte Shop 30 天零件賒帳清單' },
      { id: 'hw_next_cern', title: '黑盒子裡的全球資訊網', desc: '在 NeXT 機房發現 Tim Berners-Lee 寫出首個網頁瀏覽器的記錄' },
      { id: 'hw_touch', title: '多點觸控玻璃測試', desc: '在 2007 舞台後台驗證防刮玻璃與電容觸控專利' },
    ],
  },
  design: {
    id: 'design',
    name: '美學與介面',
    shortTag: '設計',
    ratioPct: 25,
    color: '#F47742',
    icon: '✦',
    iconUrl: '/assets/icons/role_design.png',
    chibiUrl: '/assets/characters/chibi_design.png',
    archetype: 'Reed／Jony Ive 路線（約 25%）',
    desc: '比例遠高於一般科技業的核心靈魂：執著於書法字型、透明工藝與人性化介面，讓科技走入日常。',
    battleSkills: [
      { id: 'ds_craft', name: '極致工藝衝擊', desc: '以打動人心的工業美學壓制對方：說服傷害 34，產品極致 +3', dmg: 34, shieldBreak: 1, delta: { product: 3 } },
      { id: 'ds_empathy', name: '人機直覺共鳴', desc: '化繁為簡讓對手啞口無言：說服傷害 22、團隊士氣 +3', dmg: 22, shieldBreak: 0, delta: { team: 3 } },
    ],
    achievements: [
      { id: 'ds_reed', title: 'Reed 書法課卷軸', desc: '在 1980 總部找回影響 Mac 字型的書法課手寫卷軸（1972）' },
      { id: 'ds_pixar', title: 'RenderMan 光影手稿', desc: '在 Pixar 片廠發現《玩具總動員》早期光影渲染分鏡' },
      { id: 'ds_cube', title: 'G4 Cube 裂紋筆記', desc: '記錄 2000 年 G4 Cube 透明機殼美學與擴充限制的矛盾' },
    ],
  },
  strategy: {
    id: 'strategy',
    name: '商業與生態',
    shortTag: '商策',
    ratioPct: 20,
    color: '#F4C84C',
    icon: '★',
    iconUrl: '/assets/icons/role_strategy.png',
    chibiUrl: '/assets/characters/chibi_strategy.png',
    archetype: 'Jobs／行銷與定價（約 20%）',
    desc: '負責把工程規格翻譯成市場聽得懂的故事、掌握通路預購、價格甜蜜點與內容雙邊平台。',
    battleSkills: [
      { id: 'st_pitch', name: '價值主張翻譯', desc: '把艱澀規格化為震撼金句直擊痛點：說服傷害 32、商業存活 +2', dmg: 32, shieldBreak: 1, delta: { survival: 2 } },
      { id: 'st_flywheel', name: '生態系籌碼談判', desc: '以千萬用戶與內容飛輪施壓：說服傷害 26、全隊下擊增傷', dmg: 26, shieldBreak: 1, buffAllPct: 20, delta: { survival: 2 } },
    ],
    achievements: [
      { id: 'st_visicalc', title: '1979 殺手級試算表', desc: '驗證 VisiCalc 如何讓企業為了軟體爭相買入 Apple II' },
      { id: 'st_think', title: 'Think Different 宣言稿', desc: '在 1997 重整作戰室找出重塑品牌靈魂的原始文案' },
      { id: 'st_ipod', title: '1,000 首歌放進口袋', desc: '把 5GB 硬碟翻譯成消費者瞬間聽懂的千首歌奇蹟（2001）' },
    ],
  },
  ops: {
    id: 'ops',
    name: '營運與治理',
    shortTag: '治理',
    ratioPct: 15,
    color: '#82A391',
    icon: '⚖',
    iconUrl: '/assets/icons/role_ops.png',
    chibiUrl: '/assets/characters/chibi_ops.png',
    archetype: '現金流／董事會防線（約 15%）',
    desc: '公司內最精簡卻最關鍵的煞車與護盾：守住現金流、砍冗餘機型、執行快速停損並在強勢文化中保護團隊。',
    battleSkills: [
      { id: 'op_stoploss', name: '2×2 停損止血防線', desc: '果斷砍掉冗餘成本護住現金：商業存活 +6、團隊耐受 +5、傷害 16', dmg: 16, shieldBreak: 0, delta: { survival: 6, team: 5 } },
      { id: 'op_audit', name: '治理制衡質詢', desc: '以透明財報與制度拆解對手指控：破除 2 格護盾、傷害 20', dmg: 20, shieldBreak: 2, delta: { team: 3 } },
    ],
    achievements: [
      { id: 'op_wayne', title: '$800 風險警示牌', desc: '找出 Ronald Wayne 因擔憂連帶債務兩週退股的歷史檔案' },
      { id: 'op_2x2', title: '2×2 產品線減法白板', desc: '1997 會議室把數十款雜亂機型狠砍成「消費／專業 × 桌機／可攜」' },
      { id: 'op_options', title: '2006 選擇權調查卷宗', desc: '查閱選擇權回溯特別委員會報告，理解治理制度不能僅靠個人魅力' },
    ],
  },
};

export const ROLE_IDS = Object.keys(ROLES);

export const CHARACTERS = {
  jobs_young: {
    id: 'jobs_young',
    name: '年輕時期賈伯斯',
    roleTitle: 'Apple 共同創辦人（1976–1985）',
    color: '#F47742',
    portraitUrl: '/assets/characters/char_jobs_young.png',
    chibiUrl: '/assets/characters/chibi_jobs_young.png',
    spriteFrames: [
      '/assets/characters/jobs_young_f0.png',
      '/assets/characters/jobs_young_f1.png',
      '/assets/characters/jobs_young_f2.png',
      '/assets/characters/jobs_young_f3.png',
    ],
  },
  jobs_keynote: {
    id: 'jobs_keynote',
    name: '發表會時期賈伯斯',
    roleTitle: 'Apple 執行長與平台締造者（1997–2011）',
    color: '#F4C84C',
    portraitUrl: '/assets/characters/char_jobs_keynote.png',
    chibiUrl: '/assets/characters/chibi_jobs_keynote.png',
    spriteFrames: [
      '/assets/characters/jobs_keynote_f0.png',
      '/assets/characters/jobs_keynote_f1.png',
      '/assets/characters/jobs_keynote_f2.png',
      '/assets/characters/jobs_keynote_f3.png',
    ],
  },
  woz: {
    id: 'woz',
    name: 'Steve Wozniak',
    roleTitle: '共同創辦人・硬體傳奇工程師',
    color: '#438CC8',
    portraitUrl: '/assets/characters/char_woz.png',
    chibiUrl: '/assets/characters/chibi_woz.png',
  },
  ive: {
    id: 'ive',
    name: 'Jony Ive',
    roleTitle: '首席工業設計副總裁',
    color: '#F47742',
    portraitUrl: '/assets/characters/char_ive.png',
    chibiUrl: '/assets/characters/chibi_design.png',
  },
  board: {
    id: 'board',
    name: 'Sculley 與董事會',
    roleTitle: 'Apple 制度治理與董事會代表',
    color: '#82A391',
    portraitUrl: '/assets/characters/char_board.png',
    chibiUrl: '/assets/characters/chibi_board.png',
    spriteFrames: [
      '/assets/characters/board_f0.png',
      '/assets/characters/board_f1.png',
      '/assets/characters/board_f2.png',
      '/assets/characters/board_f3.png',
    ],
  },
  gates: {
    id: 'gates',
    name: 'Bill Gates',
    roleTitle: 'Microsoft 執行長・宿敵與救命夥伴',
    color: '#5C9EAD',
    portraitUrl: '/assets/characters/char_gates.png',
    chibiUrl: '/assets/characters/chibi_gates.png',
  },
};

export const SCENES = {
  act1_garage: '/assets/act1_garage_map.jpg',
  act1_boardroom: '/assets/scenes/scene_act1_boardroom.jpg',
  act2_exile: '/assets/act2_exile_map.jpg',
  act2_negotiation: '/assets/scenes/scene_act2_negotiation.jpg',
  act3_gallery: '/assets/act3_keynote_map.jpg',
  act3_keynote: '/assets/scenes/scene_act3_keynote.jpg',
};

// 大螢幕 Google Maps 垂直衛星鳥瞰底圖
export const SAT_MAPS = {
  1: '/assets/sat/sat_act1.jpg',
  2: '/assets/sat/sat_act2.jpg',
  3: '/assets/sat/sat_act3.jpg',
};

// 手機第一人稱多角度眼平實景圖（嚴格 1.6m 水平視角，每個歷史房間依朝向切換不同視角插畫）
export const FP_SCENES = {
  garage: '/assets/fp/fp_garage.jpg',
  garage_bench: '/assets/fp/fp_garage_bench.jpg',
  cupertino: '/assets/fp/fp_cupertino.jpg',
  cupertino_corridor: '/assets/fp/fp_cupertino_corridor.jpg',
  mac_lab: '/assets/fp/fp_mac_lab.jpg',
  mac_whiteboard: '/assets/fp/fp_mac_whiteboard.jpg',
  lisa_lab: '/assets/fp/fp_lisa_lab.jpg',
  lisa_desk: '/assets/fp/fp_lisa_desk.jpg',
  boardroom: '/assets/fp/fp_boardroom.jpg',
  boardroom_side: '/assets/fp/fp_boardroom_side.jpg',
  pixar: '/assets/fp/fp_pixar.jpg',
  pixar_screen: '/assets/fp/fp_pixar_screen.jpg',
  next: '/assets/fp/fp_next.jpg',
  next_server: '/assets/fp/fp_next_server.jpg',
  negotiation: '/assets/fp/fp_negotiation.jpg',
  cube_gallery: '/assets/fp/fp_cube_gallery.jpg',
  ipod_plaza: '/assets/fp/fp_ipod_plaza.jpg',
  itunes_studio: '/assets/fp/fp_itunes_studio.jpg',
  apple_store: '/assets/fp/fp_apple_store.jpg',
  applepark: '/assets/fp/fp_applepark.jpg',
  keynote: '/assets/fp/fp_keynote.jpg',
  keynote_backstage: '/assets/fp/fp_keynote_backstage.jpg',
};

// 雙版本節奏參數：15 分鐘簡報版（預設 6:30 精華錄影）vs 完整深度版
export const GAME_MODES = {
  '15min': {
    id: '15min',
    label: '15 分鐘課堂報告版',
    desc: '系統半強制趨勢推演，第 5 分鐘準時觸發菁英免疫轉折，自動對準 6:30 精華紀錄片！',
    totalSec: 900,
    immunityAtSec: 300,
    directorNudgeSec: 36,
    videoTargetSec: 390,
    actMinLockSec: 28,
    battleRoundMs: 11000,
    voteDurationSec: 20,
  },
  full: {
    id: 'full',
    label: '完整深度探索版',
    desc: '不強制趕場，完整開放多輪心理談判、全區域探索與跨回合股市／法律博弈。',
    totalSec: 3600,
    immunityAtSec: 600,
    directorNudgeSec: 0,
    videoTargetSec: 900,
    actMinLockSec: 45,
    battleRoundMs: 14000,
    voteDurationSec: 25,
  },
};

// 質變級企業槓桿突破曲線（串接蘋果商業里程碑與談判戰火力：依層數遞減 + 技術壁壘＆試錯疊加）
export const LEVERAGE_TIERS = [
  { level: 0, ratePct: 100, costCash: 0, mult: 1.0, title: '車庫草創起步', perk: '基準戰力（1.0x）：在談判與主線中按基本數值發揮' },
  { level: 1, ratePct: 90, costCash: 6, mult: 1.5, title: 'Apple I 實機驗證', perk: '談判說服傷害大幅強化（1.5x）＋帶動主線產品指標成長' },
  { level: 2, ratePct: 82, costCash: 8, mult: 2.0, title: 'Byte Shop 通路預付', perk: '成本減免 25%，估值倍率 2.0x，技術壁壘同步＋1' },
  { level: 3, ratePct: 72, costCash: 10, mult: 2.8, title: 'Apple II 標準化量產', perk: '可抵禦 5 分鐘免疫封鎖，直接對董事會造成 2.8x 說服重擊' },
  { level: 4, ratePct: 62, costCash: 14, mult: 3.8, title: '產業標準話語權', perk: '突破 3.8x：NPC 更重視你的籌碼，開局談判護城河成形' },
  { level: 5, ratePct: 52, costCash: 18, mult: 5.2, title: 'Macintosh 信念溢價', perk: '市場信仰定價權 5.2x，談判戰自動抵銷部分負面反噬' },
  { level: 6, ratePct: 42, costCash: 22, mult: 7.0, title: '現實扭曲突破態', perk: '高階槓桿 7.0x：強勢壓制微軟與董事會質疑' },
  { level: 7, ratePct: 32, costCash: 26, mult: 9.5, title: 'NeXT/iPod 跨時代定義', perk: '9.5x 談判火力橫掃敵方防線，大量抬升全班商品口碑' },
  { level: 8, ratePct: 24, costCash: 32, mult: 13.0, title: '矽谷奇蹟臨界（13x）', perk: '若在 5 分鐘免疫前達成，將直接引爆隱藏《創業者奇蹟事件》' },
  { level: 9, ratePct: 16, costCash: 38, mult: 18.0, title: '雙邊平台資本力場', perk: '18.0x 領域級影響力，重挫對手談判防線' },
  { level: 10, ratePct: 10, costCash: 46, mult: 25.0, title: '《+10 蘋果生態典範》', perk: '25.0x 層數疊加巔峰：定義時代市場基準，全班獲巨大正向紅利' },
];

export const FAIL_FLAVORS = [
  '學錯技術路線：死磕磁光碟機導致產品過時滯銷！',
  '迷戀極端設計：堅持無風扇封閉散熱引發過熱召回災難！',
  '價格脫離群眾：把工程展示機訂成 $9,995 慘賠！',
  '高估市場時機：過度超前投入封閉架構導致現金流劇烈失血！',
  '方向誤判反噬：被短期流行規格誤導，浪費研發資金與團隊信心！',
];

export const ERA_TRENDS = {
  1: {
    id: 'trend_pc_dawn',
    act: 1,
    name: '1976–85 個人電腦黎明期',
    favoredRole: 'hardware',
    desc: '硬體設計壁壘（Tech Moat）與實機展示極為吃香；但若過度依賴口頭承諾，第 5 分鐘起將遭菁英董事免疫抵制！',
  },
  2: {
    id: 'trend_survival_cash',
    act: 2,
    name: '1986–97 開放系統與現金流生存戰',
    favoredRole: 'ops',
    desc: '「畫大餅抗體」全面生效！只講口號傷害歸零，唯有真實技術壁壘、股權談判與 2×2 止血能逆轉局面！',
  },
  3: {
    id: 'trend_platform_flywheel',
    act: 3,
    name: '1998–2008 內容生態與平台閉環期',
    favoredRole: 'strategy',
    desc: '掌握內容定價權與直營體驗者主導市場，但需嚴防正向極端完美主義帶來的供應鏈與治理反噬！',
  },
};

// 串聯時代劇情的 3 檔商業投資標的（隨第 1～3 幕里程碑事件實時連動價格！）
export const STOCK_MARKETS = {
  AAPL: {
    id: 'AAPL',
    name: 'Apple 本業核心股',
    unlockAct: 1,
    hint: '【第1幕起可買】隨 Apple II、微軟和解與 iPod/iPhone 主線進展飆升，買進同步提升董事會股權話語權',
    basePrice: 18,
  },
  NEXT_PIXAR: {
    id: 'NEXT_PIXAR',
    name: 'NeXT / Pixar 創投股',
    unlockAct: 2,
    hint: '【第2幕流亡期解鎖】1986 年創立 NeXT 與投資 Pixar 後掛牌，隨技術壁壘與轉軟回歸併購案大漲',
    basePrice: 12,
  },
  WINTEL_HEDGE: {
    id: 'WINTEL_HEDGE',
    name: '開放陣營避險券',
    unlockAct: 1,
    hint: '【全幕可買】當 Apple 面臨虧損召回或內部衝突時反向上漲的避險部位，用來對沖低谷風險',
    basePrice: 15,
  },
};

export const CORPORATE_LAWS = [
  { id: 'insider_trading', title: 'SEC 內線資訊與利益揭露法', desc: '收受 NPC 私密消息後立刻買賣股票將標記疑似內線交易；被同儕或董事舉報成功將遭凍資 45 秒與罰款！' },
  { id: 'board_quorum', title: '公司治理與董事過半門檻', desc: '關鍵股權轉向與併購決策不能單靠個人蠻力，需多名股東合作湊足股權話語權！' },
  { id: 'nda_compliance', title: '營業秘密與競業規範', desc: '正當授權共享可提升公司壁壘；惡意洩密給對手會引發法律停權警告與新聞快訊公審。' },
];

// 隱藏彩蛋型「稀缺權能」：全場極少數（最多 2～3 位）真正看懂底層商業邏輯／史料秘密／反制NPC謊言的玩家才會意外覺醒，非人人都有！
export const AUTHORITIES = {
  reality_anchor: {
    id: 'reality_anchor',
    name: '現實定錨權能',
    unlockSource: '隱藏彩蛋｜在 5 分鐘免疫後仍建立技術壁壘＋探索史料＋看穿高層言行者覺醒',
    desc: '【隱藏稀缺權能】強制讓本回合商業交鋒穿透對手的「大餅免疫防線」，並提升全員正面影響！',
  },
  think_different: {
    id: 'think_different',
    name: 'Think Different 歸零權',
    unlockSource: '隱藏彩蛋｜兼顧史料理解、零違規紀律與合法團隊合作者覺醒',
    desc: '【隱藏稀缺權能】大幅清零目前累積的負面摩擦反噬陷阱，重洗雙方談判天平！',
  },
  board_veto: {
    id: 'board_veto',
    name: '董事會一票否決權',
    unlockSource: '隱藏彩蛋｜成功抓出並舉報內線違規交易，或兼具史料洞見打破董事困局者覺醒',
    desc: '【隱藏稀缺權能】強制反制董事高壓令或翻轉關鍵治理局勢！',
  },
  single_track_license: {
    id: 'single_track_license',
    name: '$0.99 單曲拆賣授權',
    unlockSource: '隱藏彩蛋｜同時佈局雙邊市場持股＋技術壁壘＋說服關鍵對話者覺醒',
    desc: '【隱藏稀缺權能】發動平台生態紅利，大幅增加現金流並突破封閉標準封鎖！',
  },
};

// 公開可見 NPC 基本檔案（標示與第 1～3 幕劇情的關聯重點；陰暗面鎖死於伺服器後端，絕不外洩！）
export const NPC_PUBLIC_CAST = {
  woz: {
    id: 'woz',
    name: 'Steve Wozniak',
    roleTitle: '共同創辦人・首席硬體架構師',
    actFocus: [1, 2, 3],
    portraitUrl: '/assets/characters/char_woz.png',
    chibiUrl: '/assets/characters/chibi_woz.png',
    publicBio: '重視技術實測與工程純粹度；能協助提升技術壁壘或開啟硬體實驗閘門。',
  },
  board: {
    id: 'board',
    name: 'John Sculley（執行長／董事）',
    roleTitle: '品牌執行長與董事會代表',
    actFocus: [1, 2, 3],
    portraitUrl: '/assets/characters/char_board.png',
    chibiUrl: '/assets/characters/chibi_board.png',
    publicBio: '優雅重制度的行銷戰將，掌管行銷款項與董事會表決席次（小心背地凍結預算）。',
  },
  rock: {
    id: 'rock',
    name: 'Arthur Rock（創投董事）',
    roleTitle: '矽谷早期投資人・合規執法者',
    actFocus: [1, 2, 3],
    portraitUrl: '/assets/characters/char_board.png',
    chibiUrl: '/assets/characters/chibi_ops.png',
    publicBio: '冷靜精算投資報酬與內線法規風險，資金不足或想查違規線索時找他談。',
  },
  gates: {
    id: 'gates',
    name: 'Bill Gates',
    roleTitle: 'Microsoft 執行長・宿敵與 1997 關鍵方',
    actFocus: [2, 3],
    portraitUrl: '/assets/characters/char_gates.png',
    chibiUrl: '/assets/characters/chibi_gates.png',
    publicBio: '第 2 幕世紀談判關鍵對手：握有 1.5 億美元投資與軟體授權籌碼。',
  },
  ive: {
    id: 'ive',
    name: 'Jony Ive',
    roleTitle: '首席工業設計總監・第 3 幕設計靈魂',
    actFocus: [2, 3],
    portraitUrl: '/assets/characters/char_ive.png',
    chibiUrl: '/assets/characters/chibi_design.png',
    publicBio: '第 3 幕重點人物：掌握工藝打磨與停損哲學，但也可能走火入魔過度完美。',
  },
};

export const NPC_ACT_PROMPTS = {
  1: {
    woz: [
      { id: 'topic_garage', text: '這 50 台 Apple I 零件與技術壁壘怎麼解？' },
      { id: 'topic_lisa_mac', text: '做完 Apple II 後，該選 Mac 還是 Lisa？' },
      { id: 'probe_loyalty', text: '私下問：Sculley 跟董事會是不是在盯我們？' },
    ],
    board: [
      { id: 'sync_metrics', text: '拿營運數據與市場計畫跟你談部門資源' },
      { id: 'topic_1985', text: 'Lisa 賣 $9,995 虧損，1985 預算跟職權怎麼妥協？' },
      { id: 'probe_loyalty', text: '你是不是私下想凍結研發、把我們趕出董事會？' },
    ],
    rock: [
      { id: 'sync_metrics', text: '用早期訂單毛利與合規紀錄申請天使資金' },
      { id: 'topic_mechanics', text: '股票買賣、槓桿倍率跟 SEC 稽核要怎麼控管？' },
      { id: 'secret_alliance', text: '我們合作守住紀律，能多撥一筆現金流嗎？' },
    ],
    gates: [
      { id: 'topic_compete', text: '微軟怎麼看 Apple II 與 Macintosh 的競爭？' },
      { id: 'sync_metrics', text: '談軟體授權規模與標準化方向' },
      { id: 'topic_mechanics', text: '我們這局各種數值要怎麼配比較穩？' },
    ],
    ive: [
      { id: 'topic_design', text: '從 Apple III 到 Lisa，工藝與售價該怎麼取捨？' },
      { id: 'sync_metrics', text: '聊極簡美學與直覺體驗的設計細節' },
      { id: 'topic_role', text: '現在地圖跟各職能探索到底要怎麼串起來？' },
    ],
  },
  2: {
    woz: [
      { id: 'topic_next', text: '離開蘋果後，NeXT 黑盒子跟 Pixar 真的能翻身嗎？' },
      { id: 'sync_metrics', text: '討論技術壁壘實測，能先幫我打開下個實驗閘門嗎？' },
      { id: 'probe_loyalty', text: '回到 1997 蘋果，董事會裡到底誰還能信任？' },
    ],
    board: [
      { id: 'topic_next', text: 'FY1997 虧超過十億，董事會為何肯買 NeXT 迎回賈伯斯？' },
      { id: 'sync_metrics', text: '用 2×2 產品線減法財報爭取重整支持' },
      { id: 'secret_alliance', text: '交換董事會關鍵票數，換你支援我們破局' },
    ],
    rock: [
      { id: 'topic_next', text: '怎麼看 Pixar 上市與 NEXT_PIXAR 創投股價值？' },
      { id: 'sync_metrics', text: '公司現金快見底了，請評估過橋融資與停損線' },
      { id: 'topic_msft', text: '1997 我們該接受對手 1.5 億美元還是硬撐到底？' },
    ],
    gates: [
      { id: 'topic_msft', text: '微軟 1.5 億美元配 IE 預設瀏覽器，這合約藏了什麼？' },
      { id: 'sync_metrics', text: '用市佔規模談 5 年 Mac 版 Office 雙贏授權' },
      { id: 'secret_alliance', text: '如果我們先交換讓步條件，你能給什麼資金支援？' },
    ],
    ive: [
      { id: 'topic_design', text: '2×2 大減法後，工藝設計要靠什麼重新喚醒品牌靈魂？' },
      { id: 'sync_metrics', text: '談極簡材質與直覺手感，準備開放設計工藝庫' },
      { id: 'probe_loyalty', text: '高層現在有人在私下反對我們嗎？' },
    ],
  },
  3: {
    woz: [
      { id: 'topic_iphone', text: '從 iPod 千首歌到 2007 iPhone，技術壁壘夠撐住嗎？' },
      { id: 'topic_jobs', text: '回歸後的賈伯斯又極致又高壓，你怎麼評價他？' },
      { id: 'sync_metrics', text: '檢核最終發表會硬體實測，協助我們突破極限' },
    ],
    board: [
      { id: 'topic_jobs', text: '產品大賣但團隊耐受度快爆表、還有選擇權爭議怎麼看？' },
      { id: 'sync_metrics', text: '攤開 App Store 平台營收與現金流談最終共識' },
      { id: 'probe_loyalty', text: '到最後一幕了，你還想在背後投票壓制這條路線嗎？' },
    ],
    rock: [
      { id: 'topic_mechanics', text: '最終結算的「正負雙極悖論」與破產翻車線怎麼判？' },
      { id: 'sync_metrics', text: '檢視目前合規紀律與營收槓桿，確保穩健落地' },
      { id: 'topic_iphone', text: 'G4 Cube 快速停損與 Apple Store 哪個更關鍵？' },
    ],
    gates: [
      { id: 'topic_iphone', text: '面對 iTunes $0.99 與 App Store 閉環生態，微軟怎麼看？' },
      { id: 'sync_metrics', text: '討論跨平台雙邊持股與最終生態共存條件' },
      { id: 'topic_jobs', text: '經過二十年交手，你對賈伯斯最後的評價是什麼？' },
    ],
    ive: [
      { id: 'topic_iphone', text: 'G4 Cube 美得進博物館卻一年內停產，當時為何忍痛割愛？' },
      { id: 'sync_metrics', text: '精雕最後工藝質感，但怎麼防止過度完美反噬成本？' },
      { id: 'secret_alliance', text: '請開放核心工藝參數，我們一起扛下 2007 最終舞台！' },
    ],
  },
};

export function getNpcQuickPrompts(npcId, act = 1) {
  const a = [1, 2, 3].includes(Number(act)) ? Number(act) : 1;
  return NPC_ACT_PROMPTS[a]?.[npcId] || NPC_ACT_PROMPTS[1]?.woz || [];
}

export const NPC_QUICK_OPTIONS = [
  { id: 'sync_metrics', label: '拿數據與互惠條件務實討論' },
  { id: 'vision_pitch', label: '強調「這將徹底改變世界！」大願景' },
  { id: 'probe_loyalty', label: '試探對方：「最近高層是不是有人在暗算我們？」' },
  { id: 'secret_alliance', label: '提議私下交換籌碼與結盟' },
  { id: 'threaten_power', label: '強硬警告對方配合自己的主導權' },
];

// 商業雙極「正負影響悖論」判定（正負非單純輸贏：正極過載反噬 / 負極淬鍊成長 / 正>>負略過負面 / 負>>正略過正面）
export function evaluateDualImpactParadox(posImpact = 0, negCost = 0) {
  const diff = posImpact - negCost;
  const alerts = [];
  let verdict = 'balanced';
  let label = '商業動態平衡｜利弊並陳';
  let skipNegative = false;
  let skipPositive = false;
  let extraNegPenalty = 0;
  let growthBonus = 0;

  if (posImpact >= 85 && negCost < 35) {
    alerts.push('⚠ 正極化過載（完美主義盲點）：極端追求完美誘發定價與過勞反噬，額外產生負面摩擦！');
    extraNegPenalty = 14;
  }
  if (negCost >= 55 && diff > -45) {
    alerts.push('🔥 負極淬鍊覺醒：雖遭遇重創，但從虧損與放逐中學到停損智慧（獲得團隊成長緩衝）！');
    growthBonus = 1;
  }
  if (diff >= 45) {
    verdict = 'dominance_skip_neg';
    label = '🌟 正 ≫ 負｜劃時代優勢直接略過所有負面爭議！';
    skipNegative = true;
    extraNegPenalty = 0;
  } else if (diff <= -45) {
    verdict = 'collapse_skip_pos';
    label = '💥 負 ≫ 正｜結構失血嚴重，市場直接無視再美的產品亮點！';
    skipPositive = true;
  } else if (diff >= 15) {
    verdict = 'positive_lead';
    label = '📈 正面影響領先，但仍背負真實代價需管理';
  } else if (diff <= -15) {
    verdict = 'negative_heavy';
    label = '📉 負面摩擦偏高，必須立刻停損與重整！';
  }

  return { posImpact, negCost, diff, verdict, label, skipNegative, skipPositive, extraNegPenalty, growthBonus, alerts };
}


// 學生手機點選的大螢幕即時角色表演動作
export const PLAYER_ACTIONS = [
  { id: 'pose_speech', label: '演講激情', icon: '⚡', color: '#F47742', shout: 'One More Thing!' },
  { id: 'pose_idea', label: '靈光一閃', icon: '💡', color: '#F4C84C', shout: '有新點子了！' },
  { id: 'pose_rdf', label: '扭曲力場', icon: '🔥', color: '#D95446', shout: '現實扭曲全開！' },
  { id: 'pose_clap', label: '拍手喝采', icon: '👏', color: '#82A391', shout: '這波設計太強！' },
  { id: 'pose_panic', label: '死線崩潰', icon: '🤯', color: '#438CC8', shout: '下週又要重做?!' },
  { id: 'pose_deal', label: '握手結盟', icon: '🤝', color: '#5C9EAD', shout: '達成共識合作！' },
];

function rectCells(c1, r1, c2, r2) {
  const out = [];
  for (let c = c1; c <= c2; c++) {
    for (let r = r1; r <= r2; r++) {
      out.push(`${c},${r}`);
    }
  }
  return out;
}

function buildWalkableSet(baseRects, gateRectsById = {}) {
  const base = new Set();
  for (const [c1, r1, c2, r2] of baseRects) {
    for (const k of rectCells(c1, r1, c2, r2)) base.add(k);
  }
  const gates = {};
  for (const [gid, rects] of Object.entries(gateRectsById)) {
    const s = new Set();
    for (const [c1, r1, c2, r2] of rects) {
      for (const k of rectCells(c1, r1, c2, r2)) s.add(k);
    }
    gates[gid] = s;
  }
  return { base, gates };
}

// 紀錄片電影感多場景分鏡劇場劇本（仿企業家精神紀實敘事 × 關鍵決策分支，依第一組簡報史料編寫）
export const CUTSCENES = {
  cs_act1_intro: {
    id: 'cs_act1_intro',
    badge: 'EP.1 紀錄短片｜1976 洛斯阿托斯車庫的誕生',
    sceneUrl: FP_SCENES.garage,
    autoAdvanceMs: 5400,
    steps: [
      {
        yearTag: '1976 SPRING · LOS ALTOS GARAGE',
        headline: '賣掉福斯露營車與計算機的 $1,300 豪賭',
        sceneUrl: FP_SCENES.garage,
        speaker: 'jobs_young',
        cast: ['jobs_young', 'woz'],
        activePos: 'left',
        mood: '🎬',
        text: '1976 年春天，沒有富豪撐腰、沒有風投機構——Steve 賣掉福斯箱型車、Woz 賣掉 HP-65 計算機，只為了在車庫籌出 1,300 美元創業本金。',
      },
      {
        yearTag: '1976 · HARDWARE PROTOTYPE',
        headline: '把技術玩具變成真實產品的瞬間',
        sceneUrl: FP_SCENES.garage_bench,
        speaker: 'woz',
        cast: ['jobs_young', 'woz'],
        activePos: 'right',
        mood: '💡',
        text: 'Wozniak 把 Apple I 精簡到僅剩幾十顆晶片，原本只想帶去「家釀電腦俱樂部」跟同好分享電路浪漫，沒想過要開公司。',
      },
      {
        yearTag: '1976.07 · BYTE SHOP $500×50',
        headline: '「我要能插電就用的完整電腦！」',
        sceneUrl: SCENES.act1_garage,
        speaker: 'jobs_young',
        cast: ['jobs_young', 'woz'],
        activePos: 'left',
        mood: '🔥',
        text: '直到電腦店老闆 Paul Terrell 開出 50 台、每台 $500 的訂單——但他拒絕裸露電路板！這逼出了蘋果一輩子的鐵律：把門檻降到一般人跨得過！',
      },
      {
        yearTag: '1976 · CREDIT & EXECUTION',
        headline: '靠訂單換取 30 天零件賒帳期限',
        sceneUrl: FP_SCENES.cupertino,
        speaker: 'jobs_young',
        cast: ['jobs_young', 'woz'],
        activePos: 'left',
        mood: '📈',
        text: '手裡沒現金，兩人拿著 Byte Shop 預購單走進電子零件批發商，硬生生談出 30 天賒帳期限，硬體與商業第一次在車庫形成正循環！',
      },
      {
        yearTag: 'MISSION START · 團隊協作開門',
        headline: '四部門就位：拼裝 Apple II 原型推開總部',
        sceneUrl: FP_SCENES.garage_bench,
        speaker: 'woz',
        cast: ['jobs_young', 'woz'],
        activePos: 'right',
        mood: '⚙',
        text: '現在換全班接棒！請【硬體組】拾取電路板、【商策組】取回 50 台訂單，在車庫中央組裝檯會合——別忘了順手強化技術壁壘與股權布局！',
      },
    ],
  },

  cs_act1_apple2: {
    id: 'cs_act1_apple2',
    badge: 'EP.2 紀實章節｜Apple II 奇蹟與 Apple III 的品質警鐘',
    sceneUrl: FP_SCENES.cupertino,
    autoAdvanceMs: 5400,
    steps: [
      {
        yearTag: '1977–1980 · APPLE II & IPO',
        headline: '一體化商品 × VisiCalc 引爆商業帝國',
        sceneUrl: FP_SCENES.cupertino,
        speaker: 'jobs_young',
        cast: ['jobs_young', 'woz', 'board'],
        activePos: 'left',
        mood: '✨',
        text: 'Apple II 擺脫工程師玩具形象，憑米色塑料外殼、彩色輸出與殺手應用 VisiCalc 試算表橫掃全美，帶領蘋果在 1980 年締造世紀 IPO 上市神話！',
      },
      {
        yearTag: '1980 · OVER-ENGINEERING CRISIS',
        headline: '「無風扇美學」遇上多方需求膨脹',
        sceneUrl: FP_SCENES.applepark,
        speaker: 'woz',
        cast: ['jobs_young', 'woz', 'board'],
        activePos: 'right',
        mood: '⚠️',
        text: '然而急著搶攻商用辦公室的 Apple III 卻成了反面教材：各部門硬塞規格、又堅持不裝散熱風扇，晶片高溫甚至熱脹冷縮到從主機板彈飛！',
      },
      {
        yearTag: '1980 · 14,000 UNITS RECALLED',
        headline: '品質未穩前搶快，代價是 14,000 台全面召回',
        sceneUrl: FP_SCENES.cupertino_corridor,
        speaker: 'board',
        cast: ['jobs_young', 'woz', 'board'],
        activePos: 'right',
        mood: '📉',
        text: '沒有真正測試完畢便倉促上市，首批約 14,000 台機器被迫全面召回，徹底重創蘋果在商用企業市場的口碑與信任！',
      },
      {
        yearTag: '1980 · GARAGE SEALED FOREVER 🔒',
        headline: '舊車庫時代落幕：從草創海盜邁入百億企業',
        sceneUrl: SCENES.act1_garage,
        speaker: 'board',
        cast: ['jobs_young', 'board'],
        activePos: 'right',
        mood: '🔒',
        text: '洛斯阿托斯車庫的鐵門永久降下（地圖已鎖閉）。隨著組織極速膨脹，一個核心矛盾已經浮現：全班要靠制度品管還是個人意志往前衝？',
      },
      {
        yearTag: 'DECISION · 營運與治理關鍵拍板',
        headline: 'Apple III 召回風波前的最後兩週抉擇',
        sceneUrl: FP_SCENES.boardroom_side,
        speaker: 'board',
        cast: ['jobs_young', 'board'],
        activePos: 'right',
        mood: '⚖',
        text: '【營運與治理決斷】Apple III 距離公開出貨僅剩兩週，良率測試仍亮紅燈！你是營運治理團隊，此刻你要踩煞車延後出貨，還是壓死線照賣？',
        promptRole: 'ops',
        choices: [
          {
            id: 'halt',
            label: 'A｜延後出貨重新檢驗散熱與良率（守住品質，承受短期延宕）',
            replySpeaker: 'board',
            replyText: '治理團隊果斷踩煞車！雖承受外部延期批評，卻免除了 14,000 台召回災難與團隊信任崩盤。',
            delta: { product: 2, survival: 6, team: 6 },
          },
          {
            id: 'ship',
            label: 'B｜壓緊死線照常出貨，靠團隊事後補救（搶市場時機）',
            replySpeaker: 'jobs_young',
            replyText: '歷史重演：14,000 台全數召回！品質沒過關前搶快，不僅燒掉現金也賠上商務信賴。',
            delta: { product: -2, survival: -6, team: -4 },
          },
        ],
      },
    ],
  },

  cs_act1_boardroom: {
    id: 'cs_act1_boardroom',
    badge: 'EP.3 紀實衝突｜1985 Lisa、海盜旗與董事會決裂',
    sceneUrl: SCENES.act1_boardroom,
    autoAdvanceMs: 5300,
    onFinish: { type: 'start_battle', battleId: 'battle_act1' },
    steps: [
      {
        yearTag: '1983 · LISA $9,995 LESSON',
        headline: '「藝術很美，但顧客根本買不下手」',
        sceneUrl: FP_SCENES.lisa_desk,
        speaker: 'board',
        cast: ['jobs_young', 'board'],
        activePos: 'right',
        mood: '💎',
        text: '1983 年的 Lisa 率先把圖形介面與滑鼠帶給大眾，卻開出 $9,995 美金的天價，加上軟體匱乏，最終慘賠滯銷——設計價值並不等於顧客價值。',
      },
      {
        yearTag: '1984 · MACINTOSH PIRATE FLAG',
        headline: '當海盜比當海軍更酷：Real artists ship!',
        sceneUrl: FP_SCENES.mac_lab,
        speaker: 'jobs_young',
        cast: ['jobs_young', 'board'],
        activePos: 'left',
        mood: '🏴‍☠️',
        text: '隔年賈伯斯把售價壓到 $2,495 推出 Macintosh，在研發屋頂升起海盜旗，寫下《1984》神級廣告與無襯線字型革命！',
      },
      {
        yearTag: '1984–1985 · THE BURNOUT TOLL',
        headline: '現實扭曲力場的另一面：無休止的推翻與苛責',
        sceneUrl: FP_SCENES.mac_whiteboard,
        speaker: 'board',
        cast: ['jobs_young', 'board'],
        activePos: 'right',
        mood: '💢',
        text: '但海盜作風也帶來巨大組織撕裂：半夜推翻工程架構、把大公司舊部門貶為庸才，而 Mac 後期在企業市場仍不敵開放標準的 IBM PC。',
      },
      {
        yearTag: '1985.05 · BOARDROOM SHOWDOWN',
        headline: '「你只想賣糖水，還是跟我一起改變世界？」的代價',
        sceneUrl: FP_SCENES.boardroom_side,
        speaker: 'jobs_young',
        cast: ['jobs_young', 'board'],
        activePos: 'left',
        mood: '🔥',
        text: '兩年前親自請進門的百事可樂總裁 John Sculley，此刻已掌握董事會多數票源。願景狂熱 vs 企業制度，終於迎來正面交鋒！',
      },
      {
        yearTag: 'ACT 1 BOSS · 1985 董事會攻防戰',
        headline: '攤出你的股權、協作與技術壁壘籌碼！',
        sceneUrl: SCENES.act1_boardroom,
        speaker: 'board',
        cast: ['jobs_young', 'board'],
        activePos: 'right',
        mood: '⚔',
        text: '董事會會議室大門深鎖！全班同學，準備用手機發動【職能談判技】與【稀缺道具卡】，迎接第一幕 1985 權力對決！',
      },
    ],
  },

  cs_act2_intro: {
    id: 'cs_act2_intro',
    badge: 'EP.4 紀實轉折｜1986–1995 流亡荒野：Pixar × NeXT',
    sceneUrl: FP_SCENES.pixar,
    autoAdvanceMs: 5400,
    steps: [
      {
        yearTag: '1985 · EXILED AT AGE 30',
        headline: '「被自己親手創辦的公司趕走，是我遇過最苦卻最好的藥」',
        sceneUrl: FP_SCENES.boardroom,
        speaker: 'jobs_young',
        cast: ['jobs_young', 'woz'],
        activePos: 'left',
        mood: '💬',
        text: '1985 年 30 歲失去實權辭職時，全矽谷都以為賈伯斯的傳奇已經結束。他在憤怒與恥辱之中拋售幾乎所有蘋果股票，試圖重新證明自己。',
      },
      {
        yearTag: '1986 · THE $10M PIXAR BET',
        headline: '沒有電影公司相信電腦能講出動人故事',
        sceneUrl: FP_SCENES.pixar,
        speaker: 'jobs_young',
        cast: ['jobs_young', 'woz'],
        activePos: 'left',
        mood: '🎬',
        text: '1986 年他掏出 1,000 萬美元買下喬治盧卡斯的電腦圖形部門，創立 Pixar。但接下來整整十年不斷燒錢虧損，一度差點耗光他的個人積蓄！',
      },
      {
        yearTag: '1995 · TOY STORY MIRACLE',
        headline: '世界第一部全電腦動畫長片點亮奧斯卡與華爾街',
        sceneUrl: FP_SCENES.pixar_screen,
        speaker: 'woz',
        cast: ['jobs_young', 'woz'],
        activePos: 'right',
        mood: '🌟',
        text: '熬過十年低谷，1995 年《玩具總動員》橫掃全球並於同週上市估值暴衝（2006 年更以 74 億美元併入迪士尼），證實長線投入與故事力量的複利！',
      },
      {
        yearTag: '1988–1990 · NEXT CUBE & THE WEB',
        headline: '定價 $6,500 賣不動，卻寫出世界第一個瀏覽器',
        sceneUrl: FP_SCENES.next,
        speaker: 'woz',
        cast: ['jobs_young', 'woz'],
        activePos: 'right',
        mood: '🌐',
        text: '另一頭的 NeXT 黑色工作站同樣曲高和寡——但歐洲 CERN 物理學家 Tim Berners-Lee 正是在 NeXT 主機上寫出全球第一個 WorldWideWeb 瀏覽器！',
      },
      {
        yearTag: 'ACT 2 INSIGHT · 產品失敗 ≠ 能力失敗',
        headline: '第 2 幕股市（NeXT / Pixar）正式掛牌解鎖！',
        sceneUrl: FP_SCENES.next_server,
        speaker: 'woz',
        cast: ['jobs_young', 'woz'],
        activePos: 'right',
        mood: '⚡',
        text: '失敗產品累積下的系統建築師底蘊，終將成下一段傳奇的基石！快進 Pixar 破解投資謎題，再到 NeXT 集氣陣啟動 4.27 億回歸案吧！',
      },
    ],
  },

  cs_act2_next: {
    id: 'cs_act2_next',
    badge: 'EP.5 紀實歸來｜1993 棄硬轉軟 × 1997 4.27億收購與大減法',
    sceneUrl: FP_SCENES.next_server,
    autoAdvanceMs: 5300,
    steps: [
      {
        yearTag: '1993 · PIVOT TO SOFTWARE',
        headline: '痛苦但清醒的轉彎：關掉虧損的 NeXT 硬體產線',
        sceneUrl: FP_SCENES.next_server,
        speaker: 'jobs_keynote',
        cast: ['jobs_keynote', 'board'],
        activePos: 'left',
        mood: '✨',
        text: '經歷近八年燒錢挫敗，1993 年他忍痛關掉心愛的 NeXT 電腦工廠，轉為純粹販賣穩定且領先時代的 NeXTSTEP 軟體作業系統。',
      },
      {
        yearTag: 'FY1996 – FY1997 · -18.6 BILLION LOSS',
        headline: '蘋果兩年虧掉 18.6 億美元，距離倒閉不到 90 天',
        sceneUrl: FP_SCENES.cupertino_corridor,
        speaker: 'board',
        cast: ['jobs_keynote', 'board'],
        activePos: 'right',
        mood: '📉',
        text: '與此同時，蘋果自身陷入 FY1996 虧 8.16 億、FY1997 再虧 10.45 億的地獄黑洞——上百種產品互相殘殺、找不到主軸與市場信心。',
      },
      {
        yearTag: '1997 · $427M ACQUISITION',
        headline: '為了拯救瀕死作業系統，蘋果 4.27 億買回創辦人',
        sceneUrl: SCENES.act2_exile,
        speaker: 'jobs_keynote',
        cast: ['jobs_keynote', 'board'],
        activePos: 'left',
        mood: '🔥',
        text: '1997 年蘋果以 4.27 億美元收購 NeXT（為日後 macOS 與 iOS 奠定骨幹）。換上黑色高領衫的賈伯斯正式坐回臨時執行長座位！',
      },
      {
        yearTag: '1997 · THE 2×2 PRODUCT MATRIX',
        headline: '白板四宮格：拿掉七成混亂產品，先活下來再談偉大',
        sceneUrl: FP_SCENES.mac_whiteboard,
        speaker: 'jobs_keynote',
        cast: ['jobs_keynote', 'board'],
        activePos: 'left',
        mood: '✂',
        text: '（NeXT 實驗室鎖閉 🔒）他拿起白板筆狠砍七成繁雜型號，只留「消費／專業 × 桌機／可攜」四格矩陣——但眼前缺的仍是立即救命的現金與軟體承諾！',
      },
    ],
  },

  cs_act2_gates: {
    id: 'cs_act2_gates',
    badge: 'EP.6 紀實對決｜1997.08.06 Macworld × 微軟 1.5 億生死局',
    sceneUrl: FP_SCENES.negotiation,
    autoAdvanceMs: 5400,
    onFinish: { type: 'start_battle', battleId: 'battle_act2' },
    steps: [
      {
        yearTag: '1997.08.06 · BOSTON MACWORLD',
        headline: '當死對頭 Bill Gates 出現在蘋果舞台大螢幕上',
        sceneUrl: FP_SCENES.applepark,
        speaker: 'jobs_keynote',
        cast: ['jobs_keynote', 'gates'],
        activePos: 'left',
        mood: '⚡',
        text: '在萬名蘋果忠誠支持者眼前，螢幕卻連線給他們恨了十幾年的對手——微軟創辦人 Bill Gates。「我們必須放下只有微軟輸、蘋果才贏的老派想法！」',
      },
      {
        yearTag: '1997 · $150M NON-VOTING STOCK',
        headline: '1.5 億美元入股 ＋ 承諾繼續開發 5 年 Mac Office',
        sceneUrl: FP_SCENES.negotiation,
        speaker: 'gates',
        cast: ['jobs_keynote', 'gates'],
        activePos: 'right',
        mood: '📜',
        text: 'Bill Gates 拋出條件：微軟出資 1.5 億美元買下無投票權 Apple 股份、並保障五年 Office 相容更新——這筆資金訊號是華爾街最想聽的定心丸。',
      },
      {
        yearTag: '1997 · IE & PATENT SETTLEMENT',
        headline: '沒有免費的救命錢：撤回專利官司並預載 IE',
        sceneUrl: SCENES.act2_negotiation,
        speaker: 'gates',
        cast: ['jobs_keynote', 'gates'],
        activePos: 'right',
        mood: '⚖',
        text: '但微軟也要實質籌碼：蘋果必須撤消多年侵權官司、讓 Internet Explorer 成為 Mac 預設瀏覽器。生存先於面子的考驗此刻開始！',
      },
      {
        yearTag: 'ACT 2 BOSS · 1997 世紀生死談判',
        headline: '看穿開放生態免疫條款，替瀕危蘋果談出一線生機！',
        sceneUrl: SCENES.act2_negotiation,
        speaker: 'jobs_keynote',
        cast: ['jobs_keynote', 'gates'],
        activePos: 'left',
        mood: '⚔',
        text: '切記：Bill Gates 對純口號與單點硬體炫耀免疫！唯有務實停損、雙邊生態與技術壁壘能壓下這局——全班準備迎戰！',
      },
    ],
  },

  cs_act3_stoploss: {
    id: 'cs_act3_stoploss',
    badge: 'EP.7 紀實進化｜2000–2001 G4 Cube 快速停損與零售奇蹟',
    sceneUrl: FP_SCENES.cube_gallery,
    autoAdvanceMs: 5400,
    steps: [
      {
        yearTag: '2000 · POWER MAC G4 CUBE',
        headline: '美進現代藝術博物館，卻走不進顧客的書桌',
        sceneUrl: FP_SCENES.cube_gallery,
        speaker: 'ive',
        cast: ['ive', 'jobs_keynote'],
        activePos: 'left',
        mood: '🧊',
        text: '2000 年，回歸後與首席設計師 Jony Ive 聯手端出無風扇透明壓克力主機 G4 Cube——它像雕塑品般懸浮於空氣中，震撼全球工業設計界！',
      },
      {
        yearTag: '2000–2001 · VALUE MISMATCH',
        headline: '沒有 PCI 擴充、溢價高、透明外殼出現發絲微裂紋',
        sceneUrl: FP_SCENES.apple_store,
        speaker: 'jobs_keynote',
        cast: ['ive', 'jobs_keynote'],
        activePos: 'right',
        mood: '💎',
        text: '但顧客很快給出冷酷答案：它比普通專業主機貴、擴充受限，價格門檻讓銷量不到預期三分之一。歷史會重演 1983 年的 Lisa 悲劇嗎？',
      },
      {
        yearTag: '2001 · FAST STOP-LOSS EVOLUTION',
        headline: '不再拖泥帶水：不到一年宣佈「無限期停產」',
        sceneUrl: FP_SCENES.ipod_plaza,
        speaker: 'jobs_keynote',
        cast: ['ive', 'jobs_keynote'],
        activePos: 'right',
        mood: '✂',
        text: '這一次，賈伯斯展現了比八零年代最大的不同——他沒有為了面子硬撐數年，而是於 2001 年 7 月果斷無限期停產 Cube，把全軍資源轉進 iPod 與直營店！',
      },
      {
        yearTag: 'DECISION · 美學與介面關鍵拍板',
        headline: '設計靈魂 vs 顧客市場止血：設計組必須親自表態',
        sceneUrl: FP_SCENES.cube_gallery,
        speaker: 'ive',
        cast: ['ive', 'jobs_keynote'],
        activePos: 'left',
        mood: '❓',
        text: '【設計組實時決斷】G4 Cube 是你們傾注心血的作品，但銷售持續失血，旁邊的隨身數位音樂原型卻正等著人力！你們願意親手停掉自己的心血嗎？',
        promptRole: 'design',
        choices: [
          {
            id: 'cut',
            label: 'A｜忍痛在不到一年內「無限期停產」Cube，把工程與美學轉投 iPod！',
            replySpeaker: 'jobs_keynote',
            replyText: '這才是真正成熟的革新者：「設計價值 ≠ 顧客價值」，看錯市場就用最快速度停損止血！',
            delta: { product: 4, survival: 12, team: 4 },
          },
          {
            id: 'hold',
            label: 'B｜再砸兩億預算與降價促銷硬撐，守住設計大師的完美面子',
            replySpeaker: 'ive',
            replyText: '雖然短暫撐住美術品光環，卻耗光現金流並拖垮隨後 iPod 問世的黃金時間窗口……',
            delta: { product: 6, survival: -10, team: -3 },
          },
        ],
      },
    ],
  },

  cs_act3_boss: {
    id: 'cs_act3_boss',
    badge: 'EP.8 終極章節｜2001–2011 平台帝國與「創新悖論」審判',
    sceneUrl: FP_SCENES.keynote,
    autoAdvanceMs: 5400,
    onFinish: { type: 'start_battle', battleId: 'battle_act3' },
    steps: [
      {
        yearTag: '2001 · VALUE TRANSLATION × APPLE STORE',
        headline: '把「5GB 硬碟」翻譯成「把 1,000 首歌放進口袋」',
        sceneUrl: FP_SCENES.ipod_plaza,
        speaker: 'jobs_keynote',
        cast: ['jobs_keynote', 'ive'],
        activePos: 'left',
        mood: '🎧',
        text: '2001 年兩件不被看好的事同一年爆紅：不講技術參數、改講「口袋裡的 1,000 首歌」的 iPod，以及控制完整體驗成為坪效之王的 Apple Store 直營店！',
      },
      {
        yearTag: '2003–2008 · ITUNES & APP STORE FLYWHEEL',
        headline: '一首 $0.99 合法單曲 × App Store 三天千萬下載',
        sceneUrl: FP_SCENES.itunes_studio,
        speaker: 'ive',
        cast: ['jobs_keynote', 'ive', 'board'],
        activePos: 'center',
        mood: '🌐',
        text: '2003 年 iTunes Store 終結盜版僵局；2007 年 iPhone 融合寬螢幕音樂、手機與網路裝置；2008 年 App Store 上線三天破千萬下載，雙邊生態飛輪就此轉動！',
      },
      {
        yearTag: '2006–2011 · THE SHADOW SIDE',
        headline: '「讓我成功的特質，也正是帶來代價的特質」',
        sceneUrl: FP_SCENES.keynote_backstage,
        speaker: 'board',
        cast: ['jobs_keynote', 'ive', 'board'],
        activePos: 'right',
        mood: '⚖',
        text: '然而璀璨發表會的陰影從未遠去：2006 年股票選擇權回溯治理爭議、半夜重改規格的高壓文化，把團隊與制度一次次逼上懸崖！',
      },
      {
        yearTag: 'THE INNOVATION PARADOX · 雙極過載審判',
        headline: '正極太滿會觸發完美反噬，唯有正負兼治才能掌舵！',
        sceneUrl: SCENES.act3_keynote,
        speaker: 'jobs_keynote',
        cast: ['jobs_keynote', 'ive', 'board'],
        activePos: 'left',
        mood: '⚡',
        text: '這正是我們報告的核心命題：《Steve Jobs: The Innovation Paradox》。現在雙階段終極 BOSS 降臨——考驗你們有沒有學會真正的平衡之道！',
      },
    ],
  },
};

// 三大「談判／糾紛對戰」Boss（支援全班回合出招、背包道具破盾／回血、第 3 幕雙階段變身）
export const BATTLES = {
  battle_act1: {
    id: 'battle_act1',
    act: 1,
    bossId: 'board',
    bossName: 'John Sculley ＆ 蘋果董事會',
    bossTitle: '第一幕商業談判｜1985 董事會權力與預算攻防',
    sceneUrl: SCENES.act1_boardroom,
    maxHp: 320,
    maxShield: 2,
    weakRole: 'design',
    plunderAuthority: 'board_veto',
    immunityLabel: '財報免疫：純粹喊口號與無根據大餅從第 5 分鐘起遭董事會視為無效！',
    phases: [
      {
        name: '制度與財報質問',
        thresholdHpPct: 100,
        bossSkills: [
          { name: '財報虧損質詢', text: '「Mac 延遲交貨、Lisa 滯銷 $9,995，現金正快速流失！」', teamDelta: -5, survivalDelta: -6 },
          { name: '董事會凍結預算', text: '「沒有營運紀律，不准再開高規格新產線！」', teamDelta: -7, survivalDelta: -4 },
        ],
      },
    ],
    victoryBeat: {
      badge: '1985 董事會談判攻防完成',
      title: '雙方攤牌結束，交由全班進行歷史分歧投票！',
      detail: '你們已充分看見創辦人極致理想與董事會制度的衝突——現在請全班為 1985 年的蘋果做出關鍵選擇！',
      speakerId: 'board',
    },
    onWin: { type: 'open_vote' },
  },

  battle_act2: {
    id: 'battle_act2',
    act: 2,
    bossId: 'gates',
    bossName: 'Bill Gates ＆ Microsoft 談判團',
    bossTitle: '第二幕生死談判｜1997.08.06 微軟 1.5 億美元商業局',
    sceneUrl: SCENES.act2_negotiation,
    maxHp: 420,
    maxShield: 3,
    weakRole: 'strategy',
    plunderAuthority: 'single_track_license',
    immunityLabel: '開放生態免疫：Bill Gates 對「單點規格炫耀」完全免疫，必須用生態條件與停損止血突破！',
    phases: [
      {
        name: '專利與 IE 條款施壓',
        thresholdHpPct: 100,
        bossSkills: [
          { name: 'Office 斷供威脅', text: '「沒有 Mac 版 Office，企業與學生還會留著你們嗎？」', teamDelta: -5, survivalDelta: -7 },
          { name: '預設瀏覽器強硬要求', text: '「想拿 1.5 億美元和解金，IE 就必須進駐每一台 Mac！」', teamDelta: -4, survivalDelta: -8 },
        ],
      },
    ],
    victoryBeat: {
      badge: '1997 世紀談判桌面交鋒結束',
      title: '籌碼已全數擺上檯面，進入全班生死抉擇！',
      detail: 'Microsft 的 1.5 億能立刻止血，但也代表向最大對手讓步；先求活下去還是寧死捍衛自主？',
      speakerId: 'gates',
    },
    onWin: { type: 'open_vote' },
  },

  battle_act3: {
    id: 'battle_act3',
    act: 3,
    bossId: 'jobs_keynote',
    bossName: '現實扭曲力場・巔峰賈伯斯體制',
    bossTitle: '終極雙極商業審判｜STEVE JOBS: THE INNOVATION PARADOX',
    sceneUrl: SCENES.act3_keynote,
    maxHp: 560,
    maxShield: 3,
    weakRole: 'ops',
    plunderAuthority: 'reality_anchor',
    immunityLabel: '創新悖論審判：正極太滿會觸發過度完美反噬，唯有正負兼治與生態籌碼能主宰舞台！',
    phases: [
      {
        name: 'Phase 1｜絕對完美與現實扭曲力場',
        thresholdHpPct: 100,
        bossSkills: [
          { name: '「這簡直是一坨垃圾！」重工令', text: '半夜打電話推翻數週成果，要求重改圓角與開機秒數！', teamDelta: -8, survivalDelta: -3 },
          { name: '不可能的發表會死線', text: '「明年一月舞台上我就要展示，做不到就換掉你！」', teamDelta: -7, survivalDelta: -4 },
        ],
      },
      {
        name: 'Phase 2｜《創新悖論》雙面覺醒',
        thresholdHpPct: 50,
        transformText: '⚡ BOSS 狂暴覺醒！「讓我成功的偏執，也正是摧毀組織耐受的根源——你們能駕馭這份創新悖論嗎？！」',
        bossNameOverride: '創新悖論審判體・雙面賈伯斯',
        shieldRestore: 2,
        bossSkills: [
          { name: '2006 選擇權與治理衝擊', text: '個人威信壓過制度制衡，外界評議放大所有管理爭議！', teamDelta: -9, survivalDelta: -6 },
          { name: '設計極致過載風暴', text: '極致追求吞噬市場定價與員工心理安全，正反矛盾全面引爆！', teamDelta: -7, survivalDelta: -7 },
        ],
      },
    ],
    victoryBeat: {
      badge: '終極創新悖論突破！',
      title: '你們親手拆解了完美與治理的矛盾，迎接最終回答！',
      detail: '經歷三幕起落與雙階段對戰，現在回答第一組報告 P36 的終極提問：你願意加入這樣的團隊嗎？',
      speakerId: 'jobs_keynote',
    },
    onWin: { type: 'open_vote' },
  },
};

export const ACTS = {
  1: {
    id: 1,
    code: 'ACT 01',
    title: '第一幕｜車庫起飛與初次墜落',
    years: '1976 – 1985',
    subtitle: '從 Los Altos 車庫到 Apple II、分歧支線（Mac 海盜旗 vs Lisa），直面 1985 董事會交鋒',
    mapImage: SAT_MAPS[1],
    satMap: SAT_MAPS[1],
    introCutscene: 'cs_act1_intro',
    minLockSeconds: 32,
    spawns: [
      { c: 2, r: 5 }, { c: 3, r: 6 }, { c: 4, r: 5 },
      { c: 2, r: 7 }, { c: 3, r: 8 }, { c: 5, r: 8 },
      { c: 2, r: 9 }, { c: 4, r: 9 }, { c: 5, r: 6 },
      { c: 3, r: 10 }, { c: 5, r: 10 }, { c: 6, r: 6 },
      { c: 6, r: 8 }, { c: 4, r: 4 }, { c: 3, r: 4 },
    ],
    rooms: [
      {
        id: 'garage',
        label: '1976 Los Altos 車庫',
        rect: [1, 2, 7, 13],
        tone: '#F4EDE0',
        fpScene: FP_SCENES.garage,
        fpViews: { east: FP_SCENES.garage, south: FP_SCENES.garage_bench, west: FP_SCENES.garage_bench, north: FP_SCENES.garage },
      },
      {
        id: 'hq',
        label: '1980 Apple 總部大廳',
        rect: [10, 2, 16, 13],
        tone: '#ECE8DF',
        fpScene: FP_SCENES.cupertino,
        fpViews: { east: FP_SCENES.cupertino, south: FP_SCENES.cupertino_corridor, west: FP_SCENES.cupertino_corridor, north: FP_SCENES.applepark },
      },
      {
        id: 'mac_wing',
        label: '分支A｜Mac 海盜旗密室',
        rect: [19, 2, 24, 6],
        tone: '#E5ECF4',
        fpScene: FP_SCENES.mac_lab,
        fpViews: { east: FP_SCENES.mac_lab, south: FP_SCENES.mac_whiteboard, west: FP_SCENES.mac_whiteboard, north: FP_SCENES.mac_lab },
      },
      {
        id: 'lisa_wing',
        label: '分支B｜Lisa 豪華研發室',
        rect: [19, 9, 24, 13],
        tone: '#F5E7DF',
        fpScene: FP_SCENES.lisa_lab,
        fpViews: { east: FP_SCENES.lisa_lab, south: FP_SCENES.lisa_desk, west: FP_SCENES.lisa_desk, north: FP_SCENES.lisa_lab },
      },
      {
        id: 'boardroom',
        label: '1985 蘋果董事會法庭',
        rect: [27, 2, 30, 13],
        tone: '#EFE8DC',
        fpScene: FP_SCENES.boardroom,
        fpViews: { east: FP_SCENES.boardroom, south: FP_SCENES.boardroom_side, west: FP_SCENES.boardroom_side, north: FP_SCENES.cupertino_corridor },
      },
    ],
    walkableDef: buildWalkableSet(
      [
        [1, 2, 7, 13],   // Room 1: Los Altos 車庫
        [10, 2, 16, 13], // Room 2: Apple 總部大廳
        [19, 2, 24, 6],  // Room 3N: Mac 海盜旗研發密室
        [19, 9, 24, 13], // Room 3S: Lisa 旗艦研發室
        [23, 7, 24, 8],  // 雙分支匯流橋接走廊
        [27, 2, 30, 13], // Room 4: 1985 董事會法庭
      ],
      {
        gate1: [[8, 6, 9, 8]],       // 車庫 -> 總部（解鎖後車庫永久封鎖）
        gate2_mac: [[17, 3, 18, 5]], // 總部 -> 北分支 Mac（選擇後南分支鎖死）
        gate2_lisa: [[17, 10, 18, 12]], // 總部 -> 南分支 Lisa（選擇後北分支鎖死）
        gate3: [[25, 6, 26, 9]],     // 分支區 -> 董事會法庭
      }
    ),
    zones: [
      { label: '1976 Los Altos 車庫', c: 4, r: 1.5 },
      { label: '1980 Apple 總部', c: 13, r: 1.5 },
      { label: 'Mac 密室 ／ Lisa 室', c: 21.5, r: 1.5 },
      { label: '1985 董事會法庭', c: 28.5, r: 1.5 },
    ],
    nodes: [
      {
        id: 'a1_npc_woz',
        type: 'npc',
        missionType: 'main',
        speakerId: 'woz',
        c: 5, r: 3,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_woz.png',
        title: 'Steve Wozniak',
        hint: '與共同創辦人 Wozniak 對話，了解車庫零件與 50 台預購單內幕。',
        story: '「我焊好了 Apple I 裸板，但 Byte Shop 要求交出完整插電就能用的電腦！找硬體拿電路板、商策拿訂單，送到中間組裝檯就能做出 Apple II！」',
        metricsDelta: { product: 3, survival: 2, team: 3 },
      },
      {
        id: 'a1_item_board',
        type: 'pickup',
        missionType: 'main',
        itemId: 'woz_board',
        itemLabel: 'Wozniak 電路板',
        requiredRole: 'hardware',
        speakerId: 'woz',
        c: 2, r: 4,
        icon: '🔌',
        iconUrl: '/assets/icons/woz_board.png',
        title: '主線｜Apple I 裸電路板',
        hint: '【主線零件】需由硬體架構師拾取，送至車庫中央組裝檯！',
        story: '1976 年定價 $666.66 的手工電路板，外殼鍵盤全靠消費者自備——商策與硬體合力才能真正商品化！',
      },
      {
        id: 'a1_item_order',
        type: 'pickup',
        missionType: 'main',
        itemId: 'byteshop_order',
        itemLabel: 'Byte Shop 50 台訂單',
        requiredRole: 'strategy',
        speakerId: 'jobs_young',
        c: 6, r: 11,
        icon: '📜',
        iconUrl: '/assets/icons/byteshop_order.png',
        title: '主線｜Byte Shop 訂單',
        hint: '【主線訂單】需由商業與生態策略拾取，帶到組裝檯會合！',
        story: 'Paul Terrell 每台出價 $500 訂 50 台，逼得年輕的 Apple 團隊第一次面對「標準化交付」。',
      },
      {
        id: 'a1_workbench',
        type: 'relay',
        missionType: 'main',
        speakerId: 'woz',
        c: 4, r: 7,
        icon: '🛠',
        iconUrl: '/assets/icons/node_relay.png',
        title: '主線｜Apple II 商品化組裝檯',
        unlocksGate: 'gate1',
        sealsRoom: { id: 'garage', label: '1976 Los Altos 車庫（創業已結束・鐵門封閉）' },
        triggersCutscene: 'cs_act1_apple2',
        requiresItems: ['woz_board', 'byteshop_order'],
        hint: '主線接力：湊齊「Woz 電路板」＋「Byte Shop 訂單」組裝 Apple II，打開總部大門並永久封存車庫！',
        successLog: 'Apple II 震撼登場！全班跨進 1980 Apple 總部，舊車庫鐵門已不可逆封閉！',
        metricsDelta: { product: 8, survival: 10, team: 4 },
      },
      {
        id: 'a1_ach_hw_garage',
        type: 'role_clue',
        missionType: 'side',
        role: 'hardware',
        achId: 'hw_apple1',
        speakerId: 'woz',
        c: 2, r: 11,
        icon: '🔧',
        iconUrl: '/assets/icons/woz_board.png',
        title: '硬體支線｜30 天零件賒帳清單',
        story: '【僅硬體組可見支線】拿著 Byte Shop 預購單說服零件商給予 30 天賒帳期限，解鎖無本創業資金難關！',
      },
      {
        id: 'a1_npc_jobs',
        type: 'npc',
        missionType: 'main',
        speakerId: 'jobs_young',
        c: 13, r: 7,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_jobs_young.png',
        title: '年輕時期賈伯斯（總部期）',
        hint: '感受 1980–84 現實扭曲力場與海盜精神。',
        story: '「平庸的公司才按部就班！解開 Apple III 教訓寶箱後，你們要抉擇開通【北側 Mac 海盜旗密室】還是【南側 Lisa 旗艦室】——選了其中一邊，另一邊就會永久封鎖！」',
        metricsDelta: { product: 3, survival: 0, team: -2 },
      },
      {
        id: 'a1_chest_apple3',
        type: 'trivia_chest',
        missionType: 'main',
        speakerId: 'board',
        c: 12, r: 3,
        icon: '📦',
        iconUrl: '/assets/icons/apple3_report.png',
        title: '主線｜Apple III 召回教訓箱',
        triviaId: 'q_apple3',
        hint: '【主線快問快答】破解 1980 Apple III 慘賠召回原因，解鎖後續分岐路線門鎖！',
        metricsDelta: { product: 2, survival: 8, team: 5 },
      },
      {
        id: 'a1_branch_mac',
        type: 'branch_door',
        missionType: 'main',
        speakerId: 'jobs_young',
        c: 15, r: 4,
        icon: '🏴‍☠️',
        iconUrl: '/assets/icons/node_portal.png',
        title: '分歧入口 A｜開啟 Mac 海盜旗密室',
        unlocksGate: 'gate2_mac',
        requiresSolved: ['a1_chest_apple3'],
        sealsRoom: { id: 'lisa_wing', label: 'Lisa 豪華研發室（分支 B 已永久封鎖）' },
        hint: '開啟北翼 Macintosh 研發密室，並將南側 Lisa 研發室永久封鎖！',
        metricsDelta: { product: 6, survival: 2, team: -3 },
      },
      {
        id: 'a1_branch_lisa',
        type: 'branch_door',
        missionType: 'main',
        speakerId: 'board',
        c: 15, r: 11,
        icon: '💎',
        iconUrl: '/assets/icons/node_portal.png',
        title: '分歧入口 B｜開啟 Lisa 豪華研發室',
        unlocksGate: 'gate2_lisa',
        requiresSolved: ['a1_chest_apple3'],
        sealsRoom: { id: 'mac_wing', label: 'Mac 海盜旗密室（分支 A 已永久封鎖）' },
        hint: '開啟南翼 Lisa 旗艦研發室，並將北側 Mac 研發密室永久封鎖！',
        metricsDelta: { product: 4, survival: -2, team: 4 },
      },
      {
        id: 'a1_ach_ds_reed',
        type: 'role_clue',
        missionType: 'side',
        role: 'design',
        achId: 'ds_reed',
        speakerId: 'jobs_young',
        c: 11, r: 4,
        icon: '✒️',
        iconUrl: '/assets/icons/clue_reed.png',
        title: '設計支線｜1972 Reed 書法課卷軸',
        story: '【僅美學組可見支線】休學旁聽的書法比例與無襯線美學，12 年後變成 Macintosh 最迷人的字型靈魂！',
      },
      {
        id: 'a1_ach_st_visicalc',
        type: 'role_clue',
        missionType: 'side',
        role: 'strategy',
        achId: 'st_visicalc',
        speakerId: 'jobs_young',
        c: 15, r: 8,
        icon: '📊',
        iconUrl: '/assets/icons/clue_visicalc.png',
        title: '商策支線｜1979 VisiCalc 殺手應用',
        story: '【僅商策組可見支線】企業不是為了硬體買單，而是為了第一套商業試算表才讓 Apple II 稱霸市場！',
      },
      {
        id: 'a1_ach_op_wayne',
        type: 'role_clue',
        missionType: 'side',
        role: 'ops',
        achId: 'op_wayne',
        speakerId: 'board',
        c: 11, r: 12,
        rewardItem: 'wayne_check',
        icon: '💵',
        iconUrl: '/assets/icons/wayne_check.png',
        title: '治理支線｜Ronald Wayne $800 支票',
        story: '【僅治理組可見支線】發現第三創辦人兩週後領 $800 退股檔案！取得【$800 支票】，可在談判對戰展開生存護盾！',
      },
      {
        id: 'a1_egg_wayne',
        type: 'easter_egg',
        missionType: 'main',
        speakerId: 'woz',
        hiddenV2: true,
        c: 13, r: 12,
        icon: '📜',
        iconUrl: '/assets/icons/wayne_check.png',
        title: '史料彩蛋｜車庫時代的三人合影',
        eggCode: 'WAYNE800',
        hint: '探索總部舊檔案櫃裡的 1976 年創辦人祕辛！',
        story: '若沒有 Ronald Wayne 怕賠光積蓄而退股，如今 10% 股權價值將超過千億美元——但這也警惕創業者「合夥風險控管」！',
        metricsDelta: { product: 0, survival: 4, team: 4 },
      },
      {
        id: 'a1_chest_mac',
        type: 'trivia_chest',
        missionType: 'main',
        speakerId: 'jobs_young',
        c: 21, r: 4,
        icon: '🏴‍☠️',
        iconUrl: '/assets/icons/distortion_badge.png',
        title: '主線｜Mac 海盜旗信念考驗',
        triviaId: 'q_mac_flag',
        unlocksGate: 'gate3',
        hint: '【分支 A 主線】解開 Macintosh 團隊文化快問快答，開啟通往 1985 董事會法庭的大門！',
        metricsDelta: { product: 8, survival: 2, team: -2 },
      },
      {
        id: 'a1_chest_lisa',
        type: 'trivia_chest',
        missionType: 'main',
        speakerId: 'board',
        c: 21, r: 11,
        icon: '💎',
        iconUrl: '/assets/icons/lisa_price_tag.png',
        title: '主線｜Lisa $9,995 價格之謎（簡報 P27）',
        triviaId: 'q_lisa_price',
        unlocksGate: 'gate3',
        hint: '【分支 B 主線】答對 Lisa 定價教訓，開啟通往 1985 董事會法庭的大門！',
        metricsDelta: { product: 4, survival: 8, team: 3 },
      },
      {
        id: 'a1_npc_board',
        type: 'npc',
        missionType: 'main',
        speakerId: 'board',
        c: 28, r: 4,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_board.png',
        title: 'Sculley 與董事會',
        hint: '聽聽執行長與董事會在攤牌前夜的最後立場。',
        story: '「這場決鬥已經無可避免。站上後方核心圓桌，就準備好在【全螢幕董事會劇場】與【談判對戰】中面對 1985 年的真相！」',
        metricsDelta: { product: 0, survival: 4, team: 4 },
      },
      {
        id: 'a1_vote_portal',
        type: 'act_portal',
        missionType: 'main',
        speakerId: 'board',
        triggersCutscene: 'cs_act1_boardroom',
        c: 29, r: 8,
        icon: '⚔️',
        iconUrl: '/assets/icons/node_portal.png',
        title: '1985 董事會對決法庭',
        hint: '站上核心等待時間鎖解開，觸發【1985 劇場與董事會談判 Boss 戰】！',
      },
    ],
    vote: {
      id: 'vote_act1',
      title: '全班抉擇 #1｜1985 年的 Macintosh 危機',
      prompt: '董事會對戰結束！John Sculley 與董事會要求你交出營運實權、改由制度化團隊主導。身為賈伯斯與核心團隊，你會怎麼選？',
      sceneUrl: SCENES.act1_boardroom,
      leftSpeaker: 'jobs_young',
      rightSpeaker: 'board',
      durationSec: 25,
      options: [
        {
          id: 'A',
          label: '選項 A｜堅持「現實扭曲力場」，不惜決裂也要守住絕對主導權',
          effectText: '【觸發真實歷史】董事會支持 Sculley，賈伯斯於 1985 年失去職權後辭職，展開 NeXT 與 Pixar 流亡時代！',
          delta: { product: 12, survival: -6, team: -14 },
        },
        {
          id: 'B',
          label: '選項 B｜接受制衡妥協，交出營運權專心當首席產品顧問',
          effectText: '【平行管理推演】團隊衝突降溫、公司短期較穩，但也可能失去後續 NeXT／Pixar 外部歷練。',
          delta: { product: -6, survival: 10, team: 14 },
        },
      ],
    },
  },

  2: {
    id: 2,
    code: 'ACT 02',
    title: '第二幕｜流亡荒野與生死談判',
    years: '1986 – 1997',
    subtitle: '投資 Pixar、NeXT 棄硬轉軟 4.27 億回歸、2×2 大減法，與 Bill Gates 展開世紀對決',
    mapImage: SAT_MAPS[2],
    satMap: SAT_MAPS[2],
    introCutscene: 'cs_act2_intro',
    minLockSeconds: 32,
    spawns: [
      { c: 2, r: 5 }, { c: 3, r: 6 }, { c: 4, r: 5 },
      { c: 2, r: 7 }, { c: 3, r: 8 }, { c: 5, r: 8 },
      { c: 2, r: 9 }, { c: 4, r: 9 }, { c: 5, r: 6 },
      { c: 3, r: 10 }, { c: 5, r: 10 }, { c: 6, r: 7 },
    ],
    rooms: [
      {
        id: 'pixar_studio',
        label: '1986 Pixar 動畫創意棚',
        rect: [1, 2, 7, 13],
        tone: '#F3ECE2',
        fpScene: FP_SCENES.pixar,
        fpViews: { east: FP_SCENES.pixar, south: FP_SCENES.pixar_screen, west: FP_SCENES.pixar_screen, north: FP_SCENES.pixar },
      },
      {
        id: 'next_lab',
        label: '1988–93 NeXT 黑盒子實驗室',
        rect: [10, 2, 16, 13],
        tone: '#E8ECF2',
        fpScene: FP_SCENES.next,
        fpViews: { east: FP_SCENES.next, south: FP_SCENES.next_server, west: FP_SCENES.next_server, north: FP_SCENES.next },
      },
      {
        id: 'crisis_1997',
        label: '1997 Apple 2×2 重整作戰室',
        rect: [19, 2, 24, 13],
        tone: '#F6EAE2',
        fpScene: FP_SCENES.cupertino_corridor,
        fpViews: { east: FP_SCENES.cupertino_corridor, south: FP_SCENES.boardroom_side, west: FP_SCENES.cupertino, north: FP_SCENES.applepark },
      },
      {
        id: 'negotiation_hall',
        label: '1997.08.06 世紀談判圓桌',
        rect: [27, 2, 30, 13],
        tone: '#EDEAE3',
        fpScene: FP_SCENES.negotiation,
        fpViews: { east: FP_SCENES.negotiation, south: FP_SCENES.boardroom_side, west: FP_SCENES.boardroom, north: FP_SCENES.negotiation },
      },
    ],
    walkableDef: buildWalkableSet(
      [
        [1, 2, 7, 13],   // Room 1: Pixar
        [10, 2, 16, 13], // Room 2: NeXT Lab
        [19, 2, 24, 13], // Room 3: 1997 重整作戰室
        [27, 2, 30, 13], // Room 4: 1997 談判圓桌
      ],
      {
        gate_pixar: [[8, 6, 9, 8]],   // Pixar -> NeXT（解開 Pixar 寶箱並封鎖 Pixar 區）
        gate_next: [[17, 6, 18, 9]],  // NeXT -> 1997（集氣完成轉型並封鎖 NeXT）
        gate_1997: [[25, 6, 26, 9]],  // 1997 -> 世紀談判（解答 FY97 危機並封鎖作戰室）
      }
    ),
    zones: [
      { label: '1986 Pixar 創意棚', c: 4, r: 1.5 },
      { label: '1988 NeXT 實驗室', c: 13, r: 1.5 },
      { label: '1997 2×2 重整室', c: 21.5, r: 1.5 },
      { label: '1997 微軟談判桌', c: 28.5, r: 1.5 },
    ],
    nodes: [
      {
        id: 'a2_npc_pixar',
        type: 'npc',
        missionType: 'main',
        speakerId: 'jobs_young',
        c: 5, r: 3,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_jobs_young.png',
        title: '流亡期的賈伯斯（Pixar）',
        hint: '聽他如何咬牙支撐 Pixar 十年低潮。',
        story: '「我砸了 1,000 萬美元接手 Pixar，虧了將近十年才做出《玩具總動員》！只要作品品質夠硬，總有迎來翻身的一天。」',
        metricsDelta: { product: 3, survival: 2, team: 3 },
      },
      {
        id: 'a2_ach_ds_pixar',
        type: 'role_clue',
        missionType: 'side',
        role: 'design',
        achId: 'ds_pixar',
        speakerId: 'jobs_young',
        c: 5, r: 11,
        rewardItem: 'pixar_reel',
        icon: '🎬',
        iconUrl: '/assets/icons/pixar_reel.png',
        title: '設計支線｜RenderMan 光影分鏡',
        story: '【僅美學組可見支線】在《玩具總動員》分鏡室取得【Pixar 動畫膠捲】，談判戰可替全隊回復 12 點士氣！',
      },
      {
        id: 'a2_chest_pixar',
        type: 'trivia_chest',
        missionType: 'main',
        speakerId: 'jobs_young',
        c: 3, r: 7,
        icon: '🎬',
        iconUrl: '/assets/icons/pixar_reel.png',
        title: '主線｜Pixar 動畫投資膠捲箱',
        triviaId: 'q_pixar',
        unlocksGate: 'gate_pixar',
        sealsRoom: { id: 'pixar_studio', label: 'Pixar 創意棚（專注回歸主線・入口封閉）' },
        hint: '【主線寶箱】答對 1986 年 Pixar 投資額，解鎖前往 NeXT 實驗室通道！',
        metricsDelta: { product: 7, survival: 7, team: 4 },
      },
      {
        id: 'a2_npc_next_return',
        type: 'npc',
        missionType: 'main',
        speakerId: 'jobs_keynote',
        c: 13, r: 3,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_jobs_keynote.png',
        title: '轉型期賈伯斯（NeXT）',
        hint: '了解他如何學會放棄賣不動的硬體、用軟體資產殺回 Apple。',
        story: '「站在下方集氣光圈裡吧！只要全班至少 3 人同時聚集 5 秒，我們就能完成『棄硬轉軟』，帶著 4.27 億美元收購案回歸拯救瀕危蘋果！」',
        metricsDelta: { product: 3, survival: 4, team: 2 },
      },
      {
        id: 'a2_ach_hw_cern',
        type: 'role_clue',
        missionType: 'side',
        role: 'hardware',
        achId: 'hw_next_cern',
        speakerId: 'woz',
        c: 14, r: 11,
        rewardItem: 'next_cube',
        icon: '🖥️',
        iconUrl: '/assets/icons/next_cube.png',
        title: '硬體支線｜NeXTSTEP 與全球資訊網',
        story: '【僅硬體組可見支線】WorldWideWeb 誕生在 NeXT 電腦上！取得稀有【NeXT 黑盒子模型】，戰場上可直接擊碎敵方 2 格護盾！',
      },
      {
        id: 'a2_charge_next',
        type: 'charge_circle',
        missionType: 'main',
        speakerId: 'jobs_keynote',
        c: 13, r: 8,
        radius: 1,
        requiredCount: 3,
        holdSeconds: 5,
        unlocksGate: 'gate_next',
        sealsRoom: { id: 'next_lab', label: 'NeXT 實驗室（已由蘋果 4.27 億美元併購・封存）' },
        triggersCutscene: 'cs_act2_next',
        icon: '⚡',
        iconUrl: '/assets/icons/node_portal.png',
        title: '主線｜NeXT 棄硬轉軟多人集氣陣（5 秒）',
        hint: '【主線合作】至少 3 位同學同時站進光圈 5 秒，把 NeXTSTEP 變成 4.27 億回歸籌碼！',
        successLog: 'NeXTSTEP 轉型成功並由蘋果以 4.27 億美元併購！邁向 1997 重整作戰室！',
        metricsDelta: { product: 8, survival: 12, team: 7 },
      },
      {
        id: 'a2_ach_op_2x2',
        type: 'role_clue',
        missionType: 'side',
        role: 'ops',
        achId: 'op_2x2',
        speakerId: 'jobs_keynote',
        c: 20, r: 4,
        icon: '✂️',
        iconUrl: '/assets/icons/clue_2x2.png',
        title: '治理支線｜2×2 產品線大減法',
        story: '【僅治理組可見支線】勇敢砍掉七成混亂機型，只在白板留下「消費／專業 × 桌機／可攜」四格——做減法才救得回毛利！',
      },
      {
        id: 'a2_ach_st_think',
        type: 'role_clue',
        missionType: 'side',
        role: 'strategy',
        achId: 'st_think',
        speakerId: 'jobs_keynote',
        c: 20, r: 11,
        icon: '📣',
        iconUrl: '/assets/icons/clue_visicalc.png',
        title: '商策支線｜Think Different 品牌再造',
        story: '【僅商策組可見支線】不是喊規格，而是致敬「瘋狂到以為自己能改變世界的人」，在 1997 低谷重建品牌信仰！',
      },
      {
        id: 'a2_egg_cern',
        type: 'easter_egg',
        missionType: 'main',
        speakerId: 'woz',
        hiddenV2: true,
        c: 23, r: 12,
        icon: '🌐',
        iconUrl: '/assets/icons/next_cube.png',
        title: '史料彩蛋｜失敗產品留下的時代種子',
        eggCode: 'CERN1990',
        hint: '在檔案櫃發現 CERN 物理學家留下的黑色主機紀錄！',
        story: '1990 年 Tim Berners-Lee 在 NeXT 上寫出第一個 WWW 網頁瀏覽器！即使 NeXT 當初商業失敗，技術積累卻直接化作未來 Mac OS X 心臟。',
        metricsDelta: { product: 8, survival: 4, team: 2 },
      },
      {
        id: 'a2_chest_1997',
        type: 'trivia_chest',
        missionType: 'main',
        speakerId: 'gates',
        c: 22, r: 7,
        icon: '📉',
        iconUrl: '/assets/icons/ms_contract.png',
        title: '主線｜FY1997 破產邊緣警鐘箱',
        triviaId: 'q_fy1997',
        unlocksGate: 'gate_1997',
        sealsRoom: { id: 'crisis_1997', label: '1997 重整作戰室（減法完成・鎖定前往談判）' },
        hint: '【主線寶箱】確認 Apple 在 1997 年真實虧損規模，打開微軟世紀談判之門！',
        metricsDelta: { product: 0, survival: 10, team: 4 },
      },
      {
        id: 'a2_npc_gates',
        type: 'npc',
        missionType: 'main',
        speakerId: 'gates',
        c: 28, r: 4,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_gates.png',
        title: 'Bill Gates（Microsoft 執行長）',
        hint: '對決前先探聽微軟開出 1.5 億美元條件的盤算。',
        story: '「商業沒有永遠的敵人。走上後方談判圓桌，看看你們全班在【微軟談判交鋒】守不守得住蘋果命脈！」',
        metricsDelta: { product: 0, survival: 4, team: 2 },
      },
      {
        id: 'a2_vote_portal',
        type: 'act_portal',
        missionType: 'main',
        speakerId: 'gates',
        triggersCutscene: 'cs_act2_gates',
        c: 29, r: 8,
        icon: '⚔️',
        iconUrl: '/assets/icons/node_portal.png',
        title: '1997.08.06 世紀談判圓桌',
        hint: '站上圓桌等待時間鎖解開，觸發【1997 微軟談判劇場與對戰】！',
      },
    ],
    vote: {
      id: 'vote_act2',
      title: '全班抉擇 #2｜1997.08.06 對手微軟的 1.5 億美元（簡報 P19）',
      prompt: '談判交鋒結束！長期死對頭 Microsoft 願投資 1.5 億美元無投票權股票並續推 Mac 版 Office，但要求 IE 成為 Mac 預設瀏覽器。你接受嗎？',
      sceneUrl: SCENES.act2_negotiation,
      leftSpeaker: 'jobs_keynote',
      rightSpeaker: 'gates',
      durationSec: 25,
      options: [
        {
          id: 'A',
          label: '選項 A｜接受合作！先拿到資金、軟體支援與市場信心再說',
          effectText: '【真實歷史選擇】宣布當天 Apple 股價大漲 $6.75，FY1998 轉虧為盈淨利 3.09 億美元！先求生存，才能再圖反攻。',
          delta: { product: 2, survival: 18, team: 6 },
        },
        {
          id: 'B',
          label: '選項 B｜拒絕合作！守住品牌骨氣與瀏覽器自主權，絕不向對手低頭',
          effectText: '【平行管理推演】保有挑戰者尊嚴，但面臨 Office 停更與資金斷鏈的極高生存風險！',
          delta: { product: 6, survival: -18, team: -4 },
        },
      ],
    },
  },

  3: {
    id: 3,
    code: 'ACT 03',
    title: '第三幕｜平台帝國與創新悖論',
    years: '1998 – 2011',
    subtitle: 'G4 Cube 果斷停損、iPod × iTunes／Apple Store 雙線探索、2007 三合一聚光燈與終極雙階段審判',
    mapImage: SAT_MAPS[3],
    satMap: SAT_MAPS[3],
    minLockSeconds: 32,
    spawns: [
      { c: 2, r: 5 }, { c: 3, r: 6 }, { c: 4, r: 5 },
      { c: 2, r: 7 }, { c: 3, r: 8 }, { c: 5, r: 8 },
      { c: 2, r: 9 }, { c: 4, r: 9 }, { c: 5, r: 6 },
      { c: 3, r: 10 }, { c: 5, r: 10 },
    ],
    rooms: [
      {
        id: 'cube_hall',
        label: '1998–2001 G4 Cube 停損展廳',
        rect: [1, 2, 7, 13],
        tone: '#F2ECE3',
        fpScene: FP_SCENES.cube_gallery,
        fpViews: { east: FP_SCENES.cube_gallery, south: FP_SCENES.lisa_desk, west: FP_SCENES.cube_gallery, north: FP_SCENES.applepark },
      },
      {
        id: 'ipod_hub',
        label: '2001–06 iPod 價值翻譯廣場',
        rect: [10, 2, 16, 13],
        tone: '#EFE9DE',
        fpScene: FP_SCENES.ipod_plaza,
        fpViews: { east: FP_SCENES.ipod_plaza, south: FP_SCENES.applepark, west: FP_SCENES.cupertino_corridor, north: FP_SCENES.ipod_plaza },
      },
      {
        id: 'music_wing',
        label: '分支A｜iTunes Store 內容生態館',
        rect: [19, 2, 24, 6],
        tone: '#E8EFF6',
        fpScene: FP_SCENES.itunes_studio,
        fpViews: { east: FP_SCENES.itunes_studio, south: FP_SCENES.ipod_plaza, west: FP_SCENES.itunes_studio, north: FP_SCENES.mac_whiteboard },
      },
      {
        id: 'retail_wing',
        label: '分支B｜Apple Store 玻璃直營店',
        rect: [19, 9, 24, 13],
        tone: '#F5EDE4',
        fpScene: FP_SCENES.apple_store,
        fpViews: { east: FP_SCENES.apple_store, south: FP_SCENES.cube_gallery, west: FP_SCENES.apple_store, north: FP_SCENES.applepark },
      },
      {
        id: 'paradox_stage',
        label: '2007 Macworld 舞台與審判廳',
        rect: [27, 2, 30, 13],
        tone: '#ECE6DA',
        fpScene: FP_SCENES.keynote,
        fpViews: { east: FP_SCENES.keynote, south: FP_SCENES.keynote_backstage, west: FP_SCENES.keynote_backstage, north: FP_SCENES.applepark },
      },
    ],
    walkableDef: buildWalkableSet(
      [
        [1, 2, 7, 13],   // Room 1: Cube 展廳
        [10, 2, 16, 13], // Room 2: iPod 廣場
        [19, 2, 24, 6],  // Branch A: iTunes 內容生態館
        [19, 9, 24, 13], // Branch B: Apple Store 體驗店
        [23, 7, 24, 8],  // 匯流廊道
        [27, 2, 30, 13], // Room 4: 2007 發表會舞台 & 創新悖論最終戰場
      ],
      {
        gate_cube: [[8, 6, 9, 8]],      // Cube -> iPod（封鎖 Cube 舊區）
        gate_music: [[17, 3, 18, 5]],   // iPod -> iTunes 分支（鎖死 Retail）
        gate_retail: [[17, 10, 18, 12]], // iPod -> Apple Store 分支（鎖死 iTunes）
        gate_stage: [[25, 6, 26, 9]],   // 分支區 -> 2007 發表會終極舞台
      }
    ),
    zones: [
      { label: 'G4 Cube 停損廳', c: 4, r: 1.5 },
      { label: 'iPod 價值翻譯廣場', c: 13, r: 1.5 },
      { label: 'iTunes ／ 零售分歧館', c: 21.5, r: 1.5 },
      { label: '2007 舞台與最終審判', c: 28.5, r: 1.5 },
    ],
    nodes: [
      {
        id: 'a3_npc_woz',
        type: 'npc',
        missionType: 'main',
        speakerId: 'woz',
        c: 5, r: 3,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_woz.png',
        title: 'Steve Wozniak（老友回訪）',
        hint: '聽老搭檔看回歸後的 Steve 有了哪些驚人轉變。',
        story: '「看到 G4 Cube 雖然美若藝術品卻賣不好，這次他竟然在一年內就果斷停產停損！他依然偏執，但學會尊重市場驗證了！」',
        metricsDelta: { product: 3, survival: 4, team: 3 },
      },
      {
        id: 'a3_ach_ds_cube',
        type: 'role_clue',
        missionType: 'side',
        role: 'design',
        achId: 'ds_cube',
        speakerId: 'ive',
        c: 2, r: 11,
        rewardItem: 'g4_cube_lens',
        icon: '✨',
        iconUrl: '/assets/icons/g4_cube_lens.png',
        title: '設計支線｜無風扇方塊的設計代價',
        story: '【僅美學組可見支線】取得【G4 Cube 停損晶體】，於最終 Boss 戰發動「果斷停損術」能恢復團隊商業存活＋破盾！',
      },
      {
        id: 'a3_chest_cube',
        type: 'trivia_chest',
        missionType: 'main',
        speakerId: 'ive',
        c: 4, r: 7,
        icon: '🧊',
        iconUrl: '/assets/icons/g4_cube_lens.png',
        title: '主線｜G4 Cube 快速停損檢驗台',
        triviaId: 'q_g4cube',
        unlocksGate: 'gate_cube',
        sealsRoom: { id: 'cube_hall', label: 'G4 Cube 舊展廳（停產封存・迎向隨身革命）' },
        triggersCutscene: 'cs_act3_stoploss',
        hint: '【主線寶箱】解答回歸後最經典的停損案例，開啟 iPod 廣場大門！',
        metricsDelta: { product: 5, survival: 11, team: 4 },
      },
      {
        id: 'a3_chest_ipod',
        type: 'trivia_chest',
        missionType: 'main',
        speakerId: 'jobs_keynote',
        c: 12, r: 4,
        icon: '🎧',
        iconUrl: '/assets/icons/ipod_wheel.png',
        title: '主線｜5GB 翻譯「1,000 首歌」寶箱',
        triviaId: 'q_ipod',
        hint: '【主線寶箱】破譯把工程規格翻譯成使用者語言的經典配方，開通分歧探索門！',
        metricsDelta: { product: 8, survival: 10, team: 2 },
      },
      {
        id: 'a3_ach_st_ipod',
        type: 'role_clue',
        missionType: 'side',
        role: 'strategy',
        achId: 'st_ipod',
        speakerId: 'jobs_keynote',
        c: 11, r: 11,
        rewardItem: 'ipod_wheel',
        icon: '🎵',
        iconUrl: '/assets/icons/ipod_wheel.png',
        title: '商策支線｜硬體＋軟體＋$0.99 內容鏈',
        story: '【僅商策組可見支線】拿到【iPod 千首歌滾輪】，最終戰可直接打出 90 點說服爆擊！',
      },
      {
        id: 'a3_ach_hw_touch',
        type: 'role_clue',
        missionType: 'side',
        role: 'hardware',
        achId: 'hw_touch',
        speakerId: 'woz',
        c: 14, r: 11,
        icon: '📱',
        iconUrl: '/assets/icons/iphone_prototype.png',
        title: '硬體支線｜多點觸控與玻璃螢幕秘密測試',
        story: '【僅硬體組可見支線】從塑膠換成防刮康寧玻璃，在口袋裡與鑰匙磨擦也不會留下刮痕！',
      },
      {
        id: 'a3_branch_music',
        type: 'branch_door',
        missionType: 'main',
        speakerId: 'jobs_keynote',
        c: 15, r: 4,
        icon: '🎼',
        iconUrl: '/assets/icons/node_portal.png',
        title: '分歧入口 A｜深入 iTunes 內容生態館',
        unlocksGate: 'gate_music',
        requiresSolved: ['a3_chest_ipod'],
        sealsRoom: { id: 'retail_wing', label: 'Apple Store 體驗店（分支 B 已封鎖）' },
        hint: '探索正版音樂數位內容鏈，並封鎖南側零售體驗館！',
        metricsDelta: { product: 6, survival: 6, team: 2 },
      },
      {
        id: 'a3_branch_retail',
        type: 'branch_door',
        missionType: 'main',
        speakerId: 'ive',
        c: 15, r: 11,
        icon: '🏬',
        iconUrl: '/assets/icons/node_portal.png',
        title: '分歧入口 B｜深入 Apple Store 體驗店',
        unlocksGate: 'gate_retail',
        requiresSolved: ['a3_chest_ipod'],
        sealsRoom: { id: 'music_wing', label: 'iTunes 內容館（分支 A 已封鎖）' },
        hint: '探索「自己建直營店掌握品牌體驗」，並封鎖北側音樂內容館！',
        metricsDelta: { product: 6, survival: 6, team: 3 },
      },
      {
        id: 'a3_chest_praise',
        type: 'trivia_chest',
        missionType: 'main',
        speakerId: 'ive',
        c: 21, r: 4,
        icon: '🏅',
        iconUrl: '/assets/icons/iphone_prototype.png',
        title: '主線｜App Store 雙邊平台革命',
        triviaId: 'q_appstore',
        unlocksGate: 'gate_stage',
        hint: '【分支 A 主線】回答 iPhone＋App Store 如何造就雙邊平台飛輪，打開 2007 發表會大門！',
        metricsDelta: { product: 8, survival: 10, team: 2 },
      },
      {
        id: 'a3_chest_retail',
        type: 'trivia_chest',
        missionType: 'main',
        speakerId: 'ive',
        c: 21, r: 11,
        icon: '🏬',
        iconUrl: '/assets/icons/iphone_prototype.png',
        title: '主線｜Apple Store 直接零售奇蹟',
        triviaId: 'q_retail',
        unlocksGate: 'gate_stage',
        hint: '【分支 B 主線】回答為何高階直營體驗徹底改寫電腦零售業，打開 2007 發表會大門！',
        metricsDelta: { product: 8, survival: 10, team: 3 },
      },
      {
        id: 'a3_npc_keynote',
        type: 'npc',
        missionType: 'main',
        speakerId: 'jobs_keynote',
        c: 28, r: 3,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_jobs_keynote.png',
        title: '發表會上的賈伯斯（2007）',
        hint: '站上 2007 Macworld 舞台後台，演練改變世界的最後一刻。',
        story: '「站在聚光燈陣地集氣完成，或者直衝審判圓台——歡迎來到你們第一組簡報的核心：《STEVE JOBS: THE INNOVATION PARADOX》最終審判！」',
        metricsDelta: { product: 5, survival: 2, team: 0 },
      },
      {
        id: 'a3_charge_keynote',
        type: 'charge_circle',
        missionType: 'main',
        speakerId: 'jobs_keynote',
        c: 28, r: 6,
        radius: 1,
        requiredCount: 3,
        holdSeconds: 5,
        icon: '📱',
        iconUrl: '/assets/icons/iphone_prototype.png',
        title: '主線｜2007 三合一聚光燈集氣（簡報 P24）',
        hint: '至少 3 人並肩站在舞台聚光燈 5 秒，合成初代 iPhone 原型機大幅提升全班最終戰力！',
        successLog: '寬螢幕 iPod + 手機 + 上網裝置合而為一！全員獲得「iPhone 三合一原型機」戰力共鳴！',
        metricsDelta: { product: 14, survival: 14, team: 4 },
      },
      {
        id: 'a3_ach_op_options',
        type: 'role_clue',
        missionType: 'side',
        role: 'ops',
        achId: 'op_options',
        speakerId: 'board',
        c: 28, r: 12,
        icon: '📂',
        iconUrl: '/assets/icons/role_badge_card.png',
        title: '治理支線｜2006 選擇權回溯特別調查',
        story: '【僅治理組可見支線】揭開高壓文化與治理制度爭議——評論創新者時，工程與設計貢獻應與管理代價分開檢視！',
      },
      {
        id: 'a3_vote_portal',
        type: 'act_portal',
        missionType: 'main',
        speakerId: 'jobs_keynote',
        triggersCutscene: 'cs_act3_boss',
        c: 29, r: 10,
        icon: '⚔️',
        iconUrl: '/assets/icons/node_portal.png',
        title: '創新悖論・雙階段終極 Boss 聖殿',
        hint: '站上評議核心等待時間鎖解開，引爆【最終劇院 → 雙階段 Boss 戰 → 報告終極投票】！',
      },
    ],
    vote: {
      id: 'vote_act3',
      title: '全班終極抉擇 #3｜你願意在賈伯斯領導的公司工作嗎？（簡報 P36）',
      prompt: '經歷了這場「創新悖論」雙階段對決與整段人生旅程——如果是你，願意加入賈伯斯帶領的團隊一起改變世界嗎？',
      sceneUrl: SCENES.act3_keynote,
      leftSpeaker: 'jobs_keynote',
      rightSpeaker: 'ive',
      durationSec: 25,
      options: [
        {
          id: 'A',
          label: '選項 A｜願意！與追求極致的團隊打造定義時代的產品',
          effectText: '你們認可「創新需要對完美與願景的偏執」，但也深刻明白必須用制度接住高速運轉的組織！',
          delta: { product: 14, survival: 6, team: -6 },
        },
        {
          id: 'B',
          label: '選項 B｜不願意！我選擇更尊重團隊心理安全與永續治理的環境',
          effectText: '你們對「強勢管理」劃下紅線：創新固然可貴，但健康的組織文化與傾聽才是長久基石！',
          delta: { product: -4, survival: 4, team: 16 },
        },
      ],
    },
  },
};

// 5–10 秒微型快問快答題庫（答錯冷卻 5 秒）
export const TRIVIA = {
  q_apple3: {
    id: 'q_apple3',
    question: '1980 年 Apple III 慘遭大量召回並失去辦公室市場，核心教訓是什麼？',
    options: [
      'A. 定價太便宜導致沒有利潤',
      'B. 多方需求疊加、倉促出貨導致品質與穩定性崩潰',
      'C. 當時沒有任何商用軟體的需求',
    ],
    answerIndex: 1,
    explanation: '正確！Apple III 因多方規格疊加、開發延宕又倉促出貨，最初生產的 14,000 台全面召回，品質才是創新的入場券。',
  },
  q_mac_flag: {
    id: 'q_mac_flag',
    question: '1983–84 年研發 Macintosh 時，賈伯斯在研發大樓屋頂升起什麼旗幟鼓舞小隊？',
    options: [
      'A. 傳統海軍艦隊軍旗',
      'B. 海盜骷髏旗（「當海盜比當海軍更酷！」）',
      'C. IBM 藍色企業標誌',
    ],
    answerIndex: 1,
    explanation: '正確！Mac 團隊甚至寫下名言「Real artists ship」，靠著極度狂熱的使命感衝出劃時代圖形電腦，但也埋下與大組織分裂的伏筆！',
  },
  q_lisa_price: {
    id: 'q_lisa_price',
    question: '【簡報 P27 猜價格】1983 年 Apple 第一台圖形介面電腦 Lisa 上市定價多少美元？',
    options: [
      'A. $2,495（約一台機車價格）',
      'B. $4,995（高階商用定價）',
      'C. $9,995（約 Apple II 的 7.7 倍）',
    ],
    answerIndex: 2,
    explanation: '正確！Lisa 售價高達 $9,995，加上效能偏慢與軟體不足而賣不動，隔年降價平實化的 $2,495 才是 Macintosh！',
  },
  q_pixar: {
    id: 'q_pixar',
    question: '1986 年離開 Apple 的賈伯斯，投入多少資金讓 Lucasfilm 電腦圖形部門獨立成 Pixar？',
    options: [
      'A. 1,000 萬美元',
      'B. 10 萬美元',
      'C. 5 億美元',
    ],
    answerIndex: 0,
    explanation: '正確！他投入 1,000 萬美元支撐 Pixar 度過漫長虧損，直到 1995 年《玩具總動員》爆紅，2006 年被迪士尼以約 74 億美元收購。',
  },
  q_fy1997: {
    id: 'q_fy1997',
    question: '1997 年賈伯斯回歸重整時，Apple 面臨的真實財務狀況為何？',
    options: [
      'A. 穩定小賺但市佔微幅下滑',
      'B. FY1996 虧損 8.16 億美元，FY1997 更達 10.45 億美元',
      'C. 靠 iMac 已經大賺 5 億美元',
    ],
    answerIndex: 1,
    explanation: '正確！當時 Apple 現金吃緊且產品線混亂，正因虧損嚴峻，才促成收購 NeXT 並與 Microsoft 談判先求生存。',
  },
  q_g4cube: {
    id: 'q_g4cube',
    question: '2000 年推出極美但定價高、無 PCI 擴充的 G4 Cube 賣不動後，賈伯斯展現了什麼與 1980 年代不同的能力？',
    options: [
      'A. 不顧虧損繼續硬賣 5 年',
      'B. 不到一年（2001.07）果斷宣布無限期停產停損',
      'C. 立刻把工廠整座賣給競爭對手',
    ],
    answerIndex: 1,
    explanation: '正確！他依然在追求完美，但學會了「快速停損」——從過去拖延數年進步到不到一年內果斷收手！',
  },
  q_ipod: {
    id: 'q_ipod',
    question: '2001 年 iPod 發表時，Apple 如何把冰冷的「5GB 硬碟」翻譯成消費者秒懂的價值主張？',
    options: [
      'A. 「5,120 MB 超高速隨身磁碟」',
      'B. 「把 1,000 首歌放進你的口袋」',
      'C. 「全球最輕薄的多媒體解碼終端」',
    ],
    answerIndex: 1,
    explanation: '正確！把技術規格翻譯成具體生活好處，再搭配 iTunes Store（$0.99/首）串成軟硬體內容生態系！',
  },
  q_appstore: {
    id: 'q_appstore',
    question: '2008 年 App Store 上線前三天下載就突破 1,000 萬次，這讓 iPhone 從「賣硬體」升級成什麼？',
    options: [
      'A. 一次性高毛利奢侈品',
      'B. 具備雙邊網路效應的「平台生態系」',
      'C. 單純取代相機的附屬工具',
    ],
    answerIndex: 1,
    explanation: '正確！開發者越多 ➔ App 越多 ➔ 使用者越多，這正是讓每台手機售出後仍持續創造價值的平台飛輪。',
  },
  q_retail: {
    id: 'q_retail',
    question: '2001 年大家都認為電腦只能交給賣場通路賣，為何賈伯斯卻堅持自己開設 Apple Store 直營體驗店？',
    options: [
      'A. 為了掌握從產品開箱、實機觸摸到售後天才吧的完整端到端品牌體驗',
      'B. 只是想炒作門市房地產價格',
      'C. 因為網路當時還不能做任何宣傳',
    ],
    answerIndex: 0,
    explanation: '正確！當時所有專家唱衰「直營店必賠」，但 Apple Store 成為全球坪效最高的實體零售奇蹟！',
  },
};

export function evaluateEnding(state) {
  const { metrics, votes, dualImpact, miracleTriggered } = state;
  const { product, survival, team } = metrics;
  const v1 = votes[1]?.winner;
  const v2 = votes[2]?.winner;
  const v3 = votes[3]?.winner;
  const dual = evaluateDualImpactParadox(dualImpact?.posImpact || 0, dualImpact?.negCost || 0);

  if (miracleTriggered) {
    return {
      id: 'ending_miracle',
      badge: '隱藏傳奇・5 分鐘前層數疊加奇蹟線',
      title: '《超前世代奇蹟：改寫產業基準線》',
      subtitle: '在 5 分鐘免疫機制啟動前便靠技術壁壘與連續突破衝破 +8 門檻，跳脫傳統競爭週期！',
      toneColor: '#F4C84C',
      summary:
        '極少數創業者才做得到的非線性連續躍遷：當傳統董事還在盤算規則時，你們已靠層層累積的技術與市場信任鎖死通路與供給，令世界提前進入蘋果生態紀元！',
      takeaway: '高槓桿疊加需要實質壁壘與資金支撐；沒有基礎的盲目豪賭只會加速失血。',
    };
  }

  if (dual.verdict === 'collapse_skip_pos') {
    return {
      id: 'ending_structural_collapse',
      badge: '雙極悖論判定｜負 ≫ 正（直接略過正面成果）',
      title: '《失血過多的輝煌標本》',
      subtitle: '當負面摩擦大幅壓過正向價值，市場與董事會直接忽略所有產品美學',
      toneColor: '#D95446',
      summary:
        '這正是商業冷酷的一課：即便商品結構漂亮、設計領先同業，當現金流失血、治理違規或內部信任赤字超過臨界差距，正面分數直接被市場略過歸零！',
      takeaway: '商業沒有只看優點的世界；負面代價失控會把全部正面成果一起歸零。',
    };
  }

  if (v1 === 'B' && v2 === 'B' && product < 62) {
    return {
      id: 'ending_wayne',
      badge: 'V2 反轉結局 D',
      title: '《Ronald Wayne 的 $800 平行宇宙》',
      subtitle: '全員安全下莊，但世界永遠停在按鍵手機時代',
      toneColor: '#82A391',
      summary:
        '你們既在 1985 年選擇保守妥協，又在 1997 年拒絕高風險結盟，就像拿了 $800 退出的第三位創辦人 Ronald Wayne 一樣零負債平安退休——代價是車庫奇蹟從未發生，今天大家還在用實體按鍵手機傳簡訊！',
      takeaway: '創新必須承擔合理的風險；過度避險有時就是最大的機會成本。',
    };
  }

  if (v2 === 'B' && survival < 45) {
    return {
      id: 'ending_windows',
      badge: 'V2 搞笑結局 E',
      title: '《1997 藍底白字 Windows 全宇宙》',
      subtitle: '拒絕 1.5 億美元續命後，蘋果在現金枯竭中走入歷史',
      toneColor: '#438CC8',
      summary:
        '你們守住了絕不向微軟低頭的傲氣，卻在沒有資金與 Office 支援下於 1998 年宣告重整！平行時空裡，所有同學手上的手機開機都響起 Windows 98 音效。',
      takeaway: '企業危機時，「先確保生存」永遠優先於「面子與純粹性」。',
    };
  }

  if (team < 38) {
    return {
      id: 'ending_tyrant',
      badge: 'V1 核心結局 C',
      title: '《失控的現實扭曲力場》',
      subtitle: '產品無比驚豔，但團隊與董事會在高壓中全面離席',
      toneColor: '#D95446',
      summary:
        '你們把賈伯斯最極端的完美主義與強勢領導推到頂點：產品極致度爆表，卻讓工程師與經營團隊承受不住長期耗損。就像 1985 年一樣，當個人意志壓過組織治理，再強的願景也會孤立無援。',
      takeaway: '強勢能推動聚焦，也可能破壞協作；評價創新者，必須將「產品貢獻」與「管理與治理」分開檢視。',
    };
  }

  if (survival < 55 || (product - survival >= 22)) {
    return {
      id: 'ending_museum',
      badge: 'V1 核心結局 B',
      title: '《太美的博物館孤品》',
      subtitle: '像 $9,995 的 Lisa 與透明 G4 Cube 一樣，贏了設計卻輸了市場',
      toneColor: '#F47742',
      summary:
        '你們一次次先由「理想」決定規格與價格，忘了先驗證顧客究竟願意付多少錢。作品美得能進現代藝術博物館（MoMA），財務報表卻跟 1983 年的 Lisa 一樣慘澹。',
      takeaway: '設計價值 ≠ 顧客價值；真正的商品化，是把技術門檻降到一般人跨得過。',
    };
  }

  return {
    id: 'ending_paradox',
    badge: dual.skipNegative
      ? '雙極判定｜正 ≫ 負（優勢壓倒略過爭議）'
      : 'V1 核心結局 A｜最佳企管共識',
    title: dual.skipNegative
      ? '《The Innovation Paradox：劃時代敘事支配》'
      : '《The Innovation Paradox：平衡的平台帝國》',
    subtitle: dual.skipNegative
      ? '正向商業勢能遠大於負面代價，市場直接寬容缺點並引爆平台帝國！'
      : '先求生存、做減法、快速停損，最終讓硬體與內容串成改變世界的平台',
    toneColor: '#F4C84C',
    summary:
      '全班在關鍵危機時敢於做務實取捨（1997 先活下來＋2×2 減法），在失敗時果斷停損（G4 Cube），並把規格翻譯成人人聽得懂的價值（1,000 首歌放進口袋＋App Store 生態系）。這正印證第一組報告的總結：「讓他成功的特質，也正是讓他失敗的特質；創新必須搭配管理制度與市場驗證！」',
    takeaway:
      v3 === 'B'
        ? '全班雖然讚嘆他的創新奇蹟，仍清醒選擇建立更健康、懂得傾聽的組織制度。'
        : '全班願意與追求極致的團隊同行，同時記住了 Lisa、Apple III 與 2006 治理爭議的警鐘。',
  };
}

export const GROUP_CREDITS = {
  course: '企業管理個案報告｜第一組',
  title: 'STEVE JOBS: THE INNOVATION PARADOX',
  members: ['江浚閎', '蔡勉甫', '高妤婷', '鄭又瑄', '郭明嶺', '林農臻', '李妤婕'],
  keyPoints: [
    '創新要先找到真實痛點，把規格翻譯成使用者好處',
    '價格、品質與市場需求要一起驗證（Apple III / Lisa 教訓）',
    '危機時先確保生存，做減法與停損速度決定損失大小',
  ],
};

// 具備實戰／談判對戰功能的 RPG 道具目錄
export const ITEMS = {
  turtleneck: {
    id: 'turtleneck',
    icon: '🖤',
    iconUrl: '/assets/icons/turtleneck.png',
    name: '經典黑高領',
    kind: '戰術 Buff',
    lore: '極簡戰袍：在場上可展示鼓舞；於【談判對戰】中使用可強化全隊下擊說服力 +45%！',
    shout: 'Stay Hungry, Stay Foolish!',
    battleEffect: { kind: 'buff_attack', power: 15, buffAllPct: 45, shieldBreak: 0, label: '談判氣場＋45% 團隊說服增傷！' },
  },
  idea_note: {
    id: 'idea_note',
    icon: '💡',
    iconUrl: '/assets/icons/idea_note.png',
    name: '車庫靈感便條',
    kind: '破防道具',
    lore: '隨身記錄靈感的便條紙；於【談判對戰】直接拆穿對方盲點（35 傷害＋破盾 1 格）！',
    shout: '我找到突破盲點的關鍵點子了！',
    battleEffect: { kind: 'expose', power: 35, shieldBreak: 1, label: '看穿破綻：造成 35 動搖傷害並破除 1 格護盾' },
  },
  distortion_badge: {
    id: 'distortion_badge',
    icon: '🌀',
    iconUrl: '/assets/icons/distortion_badge.png',
    name: '現實扭曲徽章',
    kind: '爆發戰術',
    lore: '高風險強攻籌碼：【談判對戰】打出 85 暴擊傷害與破盾 1 格（團隊耐受 -3）！',
    shout: '突破現實扭曲力場，這一定做得到！',
    battleEffect: { kind: 'fury', power: 85, shieldBreak: 1, delta: { team: -3 }, label: '狂熱強制說服 85 傷害＋破盾 1 格（團隊 -3）' },
  },
  woz_board: {
    id: 'woz_board',
    icon: '🔌',
    iconUrl: '/assets/icons/woz_board.png',
    name: 'Wozniak 電路板',
    kind: '核心零件',
    lore: '1976 Apple I 手焊電路板；組裝後於對戰使用仍可造成 55 傷害＋產品極致 +4！',
    shout: 'Apple I 極簡電路技術證明！',
    battleEffect: { kind: 'attack', power: 55, shieldBreak: 1, delta: { product: 4 }, label: '實機電路展示：55 傷害＋產品極致 +4' },
  },
  byteshop_order: {
    id: 'byteshop_order',
    icon: '📜',
    iconUrl: '/assets/icons/byteshop_order.png',
    name: 'Byte Shop 訂單',
    kind: '核心訂單',
    lore: '50 台實體商業訂單證明市場需求；於【談判對戰】可造成 50 傷害＋商業存活 +6！',
    shout: '我們手上有真正客戶的預購訂單！',
    battleEffect: { kind: 'attack', power: 50, shieldBreak: 0, delta: { survival: 6 }, label: '實體預購單壓制：50 傷害＋商業存活 +6' },
  },
  apple2_manual: {
    id: 'apple2_manual',
    icon: '🖥️',
    iconUrl: '/assets/icons/apple2_manual.png',
    name: 'Apple II 商品化手冊',
    kind: '里程碑戰術',
    lore: '一體成形開箱即用的商業奇蹟；於【談判對戰】造成 70 傷害並同時提升產品與存活各 +5！',
    shout: 'Apple II 插電即用，市場已經驗證成功！',
    battleEffect: { kind: 'combo', power: 70, shieldBreak: 1, delta: { product: 5, survival: 5 }, label: '商品化實績：70 傷害＋產品/存活各 +5' },
  },
  apple3_report: {
    id: 'apple3_report',
    icon: '📦',
    iconUrl: '/assets/icons/apple3_report.png',
    name: 'Apple III 品質檢討單',
    kind: '防禦修復',
    lore: '從 14,000 台召回學來的品管警鐘；對戰使用可大幅安撫團隊（團隊 +10、存活 +6、反擊 30）！',
    shout: '記取 Apple III 教訓，這次守住品質底線！',
    battleEffect: { kind: 'heal', power: 30, shieldBreak: 0, delta: { team: 10, survival: 6 }, label: '坦誠品管檢討：團隊 +10、存活 +6、傷害 30' },
  },
  lisa_price_tag: {
    id: 'lisa_price_tag',
    icon: '💎',
    iconUrl: '/assets/icons/lisa_price_tag.png',
    name: 'Lisa $9,995 價簽',
    kind: '策略轉化',
    lore: '提醒團隊不能定價太高脫離顧客；對戰可拆穿商業盲點（60 傷害＋商業存活 +8）！',
    shout: '設計價值 ≠ 顧客願意付錢的價格！',
    battleEffect: { kind: 'convert', power: 60, shieldBreak: 1, delta: { survival: 8 }, label: '市場定價校準：60 傷害＋商業存活 +8' },
  },
  wayne_check: {
    id: 'wayne_check',
    icon: '💵',
    iconUrl: '/assets/icons/wayne_check.png',
    name: '$800 風險護盾支票',
    kind: '支線稀有護盾',
    lore: '治理組支線取得！對戰時展開絕佳風險護盾：免疫本回合 BOSS 攻擊扣分，商業存活 +12！',
    shout: '展開 $800 風險控管護盾，擋下所有損失！',
    battleEffect: { kind: 'aegis', power: 20, shieldBreak: 0, immuneTurns: 1, delta: { survival: 12 }, label: '全隊本回合免疫 Boss 負面扣分，商業存活 +12' },
  },
  pixar_reel: {
    id: 'pixar_reel',
    icon: '🎬',
    iconUrl: '/assets/icons/pixar_reel.png',
    name: 'Pixar 動畫膠捲',
    kind: '支線稀有回復',
    lore: '設計組支線取得！十年磨一劍的信念感化團隊：團隊耐受 +12、產品極致 +6、傷害 55！',
    shout: '十年虧損都撐過來了，《玩具總動員》起飛！',
    battleEffect: { kind: 'heal', power: 55, shieldBreak: 1, delta: { team: 12, product: 6 }, label: '遠見激勵：團隊 +12、產品 +6、傷害 55' },
  },
  next_cube: {
    id: 'next_cube',
    icon: '🌐',
    iconUrl: '/assets/icons/next_cube.png',
    name: 'NeXT 黑盒子核心',
    kind: '破盾神器',
    lore: '硬體組支線取得！Tim Berners-Lee 寫出全球資訊網的主機：直接擊碎 Boss 2 格護盾並打擊 75 點！',
    shout: 'NeXTSTEP 軟體架構直接貫穿所有防線！',
    battleEffect: { kind: 'pierce', power: 75, shieldBreak: 2, delta: { product: 4 }, label: '貫穿破盾必殺：擊碎 2 格護盾＋75 傷害' },
  },
  ms_contract: {
    id: 'ms_contract',
    icon: '🤝',
    iconUrl: '/assets/icons/ms_contract.png',
    name: '1997 世紀談判備忘錄',
    kind: '生命線急救',
    lore: '面對破產邊緣的務實救命資金協議；對戰中使用立即恢復大量商業存活 +16 並造成 40 傷害！',
    shout: '先確保公司活下去，才能再圖偉大！',
    battleEffect: { kind: 'lifeline', power: 40, shieldBreak: 0, delta: { survival: 16 }, label: '1.5 億現金生命線：商業存活大幅 +16＋40 傷害' },
  },
  g4_cube_lens: {
    id: 'g4_cube_lens',
    icon: '🧊',
    iconUrl: '/assets/icons/g4_cube_lens.png',
    name: 'G4 Cube 停損晶體',
    kind: '停損神器',
    lore: '設計組支線取得！見證「快速停損」的決策進化：止血恢復商業存活 +12、破盾 1 格＋50 傷害！',
    shout: '快速停損就是減少企業損失的最高智慧！',
    battleEffect: { kind: 'stoploss', power: 50, shieldBreak: 1, delta: { survival: 12 }, label: '果斷停損術：商業存活 +12、破盾 1 格、傷害 50' },
  },
  ipod_wheel: {
    id: 'ipod_wheel',
    icon: '🎧',
    iconUrl: '/assets/icons/ipod_wheel.png',
    name: 'iPod 千首歌滾輪',
    kind: '爆發王牌',
    lore: '商策組支線取得！完美示範價值翻譯：對戰打出 90 高傷害暴擊並提升產品 +8！',
    shout: '把 1,000 首歌放進口袋！',
    battleEffect: { kind: 'attack', power: 90, shieldBreak: 1, delta: { product: 8 }, label: '千首歌價值暴擊：90 說服傷害＋產品 +8' },
  },
  iphone_prototype: {
    id: 'iphone_prototype',
    icon: '📱',
    iconUrl: '/assets/icons/iphone_prototype.png',
    name: '2007 三合一原型機',
    kind: '終極大招',
    lore: '融合音樂、手機與網路且乘載 App Store 飛輪的終極傑作：對戰打出 135 破盾必殺並提升產品 +10！',
    shout: 'One More Thing... iPhone 徹底改寫世界！',
    battleEffect: { kind: 'ultimate', power: 135, shieldBreak: 2, delta: { product: 10 }, label: '終極三合一必殺：135 暴擊傷害＋破盾 2 格＋產品 +10' },
  },
  role_badge_card: {
    id: 'role_badge_card',
    icon: '⭐',
    iconUrl: '/assets/icons/role_badge_card.png',
    name: '職能覺醒勳章',
    kind: '全隊協作',
    lore: '完成各自職能隱密支線的證明；對戰中舉起勳章讓團隊耐受 +8、存活 +6 並打出 60 合擊！',
    shout: '跨職能專業匯聚，突破一切難關！',
    battleEffect: { kind: 'rally', power: 60, shieldBreak: 1, delta: { team: 8, survival: 6 }, label: '跨職能大合擊：團隊 +8、存活 +6、傷害 60' },
  },
};

export const STICKERS = [
  { id: 'stay_hungry', emoji: '🍏', iconUrl: '/assets/icons/sticker_stay_hungry.png', label: 'Stay Hungry', color: '#82A391' },
  { id: 'one_more', emoji: '🔥', iconUrl: '/assets/icons/sticker_one_more.png', label: 'One More Thing!', color: '#F47742' },
  { id: 'mind_blown', emoji: '🤯', iconUrl: '/assets/icons/sticker_mind_blown.png', label: '太神啦！', color: '#438CC8' },
  { id: 'distortion', emoji: '🌀', iconUrl: '/assets/icons/sticker_distortion.png', label: '扭曲力場開啟', color: '#F4C84C' },
  { id: 'too_pricey', emoji: '💸', iconUrl: '/assets/icons/sticker_too_pricey.png', label: '$9,995 太貴吧', color: '#D95446' },
  { id: 'wait_me', emoji: '🏃', iconUrl: '/assets/icons/sticker_wait_me.png', label: '等等我／快集合', color: '#5F625F' },
  { id: 'clap', emoji: '👏', iconUrl: '/assets/icons/sticker_clap.png', label: '這波決策可以', color: '#82A391' },
  { id: 'question', emoji: '❓', iconUrl: '/assets/icons/sticker_question.png', label: '這題投 A 或 B？', color: '#438CC8' },
];

export const UI_ICONS = {
  backpack: '/assets/icons/ui_backpack.png',
  chat: '/assets/icons/ui_chat.png',
  savebook: '/assets/icons/ui_savebook.png',
  camera: '/assets/icons/ui_camera.png',
  interact: '/assets/icons/ui_interact.png',
  trophy: '/assets/icons/ui_trophy.png',
  lock: '/assets/icons/node_lock.png',
  chest: '/assets/icons/node_chest.png',
  portal: '/assets/icons/node_portal.png',
  relay: '/assets/icons/node_relay.png',
};

// 技術壁壘與商用職能實戰工坊（透過實際案例抉擇習得可用於對戰的 RPG 技能，取代無意義點按鈕）
export const TECH_MASTERY_CHALLENGES = [
  {
    id: 'drill_apple3_thermal',
    act: 1,
    skillId: 'skill_thermal_qa',
    skillName: '散熱品管架構',
    badge: '⚙ 硬體工程認證',
    question: '【Apple III 危機工坊】各部門硬塞需求又堅持拿掉風扇，導致測試主機晶片過熱彈跳。怎麼解決才能築起真壁壘？',
    options: [
      'A. 照樣搶在發表會鋪貨，事後再請客戶把主機摔回桌上',
      'B. 建立強制熱阻實測門檻、重新設計進氣風道後再排期量產',
      'C. 換成較便宜的塑膠外殼降價搶賣',
    ],
    correctIndex: 1,
    lesson: '習得【散熱品管架構】！技術與良率未穩前絕不搶快上市，避免 14,000 台召回災難。',
  },
  {
    id: 'drill_lisa_pricing',
    act: 1,
    skillId: 'skill_value_pricing',
    skillName: '價值定價校準',
    badge: '★ 商策實戰認證',
    question: '【Lisa $9,995 教訓】圖形介面再驚豔，為何定價從研發成本倒推到 $9,995 反而慘敗？',
    options: [
      'A. 設計價值 ≠ 顧客願意支付的價格，必須對齊客群甜蜜點與成本',
      'B. 因為當時宣傳海報不夠華麗',
      'C. 因為買電腦的人不想要滑鼠與圖形介面',
    ],
    correctIndex: 0,
    lesson: '習得【價值定價校準】！懂得把創新降到主流買家跨得過的價格門檻。',
  },
  {
    id: 'drill_2x2_focus',
    act: 2,
    skillId: 'skill_2x2_pruning',
    skillName: '2×2 聚焦減法',
    badge: '⚖ 營運減法認證',
    question: '【1997 回歸白板課】面臨近十億虧損與數十款互打機型，重整作戰室第一刀該砍向哪裡？',
    options: [
      'A. 每個部門預算平均再撥給三十種實驗型號',
      'B. 只留「消費／專業 × 桌機／可攜」2×2 四象限，狠砍七成冗餘產線',
      'C. 再加出五款透明紀念色搶話題',
    ],
    correctIndex: 1,
    lesson: '習得【2×2 聚焦減法】！危機時刻靠減法止血集中資源，才能催生 iMac 奇蹟翻身。',
  },
  {
    id: 'drill_msft_survival',
    act: 2,
    skillId: 'skill_survival_deal',
    skillName: '生存談判槓桿',
    badge: '🤝 危機談判認證',
    question: '【1997 生死局】帳上現金只剩數個月，死對頭提出 $150M 投資與 5 年 Office 支援。談判底線如何拿捏？',
    options: [
      'A. 寧可現金燒穿破產也不讓微軟進來',
      'B. 接收急用融資與 Office 相容保障換時間，但要求股份不帶董事投票權',
      'C. 偷偷把專利秘密賣給第三方做空',
    ],
    correctIndex: 1,
    lesson: '習得【生存談判槓桿】！存活永遠優先於面子，且用無投票權設計守住公司治理主導權。',
  },
  {
    id: 'drill_cube_stoploss',
    act: 3,
    skillId: 'skill_fast_stoploss',
    skillName: '極速停損藝術',
    badge: '✦ 美學反思認證',
    question: '【G4 Cube 實戰課】產品美到能進藝術博物館，卻因高價與微裂紋銷量低於預期 1/3。最佳企管應對為？',
    options: [
      'A. 像 1983 Lisa 一樣硬扛五年不承認失敗',
      'B. 不到一年果斷宣佈無限期停產，把菁英人員轉進 iPod',
      'C. 只改包裝貼紙繼續賣高價',
    ],
    correctIndex: 1,
    lesson: '習得【極速停損藝術】！認錯與止血的速度決定企業損失幅度與下次轉機時機。',
  },
  {
    id: 'drill_app_flywheel',
    act: 3,
    skillId: 'skill_platform_moat',
    skillName: '雙邊平台飛輪',
    badge: '🌐 平台帝國認證',
    question: '【2007+ 護城河】當對手紛紛抄襲多點觸控與硬體外型時，蘋果靠什麼讓競品再也追不上？',
    options: [
      'A. 把 CPU 時脈表印得更長去比規格',
      'B. iTunes $0.99 與 App Store「開發者 × 用戶」雙邊網路效應平台飛輪',
      'C. 禁止所有第三方開發者上架工具',
    ],
    correctIndex: 1,
    lesson: '習得【雙邊平台飛輪】！硬體賣出瞬間不是結束，生態平台持續創造複利價值。',
  },
];

