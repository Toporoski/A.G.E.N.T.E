import { useMemo, useState } from 'preact/hooks';
import type { CompendiumEntry } from '../types';
import { SUBCATEGORY_LABELS } from '../constants/labels';
import { compendiumErrorSignal, compendiumSignal } from '../stores/appStore';
import { ArchiveIcon } from './Icons';

type BucketKey = 'abilities' | 'rituals' | 'items' | 'monsters' | 'conditions';

const BUCKET_LABELS: Record<BucketKey, string> = {
  abilities: 'Habilidades',
  rituals: 'Rituais',
  items: 'Equipamentos',
  monsters: 'Entidades',
  conditions: 'Condições',
};

export function CompendiumExplorer() {
  const index = compendiumSignal.value;
  const loadErr = compendiumErrorSignal.value;

  const [bucket, setBucket] = useState<BucketKey>('abilities');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CompendiumEntry | null>(null);

  const items = useMemo(() => {
    if (!index) return [];
    const list = index[bucket] || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        String(SUBCATEGORY_LABELS[item.subcategory] || item.subcategory)
          .toLowerCase()
          .includes(q) ||
        String(item.description || '').toLowerCase().includes(q) ||
        String(item.element || '').toLowerCase().includes(q)
    );
  }, [index, bucket, search]);

  if (loadErr) {
    return (
      <div className="rounded-xl border border-amber-600/40 bg-amber-950/20 p-5 font-mono text-xs text-amber-200">
        {loadErr}
      </div>
    );
  }

  if (!index) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-obsidian-900 p-6 font-mono text-xs text-zinc-400">
        Indexando arquivos classificados da Ordo Realitas...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-obsidian-900 p-4">
        <div>
          <h2 className="flex items-center gap-2 font-mono text-sm font-bold uppercase tracking-wider text-zinc-100">
            <ArchiveIcon className="h-4 w-4 text-red-500" />
            Base de Arquivos // Ordo Realitas
          </h2>
          <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
            {index.counts.total} registros catalogados • assinatura de integridade{' '}
            <span className="text-zinc-300">{index.hash}</span>
          </p>
        </div>

        <input
          type="search"
          value={search}
          onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
          placeholder="Pesquisar por designação, elemento ou classe..."
          className="w-full rounded-lg border border-zinc-700 bg-obsidian-950 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-red-600 focus:outline-none sm:w-80"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {(Object.keys(BUCKET_LABELS) as BucketKey[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setBucket(key);
              setSelected(null);
            }}
            className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
              bucket === key
                ? 'border-red-600/60 bg-red-700/15 text-red-200'
                : 'border-zinc-800 bg-obsidian-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
            }`}
          >
            {BUCKET_LABELS[key]}{' '}
            <span className="ml-1 text-[10px] opacity-70">
              ({index.counts[key]})
            </span>
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-5">
          {items.length === 0 ? (
            <div className="rounded-xl border border-zinc-800 bg-obsidian-900 p-6 text-center font-mono text-xs text-zinc-500">
              Nenhum registro localizado para os critérios informados.
            </div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelected(item)}
                className={`w-full rounded-xl border p-3.5 text-left transition ${
                  selected?.id === item.id
                    ? 'border-red-600/60 bg-red-950/20'
                    : 'border-zinc-800 bg-obsidian-900 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-zinc-100">
                    {item.name}
                  </span>
                  <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                    {String(
                      item.element ||
                        SUBCATEGORY_LABELS[item.subcategory] ||
                        item.subcategory
                    )}
                  </span>
                </div>
                <div className="mt-1 truncate font-mono text-[10px] uppercase text-zinc-500">
                  REGISTRO // {item.id}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-7">
          {selected ? (
            <div className="rounded-xl border border-zinc-800 bg-obsidian-900 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-800 pb-3">
                <div>
                  <h3 className="text-lg font-bold text-white">{selected.name}</h3>
                  <div className="mt-1 font-mono text-[10px] uppercase text-zinc-500">
                    PROTOCOLO: {selected.id}
                  </div>
                </div>
                <span className="rounded border border-zinc-700 bg-obsidian-950 px-2.5 py-1 font-mono text-[11px] text-zinc-300">
                  {SUBCATEGORY_LABELS[selected.subcategory] || selected.subcategory}
                </span>
              </div>

              {selected.description && (
                <p className="mt-4 text-sm leading-relaxed text-zinc-300">
                  {selected.description}
                </p>
              )}

              <div className="mt-4">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  Especificação Técnica Catalogada
                </div>
                <pre className="max-h-80 overflow-auto rounded-lg border border-zinc-800 bg-obsidian-950 p-3 font-mono text-[11px] text-zinc-300">
                  {JSON.stringify(selected, null, 2)}
                </pre>
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-[220px] items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-obsidian-900/50 p-6 text-center font-mono text-xs text-zinc-500">
              Selecione um registro à esquerda para exibir o dossiê técnico completo.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
