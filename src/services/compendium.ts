import type { CompendiumIndex } from '../types';
import { safeJsonParse } from '../security/sanitize';

const CACHE_KEY = 'agente_compendium_cache_v1';

export async function loadCompendiumIndex(): Promise<CompendiumIndex> {
  try {
    const response = await fetch('./compendium-index.json', {
      cache: 'no-cache',
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const text = await response.text();
    const parsed = safeJsonParse<CompendiumIndex>(text, 5 * 1024 * 1024);
    try {
      localStorage.setItem(CACHE_KEY, text);
    } catch {
      return parsed;
    }
    return parsed;
  } catch (err) {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      return safeJsonParse<CompendiumIndex>(cached, 5 * 1024 * 1024);
    }
    throw new Error(
      `Falha ao carregar a base de arquivos: ${err instanceof Error ? err.message : 'erro desconhecido'}`
    );
  }
}
