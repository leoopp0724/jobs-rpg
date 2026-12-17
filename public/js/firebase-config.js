/**
 * 選用｜Firebase Realtime Database（Spark 免費方案）雲端設定檔
 * 若部署在 Node.js 伺服器（如 Render / Railway / Cloud Run / 本機），不需填寫此檔，系統會自動走內建 WebSocket /ws。
 * 若要純靜態部署於 Vercel 或 GitHub Pages 並跨手機 4G/5G 同步，請填入你的 Firebase 設定並發布 database.rules.json。
 */
window.JOBS_RPG_FIREBASE_CONFIG = null;
/* 範例：
window.JOBS_RPG_FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "your-project.firebaseapp.com",
  databaseURL: "https://your-project-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "your-project",
  appId: "1:123456:web:abcdef"
};
*/
