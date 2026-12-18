import { computed, signal } from '@preact/signals';
import type { User } from 'firebase/auth';
import type {
  AccessControlRecord,
  ActiveCampaignDoc,
  CompendiumIndex,
  ToastItem,
  UserRole,
} from '../types';
import { DEFAULT_CAMPAIGN } from '../firebase/repository';

export type AppScreen = 'boot' | 'access_denied' | 'hub';
export type HubTab = 'overview' | 'compendium' | 'agents' | 'expeditions' | 'investigation' | 'command';

export const screenSignal = signal<AppScreen>('boot');
export const activeTabSignal = signal<HubTab>('overview');
export const serverReadySignal = signal<boolean>(false);
export const serverProjectIdSignal = signal<string>('');
export const authUserSignal = signal<User | null>(null);
export const accessRecordSignal = signal<AccessControlRecord | null>(null);
export const deniedEmailSignal = signal<string>('');

export const simulatedRoleSignal = signal<UserRole | null>(null);
export const adminDrawerOpenSignal = signal<boolean>(false);

export const campaignSignal = signal<ActiveCampaignDoc>(DEFAULT_CAMPAIGN);
export const accessListSignal = signal<AccessControlRecord[]>([]);
export const compendiumSignal = signal<CompendiumIndex | null>(null);
export const compendiumErrorSignal = signal<string | null>(null);
export const audioUnlockedSignal = signal<boolean>(false);

export const toastsSignal = signal<ToastItem[]>([]);

export const realRoleSignal = computed<UserRole | null>(
  () => accessRecordSignal.value?.role ?? null
);

export const effectiveRoleSignal = computed<UserRole | null>(() => {
  const real = realRoleSignal.value;
  if (!real) return null;
  if (real === 'admin' && simulatedRoleSignal.value) {
    return simulatedRoleSignal.value;
  }
  return real;
});

export const isRealAdminSignal = computed<boolean>(
  () => realRoleSignal.value === 'admin'
);

export function pushToast(
  message: string,
  type: ToastItem['type'] = 'info',
  durationMs = 4200
): void {
  const id = Math.random().toString(36).slice(2, 10);
  toastsSignal.value = [...toastsSignal.value, { id, type, message }];
  window.setTimeout(() => {
    toastsSignal.value = toastsSignal.value.filter((t) => t.id !== id);
  }, durationMs);
}
