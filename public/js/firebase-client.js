// 瀏覽器端 Firebase Auth（Google Sign-In）與 Cloud Firestore（Enterprise DB）接線模組

let cachedSdk = null;
let cachedConfig = null;

export async function loadFirebaseClient() {
  if (cachedSdk) return cachedSdk;

  const cfgRes = await fetch('/firebase-applet-config.json', { cache: 'no-store' });
  if (!cfgRes.ok) throw new Error('無法讀取 Firebase 設定檔');
  cachedConfig = await cfgRes.json();

  const [appMod, authMod, fsMod] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js'),
  ]);

  const app = appMod.getApps().length
    ? appMod.getApps()[0]
    : appMod.initializeApp(cachedConfig);
  const auth = authMod.getAuth(app);
  const db = fsMod.getFirestore(app, cachedConfig.firestoreDatabaseId);

  cachedSdk = { app, auth, db, authMod, fsMod, config: cachedConfig };
  return cachedSdk;
}

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

export function handleFirestoreError(auth, error, operationType, path) {
  const u = auth?.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid || null,
      email: u?.email || null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId || null,
      providerInfo: u?.providerData?.map((p) => ({ providerId: p.providerId, email: p.email })) || [],
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function normalizeLocalhostForAuth() {
  const u = new URL(window.location.href);
  if (u.hostname === '127.0.0.1') {
    u.hostname = 'localhost';
    window.location.replace(u.toString());
    return true;
  }
  return false;
}

export function isEmbeddedPreview() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function signInWithGooglePopup() {
  if (normalizeLocalhostForAuth()) return null;
  const { auth, authMod } = await loadFirebaseClient();
  const provider = new authMod.GoogleAuthProvider();
  try {
    const res = await authMod.signInWithPopup(auth, provider);
    return res.user;
  } catch (err) {
    if (
      err?.code === 'auth/popup-blocked' ||
      err?.code === 'auth/popup-closed-by-user' ||
      err?.code === 'auth/cancelled-popup-request' ||
      err?.code === 'auth/unauthorized-domain'
    ) {
      const wrapped = new Error(err.message);
      wrapped.needsExternalBrowser = true;
      wrapped.code = err.code;
      throw wrapped;
    }
    throw err;
  }
}
