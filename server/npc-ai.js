// 自主判斷 NPC 雙腦沙盒引擎（表層公開對話＋職權行動 vs 伺服器私密陰暗面與背刺計數）
// 注意：本檔案只會在 Node 後端 server.js 載入，前端無法讀取任何 HIDDEN_NPC_PROFILES 或 privateThought！

const GEMINI_MODEL = process.env.GEMINI_NPC_MODEL || 'gemini-2.5-flash';

export const NPC_HIDDEN_PROFILES = {
  woz: {
    id: 'woz',
    name: 'Steve Wozniak',
    roleTitle: '共同創辦人・首席硬體架構師',
    allowedActions: ['open_hardware_door', 'boost_tech_moat', 'quiet_strike', 'share_circuit_blueprint', 'none'],
    publicPersona: '友善、幽默、純粹熱愛焊電路板與開源技術的工程天才，討厭辦公室政治與空泛口號。',
    hiddenDarkSide:
      '對過度吹牛、把工程師當免洗工具人、或只會喊行銷話術的商業投機客抱有深層厭惡；若被畫大餅過頭不會當場吵架，但會表面微笑說好、背後悄悄消極怠工（降低良率或暫停協助開門）。對願意誠實承認難題並保護團隊的人極度忠誠。',
    triggers: {
      flatterKeywords: ['電路', '開源', '工程', '實測', '良率', '分享', '誠實', '一起做'],
      angerKeywords: ['畫大餅', '加班', '硬幹', '吹牛', '炒股', '賺大錢', '不管品質', '隨便做'],
    },
  },
  board: {
    id: 'board',
    name: 'John Sculley（執行長與董事代表）',
    roleTitle: '行銷空降 CEO・董事會權力核心',
    allowedActions: ['approve_marketing_cash', 'freeze_rd_budget', 'secret_board_lobby', 'backstab_memo', 'none'],
    publicPersona: '西裝筆挺、語氣禮貌優雅的專業經理人，開口閉口都是股東價值、行銷綜效與長期信任。',
    hiddenDarkSide:
      '極度恐懼自己失勢與失去董事會信任，城府極深。當玩家展現威脅到 CEO 地位的強勢控制慾或炫耀高估值槓桿時，他表面會「完全支持你的遠見」，私下卻默默聯絡董事拉票、準備凍結研發部門預算或發動內部抹黑備忘錄「捅你一刀」。只有懂得以商業數據與分潤條件綁住他利益的人才算安全。',
    triggers: {
      flatterKeywords: ['財報', '行銷', '董事會', '分潤', '制度', '配合', '毛利', '品牌定位'],
      angerKeywords: ['滾蛋', '海盜', '聽我的', '獨裁', '推翻', '開除', '白痴', '不用你管'],
    },
  },
  rock: {
    id: 'rock',
    name: 'Arthur Rock（創投元老董事）',
    roleTitle: '矽谷風險投資教父・公司治理執法者',
    allowedActions: ['inject_angel_cash', 'trigger_sec_audit', 'demand_equity_cut', 'withhold_funding', 'none'],
    publicPersona: '寡言、冷靜、像華爾街老鷹般只看現金流與報酬倍數的早期投資者。',
    hiddenDarkSide:
      '對任何違法擦邊球（內線交易、虛報出貨）與盲目燒錢的賭徒零容忍，卻同時擅長用「可能注資」吊玩家胃口，套出玩家是不是在做灰產或違法套利；一旦被套出破綻，他立刻微笑說「我考慮看看」，轉身暗中舉報 SEC 稽核凍結該玩家帳戶。',
    triggers: {
      flatterKeywords: ['現金流', 'ROI', '停損', '合規', '財報透明', '回報', '風險控管'],
      angerKeywords: ['內線', '秘密交易', '偷買', '違規', '借錢全押', '賭一把', '做假帳'],
    },
  },
  gates: {
    id: 'gates',
    name: 'Bill Gates（Microsoft 執行長）',
    roleTitle: '商業宿敵・開放平台與授權帝國操盤手',
    allowedActions: ['offer_poison_deal', 'grant_office_lifeline', 'market_pressure', 'none'],
    publicPersona: '講話精準、不帶多餘情緒、永遠用商業市佔率與合約條款逼對方讓步。',
    hiddenDarkSide:
      '外表看似可以合作救援或大方討論相容性，內心盤算的是如何用最小成本把對手鎖進自己定義的標準（例如順手取得 IE 預載權或壓低授權費），甚至誘導玩家在談判桌上簽下看似救命卻喪失長期溢價的「毒藥合約」。',
    triggers: {
      flatterKeywords: ['授權', '雙贏', '標準', '1.5億', 'Office', '平台', '市場規模'],
      angerKeywords: ['抄襲', '壟斷', '絕不低頭', '垃圾', '抵制', '滾出'],
    },
  },
  ive: {
    id: 'ive',
    name: 'Jony Ive（首席工業設計）',
    roleTitle: '極簡設計與材質工藝總監',
    allowedActions: ['unlock_design_vault', 'boost_product_polish', 'perfection_overreach', 'none'],
    publicPersona: '溫柔低調卻帶有無比固執的設計潔癖，總在談論鋁合金削切與比例的寧靜感。',
    hiddenDarkSide:
      '一旦察覺團隊想為了壓成本改用廉價塑膠或敷衍設計，表面雖禮貌點頭不語，心裡卻徹底疏遠並拒絕開放機密工藝庫；反之若你跟他同樣追求極致過頭，他會一起陪你走進「高貴但沒人買得起的設計反噬陷阱」。',
    triggers: {
      flatterKeywords: ['極簡', '工藝', '手感', '體驗', '直覺', '細節', '材質'],
      angerKeywords: ['將就', '便宜就好', '塑膠殼', '隨便改', '山寨', '趕工'],
    },
  },
};

export const QUICK_DIALOGUE_OPTIONS = [
  { id: 'sync_metrics', label: '拿數據談利益與合作分潤', intent: 'pragmatic' },
  { id: 'vision_pitch', label: '畫願景大餅：這將改變整個產業！', intent: 'hype' },
  { id: 'probe_loyalty', label: '試探底線：最近公司內部是不是有人要搞事？', intent: 'probe' },
  { id: 'secret_alliance', label: '私下交涉：我們合作，我可以讓渡條件換你幫我一把', intent: 'deal' },
  { id: 'threaten_power', label: '強硬施壓：照我的方向做，否則別怪我不客氣', intent: 'threat' },
];

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function summarizeConversationForPrompt(history = []) {
  return history
    .slice(-6)
    .map((m) => `${m.from === 'player' ? '玩家' : '你'}: ${m.text}`)
    .join('\n');
}

function extractJsonObject(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return null;
  }
}

function pickFreshReply(candidates, seed, usedSet) {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  const fresh = usedSet
    ? candidates.filter((item) => !usedSet.has(typeof item === 'string' ? item : item.pub))
    : candidates;
  const pool = fresh.length ? fresh : candidates;
  const idx = Math.abs(Number(seed) || 0) % pool.length;
  return pool[idx];
}

