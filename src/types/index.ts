export type UserRole = 'admin' | 'master' | 'player';

export type MembraneState =
  | 'intact'
  | 'stable'
  | 'damaged'
  | 'ruined'
  | 'ruptured';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
  recaptchaSiteKey?: string;
}

export interface EncryptedServerFile {
  format: 'agente-encrypted-v1';
  salt: string;
  iv: string;
  ciphertext: string;
}

export interface AccessControlRecord {
  email: string;
  role: UserRole;
  name: string;
  active: boolean;
  updatedAt?: number;
  updatedBy?: string;
}

export interface ActiveCampaignDoc {
  schemaVersion: number;
  name: string;
  terminalSubtitle: string;
  membraneState: MembraneState;
  boardLocked: boolean;
  rulesPreset: {
    separateLevelAndNex: boolean;
    useDeterminationPoints: boolean;
  };
  updatedAt?: number;
}

export interface SystemSettingsDoc {
  schemaVersion: number;
  maxLogEntries: number;
  maintenanceMode: boolean;
  updatedAt?: number;
}

export interface CompendiumEntry {
  id: string;
  name: string;
  description?: string;
  sourcePath: string;
  subcategory: string;
  [key: string]: unknown;
}

export interface CompendiumIndex {
  schemaVersion: number;
  generatedAt: string;
  hash: string;
  counts: {
    abilities: number;
    rituals: number;
    items: number;
    monsters: number;
    conditions: number;
    total: number;
  };
  abilities: CompendiumEntry[];
  rituals: CompendiumEntry[];
  items: CompendiumEntry[];
  monsters: CompendiumEntry[];
  conditions: CompendiumEntry[];
}

export interface ActiveListenerInfo {
  id: string;
  path: string;
  startedAt: number;
}

export interface TelemetrySnapshot {
  reads: number;
  writes: number;
  lastPayloadKb: number;
  activeListeners: ActiveListenerInfo[];
  errors: Array<{ time: number; context: string; message: string }>;
}

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  message: string;
}
