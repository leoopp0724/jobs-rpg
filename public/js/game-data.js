// 賈伯斯互動 RPG 報告網站｜共用遊戲世界、劇情、關卡、題庫與結局資料（前後端單一資料來源）
// 史料與企管架構改編自：企業家精神 第一組《STEVE JOBS: THE INNOVATION PARADOX》48 頁報告

export const GRID = {
  COLS: 24,
  ROWS: 12,
  CELL: 50,
  OX: 40,
  OY: 60,
  CANVAS_W: 1280,
  CANVAS_H: 720,
};

export const ROLES = {
  hardware: {
    id: 'hardware',
    name: '硬體架構師',
    shortTag: '硬體',
    color: '#438CC8',
    icon: '⚙',
    iconUrl: '/assets/icons/role_hardware.png',
    chibiUrl: '/assets/characters/chibi_hardware.png',
    archetype: 'Wozniak 路線',
    desc: '掌管電路、電源穩定性與製造良率，解決「能不能做」的硬核工程問題。',
    achievements: [
      { id: 'hw_apple1', title: '車庫賒帳清單', desc: '在 Los Altos 車庫找回 Byte Shop 零件賒帳單（1976）' },
      { id: 'hw_next_cern', title: '黑盒子裡的全球資訊網', desc: '在 NeXT 實驗室發現世界第一個瀏覽器其實寫在 NeXT 上' },
    ],
  },
  design: {
    id: 'design',
    name: '美學與介面',
    shortTag: '設計',
    color: '#F47742',
    icon: '✦',
    iconUrl: '/assets/icons/role_design.png',
    chibiUrl: '/assets/characters/chibi_design.png',
    archetype: 'Reed／Ive 路線',
    desc: '執著於字型、工業造型與直覺互動，讓科技跨過一般人的使用門檻。',
    achievements: [
      { id: 'ds_reed', title: 'Reed 書法課卷軸', desc: '在研發室發現影響 Macintosh 字型的書法課筆記（1972）' },
      { id: 'ds_cube', title: '太美的立方體', desc: '在展廳檢查 G4 Cube 透明外殼的微細裂紋與設計取捨（2000）' },
    ],
  },
  strategy: {
    id: 'strategy',
    name: '商業與生態',
    shortTag: '商策',
    color: '#F4C84C',
    icon: '★',
    iconUrl: '/assets/icons/role_strategy.png',
    chibiUrl: '/assets/characters/chibi_strategy.png',
    archetype: 'Jobs／行銷路線',
    desc: '決定定價、通路與價值翻譯，回答「有沒有人買」與「如何建立平台」。',
    achievements: [
      { id: 'st_visicalc', title: '殺手級試算表', desc: '在早期辦公室找出讓企業非買 Apple II 不可的 VisiCalc（1979）' },
      { id: 'st_ipod', title: '1,000 首歌放進口袋', desc: '將工程師規格「5GB 硬碟」翻譯成消費者聽得懂的一句話（2001）' },
    ],
  },
  ops: {
    id: 'ops',
    name: '營運與治理',
    shortTag: '治理',
    color: '#82A391',
    icon: '⚖',
    iconUrl: '/assets/icons/role_ops.png',
    chibiUrl: '/assets/characters/chibi_ops.png',
    archetype: '團隊／董事會路線',
    desc: '守住現金流、產品線聚焦與董事會治理，在「現實扭曲力場」下保護團隊。',
    achievements: [
      { id: 'op_2x2', title: '2×2 產品線減法', desc: '在 1997 會議室把重疊機型收斂成消費／專業 × 桌機／可攜四格' },
      { id: 'op_options', title: '治理警鐘檔案', desc: '在評議檔案館查閱 2006 年選擇權回溯特別委員會調查報告' },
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
  },
  jobs_keynote: {
    id: 'jobs_keynote',
    name: '發表會時期賈伯斯',
    roleTitle: 'Apple 執行長與產品建築師（1997–2011）',
    color: '#F4C84C',
    portraitUrl: '/assets/characters/char_jobs_keynote.png',
    chibiUrl: '/assets/characters/chibi_jobs_keynote.png',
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
  act1_boardroom: '/assets/scenes/scene_act1_boardroom.jpg',
  act2_negotiation: '/assets/scenes/scene_act2_negotiation.jpg',
  act3_keynote: '/assets/scenes/scene_act3_keynote.jpg',
};

// 輔助：將矩陣範圍加入可行走格
function rectCells(c1, r1, c2, r2) {
  const out = [];
  for (let c = c1; c <= c2; c++) {
    for (let r = r1; r <= r2; r++) {
      out.push(`${c},${r}`);
    }
  }
  return out;
}

// 輔助：依指定條件產生每個幕次的格線資料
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

export const ACTS = {
  1: {
    id: 1,
    code: 'ACT 01',
    title: '第一幕｜車庫起飛與初次墜落',
    years: '1976 – 1985',
    subtitle: '從 Los Altos 車庫到 Apple II 上市，再到 Apple III、Lisa 與 1985 董事會決裂',
    mapImage: '/assets/act1_garage_map.jpg',
    minLockSeconds: 45, // 階段時間鎖（主持人可調整或跳過）
    spawns: [
      { c: 2, r: 5 }, { c: 3, r: 5 }, { c: 5, r: 5 },
      { c: 2, r: 6 }, { c: 4, r: 6 }, { c: 6, r: 6 },
      { c: 2, r: 7 }, { c: 3, r: 7 }, { c: 5, r: 7 }, { c: 6, r: 7 },
      { c: 2, r: 8 }, { c: 4, r: 8 }, { c: 6, r: 8 },
      { c: 3, r: 9 }, { c: 5, r: 9 },
    ],
    walkableDef: buildWalkableSet(
      [
        [2, 3, 6, 9],   // 左區：Los Altos 車庫
        [10, 2, 15, 9], // 中區：Apple 早期總部
        [18, 2, 22, 9], // 右區：Macintosh & Lisa 研發室
      ],
      {
        gate1: [[7, 5, 9, 6]],   // 車庫 -> 總部走廊（需完成 Apple I -> II 雙人接力鎖）
        gate2: [[16, 5, 17, 5]], // 總部 -> 研發室走廊（需解開辦公室線索/問答）
      }
    ),
    zones: [
      { label: '1976 Los Altos 車庫', c: 4, r: 2.2 },
      { label: '1980 Apple 總部與董事會', c: 12.5, r: 1.3 },
      { label: '1983–84 Lisa / Mac 研發室', c: 20, r: 1.3 },
    ],
    nodes: [
      {
        id: 'a1_npc_woz',
        type: 'npc',
        speakerId: 'woz',
        c: 5, r: 3,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_woz.png',
        title: 'Steve Wozniak',
        hint: '與共同創辦人 Wozniak 對話，聽聽車庫創業背後的工程浪漫與難題。',
        story: '「我原本只想做一塊讓同好眼睛一亮的極簡電路板，但 Steve 堅持把它做成每個人插電就能用的完整產品！你們如果找齊零件與訂單，我來幫你們焊接組裝！」',
        metricsDelta: { product: 3, survival: 2, team: 3 },
      },
      {
        id: 'a1_npc_jobs',
        type: 'npc',
        speakerId: 'jobs_young',
        c: 12, r: 6,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_jobs_young.png',
        title: '年輕時期賈伯斯',
        hint: '直擊 1984 現實扭曲力場：與年輕賈伯斯對話。',
        story: '「不要跟我說『業界都這樣做』！Macintosh 不是冷冰冰的機器，它必須有優雅的書法字型與靈魂。就算團隊覺得我瘋了，我們也要造出讓宇宙留下凹痕的產品！」',
        metricsDelta: { product: 4, survival: 0, team: -2 },
      },
      {
        id: 'a1_npc_board',
        type: 'npc',
        speakerId: 'board',
        c: 19, r: 4,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_board.png',
        title: 'Sculley 與董事會',
        hint: '聽聽執行長與董事會對 1985 年組織危機的看法。',
        story: '「Apple III 剛因品管失敗召回，Lisa 定價 $9,995 又嚴重滯銷。Mac 團隊卻日夜被逼著重改規格……沒有營運紀律與分工，再偉大的願景也會拖垮公司。」',
        metricsDelta: { product: 0, survival: 4, team: 4 },
      },
      {
        id: 'a1_item_board',
        type: 'pickup',
        itemId: 'woz_board',
        itemLabel: 'Wozniak 電路板',
        requiredRole: 'hardware',
        speakerId: 'woz',
        c: 3, r: 4,
        icon: '🔌',
        iconUrl: '/assets/icons/woz_board.png',
        title: 'Apple I 裸電路板',
        hint: '需由【硬體架構師】拾取，帶到中央組裝檯！',
        story: '1976 年 Apple I 只是一塊組裝好的電路板（$666.66），外殼、鍵盤與電源都要自備。',
      },
      {
        id: 'a1_item_order',
        type: 'pickup',
        itemId: 'byteshop_order',
        itemLabel: 'Byte Shop 50 台訂單',
        requiredRole: 'strategy',
        speakerId: 'jobs_young',
        c: 5, r: 8,
        icon: '📜',
        iconUrl: '/assets/icons/byteshop_order.png',
        title: 'Byte Shop 訂單',
        hint: '需由【商業策略】拾取，帶到組裝檯與硬體會合！',
        story: 'Byte Shop 老闆 Paul Terrell 訂了 50 台（每台 $500），但要求「組裝完成的電腦」。',
      },
      {
        id: 'a1_workbench',
        type: 'relay',
        speakerId: 'woz',
        c: 4, r: 5,
        icon: '🛠',
        iconUrl: '/assets/icons/node_relay.png',
        title: 'Apple II 商品化組裝檯',
        unlocksGate: 'gate1',
        requiresItems: ['woz_board', 'byteshop_order'],
        hint: '接力機關：湊齊「Wozniak 電路板」＋「Byte Shop 訂單」即可組裝 Apple II 開啟大門！',
        successLog: 'Apple II 一體成形、插電就用！降低使用門檻，打開通往 Apple 總部的大門。',
        metricsDelta: { product: 10, survival: 12, team: 5 },
      },
      {
        id: 'a1_chest_apple3',
        type: 'trivia_chest',
        speakerId: 'board',
        c: 10, r: 3,
        icon: '📦',
        iconUrl: '/assets/icons/apple3_report.png',
        title: 'Apple III 召回檔案箱',
        triviaId: 'q_apple3',
        unlocksGate: 'gate2',
        hint: '快問快答寶箱：回答 1980 Apple III 失敗主因，解鎖通往研發室的門！',
        metricsDelta: { product: 0, survival: 8, team: 6 },
      },
      {
        id: 'a1_egg_wayne',
        type: 'easter_egg',
        speakerId: 'woz',
        hiddenV2: true,
        c: 11, r: 9,
        icon: '💵',
        iconUrl: '/assets/icons/wayne_check.png',
        title: '隱藏彩蛋｜$800 的退出支票',
        eggCode: 'WAYNE800',
        hint: '發現第三位共同創辦人 Ronald Wayne 的檔案！',
        story: '1976 年創辦時 Ronald Wayne 持股 10% 並設計了第一代標誌，但因怕負連帶債務責任，兩週後僅以 800 美元賣股退出。',
        metricsDelta: { product: 0, survival: 4, team: 4 },
      },
      {
        id: 'a1_ach_hw_garage',
        type: 'role_clue',
        speakerId: 'woz',
        role: 'hardware',
        achId: 'hw_apple1',
        c: 2, r: 4,
        icon: '🔧',
        iconUrl: '/assets/icons/woz_board.png',
        title: '硬體支線｜車庫零件賒帳單',
        story: '拿著 50 台訂單向零件商爭取 30 天賒帳期限，解決車庫啟動資金難題。',
      },
      {
        id: 'a1_ach_st_visicalc',
        type: 'role_clue',
        speakerId: 'jobs_young',
        role: 'strategy',
        achId: 'st_visicalc',
        c: 14, r: 4,
        icon: '📊',
        iconUrl: '/assets/icons/clue_visicalc.png',
        title: '商策支線｜1979 VisiCalc 殺手應用',
        story: '企業不是為了硬體買電腦，而是為了 VisiCalc 試算表才讓 Apple II 衝上 1980 年 IPO！',
      },
      {
        id: 'a1_chest_lisa',
        type: 'trivia_chest',
        speakerId: 'board',
        c: 20, r: 3,
        icon: '💎',
        iconUrl: '/assets/icons/lisa_price_tag.png',
        title: 'Lisa 價格之謎寶箱（簡報 P27）',
        triviaId: 'q_lisa_price',
        hint: '快問快答：猜對 1983 年 Apple Lisa 上市定價，領取團隊洞察加分！',
        metricsDelta: { product: 6, survival: 8, team: 2 },
      },
      {
        id: 'a1_ach_ds_reed',
        type: 'role_clue',
        speakerId: 'jobs_young',
        role: 'design',
        achId: 'ds_reed',
        c: 21, r: 8,
        icon: '✒️',
        iconUrl: '/assets/icons/clue_reed.png',
        title: '設計支線｜Reed 書法課卷軸',
        story: '1972 年從 Reed College 休學後旁聽 18 個月書法課，12 年後化作 Macintosh 的優雅字型美學。',
      },
      {
        id: 'a1_vote_portal',
        type: 'act_portal',
        speakerId: 'board',
        c: 19, r: 6,
        icon: '🗳️',
        iconUrl: '/assets/icons/node_portal.png',
        title: '1985 董事會衝突核心',
        hint: '站上光圈並等待時間鎖解開，即可觸發【全班主線投票 #1】並推進第二幕！',
      },
    ],
    vote: {
      id: 'vote_act1',
      title: '全班抉擇 #1｜1985 年的 Macintosh 危機',
      prompt: 'Mac 銷量不如預期，執行長 John Sculley 與董事會要求你交出營運實權、改由制度化團隊主導。身為賈伯斯與核心團隊，你會怎麼選？',
      sceneUrl: '/assets/scenes/scene_act1_boardroom.jpg',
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
    subtitle: '投資 Pixar、在 NeXT 經歷硬體挫敗轉型軟體，並迎來 1997 拯救 Apple 的世紀談判',
    mapImage: '/assets/act2_exile_map.jpg',
    minLockSeconds: 45,
    spawns: [
      { c: 2, r: 3 }, { c: 3, r: 3 }, { c: 4, r: 3 },
      { c: 2, r: 4 }, { c: 4, r: 4 }, { c: 5, r: 4 },
      { c: 2, r: 5 }, { c: 3, r: 5 }, { c: 4, r: 5 }, { c: 5, r: 5 },
      { c: 2, r: 6 }, { c: 3, r: 6 }, { c: 4, r: 6 },
      { c: 2, r: 7 }, { c: 4, r: 7 }, { c: 3, r: 8 },
    ],
    walkableDef: buildWalkableSet(
      [
        [1, 2, 5, 9],   // 左區：Pixar 動畫工作室
        [6, 4, 9, 7],   // Pixar -> NeXT 走廊
        [10, 2, 14, 9], // 中區：NeXT 實驗室
        [18, 3, 22, 8], // 右區：1997 Apple 危機董事會
      ],
      {
        gate_charge: [[15, 4, 17, 7]], // NeXT -> 1997 董事會（需 5 秒集氣光圈解鎖）
      }
    ),
    zones: [
      { label: '1986 Pixar 動畫室', c: 3, r: 1.3 },
      { label: '1988–93 NeXT 黑盒子實驗室', c: 12, r: 1.3 },
      { label: '1997 瀕危 Apple 談判桌', c: 20, r: 2.2 },
    ],
    nodes: [
      {
        id: 'a2_npc_pixar',
        type: 'npc',
        speakerId: 'jobs_young',
        c: 4, r: 8,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_jobs_young.png',
        title: '流亡期的賈伯斯（Pixar）',
        hint: '與正在砸重金熬過 Pixar 十年低潮的賈伯斯對話。',
        story: '「離開 Apple 是人生最苦的一劑良藥。我投了 1,000 萬美元接手 Pixar，連虧將近十年，但《玩具總動員》證明好內容能撐過時間考驗！」',
        metricsDelta: { product: 3, survival: 2, team: 3 },
      },
      {
        id: 'a2_npc_next_return',
        type: 'npc',
        speakerId: 'jobs_keynote',
        c: 12, r: 3,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_jobs_keynote.png',
        title: '回歸前夕賈伯斯（NeXT）',
        hint: '了解他如何果斷停掉 NeXT 硬體產線，專注作業系統翻盤。',
        story: '「NeXT 方塊賣得不理想，但我學會『棄硬轉軟』與組織聚焦！1997 年 Apple 只剩幾個月現金——先砍掉七成冗余產品，我們才有辦法活下來。」',
        metricsDelta: { product: 3, survival: 4, team: 2 },
      },
      {
        id: 'a2_npc_gates',
        type: 'npc',
        speakerId: 'gates',
        c: 21, r: 4,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_gates.png',
        title: 'Bill Gates（Microsoft 執行長）',
        hint: '聽聽當年死對頭微軟開出 1.5 億美元條件時的盤算。',
        story: '「Steve 打來談和解與投資時，業界都跌破眼鏡！微軟需要一個健康的 Apple 維持 Mac 版 Office 生態，而我們也要求把 IE 設為預設瀏覽器。」',
        metricsDelta: { product: 0, survival: 5, team: 2 },
      },
      {
        id: 'a2_chest_pixar',
        type: 'trivia_chest',
        speakerId: 'jobs_young',
        c: 2, r: 3,
        icon: '🎬',
        iconUrl: '/assets/icons/pixar_reel.png',
        title: 'Pixar 動畫膠捲箱',
        triviaId: 'q_pixar',
        hint: '快問快答：1986 年賈伯斯投資多少買下 Pixar？答對獲得商業眼光加成！',
        metricsDelta: { product: 8, survival: 8, team: 4 },
      },
      {
        id: 'a2_egg_cern',
        type: 'easter_egg',
        speakerId: 'woz',
        hiddenV2: true,
        c: 10, r: 3,
        icon: '🌐',
        iconUrl: '/assets/icons/next_cube.png',
        title: '隱藏彩蛋｜WorldWideWeb 誕生機',
        eggCode: 'CERN1990',
        hint: '發現 CERN 物理學家留下的黑色 NeXTcube！',
        story: 'NeXT 硬體賣得不好，但 1990 年 Tim Berners-Lee 正是在 NeXT 電腦上寫出世界第一個網頁瀏覽器與伺服器——「產品失敗 ≠ 能力失敗」！',
        metricsDelta: { product: 10, survival: 4, team: 2 },
      },
      {
        id: 'a2_ach_hw_cern',
        type: 'role_clue',
        speakerId: 'woz',
        role: 'hardware',
        achId: 'hw_next_cern',
        c: 14, r: 3,
        icon: '🖥️',
        iconUrl: '/assets/icons/next_cube.png',
        title: '硬體支線｜NeXTstep 軟體資產清單',
        story: '1993 年果斷停止賠錢硬體產線，專注 NeXTSTEP 系統，成為日後 Mac OS X 的心臟與 4.27 億美元收購籌碼。',
      },
      {
        id: 'a2_charge_next',
        type: 'charge_circle',
        speakerId: 'jobs_keynote',
        c: 12, r: 6,
        radius: 1, // 包含周圍 3x3 區域方便多人站入
        requiredCount: 3,
        holdSeconds: 5,
        unlocksGate: 'gate_charge',
        icon: '⚡',
        iconUrl: '/assets/icons/node_portal.png',
        title: 'NeXT 棄硬轉軟・多人集氣陣（5 秒）',
        hint: '需要至少 3 位同學（機器人/真人皆可）同時站進光圈集氣 5 秒，把 NeXT 轉型為 4.27 億美元回歸籌碼！',
        successLog: '集氣成功！NeXTSTEP 被 Apple 以 4.27 億美元收購，通往 1997 危機董事會的大門開啟！',
        metricsDelta: { product: 8, survival: 12, team: 8 },
      },
      {
        id: 'a2_ach_op_2x2',
        type: 'role_clue',
        speakerId: 'jobs_keynote',
        role: 'ops',
        achId: 'op_2x2',
        c: 19, r: 4,
        icon: '✂️',
        iconUrl: '/assets/icons/clue_2x2.png',
        title: '治理支線｜2×2 產品線大減法',
        story: '大刀砍掉七成混亂機型，只在白板畫出「消費／專業 × 桌機／可攜」四格——做減法比做加法更難。',
      },
      {
        id: 'a2_chest_1997',
        type: 'trivia_chest',
        speakerId: 'gates',
        c: 21, r: 7,
        icon: '📉',
        iconUrl: '/assets/icons/ms_contract.png',
        title: 'FY1997 財報警鐘寶箱',
        triviaId: 'q_fy1997',
        hint: '快問快答：1997 年 Apple 究竟陷入多嚴重的財務危機？',
        metricsDelta: { product: 0, survival: 10, team: 4 },
      },
      {
        id: 'a2_vote_portal',
        type: 'act_portal',
        speakerId: 'gates',
        c: 20, r: 6,
        icon: '🤝',
        iconUrl: '/assets/icons/node_portal.png',
        title: '1997.08.06 世紀談判圓桌',
        hint: '站上圓桌準備進行【全班主線投票 #2：接受還是拒絕微軟 1.5 億美元？】',
      },
    ],
    vote: {
      id: 'vote_act2',
      title: '全班抉擇 #2｜1997.08.06 對手微軟的 1.5 億美元（簡報 P19）',
      prompt: 'Apple 連年虧損、瀕臨破產，長期死對頭 Microsoft 願投資 1.5 億美元購買無投票權股票，並承諾續推 Mac 版 Office，但要求 IE 成為 Mac 預設瀏覽器。你接受嗎？',
      sceneUrl: '/assets/scenes/scene_act2_negotiation.jpg',
      leftSpeaker: 'jobs_keynote',
      rightSpeaker: 'gates',
      durationSec: 25,
      options: [
        {
          id: 'A',
          label: '選項 A｜接受合作！先拿到資金、軟體支援與市場信心再說',
          effectText: '【真實歷史選擇】宣布當天 Apple 股價上漲 $6.75，FY1998 轉虧為盈淨利 3.09 億美元！先求生存，才能再圖反攻。',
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
    subtitle: '從 G4 Cube 果斷停損、iPod 生態系到 2007 iPhone 三合一奇蹟與正反評價總結',
    mapImage: '/assets/act3_keynote_map.jpg',
    minLockSeconds: 45,
    spawns: [
      { c: 2, r: 3 }, { c: 4, r: 3 }, { c: 2, r: 4 },
      { c: 3, r: 4 }, { c: 4, r: 4 }, { c: 2, r: 5 },
      { c: 3, r: 5 }, { c: 5, r: 5 }, { c: 2, r: 6 },
      { c: 4, r: 6 }, { c: 2, r: 7 }, { c: 3, r: 7 },
      { c: 5, r: 7 }, { c: 2, r: 8 }, { c: 4, r: 8 },
    ],
    walkableDef: buildWalkableSet(
      [
        [1, 2, 5, 9],   // 左區：玻璃產品展廳
        [6, 4, 8, 6],   // 展廳 -> 劇院走廊
        [9, 3, 14, 9],  // 中區：2007 Macworld 舞台與觀眾席
        [18, 2, 22, 9], // 右區：歷史評議檔案館
      ],
      {
        gate_keynote: [[15, 4, 17, 6]], // 劇院 -> 評議館（需點亮 2007 三合一發表會聚光燈）
      }
    ),
    zones: [
      { label: '1998–2003 產品與停損展廳', c: 3, r: 1.3 },
      { label: '2007 Macworld 三合一發表會舞台', c: 12, r: 2.2 },
      { label: '正反評價與治理評議館', c: 20, r: 1.3 },
    ],
    nodes: [
      {
        id: 'a3_npc_woz',
        type: 'npc',
        speakerId: 'woz',
        c: 4, r: 6,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_woz.png',
        title: 'Steve Wozniak（老友回訪）',
        hint: '聽老搭檔 Wozniak 談回歸後的 Steve 如何兼顧美學與停損紀律。',
        story: '「看到他在 G4 Cube 賣不好後一年內果斷停損，卻把全力押在『把 1,000 首歌放進口袋』的 iPod × iTunes 生態系，我知道那個更成熟的領導者回來了。」',
        metricsDelta: { product: 3, survival: 4, team: 3 },
      },
      {
        id: 'a3_npc_keynote',
        type: 'npc',
        speakerId: 'jobs_keynote',
        c: 11, r: 7,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_jobs_keynote.png',
        title: '發表會舞台上的賈伯斯',
        hint: '站在 2007 Macworld 舞台後台，聽他演練《One More Thing》。',
        story: '「今天我們要一起改寫歷史！寬螢幕 iPod、革命性手機、突破性上網裝置——這不是三個分開的產品，它叫作 iPhone！站在聚光燈裡等大家集氣上場吧！」',
        metricsDelta: { product: 5, survival: 3, team: 0 },
      },
      {
        id: 'a3_npc_board',
        type: 'npc',
        speakerId: 'board',
        c: 20, r: 4,
        icon: '💬',
        iconUrl: '/assets/characters/chibi_board.png',
        title: '評議委員會代表',
        hint: '聽取外界對賈伯斯管理與治理評價的正反總結。',
        story: '「他打造了史上最具價值的生態系，但也帶來極端高壓工作節奏與選擇權回溯的治理教訓。這正是《創新悖論》最難的一課。」',
        metricsDelta: { product: 0, survival: 3, team: 5 },
      },
      {
        id: 'a3_chest_cube',
        type: 'trivia_chest',
        speakerId: 'ive',
        c: 3, r: 3,
        icon: '🧊',
        iconUrl: '/assets/icons/g4_cube_lens.png',
        title: 'G4 Cube 停損檢驗台',
        triviaId: 'q_g4cube',
        hint: '快問快答：設計極美卻不符需求的 Power Mac G4 Cube，回歸後的賈伯斯多久停損？',
        metricsDelta: { product: 6, survival: 12, team: 4 },
      },
      {
        id: 'a3_ach_ds_cube',
        type: 'role_clue',
        speakerId: 'ive',
        role: 'design',
        achId: 'ds_cube',
        c: 2, r: 4,
        icon: '✨',
        iconUrl: '/assets/icons/g4_cube_lens.png',
        title: '設計支線｜美學 vs 顧客需求',
        story: '無風扇透明立方體極美，但比塔式機貴、無擴充槽且外殼有細紋——「設計價值不等於顧客價值」。',
      },
      {
        id: 'a3_chest_ipod',
        type: 'trivia_chest',
        speakerId: 'ive',
        c: 3, r: 8,
        icon: '🎧',
        iconUrl: '/assets/icons/ipod_wheel.png',
        title: 'iPod × iTunes 價值翻譯箱',
        triviaId: 'q_ipod',
        hint: '快問快答：如何把「5GB 硬碟」翻譯成全場秒懂的價值主張？',
        metricsDelta: { product: 10, survival: 12, team: 2 },
      },
      {
        id: 'a3_ach_st_ipod',
        type: 'role_clue',
        speakerId: 'jobs_keynote',
        role: 'strategy',
        achId: 'st_ipod',
        c: 4, r: 8,
        icon: '🎵',
        iconUrl: '/assets/icons/ipod_wheel.png',
        title: '商策支線｜硬體＋軟體＋內容生態鏈',
        story: 'iPod 賣硬體，iTunes 整理音樂，2003 iTunes Store 每首 $0.99 接上合法內容，首週賣破 100 萬首！',
      },
      {
        id: 'a3_charge_keynote',
        type: 'charge_circle',
        speakerId: 'jobs_keynote',
        c: 12, r: 4,
        radius: 2, // 覆蓋舞台三合一光圈 (10..14, 3..5)
        requiredCount: 3,
        holdSeconds: 5,
        unlocksGate: 'gate_keynote',
        icon: '📱',
        iconUrl: '/assets/icons/node_portal.png',
        title: '2007 三合一聚光燈集氣（簡報 P24）',
        hint: '至少 3 位同學一起站上發表會舞台聚光燈 5 秒，將「寬螢幕音樂播放器＋行動電話＋網路裝置」合而為一！',
        successLog: '「不是三個產品，而是一個——iPhone！」與 2008 App Store 網路效應正式開啟！',
        metricsDelta: { product: 16, survival: 16, team: 4 },
      },
      {
        id: 'a3_chest_praise',
        type: 'trivia_chest',
        speakerId: 'ive',
        c: 19, r: 3,
        icon: '🏅',
        iconUrl: '/assets/icons/iphone_prototype.png',
        title: '外界正面評價展櫃',
        triviaId: 'q_appstore',
        hint: '快問快答：看懂 iPhone 如何從賣一次的硬體進化成雙邊平台！',
        metricsDelta: { product: 8, survival: 10, team: 2 },
      },
      {
        id: 'a3_ach_op_options',
        type: 'role_clue',
        speakerId: 'board',
        role: 'ops',
        achId: 'op_options',
        c: 19, r: 8,
        icon: '📂',
        iconUrl: '/assets/icons/role_badge_card.png',
        title: '治理支線｜2006 選擇權回溯調查',
        story: '再偉大的創辦人，治理責任也不能只靠個人信任；批評管理方式與治理爭議，應與產品貢獻分開檢視。',
      },
      {
        id: 'a3_vote_portal',
        type: 'act_portal',
        speakerId: 'jobs_keynote',
        c: 21, r: 6,
        icon: '⚖️',
        iconUrl: '/assets/icons/node_portal.png',
        title: '終極思考聖殿｜報告總結提問',
        hint: '站上評議聖殿，觸發【全班最終投票 #3】並產出本場企業管理復盤與紀錄結算！',
      },
    ],
    vote: {
      id: 'vote_act3',
      title: '全班終極抉擇 #3｜你願意在賈伯斯領導的公司工作嗎？（簡報 P36）',
      prompt: '你已經親身體驗過他的創新魔力、現實扭曲力場與高壓治理。如果是你，願意加入賈伯斯帶領的團隊一起改變世界嗎？',
      sceneUrl: '/assets/scenes/scene_act3_keynote.jpg',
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
};

// 5 種結局結算邏輯（V1 核心 3 種 ＋ V2 搞笑反轉 2 種）
export function evaluateEnding(state) {
  const { metrics, votes, easterEggs, act } = state;
  const { product, survival, team } = metrics;
  const v1 = votes[1]?.winner; // A=堅持決裂, B=妥協顧問
  const v2 = votes[2]?.winner; // A=接受微軟, B=拒絕微軟
  const v3 = votes[3]?.winner; // A=願意加入, B=不願意

  // V2 隱藏反轉結局 D：全場超級保守撤退（兩次主線都保守、且沒拿什麼產品分數或發現 Wayne 彩蛋）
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

  // V2 隱藏反轉結局 E：商業存活崩盤或完全向對手讓渡（拒絕微軟合作且生存分過低）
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

  // V1 核心結局 C：團隊耐受度崩壞（現實扭曲力場失控）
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

  // V1 核心結局 B：太美的博物館孤品（美學高、商業存活低）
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

  // V1 核心結局 A：平衡的平台帝國（最佳路線／第一組核心結論）
  return {
    id: 'ending_paradox',
    badge: 'V1 核心結局 A｜最佳企管共識',
    title: '《The Innovation Paradox：平衡的平台帝國》',
    subtitle: '先求生存、做減法、快速停損，最終讓硬體與內容串成改變世界的平台',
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

// RPG 道具欄物品目錄（起手裝備、任務關鍵道具、史料收藏卡與場上可用互動道具）
export const ITEMS = {
  turtleneck: {
    id: 'turtleneck',
    icon: '🖤',
    iconUrl: '/assets/icons/turtleneck.png',
    name: '經典黑高領',
    kind: '起手裝備',
    lore: '賈伯斯的標誌性極簡制服，象徵把選擇與精力留給最核心的產品細節。',
    shout: 'Stay Hungry, Stay Foolish!',
  },
  idea_note: {
    id: 'idea_note',
    icon: '💡',
    iconUrl: '/assets/icons/idea_note.png',
    name: '車庫靈感便條',
    kind: '互動道具',
    lore: '隨身攜帶的點子便條紙，點擊使用可向大螢幕與全班拋出靈感提示。',
    shout: '我有一個改變產品的新點子！',
  },
  distortion_badge: {
    id: 'distortion_badge',
    icon: '🌀',
    iconUrl: '/assets/icons/distortion_badge.png',
    name: '現實扭曲徽章',
    kind: '互動道具',
    lore: '凝聚極致標準與說服力的象徵徽章；在場上啟動可為團隊鼓舞士氣。',
    shout: '突破現實扭曲力場，這一定做得到！',
  },
  woz_board: {
    id: 'woz_board',
    icon: '🔌',
    iconUrl: '/assets/icons/woz_board.png',
    name: 'Wozniak 電路板',
    kind: '核心零件',
    lore: '1976 Apple I 手焊電路板（$666.66），等待與商用訂單組裝成 Apple II。',
    shout: 'Apple I 裸電路板到手！',
  },
  byteshop_order: {
    id: 'byteshop_order',
    icon: '📜',
    iconUrl: '/assets/icons/byteshop_order.png',
    name: 'Byte Shop 訂單',
    kind: '核心訂單',
    lore: 'Paul Terrell 下訂的 50 台電腦訂單，促使車庫團隊從玩家原型跨向商業化。',
    shout: 'Byte Shop 50 台訂單已就位！',
  },
  apple2_manual: {
    id: 'apple2_manual',
    icon: '🖥️',
    iconUrl: '/assets/icons/apple2_manual.png',
    name: 'Apple II 商品化手冊',
    kind: '里程碑收藏',
    lore: '一體成形、插電就能使用——真正把個人電腦帶進家庭與辦公室的起點。',
    shout: 'Apple II 插電即用大成功！',
  },
  apple3_report: {
    id: 'apple3_report',
    icon: '📦',
    iconUrl: '/assets/icons/apple3_report.png',
    name: 'Apple III 品質檢討單',
    kind: '企管教訓',
    lore: '14,000 台全面召回換來的警訊：品質與穩定性才是創新的入場券。',
    shout: '品質絕不能向倉促出貨妥協！',
  },
  lisa_price_tag: {
    id: 'lisa_price_tag',
    icon: '💎',
    iconUrl: '/assets/icons/lisa_price_tag.png',
    name: 'Lisa $9,995 價簽',
    kind: '企管教訓',
    lore: '技術再前衛，如果價格超越顧客認知價值（Apple II 的 7.7 倍），市場仍會冷卻。',
    shout: '設計價值 ≠ 顧客願意付錢的價值！',
  },
  wayne_check: {
    id: 'wayne_check',
    icon: '💵',
    iconUrl: '/assets/icons/wayne_check.png',
    name: '$800 退出支票影本',
    kind: '隱藏彩蛋',
    lore: '1976 年第三位創辦人 Ronald Wayne 兩週後退股的史料見證。',
    shout: '發現 Ronald Wayne 的 $800 支票！',
  },
  pixar_reel: {
    id: 'pixar_reel',
    icon: '🎬',
    iconUrl: '/assets/icons/pixar_reel.png',
    name: 'Pixar 動畫膠捲',
    kind: '里程碑收藏',
    lore: '投入 1,000 萬美元熬過十年虧損，以《玩具總動員》改寫娛樂產業。',
    shout: 'Pixar 十年磨一劍，《玩具總動員》起飛！',
  },
  next_cube: {
    id: 'next_cube',
    icon: '🌐',
    iconUrl: '/assets/icons/next_cube.png',
    name: 'NeXT 黑盒子模型',
    kind: '隱藏彩蛋',
    lore: 'Tim Berners-Lee 在這台電腦上寫出世界第一個瀏覽器——產品失敗 ≠ 能力失敗。',
    shout: 'WorldWideWeb 竟然誕生在 NeXT 上！',
  },
  ms_contract: {
    id: 'ms_contract',
    icon: '🤝',
    iconUrl: '/assets/icons/ms_contract.png',
    name: '1997 世紀談判備忘錄',
    kind: '里程碑收藏',
    lore: '面對 FY1997 巨額虧損，先求資金與 Office 續推，確保企業活下去。',
    shout: '危機時刻，先確保生存最重要！',
  },
  g4_cube_lens: {
    id: 'g4_cube_lens',
    icon: '🧊',
    iconUrl: '/assets/icons/g4_cube_lens.png',
    name: 'G4 Cube 停損晶體',
    kind: '企管進化',
    lore: '極美卻脫離需求的透明立方體；不到一年果斷停產，見證決策成熟。',
    shout: '從拖延到快速停損的重大成長！',
  },
  ipod_wheel: {
    id: 'ipod_wheel',
    icon: '🎧',
    iconUrl: '/assets/icons/ipod_wheel.png',
    name: 'iPod 千首歌滾輪',
    kind: '里程碑收藏',
    lore: '將「5GB 硬碟」翻譯成「把 1,000 首歌放進口袋」的經典價值主張。',
    shout: '1,000 首歌放進你的口袋！',
  },
  iphone_prototype: {
    id: 'iphone_prototype',
    icon: '📱',
    iconUrl: '/assets/icons/iphone_prototype.png',
    name: '2007 三合一原型機',
    kind: '終極傑作',
    lore: '結合音樂、電話與網路瀏覽器，並透過 App Store 打造雙邊平台飛輪。',
    shout: 'One More Thing... iPhone 改寫世界！',
  },
  role_badge_card: {
    id: 'role_badge_card',
    icon: '⭐',
    iconUrl: '/assets/icons/role_badge_card.png',
    name: '職能覺醒勳章',
    kind: '專屬榮譽',
    lore: '深入理解自己職能角色在創新與組織治理中的真實貢獻。',
    shout: '我的職能支線使命達成！',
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