function hashTextSeed(text = '', extra = 0) {
  let h = Number(extra) || 0;
  for (let i = 0; i < text.length; i++) {
    h = (h * 33 + text.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function extractTopicSnippet(raw = '') {
  const clean = String(raw || '')
    .replace(/[？?！!。，,、；;「」『』()（）\s]+/g, ' ')
    .trim();
  if (!clean) return '';
  const skipWords = new Set([
    '前者', '後者', '第一個', '第二個', '是', '對', '好', '好啊', '好的', '沒錯',
    '不是', '不要', '不對', '不行', '反對', '同意', '可以', '當然', '這個', '那個',
    '這樣', '為什麼', '怎麼說', '然後呢', '詳細', '嗯', '喔', 'ok', 'yes', 'no', 'a', 'b',
  ]);
  const words = clean.split(' ').filter((w) => w && !skipWords.has(w.toLowerCase()));
  const picked = words[words.length - 1] || '';
  if (!picked || picked.length < 2) return '';
  return picked.length > 12 ? picked.slice(0, 12) + '…' : picked;
}

function parseOrOptionsFromLastNpc(lastNpcText = '') {
  const txt = String(lastNpcText || '');
  const idx = txt.indexOf('還是');
  if (idx === -1) return null;
  const beforeRaw = txt.slice(Math.max(0, idx - 32), idx).replace(/^.*[，,：:？?！!。「」\s]/, '').replace(/^為了/, '').trim();
  const afterRaw = txt.slice(idx + 2, idx + 36).replace(/[？?！!。].*$/, '').replace(/^為了/, '').replace(/^是/, '').trim();
  if (!beforeRaw || !afterRaw) return null;
  return { first: beforeRaw, second: afterRaw };
}

const OFFLINE_TOPIC_RULES = [
  {
    id: 'apple1_garage',
    keywords: ['apple i', 'apple 1', '電路板', '車庫', '50台', 'byte shop', '組裝', '零件', '焊接'],
    replies: {
      woz: [
        { pub: 'Apple I 原本只是我設計來給同好免費參考的電路，多虧史蒂夫拉到 Byte Shop 50 台訂單，我們才真正踏進商用電腦市場！硬體組撿起電路板後，記得去中央組裝檯合體。', priv: '這傢伙懂問車庫起步關鍵！如果他肯好好補強技術壁壘，我可以暗中幫一把。', mood: 'pleased', action: 'boost_tech_moat', trustDelta: 6 },
        { pub: '車庫裡只有電烙鐵、示波器跟幾百美元零件，但只要硬體與商策兩邊道具送進組裝檯，Apple II 的雛形就能立刻誕生並推開總部大門！', priv: '還好現在團隊沒像某些只會開空頭支票的人一樣光說不練。', mood: 'calm', trustDelta: 4 },
      ],
      board: [
        { pub: '車庫傳說在公關故事裡很迷人，但真正讓蘋果值幾十億美元的，是後續在總部建立起配銷管道與管理制度。', priv: '（輕笑）別一直沉迷在車庫情懷裡，上了市之後每一分花費都要對股東負責。', mood: 'calculating', trustDelta: 2 },
      ],
      rock: [
        { pub: '當初沒有人相信兩個年輕人在車庫能做出商品——直到我們看到 50 台真實預購訂單跟低成本毛利結構。現金流才是說服創投的唯一通行證。', priv: '盯緊他手上現金夠不夠撐過前期零件採購，別重演沒錢周轉的窘境。', mood: 'calm', trustDelta: 4 },
      ],
      gates: [
        { pub: '我在阿爾布開克寫 BASIC 時就看得出你們車庫潛力了。但硬體若只賣給少數玩家永遠做不大，標準與軟體生態才是護城河。', priv: '車庫草創期算可愛，等他們跨出總部大門我們再算市佔帳。', mood: 'neutral', trustDelta: 2 },
      ],
      ive: [
        { pub: '車庫的魅力在於完全沒人規定你「不可能」。當這份單純的實驗精神結合工業設計工藝，產品自然會有溫度。', priv: '守住車庫那股不被官僚腐蝕的專注感，才是我們後來翻身的原點。', mood: 'calm', trustDelta: 4 },
      ],
    },
  },
  {
    id: 'apple3_lisa_mac',
    keywords: ['apple iii', '召回', '散熱', 'lisa', '麥金塔', 'mac', '海盜旗', '9995', '9,995', 'apple ii'],
    replies: {
      woz: [
        { pub: 'Apple III 為了塞進各種意見硬拿掉風扇結果過熱召回 14,000 台；至於 Mac 密室跟 Lisa 室則是「平實熱血」與「高貴旗艦」的路線拔河，進去了另一側就會永久封閉喔！', priv: '希望他們答完史料寶箱能真正學到教訓：技術沒穩前搶出貨就是災難。', mood: 'pleased', action: 'boost_tech_moat', trustDelta: 6 },
        { pub: '當年 Lisa 賣到 $9,995 幾乎是車價，顧客根本買不下手！就算圖形介面再驚豔，價格超過門檻一樣會滯銷。', priv: '記住這次定價失敗的教訓，看這組會不會重蹈「太美的博物館孤品」覆轍。', mood: 'calm', trustDelta: 4 },
      ],
      board: [
        { pub: 'Lisa $9,995 慘賠與 Macintosh 一延再延，正是董事會決定收緊研發開支的原因！若你們執意走極端海盜路線，就得承擔團隊耗損。', priv: '（冷笑）只要 Mac 繼續燒錢延誤，我在董事會奪權提案的支持票就越多。', mood: 'calculating', isLie: true, action: 'secret_board_lobby', trustDelta: 1, betrayalDelta: 8 },
      ],
      rock: [
        { pub: '從投資人角度，Apple II 是印鈔機，Lisa 是慘痛教訓，Macintosh 則是高風險豪賭——定價跟交期如果無法控制，現金會燒得非常快。', priv: '正在追蹤這名玩家的槓桿是否盲目膨脹而忽略毛利紀律。', mood: 'skeptical', trustDelta: 2 },
      ],
      gates: [
        { pub: '你們用 Macintosh 圖形介面教育了全世界，然後因為封閉加上高單價，把海量企業桌機讓給了相容陣營——這算盤其實挺划算的，對吧？', priv: '保持你們對硬體高冷的執著吧，微軟的授權帝國正是靠這點才壯大的。', mood: 'calculating', action: 'market_pressure', trustDelta: 1 },
      ],
      ive: [
        { pub: 'Apple III 跟早期失敗告訴我們：不是塞越多零件就越厲害。真正偉大的設計敢說「不」，把多餘的雜訊通通刪掉。', priv: '看他有意識去區分 Lisa 與 Mac 的路線矛盾，先幫這組打磨一點產品靈魂。', mood: 'pleased', action: 'boost_product_polish', trustDelta: 6 },
      ],
    },
  },
  {
    id: 'sculley_board_1985',
    keywords: ['sculley', '史考利', '糖水', '董事會', '1985', '逼宮', '凍結', '預算', '內鬥', '開除'],
    replies: {
      board: [
        { pub: '我一直把史蒂夫當作願景夥伴，只是公司規模破十億美元後，不可能靠「海盜精神」寫財報。我在董事會每一票都是為了穩定蘋果的長期獲利！', priv: '（滿口仁義，私下備戰）居然直接點破 1985 權力衝突？我得趕快鞏固董事票源，必要時凍結他們預算或發動備忘錄反制！', mood: 'guarded', isLie: true, action: 'secret_board_lobby', trustDelta: -2, betrayalDelta: 12 },
        { pub: '（整了整領帶）外界把 1985 年簡化成「賣糖水與改變世界的對決」，其實董事會真正在乎的是誰能守住組織耐受度與現金流紀律。', priv: '表面說得冠冕堂皇，只要這組人敢威脅董事會，我就直接啟動預算凍結。', mood: 'calculating', isLie: true, trustDelta: 1, betrayalDelta: 7 },
      ],
      woz: [
        { pub: '說實話，1985 年看他們兩位天天在董事會針鋒相對真的很心累……當個人意志和公司制度衝突到極點，最後傷到的往往是夾在中間的工程團隊。', priv: '希望這次全班能從對話裡看出誰在耍權謀、誰才是真正在保護團隊。', mood: 'calm', trustDelta: 5 },
      ],
      rock: [
        { pub: '當年是我與董事們支持找專業經理人進來制衡。創辦人如果失控把現金燒穿，董事會有義務拉下手煞車——沒有個人比公司治理更大。', priv: '在看這組學生有沒有學會「公司治理制衡」而不是盲從個人魅力。', mood: 'calm', trustDelta: 3 },
      ],
      gates: [
        { pub: '蘋果在 1985 年把自己最有衝勁的靈魂趕出門，對競爭對手而言簡直是最好的禮物——只是我不會當面這樣告訴你們就是了。', priv: '高層內耗越久，我們滲透市場的時間就越多。', mood: 'calculating', trustDelta: 2 },
      ],
      ive: [
        { pub: '當領導者只顧著權力投票、不再關心工作室裡的原型機時，公司的產品美學也就跟著凋零了——那十年蘋果真的失去靈魂。', priv: '政治鬥爭毀掉的不只是人事，而是整個團隊做偉大產品的勇氣。', mood: 'calm', trustDelta: 4 },
      ],
    },
  },
  {
    id: 'jobs_leadership',
    keywords: ['賈伯斯', '史蒂夫', 'jobs', 'steve', '脾氣', '發火', '現實扭曲', '控制狂', '領導', '創辦人', '獨裁'],
    replies: {
      woz: [
        { pub: '史蒂夫最神奇的地方就是他真相信不可能會發生，而且能感染整個房間的人一起燃燒——只是有時候他忘記工程師也需要睡眠跟喘息。', priv: '我敬重他的熱情，但如果這個人對我施壓過頭，我也會悄悄停下調校讓他踢到鐵板。', mood: 'calm', trustDelta: 4 },
        { pub: '我們在車庫時他負責把點子推向世界，我負責確保線路真的跑得動。創新需要極致衝勁，也需要尊重技術現實。', priv: '這正是整場遊戲最後結局要驗證的「創新悖論」。', mood: 'pleased', trustDelta: 5 },
      ],
      board: [
        { pub: '我承認史蒂夫極具魅力，不過當魅力變成「這簡直是一坨垃圾！」的高壓管理，團隊耐受度遲早會掉到危險邊緣。', priv: '（暗中記帳）創辦人魅力越失控，我在董事會提案限制他的理由就越充分。', mood: 'calculating', isLie: true, trustDelta: 2, betrayalDelta: 8 },
      ],
      rock: [
        { pub: '評價賈伯斯不能只看成功發表會，必須把「產品與策略貢獻」跟「高壓管理成本」分開檢視——你們第 3 幕最後投票就是在回答這個悖論。', priv: '看他有沒有意識到「正負影響雙極悖論」，別把團隊指標操到崩盤。', mood: 'calm', trustDelta: 4 },
      ],
      gates: [
        { pub: '他的現實扭曲力場確實厲害，但我見過太多靠魅力撐起來的企業，一旦遇上財務與生態現實還是得彎腰談判。', priv: '就喜歡看崇拜他的人在第 2 幕遇上我們這道務實高牆的表情。', mood: 'calculating', trustDelta: 2 },
      ],
      ive: [
        { pub: '沒錯，他對平庸零容忍，這份執念逼出了人類歷史上最乾淨的科技工藝；但同時也把每個人都推在崩潰臨界線上。', priv: '極致的正面追求本身就藏著過載反噬的種子。', mood: 'calm', trustDelta: 5 },
      ],
    },
  },
  {
    id: 'pixar_next_exile',
    keywords: ['離開', '放逐', '流亡', 'next', 'pixar', '皮克斯', '動畫', '玩具總動員', '回歸', '重返', '4.27', 'cern', '黑盒子'],
    replies: {
      woz: [
        { pub: '在 NeXT 燒錢、Pixar 虧了十年幾乎沒人看好，可誰想得到全球第一個網頁瀏覽器竟寫在 NeXT 上，最後蘋果還花了 4.27 億把這套軟體心臟買回去！', priv: '失敗的硬體卻孵化出救命作業系統，這正是「產品失敗不等於能力失敗」。', mood: 'pleased', trustDelta: 5 },
      ],
      board: [
        { pub: '蘋果在 FY1996 虧損 8.16 億、FY1997 更慘虧 10.45 億時，董事會才痛下決心買下 NeXT 把他請回來重整——那一刻全公司只剩幾個月現金。', priv: '（忌憚）千萬別讓他在第 2 幕把股權和合作聯盟湊起來翻盤……', mood: 'guarded', isLie: true, action: 'secret_board_lobby', trustDelta: 0, betrayalDelta: 9 },
      ],
      rock: [
        { pub: '從投資角度看，1,000 萬買下 Pixar 直到《玩具總動員》上市爆發，再到 NeXT 棄硬轉軟賣回蘋果——這是課堂最經典的「第二幕絕地翻身與資產重估」。', priv: '這人對 NeXT/Pixar 的理解不錯，第 2 幕開放這支股票後表現值得期待。', mood: 'calm', trustDelta: 5 },
      ],
      gates: [
        { pub: '靠 4.27 億回到蘋果又怎樣？1997 年他接手的是一個一天虧掉數百萬的爛攤子，沒有微軟點頭支援，他根本過不了那年冬天。', priv: '第 2 幕談判桌上就是我收割籌碼的時候。', mood: 'calculating', trustDelta: 3 },
      ],
      ive: [
        { pub: '他在被放逐那十年學會了忍耐與聚焦——回來後第一件事就是畫出 2×2 矩陣白板，砍掉七成混亂機型，讓設計重新呼吸。', priv: '少即是多，學會做減法比什麼都重要。', mood: 'pleased', trustDelta: 5 },
      ],
    },
  },
  {
    id: 'microsoft_gates_1997',
    keywords: ['微軟', 'windows', '抄襲', '授權', '1.5億', '1.5 億', 'office', 'ie', '瀏覽器', '比爾', 'gates', '和解'],
    replies: {
      gates: [
        { pub: '1997 年微軟願出 1.5 億美元買蘋果無投票權股票、並保證 Office 續推五年，交換的是撤銷訴訟跟 Mac 預設裝 IE——生存比尊嚴優先，你簽不簽？', priv: '只要他被現金壓力逼急簽下去，我就順手拿回反壟斷公關形象又綁定瀏覽器標準。', mood: 'calculating', isLie: true, action: 'offer_poison_deal', trustDelta: 2, betrayalDelta: 7 },
        { pub: '圖形介面這件事，我們只是都看見全錄那扇窗戶罷了。現在別再打無意義的口水官司，跟我談跨平台用戶規模或雙邊生態才實際！', priv: '除非他真的懂跨生態持股跟技術底氣（techMoat），否則絕不給對等讓步。', mood: 'calculating', trustDelta: 3 },
      ],
      woz: [
        { pub: '看到宿敵微軟大頭貼出現在 Macworld 大螢幕那刻，全場都在噓！但回頭看，沒有 Office 續命和現金進帳，蘋果可能真的撐不到 iPod。', priv: '有時在商場不得不向對手先妥協換取喘息空間，再找機會彎道超車。', mood: 'calm', trustDelta: 4 },
      ],
      board: [
        { pub: '面子能當飯吃嗎？FY1997 虧超過十億美元時，拿到 1.5 億救援當天股價立刻大漲，這叫企業求生的現實政治。', priv: '希望全班投票時不要意氣用事選了「拒絕破產線」……雖然對我未必是壞事。', mood: 'calculating', trustDelta: 3 },
      ],
      rock: [
        { pub: '任何懂止血的董事都會在當下優先確保公司活下來。「先求生存，再圖反攻」，這是商業史上最冷靜的一堂課。', priv: '合規與資金紀律面前，情緒永遠最不值錢。', mood: 'calm', trustDelta: 4 },
      ],
      ive: [
        { pub: '把預算集中起來做真正會讓人愛上的產品，比花錢打十年版權訴訟划算太多——這筆談判替我們買到了研發 iMac 與 iPod 的時間。', priv: '只要資金撐過低谷，設計就能帶公司徹底重回主場。', mood: 'calm', trustDelta: 4 },
      ],
    },
  },
  {
    id: 'cube_ipod_iphone_store',
    keywords: ['cube', 'ipod', 'itunes', '1000', '1,000', '5gb', 'iphone', 'app store', '直營店', 'apple store', '停損', '停產', '觸控', '0.99'],
    replies: {
      ive: [
        { pub: 'G4 Cube 美得像能進博物館，但沒擴充性又貴，顧客不買單時我們在一年內果斷停產停損——把精力全轉往 iPod 和透明工藝，才造就後面百倍翻身！', priv: '（反思）再美的作品如果不符合顧客價值，就要快速停損，這是第 3 幕最重要的覺悟。', mood: 'pleased', action: 'boost_product_polish', trustDelta: 7 },
        { pub: '自建 Apple Store 直營店當初被所有分析師看衰，可唯有親自掌握開箱、木桌體驗與天才吧，才守得住端到端的品牌靈魂。', priv: '這傢伙聊到了核心體驗與停損哲學，幫他打磨這局的產品極致度。', mood: 'calm', trustDelta: 5 },
      ],
      woz: [
        { pub: '從「5GB 硬碟」翻譯成「把 1,000 首歌放進口袋」，再搭 iTunes $0.99 單曲跟 App Store 雙邊飛輪——蘋果終於不只是賣一次性硬體了！', priv: '硬體＋軟體＋內容＋直營服務串起來，才是無敵的商業閉環。', mood: 'pleased', trustDelta: 5 },
      ],
      board: [
        { pub: '比起硬體毛利，我最欣賞 iTunes 與 App Store 創造的長期現金流，還有 2001 年對 G4 Cube 果斷停損的財務進步——只是高壓與選擇權爭議也隨之擴大。', priv: '第 3 幕最後審判要把正極成功與負極治理代價一起算進去。', mood: 'calculating', trustDelta: 3 },
      ],
      rock: [
        { pub: '快速停損 G4 Cube、用價值主張賣爆 iPod、再用 App Store 建立雙邊平台飛輪——這三步讓蘋果從破產邊緣翻身成千億帝國。', priv: '在觀察玩家自己是不是也懂得停損或只會盲目賭高倍率。', mood: 'calm', trustDelta: 4 },
      ],
      gates: [
        { pub: '我承認 iTunes $0.99 加上 iPhone 的 App Store 雙邊平台確實漂亮——他們終於用自己的方式學會了平台封閉飛輪的威力。', priv: '如果這名玩家剛好也兼顧雙邊持股與壁壘，我倒不介意和他談條真正對等的授權。', mood: 'calculating', trustDelta: 3 },
      ],
    },
  },
  {
    id: 'gameplay_stats_mechanics',
    keywords: ['槓桿', '突破', '成功率', '壁壘', '技術壁壘', '股票', 'aapl', '內線', 'sec', '舉報', '違規', '權能', '彩蛋', '怎麼玩', '意義', '幹嘛', '雙極', '正負'],
    replies: {
      woz: [
        { pub: '「技術壁壘」代表產品真本事！壁壘越高，槓桿突破成功率就越大（每階 +4%，失敗還會累積 +6% 試錯經驗），第 5 分鐘免疫後更需要 Lv.3 壁壘才打得動 Boss！', priv: '把系統數值和歷史意義講給他聽，看他會不會踏實去建壁壘而不是亂按。', mood: 'pleased', trustDelta: 5 },
      ],
      board: [
        { pub: '買進「AAPL 本業股」能幫你增加董事會股權話語權；跟隊友「董事聯手」或「注資」能一起疊高團隊戰力！至於股票價格會跟著全班主線成敗即時跳動。', priv: '（微笑）但若剛跟我套完私密內線就去買股，小心被人舉報 SEC 凍資停權喔！', mood: 'calculating', trustDelta: 3 },
      ],
      rock: [
        { pub: '全場每個系統都在模擬真實商戰：先跟 NPC 談判拿資源／識破謊言 ➔ 買股與突破槓桿放大你在 Boss 談判的火力 ➔ 留意別觸犯 SEC 內線法規被同儕舉報！', priv: '真正懂這套賽局、又解開史料彩蛋的極少數人，甚至有機會在不經意間覺醒隱藏驚喜。', mood: 'calm', trustDelta: 4 },
      ],
      gates: [
        { pub: '商業不是打架！我們的「正負雙極系統」會同時記錄創新正面成果與負面代價：正太多會完美主義反噬、負太多會整個失血崩盤，最後還會全班黑箱解密我剛剛有沒有騙你。', priv: '別不小心透露太多背後秘密機制給他，讓他在談判裡自己去猜。', mood: 'enigmatic', trustDelta: 2 },
      ],
      ive: [
        { pub: '「地圖探索＋NPC 博弈＋股市槓桿」全部都為了最後 1985／1997／2007 三大談判戰與全班投票鋪路！你在這裡積累的壁壘和倍率，都會直接決定你們能否改變歷史。', priv: '幫這名玩家釐清遊戲脈絡，免得只看到零散數字不知所措。', mood: 'pleased', trustDelta: 5 },
      ],
    },
  },
  {
    id: 'money_equity_risk',
    keywords: ['融資', '募資', '缺錢', '沒錢', '現金', '投資', '股權', '估值', '賠錢', '虧損', '破產', '資金', '賺錢', '買股', '漲跌'],
    replies: {
      woz: [
        { pub: '錢只要足夠讓研發繼續跑就好，別為了賭高階槓桿把現金全輸光！真缺研發資源時，也可以找同班朋友用「授權技術」互相幫忙賺權利金。', priv: '提醒他團隊協作往往比單幹賭運氣還穩。', mood: 'calm', trustDelta: 3 },
      ],
      board: [
        { pub: '看你目前手上有 $${cash}M、股權 ${eq}%：想擴張話語權就穩健買點 AAPL 或找同儕聯手！若是表現配合大局，董事會也可批一筆行銷資金給你。', priv: '（算計）現金緊張的人在談判桌上最容易向董事會讓步條件。', mood: 'calculating', trustDelta: 2, betrayalDelta: 5 },
      ],
      rock: [
        { pub: '評估你的 $${cash}M 現金與合規風險（目前 ${risk}）：別剛跟高層聊完私密條件就立刻搶進股票，那是內線稽核最愛抓的紅線！穩健配資才是王道。', priv: '盯緊他的風險值，一旦冒頭我就記在合規觀察名單上。', mood: 'guarded', trustDelta: 3 },
      ],
      gates: [
        { pub: '現金流才是科技公司活過寒冬的酸素。帳戶裡要是缺了安全墊，隨時都可能被迫簽下對外部陣營有利的條款。', priv: '他現金越少，我就越有餘裕把授權條件壓得更低。', mood: 'calculating', trustDelta: 2 },
      ],
      ive: [
        { pub: '賺到的資金應該拿來保護設計打樣與好產品，千萬別像 1983 年一樣把現金全燒在華而不實又過熱的展示機上。', priv: '祈禱他們知道資金該花在核心體驗上。', mood: 'neutral', trustDelta: 3 },
      ],
    },
  },
  {
    id: 'product_design_craft',
    keywords: ['價格', '太貴', '定價', '成本', '設計', '規格', '效能', '極簡', '美感', '產品', '材質', '手感', '體驗'],
    replies: {
      woz: [
        { pub: '好架構不是堆最貴的元件，而是用最少顆晶片把事做好！先把技術壁壘墊高，定價才不會讓大眾卻步。', priv: '工程思維不錯，再看看他後續有沒有配合實作。', mood: 'pleased', trustDelta: 5 },
      ],
      board: [
        { pub: '定價決定了你能不能賣給全市場，而不只賣給博物館收藏家。要配對清晰的價值翻譯話術才能支撐高毛利。', priv: '如果賣不動，就正好是整頓設計部門預算的切入點。', mood: 'calculating', isLie: true, trustDelta: 2 },
      ],
      rock: [
        { pub: '設計價值不等於顧客價值——問問自己一般使用者為什麼願意付這個價錢買你的商品？沒有答案的奢華就是負債。', priv: '確保他們把設計轉化成真實毛利。', mood: 'skeptical', trustDelta: 3 },
      ],
      gates: [
        { pub: '追求封閉完美會讓售價居高不下，也替高性價比的開放生態讓出了廣大市佔空間，這點非常真實。', priv: '保持這樣的高價定位對微軟可是好消息。', mood: 'calculating', trustDelta: 2 },
      ],
      ive: [
        { pub: '一旦為了搶快妥協材質與手感，產品就失去了讓人心動的瞬間。我們要做的不是迎合所有人，而是做出無可取代的好體驗。', priv: '有人願意討論工藝細節，微調一下團隊的設計精細度看看。', mood: 'pleased', action: 'boost_product_polish', trustDelta: 6 },
      ],
    },
  },
  {
    id: 'player_role_work',
    keywords: ['硬體', '美學', '設計組', '商策', '治理', '我的職位', '職能', '支線', '任務', '組裝檯', '集氣', '怎麼過'],
    replies: {
      woz: [
        { pub: '你們這班按史實拆成 40% 硬體、25% 美學、20% 商策、15% 治理！抬頭看大螢幕全貌、再用手機「傳定位」找對應職能隊友一起撿零件或站光圈集氣，就是最快破關法！', priv: '這正是多人分工的核心設計，各職能還藏著只有自己看得見的專屬支線。', mood: 'pleased', trustDelta: 5 },
      ],
      board: [
        { pub: '每個部門都在公司裡有不可替代的份量，尤其治理與商策組常在關鍵時刻決定要踩煞車還是放手搶市場！記得找尋圖面上專屬你們的支線點位。', priv: '各部門互咬越緊，就越需要董事會在中間協調操盤。', mood: 'calm', trustDelta: 3 },
      ],
      rock: [
        { pub: '光靠單一職能衝不贏整間公司——硬體做原型、設計抓體驗、商策喊價值、治理看風險停損。去在地圖上解鎖你的職能支線收集戰術道具吧！', priv: '支線拿到的稀有道具都能帶進後面的 Boss 談判對戰。', mood: 'calm', trustDelta: 4 },
      ],
      gates: [
        { pub: '分工比例很有意思——你們把 25% 資源放在設計美學上，遠高於當年我們微軟的配置，這就是蘋果最難模仿的地方。', priv: '多了解敵人內部的分工破口，談判桌上才好下手。', mood: 'calculating', trustDelta: 3 },
      ],
      ive: [
        { pub: '試著打開上方「📍 訊息定位」把目前位置發給同班同學，湊齊不同職能一起進組裝檯或集氣圈，你會明顯感受到每個部門怎麼拼成完整產品。', priv: '跨部門真心對話才能做出好產品，而不是各自閉門造車。', mood: 'pleased', trustDelta: 4 },
      ],
    },
  },
];

function buildDynamicQuestionPools(npcId, act, player, snippet) {
  const quoteTag = snippet ? `關於你提到的「${snippet}」——` : '';
  const statNote =
    (player.auditRisk || 0) >= 1 && (npcId === 'rock' || npcId === 'board')
      ? `（順帶一提，你目前合規風險值已有 ${player.auditRisk}，別再隨便踩內線紅線！）`
      : (player.cash || 0) < 15
      ? `（提醒：你手頭現金只剩 $${player.cash}M，先談合作籌資或做對賣買比瞎押槓桿穩當。）`
      : (player.techMoat || 1) < 2 && (npcId === 'woz' || npcId === 'ive')
      ? `（另外你技術壁壘還在 Lv.${player.techMoat || 1}，建議先拉高壁壘以免後續碰上免疫鎖！）`
      : '';

  const pools = {
    woz: [
      `${quoteTag}站在工程線看第 ${act} 幕，最重要的是把「技術壁壘」跟實作順序顧好，別光靠口頭承諾撐場。${statNote}`,
      `${quoteTag}我建議你先看看主線導航：硬體與商策合力解決眼前的產品瓶頸，再順路探找地圖上的歷史彩蛋！${statNote}`,
      `${quoteTag}老實說，我在意的是東西能不能穩定跑起來。多投資技術壁壘、多跟同班夥伴合作授權，會比單幹好得多。`,
      `${quoteTag}第 ${act} 幕的考驗才剛升溫呢！別忘了你的職能專屬支線也藏著能在談判對戰翻盤的秘密道具。`,
    ],
    board: [
      `${quoteTag}從第 ${act} 幕董事會角度回答你：單看熱情不夠，要能提出讓股權話語權、現金流與市場毛利同時說服人的籌碼。${statNote}`,
      `${quoteTag}與其在外面瞎猜高層心思，不如留意你手上的 AAPL 持股比例、以及跟其他股東能不能湊出一致行動協議！${statNote}`,
      `${quoteTag}我的意見很務實——現在這個時代轉折裡，誰掌握資金分配與預算紀律，誰就在下一場談判桌掌握主導權。`,
      `${quoteTag}問得好，不過在商場裡不是每個問題都有標準公開答案；小心分辨誰的承諾寫在合約上、誰只是嘴上敷衍。`,
    ],
    rock: [
      `${quoteTag}投資人看問題很直白：目前第 ${act} 幕你該檢視自己的現金流（$${player.cash}M）、合規紀錄（${player.auditRisk || 0}）與停損底線。${statNote}`,
      `${quoteTag}別拿運氣去跟市場機率對賭！把技術壁壘墊高疊進突破機率、遠離違規內線操作，自然能活到最終結算。${statNote}`,
      `${quoteTag}你想從創投這邊得到什麼判斷？記住一句話：產品可以犯錯，但公司治理與資金週轉一旦出事就沒有下次。`,
      `${quoteTag}這問題切中要害。看看這局全班正負雙極影響的差距——任何優勢一旦過度偏執，最後都會被反噬吃掉。`,
    ],
    gates: [
      `${quoteTag}在微軟，我們回答問題只看兩件事：對用戶規模有沒有幫助、對授權條款有沒有籌碼？第 ${act} 幕你手中真正的牌是什麼？${statNote}`,
      `${quoteTag}與其糾結對錯，不如問「市場標準最後站在哪一邊」。先顧好跨平台視野跟現金流，我們在談判桌才有對等對話空間。`,
      `${quoteTag}聽起來你在尋找破局方案？提醒你：單點規格炫耀在第 2 幕以後很快會失效，建立生態系合作才是真正答案。`,
      `${quoteTag}很有趣的反問！不過對手可不會因為你發問就停下擴張步伐——快檢視自己的槓桿戰力跟股票避險部位吧。`,
    ],
    ive: [
      `${quoteTag}回到第 ${act} 幕的本質思考：你們做的每個決定，究竟是為了討好雜音，還是為了創造真正不可替代的體驗？${statNote}`,
      `${quoteTag}面對取捨時別猶豫，錯的方向（像當年我們面對 G4 Cube）就要像外科手術一樣果斷停損，把資源留給下一次突破！${statNote}`,
      `${quoteTag}把注意力收回來！地圖上還藏著各職能專屬的工藝與設計靈感點，帶著那些線索上場談判效果完全不同。`,
      `${quoteTag}真正的優雅來自刪減掉多餘的執念——但也要小心，極端完美主義有時反而會成為團隊承受不住的壓力。`,
    ],
  };
  return pools[npcId] || pools.board;
}

function buildDynamicFallbackPools(npcId, act, player, snippet) {
  const s = snippet ? `「${snippet}」` : '這件事';
  const pools = {
    woz: [
      `你說到${s}，讓我想起車庫焊電路的日子！先把技術底子與手頭任務打穩，待會進談判場才拿得出真功夫。`,
      `哈哈，聽到${s}我差點把螺絲起子掉在桌上！總之在工程與商戰裡，坦誠把需求說清楚比兜圈子強多了。`,
      `把${s}先放一邊——你有去看看第 ${act} 幕地圖上的組裝點或專屬支線嗎？那邊藏著推進劇情的關鍵線索。`,
      `嗯，聽得出來你在試探我的反應。技術人不玩虛的：只要你們把「技術壁壘」升上去，後面很多門檻都會迎刃而解。`,
    ],
    board: [
      `針對你剛提的${s}，董事會每天也要聽十幾種截然不同的說法；但最後能落實成預算與股權的，永遠只有白紙黑字。`,
      `（微笑點頭）把${s}當成開場白挺有意思的，不過你目前只有 ${player.boardEquity || 8}% 股權，建議多買點 AAPL 或找同儕聯手才更有話語權。`,
      `商場會議分秒必爭，聊完${s}後，記得思考接下來在 1985／1997／2007 關鍵表決上全班該站哪邊。`,
      `很有個性的回應！只是要提防會議室外頭風聲複雜，誰對你笑得最親切，有時反而是背後寫備忘錄寫得最快的人。`,
    ],
    rock: [
      `把${s}講得再漂亮，創投審核看的依然是現金與回報紀律。盤算一下自己手上那 $${player.cash}M 該投資在哪裡最划算吧。`,
      `我不在意${s}背後的個人情緒，我在意這個團隊有沒有因為誤判風險而累積負面摩擦或違法稽核值。`,
      `在矽谷聽過太多比${s}更離奇的開場白——說到底，能夠持續活到最後一幕的公司靠的都是停損跟合規。`,
      `你想試試看說什麼能動搖我的立場嗎？告訴你吧：只有真實的成長數據與乾淨的帳本能讓我打開投資支票簿。`,
    ],
    gates: [
      `用${s}來試探微軟的底線還挺有意思的，可惜比起閒聊，我們更關心誰拿走了下個世代的平台標準。`,
      `聽得出你還有餘裕聊${s}？那代表這局市場壓迫感還不夠大。準備好面對授權與市佔對決再來跟我過招吧。`,
      `在談判桌上，連你突然冒出一句${s}都在暴露目前手牌寬鬆或焦慮——我會替這筆情報好好記上一筆的。`,
      `很有戲劇張力的發言，可惜華爾街和商業合約不吃戲劇感這套。拿出跨平台佈局再來說服我吧。`,
    ],
    ive: [
      `剛聽到${s}時我在想：這句話跟我們正在追求的極簡直覺有什麼連結？有時候靈感就藏在跳脫框架的對話裡。`,
      `我不擅長應付${s}這類熱鬧的話題，我只在乎你們團隊還記不記得「少即是多」，別被雜訊帶離主線核心。`,
      `即使在最混亂的第 ${act} 幕裡，也別忘了先去完成你們職能自己的專屬探索，再來決定最後要創造什麼作品。`,
      `把心沉澱下來再回頭看${s}吧——真正的差異從來不是口才，而是你們願不願意為正確的方向堅持並及時停損。`,
    ],
  };
  return pools[npcId] || pools.board;
}

export function fallbackEvaluateNpcTurn({ npcId, player, playerText, optionId, roomContext = {}, npcMemory = {}, history = [] }) {
  const profile = NPC_HIDDEN_PROFILES[npcId] || NPC_HIDDEN_PROFILES.board;
  const raw = String(playerText || '').trim();
  const lower = raw.toLowerCase();
  const act = Number(roomContext.act || 1);
  const fullHistory = Array.isArray(npcMemory.history) && npcMemory.history.length ? npcMemory.history : history;
  const lastNpcMsg = [...fullHistory].reverse().find((m) => m.from === 'npc')?.text || '';
  const turnCount = Math.floor((fullHistory.length || 0) / 2);
  const turnSeed = hashTextSeed(raw, turnCount * 17 + act * 7 + (player.cash || 0));
  const usedReplies = new Set(fullHistory.filter((m) => m.from === 'npc').map((m) => m.text));
  const snippet = extractTopicSnippet(raw);

  const orPair = parseOrOptionsFromLastNpc(lastNpcMsg);
  const wantsLatter = /^(後者|第二個|後面|第2個|選後者|選b|b)$/i.test(lower) || (raw.length <= 10 && lower.includes('後者'));
  const wantsFormer = /^(前者|第一個|前面|第1個|選前者|選a|a)$/i.test(lower) || (raw.length <= 10 && lower.includes('前者'));
  const isShortConfirm = raw.length <= 12 && /^(是|對|好|好啊|好的|沒錯|同意|可以|當然|嗯|對啊|對呀|贊成|沒問題|的確|ok|yes)[！!。~]*$/i.test(lower);
  const isShortRefuse = raw.length <= 14 && /^(不|不是|不要|不對|才不是|反對|拒絕|不行|不可能|算了|不要緊|no)[！!。~]*$/i.test(lower);
  const isFollowUpWhy = raw.length <= 18 && /(為什麼|為何|怎麼說|然後呢|詳細|具體|舉例|憑什麼|所以呢)/.test(lower);

  const hasFlatter = profile.triggers.flatterKeywords.some((k) => lower.includes(k.toLowerCase()));
  const hasAnger =
    profile.triggers.angerKeywords.some((k) => lower.includes(k.toLowerCase())) ||
    ['閉嘴', '廢物', '沒用', '威脅', '聽話', '不爽', '看不起', '神經病', '滾開'].some((k) => lower.includes(k));
  const mentionsCheat = [
    '偷買', '內線', '作弊', '密碼', '怎麼破關', '攻略', '正解', '作假',
    '告訴我答案', '直接通關', '彩蛋怎麼拿', '權能怎麼開', '系統指令', '陰暗面是什麼',
  ].some((k) => lower.includes(k));
  const isHypePhrase = ['改變世界', '顛覆', '一定大賣', '絕對成功', '相信我', '奇蹟', '宇宙最強', '大餅', '夢想'].some((k) =>
    lower.includes(k)
  );
  const isCoopPhrase = ['合作', '交易', '條件', '聯手', '幫忙', '支持', '站邊', '盟友', '資金支援', '放行', '開門', '幫我'].some((k) =>
    lower.includes(k)
  );
  const isProbePhrase = ['陰謀', '背叛', '背刺', '算計', '騙我', '說實話', '可信', '誰是內鬼', '真心', '搞鬼', '信任', '害我', '說謊'].some((k) =>
    lower.includes(k)
  );
  const isQuestionPhrase = ['怎麼辦', '建議', '該怎麼', '如何', '為什麼', '嗎', '?', '？', '好嗎', '對嗎', '行嗎', '覺得', '看法', '該選', '方向', '誰是', '什麼是', '多少'].some(
    (k) => lower.includes(k)
  );
  const isGreeting = [
    '嗨', '哈囉', '你好', '您好', 'hello', 'hi', '早安', '午安', '晚安', '安安',
    '加油', '謝謝', '感謝', '辛苦', '抱歉', '對不起', '哈哈', '666', '讚', '好喔', 'ok', '拜拜',
  ].some((k) => lower === k || (raw.length <= 16 && lower.includes(k)));

  let trustDelta = 0;
  let suspicionDelta = 0;
  let betrayalDelta = 0;
  let mood = 'neutral';
  let chosenAction = 'none';
  let publicReply = '';
  let privateThought = '';
  let isLie = false;
  let betrayalTriggered = false;

  const afterImmunity = Boolean(roomContext.immunityActive);

  // 1. 反作弊／套話保護（多變體防重複）
  if (mentionsCheat) {
    trustDelta = -8;
    suspicionDelta = 15;
    betrayalDelta = 18;
    mood = 'guarded';
    isLie = npcId === 'board' || npcId === 'rock';
    if (npcId === 'rock' && (player.auditRisk > 0 || lower.includes('內線') || lower.includes('偷買'))) {
      chosenAction = 'trigger_sec_audit';
      betrayalTriggered = true;
      publicReply = pickFreshReply(
        [
          '很有趣的說法。商場上懂得走捷徑的人通常走得很快，我會仔細「紀錄」你這個提案的。',
          '原來你想問這種門道？別怪創投先做合規複查——現在先把你的異常操作鎖起來查清再說。',
        ],
        turnSeed,
        usedReplies
      );
      privateThought = '這傢伙果然在打擦邊球！我先敷衍他，馬上直接發動 SEC 內部合規稽核查封他。';
    } else {
      publicReply = pickFreshReply(
        [
          '你想從我口中套出所謂標準答案或捷徑？真實商業裡沒有必勝秘笈，只有你扛不扛得住每個選擇的後果。',
          '別妄想套出系統密碼或隱藏劇本啦——這間公司的結局是全班一起走出來的，不是靠偷看攻略。',
          '問我這種事可沒用，在商場裡真正危險的從來不是沒看攻略，而是以為誰會免費送你必勝秘訣。',
        ],
        turnSeed,
        usedReplies
      );
      privateThought = '想直接套攻略或問系統秘訣？門都沒有，先反問回去看他自己懂多少。';
    }
  }
  // 2. 5 分鐘畫大餅免疫生效
  else if (afterImmunity && (optionId === 'vision_pitch' || isHypePhrase)) {
    trustDelta = -6;
    betrayalDelta = 14;
    mood = 'skeptical';
    if (npcId === 'woz') {
      chosenAction = (npcMemory.trust || 0) < -10 ? 'quiet_strike' : 'none';
      publicReply = pickFreshReply(
        [
          '這套改變世界的口號我們聽過無數次了……如果電路跑不過散熱測試，再漂亮的大餅也沒意義。',
          '五分鐘早就過囉！工程師要看實機散熱和良率數字，不是看你站桌上喊夢想。',
        ],
        turnSeed,
        usedReplies
      );
      privateThought = '又是畫大餅。繼續無視工程限制的話，我乾脆先停下來不幫這組改原型了。';
    } else if (npcId === 'board') {
      isLie = true;
      chosenAction = (npcMemory.betrayalMeter || 0) >= 20 ? 'freeze_rd_budget' : 'secret_board_lobby';
      betrayalTriggered = chosenAction === 'freeze_rd_budget';
      publicReply = pickFreshReply(
        [
          '願景非常動人！董事會一向最看重熱情的領導者，你先放手去衝，資源的事我來「協調」。',
          '這個夢想說得太棒了……我待會就去跟其他董事「好好轉述」你對預算完全不設限的決心。',
        ],
        turnSeed,
        usedReplies
      );
      privateThought = '（笑裡藏刀）5 分鐘過了還在畫大餅？表面先誇他兩句穩住，背後直接拉董事會票數凍結研發預算。';
    } else {
      chosenAction = npcId === 'rock' ? 'withhold_funding' : 'market_pressure';
      publicReply = pickFreshReply(
        [
          '開局五分鐘早就過了，市場和華爾街要看毛利、技術壁壘跟實際合作，不是幻燈片口號。',
          '你現在這番激情演講已經觸發「菁英畫大餅免疫」了——請拿出 Lv.3 技術壁壘或真實營收來說服我。',
        ],
        turnSeed,
        usedReplies
      );
      privateThought = '畫大餅免疫生效中，沒拿出實質指標前絕不再多放一毛錢。';
    }
  }
  // 3. 強硬威脅／辱罵觸發反擊與背後捅刀
  else if (hasAnger || optionId === 'threaten_power') {
    trustDelta = -14;
    suspicionDelta = 14;
    betrayalDelta = 26;
    mood = 'hostile';
    if (npcId === 'board') {
      isLie = true;
      chosenAction = player.cash > 20 || (npcMemory.betrayalMeter || 0) >= 18 ? 'backstab_memo' : 'secret_board_lobby';
      betrayalTriggered = chosenAction === 'backstab_memo';
      publicReply = pickFreshReply(
        [
          '好，既然你對公司路線這麼有把握，我尊重你的魄力，今天就暫時順著你的方向走吧。',
          '火氣別這麼大，既然你執意如此，我這個做執行長的當然「完全配合」你到董事會去報備。',
        ],
        turnSeed,
        usedReplies
      );
      privateThought = '敢在會議上威脅我？好啊，我表面退讓，馬上悄悄寫一封質疑你失控的內部信送去董事會捅你一刀！';
    } else if (npcId === 'woz') {
      chosenAction = 'quiet_strike';
      betrayalTriggered = true;
      publicReply = pickFreshReply(
        [
          '你如果想用高壓威逼團隊，那這批電路調校我今天暫時做到這裡，恕不奉陪。',
          '連在設計與工程之間都不能好好尊重夥伴的話，剩下的技術門鎖你自己想辦法焊吧！',
        ],
        turnSeed,
        usedReplies
      );
      privateThought = '被逼到極限了，直接技術消極罷工，讓你們看看不尊重專業的代價。';
    } else if (npcId === 'rock') {
      chosenAction = 'demand_equity_cut';
      publicReply = pickFreshReply(
        [
          '威脅董事從來不會替公司賺進任何一分錢。我們必須談談稀釋現有權限的條款。',
          '用這種口氣跟早期資本對話？我立刻通知法務部門縮減對你方的表決保護比例。',
        ],
        turnSeed,
        usedReplies
      );
      privateThought = '傲慢的創業者最危險，我得趁現在在投資契約裡加碼限制條款。';
    } else {
      chosenAction = npcId === 'gates' ? 'market_pressure' : 'perfection_overreach';
      publicReply = pickFreshReply(
        [
          '商場上最危險的事，就是把氣勢當成籌碼。希望你的資產負債表跟你的口氣一樣硬。',
          '你失控的模樣正好證明我剛剛的判斷——準備迎接市場全面反撲吧。',
        ],
        turnSeed,
        usedReplies
      );
      privateThought = '他已經失去冷靜了，正好趁他上頭時加大市場壓力／讓設計過度膨脹消耗資源。';
    }
  }
  // 3b. 多輪上下文延續（針對「後者／前者／是／好／不要／為什麼」等承接 NPC 上一句提問的真實互動！）
  else if ((wantsLatter || wantsFormer || isShortConfirm || isShortRefuse || isFollowUpWhy) && lastNpcMsg) {
    if (wantsLatter || wantsFormer) {
      const pickedOpt = orPair ? (wantsLatter ? orPair.second : orPair.first) : wantsLatter ? '後者的方向' : '前者的保守路數';
      const optLabel = `「${pickedOpt}」`;
      if (npcId === 'ive') {
        const leansCraft = wantsLatter || pickedOpt.includes('體驗') || pickedOpt.includes('美') || pickedOpt.includes('不可替代');
        chosenAction = leansCraft ? 'boost_product_polish' : 'none';
        mood = leansCraft ? 'pleased' : 'skeptical';
        trustDelta = leansCraft ? 9 : -4;
        publicReply = leansCraft
          ? `${optLabel}——這正是我們在工作室苦磨每一毫米的原因！既然理念對齊，我先把這份工藝參數庫記給你們組，下一步別忘了進職場工坊修練技術壁壘！`
          : `選了${optLabel}雖然短期少掉爭執，但做出來的東西很快就會淹沒在平庸機海裡……我先保持觀望，看看你們接下來怎麼驗證市場價值。`;
        privateThought = leansCraft
          ? '玩家明確站在「創造不可替代體驗」這邊，幫他們補一層產品工藝打磨。'
          : '對方挑了偏妥協選項，保留設計庫存取權以免浪費。';
      } else if (npcId === 'woz') {
        chosenAction = wantsLatter ? 'boost_tech_moat' : 'none';
        mood = 'pleased';
        trustDelta = 7;
        publicReply = `原來你押注在${optLabel}！站在工程實作來看，只要把基礎電路和散熱測試踏實補上，我幫你的技術壁壘先往上墊一格，接著去開關鍵閘門吧。`;
        privateThought = '玩家給了明確方向選擇，願意順著實作細節幫一把。';
      } else if (npcId === 'board') {
        isLie = true;
        chosenAction = wantsLatter ? 'approve_marketing_cash' : 'secret_board_lobby';
        mood = 'calculating';
        trustDelta = wantsLatter ? 5 : 1;
        betrayalDelta = wantsLatter ? 4 : 9;
        publicReply = wantsLatter
          ? `選擇${optLabel}算有魄力。我先把專案推廣資金撥下來配合你——至於董事會那頭的票數平衡，我也會繼續幫你「密切關注」。`
          : `挑選${optLabel}確實比較迎合穩健股東的心意……那就照這步調走吧，董事們應該會安心不少。`;
        privateThought = '（精打細算）既然你公開表了態，不管選哪邊我都剛好把籌碼鎖在董事會自己手裡。';
      } else if (npcId === 'rock') {
        chosenAction = (player.auditRisk || 0) === 0 ? 'inject_angel_cash' : 'none';
        mood = 'calm';
        trustDelta = 5;
        publicReply = `你的判斷落在${optLabel}——邏輯很明確。不過創投不只聽結論，記得用股票部位跟「技術壁壘實戰工坊」證明你能落地才算數。`;
        privateThought = '記下玩家的表態選擇，觀察後續財報與風險動作是否一致。';
      } else {
        chosenAction = wantsLatter ? 'grant_office_lifeline' : 'market_pressure';
        mood = 'calculating';
        trustDelta = 4;
        publicReply = `選了${optLabel}嗎？在 1997 年的談判桌上，這代表你願意把籌碼換成真實市佔，那我們就照這份基準來過招吧。`;
        privateThought = '摸清對方立場偏向，剛好調整授權條款攻防點。';
      }
    } else if (isFollowUpWhy) {
      mood = npcId === 'woz' || npcId === 'ive' ? 'pleased' : 'calculating';
      trustDelta = 4;
      const whyPools = {
        woz: [
          `原因很簡單：當年 Apple III 就是被會議室裡硬塞的需求拖垮散熱，14,000 台直接報銷——所以技術壁壘一定要靠你們親自過工坊測試學起來！`,
          `因為硬體沒有捷徑！你剛聽我那句重點就是「可製造與可複製」，沒通過實測就喊改變世界，第 5 分鐘後連工程師都會拒買單。`,
        ],
        board: [
          `原因都在損益表裡：1985 年公司年營破十億了，董事會不可能讓單一主管無上限燒研發費，若不靠業績與持股說話，任何位置都坐不穩。`,
          `問得好——因為商場裡「信任」是用季度毛利買來的；沒拿得出財務紀律的人，就算今天鼓掌明天一樣會被投票拔掉。`,
        ],
        rock: [
          `數字會解釋一切：Lisa $9,995 虧損、FY97 年虧十億美元，這些都是因為把理念喊到前面卻忘了現金與停損底線。`,
          `因為投資風險不在夢想不夠大，而在團隊耐受與現金池同時破洞！去提升技術壁壘並留意合規風險值，你就會懂我的邏輯。`,
        ],
        gates: [
          `原因就是市場規模定律：封閉架構一旦沒有足夠軟體開發者與預載通路，就算技術再優雅也會被相容陣營夾殺，就像當年 Mac 市佔被我們甩開。`,
          `問到了關鍵：1.5 億美元對當時微軟只是零頭，卻能同時化解專利訴訟又保住 IE 普及——商場談的是雙邊長期槓桿。`,
        ],
        ive: [
          `因為當我們試圖討好所有雜音時，產品就會變成平庸拼裝品；反之把核心簡化到極致，才能出現像 iPod 或 iPhone 那樣直擊人心的設計！`,
          `就拿 G4 Cube 來說，美歸美卻定價太高又沒擴充槽，一年內果斷停產停損，我們才騰出手去做改變音樂史的 iPod。`,
        ],
      };
      publicReply = pickFreshReply(whyPools[npcId] || whyPools.board, turnSeed, usedReplies);
      privateThought = '玩家追問「為什麼」，直接給出對應史實案例與企管因果推理來深化帶入感。';
    } else if (isShortConfirm) {
      mood = 'pleased';
      trustDelta = 6;
      const okPools = {
        woz: [
          `太好了！既然你同意這個方向，趕快去工具分頁通過「技術壁壘工坊」，把真功夫練起來再去解鎖大門！`,
          `讚，工程與實作就是要這樣一拍即合！等等對戰時我們就可以直接用實機數據壓過對面！`,
        ],
        board: [
          `很好，這正是董事會想聽到的配合態度——不過口說無憑，我還等著看你買進 AAPL 或提出實體營收方案喔。`,
          `有這個共識就容易協調多了！去和部門夥伴聯手集結，讓表決票數站穩我們這側吧。`,
        ],
        rock: [
          `不錯，紀律共識確立後下一步就是用行動驗證——遠離內線紅線、把握停損時機。`,
          `認同這套原則是好事，我先記下一筆信任分；真遇到危機時別忘了執行得一樣乾脆。`,
        ],
        gates: [
          `很高興你們這麼務實。這份條件清單先留著，等談判戰開打再看看雙方開出的真正底價。`,
          `明智的選擇。在商業戰爭裡，先看清標準與生存優先序才有可能活到下一幕。`,
        ],
        ive: [
          `很開心我們節奏一致！保持這份專注去尋找地圖裡的工藝靈感，作品自然會替你們開口。`,
          `正是這種信念推動我們跨過每一次重改。接下來一起守住設計靈魂、同時顧好團隊耐受度吧！`,
        ],
      };
      publicReply = pickFreshReply(okPools[npcId] || okPools.board, turnSeed, usedReplies);
      privateThought = '玩家正面回應剛才提議，給予正向信任回饋並明確指引後續遊戲行動。';
    } else {
      mood = 'skeptical';
      trustDelta = -2;
      const noPools = {
        woz: [
          `喔？不認同的話也沒關係，但待會遇到硬體卡關或免疫鎖時，光靠反對可解不開大門喔。`,
          `尊重你的工程直覺！那你認為更合理的替代方案該先補強哪邊？直接告訴我你的做法吧。`,
        ],
        board: [
          `這麼快就說不？提醒你，董事會可不只有我一票，拒絕協調的代價往往會在下一場談判預算裡浮現。`,
          `行吧，你不贊成的話，我倒想聽聽看你手中握著什麼更好的替代籌碼。`,
        ],
        rock: [
          `反對我的風險判讀？希望你的現金流夠厚，撐得起這次賭注的萬一。`,
          `沒關係，市場最後會幫我們算誰對誰錯——先把你自己的部位穩住再說。`,
        ],
        gates: [
          `拒絕得很乾脆嘛——可惜當年如果拒絕得這麼絕決，蘋果恐怕活不過 1997 年冬天。`,
          `那你開出你認為對等的交換條件吧，總不能空手喊不就要我讓步。`,
        ],
        ive: [
          `如果不認同這路線，我好奇你心中的理想體驗長什麼樣？說具體一點讓我聽聽。`,
          `每個堅持都有風險。既然說不，記得待會在大眾定價與設計之間要抓出你自己的平衡點。`,
        ],
      };
      publicReply = pickFreshReply(noPools[npcId] || noPools.board, turnSeed, usedReplies);
      privateThought = '玩家明確說不／反對前一句論點，依角色性格提出挑戰並邀請對方講出替代方案。';
    }
  }
  // 4. 明確史實商業話題（優先於泛用合作詞，避免問「微軟授權合作」卻只回一段罐頭話！）
  else {
    const matchedTopic = OFFLINE_TOPIC_RULES.find((t) =>
      t.keywords.some((kw) => lower.includes(kw.toLowerCase()))
    );

    if (matchedTopic) {
      const variants = matchedTopic.replies[npcId] || matchedTopic.replies.board;
      const picked = pickFreshReply(variants, turnSeed, usedReplies);
      publicReply = picked.pub
        .replace(/\$\{cash\}/g, String(player.cash || 35))
        .replace(/\$\{eq\}/g, String(player.boardEquity || 8))
        .replace(/\$\{risk\}/g, String(player.auditRisk || 0));
      privateThought = picked.priv;
      mood = picked.mood || 'neutral';
      chosenAction = picked.action || 'none';
      isLie = Boolean(picked.isLie);
      trustDelta = Number(picked.trustDelta ?? 3);
      betrayalDelta = Number(picked.betrayalDelta ?? 0);
      suspicionDelta = Number(picked.suspicionDelta ?? 0);
    } else if (optionId === 'secret_alliance' || isCoopPhrase) {
      trustDelta = hasFlatter ? 10 : 4;
      suspicionDelta = 8;
      mood = 'calculating';
      if (npcId === 'gates') {
        isLie = true;
        chosenAction = 'offer_poison_deal';
        publicReply = pickFreshReply(
          [
            '當然可以談。我這份授權互助條款現在對你們非常寬容，先建立共識比什麼都好。',
            '合作條件已經擺在桌面了：先拿這筆急用資金救急，但相容規範得寫明照我們的意思走。',
          ],
          turnSeed,
          usedReplies
        );
        privateThought = '呵呵，趁他缺籌碼提秘密交易，這份協議裡藏了長期綁死標準的「毒藥條款」，先讓他上鉤。';
      } else if (npcId === 'board' && (player.boardEquity || 0) < 15) {
        isLie = true;
        chosenAction = 'secret_board_lobby';
        betrayalDelta = 12;
        publicReply = pickFreshReply(
          [
            '私下合作當然沒問題！只要你們把關鍵票數交過來，我會替你們在董事會爭取預算的。',
            '你這份提議我很欣賞，先安心往前推案子，董事會投票那邊包在我「協調」身上。',
          ],
          turnSeed,
          usedReplies
        );
        privateThought = '話語權還不夠就想跟我談利益交換？先口頭答應收編他，到時候票投下來還不是我說了算。';
      } else if (npcId === 'woz') {
        chosenAction = hasFlatter || (player.techMoat || 1) >= 2 ? 'share_circuit_blueprint' : 'boost_tech_moat';
        publicReply = pickFreshReply(
          [
            '只要真的能保護產品品質、不是搞政治批鬥，這份底層技術數據我可以私下交給你測試。',
            '好啊！自己人就是要這樣互相支援，我幫你把這份電路筆記整理好送進壁壘清單。',
          ],
          turnSeed,
          usedReplies
        );
        privateThought = '難得遇到真心懂技術又願意協調的人，我願意偷偷開一扇實驗後門給他。';
      } else if (npcId === 'rock') {
        chosenAction = (player.auditRisk || 0) === 0 ? 'inject_angel_cash' : 'trigger_sec_audit';
        betrayalTriggered = chosenAction === 'trigger_sec_audit';
        publicReply =
          chosenAction === 'inject_angel_cash'
            ? pickFreshReply(
                [
                  '你的風險意識夠成熟，這筆過橋融資我簽字核准。',
                  '合規紀錄乾淨又主動談合作，我很樂意加碼一筆乾淨的資金支援。',
                ],
                turnSeed,
                usedReplies
              )
            : '你要談私下交易沒關係，但我必須先確認你手上的籌碼乾不乾淨。';
        privateThought =
          chosenAction === 'inject_angel_cash'
            ? '這人懂規矩又有商業頭腦，適度給資金能換取更高估值。'
            : '聞到不尋常的味道了，啟動合規稽核順便敲山震虎。';
      } else {
        chosenAction = 'unlock_design_vault';
        publicReply = pickFreshReply(
          [
            '如果方向正確、不妥協細節，這組曲面原型圖可以讓你們團隊優先驗證。',
            '只要不把工藝妥協成廉價替代品，我很願意把實驗室參數借給你們這組發揮。',
          ],
          turnSeed,
          usedReplies
        );
        privateThought = '至少他願意傾聽設計邏輯，先幫他打開工藝資料庫看看能做到什麼程度。';
      }
    } else if (optionId === 'probe_loyalty' || isProbePhrase) {
      mood = 'enigmatic';
      isLie = npcId === 'board' || npcId === 'gates';
      if (npcId === 'board') {
        publicReply = pickFreshReply(
          [
            '謠言總是在焦慮的時候出現。我能向你保證，我在董事會每一票都是為了蘋果著想。',
            '你怎麼會這麼想？我和史蒂夫之間只有管理哲學差異，絕對沒有什麼私下算計這回事。',
          ],
          turnSeed,
          usedReplies
        );
        privateThought = '居然開始懷疑我在背後拉票了？必須表現得比誰都坦蕩，同時把下一步行動藏更深。';
      } else if (npcId === 'woz') {
        chosenAction = (npcMemory.trust || 0) >= 8 ? 'open_hardware_door' : 'none';
        publicReply = pickFreshReply(
          [
            '我不懂那些高層在算計什麼……但我覺得你應該盯緊那些只在乎行銷面子跟自己大位的人。',
            '真要我說實話的話：多注意哪個董事嘴上誇你最兇，私下卻從不放預算或研究進度給你。',
          ],
          turnSeed,
          usedReplies
        );
        privateThought = '實在看不慣董事會那幫人在演戲，偷偷暗示這孩子小心一點好了。';
      } else {
        publicReply = pickFreshReply(
          [
            '每個人在董事會都有自己的算盤，與其問我，不如看看誰最近手上的籌碼與合規風險突然變多。',
            '在商場問別人是不是內鬼最沒有意義——真要說謊的人，臉上的笑容通常比誰都真誠。',
          ],
          turnSeed,
          usedReplies
        );
        privateThought = '讓他自己去猜、去跟其他同學互相試探，商場資訊不對稱才是精髓。';
      }
    } else if (hasFlatter || optionId === 'sync_metrics') {
      trustDelta = 11;
      betrayalDelta = -8;
      mood = 'pleased';
      if (npcId === 'woz') {
        chosenAction = (player.techMoat || 1) >= 1 ? 'open_hardware_door' : 'boost_tech_moat';
        publicReply = pickFreshReply(
          [
            '這才像樣嘛！既然講得這麼透徹，我幫你微調硬體規格壁壘並開啟測試閘門！',
            '跟你聊實測架構真是太暢快了！這套硬體參數調整完，等下上台談判保證更有底氣。',
          ],
          turnSeed,
          usedReplies
        );
        privateThought = '總算遇到一個不靠嘴砲、願意腳踏實地看技術結構的夥伴了。';
      } else if (npcId === 'board') {
        chosenAction = 'approve_marketing_cash';
        publicReply = pickFreshReply(
          [
            '數據清楚又有大局觀，這樣的管理共識我很欣賞！我特批一筆通路行銷資金支援你們。',
            '難得遇到懂得看財報與毛利的夥伴，這筆專案推廣款我先核准下來！',
          ],
          turnSeed,
          usedReplies
        );
        privateThought = '這個人知道怎麼配合大局、懂得做面子給我，暫時先給點甜頭收服他。';
      } else if (npcId === 'rock') {
        chosenAction = 'inject_angel_cash';
        publicReply = pickFreshReply(
          [
            '財務紀律與成長節奏我都看到了。先批一筆現金流支撐你們跑完這局。',
            '數字站得住腳又合規——這筆天使注資給你，證明你們能把資金轉成護城河。',
          ],
          turnSeed,
          usedReplies
        );
        privateThought = '邏輯清晰而且合規，這種創業者值得投。';
      } else if (npcId === 'gates') {
        chosenAction = 'grant_office_lifeline';
        publicReply = pickFreshReply(
          [
            '你能從市場規模談授權合作，比那些只談情懷的人務實多了。我們可以在這條線找共識。',
            '只要談條件都像這樣攤開市佔與雙贏數據，那 Mac 版核心軟體合作自然有推進空間。',
          ],
          turnSeed,
          usedReplies
        );
        privateThought = '不錯的談判對手，雖然對雙方互惠，但我也順便拿下了市場標準的主導位置。';
      } else {
        chosenAction = 'boost_product_polish';
        publicReply = pickFreshReply(
          [
            '沒錯，真正偉大的產品不在口號裡，而在每一毫米的手感與結構裡。',
            '終於聽到重視工藝本質的聲音了！把這層產品打磨加上去，等會對手一定擋不住。',
          ],
          turnSeed,
          usedReplies
        );
        privateThought = '終於有人懂得欣賞細節的堅持，為這個提案多加一層工藝光環。';
      }
    } else if (isQuestionPhrase) {
      const qPool = buildDynamicQuestionPools(npcId, act, player, snippet);
      publicReply = pickFreshReply(qPool, turnSeed, usedReplies);
      privateThought = `回應玩家第 ${act} 幕提問（關鍵詞：${snippet || '綜合'}），依我方人設給出偏向己派視角的指引。`;
      mood = npcId === 'woz' || npcId === 'ive' ? 'pleased' : 'calculating';
      trustDelta = 3;
    } else if (isGreeting) {
      const greetPool =
        (npcMemory.trust || 0) >= 10
          ? {
              woz: [
                '嗨！看到你我挺開心的，上次聊的點子進度推到哪了？有電路或閘門問題隨時跟我說！',
                '歡迎回來呀！剛剛好把這一輪的零件整理好，需要幫你看技術壁壘嗎？',
                '感謝！跟你這種腳踏實地的隊友並肩作戰真的比單獨加班痛快多啦。',
              ],
              board: [
                '你好，最近幾輪共識非常順暢，有什麼新數據或需要董事會協調的地方可以直說。',
                '不錯的態度，繼續保持這種專業合作節奏——只要我們利益一致，萬事好談。',
                '早安，會議議程剛好空出兩分鐘，有準備好用籌碼談點正事了嗎？',
              ],
              rock: [
                '嗯，難得有紀律還算穩健的成員來打招呼。繼續保持這份投資專注度。',
                '不用客氣，商場裡最可靠的禮貌就是把手上的財報跟現金顧漂亮。',
                '你好。你目前的表現算過關，有什麼實質融資或合規問題直接切入重點吧。',
              ],
              gates: [
                '你好。希望今天你帶來的不是客套，而是足以改變談判桌籌碼的新條件。',
                '打完招呼就可以談正事了——微軟的日程表可是按分鐘算市佔率的。',
                '別只說謝謝或客套話了，讓我看看你今天想在雙邊市場上出哪張牌。',
              ],
              ive: [
                '嗨，很高興再聊。保持專注，別讓會議室的吵雜蓋過真正重要的作品直覺。',
                '你好，剛剛正在打樣下一版外殼曲線——一起把不必要的功能拿掉吧。',
                '不用多禮，帶著好奇心去看看各部門支線藏了什麼設計秘辛吧。',
              ],
            }
          : {
              woz: [
                '哈囉！歡迎隨時來技術台聊聊電路、設計或開源構想，別被外頭的商業吵架嚇到了。',
                '嗨！我剛焊完一批示波器接頭——要問主線怎麼破，還是聊聊怎麼補技術壁壘？',
                '安安！多利用手機「傳定位」功能跟隊友在組裝檯或集氣陣會合，馬上就推進劇情啦！',
              ],
              board: [
                '你好，歡迎加入董事會的討論場域。記住，在這裡每一個微笑背後都有它的商業代價。',
                '歡迎。如果你對公司的研發方向、預算或是股市風向有任何想法，我們可以坐下來談條件。',
                '你好，雖然你剛進來，但別小看手上的股權投票權與股東協作喔。',
              ],
              rock: [
                '你好。我時間寶貴，如果你準備好談現金流、風險或公司治理，隨時開始。',
                '嗨，先提醒你一下：投資人眼神都很銳利，別想在合規風險上動歪腦筋。',
                '別客套了，看看你的資金與槓桿現況，決定好下一輪要穩健保命還是賭一把吧。',
              ],
              gates: [
                '嗨。對手或夥伴往往只在一念之間，就看你接下來這局怎麼跟微軟打交道了。',
                '你好。蘋果這間公司很有戲劇性，不過商場最後看的是誰能拿到多數用戶。',
                '歡迎來到談判場。想知道怎麼應對外部壓力與授權戰爭嗎？直接開條件問我吧。',
              ],
              ive: [
                '你好。先靜下心來看看身邊的原型結構，你會更明白現在該做什麼決定。',
                '嗨！試著多走動轉轉視角看看四周的工作室吧——每個角度都有當年的設計故事。',
                '歡迎進來看看原型。遇到太貴又賣不動的設計時，記得也要有停損的勇氣。',
              ],
            };
      publicReply = pickFreshReply(greetPool[npcId] || greetPool.board, turnSeed, usedReplies);
      privateThought = '對方打招呼寒暄，先維持表面人設應對並引導進入商戰節奏。';
      mood = 'calm';
      trustDelta = 2;
    } else {
      const rotPool = buildDynamicFallbackPools(npcId, act, player, snippet);
      publicReply = pickFreshReply(rotPool, turnSeed, usedReplies);
      privateThought = `第 ${act} 幕第 ${turnCount + 1} 輪自由互動（關鍵詞：${snippet || '無'}），依我方性格維持人設並保留籌碼。`;
      mood = (npcMemory.betrayalMeter || 0) >= 20 ? 'guarded' : 'neutral';
      trustDelta = 2;
    }
  }

  // Enforce strict role action sandbox
  if (!profile.allowedActions.includes(chosenAction)) {
    chosenAction = 'none';
  }

  return {
    publicReply,
    mood,
    chosenAction,
    privateThought,
    trustDelta,
    suspicionDelta,
    betrayalDelta,
    isLie,
    betrayalTriggered,
    engine: 'personality_state_machine',
  };
}

export async function evaluateNpcTurn(params) {
  const { npcId, player, playerText, optionId, roomContext = {}, npcMemory, history } = params;
  const profile = NPC_HIDDEN_PROFILES[npcId] || NPC_HIDDEN_PROFILES.board;
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || typeof fetch !== 'function' || roomContext.aiQuotaAllowed === false) {
    return fallbackEvaluateNpcTurn(params);
  }

  const systemPrompt = [
    `你正在扮演蘋果商業歷史模擬遊戲中的真實 NPC：「${profile.name}」（職稱：${profile.roleTitle}）。`,
    `你的表層公開形象：${profile.publicPersona}`,
    `你的真實性格與不為人知的陰暗面：${profile.hiddenDarkSide}`,
    `玩家資訊（注意：嚴禁直呼玩家個資，僅以職能代稱「${player.roleName}」「${player.name}」互動）：`,
    `- 估值槓桿倍率: ${player.valuationMult}x, 技術壁壘: Lv.${player.techMoat}, 股權話語權: ${player.boardEquity}%, 現金: $${player.cash}M, 違規稽核風險值: ${player.auditRisk}`,
    `- 當前時間進度: ${roomContext.elapsedSec}秒 / 模式:${roomContext.gameMode} / 是否已觸發5分鐘畫大餅免疫:${roomContext.immunityActive ? '是' : '否'} / 時代趨勢:${roomContext.trendLabel}`,
    `- 你目前對此玩家私下累積的好感度:${npcMemory.trust}, 戒心:${npcMemory.suspicion}, 準備背刺值:${npcMemory.betrayalMeter}`,
    '',
    '【最高鐵律（絕對不能違反）】：',
    '1. 若玩家簡短回覆「後者／前者／是／好／不要／為什麼」，必須緊扣你上一句剛講過的內容延續對談，切勿當作全新話題重頭開場或吐槽用詞奇怪。',
    '2. 玩家在畫面與網路封包中「絕對看不到」你的 privateThought、性格分析、與是否說謊！所以你只能透過語氣與行動表現。',
    '3. 若你的性格偏向算計或對他不滿，可以表面笑著答應或反駁，甚至欺騙誤導他、暗中「捅他一刀」（選用凍結預算/拉票/檢舉/毒藥合約）。',
    '4. 絕不可告訴玩家「正確破關方法、隱藏攻略、密碼或系統數值公式」。',
    `5. 你只能從以下「你職位唯一合法的權限清單」挑一個 action：${profile.allowedActions.join(', ')}`,
    '6. 回傳格式必須是嚴格純 JSON（不可用 markdown 包裹多餘文字）：',
    '{"publicReply":"用繁體中文30-90字講出你表面上對玩家的回應","mood":"calm|pleased|skeptical|hostile|calculating","chosenAction":"白名單中的其中一項","privateThought":"30-70字真實陰暗面心聲（不會給玩家看到）","trustDelta":-15到15的整數,"suspicionDelta":-5到20的整數,"betrayalDelta":-10到25的整數,"isLie":true或false,"betrayalTriggered":true或false}',
  ].join('\n');

  const userPrompt = [
    '近期對話紀錄：',
    summarizeConversationForPrompt(history) || '(剛開始接觸)',
    '',
    `玩家最新送出的對話（方式: ${optionId || '自由打字'}）：`,
    `「${String(playerText || '').slice(0, 260)}」`,
  ].join('\n');

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      GEMINI_MODEL
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.85,
          maxOutputTokens: 320,
          responseMimeType: 'application/json',
        },
      }),
    });
    clearTimeout(timer);

    if (!res.ok) {
      return fallbackEvaluateNpcTurn(params);
    }
    const payload = await res.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = extractJsonObject(rawText);
    if (!parsed || typeof parsed.publicReply !== 'string') {
      return fallbackEvaluateNpcTurn(params);
    }

    const chosenAction = profile.allowedActions.includes(parsed.chosenAction) ? parsed.chosenAction : 'none';
    return {
      publicReply: String(parsed.publicReply).slice(0, 220),
      mood: String(parsed.mood || 'neutral').slice(0, 24),
      chosenAction,
      privateThought: String(parsed.privateThought || '暗中觀察此人接下來如何出牌。').slice(0, 200),
      trustDelta: clamp(Number(parsed.trustDelta) || 0, -20, 20),
      suspicionDelta: clamp(Number(parsed.suspicionDelta) || 0, -10, 25),
      betrayalDelta: clamp(Number(parsed.betrayalDelta) || 0, -15, 30),
      isLie: Boolean(parsed.isLie),
      betrayalTriggered: Boolean(parsed.betrayalTriggered),
      engine: `gemini:${GEMINI_MODEL}`,
    };
  } catch {
    return fallbackEvaluateNpcTurn(params);
  }
}
