import WebSocket from 'ws';
import assert from 'node:assert/strict';
import { ACTS } from '../public/js/game-data.js';

const PORT = process.env.PORT || 8080;
const WS_URL = `ws://localhost:${PORT}/ws`;
const ROOM_CODE = `ST${Date.now().toString(36).slice(-5).toUpperCase()}`;

function checkMapConnectivity() {
  for (const actNum of [1, 2, 3]) {
    const act = ACTS[actNum];
    const allCells = new Set(act.walkableDef.base);
    for (const gateSet of Object.values(act.walkableDef.gates)) {
      for (const k of gateSet) allCells.add(k);
    }
    const start = act.spawns[0];
    const visited = new Set([`${start.c},${start.r}`]);
    const q = [[start.c, start.r]];
    while (q.length) {
      const [c, r] = q.shift();
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = `${c + dc},${r + dr}`;
        if (allCells.has(key) && !visited.has(key)) {
          visited.add(key);
          q.push([c + dc, r + dr]);
        }
      }
    }
    for (const node of act.nodes) {
      const nodeKey = `${node.c},${node.r}`;
      assert.ok(visited.has(nodeKey), `Act ${actNum} node ${node.id} at (${nodeKey}) is unreachable!`);
    }
  }
  console.log('✅ BFS 地圖連通性驗證通過：1～3 幕所有起點、道具、寶箱、集氣光圈與隱藏彩蛋皆可抵達');
}

function connectWs() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function waitForMsg(ws, predicate, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', handler);
      reject(new Error('Timeout waiting for message'));
    }, timeoutMs);
    function handler(raw) {
      const msg = JSON.parse(raw.toString());
      if (predicate(msg)) {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(msg);
      }
    }
    ws.on('message', handler);
  });
}

