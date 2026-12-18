import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type {
  AccessControlRecord,
  ActiveCampaignDoc,
  SystemSettingsDoc,
  UserRole,
} from '../types';
import { TERMINAL_MEANING } from '../constants/labels';
import { getFirebaseHandles } from './client';
import { normalizeEmail } from '../security/sanitize';
import {
  recordError,
  recordRead,
  recordWrite,
  registerListener,
} from './telemetry';

export const DEFAULT_CAMPAIGN: ActiveCampaignDoc = {
  schemaVersion: 1,
  name: 'Expedição Sem Classificação',
  terminalSubtitle: TERMINAL_MEANING,
  membraneState: 'stable',
  boardLocked: false,
  rulesPreset: {
    separateLevelAndNex: true,
    useDeterminationPoints: false,
  },
};

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsDoc = {
  schemaVersion: 1,
  maxLogEntries: 150,
  maintenanceMode: false,
};

export async function resolveUserAccess(
  emailRaw: string,
  displayName: string
): Promise<AccessControlRecord | null> {
  const { db } = getFirebaseHandles();
  const email = normalizeEmail(emailRaw);
  const userRef = doc(db, 'access_control', email);

  try {
    const snap = await getDoc(userRef);
    recordRead(1);

    if (snap.exists()) {
      const data = snap.data() as Partial<AccessControlRecord>;
      if (data.active === true && data.role) {
        return {
          email,
          role: data.role,
          name: data.name || displayName || email,
          active: true,
          updatedAt: data.updatedAt,
          updatedBy: data.updatedBy,
        };
      }
      return null;
    }

    try {
      const bootstrapRecord: AccessControlRecord = {
        email,
        role: 'admin',
        name: displayName || 'Diretor de Operações',
        active: true,
        updatedAt: Date.now(),
        updatedBy: 'root-bootstrap',
      };
      await setDoc(userRef, bootstrapRecord);
      recordWrite(bootstrapRecord, 1);
      await ensureSingletonCampaign();
      return bootstrapRecord;
    } catch {
      return null;
    }
  } catch (err) {
    recordError('resolveUserAccess', err);
    return null;
  }
}

export async function ensureSingletonCampaign(): Promise<void> {
  const { db } = getFirebaseHandles();
  const campRef = doc(db, 'campaign', 'active');
  const snap = await getDoc(campRef);
  recordRead(1);

  if (!snap.exists()) {
    const payload: ActiveCampaignDoc = {
      ...DEFAULT_CAMPAIGN,
      updatedAt: Date.now(),
    };
    await setDoc(campRef, payload);
    recordWrite(payload, 1);
  }

  const sysRef = doc(db, 'system_settings', 'global');
  const sysSnap = await getDoc(sysRef);
  recordRead(1);
  if (!sysSnap.exists()) {
    const sysPayload: SystemSettingsDoc = {
      ...DEFAULT_SYSTEM_SETTINGS,
      updatedAt: Date.now(),
    };
    await setDoc(sysRef, sysPayload);
    recordWrite(sysPayload, 1);
  }
}

export function subscribeActiveCampaign(
  onChange: (camp: ActiveCampaignDoc) => void
): () => void {
  const { db } = getFirebaseHandles();
  const ref = doc(db, 'campaign', 'active');
  const unsub = onSnapshot(
    ref,
    (snap) => {
      recordRead(1);
      if (snap.exists()) {
        onChange({ ...DEFAULT_CAMPAIGN, ...(snap.data() as Partial<ActiveCampaignDoc>) });
      } else {
        onChange(DEFAULT_CAMPAIGN);
      }
    },
    (err) => recordError('subscribeActiveCampaign', err)
  );
  return registerListener('campaign/active', unsub);
}

export async function updateActiveCampaign(
  patch: Partial<ActiveCampaignDoc>
): Promise<void> {
  const { db } = getFirebaseHandles();
  const ref = doc(db, 'campaign', 'active');
  const payload = { ...patch, updatedAt: Date.now() };
  await setDoc(ref, payload, { merge: true });
  recordWrite(payload, 1);
}

export function subscribeAccessList(
  onChange: (records: AccessControlRecord[]) => void
): () => void {
  const { db } = getFirebaseHandles();
  const col = collection(db, 'access_control');
  const unsub = onSnapshot(
    col,
    (snap) => {
      recordRead(Math.max(1, snap.size));
      const rows: AccessControlRecord[] = snap.docs
        .map((d) => ({
          email: d.id,
          ...(d.data() as Omit<AccessControlRecord, 'email'>),
        }))
        .sort((a, b) => a.email.localeCompare(b.email));
      onChange(rows);
    },
    (err) => recordError('subscribeAccessList', err)
  );
  return registerListener('access_control/*', unsub);
}

