import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import type { FirebaseClientConfig } from '../types';
import { firebaseConfigSchema, safeJsonParse } from '../security/sanitize';
import { clearAllListeners, recordError } from './telemetry';

const STORAGE_KEY = 'agente_server_credential_v1';

let activeApp: FirebaseApp | null = null;
let activeAuth: Auth | null = null;
let activeDb: Firestore | null = null;
let activeConfig: FirebaseClientConfig | null = null;

export function getSavedFirebaseConfig(): FirebaseClientConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = safeJsonParse<unknown>(raw);
    return firebaseConfigSchema.parse(parsed);
  } catch {
    return null;
  }
}

export function saveFirebaseConfig(config: FirebaseClientConfig): void {
  const valid = firebaseConfigSchema.parse(config);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(valid));
}

export function clearSavedFirebaseConfig(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function getActiveConfig(): FirebaseClientConfig | null {
  return activeConfig;
}

export function getFirebaseHandles(): { auth: Auth; db: Firestore; app: FirebaseApp } {
  if (!activeApp || !activeAuth || !activeDb) {
    throw new Error('Enlace com o servidor não inicializado.');
  }
  return { app: activeApp, auth: activeAuth, db: activeDb };
}

export async function initFirebaseClient(
  config: FirebaseClientConfig
): Promise<{ auth: Auth; db: Firestore }> {
  const valid = firebaseConfigSchema.parse(config);

  clearAllListeners();

  for (const app of getApps()) {
    try {
      await deleteApp(app);
    } catch {
      continue;
    }
  }

  const appName = `agente_${valid.projectId}`;
  const app = initializeApp(valid, appName);

  if (valid.recaptchaSiteKey) {
    try {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(valid.recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch (err) {
      recordError('AppCheck', err);
    }
  }

  let db: Firestore;
  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    db = getFirestore(app);
  }

  const auth = getAuth(app);
  auth.useDeviceLanguage();

  activeApp = app;
  activeAuth = auth;
  activeDb = db;
  activeConfig = valid;

  return { auth, db };
}

export async function loginWithGoogle(keepSignedIn = true): Promise<User> {
  const { auth } = getFirebaseHandles();
  await setPersistence(
    auth,
    keepSignedIn ? browserLocalPersistence : browserSessionPersistence
  );
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function logoutGoogle(): Promise<void> {
  clearAllListeners();
  if (activeAuth) {
    await signOut(activeAuth);
  }
}

export function watchAuth(callback: (user: User | null) => void): () => void {
  const { auth } = getFirebaseHandles();
  return onAuthStateChanged(auth, callback);
}