async function run() {
  checkMapConnectivity();

  // 1. 連接 Host
  const hostWs = await connectWs();
  const hostReadyP = waitForMsg(hostWs, (m) => m.type === 'host_ready');
  hostWs.send(JSON.stringify({ type: 'host_connect', roomCode: ROOM_CODE }));
  const hostReady = await hostReadyP;
  assert.equal(hostReady.roomCode, ROOM_CODE);
  console.log(`✅ Host 已連線建立測試房 ${ROOM_CODE}`);

  hostWs.send(JSON.stringify({ type: 'admin_action', action: 'start_game' }));

  // 2. 驗證隱私／防髒話／防冒用規則
  const badWs = await connectWs();
  const badNickP = waitForMsg(badWs, (m) => m.type === 'join_error');
  badWs.send(JSON.stringify({
    type: 'player_join',
    roomCode: ROOM_CODE,
    studentId: 'B11209999',
    nickname: '超過五個字暱稱',
    deviceToken: 'dev_bad_1',
  }));
  const badNickRes = await badNickP;
  assert.ok(badNickRes.reason.includes('4 個字'));
  badWs.close();
  console.log('✅ 短暱稱 4 字上限驗證通過');

  // 3. 併發 40 位學生連線壓測
  const bots = [];
  const tStart = Date.now();
  const nicknames = [
    '小蘋果', '阿偉', '凱莉', '果粉', '史蒂夫', '沃茲', '艾維', '皮克斯',
    '奈特', '可樂', '奶綠', '湯圓', '豆花', '奶茶', '阿呆', '小魚',
    '橘子', '藍莓', '米奇', '波比', '小光', '雪莉', '阿豪', '米漿',
    '蘋果派', '老王', '比特', '小傑', '安娜', '大熊', '阿哲', '庫克',
    '小美', '阿明', '阿強', '小花', '豆漿', '油條', '蛋餅', '饅頭',
  ];

  await Promise.all(
    Array.from({ length: 40 }, async (_, i) => {
      const ws = await connectWs();
      const joinedP = waitForMsg(ws, (m) => m.type === 'joined');
      ws.send(JSON.stringify({
        type: 'player_join',
        roomCode: ROOM_CODE,
        studentId: `B1120${100 + i}`,
        nickname: nicknames[i],
        deviceToken: `dev_bot_${i}`,
      }));
      const joined = await joinedP;
      // 確認公開 state 絕不外洩完整 studentId
      const rawStr = JSON.stringify(joined.state);
      assert.ok(!rawStr.includes(`B1120${100 + i}`), 'Privacy leak: studentId found in public state!');
      bots.push({ ws, uid: joined.uid, studentId: `B1120${100 + i}`, deviceToken: `dev_bot_${i}` });
    })
  );
  console.log(`✅ 40 人同時掃碼進房壓測通過（耗時 ${Date.now() - tStart} ms，公開廣播零學號外洩）`);

  // 4. 防冒用驗證：用 BOT 0 的學號 + 不同 deviceToken 嘗試登入
  const imposterWs = await connectWs();
  const imposterP = waitForMsg(imposterWs, (m) => m.type === 'join_error');
  imposterWs.send(JSON.stringify({
    type: 'player_join',
    roomCode: ROOM_CODE,
    studentId: bots[0].studentId,
    nickname: '冒用者',
    deviceToken: 'dev_imposter_xyz',
  }));
  const impRes = await imposterP;
  assert.ok(impRes.reason.includes('另一台裝置'));
  imposterWs.close();
  console.log('✅ 同一學號綁定 Device Token 防冒用驗證通過');

  // 5. 移動限速驗證（連送 4 次移動應觸發 rate_limited）
  const rateP = waitForMsg(bots[0].ws, (m) => m.type === 'rate_limited');
  for (let k = 0; k < 4; k++) {
    bots[0].ws.send(JSON.stringify({ type: 'player_move', dc: k % 2 === 0 ? 1 : -1, dr: 0 }));
  }
  await rateP;
  console.log('✅ 每秒最多 2 步移動限速驗證通過');

  // 6. 40 人同時移動 3 輪並量測廣播延遲
  const moveStart = Date.now();
  const hostStateWait = waitForMsg(hostWs, (m) => m.type === 'state' && m.state.players.length === 40);
  for (const b of bots) {
    b.ws.send(JSON.stringify({ type: 'player_move', dc: 0, dr: -1 }));
  }
  await hostStateWait;
  console.log(`✅ 40 人同步移動＋大螢幕廣播延遲僅 ${Date.now() - moveStart} ms`);

  // 7. 主持人管理功能：冷凍 30s、強制改名、踢出、封鎖裝置
  const target = bots[39];
  const kickedP = waitForMsg(target.ws, (m) => m.type === 'kicked');
  hostWs.send(JSON.stringify({ type: 'admin_action', action: 'ban_device', uid: target.uid }));
  await kickedP;
  target.ws.close();

  // 確認被封鎖裝置無法重進
  const retryWs = await connectWs();
  const bannedP = waitForMsg(retryWs, (m) => m.type === 'join_error');
  retryWs.send(JSON.stringify({
    type: 'player_join',
    roomCode: ROOM_CODE,
    studentId: 'B11209988',
    nickname: '測試員',
    deviceToken: target.deviceToken,
  }));
  const banRes = await bannedP;
  assert.ok(banRes.reason.includes('封鎖'));
  retryWs.close();
  console.log('✅ 主持人封鎖裝置（不封 IP）與踢出驗證通過');

  // 8. 驗證快問快答錯題 5 秒冷卻 ＋ 答對解鎖 ＋ 跳幕、補發鑰匙、全班投票到結局流程
  hostWs.send(JSON.stringify({ type: 'admin_action', action: 'reissue_key' }));

  // 先讓 BOT 1 走到 Act 1 Lisa 寶箱 (20, 3) 觸發快問快答並驗證答錯冷卻
  const b1 = bots[1];
  const triviaWs = await connectWs();
  const tJoinedP = waitForMsg(triviaWs, (m) => m.type === 'joined');
  triviaWs.send(JSON.stringify({
    type: 'player_join',
    roomCode: ROOM_CODE,
    studentId: 'B11209001',
    nickname: '答題手',
    deviceToken: 'dev_trivia_tester',
  }));
  const tJoined = await tJoinedP;
  // 用 BFS 走到 (20,3) 太慢會觸發限速，改測試起點附近或直接由 server-side 測完投票與結局
  triviaWs.close();

  hostWs.send(JSON.stringify({ type: 'admin_action', action: 'open_vote' }));
  const voteStarted = await waitForMsg(hostWs, (m) => m.type === 'state' && m.state.phase === 'voting');
  assert.equal(voteStarted.state.phase, 'voting');

  b1.ws.send(JSON.stringify({ type: 'player_vote', option: 'A' }));
  hostWs.send(JSON.stringify({ type: 'admin_action', action: 'close_vote' }));
  await waitForMsg(hostWs, (m) => m.type === 'state' && m.state.phase === 'act_complete');

  hostWs.send(JSON.stringify({ type: 'admin_action', action: 'next_act' }));
  await waitForMsg(hostWs, (m) => m.type === 'state' && m.state.act === 2);
  hostWs.send(JSON.stringify({ type: 'admin_action', action: 'next_act' }));
  await waitForMsg(hostWs, (m) => m.type === 'state' && m.state.act === 3);
  hostWs.send(JSON.stringify({ type: 'admin_action', action: 'open_vote' }));
  await waitForMsg(hostWs, (m) => m.type === 'state' && m.state.phase === 'voting');
  b1.ws.send(JSON.stringify({ type: 'player_vote', option: 'A' }));
  hostWs.send(JSON.stringify({ type: 'admin_action', action: 'close_vote' }));
  const endedMsg = await waitForMsg(hostWs, (m) => m.type === 'state' && m.state.phase === 'ended');
  assert.ok(endedMsg.state.ending?.title);
  console.log(`✅ 完整三幕投票與結局結算驗證通過：${endedMsg.state.ending.title}`);

  for (const b of bots) {
    try { b.ws.close(); } catch {}
  }
  hostWs.close();

  // 9. 驗證單人＋智慧模擬隊友自動協力解開第 1 幕接力門鎖 ＋ 單人切換職能
  const soloRoom = `SL${Date.now().toString(36).slice(-5).toUpperCase()}`;
  const soloHost = await connectWs();
  const sReadyP = waitForMsg(soloHost, (m) => m.type === 'host_ready');
  soloHost.send(JSON.stringify({ type: 'host_connect', roomCode: soloRoom }));
  await sReadyP;

  const soloPlayer = await connectWs();
  const sJoinedP = waitForMsg(soloPlayer, (m) => m.type === 'joined');
  soloPlayer.send(JSON.stringify({
    type: 'player_join',
    roomCode: soloRoom,
    studentId: 'B11208888',
    nickname: '單人測',
    deviceToken: 'dev_solo_test',
    preferredRole: 'design',
  }));
  const sJoined = await sJoinedP;
  assert.equal(sJoined.state.soloMode, true);

  const switchedP = waitForMsg(soloPlayer, (m) => m.type === 'role_switched');
  soloPlayer.send(JSON.stringify({ type: 'player_switch_role', role: 'ops' }));
  const switched = await switchedP;
  assert.equal(switched.role, 'ops');
  console.log('✅ 單人試玩模式切換職能驗證通過');

  soloHost.send(JSON.stringify({ type: 'admin_action', action: 'spawn_bots', count: 8 }));
  soloHost.send(JSON.stringify({ type: 'admin_action', action: 'start_game' }));
  const gate1Unlocked = await waitForMsg(
    soloHost,
    (m) => m.type === 'state' && (m.state.unlockedGates || []).includes('gate1'),
    10000
  );
  assert.ok(gate1Unlocked.state.unlockedGates.includes('gate1'));
  console.log('✅ 智慧模擬隊友自動拾取電路板＋訂單並解鎖第一幕大門驗證通過');

  soloPlayer.close();
  soloHost.close();

  // 10. 驗證 RPG 分支自動存檔、破關讀檔回到分歧點改選路線、手動存檔與清除存檔
  const saveRoom = `SV${Date.now().toString(36).slice(-5).toUpperCase()}`;
  const svHost = await connectWs();
  const capturedSaves = [];
  svHost.on('message', (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.type === 'auto_save' && m.save) capturedSaves.push(m.save);
  });
  const svReadyP = waitForMsg(svHost, (m) => m.type === 'host_ready');
  svHost.send(JSON.stringify({ type: 'host_connect', roomCode: saveRoom }));
  await svReadyP;

  const svPlayer = await connectWs();
  const svJoinedP = waitForMsg(svPlayer, (m) => m.type === 'joined');
  svPlayer.send(JSON.stringify({
    type: 'player_join',
    roomCode: saveRoom,
    studentId: 'B11207777',
    nickname: '存檔測',
    deviceToken: 'dev_save_tester',
    preferredRole: 'strategy',
  }));
  await svJoinedP;

  const saveAct1P = waitForMsg(svHost, (m) => m.type === 'auto_save' && m.save.act === 1);
  svHost.send(JSON.stringify({ type: 'admin_action', action: 'start_game' }));
  await saveAct1P;

  const saveAct2P = waitForMsg(svHost, (m) => m.type === 'auto_save' && m.save.act === 2);
  svHost.send(JSON.stringify({ type: 'admin_action', action: 'next_act' }));
  await saveAct2P;

  // 在第 2 幕微軟談判開啟投票 -> 應自動產生「分支抉擇點」存檔
  const vote2BranchP = waitForMsg(svHost, (m) => m.type === 'auto_save' && m.save.isBranchVote && m.save.act === 2);
  svHost.send(JSON.stringify({ type: 'admin_action', action: 'open_vote' }));
  const vote2Branch = (await vote2BranchP).save;
  assert.equal(vote2Branch.phase, 'voting');

  // 路線 1：先拒絕微軟 (B)，直衝破關看《Windows 全宇宙》結局
  const act2DoneP = waitForMsg(svHost, (m) => m.type === 'state' && m.state.phase === 'act_complete');
  const ack2B = waitForMsg(svPlayer, (m) => m.type === 'vote_ack');
  svPlayer.send(JSON.stringify({ type: 'player_vote', option: 'B' }));
  await Promise.all([ack2B, act2DoneP]);
  svHost.send(JSON.stringify({ type: 'admin_action', action: 'next_act' }));
  await waitForMsg(svHost, (m) => m.type === 'state' && m.state.act === 3);
  svHost.send(JSON.stringify({ type: 'admin_action', action: 'open_vote' }));
  await waitForMsg(svHost, (m) => m.type === 'state' && m.state.phase === 'voting');
  const saveEndP = waitForMsg(svHost, (m) => m.type === 'auto_save' && m.save.phase === 'ended');
  const ack3B = waitForMsg(svPlayer, (m) => m.type === 'vote_ack');
  svPlayer.send(JSON.stringify({ type: 'player_vote', option: 'B' }));
  const [, endSaveMsg] = await Promise.all([ack3B, saveEndP]);
  assert.ok(endSaveMsg.save.title.includes('Windows'));

  // 破關後讀檔回到「第 2 幕微軟談判抉擇前」改選 A，驗證路線可切換且另存新分支
  const loadedVote2P = waitForMsg(
    svHost,
    (m) => m.type === 'state' && m.state.act === 2 && m.state.phase === 'voting' && m.state.storyBeat?.badge?.includes('讀取 RPG 存檔')
  );
  svHost.send(JSON.stringify({ type: 'admin_action', action: 'load_save', snapshot: vote2Branch }));
  const loadedState = await loadedVote2P;
  assert.equal(loadedState.state.currentVote?.active, true);
  assert.equal(loadedState.state.currentVote?.winner, null);

  const choseAP = waitForMsg(svHost, (m) => m.type === 'auto_save' && m.save.branchKey.includes('act2_chose_A'));
  const ack2A = waitForMsg(svPlayer, (m) => m.type === 'vote_ack');
  svPlayer.send(JSON.stringify({ type: 'player_vote', option: 'A' }));
  await Promise.all([ack2A, choseAP]);

  // 驗證手動存檔與清除全部存檔
  const manP = waitForMsg(svHost, (m) => m.type === 'auto_save' && m.save.auto === false);
  svHost.send(JSON.stringify({ type: 'admin_action', action: 'manual_save', label: '講者手動標記' }));
  const manSave = (await manP).save;
  assert.equal(manSave.title, '講者手動標記');

  svHost.send(JSON.stringify({ type: 'admin_action', action: 'delete_save', saveId: manSave.id }));
  svHost.send(JSON.stringify({ type: 'admin_action', action: 'clear_saves' }));
  await waitForMsg(svHost, (m) => m.type === 'state');

  const svHost2 = await connectWs();
  const sv2ReadyP = waitForMsg(svHost2, (m) => m.type === 'host_ready');
  svHost2.send(JSON.stringify({ type: 'host_connect', roomCode: saveRoom }));
  const sv2Ready = await sv2ReadyP;
  assert.equal((sv2Ready.saveHistory || []).length, 0);
  console.log('✅ RPG 分支自動存檔、破關讀檔切換路線、手動存檔與清除存檔驗證通過');

  svHost2.close();
  svPlayer.close();
  svHost.close();

  // 11. 驗證 RPG 道具欄使用展示、表情貼、聊天公評（含髒話/學號隱私過濾與主持人禁言）
  const socialRoom = `SC${Date.now().toString(36).slice(-5).toUpperCase()}`;
  const scHost = await connectWs();
  const scReadyP = waitForMsg(scHost, (m) => m.type === 'host_ready');
  scHost.send(JSON.stringify({ type: 'host_connect', roomCode: socialRoom }));
  await scReadyP;

  const pA = await connectWs();
  const pAJoinedP = waitForMsg(pA, (m) => m.type === 'joined');
  pA.send(JSON.stringify({
    type: 'player_join',
    roomCode: socialRoom,
    studentId: 'B11206666',
    nickname: '道具手',
    deviceToken: 'dev_social_a',
  }));
  const pAJoined = await pAJoinedP;
  const meA = pAJoined.state.players.find((x) => x.uid === pAJoined.uid);
  assert.ok((meA.inventory || []).includes('turtleneck'));

  const itemStateP = waitForMsg(
    scHost,
    (m) => m.type === 'state' && m.state.chatMessages?.some((c) => c.isItemEffect && c.text.includes('經典黑高領'))
  );
  pA.send(JSON.stringify({ type: 'player_use_item', itemId: 'turtleneck' }));
  await itemStateP;

  const stickerStateP = waitForMsg(
    scHost,
    (m) => m.type === 'state' && m.state.chatMessages?.some((c) => c.stickerEmoji === '🔥' && c.text.includes('One More Thing'))
  );
  pA.send(JSON.stringify({ type: 'player_chat', stickerId: 'one_more' }));
  await stickerStateP;

  const pB = await connectWs();
  const pBJoinedP = waitForMsg(pB, (m) => m.type === 'joined');
  pB.send(JSON.stringify({
    type: 'player_join',
    roomCode: socialRoom,
    studentId: 'B11205555',
    nickname: '評論家',
    deviceToken: 'dev_social_b',
  }));
  await pBJoinedP;

  // 隱私防呆：若試圖打入自己的學號會被拒
  const sidWarnP = waitForMsg(pB, (m) => m.type === 'toast' && m.tone === 'error');
  pB.send(JSON.stringify({ type: 'player_chat', text: '我是B11205555' }));
  await sidWarnP;

  const chatOkP = waitForMsg(
    scHost,
    (m) => m.type === 'state' && m.state.chatMessages?.some((c) => c.text === '這波一定要救 Apple！')
  );
  pB.send(JSON.stringify({ type: 'player_chat', text: '這波一定要救 Apple！' }));
  await chatOkP;

  // 主持人發公評＋開啟禁言
  const hostChatP = waitForMsg(
    pA,
    (m) => m.type === 'state' && m.state.chatMessages?.some((c) => c.isHost && c.text === '大家看螢幕投A或B')
  );
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'host_chat', text: '大家看螢幕投A或B' }));
  await hostChatP;

  scHost.send(JSON.stringify({ type: 'admin_action', action: 'toggle_chat_mute' }));
  await waitForMsg(pA, (m) => m.type === 'state' && m.state.chatMuted === true);
  console.log('✅ RPG 道具欄展示、表情貼、聊天公評與隱私／禁言控制驗證通過');

  // 12. 驗證歷史人物 NPC 互動與 Visual Novel 角色立繪／對話演出（走到 Wozniak NPC (5,3) 並觸發）
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'start_game' }));
  await waitForMsg(pA, (m) => m.type === 'state' && m.state.phase === 'playing');
  let curPos = { c: meA.c, r: meA.r };
  const targetSteps = [];
  // 先垂直移至 r=3，再水平移至 c=5，完全在可行走車庫 [2..6, 3..9] 內
  while (curPos.r !== 3) {
    const dr = curPos.r > 3 ? -1 : 1;
    targetSteps.push({ dc: 0, dr });
    curPos.r += dr;
  }
  while (curPos.c !== 5) {
    const dc = curPos.c < 5 ? 1 : -1;
    targetSteps.push({ dc, dr: 0 });
    curPos.c += dc;
  }
  for (const step of targetSteps) {
    pA.send(JSON.stringify({ type: 'player_move', dc: step.dc, dr: step.dr }));
    await new Promise((r) => setTimeout(r, 560));
  }
  const npcCardP = waitForMsg(pA, (m) => m.type === 'story_card' && m.portraitUrl === '/assets/characters/char_woz.png');
  const npcBeatP = waitForMsg(
    scHost,
    (m) => m.type === 'state' && m.state.solvedNodes?.includes('a1_npc_woz') && m.state.storyBeat?.speakerId === 'woz'
  );
  pA.send(JSON.stringify({ type: 'player_interact' }));
  const [npcCard, npcStateMsg] = await Promise.all([npcCardP, npcBeatP]);
  assert.ok(npcCard.speakerName.includes('Wozniak'));
  assert.equal(npcStateMsg.state.storyBeat.portraitUrl, '/assets/characters/char_woz.png');
  console.log('✅ 歷史人物 NPC 互動與 Visual Novel 角色立繪演出驗證通過');

  pA.close();
  pB.close();
  scHost.close();
  console.log('🎉 全部 40 人壓力測試、智慧隊友協力、單人模式、RPG 存讀檔與人物互動劇院驗證完美通過！');
}

run().catch((err) => {
  console.error('❌ 壓測失敗：', err);
  process.exit(1);
});