export async function upsertAccessUser(
  emailRaw: string,
  name: string,
  role: UserRole,
  active: boolean,
  updatedBy: string
): Promise<void> {
  const { db } = getFirebaseHandles();
  const email = normalizeEmail(emailRaw);
  const ref = doc(db, 'access_control', email);
  const payload: AccessControlRecord = {
    email,
    name: name.trim() || email.split('@')[0],
    role,
    active,
    updatedAt: Date.now(),
    updatedBy,
  };
  await setDoc(ref, payload, { merge: true });
  recordWrite(payload, 1);
}

export async function removeAccessUser(emailRaw: string): Promise<void> {
  const { db } = getFirebaseHandles();
  const email = normalizeEmail(emailRaw);
  await deleteDoc(doc(db, 'access_control', email));
  recordWrite({ deleted: email }, 1);
}

export async function readRawDocument(docPath: string): Promise<Record<string, unknown> | null> {
  const { db } = getFirebaseHandles();
  const segments = docPath.split('/').filter(Boolean);
  if (segments.length < 2 || segments.length % 2 !== 0) {
    throw new Error('Caminho inválido. Informe um documento com segmentos pares (ex.: campaign/active).');
  }
  const ref = doc(db, segments[0], ...segments.slice(1));
  const snap = await getDoc(ref);
  recordRead(1);
  return snap.exists() ? (snap.data() as Record<string, unknown>) : null;
}

export async function writeRawDocument(
  docPath: string,
  data: Record<string, unknown>
): Promise<void> {
  const { db } = getFirebaseHandles();
  const segments = docPath.split('/').filter(Boolean);
  if (segments.length < 2 || segments.length % 2 !== 0) {
    throw new Error('Caminho inválido. Informe um documento válido (ex.: campaign/active).');
  }
  const ref = doc(db, segments[0], ...segments.slice(1));
  await setDoc(ref, data);
  recordWrite(data, 1);
}

export async function runRbacSecurityProbe(): Promise<{
  allowed: boolean;
  code: string;
  detail: string;
}> {
  const { db } = getFirebaseHandles();
  try {
    const probeRef = doc(db, 'agents', '_security_audit_probe', 'gm_notes', 'private');
    await getDoc(probeRef);
    recordRead(1);
    return {
      allowed: true,
      code: 'CLEARANCE_GRANTED',
      detail: 'Credencial de Comando/Diretoria confirmada para registros sigilosos.',
    };
  } catch (err) {
    const code = (err as { code?: string })?.code || 'permission-denied';
    return {
      allowed: false,
      code,
      detail: 'Sigilo operacional validado: registros classificados bloqueados na origem.',
    };
  }
}

export async function exportFullCampaignSnapshot(): Promise<Record<string, unknown>> {
  const { db } = getFirebaseHandles();
  const [campSnap, sysSnap, accessSnap, agentsSnap] = await Promise.all([
    getDoc(doc(db, 'campaign', 'active')),
    getDoc(doc(db, 'system_settings', 'global')),
    getDocs(collection(db, 'access_control')),
    getDocs(collection(db, 'agents')),
  ]);

  recordRead(2 + accessSnap.size + agentsSnap.size);

  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
    campaign: campSnap.exists() ? campSnap.data() : null,
    system_settings: sysSnap.exists() ? sysSnap.data() : null,
    access_control: accessSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    agents: agentsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  };
}

export async function resetActiveCampaignToDefaults(): Promise<void> {
  const { db } = getFirebaseHandles();
  const payload: ActiveCampaignDoc = {
    ...DEFAULT_CAMPAIGN,
    updatedAt: Date.now(),
  };
  await setDoc(doc(db, 'campaign', 'active'), payload);
  recordWrite(payload, 1);
}

export async function patchSystemSettings(
  patch: Partial<SystemSettingsDoc>
): Promise<void> {
  const { db } = getFirebaseHandles();
  const ref = doc(db, 'system_settings', 'global');
  const payload = { ...patch, updatedAt: Date.now() };
  await updateDoc(ref, payload).catch(async () => {
    await setDoc(ref, { ...DEFAULT_SYSTEM_SETTINGS, ...payload });
  });
  recordWrite(payload, 1);
}
