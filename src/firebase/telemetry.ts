import { signal } from '@preact/signals';
import type { ActiveListenerInfo, TelemetrySnapshot } from '../types';

const initial: TelemetrySnapshot = {
  reads: 0,
  writes: 0,
  lastPayloadKb: 0,
  activeListeners: [],
  errors: [],
};

export const telemetrySignal = signal<TelemetrySnapshot>(initial);

const unsubscribeMap = new Map<string, () => void>();

export function recordRead(count = 1): void {
  const cur = telemetrySignal.value;
  telemetrySignal.value = { ...cur, reads: cur.reads + count };
}

export function recordWrite(payload?: unknown, count = 1): void {
  const cur = telemetrySignal.value;
  let kb = cur.lastPayloadKb;
  if (payload !== undefined) {
    try {
      const bytes = new Blob([JSON.stringify(payload)]).size;
      kb = Number((bytes / 1024).toFixed(2));
    } catch {
      kb = cur.lastPayloadKb;
    }
  }
  telemetrySignal.value = {
    ...cur,
    writes: cur.writes + count,
    lastPayloadKb: kb,
  };
}

export function recordError(context: string, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  const cur = telemetrySignal.value;
  const nextErrors = [
    { time: Date.now(), context, message },
    ...cur.errors,
  ].slice(0, 30);
  telemetrySignal.value = { ...cur, errors: nextErrors };
}

export function registerListener(
  path: string,
  unsub: () => void
): () => void {
  const id = `${path}#${Math.random().toString(36).slice(2, 8)}`;
  unsubscribeMap.set(id, unsub);
  syncListenersSignal();

  return () => {
    const fn = unsubscribeMap.get(id);
    if (fn) {
      try {
        fn();
      } finally {
        unsubscribeMap.delete(id);
        syncListenersSignal();
      }
    }
  };
}

export function clearAllListeners(): void {
  for (const [, fn] of unsubscribeMap.entries()) {
    try {
      fn();
    } catch {
      continue;
    }
  }
  unsubscribeMap.clear();
  syncListenersSignal();
}

function syncListenersSignal(): void {
  const cur = telemetrySignal.value;
  const list: ActiveListenerInfo[] = [];
  for (const id of unsubscribeMap.keys()) {
    const path = id.split('#')[0];
    const existing = cur.activeListeners.find((l) => l.id === id);
    list.push(existing || { id, path, startedAt: Date.now() });
  }
  telemetrySignal.value = { ...cur, activeListeners: list };
}

export function resetTelemetryCounters(): void {
  const cur = telemetrySignal.value;
  telemetrySignal.value = {
    ...cur,
    reads: 0,
    writes: 0,
    lastPayloadKb: 0,
    errors: [],
  };
}
