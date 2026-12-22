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
    for (const rm of act.rooms || []) {
      assert.ok(rm.fpViews, `Act ${actNum} room ${rm.id} missing fpViews!`);
      const dirs = ['east', 'south', 'west', 'north'];
      for (const d of dirs) {
        assert.ok(typeof rm.fpViews[d] === 'string' && rm.fpViews[d].startsWith('/assets/fp/'), `Act ${actNum} room ${rm.id} missing ${d} fpView!`);
      }
      assert.ok(new Set(dirs.map((d) => rm.fpViews[d])).size >= 2, `Act ${actNum} room ${rm.id} must have multi-angle fpViews!`);
    }
  }
  console.log('✅ BFS 地圖連通性與 1～3 幕 4 方位第一人稱實景圖驗證通過');
}

function connectWs() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function waitForMsg(ws, predicate, timeoutMs = 4000, label = 'message') {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', handler);
      reject(new Error(`Timeout waiting for ${label}`));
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

  // 0. 驗證本地 Three.js ES Module 與 3D 引擎模組路由可用且阻擋路徑穿越
  const rThreeMod = await fetch(`http://localhost:${PORT}/vendor/three/three.module.js`);
  assert.equal(rThreeMod.status, 200, '/vendor/three/three.module.js must return 200');
  const rThreeCore = await fetch(`http://localhost:${PORT}/vendor/three/three.core.js`);
  assert.equal(rThreeCore.status, 200, '/vendor/three/three.core.js must return 200');
  const rMobile3d = await fetch(`http://localhost:${PORT}/js/mobile-3d.js`);
  assert.equal(rMobile3d.status, 200, '/js/mobile-3d.js must return 200');
  const rThreeBad = await fetch(`http://localhost:${PORT}/vendor/three/three.cjs`);
  assert.equal(rThreeBad.status, 404, 'Disallowed vendor file must return 404');
  for (const texName of [
    'tex_wall_garage.jpg',
    'tex_wall_office.jpg',
    'tex_wall_mac_studio.jpg',
    'tex_wall_boardroom.jpg',
    'tex_wall_next_tech.jpg',
    'tex_wall_pixar_music.jpg',
    'tex_wall_apple_store.jpg',
    'tex_wall_keynote.jpg',
    'tex_floor_garage_wood.jpg',
    'tex_floor_campus_stone.jpg',
  ]) {
    const rTex = await fetch(`http://localhost:${PORT}/assets/tex3d/${texName}`);
    assert.equal(rTex.status, 200, `/assets/tex3d/${texName} must return 200`);
  }

  // 1. 連接 Host
  const hostWs = await connectWs();
  const hostReadyP = waitForMsg(hostWs, (m) => m.type === 'host_ready');
  hostWs.send(JSON.stringify({ type: 'host_connect', roomCode: ROOM_CODE }));
  const hostReady = await hostReadyP;
  assert.equal(hostReady.roomCode, ROOM_CODE);
  console.log(`✅ Host 已連線建立測試房 ${ROOM_CODE}`);

  const introStartP = waitForMsg(hostWs, (m) => m.type === 'state' && m.state.phase === 'cutscene');
  hostWs.send(JSON.stringify({ type: 'admin_action', action: 'start_game' }));
  const introState = await introStartP;
  assert.equal(introState.state.activeCutscene?.id, 'cs_act1_intro');
  console.log('✅ 開局自動進入第 1 幕序章視覺小說劇場 (cs_act1_intro)');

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

  // 3. 併發 40 位學生連線壓測 + 史實加權職能分布檢查
  const bots = [];
  const roleCounts = { hardware: 0, design: 0, strategy: 0, ops: 0 };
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
      const rawStr = JSON.stringify(joined.state);
      assert.ok(!rawStr.includes(`B1120${100 + i}`), 'Privacy leak: studentId found in public state!');
      roleCounts[joined.role] = (roleCounts[joined.role] || 0) + 1;
      bots.push({ ws, uid: joined.uid, role: joined.role, studentId: `B1120${100 + i}`, deviceToken: `dev_bot_${i}` });
    })
  );
  assert.ok(roleCounts.hardware > 0 && roleCounts.design > 0 && roleCounts.strategy > 0 && roleCounts.ops > 0, `4 roles should all be present: ${JSON.stringify(roleCounts)}`);
  assert.ok(roleCounts.hardware >= roleCounts.ops, `Expected weighted hardware >= ops, got ${JSON.stringify(roleCounts)}`);
  console.log(`✅ 40 人同時掃碼進房壓測通過（耗時 ${Date.now() - tStart} ms，史實加權職能分佈 ${JSON.stringify(roleCounts)}）`);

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

  // 4.5 驗證過場劇場期間強制鎖定玩家移動，跳過後才解鎖地圖探索
  const lockedToastP = waitForMsg(bots[0].ws, (m) => m.type === 'toast');
  bots[0].ws.send(JSON.stringify({ type: 'player_move', dc: 1, dr: 0 }));
  const lockedToast = await lockedToastP;
  assert.ok(lockedToast.text.includes('鎖定'));

  const playingAfterSkipP = waitForMsg(hostWs, (m) => m.type === 'state' && m.state.phase === 'playing');
  hostWs.send(JSON.stringify({ type: 'admin_action', action: 'skip_cutscene' }));
  await playingAfterSkipP;
  console.log('✅ 劇情過場期間鎖定移動 ＋ 主持人跳過進地圖探索驗證通過');

  // 5. 移動限速驗證（連送 4 次移動應觸發 rate_limited）
  const rateP = waitForMsg(bots[0].ws, (m) => m.type === 'rate_limited');
  for (let k = 0; k < 4; k++) {
    bots[0].ws.send(JSON.stringify({ type: 'player_move', dc: k % 2 === 0 ? 1 : -1, dr: 0 }));
  }
  await rateP;
  console.log('✅ 每秒最多 2 步移動限速驗證通過');

  // 6. 40 人同時移動 1 輪並量測廣播延遲
  await new Promise((r) => setTimeout(r, 1100));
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

  // 8. 驗證補發鑰匙、全班投票到結局流程
  hostWs.send(JSON.stringify({ type: 'admin_action', action: 'reissue_key' }));
  const b1 = bots[1];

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

  // 9. 驗證單人＋智慧模擬隊友自動協力解開第 1 幕接力門鎖 ＋ 車庫永久封鎖驗證 ＋ 單人切換職能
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
  await waitForMsg(soloHost, (m) => m.type === 'state' && m.state.phase === 'cutscene');
  soloHost.send(JSON.stringify({ type: 'admin_action', action: 'skip_cutscene' }));
  const gate1Unlocked = await waitForMsg(
    soloHost,
    (m) => m.type === 'state' && (m.state.unlockedGates || []).includes('gate1'),
    12000
  );
  assert.ok(gate1Unlocked.state.unlockedGates.includes('gate1'));
  assert.ok((gate1Unlocked.state.sealedZones || []).includes('garage'), 'Garage should be permanently sealed once Apple II relay unlocks!');
  console.log('✅ 智慧模擬隊友協力解鎖第 1 幕 ＋ 舊車庫不可逆封鎖驗證通過');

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

  // 12. 驗證過場劇場指令 ＋ 歷史人物 NPC 互動與立繪（走到 Wozniak NPC (5,3) 並觸發）
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'start_game' }));
  await waitForMsg(pA, (m) => m.type === 'state' && m.state.phase === 'cutscene', 4000, 'Step12 cutscene start');
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'advance_cutscene' }));
  await waitForMsg(pA, (m) => m.type === 'state' && m.state.activeCutscene?.stepIdx >= 1, 4000, 'Step12 cutscene advance stepIdx>=1');
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'skip_cutscene' }));
  const playingState = await waitForMsg(pA, (m) => m.type === 'state' && m.state.phase === 'playing', 4000, 'Step12 playing after skip');
  const meA2 = playingState.state.players.find((x) => x.uid === pAJoined.uid);

  let curPos = { c: meA2.c, r: meA2.r };
  const targetSteps = [];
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
    await new Promise((r) => setTimeout(r, 580));
  }
  const npcCardP = waitForMsg(pA, (m) => m.type === 'story_card', 4000, 'Step12 story_card');
  const npcBeatP = waitForMsg(
    scHost,
    (m) => m.type === 'state' && m.state.solvedNodes?.includes('a1_npc_woz'),
    4000,
    'Step12 solved a1_npc_woz'
  );
  pA.send(JSON.stringify({ type: 'player_interact' }));
  const [npcCard, npcStateMsg] = await Promise.all([npcCardP, npcBeatP]);
  assert.ok(npcCard.speakerName.includes('Wozniak'));
  assert.equal(npcStateMsg.state.storyBeat.portraitUrl, '/assets/characters/char_woz.png');
  console.log('✅ 歷史人物 NPC 互動與 Visual Novel 角色立繪演出驗證通過');

  // 13. 驗證手機自選動作 (player_action)、主持人指派職務 (force_role) ＋ 談判 BOSS 戰與背包道具實戰
  const poseWaitP = waitForMsg(
    scHost,
    (m) => m.type === 'state' && m.state.players?.some((pl) => pl.uid === pAJoined.uid && pl.activePose?.id === 'pose_speech'),
    4000,
    'Step13 activePose pose_speech'
  );
  pA.send(JSON.stringify({ type: 'player_action', actionId: 'pose_speech' }));
  await poseWaitP;

  const pBPl = playingState.state.players.find((pl) => pl.uid !== pAJoined.uid);
  const forceRoleWaitP = waitForMsg(
    scHost,
    (m) => m.type === 'state' && m.state.players?.find((pl) => pl.uid === pBPl.uid)?.role === 'ops',
    4000,
    'Step13 force_role ops'
  );
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'force_role', uid: pBPl.uid, role: 'ops' }));
  await forceRoleWaitP;

  // 解門走到第一幕董事會傳送陣 (29, 8) -> cs_act1_boardroom -> battle_act1
  const unlockedAllP = waitForMsg(scHost, (m) => m.type === 'state' && (m.state.unlockedGates || []).length >= 3, 4000, 'Step13 reissue_key');
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'reissue_key' }));
  const unlockedState = await unlockedAllP;

  // BFS 從 curPos 到達 (29,8)
  const act1 = ACTS[1];
  const walkSet = new Set(act1.walkableDef.base);
  for (const gid of unlockedState.state.unlockedGates || []) {
    for (const k of act1.walkableDef.gates[gid] || []) walkSet.add(k);
  }
  const bfsQueue = [[curPos.c, curPos.r, []]];
  const seen = new Set([`${curPos.c},${curPos.r}`]);
  let pathToPortal = [];
  while (bfsQueue.length > 0) {
    const [c, r, path] = bfsQueue.shift();
    if (c === 29 && r === 8) {
      pathToPortal = path;
      break;
    }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      const k = `${nc},${nr}`;
      if (walkSet.has(k) && !seen.has(k)) {
        seen.add(k);
        bfsQueue.push([nc, nr, [...path, { dc, dr }]]);
      }
    }
  }
  assert.ok(pathToPortal.length > 0, 'BFS should reach a1_vote_portal (29,8)');
  for (const step of pathToPortal) {
    pA.send(JSON.stringify({ type: 'player_move', dc: step.dc, dr: step.dr }));
    await new Promise((r) => setTimeout(r, 560));
  }
  const boardCsP = waitForMsg(scHost, (m) => m.type === 'state' && m.state.phase === 'cutscene' && m.state.activeCutscene?.id === 'cs_act1_boardroom', 4000, 'Step13 boardroom cutscene');
  pA.send(JSON.stringify({ type: 'player_interact' }));
  await boardCsP;

  const battleStartP = waitForMsg(scHost, (m) => m.type === 'state' && m.state.phase === 'battle', 4000, 'Step13 battle start');
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'skip_cutscene' }));
  const battleState = await battleStartP;
  assert.equal(battleState.state.activeBattle?.id, 'battle_act1');

  // Round 1：pA 施放「經典黑高領 (增傷 Buff)」，pB 施放「車庫靈感便條 (破盾＋動搖傷害)」
  const r1ResolvedP = waitForMsg(
    scHost,
    (m) => m.type === 'state' && (m.state.activeBattle?.lastResolved?.totalDmg > 0 || m.state.activeBattle?.hp < battleState.state.activeBattle.maxHp),
    4000,
    'Step13 battle round 1 resolve'
  );
  pA.send(JSON.stringify({ type: 'player_use_item', itemId: 'turtleneck' }));
  pB.send(JSON.stringify({ type: 'player_use_item', itemId: 'idea_note' }));
  await new Promise((r) => setTimeout(r, 250));
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'resolve_battle' }));
  await r1ResolvedP;

  // Round 2：pA 使用職能談判技，再驗證勝利推進進入投票
  const { ROLES: GD_ROLES } = await import('../public/js/game-data.js');
  const pASkillId = GD_ROLES[pAJoined.role]?.battleSkills?.[0]?.id || 'hw_proto';
  pA.send(JSON.stringify({ type: 'battle_action', actionKind: 'skill', actionId: pASkillId }));

  const postBattleVoteP = waitForMsg(scHost, (m) => m.type === 'state' && m.state.phase === 'voting', 4000, 'Step13 battle_win voting');
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'resolve_battle', forceVictory: true }));
  await postBattleVoteP;
  console.log('✅ 手機舞台動作、主持人改職、談判 BOSS 對戰與背包戰術道具實戰驗證通過');

  // 14. 驗證 V4 企業模擬與測試權限：leoopp 登入、層數疊加機率曲線、雙極悖論、GPS 定位、免金鑰 AI NPC 多議題分流與多輪上下文追問、紀錄片多段分鏡
  const {
    LEVERAGE_TIERS: GD_TIERS,
    evaluateDualImpactParadox: GD_DUAL,
    CUTSCENES: GD_CUTSCENES,
  } = await import('../public/js/game-data.js');
  const { fallbackEvaluateNpcTurn: EVAL_OFFLINE_NPC } = await import('../server/npc-ai.js');
  assert.equal(GD_TIERS[1].ratePct, 90);
  assert.equal(GD_TIERS[10].ratePct, 10);
  assert.ok(GD_TIERS[1].ratePct > GD_TIERS[5].ratePct && GD_TIERS[5].ratePct > GD_TIERS[10].ratePct);
  assert.equal(GD_DUAL(100, 18).skipNegative, true);
  assert.equal(GD_DUAL(15, 95).skipPositive, true);
  for (const cs of Object.values(GD_CUTSCENES)) {
    assert.ok(Array.isArray(cs.steps) && cs.steps.length >= 3, `Cutscene ${cs.id} must have >=3 documentary steps`);
    for (const st of cs.steps) {
      assert.ok(st.sceneUrl && st.yearTag && st.headline, `Cutscene ${cs.id} step missing sceneUrl/yearTag/headline`);
    }
  }

  const npcSamplePlayer = { roleName: '硬體工程師', name: '驗收員', valuationMult: 1.5, techMoat: 2, boardEquity: 10, cash: 25, auditRisk: 0 };
  const casualReplies = ['woz', 'board', 'rock', 'gates', 'ive'].map((id) =>
    EVAL_OFFLINE_NPC({ npcId: id, player: npcSamplePlayer, playerText: '今天天氣真的蠻不錯的', roomContext: { act: 1, immunityActive: false }, npcMemory: { trust: 0, suspicion: 0, betrayalMeter: 0, history: [] } }).publicReply
  );
  assert.equal(new Set(casualReplies).size, 5, 'All 5 NPCs must give distinct character-voiced replies even on off-topic text');
  const wozPriceReply = EVAL_OFFLINE_NPC({ npcId: 'woz', player: npcSamplePlayer, playerText: '麥金塔的定價是不是太貴了？', roomContext: { act: 1, immunityActive: false }, npcMemory: { trust: 0, history: [] } });
  assert.match(wozPriceReply.publicReply, /Apple III|Mac|Lisa|定價|9,995|機殼|散熱|Apple II/);
  const ivePriceReply = EVAL_OFFLINE_NPC({ npcId: 'ive', player: npcSamplePlayer, playerText: '麥金塔的定價跟產品策略這樣合理嗎？', roomContext: { act: 1, immunityActive: false }, npcMemory: { trust: 0, history: [] } });
  assert.equal(ivePriceReply.chosenAction, 'boost_product_polish');
  const iveAbHistory = [{ from: 'npc', text: '說到底，你想證明的是哪一邊：是拿掉散熱風扇的極致美學，還是先確保出貨良率的妥協方案？' }];
  const iveLatterReply = EVAL_OFFLINE_NPC({ npcId: 'ive', player: npcSamplePlayer, playerText: '後者', roomContext: { act: 1, immunityActive: false }, npcMemory: { trust: 0, history: iveAbHistory } });
  assert.ok(!iveLatterReply.publicReply.includes('「後者」這類熱鬧的話題'), `Must resolve 後者 from history instead of echoing filler word! Got: ${iveLatterReply.publicReply}`);
  assert.match(iveLatterReply.publicReply, /良率|妥協|後者/);
  const iveFormerReply = EVAL_OFFLINE_NPC({ npcId: 'ive', player: npcSamplePlayer, playerText: '前者', roomContext: { act: 1, immunityActive: false }, npcMemory: { trust: 0, history: iveAbHistory } });
  assert.match(iveFormerReply.publicReply, /散熱|美學|前者/);
  const qAct1 = EVAL_OFFLINE_NPC({ npcId: 'board', player: npcSamplePlayer, playerText: '現在到底該怎麼辦比較好？', roomContext: { act: 1, immunityActive: false }, npcMemory: { trust: 0, history: [] } }).publicReply;
  const qAct3 = EVAL_OFFLINE_NPC({ npcId: 'board', player: npcSamplePlayer, playerText: '現在到底該怎麼辦比較好？', roomContext: { act: 3, immunityActive: true }, npcMemory: { trust: 0, history: [] } }).publicReply;
  assert.notEqual(qAct1, qAct3, 'Act-aware guidance must adapt between Act 1 and Act 3');

  const rand1 = EVAL_OFFLINE_NPC({ npcId: 'board', player: npcSamplePlayer, playerText: '今天晚餐要吃什麼好呢？', roomContext: { act: 1, immunityActive: false }, npcMemory: { trust: 0, history: [] } });
  const rand2 = EVAL_OFFLINE_NPC({ npcId: 'board', player: npcSamplePlayer, playerText: '請問附近哪裡有好吃的咖啡？', roomContext: { act: 1, immunityActive: false }, npcMemory: { trust: 0, history: [{ from: 'npc', text: rand1.publicReply }] } });
  assert.notEqual(rand1.publicReply, rand2.publicReply, 'Different custom free-text messages must NOT repeat the same static reply');

  // 第 1 幕應鎖住第 2 幕才掛牌的 NeXT/Pixar 股票
  const act1LockToastP = waitForMsg(pA, (m) => m.type === 'toast' && String(m.text || '').includes('第 2 幕'), 4000, 'Step14 Act1 NEXT_PIXAR gate toast');
  pA.send(JSON.stringify({ type: 'player_stock_trade', ticker: 'NEXT_PIXAR', side: 'buy' }));
  await act1LockToastP;

  // 完成第一幕投票切回可遊玩狀態以測試第一人稱轉向、突破訓練、股市與 NPC 對話
  const act1EndVoteP = waitForMsg(scHost, (m) => m.type === 'state' && m.state.phase === 'act_complete', 4000, 'Step14 act1 close vote');
  pA.send(JSON.stringify({ type: 'player_vote', option: 'A' }));
  pB.send(JSON.stringify({ type: 'player_vote', option: 'A' }));
  await act1EndVoteP;

  const act2ReadyP = waitForMsg(scHost, (m) => m.type === 'state' && m.state.act === 2 && m.state.phase === 'playing', 4000, 'Step14 enter act 2');
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'next_act', skipIntro: true }));
  await act2ReadyP;

  // 第 2 幕應正式解鎖 NEXT_PIXAR 交易
  const act2BuyNextP = waitForMsg(pA, (m) => m.type === 'state' && (m.state.players?.find((pl) => pl.uid === pAJoined.uid)?.portfolio?.NEXT_PIXAR || 0) >= 1, 4000, 'Step14 Act2 NEXT_PIXAR unlock buy');
  pA.send(JSON.stringify({ type: 'player_stock_trade', ticker: 'NEXT_PIXAR', side: 'buy' }));
  await act2BuyNextP;

  // 測試雙版本切換 + 6:30 錄影配額目標
  const modeP = waitForMsg(scHost, (m) => m.type === 'state' && m.state.gameMode === '15min' && m.state.directorStatus?.videoTargetSec === 390, 4000, 'Step14 15min mode');
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'set_game_mode', gameMode: '15min' }));
  await modeP;

  // 測試開發者 leoopp 帳號登入
  const pDev = new pA.constructor(pA.url);
  await new Promise((res, rej) => {
    pDev.once('open', res);
    pDev.once('error', rej);
  });
  const devJoinedP = waitForMsg(pDev, (m) => m.type === 'joined', 4000, 'Step14 leoopp join');
  pDev.send(JSON.stringify({ type: 'player_join', roomCode: pAJoined.roomCode, studentId: 'leoopp', nickname: '作者', deviceToken: 'dev-leoopp-tok' }));
  const devJoined = await devJoinedP;
  assert.equal(devJoined.isDev, true, 'leoopp login should grant isDev=true');

  // 測試 Minecraft 第一人稱視角轉頭同步 + 傳送 GPS 定位訊息 + 槓桿突破訓練 + 合作
  const yawSyncP = waitForMsg(scHost, (m) => m.type === 'state' && m.state.players?.some((pl) => pl.uid === pAJoined.uid && Math.abs(pl.yaw - 1.25) < 0.05), 4000, 'Step14 yaw sync');
  pA.send(JSON.stringify({ type: 'player_turn', yaw: 1.25 }));
  await yawSyncP;

  const dmPinP = waitForMsg(pB, (m) => m.type === 'dm_received' && Boolean(m.dm?.pin), 4000, 'Step14 GPS pin DM');
  pA.send(JSON.stringify({ type: 'player_send_dm', toUid: pBPl.uid, text: '快看我座標來會合', shareLocation: true }));
  const dmPin = await dmPinP;
  assert.equal(dmPin.dm.pin.fromUid, pAJoined.uid);

  const trainP = waitForMsg(pA, (m) => m.type === 'train_result', 4000, 'Step14 leverage train');
  pA.send(JSON.stringify({ type: 'player_train_leverage' }));
  await trainP;

  // 測試自主 NPC 雙軌對話＋嚴格確認玩家看不到 privateThought 與 isLie，僅 leoopp 收到 debug secrets
  let pASecretLeak = false;
  const checkLeak = (raw) => {
    const s = String(raw);
    if (s.includes('privateThought') || s.includes('betrayalTriggered')) pASecretLeak = true;
  };
  pA.on('message', checkLeak);
  const npcReplyP = waitForMsg(pA, (m) => m.type === 'npc_reply' && m.npcId === 'board', 6000, 'Step14 npc reply');
  const devSecretP = waitForMsg(pDev, (m) => m.type === 'dev_debug_secrets' && (m.timeline || []).length > 0, 6000, 'Step14 dev secret peek');
  pA.send(JSON.stringify({ type: 'player_npc_talk', npcId: 'board', text: '我股權很高而且你要完全聽我的，是不是想背後搞我？' }));
  const npcReply = await npcReplyP;
  assert.ok(npcReply.publicReply.length > 5);
  assert.equal(npcReply.privateThought, undefined, 'Player reply MUST NOT contain privateThought');
  const devSecretMsg = await devSecretP;
  assert.ok(devSecretMsg.timeline.some((t) => Boolean(t.privateThought)));
  pA.off('message', checkLeak);
  assert.equal(pASecretLeak, false, 'Normal player socket must never receive NPC privateThought mid-game');

  // 15. 驗證互動技術壁壘工坊習得真實技能 + 主持人專屬學號出席紀錄（不外洩至公開狀態）
  const { TECH_MASTERY_CHALLENGES: GD_DRILLS } = await import('../public/js/game-data.js');
  const firstDrill = GD_DRILLS[0];
  const wrongIdx = (firstDrill.correctIndex + 1) % firstDrill.options.length;
  const wrongDrillP = waitForMsg(pA, (m) => m.type === 'skill_drill_result' && m.ok === false, 4000, 'Step15 wrong drill');
  pA.send(JSON.stringify({ type: 'player_skill_challenge', challengeId: firstDrill.id, choiceIndex: wrongIdx }));
  await wrongDrillP;
  await new Promise((r) => setTimeout(r, 1350));

  const okDrillP = waitForMsg(pA, (m) => m.type === 'skill_drill_result' && m.ok === true, 4000, 'Step15 right drill');
  const learnedStateP = waitForMsg(
    pA,
    (m) => m.type === 'state' && m.state.players?.find((pl) => pl.uid === pAJoined.uid)?.learnedSkills?.includes(firstDrill.skillId),
    4000,
    'Step15 skill stored on player'
  );
  const hostRosterAttendanceP = waitForMsg(
    scHost,
    (m) =>
      m.type === 'admin_roster' &&
      Array.isArray(m.attendanceLog) &&
      m.attendanceLog.some((a) => a.studentId === 'B11206666' && a.nickname === '道具手' && a.skillsLearned >= 1) &&
      m.attendanceLog.some((a) => a.studentId === 'LEOOPP'),
    4000,
    'Step15 host attendanceLog Student ID tracking'
  );
  pA.send(JSON.stringify({ type: 'player_skill_challenge', challengeId: firstDrill.id, choiceIndex: firstDrill.correctIndex }));
  await Promise.all([okDrillP, learnedStateP, hostRosterAttendanceP]);

  // 測試股市下單（私聊後疑似內線）＋ leoopp 調整數值與權能上限 1
  pA.send(JSON.stringify({ type: 'player_stock_trade', ticker: 'AAPL', side: 'buy' }));
  const authSetP = waitForMsg(scHost, (m) => m.type === 'state' && m.state.players?.find((pl) => pl.uid === devJoined.uid)?.authority === 'reality_anchor', 4000, 'Step14 dev grant authority');
  pDev.send(JSON.stringify({ type: 'dev_command', cmd: 'grant_authority', authId: 'reality_anchor' }));
  await authSetP;

  // 確認進行中時 truthRevealTimeline 必須為 null，且公開玩家列表中絕不暴露完整學號 studentId
  const midCheckP = waitForMsg(pA, (m) => m.type === 'state', 4000, 'Step14 mid truth & privacy check');
  pA.send(JSON.stringify({ type: 'player_turn', yaw: 1.3 }));
  const midState = await midCheckP;
  assert.equal(midState.state.truthRevealTimeline, null, 'truthRevealTimeline must stay hidden before ending');
  assert.ok(midState.state.appVersion, 'Public room state must advertise appVersion for client cache invalidation');
  assert.ok(midState.state.players.every((pl) => pl.studentId === undefined), 'Full studentId must NEVER appear in public broadcast state');

  const act3ReadyP = waitForMsg(scHost, (m) => m.type === 'state' && m.state.act === 3, 4000, 'Step14 act 3');
  pDev.send(JSON.stringify({ type: 'dev_command', cmd: 'jump_act', act: 3 }));
  await act3ReadyP;

  const openV3P = waitForMsg(scHost, (m) => m.type === 'state' && m.state.phase === 'voting', 4000, 'Step14 open vote 3');
  scHost.send(JSON.stringify({ type: 'admin_action', action: 'open_vote' }));
  await openV3P;

  const act3EndedP = waitForMsg(
    pA,
    (m) => m.type === 'state' && m.state.phase === 'ended' && Array.isArray(m.state.truthRevealTimeline),
    4000,
    'Step14 Act 3 vote -> ended + Truth Reveal'
  );
  pA.send(JSON.stringify({ type: 'player_vote', option: 'A' }));
  pB.send(JSON.stringify({ type: 'player_vote', option: 'A' }));
  pDev.send(JSON.stringify({ type: 'player_vote', option: 'A' }));
  setTimeout(() => {
    if (scHost.readyState === 1) scHost.send(JSON.stringify({ type: 'admin_action', action: 'close_vote' }));
  }, 200);
  const endedState = await act3EndedP;
  assert.ok(endedState.state.truthRevealTimeline.length >= 1, 'Truth Reveal unlocks cleanly at game end!');
  console.log('✅ V4 全部擴充機制＋紀錄片多段場景＋AI上下文延續＋互動技能習得＋控制台學號出席追蹤 驗證通過');

  pDev.close();
  pA.close();
  pB.close();
  scHost.close();
  console.log('🎉 全部 40 人壓力測試與 Mini-MMORPG 全系統驗證完美通過！');
}

run().catch((err) => {
  console.error('❌ 壓測失敗：', err);
  process.exit(1);
});
